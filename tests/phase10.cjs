// Phase 10: gradual 30-lesson syllabus on the opening page, interactive #intro cards,
// cumulative lessonScope (without mutating parent Settings), focus weighting, completion, and sync.
const { load, errors } = require('./harness.cjs');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const J = (w, s) => JSON.parse(w.eval(`JSON.stringify(${s})`));
const st = (o = {}) => ({ 'shalom-settings': Object.assign({ level: 1, levelSet: true, guided: false }, o) });

(async () => {
  // 1. Syllabus structure and cumulative unlocking
  let w = await load(st()), E = s => w.eval(s);
  ok(E('SYLLABUS.length === 30 && SYLLABUS_GROUPS.length === 4'), '30-lesson syllabus across 4 groups');
  ok(E('SYLLABUS.every((u, i) => u.id === i + 1 && u.steps.length >= 2)'), 'sequential lesson IDs 1..30 with steps');
  ok(E('SYLLABUS[0].cumL.length === 10 && SYLLABUS[0].cumV.length === 2'), 'Lesson 1 starts with 10 letters and 2 nikud (kamatz+patach)');
  ok(E('SYLLABUS[6].cumL.length === 22'), 'all 22 base letters unlocked by Lesson 7');
  ok(E('SYLLABUS.every(u => !u.intro || u.intro.length <= 10)'), 'all intro screens kept within 10 cards');
  ok(E('SYLLABUS[29].cumL.length === LETTERS.length && SYLLABUS[29].cumV.length === ALL_VOWELS.length'), 'Lesson 30 unlocks all 26 letters and all 14 nikud');
  ok(E("SYNC_KEYS.includes('doneLessons') && LEAF_KEYS.includes('doneLessons') && PROGRESS_KEYS.includes('doneLessons')"), 'doneLessons synced and tracked in progress');

  // 2. Opening page on kids look: #syllabus visible, #freeWrap collapsed with toggle
  const syl = w.document.querySelector('#syllabus');
  const fw = w.document.querySelector('#freeWrap');
  ok(!!syl && syl.style.display !== 'none', 'kids look shows syllabus on opening page');
  ok(!!w.document.querySelector('#sylNextBtn') && w.document.querySelectorAll('#syllabus .sylItem').length === 30, 'hero next button and all 30 lesson cards shown');
  ok(fw.classList.contains('collapsed') && w.document.querySelector('#freeToggle').getAttribute('aria-expanded') === 'false', 'free stage grid starts collapsed behind toggle');
  w.document.querySelector('#freeToggle').click();
  ok(!fw.classList.contains('collapsed') && w.document.querySelector('#freeToggle').getAttribute('aria-expanded') === 'true', 'clicking toggle expands free practice stages');

  // 3. Adult look hides #syllabus and keeps #freeMenu expanded
  let wAd = await load({ 'shalom-adult': true, 'shalom-settings': { level: 4, levelSet: true, learner: { native: 'en', age: 'adult', ui: 'help', g: 'f' } } });
  ok(wAd.document.querySelector('#syllabus').style.display === 'none' && !wAd.document.querySelector('#freeWrap').classList.contains('collapsed'), 'adult look keeps dashboard & free menu open');

  // 4. Interactive #intro screen & cumulative lessonScope isolation (10 letters in L1, 12 easy words in L2)
  E("settings.letters = ['alef', 'bet']; settings.vowels = ['kamatz', 'patach'];");
  E('startSyllabusLesson(1)');
  ok(E("current === 'intro' && lesson.mode === 'syllabus' && lesson.sylId === 1"), 'Lesson 1 opens on interactive #intro');
  ok(w.document.querySelectorAll('#inCards .inCard').length === 10 && w.document.querySelector('#inCards').classList.contains('many'), 'Lesson 1 intro shows 10 letter cards in compact grid');
  ok(E("learnedLetters().length === 10 && learnedVowels().length === 2"), 'lessonScope unlocks Lesson 1 letters/vowels during lesson');
  ok(E("settings.letters.length === 2"), 'parent Settings.letters is untouched by lessonScope');
  w.document.querySelectorAll('#inCards .inCard').forEach(b => b.click());
  ok(w.document.querySelector('#inNext').classList.contains('main'), 'tapping all intro cards highlights Continue');
  w.document.querySelector('#inNext').click();
  ok(E("current === 'listen' && lesson.i === 1 && lesson.results.length === 0"), 'intro advances to listen without inflating accuracy results');
  E('finish([true, true, true, true])'); // advance to sound ('letter')
  let l1SoundOk = true;
  const l1Chars = J(w, "SYLLABUS[0].cumL.map(id => L[id].ch)");
  for (let i = 0; i < 6; i++) {
    E('sd.q = 0; nextSound()');
    const opts = [...w.document.querySelectorAll('#sdChoices .opt')].map(b => b.textContent);
    if (opts.length !== 3 || opts.some(t => !l1Chars.includes(t))) l1SoundOk = false;
  }
  ok(l1SoundOk, 'Lesson 1 sound (letter) keeps all choices within the 10 learned letters');
  E('finish([true, true, true])');

  // Lesson 2 easy words are built strictly from the 10 Lesson 1 letters + kamatz/patach (12 words, enough for 6-word reading with 0 repeats)
  E('startSyllabusLesson(2)');
  ok(J(w, "wordPool('easy').map(x => x.w)").length === 12, 'Lesson 2 wordPool("easy") yields 12 easy words from the first 10 letters');

  // 5. Lesson 9 (חירִיק: only a + i unlocked) never offers unlearned vowels (o/u/e) in v-i drill
  E('startSyllabusLesson(9)');
  ok(E("current === 'intro'"), 'Lesson 9 starts with intro');
  E('finish([])'); // v-i right after intro
  ok(E("current === 'listen' && ls.mode === 'v-i'"), 'Lesson 9 reaches v-i drill');
  let v9Ok = true;
  for (let i = 0; i < 10; i++) {
    E('ls.q = 0; nextListen()');
    const opts = [...w.document.querySelectorAll('#lsChoices .opt')].map(b => b.textContent);
    if (opts.length !== 3 || opts.some(t => /[ֵֶֹֻ]|וּ|וֹ/.test(t))) v9Ok = false;
  }
  ok(v9Ok, 'Lesson 9 v-i drill contrasts i only against learned kamatz/patach (no e/o/u)');

  // 6. Walk through EVERY ONE of the 30 syllabus lessons and every step cleanly
  let allWalked = true;
  for (let id = 1; id <= 30; id++) {
    let gw = await load(st());
    gw.eval(`startSyllabusLesson(${id})`);
    let guard = 0;
    while (gw.eval('!!lesson') && guard++ < 20) {
      const scr = gw.eval('current');
      if (!scr || scr === 'home' || scr === 'end') { allWalked = false; break; }
      gw.eval(scr === 'intro' ? 'finish([])' : 'finish([true, true])');
    }
    if (gw.eval('current !== "end" || !settings.doneLessons.includes(' + id + ') || lessonScope !== null')) {
      allWalked = false;
      console.log('FAIL walk lesson', id, gw.eval('current'), gw.eval('settings.doneLessons'), gw.eval('lessonScope'));
    }
  }
  ok(allWalked, 'all 30 syllabus lessons walk through every step, mark doneLessons, and clear lessonScope');

  // 7. Failing (< 75%) does NOT mark lesson complete; passing (>= 75%) advances hero to next lesson
  let wProg = await load(st());
  wProg.eval('startSyllabusLesson(1)');
  wProg.eval('finish([])'); // intro
  wProg.eval('finish([false, false, false, false])');
  wProg.eval('finish([false, false, false])');
  ok(wProg.eval('settings.doneLessons.length === 0'), 'failing a syllabus lesson does not mark it done');
  wProg.eval('startSyllabusLesson(1)');
  wProg.eval('finish([])');
  wProg.eval('finish([true, true, true, true])');
  wProg.eval('finish([true, true, true])');
  ok(J(wProg, 'settings.doneLessons').join() === '1', 'passing Lesson 1 records doneLessons=[1]');
  wProg.eval("go('home')");
  ok(/שִׁעוּר 2/.test(wProg.document.querySelector('#sylNextBtn').textContent), 'home hero advances to Lesson 2');
  ok(wProg.document.querySelector('#syllabus .sylItem[data-syl="1"]').classList.contains('done'), 'Lesson 1 card marked done');
  ok(wProg.document.querySelector('#syllabus .sylItem[data-syl="2"]').classList.contains('now'), 'Lesson 2 card highlighted as current');

  // 8. Voice list contains the two new instructions
  const vl = J(w, 'voiceList()');
  ok(!!vl['ins-intro'] && !!vl['ins-syllabusDone'], 'ins-intro and ins-syllabusDone in voiceList()');

  // 9. Zero repetition within any exercise step across all 30 syllabus lessons
  const noRep = J(w, `(() => {
    const bad = [];
    for (let id = 1; id <= SYLLABUS.length; id++) {
      startSyllabusLesson(id);
      let guard = 0;
      while (lesson && guard++ < 20) {
        const scr = current;
        if (scr === 'listen') {
          const seen = new Set([ls.cur.target.item.key]);
          for (let q = 1; q < ls.total; q++) {
            ls.q = q; nextListen();
            const k = ls.cur.target.item.key;
            if (seen.has(k)) bad.push('L' + id + '/listen:' + ls.mode + ':' + k);
            seen.add(k);
          }
        } else if (scr === 'read') {
          const seen = new Set([rd.w.w]);
          for (let q = 1; q < rd.total; q++) {
            rd.q = q; nextWord();
            if (seen.has(rd.w.w)) bad.push('L' + id + '/read:' + rd.w.w);
            seen.add(rd.w.w);
          }
        } else if (scr === 'pick') {
          const seen = new Set([pk.w.w]);
          for (let q = 1; q < pk.total; q++) {
            pk.q = q; nextPick();
            if (seen.has(pk.w.w)) bad.push('L' + id + '/pick:' + pk.w.w);
            seen.add(pk.w.w);
          }
        } else if (scr === 'build') {
          const seen = new Set([bd.w.w]);
          for (let q = 1; q < bd.total; q++) {
            bd.q = q; nextBuild();
            if (seen.has(bd.w.w)) bad.push('L' + id + '/build:' + bd.w.w);
            seen.add(bd.w.w);
          }
        } else if (scr === 'miss') {
          const seen = new Set([ms.w.w]);
          for (let q = 1; q < ms.total; q++) {
            ms.q = q; nextMiss();
            if (seen.has(ms.w.w)) bad.push('L' + id + '/miss:' + ms.w.w);
            seen.add(ms.w.w);
          }
        } else if (scr === 'sound') {
          const seen = new Set([sd.w.w]);
          for (let q = 1; q < sd.total; q++) {
            sd.q = q; nextSound();
            if (seen.has(sd.w.w)) bad.push('L' + id + '/sound:' + sd.w.w);
            seen.add(sd.w.w);
          }
        } else if (scr === 'sentence') {
          const seen = new Set([st.x.s]);
          for (let q = 1; q < st.total; q++) {
            st.q = q; nextSentence();
            if (seen.has(st.x.s)) bad.push('L' + id + '/sentence:' + st.x.s);
            seen.add(st.x.s);
          }
        } else if (scr === 'gap') {
          const seen = new Set([gp.x.s]);
          for (let q = 1; q < gp.total; q++) {
            gp.q = q; nextGap();
            if (seen.has(gp.x.s)) bad.push('L' + id + '/gap:' + gp.x.s);
            seen.add(gp.x.s);
          }
        } else if (scr === 'story') {
          const seen = new Set([sy.s.id]);
          for (let q = 1; q < sy.total; q++) {
            sy.q = q; nextStory();
            if (seen.has(sy.s.id)) bad.push('L' + id + '/story:' + sy.s.id);
            seen.add(sy.s.id);
          }
        } else if (scr === 'find') {
          const seen = new Set(fd.recent.map(x => x.w));
          for (let q = 1; q < fd.total; q++) {
            const before = fd.recent.length;
            fd.q = q; nextFind();
            for (const x of fd.recent.slice(before)) {
              if (seen.has(x.w)) bad.push('L' + id + '/find:' + x.w);
              seen.add(x.w);
            }
          }
        }
        finish(scr === 'intro' ? [] : [true, true]);
      }
    }
    return bad;
  })()`);
  ok(noRep.length === 0, 'zero item repetition within any step across all 30 lessons' + (noRep.length ? ': ' + noRep.slice(0, 8).join(', ') : ''));

  console.log(`phase10: ${pass} passed, ${fail} failed; page errors: ${errors.length}`, errors.slice(0, 5));
  process.exit(fail || errors.length ? 1 : 0);
})();
