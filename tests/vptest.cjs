const fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const REPO = process.argv[2];
const html = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8').replace('<script src="content.js"></script>', () => '<script>' + fs.readFileSync(path.join(REPO, 'content.js'), 'utf8') + '</script>');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failSet = new Set(), offline = false, store = new Map(), fetched = 0;
const H = ct => ({ get: k => /content-type/i.test(k) ? ct : null });
(async () => {
  const dom = new JSDOM(html, { url: 'https://example.test/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(),
    beforeParse(w) {
      w.fetch = async u => {
        u = String(u);
        if (/\.mp3$/.test(u)) { fetched++;
          if (offline || failSet.has(u)) return { ok: true, status: 200, headers: H('text/html'), body: 'index' };   // what the service worker gives offline
          return { ok: true, status: 200, headers: H('audio/mpeg'), body: 'mp3' }; }
        const p = path.join(REPO, u.replace(/^https:\/\/example\.test\//, ''));
        if (!fs.existsSync(p)) return { ok: false, status: 404, json: async () => null };
        const b = fs.readFileSync(p); return { ok: true, status: 200, headers: H('application/json'), json: async () => JSON.parse(b.toString('utf8')) };
      };
      w.caches = { open: async () => ({ match: async u => store.get(u), put: async (u, r) => { store.set(u, r); } }) };
      Object.defineProperty(w.navigator, 'serviceWorker', { value: { controller: {}, register: () => Promise.resolve() } });
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {};
      w.URL.createObjectURL = () => 'blob:x'; w.scrollTo = () => {};
    } });
  const w = dom.window, E = s => w.eval(s); await sleep(600);
  const n = E('new Set(Object.values(VP.items).flatMap(fs => fs.map(x => vpUrl(x.f)))).size');
  const urls = JSON.parse(E('JSON.stringify([...new Set(Object.values(VP.items).flatMap(fs => fs.map(x => vpUrl(x.f))))])'));
  console.log('voice', E('VP.voice'), 'files', n);
  const flag = () => w.localStorage.getItem('shalom-vp-cached');
  // run 1: the connection drops for 3 files
  store.clear(); w.localStorage.removeItem('shalom-vp-cached'); failSet = new Set(urls.slice(10, 13).map(u => 'https://example.test/' + u).concat(urls.slice(10, 13)));
  await E('cacheVoicePack()');
  const bad = [...store.values()].filter(r => /html/.test(r.headers.get('content-type'))).length;
  console.log('run 1 (3 files fail): marked saved =', !!flag(), '| html pages stored as sound =', bad, '| sound files stored =', store.size - bad);
  // run 2: back online, next start
  failSet = new Set(); fetched = 0;
  await E('cacheVoicePack()');
  const bad2 = [...store.values()].filter(r => /html/.test(r.headers.get('content-type'))).length;
  console.log('run 2 (online): marked saved =', !!flag(), '| files fetched again =', fetched, '| html pages stored as sound =', bad2, '| stored =', store.size, 'of', n);
  // run 3: a device the old version left with 3 html pages stored as sound and the pack marked saved
  store.clear(); urls.forEach((u, i) => store.set(u, i >= 10 && i < 13 ? { ok: true, headers: H('text/html') } : { ok: true, headers: H('audio/mpeg') }));
  w.localStorage.setItem('shalom-vp-cached', JSON.stringify(E("VP.voice + ':' + Object.keys(VP.items).length"))); fetched = 0;
  await E('cacheVoicePack()');
  const bad3 = [...store.values()].filter(r => /html/.test(r.headers.get('content-type'))).length;
  console.log('run 3 (old damaged cache): files fetched again =', fetched, '| html pages left =', bad3, '| marked saved =', !!flag());
  process.exit(0);
})();
