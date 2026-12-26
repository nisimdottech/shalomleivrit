// Phase 9: complete nikud (all 14 marks including hatafim and hirik-male), shva nach & shva na,
// final letters, dagesh/shin-sin contrast, hataf & patach gnuva reading, and 10-stage curriculum integration.
const { load, errors } = require('./harness.cjs');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const J = (w, s) => JSON.parse(w.eval(`JSON.stringify(${s})`));
const tick = (ms = 60) => new Promise(r => setTimeout(r, ms));
const st = (o = {}) => ({ 'shalom-settings': Object.assign({ level: 2, levelSet: true, guided: false }, o) });

(async () => {
  // 1. Complete nikud data model & bug fixes
  let w = await load(st()), E = s => w.eval(s);
  ok(E('LEVELS.length === 10 && TESTED === 9 && ENRICH === 10'), '10-stage structure preserved');
  ok(E('VOWELS.length === 14'), 'all 14 nikud entries present');
  ok(E("MARK2V['ֳ'] === 'hataf-kamatz' && V[MARK2V['ֳ']].g === 'o'"), 'hataf-kamatz maps to group o, not a');
  ok(E("analyze('פִּיל').vowels.includes('hirik-male') && firstCV(WORDS.find(x => x.w === 'פִּיל')).v.id === 'hirik-male'"), 'hirik-male detected in analyze and firstCV');
  ok(E("analyze('אֳנִיָּה').vowels.includes('hataf-kamatz')"), 'hataf-kamatz detected in analyze');
  ok(E("DEF.vowels.length === 14 && ALL_VOWELS.length === 14"), 'DEF.vowels defaults to all 14 nikud');

  // 2. Legacy default migration vs custom vowel selection
  let wMig = await load({ 'shalom-settings': { level: 2, levelSet: true, vowels: ['kamatz', 'patach'] } });
  ok(wMig.eval('settings.vowels.length === 14'), 'legacy 2-vowel default migrates to all 14 nikud');
  let wCust = await load({ 'shalom-settings': { level: 2, levelSet: true, vowels: ['kamatz', 'patach', 'hirik'] } });
  ok(wCust.eval('settings.vowels.length === 3'), 'custom 3-vowel subset is preserved');

  // 3. Nikud explorer (#mixer): all 14 marks, example words, shva nach/na, guttural safety
  E("go('mixer')");
  ok(w.document.querySelectorAll('#mxVowels .vbtn').length === 15, 'mixer shows none + 14 nikud buttons');
  const shvaBtn = [...w.document.querySelectorAll('#mxVowels .vbtn')].find(b => b.textContent.includes('ְ'));
  shvaBtn.click();
  ok(E("mx.vowel === 'shva'"), 'selecting shva works');
  const exText = w.document.querySelector('#mxEx').textContent;
  ok(/שְׁוָא נָע/.test(exText) && /דְּבַשׁ/.test(exText) && /שְׁוָא נָח/.test(exText) && /יַלְדָּה/.test(exText), 'shva mixer shows both shva-na and shva-nach examples');
  // Clicking hataf switches non-guttural letter to alef; clicking non-guttural letter switches hataf to regular twin
  const hatafBtn = [...w.document.querySelectorAll('#mxVowels .vbtn')].find(b => b.textContent.includes('ֲ'));
  hatafBtn.click();
  ok(E("GUTTURALS.includes(mx.letter)"), 'hataf auto-selects a guttural letter');
  const betBtn = [...w.document.querySelectorAll('#mxLetters .lbtn')].find(b => b.textContent === 'בּ');
  betBtn.click();
  ok(E("mx.letter === 'bet' && mx.vowel === 'patach'"), 'non-guttural letter converts hataf to regular twin');

  // 4. All new listen variants
  for (const mode of ['finals', 'dagesh', 'vowel', 'v-a', 'v-i', 'v-e', 'v-o', 'v-u', 'shva']) {
    E(`roundV = '${mode}'; roundN = 4; go('listen')`);
    const opts = [...w.document.querySelectorAll('#lsChoices .opt')];
    ok(opts.length === 3 && new Set(opts.map(b => b.textContent)).size === 3, `listen/${mode}: 3 distinct options`);
    const right = opts.find(b => b.textContent === E('ls.cur.target.disp'));
    ok(!!right, `listen/${mode}: target is among choices`);
    if (mode === 'finals') ok(opts.some(b => ['ך', 'ם', 'ן', 'ף', 'ץ'].includes(b.textContent)), 'listen/finals offers final letters');
    if (mode === 'shva') ok(opts.some(b => b.textContent.includes('ְ')), 'listen/shva offers closed shva syllable');
    right.click(); await tick(450);
    ok(E('Object.keys(myStats).length > 0'), `listen/${mode}: records stats`);
  }

  // 5. Shva nach syllable rows
  E("roundV = 'shva-nach'; roundN = 2; go('rows')");
  const rwChips = [...w.document.querySelectorAll('#rwRow .chip')];
  ok(rwChips.length === 5 && rwChips.every(c => c.textContent.includes('ְ')), 'rows/shva-nach shows 5 closed shva syllables');

  // 6. Shva na first-sound (never offers segol/tsere 'e' distractor)
  E("roundV = 'shva-na'; roundN = 6; go('sound')");
  let shvaNaOk = true;
  for (let i = 0; i < 10; i++) {
    E('sd.q = 0; nextSound()');
    const chs = [...w.document.querySelectorAll('#sdChoices .opt')].map(b => b.textContent);
    if (chs.length !== 3 || chs.some(t => /[ֱֵֶ]/.test(t))) shvaNaOk = false;
  }
  ok(shvaNaOk, 'sound/shva-na: 3 choices and never offers segol/tsere as distractor');

  // 7. Read pools for shva, hataf, and patach gnuva
  for (const [v, rx] of [['shva', /ְ/], ['hataf', /[ֱֲֳ]/], ['gnuva', /[חעה]ַ$/]]) {
    E(`roundV = '${v}'; roundN = 3; go('read')`);
    ok(rx.test(E('rd.w.w')), `read/${v}: picks a word matching ${v}`);
  }

  // 8. Missing final letter drill
  E("roundV = 'finals'; roundN = 3; go('miss')");
  const msOpts = [...w.document.querySelectorAll('#msChoices .opt')].map(b => b.textContent);
  ok(msOpts.length === 3 && msOpts.some(t => ['ך', 'ם', 'ן', 'ף', 'ץ'].includes(t)), 'miss/finals offers final letters');

  // 9. Parent Settings: 7-column syllable map (incl. shva) + vowel quick buttons
  E("go('parent')");
  ok(w.document.querySelectorAll('#pMap .mh').length >= 7 && /שְׁוָא/.test(w.document.querySelector('#pMap').textContent), 'syllable map has 7 columns including shva');
  ok(w.document.querySelectorAll('#pVowels .tog').length === 14, 'parent vowel toggles show all 14 nikud');
  w.document.querySelector('#pBasicV').click();
  ok(J(w, 'settings.vowels').join() === 'kamatz,patach', 'basic vowels button sets kamatz+patach');
  w.document.querySelector('#pAllV').click();
  ok(E('settings.vowels.length === 14'), 'all vowels button restores all 14 nikud');

  // 10. Voice list contains all new words, parts, vowel names, and instructions
  const vl = J(w, 'voiceList()');
  ok(['vowel-hataf-patach', 'vowel-hirik-male', 'vowel-hataf-segol', 'vowel-hataf-kamatz',
      'ins-finals', 'ins-dagesh', 'ins-vowel', 'ins-shva', 'ins-shvaNa', 'ins-shvaNach', 'ins-missFinals', 'ins-hataf', 'ins-gnuva',
      'word-אגוז', 'word-שלחן', 'word-צהרים', 'word-שבוע'].every(k => !!vl[k]), 'all new voice keys in voiceList()');

  // 11. Hataf-kamatz is never expected in O-sound drills; vav+holam/holam-male renders as ווֹ (never bare וֹ)
  ok(E("withV('ו', V['holam-male']) === 'ווֹ' && withV('ו', V['holam']) === 'ווֹ'"), 'vav with holam/holam-male renders as ווֹ, not bare וֹ');
  ok(E("sylLabel('vav', 'o') === 'ווֹ' && !sylLabel('alef', 'o').includes('ֳ')"), 'sylLabel renders ווֹ for vav and excludes hataf-kamatz for O');
  let noHatafO = true, noBareVavO = true;
  for (const mode of ['v-o', 'vowel', 'syl']) {
    E(`roundV = '${mode}'; roundN = 4; go('listen')`);
    for (let i = 0; i < 60; i++) {
      E('ls.q = 0; nextListen()');
      const chs = [...w.document.querySelectorAll('#lsChoices .opt')].map(b => b.textContent);
      if (chs.some(t => t.includes('ֳ'))) noHatafO = false;
      if (chs.some(t => t === 'וֹ')) noBareVavO = false;
    }
  }
  E("roundV = null; roundN = 4; go('rows')");
  for (let i = 0; i < 30; i++) {
    E(`rw.q = ${i % 3}; nextRow()`);
    const chs = [...w.document.querySelectorAll('#rwRow .chip')].map(c => c.textContent);
    if (chs.some(t => t.includes('ֳ'))) noHatafO = false;
    if (chs.some(t => t === 'וֹ')) noBareVavO = false;
  }
  ok(noHatafO, 'listen (v-o/vowel/syl) and rows never expect hataf-kamatz for O sound');
  ok(noBareVavO, 'listen (v-o/vowel/syl) and rows never display bare וֹ (always ווֹ for vav+o)');
  ok(E("!soundPool().some(w => w.fc && w.fc.v.id === 'hataf-kamatz')"), 'soundPool excludes hataf-kamatz openings');
  E("go('mixer'); mx.letter = 'vav'; mx.vowel = 'holam-male'; renderMixer()");
  ok(w.document.querySelector('#mxCombo').textContent === 'ווֹ', 'mixer displays ווֹ for vav + holam-male');
  ok([...w.document.querySelectorAll('#mxVowels .vbtn')].every(b => b.textContent !== 'וֹ'), 'mixer vowel bar never shows bare וֹ');
  ok(E("phon('לִבְדֹּק') === 'לבדוק'"), 'phon maps לִבְדֹּק to unpointed לבדוק for livdok pronunciation');

  console.log(`phase9: ${pass} passed, ${fail} failed; page errors: ${errors.length}`, errors.slice(0, 5));
  process.exit(fail || errors.length ? 1 : 0);
})();
