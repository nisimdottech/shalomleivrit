// Phase 4: the guided "Today" session. Given skill scores, the session picks the expected activities;
// nothing the learner has not reached is offered; free choice stays under Extra practice.
const { load, errors } = require('./harness.cjs');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const tap = (w, sel) => { const b = w.document.querySelector(sel); if (!b) throw new Error('no ' + sel); b.click(); };
const learner = (native, age = 'adult') => ({ native, age, ui: 'help', g: 'f' });
const st = (level, skills, native = 'en', extra = {}) => ({ 'shalom-settings': Object.assign({ level, levelSet: true, guided: true, learner: learner(native),
  skills: skills && Object.assign({ at: Date.now(), level }, skills) }, extra) });
const plan = (w, args = '') => JSON.parse(w.eval(`JSON.stringify(todayPlan(${args}).steps.map(s => [s[0], s[1], s[2] || null, s.tag]))`));
const qs = (p, tag) => p.filter(s => s[3] === tag).reduce((a, s) => a + (s[1] || 1), 0);
// which activities belong to which skill, for checking that nothing unreached is offered
const ABOVE = { 4: s => s[0] === 'form' || s[0] === 'sentence' || s[0] === 'gap' || s[0] === 'story' || s[2] === 'long' || s[2] === 'plain' };
(async () => {
  // 1. before any placement: the level's own lesson, exactly as before
  let w = await load({ 'shalom-settings': { level: 5, levelSet: true, letters: ['alef', 'bet'], passed: [4] } }), E = s => w.eval(s);
  ok(E("JSON.stringify(todayPlan().steps.map(s => s.slice(0, 3)))") === E("JSON.stringify(LEVELS[4].lesson)"), 'no placement: Today is the level lesson');
  ok(!w.document.querySelector('#dashToday'), 'no placement: no Today line');

  // 2. level 4, language track, short words weak (50%), meanings passed
  w = await load(st(4, { letters: 1, nikud: 1, words: .5, vocab: .8 })); E = s => w.eval(s);
  let p = plan(w);
  ok(qs(p, 'words') >= 10, 'weak short words get at least 10 questions: ' + qs(p, 'words'));
  ok(p[0][3] === 'review' && qs(p, 'review') === 2, 'a short review of a passed skill comes first');
  ok(['letters', 'nikud', 'vocab'].some(k => E(`todayPlan().steps[0][0] === SKILL_PRACTICE.${k}[1][0][0]`)), 'review is one of the passed skills');
  ok(qs(p, 'fresh') > 0, 'some of the level\'s new material');
  ok(!p.some(ABOVE[4]), 'nothing above level 4 offered: ' + JSON.stringify(p.filter(ABOVE[4])));
  ok(!p.some(s => s[3] === 'letters' || s[3] === 'nikud' || s[3] === 'vocab'), 'skills at their bar get no practice beyond review');
  const total = p.reduce((a, s) => a + s[1], 0);
  ok(total >= 18 && total <= 34, 'about ten minutes: ' + total + ' questions');
  ok(E("JSON.stringify(todayPlan().focus)") === '["words","fresh","review"]', 'focus: short words, new material, review');

  // the dashboard says what today holds, in Hebrew with the help line
  const td = w.document.querySelector('#dashToday');
  ok(td && /הַיּוֹם: מִלִּים קְצָרוֹת · חָדָשׁ בַּשָּׁלָב · חֲזָרָה/.test(td.textContent), 'Today line in Hebrew: ' + (td && td.textContent));
  ok(td && td.querySelector('.en') && /Today: Short words · New in this level · Review/.test(td.querySelector('.en').textContent), 'Today line help in English');
  const ph = w.document.querySelector('#freeMenu .pracH');
  ok(ph && /תִּרְגּוּל נוֹסָף/.test(ph.textContent) && /Extra practice/.test(ph.textContent), 'free choice sits under Extra practice');
  ok(w.document.querySelectorAll('#freeMenu .act').length === 6, 'Extra practice keeps every activity of the level');

  // Continue runs today's session to the end
  tap(w, '#dashGo');
  ok(E('lesson.mode') === 'lesson' && E("JSON.stringify(lesson.steps.map(s=>s.slice(0,3)))") === E("JSON.stringify(todayPlan().steps.filter(lessonAvailable).map(s=>s.slice(0,3)))"), 'Continue starts Today');
  let guard = 0; while (E('!!lesson') && guard++ < 30) E('finish([true,true])');
  ok(E('current') === 'end' && /סִיַּמְנוּ לְהַיּוֹם/.test(E("document.querySelector('.endText').textContent")), 'the session ends with "done for today"');

  // 3. the weakest skill gets the most time
  w = await load(st(4, { letters: 1, nikud: 1, words: .6, vocab: .3 })); E = s => w.eval(s);
  p = plan(w);
  ok(qs(p, 'vocab') > qs(p, 'words') && qs(p, 'words') > 0, `weakest first: meanings ${qs(p, 'vocab')} > short words ${qs(p, 'words')}`);
  ok(E('todayPlan().focus[0]') === 'vocab', 'meanings named first');

  // 4. everything at its bar: review and new material only
  w = await load(st(6, { letters: 1, nikud: 1, words: .9, long: .8, sentences: .75, vocab: .9, gender: .8 })); E = s => w.eval(s);
  p = plan(w);
  ok(p.every(s => s[3] === 'review' || s[3] === 'fresh'), 'all skills passed: only review and new material');
  ok(qs(p, 'review') === 2, 'review stays short');

  // 5. a different review and a different activity on different days
  const rv = new Set(), acts = new Set();
  w = await load(st(5, { letters: 1, nikud: 1, words: .3, long: .9 }, 'he')); E = s => w.eval(s);
  for (let d = 0; d < 6; d++) { const q = plan(w, `curLevel(), settings.skills, ${d}`); rv.add(q[0][0] + q[0][2]); acts.add(q.find(s => s[3] === 'words')[0]); }
  ok(rv.size >= 2, 'review changes from day to day: ' + [...rv].join());
  ok(acts.size >= 2, 'the weak skill is practised with different activities: ' + [...acts].join());

  // 6. reading track: no meanings or masculine/feminine practice, even if scored
  p = plan(w, `curLevel(), Object.assign({}, settings.skills, { vocab: .1, gender: .1 }), 0`);
  ok(!p.some(s => s[0] === 'meaning' || s[0] === 'form'), 'reading track: no meanings or form practice');

  // 7. language track: masculine/feminine practised once the sentence level is reached, never before
  w = await load(st(6, { letters: 1, nikud: 1, words: 1, long: 1, sentences: .8, vocab: .9, gender: .4 })); E = s => w.eval(s);
  p = plan(w);
  ok(qs(p, 'gender') >= 8 && p.filter(s => s[3] === 'gender').every(s => s[0] === 'form' || s[0] === 'heshe'), 'gender weak at level 6: the form and he-or-she activities, ' + qs(p, 'gender') + ' questions');
  p = plan(w, `4, settings.skills, 0`);
  ok(!p.some(s => s[0] === 'form'), 'level 4: no form activity even with a low score');
  // a step that needs a higher level is held back: the missing word (level 7) is not used for sentences at level 6
  w = await load(st(6, { letters: 1, nikud: 1, words: 1, long: 1, sentences: .3, vocab: .9 })); E = s => w.eval(s);
  ok(!plan(w).some(s => s[0] === 'gap'), 'sentences at level 6: no missing-word steps');
  ok(plan(w, `7, settings.skills, 1`).some(s => s[3] === 'sentences' && s[0] === 'gap'), 'sentences at level 7: missing-word steps join in');

  // 8. top level: reading without nikud, when weak
  w = await load(st(9, { letters: 1, nikud: 1, words: 1, long: 1, sentences: 1, plain: .4, vocab: .9, gender: .9 })); E = s => w.eval(s);
  p = plan(w);
  ok(qs(p, 'plain') >= 8 && p.filter(s => s[3] === 'plain').every(s => s[2] === 'plain'), 'without nikud practised at level 9');

  // 9. help languages on the Today line
  for (const [nat, word] of [['fr', 'Aujourd’hui'], ['es', 'Hoy'], ['ru', 'Сегодня'], ['ar', 'اليوم']]) {
    w = await load(st(4, { letters: 1, nikud: 1, words: .5 }, nat));
    const h = w.document.querySelector('#dashToday .en');
    ok(h && h.textContent.startsWith(word) && h.dir === (nat === 'ar' ? 'rtl' : 'ltr'), `${nat}: Today line help ${h && h.textContent}`);
  }

  // 10. kids with placement scores: Today drives the start button, the look stays the kids' own
  w = await load(st(4, { letters: 1, nikud: .5, words: .5 }, 'he', { learner: { native: 'he', age: 'child', ui: 'he' } })); E = s => w.eval(s);
  ok(E('look()') === 'kids' && !w.document.querySelector('.dash') && !w.document.querySelector('.en'), 'kids: no dashboard, no help line');
  w.document.querySelector('#freeMenu .lvl.now .lessonBtn').click();
  ok(E("lesson.steps.some(s => s.tag === 'nikud')") && E("lesson.steps.some(s => s.tag === 'words')"), 'kids: the start button runs Today');

  // 11. the free path keeps every level and activity
  w = await load(st(4, { letters: 1, nikud: 1, words: .5 }, 'en', { guided: false })); E = s => w.eval(s);
  ok(w.document.querySelectorAll('#freeMenu .lvl').length === 9 && w.document.querySelectorAll('#freeMenu .lvl .act').length > 20, 'free path: all levels and activities');

  console.log(`phase4: ${pass} passed, ${fail} failed; page errors: ${errors.length}`, errors.slice(0, 5));
  process.exit(fail || errors.length ? 1 : 0);
})();
