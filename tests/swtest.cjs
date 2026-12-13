// the service worker (sw.js) run against a fake cache and network
const fs = require('fs'), path = require('path'); const src = fs.readFileSync(path.join(process.argv[2], 'sw.js'), 'utf8');
const L = {}, stores = { 'shalom-v1': new Map(), 'shalom-v0': new Map(), 'other-app': new Map() };
let online = true, fetches = 0;
const key = r => typeof r === 'string' ? new URL(r, 'https://x.test/app/').href : r.url;
const mk = n => ({ put: async (r, res) => { stores[n].set(key(r), res); }, match: async r => stores[n].get(key(r)), addAll: async () => {} });
const caches = { open: async n => (stores[n] = stores[n] || new Map(), mk(n)), keys: async () => Object.keys(stores), delete: async n => delete stores[n],
  match: async r => { for (const m of Object.values(stores)) { const v = m.get(key(r)); if (v) return v.clone(); } } };
const self = { addEventListener: (t, f) => L[t] = f, skipWaiting() {}, clients: { claim() {} } };
const fetch = async r => { fetches++; if (!online) throw new TypeError('offline'); return new Response('net:' + r.url, { status: 200, headers: { 'content-type': 'audio/mpeg' } }); };
new Function('self', 'caches', 'fetch', 'location', 'Response', src)(self, caches, fetch, { origin: 'https://x.test' }, Response);
const run = async (url, opt = {}) => { let p, w = []; L.fetch({ request: { method: 'GET', url, mode: opt.mode || 'no-cors', headers: new Headers(opt.headers || {}) }, respondWith: x => p = x, waitUntil: x => w.push(x) }); const r = await p; await Promise.all(w); return r; };
let pass = 0, fail = 0;
const ok = (n, c) => { if (c) pass++; else { fail++; console.log('FAIL ' + n); } };
(async () => {
  const mp3 = 'https://x.test/app/audio/voice/he/abc.mp3';
  let r = await run(mp3); ok('mp3 miss fetched and stored', fetches === 1 && stores['shalom-v1'].has(mp3));
  stores['shalom-v1'].set(mp3, new Response(new Uint8Array([0,1,2,3,4,5,6,7,8,9]), { status: 200, headers: { 'content-type': 'audio/mpeg' } }));
  fetches = 0; r = await run(mp3); ok('mp3 hit served from cache, no network', fetches === 0 && r.status === 200);
  r = await run(mp3, { headers: { range: 'bytes=2-5' } }); const b = new Uint8Array(await r.arrayBuffer());
  ok('range answered 206 with the right bytes', r.status === 206 && b.join() === '2,3,4,5' && r.headers.get('content-range') === 'bytes 2-5/10');
  // an app page an older version stored under a sound's address is not served: the sound is fetched again
  stores['shalom-v1'].set(mp3, new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } }));
  fetches = 0; r = await run(mp3); ok('stored app page under a sound address is replaced', fetches === 1 && (await r.text()).startsWith('net:') && (await stores['shalom-v1'].get(mp3).text()).startsWith('net:'));
  online = false;
  r = await run('https://x.test/app/audio/voice/he/missing.mp3'); ok('missing mp3 offline is an error, not the app page', r.type === 'error');
  r = await run('https://x.test/app/audio/voice/he/index.json'); ok('missing data offline is an error', r.type === 'error');
  stores['shalom-v1'].set('https://x.test/app/index.html', new Response('APP'));
  r = await run('https://x.test/app/somewhere', { mode: 'navigate' }); ok('page visit offline gets the app', (await r.text()) === 'APP');
  online = true;
  r = await run('https://x.test/app/data.json'); ok('online data fetched', (await r.text()).startsWith('net:'));
  let w = []; L.activate({ waitUntil: x => w.push(x) }); await Promise.all(w);
  ok('activate drops only old shalom caches', !stores['shalom-v0'] && stores['other-app'] && stores['shalom-v1']);
  console.log(`swtest: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('TEST ERROR', e.stack); process.exit(1); });
