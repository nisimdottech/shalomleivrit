// two (or more) app windows sharing one fake Google Drive appDataFolder
const fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const REPO = process.argv[2];
const html = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8').replace('<script src="content.js"></script>', () => '<script>' + fs.readFileSync(path.join(REPO, 'content.js'), 'utf8') + '</script>');
const errors = [];
let drive = {}, nextId = 1, calls = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
function resp(status, body) {
  const s = typeof body === 'string' ? body : JSON.stringify(body);
  return { ok: status < 400, status, json: async () => JSON.parse(s), text: async () => s, blob: async () => s };
}
async function readBody(b) { return typeof b === 'string' ? b : await b.text(); }
async function driveFetch(u, opt = {}) {
  const url = new URL(u), m = (opt.method || 'GET');
  await sleep(5 + Math.random() * 10);   // network delay so concurrent syncs interleave
  calls.push(m + ' ' + url.pathname);
  if (url.pathname === '/drive/v3/files' && m === 'GET') return resp(200, { files: Object.entries(drive).map(([id, f]) => ({ id, name: f.name, appProperties: f.appProperties })) });
  let mm = url.pathname.match(/^\/drive\/v3\/files\/(\w+)$/);
  if (mm && url.searchParams.get('alt') === 'media') return drive[mm[1]] ? resp(200, drive[mm[1]].body) : resp(404, {});
  mm = url.pathname.match(/^\/upload\/drive\/v3\/files(?:\/(\w+))?$/);
  if (mm) {
    const raw = await readBody(opt.body), b = opt.headers['Content-Type'].split('boundary=')[1];
    const parts = raw.split('--' + b).slice(1, -1).map(p => p.split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/, ''));
    const meta = JSON.parse(parts[0]), body = parts[1];
    if (m === 'POST') { const id = 'f' + nextId++; drive[id] = { name: meta.name, appProperties: meta.appProperties, body }; return resp(200, { id }); }
    if (!drive[mm[1]]) return resp(404, {});
    drive[mm[1]].body = body; if (meta.appProperties) drive[mm[1]].appProperties = meta.appProperties; return resp(200, { id: mm[1] });
  }
  if (url.hostname === 'www.googleapis.com') return resp(200, { email: 'parent@example.test' });
  return resp(404, {});
}
async function device(name, extra = {}) {
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => { if (!/Not implemented/.test(e.message)) errors.push(name + ' jsdomError: ' + e.message); });
  vc.on('error', (...a) => errors.push(name + ' console.error: ' + a.join(' ')));
  const storage = Object.assign({ 'shalom-device': name, 'shalom-cloud': { email: 'parent@example.test' }, 'shalom-gtoken': { t: 'x', exp: Date.now() + 3600e3 }, 'shalom-settings': { levelSet: true } }, extra);
  const dom = new JSDOM(html, { url: 'https://example.test/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, JSON.stringify(v));
      w.fetch = async (u, opt) => {
        u = String(u);
        if (/googleapis\.com/.test(u)) {
          if (opt && opt.body && typeof opt.body !== 'string') {
            const txt = await new Promise(r => { const fr = new w.FileReader(); fr.onload = () => r(fr.result); fr.readAsText(opt.body); });
            opt = Object.assign({}, opt, { body: txt });
          }
          return driveFetch(u, opt);
        }
        const p = path.join(REPO, u.replace(/^https:\/\/example\.test\//, ''));
        if (/^https?:/.test(u) && !u.startsWith('https://example.test/')) return { ok: false, status: 404 };
        if (!fs.existsSync(p)) return { ok: false, status: 404, json: async () => null };
        const b = fs.readFileSync(p); return { ok: true, status: 200, json: async () => JSON.parse(b.toString('utf8')), text: async () => b.toString('utf8') };
      };
      w.HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
      w.HTMLMediaElement.prototype.pause = function () {};
      w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {}; w.scrollTo = () => {};
    } });
  const w = dom.window; await sleep(400);
  const E = s => w.eval(s);
  const sync = async () => { await E('Cloud.sync()'); await E('Cloud.sync()'); };
  return { w, E, sync, set: async (k, v) => { E(`settings[${JSON.stringify(k)}] = ${JSON.stringify(v)}; saveSettings();`); await sleep(3); } };
}
const names = () => Object.values(drive).map(f => f.name).sort();
let pass = 0, fail = 0;
const check = (label, ok, info = '') => { (ok ? pass++ : fail++); console.log((ok ? 'PASS ' : 'FAIL ') + label + (ok ? '' : '  ' + info)); };

