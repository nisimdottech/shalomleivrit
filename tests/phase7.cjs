// Phase 7: the final test and graduation. A learner at the finish line passes and gets the certificate;
// one short of it gets a review plan instead, and daily practice moves to the parts that fell short.
const { load, errors } = require('./harness.cjs');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const tap = (w, sel) => { const b = w.document.querySelector(sel); if (!b) throw new Error('no ' + sel); b.click(); };
const DAY = 864e5;
const st = (level, skills, o = {}) => ({ 'shalom-settings': Object.assign({ level, levelSet: true, guided: true,
  learner: { native: o.native || 'en', age: o.age || 'adult', ui: o.ui || 'help', g: o.g === undefined ? 'f' : o.g },
  skills: skills && Object.assign({ at: Date.now() - (o.days == null ? 1 : o.days) * DAY, level }, skills) }, o.extra || {}) });
const lang = { letters: 1, nikud: 1, words: 1, long: .9, sentences: .9, plain: .8, gender: .85, vocab: .9 };
const readSk = { letters: 1, nikud: 1, words: 1, long: .9, sentences: .9, plain: .8 };
const all = (n, k) => Array.from({ length: n }, (_, i) => i < k);
// answer each step of the running final test: fn(step) -> array of answers
const runFinal = (w, fn) => { let g = 0; while (w.eval("!!lesson && lesson.mode === 'final'") && g++ < 30) {
  const s = JSON.parse(w.eval('JSON.stringify({ t: lesson.steps[lesson.i][0], n: lesson.steps[lesson.i][1], v: lesson.steps[lesson.i][2], part: lesson.steps[lesson.i].part, skill: lesson.steps[lesson.i].skill })'));
  w.eval(`finish(${JSON.stringify(fn(s))})`); } };
