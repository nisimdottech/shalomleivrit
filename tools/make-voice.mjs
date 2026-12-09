// Builds the app's voice pack with Google Cloud Text-to-Speech.
//
//   node tools/make-voice.mjs voices              list the Hebrew voices
//   node tools/make-voice.mjs samples             one sample file per voice -> tools/samples/
//   node tools/make-voice.mjs build <voice-name> "<label>"   synthesise tools/voice-list.json -> audio/voice/<voice-name>/
//                                                            and list it in audio/voice/voices.json (the app's voice choice)
//   node tools/make-voice.mjs remove <voice-name>             take a voice out of the app
//
// The API key is read from the GOOGLE_TTS_KEY environment variable, or from the file
// %USERPROFILE%\.shalom-tts-key (keep it out of the project folder). It is never printed.
// tools/voice-list.json comes from the app: voiceList() in index.html.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'audio', 'voice');
const API = 'https://texttospeech.googleapis.com/v1';

function apiKey() {
  if (process.env.GOOGLE_TTS_KEY) return process.env.GOOGLE_TTS_KEY.trim();
  const f = path.join(os.homedir(), '.shalom-tts-key');
  if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8').trim();
  console.error(`No API key: set GOOGLE_TTS_KEY or save the key in ${f}`);
  process.exit(1);
}
const KEY = apiKey();

async function call(url, body) {
  const r = await fetch(`${API}${url}${url.includes('?') ? '&' : '?'}key=${encodeURIComponent(KEY)}`,
    body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${r.status} ${(j.error && j.error.message) || r.statusText}`);
  return j;
}
async function synth(text, voice) {
  for (let attempt = 1; ; attempt++) {
    try {
      const j = await call('/text:synthesize', {
        input: { text },
        voice: { languageCode: 'he-IL', name: voice },
        audioConfig: { audioEncoding: 'MP3', sampleRateHertz: 24000 }
      });
      return Buffer.from(j.audioContent, 'base64');
    } catch (e) {
      // 429 = per-minute quota: wait it out (finished files are kept, so a rerun also resumes)
      if (attempt >= 12 || !/^(429|5\d\d)/.test(e.message)) throw e;
      await new Promise(r => setTimeout(r, Math.min(65000, 4000 * attempt)));
    }
  }
}
const hebrewVoices = async () => ((await call('/voices?languageCode=he-IL')).voices || []).map(v => v.name).sort();

const [cmd, arg, label] = process.argv.slice(2);
const MANIFEST = path.join(OUT, 'voices.json');
const readManifest = () => fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : [];
const writeManifest = m => { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(MANIFEST, JSON.stringify(m, null, 1)); };
if (cmd === 'voices') {
  for (const v of await hebrewVoices()) console.log(v);
} else if (cmd === 'samples') {
  const dir = path.join(ROOT, 'tools', 'samples'); fs.mkdirSync(dir, { recursive: true });
  const text = 'שלום! בָּה. מִי. לוֹ. שׁוּ. לבדוק. אגס. כול הכבוד. ילד קורא ספר.';
  for (const v of await hebrewVoices()) {
    try { fs.writeFileSync(path.join(dir, v + '.mp3'), await synth(text, v)); console.log('ok  ', v); }
    catch (e) { console.log('skip', v, e.message); }
  }
  console.log('Listen to the files in', dir);
} else if (cmd === 'remove' && arg) {
  fs.rmSync(path.join(OUT, arg), { recursive: true, force: true });
  writeManifest(readManifest().filter(v => v.name !== arg));
  console.log('removed', arg);
} else if (cmd === 'build' && arg) {
  const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'voice-list.json'), 'utf8'));
  const DIR = path.join(OUT, arg);
  fs.mkdirSync(DIR, { recursive: true });
  const name = t => crypto.createHash('sha1').update(arg + '\n' + t).digest('hex').slice(0, 12) + '.mp3';
  const texts = [...new Set(Object.values(list).flat())];
  let made = 0, done = 0;
  for (let i = 0; i < texts.length; i += 2) {
    await Promise.all(texts.slice(i, i + 2).map(async t => {
      const f = path.join(DIR, name(t));
      if (!fs.existsSync(f)) { fs.writeFileSync(f, await synth(t, arg)); made++; }
      done++;
    }));
    process.stdout.write(`\r${done}/${texts.length}`);
  }
  const items = Object.fromEntries(Object.entries(list).map(([k, ts]) => [k, ts.map(t => ({ f: name(t), t }))]));
  const keep = new Set(Object.values(items).flat().map(x => x.f));
  for (const f of fs.readdirSync(DIR)) if (f.endsWith('.mp3') && !keep.has(f)) fs.unlinkSync(path.join(DIR, f));
  const made_at = new Date().toISOString();
  fs.writeFileSync(path.join(DIR, 'index.json'), JSON.stringify({ voice: arg, made: made_at, items }));
  const m = readManifest(), old = m.find(v => v.name === arg);
  const entry = { name: arg, label: label || (old && old.label) || arg, made: made_at };
  if (old) m[m.indexOf(old)] = entry; else m.push(entry);
  writeManifest(m);
  console.log(`\n${made} new files, ${texts.length} total, ${Object.keys(items).length} items -> audio/voice/${arg}/`);
} else {
  console.log('usage: node tools/make-voice.mjs voices | samples | build <voice-name>');
}
