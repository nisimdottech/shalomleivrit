// Phase 3: setup and Settings in the learner's language, how to address the learner, and the masculine/feminine activity.
const { execSync } = require('child_process');
const { load, errors, REPO } = require('./harness.cjs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const tap = (w, sel) => { const b = w.document.querySelector(sel); if (!b) throw new Error('no ' + sel); b.click(); };
const chip = (w, box, id) => tap(w, `#${box} button[data-id="${id}"]`);
const txt = (w, sel) => (w.document.querySelector(sel) || { textContent: '' }).textContent;
let before = null;
// the kids' look as last changed on purpose (bc15443, level 10): move this when the kids' look changes on purpose.
// A copy without that commit cannot compare: say so, so a skipped comparison is never silent.
try { before = execSync('git show bc15443:index.html', { cwd: REPO, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); }
catch (e) { console.log('SKIPPED: kids-look comparison (commit bc15443 not in this copy)'); }
(async () => {
  // 1. setup: Hebrew questions, help in English until a native language is chosen, then in that language
  let w = await load(), E = s => w.eval(s);
  ok(E('current') === 'who', 'fresh device opens on setup');
  ok(/מִי לוֹמֵד/.test(txt(w, '#whoTitle')) && /Who is learning/.test(txt(w, '#whoTitle')), 'setup title in Hebrew with English help before a choice');
  ok(/אֵיךְ לִפְנוֹת/.test(txt(w, '#whoGQ')), 'address question in Hebrew');
  ok(!/gender|sex/i.test(txt(w, '#who')), 'setup never says gender or sex');
  ok(/masculine or feminine/.test(txt(w, '#whoGQ')), 'address question says masculine or feminine in English');
  ok(/אַתָּה/.test(txt(w, '#whoG')) && /Masculine/.test(txt(w, '#whoG')) && /אַתְּ/.test(txt(w, '#whoG')) && /Feminine/.test(txt(w, '#whoG')), 'address choices: אַתָּה Masculine, אַתְּ Feminine');
  chip(w, 'whoNative', 'ru');
  ok(/Кто учится/.test(txt(w, '#who')) && /мужском или женском/.test(txt(w, '#whoGQ')) && /Мужской род/.test(txt(w, '#whoG')), 'after Russian: help lines in Russian');
  chip(w, 'whoAge', 'adult');
  ok(E("document.querySelector('#whoGo').disabled") === true, 'Start waits for the address choice');
  chip(w, 'whoG', 'f');
  ok(E("document.querySelector('#whoGo').disabled") === false, 'Start ready once all three are answered');
  tap(w, '#whoGo');
  ok(E('settings.learner.g') === 'f' && E('settings.learner.native') === 'ru', 'address choice saved: f');
  ok(E("lesson.steps.map(s=>s.skill).join()") === 'letters,nikud,words,long,sentences,plain,gender,vocab', 'placement on the language track scores masculine/feminine');

  // a Hebrew speaker sees no help lines on setup
  w = await load(); E = s => w.eval(s);
  chip(w, 'whoNative', 'he');
  ok(!w.document.querySelector('#who .en'), 'Hebrew speaker: no help lines on setup');
  ok(/אַתָּה/.test(txt(w, '#whoG')) && !/Masculine/.test(txt(w, '#whoG')), 'Hebrew speaker: Hebrew choices only');
  // each help language on the address question
  for (const [nat, word] of [['fr', 'Féminin'], ['es', 'Femenino'], ['ar', 'المؤنث'], ['en', 'Feminine']]) {
    w = await load(); E = s => w.eval(s); chip(w, 'whoNative', nat);
    ok(txt(w, '#whoG').includes(word), `${nat}: address choice reads ${word}`);
  }

  // 2. the activity: masculine and feminine forms
  const forms = { 'shalom-settings': { level: 6, levelSet: true, guided: false, learner: { native: 'en', age: 'adult', ui: 'help', g: 'f' } } };
  w = await load(forms); E = s => w.eval(s);
  ok(E('FORMS.length') >= 24, 'at least 24 sentences: ' + E('FORMS.length'));
  ok(['subj', 'obj', 'me'].every(k => E(`FORMS.some(x => x.k === '${k}')`)), 'subject, object and "I" sentences');
  ok(E("FORMS.every(x => x.words.filter(t => t === '_').length === 1 && x.a !== x.o)"), 'every sentence has one slot and two different forms');
  ok(E("FORMS.filter(x => x.k === 'me').every(x => formParts(x).a === x.o && formParts(x).e.startsWith('🙋‍♀️'))"), 'addressed as אַתְּ: "I" sentences answer in the feminine');
  E("settings.learner.g = 'm'");
  ok(E("FORMS.filter(x => x.k === 'me').every(x => formParts(x).a === x.a && formParts(x).e.startsWith('🙋‍♂️'))"), 'addressed as אַתָּה: "I" sentences answer in the masculine');
  ok(E("FORMS.filter(x => x.k !== 'me').every(x => formParts(x).a === x.a)"), 'subject and object sentences do not depend on the learner');
  E("delete settings.learner.g");
  ok(E("formPool().every(x => x.k !== 'me')"), 'no address chosen: "I" sentences left out');
  E("settings.learner.g = 'f'");
  ok(E("[...document.querySelectorAll('#freeMenu .act b')].some(b => /הַצּוּרָה הַנְּכוֹנָה/.test(b.textContent))"), 'the activity is offered at level 6 on the language track');
  E("go('form')");
  ok(E('current') === 'form' && E("document.querySelectorAll('#fmChoices button').length") === 2, 'the activity shows two choices');
  ok(E("document.querySelectorAll('#fmText .gapSlot').length") === 1, 'the sentence has one slot');
  let rounds = 0;
  while (E("current === 'form'") && rounds < 8) {
    const right = E('formParts(fm.x).a');
    const btns = [...w.document.querySelectorAll('#fmChoices button')];
    const wrong = btns.find(b => b.textContent !== right), good = btns.find(b => b.textContent === right);
    if (rounds === 0) { wrong.click(); await sleep(400); }
    good.click(); await sleep(700);
    ok(!w.document.querySelector('#fmNext').classList.contains('hidden'), `round ${rounds}: Next shown after the right form`);
    tap(w, '#fmNext'); await sleep(50); rounds++;
  }
  ok(rounds === 6 && E('current') !== 'form', 'six sentences, then the end: ' + rounds);
  const st = JSON.parse(E("JSON.stringify(myStats)"));
  const fk = Object.keys(st).filter(k => k.startsWith('form-'));
  ok(fk.length >= 5, 'answers recorded per sentence: ' + fk.length);
  ok(Object.values(st).filter((s, i) => Object.keys(st)[i].startsWith('form-')).some(s => s.w === 1), 'a first wrong try counts as wrong');

  // reading track: no masculine/feminine activity, no probe
  w = await load({ 'shalom-settings': { level: 6, levelSet: true, guided: false, learner: { native: 'he', age: 'child', ui: 'he' } } }); E = s => w.eval(s);
  ok(!E("[...document.querySelectorAll('#freeMenu .act b')].some(b => /הַצּוּרָה הַנְּכוֹנָה/.test(b.textContent))"), 'reading track: activity not offered');

  // 3. placement: the agreement probe sets its own skill
  w = await load(); E = s => w.eval(s);
  chip(w, 'whoNative', 'fr'); chip(w, 'whoAge', 'teen'); chip(w, 'whoG', 'm'); tap(w, '#whoGo');
  for (let i = 0; i < 6; i++) E('finish([true,true,true,true])');
  ok(E('current') === 'form', 'after reading, the masculine/feminine probe: ' + E('current'));
  E('finish([true,true,true,false,false,false])');
  ok(E('current') === 'meaning', 'then vocabulary');
  E('finish([true,true,true,true,true,true])');
  ok(Math.abs(E('settings.skills.gender') - 0.5) < 1e-9, 'masculine/feminine score stored: ' + E('settings.skills.gender'));
  ok(/Masculin et féminin|masculin/i.test(txt(w, '#plSkills')) && /זָכָר וּנְקֵבָה/.test(txt(w, '#plSkills')), 'results row named in Hebrew with French help');

  // 4. Settings in the learner's language (adults' look)
  for (const [nat, word, sync] of [['es', 'Progreso', 'Sincronización'], ['ru', 'Прогресс', 'Синхронизация'], ['ar', 'التقدّم', 'المزامنة'], ['fr', 'Progrès', 'Synchronisation'], ['en', 'Progress', 'Sync']]) {
    w = await load({ 'shalom-settings': { level: 3, levelSet: true, guided: true, learner: { native: nat, age: 'adult', ui: 'help', g: 'f' } } }); E = s => w.eval(s);
    E("go('parent')");
    const t = txt(w, '#parent');
    ok(t.includes(word) && t.includes(sync), `${nat}: Settings headings with help in that language`);
    ok(w.document.querySelector('#parent .en').dir === (nat === 'ar' ? 'rtl' : 'ltr'), `${nat}: help line direction`);
  }
  // the address can be changed in Settings
  w = await load({ 'shalom-settings': { level: 3, levelSet: true, guided: true, learner: { native: 'en', age: 'adult', ui: 'help', g: 'f' } } }); E = s => w.eval(s);
  E("go('parent')");
  ok(E("getComputedStyle(document.querySelector('#pAddrBox')).display") !== 'none', 'Settings show how to address the learner');
  ok(E("document.querySelector('#pAddr .on').textContent").includes('אַתְּ'), 'current choice marked: אַתְּ');
  [...w.document.querySelectorAll('#pAddr button')].find(b => b.textContent.includes('אַתָּה')).click();
  ok(E('settings.learner.g') === 'm', 'switching in Settings saves m');
  ok(E("document.querySelector('#pAddr .on').textContent").includes('אַתָּה'), 'Settings show the new choice');
  // help off: Hebrew only
  w = await load({ 'shalom-settings': { level: 3, levelSet: true, guided: true, learner: { native: 'en', age: 'adult', ui: 'he', g: 'm' } } }); E = s => w.eval(s);
  E("go('parent')");
  ok(!w.document.querySelector('#parent .en:not(.pTitleEn)') || ![...w.document.querySelectorAll('#parent .en')].some(n => n.closest('.pane')), 'help off: no help lines in the panes');

  // 5. the kids' look: Settings text exactly as before
  if (before) {
    const legacy = { 'shalom-settings': { level: 5, levelSet: true, letters: ['alef', 'bet'], passed: [4] } };
    const now = await load(legacy), old = await load(legacy, before);
    now.eval("go('parent')"); old.eval("go('parent')");
    ok(!now.document.querySelector('#parent .en'), 'kids: no help lines in Settings');
    const vis = d => [...d.querySelectorAll('#parent :is(h3,b,p,button)')].filter(n => !n.closest('.adultOnly') && !n.closest('#pAddrBox') && !n.closest('#pVowels') && n.id !== 'pAllV' && n.id !== 'pBasicV' && n.id !== 'storageWarn' && !n.closest('#statsConfirm')).map(n => n.textContent.trim().replace(/^\d+ מילים/, 'N מילים').replace(/מתוך \d+ צלילים/, 'מתוך N צלילים').replace(/את \d+ שנשארו/, 'את N שנשארו')).join('|');   // the word and sound counts grow with the word bank and instruction audio
    ok(vis(now.document) === vis(old.document), 'kids: Settings texts same as before');
    ok(now.eval("getComputedStyle(document.querySelector('#pAddrBox')).display") === 'none', 'kids without a learner: no address box');
  }

  console.log(`phase3: ${pass} passed, ${fail} failed; page errors: ${errors.length}`, errors.slice(0, 5));
  process.exit(fail || errors.length ? 1 : 0);
})();
