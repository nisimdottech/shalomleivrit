const fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const REPO = process.argv[2];
// the app loads its content from content.js; jsdom here loads no outside files, so the script is put inline
const inline = src => src.replace('<script src="content.js"></script>', () => '<script>' + fs.readFileSync(path.join(REPO, 'content.js'), 'utf8') + '</script>');
const html = inline(fs.readFileSync(path.join(REPO, 'index.html'), 'utf8'));
const errors = [];
const vc = new VirtualConsole();
vc.on('jsdomError', e => { if (!/Not implemented/.test(e.message)) errors.push('jsdomError: ' + e.message); });
vc.on('error', (...a) => errors.push('console.error: ' + a.join(' ')));
// src: the page to load (another version of index.html, to compare against)
async function load(storage = {}, src = html) {
  src = inline(src);
  const dom = new JSDOM(src, { url: 'https://example.test/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      // the adults' app is benched in the real app; these tests keep checking it (pass 'shalom-adult': false for the benched app)
      storage = Object.assign({ 'shalom-adult': true }, storage);
      for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, JSON.stringify(v));
      w.fetch = async u => {
        const p = path.join(REPO, String(u).replace(/^https:\/\/example\.test\//, ''));
        if (/^https?:/.test(String(u)) && !String(u).startsWith('https://example.test/')) return { ok: false, status: 404 };
        if (!fs.existsSync(p)) return { ok: false, status: 404, json: async () => null };
        const b = fs.readFileSync(p);
        return { ok: true, status: 200, json: async () => JSON.parse(b.toString('utf8')), text: async () => b.toString('utf8') };
      };
      w.HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
      w.HTMLMediaElement.prototype.pause = function () {};
      w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
      w.scrollTo = () => {};
    } });
  await new Promise(r => setTimeout(r, 300));
  return dom.window;
}
module.exports = { load, errors, REPO, inline };