(async () => {
  // 1. data saved by the old version (one shared state.json) is read and kept
  drive = { f0: { name: 'state.json', body: JSON.stringify({ app: 'shalom-le-ivrit', v: 1, resetAt: 0, settingsT: 1000,
    settings: { font: 'print', len: 10, letters: ['alef', 'bet', 'gimel'] }, stats: { OLD: { since: 0, t: 1000, s: { 'w-x': { n: 5, w: 1, label: 'x' } } } } }) } };
  nextId = 1;
  const B = await device('B'); await B.sync();
  check('1a old state.json settings reach a new device', B.E('settings.font') === 'print' && B.E('settings.len') === 10, B.E('settings.font') + ' ' + B.E('settings.len'));
  check('1b old state.json stats of other devices are kept', B.E('JSON.stringify(otherStats)').includes('w-x') && B.E('stats["w-x"] && stats["w-x"].n') === 5, B.E('JSON.stringify(otherStats)'));
  check('1c old state.json is left as it was', JSON.parse(drive.f0.body).settingsT === 1000);
  check('1d device B writes only its own file', JSON.stringify(names()) === JSON.stringify(['state-B.json', 'state.json']), names());

  // 2. two devices change different settings before syncing: both changes survive
  drive = {}; nextId = 1;
  const A = await device('A'), C = await device('C');
  await A.sync(); await C.sync();
  await A.set('font', 'print');
  await C.set('len', 12);
  await A.sync(); await C.sync(); await A.sync();
  check('2a A keeps its font and gets C\'s length', A.E('settings.font') === 'print' && A.E('settings.len') === 12, A.E('settings.font') + ' ' + A.E('settings.len'));
  check('2b C keeps its length and gets A\'s font', C.E('settings.font') === 'print' && C.E('settings.len') === 12, C.E('settings.font') + ' ' + C.E('settings.len'));
  // same setting changed on both: the later change wins on both devices
  await A.set('readLen', 3); await sleep(5); await C.set('readLen', 7);
  await C.sync(); await A.sync(); await C.sync();
  check('2c same setting: the later change wins everywhere', A.E('settings.readLen') === 7 && C.E('settings.readLen') === 7, A.E('settings.readLen') + ' ' + C.E('settings.readLen'));

  // 3. two devices syncing at the same moment: no file is overwritten or duplicated
  A.E("record('w-a', 'a', true)"); C.E("record('w-c', 'c', false)");
  await Promise.all([A.E('Cloud.sync()'), C.E('Cloud.sync()')]);
  await Promise.all([A.E('Cloud.sync()'), C.E('Cloud.sync()')]);
  check('3a no duplicate files after simultaneous syncs', JSON.stringify(names()) === JSON.stringify(['state-A.json', 'state-C.json']), names());
  check('3b each device sees the other\'s practice', A.E('stats["w-c"] && stats["w-c"].n') === 1 && C.E('stats["w-a"] && stats["w-a"].n') === 1);

  // 4. a reset on A reaches C late: C keeps only practice done after the reset
  C.E("record('w-before', 'b', true)"); await sleep(20);
  A.E("$('#statsYes').onclick()"); await sleep(20);
  C.E("record('w-after', 'f', true); record('w-after', 'f', false)");
  await A.sync(); await C.sync(); await A.sync();
  check('4a practice from before the reset is cleared', !C.E('myStats["w-before"]') && !C.E('myStats["w-c"]'), C.E('JSON.stringify(myStats)'));
  check('4b practice from after the reset is kept', C.E('myStats["w-after"] && myStats["w-after"].n') === 2 && C.E('myStats["w-after"].w') === 1, C.E('JSON.stringify(myStats)'));
  check('4c A sees C\'s practice from after the reset', A.E('stats["w-after"] && stats["w-after"].n') === 2 && !A.E('stats["w-before"]'), A.E('JSON.stringify(stats)'));

  // 5. a new device joining later gets the settings and the reset, and its fresh defaults don't overwrite anything
  const D = await device('D'); await D.sync(); await A.sync();
  check('5a new device gets the family settings', D.E('settings.font') === 'print' && D.E('settings.len') === 12 && D.E('settings.readLen') === 7);
  check('5b new device\'s defaults do not overwrite others', A.E('settings.font') === 'print' && A.E('settings.len') === 12);
  check('5c new device sees post-reset stats only', D.E('stats["w-after"] && stats["w-after"].n') === 2 && !D.E('stats["w-before"]'));
  // 6. two devices approve different sounds while apart: both approvals are kept, and a removal reaches the other
  A.E("settings.sylFix['pack:v'] = Object.assign({}, settings.sylFix['pack:v'], { 'syl-a': 1 }); saveSettings()"); await sleep(5);
  C.E("(settings.sylFix['pack:v'] = settings.sylFix['pack:v'] || {})['syl-b'] = 2; settings.say['k1'] = 'x'; saveSettings()");
  await A.sync(); await C.sync(); await A.sync();
  const fixes = X => X.E("JSON.stringify([settings.sylFix['pack:v'], settings.say])");
  check('6a A keeps both devices\' approvals', A.E("settings.sylFix['pack:v']['syl-a']") === 1 && A.E("settings.sylFix['pack:v']['syl-b']") === 2 && A.E('settings.say.k1') === 'x', fixes(A));
  check('6b C keeps both devices\' approvals', C.E("settings.sylFix['pack:v']['syl-a']") === 1 && C.E("settings.sylFix['pack:v']['syl-b']") === 2, fixes(C));
  C.E("delete settings.sylFix['pack:v']['syl-a']; saveSettings()"); await sleep(5);
  A.E("settings.say['k2'] = 'y'; saveSettings()");
  await C.sync(); await A.sync(); await C.sync();
  check('6c a removal reaches the other device', A.E("'syl-a' in settings.sylFix['pack:v']") === false && A.E("settings.sylFix['pack:v']['syl-b']") === 2, fixes(A));
  check('6d a change made meanwhile on the other device is kept', C.E('settings.say.k2') === 'y' && A.E('settings.say.k2') === 'y' && C.E("'syl-a' in settings.sylFix['pack:v']") === false, fixes(C));
  // 7. a sound reset reaches approvals the resetting device never saw (made on a device that was offline)
  C.E("settings.sylFix['pack:v']['syl-off'] = 3; saveSettings()");   // C is offline: not synced yet
  await sleep(5);
  A.E("resetLeaves(['sylFix', 'say']); settings.sylFix = {}; settings.say = {}; saveSettings()"); await A.sync();
  await sleep(5);
  C.E("settings.say['k-new'] = 'z'; saveSettings()");   // made after the reset: kept
  await C.sync(); await A.sync();
  check('7a the offline approval made before the reset is gone everywhere', !Object.keys(C.E('settings.sylFix')).some(k => Object.keys(C.E(`settings.sylFix[${JSON.stringify(k)}]`)).length) && !A.E("settings.sylFix['pack:v'] && 'syl-off' in settings.sylFix['pack:v']"), fixes(C));
  check('7b an approval made after the reset is kept', C.E("settings.say['k-new']") === 'z' && A.E("settings.say['k-new']") === 'z', fixes(A));

  // 8. two devices pass different levels while apart: both are kept; a progress reset clears them everywhere
  A.E("settings.passed = [1, 2, 4]; saveSettings()"); await sleep(5);
  C.E("settings.passed = settings.passed.concat(5); saveSettings()");
  await A.sync(); await C.sync(); await A.sync();
  check('8a passed levels from both devices kept', A.E('JSON.stringify(settings.passed)') === '[1,2,4,5]' && C.E('JSON.stringify(settings.passed)') === '[1,2,4,5]', A.E('JSON.stringify(settings.passed)') + ' / ' + C.E('JSON.stringify(settings.passed)'));
  C.E("settings.passed = settings.passed.concat(6); saveSettings()"); await sleep(5);   // C offline again
  A.E("resetLeaves(LEAF_KEYS); settings.passed = []; saveSettings()"); await A.sync();
  await C.sync(); await A.sync();
  check('8b a progress reset clears levels passed offline before it', A.E('JSON.stringify(settings.passed)') === '[]' && C.E('JSON.stringify(settings.passed)') === '[]', A.E('JSON.stringify(settings.passed)') + ' / ' + C.E('JSON.stringify(settings.passed)'));

  // 8c. a story read again on two devices on different days: the days add up, and finishing it reaches both
  const sid = A.E('LONG_STORIES[0].id'), en = X => X.E('JSON.stringify(settings.enrich)');
  A.E(`settings.enrich = { again: { id: ${JSON.stringify(sid)}, days: [100] }, done: [] }; saveSettings()`); await A.sync(); await C.sync();
  A.E("settings.enrich.again.days.push(101); saveSettings()"); await sleep(5);
  C.E("settings.enrich.again.days.push(102); saveSettings()");
  await A.sync(); await C.sync(); await A.sync();
  check('8c days read on both devices add up', A.E('JSON.stringify(settings.enrich.again.days)') === '[100,101,102]' && C.E('JSON.stringify(settings.enrich.again.days)') === '[100,101,102]', en(A) + ' / ' + en(C));
  C.E(`settings.enrich.done.push(${JSON.stringify(sid)}); settings.enrich.again = null; saveSettings()`);
  await C.sync(); await A.sync();
  check('8d a finished story reaches the other device', A.E('settings.enrich.again') === null && A.E(`settings.enrich.done.includes(${JSON.stringify(sid)})`), en(A));

  // 9. a recording made again while the older one downloads stays (recordings kept in memory: jsdom has no IndexedDB)
  const memRec = X => X.E(`(() => { const m = new Map(); window.__rec = m;
    Rec.write = async fn => { const ops = []; fn({ put: (b, k) => ops.push([k, b]), delete: k => ops.push([k, null]) }); ops.forEach(([k, b]) => b ? m.set(k, b) : m.delete(k)); };
    Rec.tx = async (mode, fn) => { let r; fn({ get: k => (r = m.get(k), {}), getAllKeys: () => (r = [...m.keys()], {}) }); return r; }; })()`);
  memRec(A); memRec(C);
  await A.E("Rec.put('rec-1', new Blob(['old']))"); await A.sync();
  const realFetch = C.w.fetch;
  const recId = Object.keys(drive).find(id => drive[id].name === 'rec:rec-1');
  C.w.fetch = async (u, opt) => { if (String(u).includes('/' + recId + '?alt=media')) { const r = await realFetch(u, opt); await C.E("Rec.put('rec-1', new Blob(['new']))"); return r; } return realFetch(u, opt); };
  await C.sync(); C.w.fetch = realFetch;
  const recText = X => X.E("new Promise(r => { const b = window.__rec.get('rec-1'); if (typeof b === 'string' || !b) return r(b); const f = new FileReader(); f.onload = () => r(f.result); f.readAsText(b); })");
  check('9a the recording made during the download is kept', await recText(C) === 'new', await recText(C));
  await C.sync(); await A.sync();
  check('9b and it reaches the other device', await recText(A) === 'new', await recText(A));
  console.log(`${pass} passed, ${fail} failed; page errors: ${errors.length ? errors.slice(0, 5).join(' | ') : 'none'}`);
  process.exit(fail || errors.length ? 1 : 0);
})().catch(e => { console.log('TEST ERROR', e.stack); process.exit(1); });
