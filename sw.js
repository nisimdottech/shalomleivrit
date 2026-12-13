// Offline support. One cache, shared with the page (it stores the whole voice pack here too).
// Pages and data files: network first, cached copy when offline. Voice-pack sounds: cached copy first
// (their file names change whenever their text or voice changes, so a stored file is never out of date).
const CACHE = 'shalom-v1';
const SHELL = ['./', './index.html', './content.js', './manifest.webmanifest', './icon.svg', './privacy.html'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)));
  self.skipWaiting();
});
// only this app's old caches go: other apps on the same site keep theirs
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('shalom-') && k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

// partial (206) answers to range requests cannot be stored
const store = (e, req, res) => { if (res.status === 200) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {})); } return res; };

const isSound = r => !!r && r.status === 200 && !/text\/html/i.test(r.headers.get('content-type') || '');

// Safari's audio asks for byte ranges: answer them from the stored whole file
async function ranged(req, res) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
  if (!m || res.status !== 200) return res;
  const buf = await res.arrayBuffer(), size = buf.byteLength;
  let a = m[1] === '' ? size - +m[2] : +m[1], b = m[1] === '' || m[2] === '' ? size - 1 : Math.min(+m[2], size - 1);
  if (a < 0) a = 0;
  if (a > b || a >= size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  return new Response(buf.slice(a, b + 1), { status: 206, headers: {
    'Content-Type': res.headers.get('Content-Type') || 'audio/mpeg', 'Content-Range': `bytes ${a}-${b}/${size}`, 'Content-Length': String(b - a + 1), 'Accept-Ranges': 'bytes' } });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (/\/audio\/voice\/[^/]+\/[^/]+\.mp3$/.test(url.pathname)) {
    // a stored copy that is not a sound (older versions stored the app page when offline) is fetched again
    e.respondWith(caches.match(req).then(hit => isSound(hit) ? ranged(req, hit)
      : fetch(req).then(res => isSound(res) ? store(e, req, res) : res).catch(() => Response.error())));
    return;
  }
  e.respondWith(
    fetch(req).then(res => store(e, req, res)).catch(() => caches.match(req).then(r => {
      if (r) return r;
      // only a page visit falls back to the app; a missing sound or data file stays missing
      if (req.mode === 'navigate') return caches.match('./index.html').then(p => p || Response.error());
      return Response.error();
    }))
  );
});
