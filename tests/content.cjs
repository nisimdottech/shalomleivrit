// content checker: the Hebrew content in content.js, checked before a child ever sees it.
// Errors fail the test; warnings are printed for a person to look at. With --report: what each text needs to be read.
//   node content.cjs ..            check
//   node content.cjs .. --report   also list, for every sentence and story, its letters, nikud and length
const fs = require('fs'), path = require('path');
const { load, errors: pageErrors, REPO } = require('./harness.cjs');
const REPORT = process.argv.includes('--report');
const errors = [], warnings = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);
const warn = (where, msg) => warnings.push(`${where}: ${msg}`);

// Hebrew letters and marks
const LETTER = /[א-ת]/;
const VOWEL = /[ְ-ׇֻ]/;       // shva, hataf, hirik … kubutz, kamatz katan (05BA holam for vav counts as holam)
const MARK = /[֑-ׇ]/;
const SHIN = 'ש', SHIN_DOT = 'ׁ', SIN_DOT = 'ׂ', DAGESH = 'ּ', HOLAM = 'ֹ', HOLAM_VAV = 'ֺ';
// split a word into letters with their marks
const clusters = w => { const out = []; for (const ch of w) { if (LETTER.test(ch)) out.push({ ch, m: '' }); else if (MARK.test(ch) && out.length) out[out.length - 1].m += ch; } return out; };
const vowelsOf = m => [...m].filter(c => VOWEL.test(c));

// one Hebrew text (a word, a sentence, a line of a story): the checks every text gets
function checkText(where, t) {
  if (typeof t !== 'string') return;
  const text = t.replace(/[\^|_]/g, '');
  if (!LETTER.test(text)) return;                       // pictures, ids
  if (/[A-Za-z0-9]/.test(text)) err(where, `Latin letters or digits in "${t}"`);
  if (/ {2}|^ | $/.test(t.replace(/[\^|]/g, ''))) err(where, `extra spaces in "${t}"`);
  for (const word of text.split(/[\s־]+/)) {
    const cs = clusters(word);
    if (!cs.length) continue;
    const pointed = cs.some(x => vowelsOf(x.m).length);
    cs.forEach((c, i) => {
      const v = vowelsOf(c.m);
      if (v.length > 1) err(where, `two vowels on one letter in "${word}"`);
      if (pointed && c.ch === SHIN && !c.m.includes(SHIN_DOT) && !c.m.includes(SIN_DOT)) err(where, `ש without its dot (שׁ or שׂ) in "${word}"`);
      if (v.length || c.m.includes(HOLAM_VAV)) return;
      // a letter with no vowel is fine at the end of the word, as a silent א / ה, as a vowel letter (י after i/e, ו with its dot),
      // and in a word written without nikud on purpose
      const last = i === cs.length - 1, prev = cs[i - 1], next = cs[i + 1];
      if (last || !pointed) return;                        // a whole word without nikud (ktiv male) is deliberate
      // the vowel is the ו after the letter: וֹ (holam male) or וּ (shuruk)
      if (next && next.ch === 'ו' && vowelsOf(next.m).every(v => v === HOLAM) && (next.m.includes(HOLAM) || next.m.includes(DAGESH) || next.m.includes(HOLAM_VAV))) return;
      if (c.ch === 'א' || c.ch === 'ה') return;
      if (c.ch === 'ו' && (c.m.includes(DAGESH) || c.m.includes(HOLAM))) return;
      if (c.ch === 'י' && prev && /[ִֵֶ]/.test(prev.m)) return;
      if (c.ch === 'י' && next && next.ch === 'ו' && i === cs.length - 2) return;   // the silent י of ָיו (אַחֲרָיו)
      err(where, `a letter without nikud (${c.ch}) in "${word}"`);
    });
  }
}
// every string anywhere inside a piece of content
function eachString(x, where, fn) {
  if (typeof x === 'string') return fn(where, x);
  if (Array.isArray(x)) return x.forEach((y, i) => eachString(y, `${where}[${i}]`, fn));
  if (x && typeof x === 'object') Object.entries(x).forEach(([k, y]) => eachString(y, `${where}.${k}`, fn));
}

