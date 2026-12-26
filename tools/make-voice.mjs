// Builds the app's voice packs with Microsoft Azure Speech (the voices Edge uses: he-IL-AvriNeural,
// he-IL-HilaNeural) or Google Cloud Text-to-Speech (he-IL-...). The voice name picks the service.
//
//   node tools/make-voice.mjs voices              list Google's Hebrew voices
//   node tools/make-voice.mjs samples             one sample file per Google voice -> tools/samples/
//   node tools/make-voice.mjs build <voice-name> "<label>"   synthesise tools/voice-list.json -> audio/voice/<voice-name>/
//                                                            and list it in audio/voice/voices.json (the app's voice choice)
//   node tools/make-voice.mjs remove <voice-name>             take a voice out of the app
//
// Keys stay outside the project and are never printed:
//   Azure:  AZURE_TTS_KEY / %USERPROFILE%\.shalom-azure-key, region in AZURE_TTS_REGION / %USERPROFILE%\.shalom-azure-region
//   Google: GOOGLE_TTS_KEY / %USERPROFILE%\.shalom-tts-key
// tools/voice-list.json comes from the app: voiceList() in index.html.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'audio', 'voice');
const API = 'https://texttospeech.googleapis.com/v1';

function secret(env, file) {
  if (process.env[env]) return process.env[env].trim();
  const f = path.join(os.homedir(), file);
  if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8').trim();
  console.error(`Missing: set ${env} or save it in ${f}`);
  process.exit(1);
}
let googleKey = null;
const KEY = () => googleKey || (googleKey = secret('GOOGLE_TTS_KEY', '.shalom-tts-key'));

async function call(url, body) {
  const r = await fetch(`${API}${url}${url.includes('?') ? '&' : '?'}key=${encodeURIComponent(KEY())}`,
    body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${r.status} ${(j.error && j.error.message) || r.statusText}`);
  return j;
}
const isAzure = voice => /Neural$/.test(voice);
const xml = s => s.replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]);
// words where Azure picks the wrong Hebrew stress (פיצה as verb piTZA instead of food PItza; קמץ as mileil instead of milra)
const AZURE_IPA = [[/פ[ִּ]*יצ[ַָ]?ה/g, 'ˈpi.tsa'], [/קָ?מָ?ץ/g, 'ka.ˈmats']];
const azureSsml = s => {
  let out = xml(s);
  for (const [re, ph] of AZURE_IPA) out = out.replace(re, m => `<phoneme alphabet="ipa" ph="${ph}">${m}</phoneme>`);
  return out;
};
let azure = null, azureNext = 0;
async function azureSynth(text, voice) {
  azure = azure || { key: secret('AZURE_TTS_KEY', '.shalom-azure-key'), region: secret('AZURE_TTS_REGION', '.shalom-azure-region') };
  // free tier (F0): 20 requests a minute
  const wait = azureNext - Date.now(); azureNext = Math.max(Date.now(), azureNext) + 3100;
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  const r = await fetch(`https://${azure.region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: 'POST',
    headers: { 'Ocp-Apim-Subscription-Key': azure.key, 'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3', 'User-Agent': 'shalom-voice-pack' },
    // a little slower than normal, like the app's default speed for Edge (0.85)
    body: `<speak version="1.0" xml:lang="he-IL"><voice name="${voice}"><prosody rate="-15%">${azureSsml(text)}</prosody></voice></speak>`
  });
  if (!r.ok) throw new Error(`${r.status} ${await r.text().catch(() => '')}`.trim());
  return Buffer.from(await r.arrayBuffer());
}
async function synth(text, voice) {
  for (let attempt = 1; ; attempt++) {
    try {
      if (isAzure(voice)) return await azureSynth(text, voice);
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
  const hashKey = t => isAzure(arg) && azureSsml(t) !== xml(t) ? azureSsml(t) : t;
  const name = t => crypto.createHash('sha1').update(arg + '\n' + hashKey(t)).digest('hex').slice(0, 12) + '.mp3';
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
  // Azure (Edge) voices handle letter names and syllables with the approved spellings; Google's guess at them
  const entry = { name: arg, label: label || (old && old.label) || arg, made: made_at, fragments: isAzure(arg) };
  if (old) m[m.indexOf(old)] = entry; else m.push(entry);
  writeManifest(m);
  console.log(`\n${made} new files, ${texts.length} total, ${Object.keys(items).length} items -> audio/voice/${arg}/`);
} else {
  console.log('usage: node tools/make-voice.mjs voices | samples | build <voice-name>');
}
