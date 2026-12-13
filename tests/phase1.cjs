const { load, errors } = require('./harness.cjs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const tap = (w, sel) => { const b = w.document.querySelector(sel); if (!b) throw new Error('no ' + sel); b.click(); };
const chip = (w, box, id) => tap(w, `#${box} button[data-id="${id}"]`);
(async () => {
  // 1. new adult English speaker: native first, then age; adult look, language track, vocabulary tested
  let w = await load(); let E = s => w.eval(s);
  ok(E('current') === 'who', 'fresh device opens on who-is-learning, got ' + E('current'));
  ok(E("document.querySelector('#whoGo').disabled") === true, 'continue disabled before answers');
  ok(E("getComputedStyle(document.querySelector('#whoUiBox')).display") === 'none', 'app language hidden before age');
  chip(w, 'whoNative', 'en'); chip(w, 'whoAge', 'adult'); chip(w, 'whoG', 'f');
  ok(E("document.querySelector('#whoUiBox').style.display") === '', 'app language shown for adult');
  ok(E("document.querySelector('#whoUi button.on').dataset.id") === 'help', 'help in their language is on by default for an English speaker');
  tap(w, '#whoGo');
  ok(E('track()') === 'language' && E('look()') === 'adult' && E('uiLang()') === 'en', 'adult English speaker: language track, adult look, English');
  ok(E('settings.guided') === true, 'new learner starts guided');
  ok(E("lesson && lesson.mode") === 'place' && E('current') === 'listen', 'placement starts at letters');
  ok(E("lesson.steps.map(s=>s.skill).join()") === 'letters,nikud,words,long,sentences,plain,gender,vocab', 'language track probes include agreement and vocabulary');
  E('finish([true,true,true,true])'); E('finish([true,true,true,true])');
  ok(E('current') === 'pick', 'short words next');
  E('finish([true,false,false,true])');   // 50%: reading stops, level 4
  ok(E('current') === 'meaning', 'reading stopped at short words, vocabulary still tested; got ' + E('current'));
  E('finish([true,true,true,true,true,false])');
  ok(E('current') === 'placed', 'results screen shown');
  const sk = JSON.parse(E('JSON.stringify(settings.skills)'));
  ok(sk.letters === 1 && sk.nikud === 1 && sk.words === 0.5 && Math.abs(sk.vocab - 5 / 6) < 1e-9 && !('long' in sk) && !('plain' in sk) && sk.level === 4, 'skill scores stored: ' + JSON.stringify(sk));
  ok(E('settings.level') === 4 && E('settings.levelSet') === true, 'level 4 set');
  ok(E("document.querySelector('#placed').dir") === 'rtl', 'results stay Hebrew first, right to left');
  ok(E("document.querySelectorAll('#plSkills .skill').length") === 8, 'eight skill rows incl. agreement and vocabulary');
  ok(/Short words/.test(E("document.querySelector('#plSkills').textContent")) && /not tested|–/.test(E("document.querySelector('#plSkills').textContent")), 'rows labelled, untested shown as dash');
  ok(/הַגְדָּרוֹת/.test(E("document.querySelector('#parentBtn').textContent")), 'settings button says Settings, in Hebrew');
  ok(E("document.documentElement.dataset.look") === 'adult', 'adult look attribute set');
  E("document.querySelector('#parentBtn').dispatchEvent(new MouseEvent('pointerdown', {bubbles:true, cancelable:true}))");
  ok(E('current') === 'parent', 'adult opens settings with a tap');
  ok(/Settings/.test(E("document.querySelector('#parent .title').textContent")), 'settings screen title');
  ok(/English/.test(E("document.querySelector('#pWho').textContent")), 'settings shows who is learning');
  tap(w, '#plGo'); // not visible but handler works
  ok(E("lesson && lesson.mode") === 'lesson', 'Start begins the daily lesson');
  E("go('home')");
  ok(E("document.querySelector('.parentHint').style.display") === 'none', 'parents hint hidden for adults');
  ok(E("[...document.querySelectorAll('#freeMenu .act b')].some(b=>/מָה זֶה אוֹמֵר/.test(b.textContent))") === false || E('settings.guided'), 'guided home');
  E('settings.guided=false; ENTER.home()');
  ok(E("[...document.querySelectorAll('#freeMenu .act b')].some(b=>/מָה זֶה אוֹמֵר/.test(b.textContent))"), 'vocabulary activity offered on the language track at level 4');

  // 2. Hebrew-speaking child: reading track, kids look, no vocabulary probe, all passed -> level 8
  w = await load(); E = s => w.eval(s);
  chip(w, 'whoNative', 'he'); chip(w, 'whoAge', 'child'); chip(w, 'whoG', 'm');
  ok(E("document.querySelector('#whoUiBox').style.display") === 'none', 'no app language for a child');
  tap(w, '#whoGo');
  ok(E('track()') === 'reading' && E('look()') === 'kids' && E('uiLang()') === 'he', 'Hebrew child: reading track, kids look');
  ok(E("lesson.steps.map(s=>s.skill).join()") === 'letters,nikud,words,long,sentences,plain', 'reading track: no vocabulary probe');
  for (let i = 0; i < 5; i++) E('finish([true,true,true,true])');
  E('finish([false,false,true])');   // no nikud weak: scored only
  ok(E('current') === 'placed' && E('settings.level') === 8, 'all reading passed: level 8 (stories), got ' + E('settings.level'));
  ok(Math.abs(E('settings.skills.plain') - 1 / 3) < 1e-9, 'no-nikud score kept');
  ok(/הוֹרִים/.test(E("document.querySelector('#parentBtn').textContent")), 'kids keep the parents button');
  E("document.querySelector('#parentBtn').dispatchEvent(new MouseEvent('pointerdown', {bubbles:true, cancelable:true}))");
  ok(E('current') !== 'parent', 'kids: a tap does not open settings');
  await sleep(2100);
  ok(E('current') === 'parent', 'kids: the hold still opens settings');

  // 3. child from France: language track, kids look; letters fail -> level 1, vocabulary still tested
  w = await load(); E = s => w.eval(s);
  chip(w, 'whoNative', 'fr'); chip(w, 'whoAge', 'child'); chip(w, 'whoG', 'f'); tap(w, '#whoGo');
  ok(E('track()') === 'language' && E('look()') === 'kids', 'French child: language track, kids look');
  E('finish([false,false,true,false])');
  ok(E('current') === 'meaning', 'letters failed: straight to vocabulary');
  E('finish([true,true,false,false,false,false])');
  ok(E('settings.level') === 1 && E("JSON.stringify(Object.keys(settings.skills).sort())") === JSON.stringify(['at', 'letters', 'level', 'vocab']), 'level 1, only tested skills stored');
  ok(E("document.querySelector('#placed').dir") === 'rtl', 'child results in Hebrew');

  // 4. a device used before this: asked who is learning once; the home button skips it and nothing changes
  w = await load({ 'shalom-settings': { levelSet: true, level: 5, guided: false }, 'shalom-stats': { 'word-דג': { n: 3, w: 0, label: 'דָּג' } } }); E = s => w.eval(s);
  ok(E('current') === 'who', 'existing user is asked who is learning once, got ' + E('current'));
  ok(E('settings.whoAsked') === true && E("JSON.parse(localStorage.getItem('shalom-settings')).whoAsked") === true, 'the ask is remembered');
  E("document.querySelector('#who .home').click()");
  ok(E('current') === 'home', 'home button skips the setup, got ' + E('current'));
  w = await load({ 'shalom-settings': { levelSet: true, level: 5, guided: false, whoAsked: true }, 'shalom-stats': { 'word-דג': { n: 3, w: 0, label: 'דָּג' } } }); E = s => w.eval(s);
  ok(E('current') === 'home', 'existing user already asked opens on home, got ' + E('current'));
  ok(E('settings.learner') === null && E('settings.level') === 5 && E('settings.guided') === false && E('look()') === 'kids' && E('track()') === 'reading', 'existing user kept as before');
  ok(E("document.querySelector('#freeMenu .startLink').textContent").includes('מֵאֵיפֹה'), 'start link in Hebrew');
  // old first-visit-without-level device (no stats, no level) gets the intake instead of the old start screen
  w = await load({ 'shalom-settings': { theme: 'dark' } }); E = s => w.eval(s);
  ok(E('current') === 'who', 'device with settings but no level yet: intake');
  // the old start screen's check still runs and lands on results
  w = await load({ 'shalom-settings': { levelSet: true, level: 2 } }); E = s => w.eval(s);
  E("go('start')"); E("startPlacement()");
  for (let i = 0; i < 2; i++) E('finish([true,true,true,true])');
  E('finish([false,false,false,false])');
  ok(E('current') === 'placed' && E('settings.level') === 4, 'existing user placement from start screen works');

  // 5. the new activity works with real taps
  w = await load({ 'shalom-settings': { levelSet: true } }); E = s => w.eval(s);
  // audio never finishes in the test browser (the pick activity waits the same way), so sounds end at once here
  E("Sound.play = async () => true; Cue.good = Cue.bad = async () => true");
  E("roundN = 3; go('meaning')");
  ok(E("document.querySelectorAll('#mnChoices button').length") === 4, 'four pictures');
  let distinct = true;
  for (let q = 0; q < 3; q++) {
    const pics = E("[...document.querySelectorAll('#mnChoices button')].map(b=>b.innerHTML)");
    if (new Set(pics).size !== pics.length) distinct = false;
    E("[...document.querySelectorAll('#mnChoices button')].find(b=>b.innerHTML===picHTML(mn.w.e)).click()");
    for (let i = 0; i < 40 && E('current') === 'meaning' && E('mn.q') === q; i++) await sleep(100);
  }
  ok(distinct, 'pictures on one question are all different');
  ok(E('current') === 'end', 'meaning round ends, got ' + E('current') + ' q=' + E('mn.q'));
  ok(E("Object.keys(myStats).filter(k=>k.startsWith('mean-')).length") === 3, 'answers recorded under mean- keys');
  // wrong pick first: not counted as first try
  E("roundN = 1; go('meaning')");
  E("[...document.querySelectorAll('#mnChoices button')].find(b=>b.innerHTML!==picHTML(mn.w.e)).click()");
  await sleep(300);
  E("[...document.querySelectorAll('#mnChoices button')].find(b=>b.innerHTML===picHTML(mn.w.e)).click()");
  for (let i = 0; i < 40 && E('current') === 'meaning'; i++) await sleep(100);
  ok(E("JSON.stringify(mn.results)") === '[false]', 'wrong first pick counts as a miss');

  // 6. sync carries the new settings
  ok(E("SYNC_KEYS.includes('learner') && SYNC_KEYS.includes('skills')"), 'learner and skills are synced');
  E("settings.learner = {native:'ru', age:'teen', ui:'en'}; saveSettings()");
  ok(E("settingsKT.learner") > 0, 'learner change stamped for sync');
  ok(E('look()') === 'adult' && E('track()') === 'language' && E('uiLang()') === 'ru', 'teen Russian speaker: adult look, language track, help in Russian');

  console.log(`phase1: ${pass} passed, ${fail} failed; page errors: ${errors.length}`, errors.slice(0, 5));
  process.exit(fail || errors.length ? 1 : 0);
})();