(async () => {
  const w = await load({ 'shalom-adult': false });
  const E = s => w.eval(s);
  const C = JSON.parse(E('JSON.stringify({ THEMES, THEME_ORDER, WORDS, SENTENCES, GAPS, STORIES, FORMS, PATTERNS, WHO, TALKS, LONG_STORIES, drawn: Object.keys(DRAWN) })'));
  const plain = s => s.replace(/[֑-ׇ|^]/g, '');

  // 1. every text
  // the app makes some texts itself (a long story's lines and its partly pointed version, from raw): only what is written here is checked
  const drop = (list, ...keys) => list.map(x => Object.fromEntries(Object.entries(x).filter(([k]) => !keys.includes(k))));
  const written = Object.assign({}, C, { LONG_STORIES: C.LONG_STORIES.map(({ raw, qs }) => ({ raw, qs })),
    WORDS: drop(C.WORDS, 'w'), SENTENCES: drop(C.SENTENCES, 'words'), GAPS: drop(C.GAPS, 'full', 'words') });
  for (const [name, list] of Object.entries(written)) if (name !== 'drawn' && name !== 'THEME_ORDER') eachString(list, name, checkText);

  // 2. the word bank
  const byWord = new Map(), byPlain = new Map(), words = new Set(C.WORDS.map(x => x.w));
  C.WORDS.forEach(x => {
    const where = `WORDS ${x.w}`;
    if (byWord.has(x.w)) err(where, `the word is in the bank twice (${byWord.get(x.w)} and ${x.t})`); else byWord.set(x.w, x.t);
    if (!C.THEMES[x.t]) err(where, `unknown theme ${x.t}`);
    if (x.s.split('|').some(p => !LETTER.test(p))) err(where, `an empty or letterless syllable in "${x.s}"`);
    if (/^[a-z][\w-]*$/i.test(x.e) && !C.drawn.includes(x.e)) err(where, `no drawn picture called "${x.e}"`);
    if ((x.g === 'f' || x.g === 'fp') && x.of && !words.has(x.of)) err(where, `its masculine pair "${x.of}" is not in the bank`);
    const p = plain(x.w); (byPlain.get(p) || byPlain.set(p, []).get(p)).push(x.w);
  });
  for (const [p, list] of byPlain) if (list.length > 1) {
    const pair = list.length === 2 && C.WORDS.some(x => list.includes(x.w) && list.includes(x.of || x.fem));
    if (!pair) warn(`WORDS ${p}`, `${list.join(' / ')} look the same without nikud: their practice is counted together`);
  }
  // one picture for two words of a theme that are not a pair: a board could show the right answer twice
  const byPic = new Map();
  C.WORDS.forEach(x => { const k = x.t + ' ' + x.e; (byPic.get(k) || byPic.set(k, []).get(k)).push(x); });
  for (const list of byPic.values()) if (list.length > 1) {
    const ws = list.map(x => x.w), paired = list.every(x => ws.includes(x.of) || list.some(y => y.of === x.w));
    if (!paired) warn(`WORDS ${list[0].t}`, `${ws.join(' / ')} share the picture ${list[0].e}`);
  }
  for (const [look, order] of Object.entries(C.THEME_ORDER)) {
    const themes = Object.keys(C.THEMES);
    if (order.length !== themes.length || themes.some(t => !order.includes(t))) err(`THEME_ORDER ${look}`, 'does not list every theme once');
  }

  // 3. questions: one right answer, different from the others
  const choices = (where, a, o) => {
    if (!a) err(where, 'no right answer');
    if (o.includes(a)) err(where, `the right answer "${a}" is also offered as wrong`);
    if (new Set(o).size !== o.length) err(where, 'the same wrong answer twice');
    if (!o.length) err(where, 'no wrong answers to choose from');
  };
  C.GAPS.forEach(g => { const where = `GAPS ${g.s}`; if ((g.s.match(/_/g) || []).length !== 1) err(where, 'needs exactly one _'); choices(where, g.a, g.o); });
  C.STORIES.forEach(s => choices(`STORIES ${s.id}`, s.a, s.o));
  C.LONG_STORIES.forEach(s => s.qs.forEach((q, i) => choices(`LONG_STORIES ${s.id} question ${i + 1}`, q.a, q.o)));
  const ids = C.STORIES.map(s => s.id).concat(C.LONG_STORIES.map(s => s.id));
  if (new Set(ids).size !== ids.length) err('STORIES', 'two stories share an id: their progress would be counted together');

  // 4. sound: every item the app can say has a file in every voice pack
  const voices = JSON.parse(fs.readFileSync(path.join(REPO, 'audio/voice/voices.json'), 'utf8'));
  const keys = JSON.parse(E('JSON.stringify([...new Set(allVoiceItems().map(it => it.key))])'));
  for (const v of voices) {
    const items = JSON.parse(fs.readFileSync(path.join(REPO, 'audio/voice', v.name, 'index.json'), 'utf8')).items || {};
    const missing = keys.filter(k => !items[k]);
    if (missing.length) err(`voice ${v.name}`, `${missing.length} items have no sound: ${missing.slice(0, 8).join(', ')}${missing.length > 8 ? ' …' : ''}`);
  }

  // 5. the report: what each text needs from the reader
  if (REPORT) {
    const need = t => {
      const letters = new Set(), marks = new Set(); let syl = 0;
      for (const word of plainWords(t)) { const cs = clusters(word); syl = Math.max(syl, cs.filter(c => vowelsOf(c.m).length && !/[ְ]/.test(c.m)).length);
        cs.forEach(c => { letters.add(c.ch); vowelsOf(c.m).forEach(v => marks.add(v)); if (c.m.includes(DAGESH)) marks.add(DAGESH); }); }
      return { letters: [...letters].sort().join(''), marks: [...marks].map(m => '◌' + m).join(' '), words: plainWords(t).length, syl };
    };
    const plainWords = t => t.replace(/[\^|.,?!:]/g, '').split(/\s+/).filter(Boolean);
    const row = (label, t) => { const n = need(t); console.log(`${label}\t${n.words} words\tlongest ${n.syl} syllables\t${n.letters}\t${n.marks}`); };
    console.log('\n— sentences —'); C.SENTENCES.forEach(s => row(s.s, s.s));
    console.log('\n— stories —'); C.STORIES.forEach(s => row(`story ${s.id}`, s.lines.join(' ')));
    console.log('\n— long stories —'); C.LONG_STORIES.forEach(s => row(`story ${s.id}`, s.lines.join(' ')));
  }

  warnings.forEach(x => console.log('WARN', x));
  errors.forEach(x => console.log('ERROR', x));
  console.log(`content: ${errors.length} errors, ${warnings.length} warnings (${C.WORDS.length} words, ${C.SENTENCES.length} sentences, ${C.GAPS.length} gaps, ${C.STORIES.length + C.LONG_STORIES.length} stories); page errors: ${pageErrors.length}`);
  process.exit(errors.length || pageErrors.length ? 1 : 0);
})().catch(e => { console.log('TEST ERROR', e.stack); process.exit(1); });
