// Phase 5: re-tests. Simulated learners who improve, stall or forget move the expected way.
const { load, errors } = require('./harness.cjs');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const tap = (w, sel) => { const b = w.document.querySelector(sel); if (!b) throw new Error('no ' + sel); b.click(); };
const DAY = 864e5;
const st = (level, skills, o = {}) => ({ 'shalom-settings': Object.assign({ level, levelSet: true, guided: true,
  learner: { native: o.native || 'en', age: o.age || 'adult', ui: o.ui || 'help', g: 'm' },
  skills: Object.assign({ at: Date.now() - (o.days == null ? 8 : o.days) * DAY, level }, skills) }, o.extra || {}) });
const base = { letters: 1, nikud: 1, words: .5, vocab: .8 };
// answer each step of the running check: fn(step) -> array of answers
const runCheck = (w, fn) => { let g = 0; while (w.eval("!!lesson && lesson.mode === 'retest'") && g++ < 20) {
  const s = JSON.parse(w.eval('JSON.stringify({ skill: lesson.steps[lesson.i].skill, n: lesson.steps[lesson.i][1], spot: !!lesson.steps[lesson.i].spot })'));
  w.eval(`finish(${JSON.stringify(fn(s))})`); } };
const all = (n, k) => Array.from({ length: n }, (_, i) => i < k);
(async () => {
  // 1. when a check is due
  let w = await load(st(4, base, { days: 1 })), E = s => w.eval(s);
  ok(E('retestDue()') === false, 'one day after placement: no check');
  ok(!/בְּדִיקָה קְצָרָה/.test(E("document.querySelector('#dashToday').textContent")), 'Today line shows practice');
  tap(w, '#dashGo'); ok(E('lesson.mode') === 'lesson', 'Continue runs Today');
  w = await load(st(4, base, { days: 8 })); E = s => w.eval(s);
  ok(E('retestDue()') === true, 'after a week: a check is due');
  const td = w.document.querySelector('#dashToday');
  ok(/הַיּוֹם: בְּדִיקָה קְצָרָה/.test(td.textContent) && /Today: A short check/.test(td.textContent), 'Today line says a short check, with help');
  for (const [days, n, due] of [[4, 8, true], [1, 8, false], [5, 7, false], [3, 12, true]]) {
    w = await load(st(4, base, { days, extra: { sinceCheck: n } })); E = s => w.eval(s);
    ok(E('retestDue()') === due, `${days} days and ${n} sessions: check ${due ? '' : 'not '}due`);
  }
  // a finished Today session counts toward the next check
  w = await load(st(4, base, { days: 1, extra: { sinceCheck: 2 } })); E = s => w.eval(s);
  tap(w, '#dashGo'); let g = 0; while (E('!!lesson') && g++ < 30) E('finish([true])');
  ok(E('settings.sinceCheck') === 3, 'a Today session is counted: ' + E('settings.sinceCheck'));
  // no placement yet: never a check
  w = await load({ 'shalom-settings': { level: 5, levelSet: true } }); E = s => w.eval(s);
  ok(E('retestDue()') === false, 'no placement scores: no check');

  // 2. what the check holds
  w = await load(st(4, base)); E = s => w.eval(s);
  let plan = JSON.parse(E("JSON.stringify(retestPlan().map(s => [s[0], s[1], s[2] || null, s.skill, !!s.spot]))"));
  ok(plan.some(s => s[3] === 'words' && !s[4] && s[1] === 4), 'the weak skill is checked in full');
  ok(plan.filter(s => s[4]).length === 1 && plan.filter(s => s[4]).every(s => ['letters', 'nikud', 'vocab'].includes(s[3]) && s[1] === 4), 'one passed skill gets a 4-question spot check');
  ok(!plan.some(s => ['long', 'sentences', 'plain', 'gender'].includes(s[3])), 'skills not reached are not checked');
  const spots = new Set(); for (let d = 0; d < 6; d++) spots.add(E(`retestPlan(settings.skills, 4, ${d}).find(s => s.spot).skill`));
  ok(spots.size === 3, 'the spot check rotates over the passed skills: ' + [...spots].join());
  // a skill reached since placement, never scored, is checked in full
  w = await load(st(5, base)); E = s => w.eval(s);
  ok(E("retestPlan().some(s => s.skill === 'long' && !s.spot)"), 'a newly reached skill is checked');
  // reading track: no meanings or masculine/feminine
  w = await load(st(7, { letters: 1, nikud: 1, words: 1, long: 1, sentences: .5, vocab: .2, gender: .2 }, { native: 'he', age: 'child', ui: 'he' })); E = s => w.eval(s);
  ok(!E("retestPlan().some(s => s.skill === 'vocab' || s.skill === 'gender')"), 'reading track: no meanings or form checks');
  // many passed skills: two spot checks
  w = await load(st(6, { letters: 1, nikud: 1, words: 1, long: 1, sentences: .4, vocab: .9, gender: .9 })); E = s => w.eval(s);
  ok(E("retestPlan().filter(s => s.spot).length") === 2, 'more than three passed skills: two spot checks');

  // 3. a learner who improves: the skill is retired from daily practice, and the level test is offered
  w = await load(st(4, base)); E = s => w.eval(s);
  tap(w, '#dashGo');
  ok(E('lesson.mode') === 'retest', 'Continue runs the check when due');
  ok(!w.document.querySelector(`#${E('current')} .en`), 'check screens are Hebrew only');
  runCheck(w, s => all(s.n, s.n));
  ok(E('current') === 'placed', 'the check ends on its results');
  ok(E('settings.skills.words') === 1 && E('retestDue()') === false && E('settings.sinceCheck') === 0, 'scores updated, next check a week away');
  ok(E('settings.skillLog.length') === 1 && E('settings.skillLog[0].words') === .5, 'the earlier scores are kept');
  ok(/בְּדִיקָה חוֹזֶרֶת/.test(E("document.querySelector('#plTitle').textContent")) && /Check-up results/.test(E("document.querySelector('#plTitle').textContent")), 'results title, with help');
  const wr = [...w.document.querySelectorAll('#plSkills .skill')].find(r => /מִלִּים קְצָרוֹת/.test(r.textContent));
  ok(wr && /100%/.test(wr.textContent) && /▲50/.test(wr.textContent), 'short words row shows 100% and ▲50');
  ok(/מִבְחָן/.test(E("document.querySelector('#plGo').textContent")) && /level test/i.test(E("document.querySelector('#plNote').textContent")), 'level skill passed: the level test is offered');
  tap(w, '#plGo');
  ok(E('lesson.mode') === 'test' && E('lesson.level') === 4, 'the button starts the level 4 test');
  E("lesson = null; go('home')");
  ok(!E("todayPlan().steps.some(s => s.tag === 'words')"), 'short words retired from daily practice');

  // 4. a learner who stalls: the skill stays in daily practice
  w = await load(st(4, base)); E = s => w.eval(s);
  E('startLesson()');
  runCheck(w, s => s.skill === 'words' ? all(s.n, 2) : all(s.n, s.n));
  ok(E('settings.skills.words') === .5, 'short words still 50%');
  ok(!/▲|▼/.test([...w.document.querySelectorAll('#plSkills .skill')].find(r => /מִלִּים קְצָרוֹת/.test(r.textContent)).textContent), 'no change shown when nothing changed');
  ok(/מַמְשִׁיכִים/.test(E("document.querySelector('#plGo').textContent")), 'not ready: Continue');
  tap(w, '#plGo');
  ok(E('lesson.mode') === 'lesson' && E("lesson.steps.some(s => s.tag === 'words')"), 'short words still in Today');

  // 5. a learner who forgets: a passed skill that slips goes back into daily practice
  w = await load(st(4, base)); E = s => w.eval(s);
  const spot = E("retestPlan().find(s => s.spot).skill");
  E('startLesson()');
  runCheck(w, s => s.spot ? all(s.n, 1) : all(s.n, s.n));
  ok(E(`settings.skills.${spot}`) === .25, `${spot} slipped to 25%`);
  const sr = [...w.document.querySelectorAll('#plSkills .skill')].find(r => r.classList.contains('low'));
  ok(sr && /▼75|▼55/.test(sr.textContent), 'a slipped skill is marked low, with a fall: ' + (sr && sr.textContent));
  E("go('home')");
  ok(E(`todayPlan().steps.some(s => s.tag === '${spot}')`), `${spot} back in daily practice`);
  ok(E(`todayPlan().focus[0]`) === spot, `${spot} is now the weakest`);

  // 6. the earlier scores are capped, and everything new is synced
  w = await load(st(4, base, { extra: { skillLog: Array.from({ length: 12 }, (_, i) => ({ at: i })) } })); E = s => w.eval(s);
  E('startLesson()'); runCheck(w, s => all(s.n, s.n));
  ok(E('settings.skillLog.length') === 12 && E('settings.skillLog[0].at') === 1, 'at most twelve earlier checks kept');
  ok(E("SYNC_KEYS.includes('sinceCheck') && SYNC_KEYS.includes('skillLog')"), 'check data is synced');

  // 7. kids with scores: the start button runs the check, the results stay Hebrew only
  w = await load(st(4, { letters: 1, nikud: .5, words: .5 }, { native: 'he', age: 'child', ui: 'he' })); E = s => w.eval(s);
  w.document.querySelector('#freeMenu .lvl.now .lessonBtn').click();
  ok(E('lesson.mode') === 'retest', 'kids: the start button runs the check');
  runCheck(w, s => all(s.n, s.n));
  ok(E('current') === 'placed' && !w.document.querySelector('#placed .en'), 'kids: results without help lines');

  // 8. level tests still work alongside
  w = await load(st(4, base)); E = s => w.eval(s);
  tap(w, '#dashTest');
  ok(E('lesson.mode') === 'test' && E('lesson.level') === 4, 'the level test still starts from home');
  // help languages on the results
  for (const [nat, word] of [['fr', 'Résultats du bilan'], ['ru', 'Результаты проверки'], ['ar', 'نتائج الفحص'], ['es', 'Resultados del repaso']]) {
    w = await load(st(4, base, { native: nat })); E = s => w.eval(s);
    E('startLesson()'); runCheck(w, s => all(s.n, s.n));
    ok(E("document.querySelector('#plTitle .en').textContent") === word, `${nat}: results title help reads ${word}`);
  }

  console.log(`phase5: ${pass} passed, ${fail} failed; page errors: ${errors.length}`, errors.slice(0, 5));
  process.exit(fail || errors.length ? 1 : 0);
})();
