// Phase 8: level 10, enrichment. Longer stories with a few questions each, in three versions (nikud, partial nikud, none),
// and reading the same story aloud on three different days. It opens after the final test, or when the parent chooses it.
const { load, errors } = require('./harness.cjs');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const J = (w, s) => JSON.parse(w.eval(`JSON.stringify(${s})`));
const tick = (ms = 60) => new Promise(r => setTimeout(r, ms));
const st = (level, o = {}) => ({ 'shalom-settings': Object.assign({ level, levelSet: true, guided: false }, o) });
const NIKUD = /[ְ-ׇ]/;
(async () => {
  // 1. the stories
  let w = await load(st(9)), E = s => w.eval(s);
  const ls = J(w, 'LONG_STORIES.map(s => ({ id: s.id, raw: s.raw, lines: s.lines, part: s.part, qs: s.qs }))');
  ok(ls.length === 12 && new Set(ls.map(s => s.id)).size === 12, '12 longer stories, each with its own id');
  ok(ls.every(s => s.lines.length >= 7 && s.lines.length <= 8), 'each has 7 or 8 lines');
  ok(ls.every(s => s.qs.length === 3 && s.qs.every(q => q.o.length === 2 && new Set([q.a, ...q.o]).size === 3)), 'three questions each, three different pictures');
  ok(ls.every(s => s.lines.every(t => !t.includes('^') && NIKUD.test(t))), 'lines with nikud and no marks left');
  ok(ls.every(s => s.raw.some(t => t.includes('^'))), 'every story marks words for the partial version');
  // partial nikud: marked words keep their nikud, the others lose it
  const words = s => s.raw.flatMap((t, i) => t.split(' ').map((x, j) => [x, s.part[i].split(' ')[j]]));
  ok(ls.every(s => words(s).every(([r, p]) => r.startsWith('^') ? p === r.slice(1) : !NIKUD.test(p))), 'partial version: nikud only on the marked words');

  // 2. level 10 on the path
  ok(J(w, 'LEVELS.length') === 10 && J(w, 'LEVELS[9].test') === null && J(w, 'PARTS[3].from') === 10, 'level 10, no level test, its own part');
  const last = w.document.querySelector('#freeMenu .part:last-child .lvl');
  if (E('ALL_OPEN')) ok(E('enrichOpen()') === true && !last.classList.contains('dim') && last.querySelector('.act'), 'all stages open for now: enrichment open before the final test');
  else {
    ok(E('enrichOpen()') === false, 'before the final test: closed');
    ok(last.classList.contains('dim') && !last.querySelector('.act') && /מִבְחַן הַסִּיּוּם/.test(last.textContent), 'closed: greyed, nothing to tap, says when it opens');
  }
  // passing level 9's check does not open it
  E("runSteps('test', LEVELS[8].test, { level: 9 })");
  let g = 0; while (E("!!lesson && lesson.mode === 'test'") && g++ < 20) E('finish(Array(lesson.steps[lesson.i][1]).fill(true))');
  ok(E('curLevel()') === 9 && E('settings.passed.includes(9)'), "level 9's check passes and stays at 9");

  // 3. the parent opens it
  w = await load(st(10)); E = s => w.eval(s);
  ok(E('enrichOpen()') === true, 'chosen by the parent: open');
  const card = w.document.querySelector('#freeMenu .lvl.now');
  ok(card.querySelectorAll('.act').length === 4 && !card.querySelector('.testBtn'), 'four activities, no level check');
  ok(/📚 0 \/ 12/.test(card.querySelector('.enrichCount').textContent), 'what was read so far: none');
  const plan = J(w, 'lessonOf(10)');
  ok(plan[0][0] === 'reread' && plan[1][0] === 'story' && ['long', 'part', 'longplain'].includes(plan[1][2]), 'the day: read again, then one longer story');
  ok(new Set([0, 1, 2].map(d => J(w, `enrichLesson(${d})[1][2]`))).size === 3, 'the story changes version each day');

  // 4. a longer story: lines, then three questions in turn
  E("roundV = 'long'; roundN = 1; go('story')");
  const s0 = J(w, '{ id: sy.s.id, n: sy.s.lines.length, qs: sy.s.qs }');
  ok(w.document.querySelectorAll('#syText .sline').length === s0.n, 'every line shown');
  E("storyQuestion(sy.s, document.querySelector('#syText'))");
  for (let i = 0; i < 3; i++) {
    ok(w.document.querySelector('#syGuide').textContent === s0.qs[i].q, `question ${i + 1} asked`);
    const right = [...w.document.querySelectorAll('#syPics .opt')].find(b => b.textContent === s0.qs[i].a);
    right.click(); await tick();
  }
  ok(!w.document.querySelector('#syNext').classList.contains('hidden'), 'after the third answer: next');
  ok(J(w, `[0, 1, 2].every(i => stats['enr-${s0.id}-' + i])`), 'each answer is kept');
  ok(E('longRead()') === 1, 'the story counts as read');

  // 5. the partial and plain versions
  E("roundV = 'part'; roundN = 1; go('story')");
  let s1 = J(w, '{ raw: sy.s.raw }'), shown = [...w.document.querySelectorAll('#syText .sline')].map(b => b.textContent);
  ok(shown.every((t, i) => t === J(w, 'sy.s.part')[i]) && shown.some(t => NIKUD.test(t)) && shown.some(t => t.split(' ').some(x => !NIKUD.test(x))), 'partial: some words with nikud, some without');
  E("roundV = 'longplain'; roundN = 1; go('story')");
  shown = [...w.document.querySelectorAll('#syText .sline')].map(b => b.textContent);
  ok(shown.every(t => !NIKUD.test(t)), 'plain: no nikud at all');

  // 6. reading again, on three different days
  E("go('reread')");
  ok(E('ag.s.id') === 'L1' && w.document.querySelectorAll('#agText .sline').length === J(w, 'LONG_STORIES[0].lines.length'), 'the first story to read again');
  ok(w.document.querySelector('#agCount').textContent === '1 / 3', 'first reading');
  w.document.querySelector('#agDone').click(); await tick();
  ok(J(w, 'settings.enrich.again.days').length === 1, 'today counted');
  E("go('reread')"); w.document.querySelector('#agDone').click(); await tick();
  ok(J(w, 'settings.enrich.again.days').length === 1, 'twice the same day counts once');
  E('settings.enrich.again.days = [dayNo() - 2, dayNo() - 1]; saveSettings()');
  E("go('reread')");
  ok(w.document.querySelector('#agCount').textContent === '3 / 3', 'third day');
  w.document.querySelector('#agDone').click(); await tick();
  ok(J(w, 'settings.enrich.done').join() === 'L1' && E('settings.enrich.again') === null, 'read on three days: done');
  E("go('reread')"); ok(E('ag.s.id') === 'L2', 'then the next story');
  ok(J(w, "SYNC_KEYS.includes('enrich')"), 'kept in sync between devices');
  E("go('home')");
  ok(/🔁 1 \/ 12/.test(w.document.querySelector('.enrichCount').textContent), 'home shows the story read three times');

  // 7. graduated before enrichment existed: moved on once
  let m = await load(st(9, { graduated: { at: 1, track: 'reading', parts: {} } }));
  ok(m.eval('curLevel()') === 10 && J(m, 'settings.graduated.enrich') === true, 'graduates move on to enrichment');
  m = await load(st(9, { graduated: { at: 1, track: 'reading', parts: {}, enrich: true } }));
  ok(m.eval('curLevel()') === 9 && m.eval('enrichOpen()') === true, 'a parent who chose level 9 again is not moved; enrichment stays open');

  // 8. everything spoken is in the voice list
  const vl = J(w, 'voiceList()');
  ok(ls.every(s => s.lines.every(t => vl['line-' + t.replace(/[ְ-ׇ|]/g, '')]) && s.qs.every(q => vl['q-' + q.q.replace(/[ְ-ׇ|]/g, '')])), 'every line and question');
  ok(['partD', 'longStory', 'reread'].every(k => vl['ins-' + k]), 'the new instructions');

  console.log(`phase8: ${pass} passed, ${fail} failed; page errors: ${errors.length}`, errors.slice(0, 5));
  process.exit(fail || errors.length ? 1 : 0);
})();
