const fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const REPO = process.argv[2];
const html = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8').replace('<script src="content.js"></script>', () => '<script>' + fs.readFileSync(path.join(REPO, 'content.js'), 'utf8') + '</script>');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const check = (name, cond, info) => { if (cond) pass++; else { fail++; console.log('FAIL', name, info === undefined ? '' : info); } };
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
      w.caches = { open: async () => ({ match: async u => store.get(u), put: async (u, r) => { store.set(u, r); }, keys: async () => [...store.keys()].map(u => ({ url: new URL(u, 'https://example.test/').href })) }) };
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
  check('run 1: not marked saved while files are missing', !flag()); check('run 1: no html stored as sound', bad === 0); check('run 1: the other files stored', store.size - bad === n - 3, store.size);
  console.log('run 1 (3 files fail): marked saved =', !!flag(), '| html pages stored as sound =', bad, '| sound files stored =', store.size - bad);
  // run 2: back online, next start
  failSet = new Set(); fetched = 0;
  await E('cacheVoicePack()');
  const bad2 = [...store.values()].filter(r => /html/.test(r.headers.get('content-type'))).length;
  check('run 2: marked saved', !!flag()); check('run 2: only the 3 missing files fetched', fetched === 3, fetched); check('run 2: every file stored', bad2 === 0 && store.size === n, store.size);
  console.log('run 2 (online): marked saved =', !!flag(), '| files fetched again =', fetched, '| html pages stored as sound =', bad2, '| stored =', store.size, 'of', n);
  // run 3: a device the old version left with 3 html pages stored as sound and the pack marked saved
  store.clear(); urls.forEach((u, i) => store.set(u, i >= 10 && i < 13 ? { ok: true, headers: H('text/html') } : { ok: true, headers: H('audio/mpeg') }));
  w.localStorage.setItem('shalom-vp-cached', JSON.stringify(E("VP.voice + ':' + Object.keys(VP.items).length"))); fetched = 0;
  await E('cacheVoicePack()');
  const bad3 = [...store.values()].filter(r => /html/.test(r.headers.get('content-type'))).length;
  check('run 3: damaged files fetched again', fetched === 3, fetched); check('run 3: no html left', bad3 === 0); check('run 3: marked saved', !!flag());
  console.log('run 3 (old damaged cache): files fetched again =', fetched, '| html pages left =', bad3, '| marked saved =', !!flag());
  // run 4: the pack is rebuilt with the same number of files (one text changed = one new file name): the new file is stored
  const k0 = E('Object.keys(VP.items)[0]'), old = E(`VP.items[${JSON.stringify(k0)}][0].f`);
  E(`VP.items[${JSON.stringify(k0)}][0].f = 'rebuilt0000.mp3'`); fetched = 0;
  await E('cacheVoicePack()');
  check('run 4: rebuilt pack with the same size is stored again', fetched === 1 && store.has(E("vpUrl('rebuilt0000.mp3')")), fetched);
  E(`VP.items[${JSON.stringify(k0)}][0].f = ${JSON.stringify(old)}`);
  await E('cacheVoicePack()');
  // run 5: marked saved, but the browser cleared the cache since: everything is stored again
  check('run 5: setup marked saved', !!flag());
  store.clear(); fetched = 0;
  await E('cacheVoicePack()');
  check('run 5: a cleared cache is filled again', fetched === n && store.size === n, fetched);
  fetched = 0; await E('cacheVoicePack()');
  check('run 6: a complete cache is left alone', fetched === 0, fetched);
  console.log(`vptest: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('TEST ERROR', e.stack); process.exit(1); });
