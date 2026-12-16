// Phase 2: the adults' look. Checks that the kids' look is exactly what it was, and that the adults' look works.
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { load, errors, REPO } = require('./harness.cjs');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const tap = (w, sel) => { const b = w.document.querySelector(sel); if (!b) throw new Error('no ' + sel); b.click(); };
const tog = (w, box, text) => { const b = [...w.document.querySelectorAll(`#${box} .tog`)].find(x => x.textContent.includes(text)); if (!b) throw new Error('no ' + text); b.click(); };
const EMOJI = /\p{Extended_Pictographic}/u;
// the version before this phase, to compare the kids' look against
let before = null;
// the kids' look as last changed on purpose (bc15443, level 10): move this when the kids' look changes on purpose.
// A copy without that commit cannot compare: say so, so a skipped comparison is never silent.
try { before = execSync('git show bc15443:index.html', { cwd: REPO, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); }
catch (e) { console.log('SKIPPED: kids-look comparison (commit bc15443 not in this copy)'); }
const legacy = { 'shalom-settings': { level: 5, levelSet: true, letters: ['alef', 'bet', 'gimel', 'dalet', 'he', 'mem'], passed: [4], whoAsked: true },
  'shalom-stats': { 'w-אבא': [3, 1] } };
const adultEn = { 'shalom-settings': { level: 4, levelSet: true, guided: true, learner: { native: 'en', age: 'adult', ui: 'en' },
  skills: { at: Date.now(), level: 4, letters: 1, nikud: 1, words: .5, vocab: .8 } } };
(async () => {
  // 1. the kids' look is unchanged: same home, same top bar, same instructions as before this phase
  const kidsCases = [legacy, { 'shalom-settings': Object.assign({}, legacy['shalom-settings'], { guided: true }) },
    { 'shalom-settings': { level: 2, levelSet: true, learner: { native: 'fr', age: 'child', ui: 'he' } } }];
  for (const [i, st] of kidsCases.entries()) {
    const now = await load(st), E = s => now.eval(s);
    ok(E('look()') === 'kids' && E('document.documentElement.dataset.look') === 'kids', `kids case ${i}: kids look`);
    ok(!now.document.querySelector('.dash') && !now.document.querySelector('.en'), `kids case ${i}: no dashboard, no English`);
    if (before) {
      const old = await load(st, before);
      // the language track's own activities from level 6 (the right form, he or she, a short conversation) are left out of the comparison
      [now, old].forEach(d => d.document.querySelectorAll('#freeMenu .act').forEach(b => { if (/הַצּוּרָה הַנְּכוֹנָה|הוּא אוֹ הִיא|שִׂיחָה קְצָרָה/.test(b.textContent)) b.remove(); }));
      // all stages open for now: stages ahead are not greyed and enrichment is open, so those are left out of the comparison;
      // levels 1-5 gained new nikud, shva, finals, dagesh, hataf and patach-gnuva activities on purpose
      if (E('ALL_OPEN')) [now, old].forEach(d => { d.document.querySelectorAll('#freeMenu .lvl.later').forEach(l => l.classList.remove('later'));
        const en = d.document.querySelector('#freeMenu .part:last-child'); if (en) en.remove(); });
      [now, old].forEach(d => [...d.document.querySelectorAll('#freeMenu .lvl')].slice(0, 5).forEach(l => l.remove()));
      // all stages open for now: the guided path no longer greys the other stages, so its menu differs on purpose
      for (const sel of [...(E('ALL_OPEN') && E('settings.guided') ? [] : ['#freeMenu']), '#home .top', '#end', '#listen .guide', '#pick .guide', '#placed']) {
        ok(now.document.querySelector(sel).innerHTML === old.document.querySelector(sel).innerHTML, `kids case ${i}: ${sel} same as before`);
      }
      ok(now.document.querySelector('.parentHint').textContent === old.document.querySelector('.parentHint').textContent, `kids case ${i}: parents hint same`);
    }
    ok(E("document.querySelector('.round.home').textContent") === '🏠', `kids case ${i}: home button is the house`);
  }

  // 2. an English-speaking adult on the guided path
  let w = await load(adultEn), E = s => w.eval(s);
  ok(E('current') === 'home' && E('look()') === 'adult' && E('helpOn()') === true, 'adult with English help lands on home');
  ok(E('document.documentElement.dataset.look') === 'adult', 'adult look attribute');
  const dash = w.document.querySelector('.dash');
  ok(!!dash, 'dashboard shown');
  ok(/שָׁלָב 4 \/ 10/.test(dash.textContent), 'dashboard shows level 4 of 10: ' + dash.querySelector('.dashName small').textContent);
  ok(dash.querySelectorAll('.skill').length === 8, 'eight skill rows on the language track');
  ok(dash.querySelector('.skill.low') && /50%/.test(dash.textContent) && /–/.test(dash.textContent), 'weak skill marked, untested shown as dash');
  ok(/Continue/.test(E("document.querySelector('#dashGo').textContent")) && /מַמְשִׁיכִים/.test(E("document.querySelector('#dashGo').textContent")), 'Continue button: Hebrew with English help');
  ok(!/Short words|Letters with/.test(E("document.querySelector('#freeMenu').textContent").replace(/[^]*?(תִּרְגּוּל)/, '')), 'level and activity names not translated');
  ok(w.document.querySelectorAll('#freeMenu .lvl').length === 10 && w.document.querySelectorAll('#freeMenu .lvl.dim').length === (E('ALL_OPEN') ? 0 : 9), 'guided adult: all ten levels listed, only the current one not greyed (none while all stages are open)');
  ok(!w.document.querySelector('#freeMenu .lvl.dim .act, #freeMenu .lvl.dim button'), 'guided adult: greyed levels have nothing to tap');
  const acts = [...w.document.querySelector('#freeMenu .pracH').parentNode.querySelectorAll('.act')];
  ok(acts.length === 7, 'practice shows the 6 activities of level 4 plus the picture-meaning one, got ' + acts.length);
  ok(acts.every(a => !EMOJI.test(a.querySelector('.big').textContent) || a.querySelector('.big').textContent.trim().split(/\s+/).every(t => EMOJI.test(t))), 'menu icons drop the cartoon pictures where letters remain');
  ok(acts.every(a => !a.querySelector('.en')), 'activity names have no English');
  ok(E("document.querySelector('.round.home').textContent") === '→' && E("document.querySelector('#end .softBtn.home').textContent") === 'בַּיִת', 'plain home buttons');
  ok(/עִבְרִית, צַעַד צַעַד/.test(E("document.querySelector('.brandSub').textContent")), 'adult subtitle');
  tap(w, '#dashGo');
  ok(E('lesson && lesson.mode') === 'lesson', 'Continue starts the daily lesson');
  const scr = E('current');
  ok(!w.document.querySelector(`#${scr} .en`) && !w.document.querySelector('.guide .en'), 'lesson screen ' + scr + ' is Hebrew only');
  E("lesson = null; go('home')");
  tap(w, '#dashTest');
  ok(E('lesson && lesson.mode') === 'test' && E('lesson.level') === 4, 'level test starts for level 4');
  E("lesson = null; endRound([true,false])");
  ok(!w.document.querySelector('#end .en'), 'end screen Hebrew only');
  E("go('home'); settings.guided = false; ENTER.home()");
  ok(w.document.querySelectorAll('#freeMenu .lvl').length === 10, 'free path: all ten levels listed');
  if (E('ALL_OPEN')) ok(w.document.querySelector('#freeMenu .part:last-child .lvl .act') && !w.document.querySelector('#freeMenu .lvl.later'), 'free path: all stages open for now');
  else ok(!w.document.querySelector('#freeMenu .part:last-child .lvl .act') && /מִבְחַן הַסִּיּוּם/.test(w.document.querySelector('#freeMenu .part:last-child .lvl').textContent), 'free path: enrichment closed until the final test');
  ok(!w.document.querySelector('#freeMenu .lvl.now .lessonBtn'), 'free path: start buttons live on the dashboard only');
  ok(w.document.querySelectorAll('.lessonBtn').length === 1, 'one Continue button');
  ok(!w.document.querySelector('#freeMenu .partHead .en') && !w.document.querySelector('#freeMenu .lvlName .en'), 'part and level names not translated');

  // 3. settings for an adult: a tap opens them; look switch and English help switch
  E("document.querySelector('#parentBtn').dispatchEvent(new MouseEvent('pointerdown', {bubbles:true, cancelable:true}))");
  ok(E('current') === 'parent', 'tap opens settings');
  ok(/הַגְדָּרוֹת/.test(E("document.querySelector('#parent .title').textContent")) && /Settings/.test(E("document.querySelector('#parent .title').textContent")), 'settings title Hebrew with English help');
  ok(E("[...document.querySelectorAll('#pTabs .ptab')].map(b => b.dataset.tab).join()") === 'progress,practice,look,more', 'four settings tabs');
  ok(E("[...document.querySelectorAll('#pTabs .ptab')].every(b => getComputedStyle(b).display !== 'none')"), 'every settings tab shown for adults');
  ok(E("[...document.querySelectorAll('#auditAll, #auditNames, #wizMissing')].every(b => !b.closest('.kidsOnly'))"), 'sound checking and recording tools shown for adults');
  ok(E("document.querySelector('#pHelpBox').style.display") === '', 'English help switch shown');
  const kt0 = E('settingsKT.lookPref');
  await new Promise(r => setTimeout(r, 5));
  tog(w, 'pLook', 'יְלָדִים');
  ok(E('settings.lookPref') === 'kids' && E('look()') === 'kids' && E('document.documentElement.dataset.look') === 'kids', 'switched to the kids look');
  ok(E('settings.level') === 4 && E('settings.skills.words') === .5 && E("settings.learner.native") === 'en', 'progress and learner kept');
  ok(E('settingsKT.lookPref') > kt0, 'look choice stamped for sync');
  ok(/הוֹרִים/.test(E("document.querySelector('#parentBtn').textContent")), 'kids look brings back the parents button');
  ok(E("document.querySelector('#pHelpBox').style.display") === 'none', 'no English help switch in the kids look');
  E("go('home')");
  ok(!w.document.querySelector('.dash') && !w.document.querySelector('.en'), 'kids look: no dashboard, no English');
  E("go('parent')"); tog(w, 'pLook', 'לְפִי גִּיל');
  ok(E('look()') === 'adult', 'back to by age: adult again');
  tog(w, 'pHelp', 'עִבְרִית בִּלְבַד');
  ok(E("settings.learner.ui") === 'he' && E('helpOn()') === false, 'English help off');
  E("go('home')");
  ok(!w.document.querySelector('.en') && !!w.document.querySelector('.dash'), 'adult, Hebrew only: dashboard with no English at all');

  // 4. a family device with no learner, switched to the adults' look by hand
  w = await load({ 'shalom-settings': Object.assign({}, legacy['shalom-settings'], { lookPref: 'adult' }) }); E = s => w.eval(s);
  ok(E('look()') === 'adult' && E('helpOn()') === false, 'manual adult look, no learner: no English');
  ok(!!w.document.querySelector('.dash') && !w.document.querySelector('.dash .skills'), 'dashboard without skill bars when there was no placement');
  ok(E('current') === 'home', 'no intake for an existing device');

  // 5. intake: Hebrew first; English help is the choice for a grown-up
  w = await load(); E = s => w.eval(s);
  const c = (box, id) => tap(w, `#${box} button[data-id="${id}"]`);
  c('whoNative', 'ru'); c('whoAge', 'teen'); c('whoG', 'm');
  ok(/Только иврит/.test(E("document.querySelector('#whoUi').textContent")) && /на русском/.test(E("document.querySelector('#whoUi').textContent")), 'help choice offered in Russian');
  ok(E("document.querySelector('#whoUi button.on').dataset.id") === 'help', 'help on by default for a newcomer');
  tap(w, '#whoGo');
  ok(E('look()') === 'adult' && !w.document.querySelector('.guide .en'), 'teen: adults look, placement instructions in Hebrew only');
  for (let i = 0; i < 8; i++) if (E('lesson')) E('finish([true,true,true,true])');
  ok(E('current') === 'placed' && E("document.querySelector('#placed').dir") === 'rtl', 'results right to left');
  ok(/Ваши результаты/.test(E("document.querySelector('#plTitle').textContent")) && /הַתּוֹצָאוֹת/.test(E("document.querySelector('#plTitle').textContent")), 'results Hebrew with Russian help');
  ok(/Короткие слова/.test(E("document.querySelector('#plSkills').textContent")), 'skill names in Russian');

  // 6. each help language, and the fallback
  const cases = [['fr', 'Continuer', 'ltr'], ['es', 'Continuar', 'ltr'], ['ru', 'Продолжить', 'ltr'], ['ar', 'متابعة', 'rtl'], ['am', 'Continue', 'ltr'], ['en', 'Continue', 'ltr']];
  for (const [nat, word, dir] of cases) {
    w = await load({ 'shalom-settings': { level: 3, levelSet: true, guided: true, learner: { native: nat, age: 'adult', ui: 'help' } } }); E = s => w.eval(s);
    const h = w.document.querySelector('#dashGo .en');
    ok(h && h.textContent === word && h.dir === dir, `${nat}: Continue button help reads ${word} (${dir}), got ${h && h.textContent}`);
    E("go('listen')");
    ok(!w.document.querySelector('.en:not(#home *):not(#parent *):not(#placed *)'), `${nat}: no help line inside lessons`);
  }
  // an adult set up before this change, with 'en' stored, keeps English help
  w = await load({ 'shalom-settings': { level: 3, levelSet: true, learner: { native: 'en', age: 'adult', ui: 'en' } } }); E = s => w.eval(s);
  ok(E('helpLang()') === 'en', 'older stored value still means help on');

  console.log(`phase2: ${pass} passed, ${fail} failed; page errors: ${errors.length}`, errors.slice(0, 5));
  process.exit(fail || errors.length ? 1 : 0);
})();