const J = (w, s) => JSON.parse(w.eval(`JSON.stringify(${s})`));
(async () => {
  // 1. the parts of the finish line, by track
  let w = await load(st(9, lang)), E = s => w.eval(s);
  ok(J(w, 'finalParts().map(p => p[0])').join() === 'read,vocab,sent,talk', 'language track: reading, words, sentences, conversations');
  ok(J(w, 'finalSkills().sort()').join() === 'gender,long,plain,sentences,vocab', 'language track: the skills it covers');
  ok(J(w, 'finalParts().every(([, sts]) => sts.every(st => SKILL_PRACTICE[st[3]] && PRACTICE.includes(st[0])))'), 'every step is an activity, tied to a skill');
  ok(J(w, "FINAL.language.find(p => p[0] === 'talk')[1][0][2]") === 'talk' && J(w, "FINAL.language.find(p => p[0] === 'sent')[1].some(s => s[0] === 'heshe')"),
    'conversations and he or she are in the test');
  let r = await load(st(9, readSk, { native: 'he', age: 'adult', ui: 'he' }));
  ok(J(r, 'track()') === 'reading' && J(r, 'finalParts().map(p => p[0])').join() === 'read,plain,sent,story', 'reading track: reading, no nikud, sentences, stories');
  ok(!J(r, 'finalSkills()').some(k => k === 'vocab' || k === 'gender'), 'reading track: no meanings or masculine and feminine');

  // 2. when it is offered
  ok(E('finalReady()') === true && !!w.document.querySelector('#finalBtn'), 'last level, every skill at its bar: the final test is offered');
  ok(/מִבְחַן הַסִּיּוּם/.test(w.document.querySelector('#finalBtn').textContent) && /Final test/.test(w.document.querySelector('#finalBtn').textContent), 'its button, with the help line');
  let w8 = await load(st(8, lang));
  ok(w8.eval('finalReady()') === false && !w8.document.querySelector('#finalBtn'), 'level 8: not offered yet');
  let wl = await load(st(9, Object.assign({}, lang, { gender: .6 })));
  ok(wl.eval('finalReady()') === false && !wl.document.querySelector('#finalBtn'), 'one skill below its bar: not offered');
  let wn = await load(st(9, null));
  ok(wn.eval('finalReady()') === false, 'no scores yet: not offered');
  ok(r.eval('finalReady()') === true, 'reading track: ready without meanings');
  let kd = await load(st(9, lang, { age: 'child', ui: 'he', g: 'm' }));
  ok(!!kd.document.querySelector('.lvl.now #finalBtn'), 'kids: the button sits on the current level card');

  // 3. a learner at the finish line passes
  tap(w, '#finalBtn');
  ok(E('lesson.mode') === 'final' && E('current') === 'pick', 'the final test starts with reading');
  const seen = [];
  runFinal(w, s => { seen.push(s.part + ':' + s.t); return all(s.n, s.n); });
  ok(seen.join() === 'read:pick,read:pick,vocab:meaning,sent:gap,sent:form,sent:heshe,talk:story', 'every part in order: ' + seen.join());
  ok(E('current') === 'grad', 'all right: the graduation screen');
  const g = J(w, 'settings.graduated');
  ok(!!g && g.track === 'language' && ['read', 'vocab', 'sent', 'talk'].every(p => g.parts[p] === 1), 'the result is kept, part by part');
  ok(J(w, "SYNC_KEYS.includes('graduated') && SYNC_KEYS.includes('finalTries')"), 'and synced between devices');
  const doc = w.document;
  ok(/תְּעוּדַת סִיּוּם/.test(doc.querySelector('#certHead').textContent) && /Certificate of completion/.test(doc.querySelector('#certHead').textContent), 'certificate heading, with help line');
  ok(doc.querySelector('#certLine').textContent.startsWith('סִיַּמְתְּ') && /קוֹרֵאת וּמְבִינָה/.test(doc.querySelector('#certLine').textContent), 'addressed as אַתְּ: the line speaks to her');
  ok(doc.querySelectorAll('#certParts .skill').length === 4 && !doc.querySelector('#certParts .skill.low'), 'four parts, all at the bar');
  ok(doc.querySelector('#certDate').textContent.length > 4, 'the date');
  ok(doc.querySelectorAll('#gdNext li').length === 6 && /הַעֲשָׁרָה/.test(doc.querySelector('#gdNext li').textContent) && /ulpan/.test(doc.querySelector('#gdNext').textContent),
    'what comes next: six pointers for adults, enrichment first, then the ulpan, with help');
  ok(E('curLevel()') === 10 && E('enrichOpen()') === true, 'passing moves on to enrichment');
  ok(/@media print/.test(doc.querySelector('style').textContent) && !!doc.querySelector('#gdPrint'), 'the certificate can be printed alone');
  let printed = 0; w.print = () => { printed++; }; tap(w, '#gdPrint'); ok(printed === 1, 'print button prints');
  ok(J(w, 'settings.skills.vocab') === 1 && J(w, 'settings.skillLog.length') >= 1, 'skills updated from the test, the old ones kept');
  E("go('home')");
  ok(/הַתְּעוּדָה/.test(doc.querySelector('#finalBtn').textContent) && doc.querySelector('#finalBtn').classList.contains('done'), 'home: the certificate button replaces the test');
  tap(w, '#finalBtn'); ok(E('current') === 'grad', 'and opens it again');
  // the other forms of address, and the kids' pointers
  ok(J(w, "certLine('language', 'm')").startsWith('סִיַּמְתָּ') && J(w, "certLine('language', null)").startsWith('סִיַּמְנוּ') && /בְּלִי נִקּוּד/.test(J(w, "certLine('reading', 'f')")),
    'the line for אַתָּה, for no choice (plural), and for the reading track');
  runFinal(kd, s => all(s.n, s.n)); kd.document.querySelector('#finalBtn').click(); runFinal(kd, s => all(s.n, s.n));
  ok(kd.eval('current') === 'grad' && kd.document.querySelectorAll('#gdNext li').length === 5 && !/Ulpan|ulpan/.test(kd.document.querySelector('#grad').textContent),
    'kids graduate too, with their own pointers and no help line');
  ok(kd.document.querySelector('#certLine').textContent.startsWith('סִיַּמְתָּ'), 'kids: the line follows their form');

  // 4. one short of it: a review plan instead
  w = await load(st(9, lang)); E = s => w.eval(s);
  tap(w, '#finalBtn');
  runFinal(w, s => s.part === 'sent' && s.skill === 'gender' ? all(s.n, 1) : all(s.n, s.n));
  ok(E('current') === 'placed' && !E('settings.graduated'), 'masculine and feminine short: no certificate, the results instead');
  ok(J(w, 'settings.finalTries') === 1, 'the try is counted');
  const low = [...w.document.querySelectorAll('#plSkills .skill.low')].map(x => x.dataset.part);
  ok(low.join() === 'sent', 'only the sentences part is below its bar: ' + low.join());
  const note = w.document.querySelector('#plNote').textContent;
  ok(/הַתִּרְגּוּל שֶׁל כָּל יוֹם יִהְיֶה עַל מִשְׁפָּטִים/.test(note) && /Daily practice now goes to Sentences/.test(note), 'the review plan names the part, with help');
  ok(J(w, 'settings.skills.gender') < .75 && J(w, 'settings.skills.sentences') < .75, 'the part\'s skills go back into daily practice');
  ok(J(w, 'todayPlan().focus').includes('gender'), 'Today now works on masculine and feminine');
  ok(J(w, 'finalReady()') === false, 'the final test waits until they are back at the bar');
  tap(w, '#plGo'); ok(E('lesson.mode') === 'lesson', 'Continue runs Today');
  // a part can fall short even when its skill scored well in another part
  w = await load(st(9, lang)); E = s => w.eval(s);
  tap(w, '#finalBtn');
  runFinal(w, s => s.part === 'talk' ? all(s.n, 1) : all(s.n, s.n));
  ok(J(w, 'settings.skills.vocab') < .75 && J(w, 'todayPlan().focus').includes('vocab'), 'conversations short: meaning practice comes back, though the words part passed');
  // back at the bar after practice: offered again, from the check-up results
  E("settings.skills = Object.assign({}, settings.skills, { vocab: .9, at: Date.now() - 8 * 864e5 }); saveSettings(); go('home')");
  tap(w, '#dashGo'); ok(E('lesson.mode') === 'retest', 'the weekly check runs');
  let gd = 0; while (E("!!lesson && lesson.mode === 'retest'") && gd++ < 20) E('finish(Array(lesson.steps[lesson.i][1]).fill(true))');
  ok(/מִבְחַן הַסִּיּוּם/.test(w.document.querySelector('#plGo').textContent), 'after the check: the final test is the next step');
  tap(w, '#plGo'); ok(E('lesson.mode') === 'final', 'and it starts');

  // 5. reading track: a learner who reads without nikud graduates; one who can't gets a plan for it
  runFinal(r, s => all(s.n, s.n));
  r.document.querySelector('#finalBtn').click(); runFinal(r, s => all(s.n, s.n));
  ok(r.eval('current') === 'grad' && /גַּם בְּלִי נִקּוּד/.test(r.document.querySelector('#certLine').textContent), 'reading track graduates; the line says reading without nikud');
  r = await load(st(9, readSk, { native: 'he', age: 'adult', ui: 'he' }));
  r.document.querySelector('#finalBtn').click(); runFinal(r, s => s.part === 'plain' ? all(s.n, 2) : all(s.n, s.n));
  ok(r.eval('current') === 'placed' && /בְּלִי נִקּוּד/.test(r.document.querySelector('#plNote').textContent) && !/Daily/.test(r.document.querySelector('#plNote').textContent),
    'reading track short on no-nikud: the plan names it, in Hebrew only');

  // 6. help languages on the new screens
  for (const [native, word] of [['fr', 'Test final'], ['es', 'Prueba final'], ['ru', 'Итоговый тест'], ['ar', 'الاختبار النهائي']]) {
    const x = await load(st(9, lang, { native }));
    ok(x.document.querySelector('#finalBtn').textContent.includes(word), native + ': the button\'s help line');
    x.document.querySelector('#finalBtn').click(); runFinal(x, s => all(s.n, s.n));
    const li = x.document.querySelector('#gdNext li small');
    ok(!!li && li.lang === native && (native !== 'ar' || li.dir === 'rtl'), native + ': pointers with help in that language');
  }
  // every text has all five languages
  ok(J(w, "['fin','finTitle','finMore','finAgain','cert','gdTitle','certHead','print','next','finDone'].every(k => HELP_LANGS.every(L => TX[L][k]) && TX.he[k])"), 'every new text in Hebrew and the five languages');
  ok(J(w, "Object.keys(TX.he.parts).every(p => HELP_LANGS.every(L => TX[L].parts[p]))"), 'every part name too');
  ok(J(w, 'NEXT.adult.every(x => x.length === 6)'), 'every adult pointer has all five help lines');
  // spoken lines are in the voice list
  ok(J(w, "['finalPass','finalMore'].every(k => voiceList()['ins-' + k])"), 'the two new spoken lines are in the voice list');

  console.log(`phase7: ${pass} passed, ${fail} failed; page errors: ${errors.length}`, errors.slice(0, 5));
  process.exit(fail || errors.length ? 1 : 0);
})();
