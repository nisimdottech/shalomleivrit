// Phase 6: the word bank in themed units, each word with its form (masculine / feminine), the meaning activity by unit (6a); sentence patterns in four forms, "הוּא אוֹ הִיא?" and short conversations (6b).
const fs = require('fs'), path = require('path');
const { load, errors, REPO } = require('./harness.cjs');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const adult = (o = {}) => ({ 'shalom-settings': Object.assign({ level: 4, levelSet: true, guided: true,
  learner: { native: 'en', age: 'adult', ui: 'help', g: 'f' } }, o) });
const kid = { 'shalom-settings': { level: 4, levelSet: true, guided: true, learner: { native: 'en', age: 'child', ui: 'he', g: 'm' } } };
const J = (w, s) => JSON.parse(w.eval(`JSON.stringify(${s})`));
(async () => {
  let w = await load(adult()), E = s => w.eval(s);

  // 1. the word bank
  const words = J(w, 'WORDS.map(x => ({ s: x.s, w: x.w, e: x.e, g: x.g, t: x.t, k: x.k, of: x.of || "", fem: x.fem || "", letters: x.letters.length }))');
  const themes = J(w, 'Object.keys(THEMES)'), order = J(w, 'THEME_ORDER');
  ok(words.length >= 300, 'at least 300 words: ' + words.length);
  ok(words.every(x => themes.includes(x.t)), 'every word is in a unit');
  ok(['kids', 'adult'].every(l => order[l].length === themes.length && themes.every(t => order[l].includes(t))), 'each look teaches every unit once');
  ok(themes.every(t => words.filter(x => x.t === t).length >= 8), 'every unit has at least 8 words');
  ok(words.every(x => ['m', 'f', 'mp', 'fp', '-'].includes(x.g)), 'every word has a form');
  ok(words.every(x => !x.k || x.k === 'kids' || x.k === 'adult'), 'look tags are kids or adult');
  ok(new Set(words.map(x => x.w)).size === words.length, 'no word twice');
  ok(words.every(x => x.s.split('|').every(p => p) && x.s.replace(/\|/g, '') === x.w && x.letters > 0), 'syllables join into the word');
  const byW = new Map(words.map(x => [x.w, x]));
  const fems = words.filter(x => x.of);
  ok(fems.length >= 20 && fems.every(x => x.g === 'f' && byW.has(x.of) && byW.get(x.of).g === 'm'), 'every feminine pair points to its masculine word: ' + fems.length);
  const pics = new Map();
  const clash = words.filter(x => { const o = pics.get(x.e); pics.set(x.e, x); return o && x.of !== o.w && o.of !== x.w; });
  ok(!clash.length, 'one picture per word, apart from pairs: ' + clash.map(x => x.w).join(' '));
  const twoPics = fems.filter(x => x.e !== byW.get(x.of).e).map(x => x.w);
  ok(['רוֹפְאָה', 'מוֹרָה', 'אִשָּׁה', 'יַלְדָּה', 'שׁוֹטֶרֶת'].every(x => twoPics.includes(x)), 'pairs with their own pictures: ' + twoPics.length);
  ok(words.filter(x => x.t === 'colors').every(x => x.fem), 'every colour carries its feminine form');
  ok(byW.get('יָד').g === 'f' && byW.get('לַיְלָה').g === 'm' && byW.get('מַיִם').g === 'mp' && byW.get('כְּפָפוֹת').g === 'fp', 'forms: יָד f, לַיְלָה m, מַיִם mp, כְּפָפוֹת fp');
  ok(!words.some(x => /\s/.test(x.w)), 'no multi-word entries');
  // the spelling without nikud
  const male = J(w, "['בִּנְיָן', 'מַדְחֹם', 'שְׁתַּיִם', 'סֻכָּרִיָּה', 'אִכָּר'].map(male)");
  ok(male.join(' ') === 'בניין מדחום שתיים סוכרייה איכר', 'full spellings: ' + male.join(' '));
  ok(J(w, 'WORDS.map(x => male(x.w))').every(x => !/[֑-ׇ]/.test(x)), 'every full spelling has no nikud');

  // 2. which words each look sees
  ok(J(w, 'lookWords().filter(x => x.k === "kids").length') === 0 && J(w, 'lookWords().some(x => x.k === "adult")'), 'adults: kids-only words left out');
  let k = await load(kid);
  ok(J(k, 'lookWords().filter(x => x.k === "adult").length') === 0 && J(k, 'lookWords().some(x => x.w === "דֻּבִּי")'), 'kids: adult-only words left out');

  // 3. the current unit
  ok(E('vocabUnit()') === 'people', 'a new adult starts with people');
  ok(k.eval('vocabUnit()') === 'animals', 'a new child starts with animals');
  const know = (win, t, share = 1) => win.eval(`{ const u = lookWords().filter(x => x.t === '${t}'); u.slice(0, Math.ceil(u.length * ${share})).forEach(x => { record(meanKey(x), x.w, true); }); combineStats(); }`);
  know(w, 'people', 0.5);
  ok(E('vocabUnit()') === 'people', 'half the unit known: the unit stays');
  know(w, 'people');
  ok(E('vocabUnit()') === 'food', 'the unit known: the next unit opens');
  // a wrong answer after a right one: no longer known
  E("{ const x = WORDS.find(x => x.w === 'אִישׁ'); record(meanKey(x), x.w, false); record(meanKey(x), x.w, false); combineStats(); }");
  ok(E("wordKnown(WORDS.find(x => x.w === 'אִישׁ'))") === false, 'more wrong than right: not known');

  // 4. what a round asks
  E("lesson = { mode: 'lesson', steps: [], i: 0, results: [] }");
  ok(J(w, 'meaningPool(0).map(x => x.t)').every(t => t === 'food'), 'most questions come from the current unit');
  const rev = J(w, 'meaningPool(2).map(x => x.w)');
  ok(rev.length === 1 && rev[0] === 'אִישׁ', 'every third question reviews an earlier unit, missed words first: ' + rev.join(' '));
  know(w, 'food', 0.6);
  ok(J(w, 'meaningPool(0)').length >= 2 && J(w, 'meaningPool(0).map(x => x.w)').every(x => E(`!wordKnown(WORDS.find(y => y.w === '${x}'))`)), 'the unit asks the words not known yet');
  E("lesson = { mode: 'place', steps: [], i: 0, results: [] }");
  ok(J(w, 'meaningPool(0).length') === J(w, 'lookWords().length'), 'placement samples every unit');
  E("lesson = { mode: 'retest', steps: [], i: 0, results: [] }");
  ok(J(w, 'meaningPool(0).length') === J(w, 'lookWords().length'), 're-tests sample every unit');
  E('lesson = null');

  // 5. the board: a pair with its own picture is offered together, a pair with one picture never
  const board = async (win, word) => {
    win.eval(`fresh = (tag, pool, round) => { const x = WORDS.find(y => y.w === '${word}'); round.push(x); return x; }`);
    win.eval("go('meaning')"); await new Promise(r => setTimeout(r, 50));
    return [...win.document.querySelectorAll('#mnChoices button')].map(b => b.innerHTML);
  };
  const pic = x => J(w, `picHTML(WORDS.find(y => y.w === '${x}').e)`);
  for (let i = 0; i < 5; i++) {
    const b = await board(w, 'רוֹפְאָה');
    ok(b.length === 4 && b.includes(pic('רוֹפְאָה')) && b.includes(pic('רוֹפֵא')), 'רוֹפְאָה: רוֹפֵא is on the board');
  }
  let b = await board(w, 'זַמָּר');
  ok(b.includes(pic('זַמֶּרֶת')), 'זַמָּר: זַמֶּרֶת is on the board');
  for (let i = 0; i < 5; i++) {
    b = await board(k, 'כַּלְבָּה');
    ok(b.length === 4 && b.filter(x => x === pic('כֶּלֶב')).length === 1, 'כַּלְבָּה: one dog picture only');
  }
  b = await board(w, 'מְעִיל');
  ok(new Set(b).size === 4, 'four different pictures');
  // answering still records the word
  w.document.querySelector('#mnChoices').querySelectorAll('button').forEach(x => { if (x.innerHTML === pic('מְעִיל')) x.click(); });
  await new Promise(r => setTimeout(r, 50));
  ok(E("!!myStats[meanKey(WORDS.find(x => x.w === 'מְעִיל'))]"), 'the answer is recorded for the word');

  // 6. phase 6b: sentence patterns in four forms
  const pats = J(w, 'PATTERNS');
  ok(pats.length >= 15 && pats.every(p => p.v.length === 4 && new Set(p.v).size === 4), 'patterns: each verb in four different forms: ' + pats.length);
  const forms = J(w, 'FORMS');
  ok(pats.every(p => ['הוּא', 'הִיא', 'הֵם', 'הֵן'].every((who, i) => forms.some(x => x.s === `${who} _ ${p.rest}` && x.a === p.v[i] && x.o === p.v[i ^ 1]))),
    'each pattern: a sentence for הוּא, הִיא, הֵם and הֵן, the other form as the wrong choice');
  ok(pats.every(p => forms.some(x => x.k === 'me' && x.s === `אֲנִי _ ${p.rest}`)), 'each pattern: a sentence about the learner');
  ok(new Set(forms.map(x => x.s)).size === forms.length, 'no sentence twice');
  // the "I" sentences follow how the learner asked to be addressed
  const meF = J(w, "formParts(FORMS.find(x => x.s === 'אֲנִי _ בַּטֶּלֶפוֹן'))");
  ok(meF.a === 'מְדַבֶּרֶת' && meF.o === 'מְדַבֵּר', 'addressed as אַתְּ: אֲנִי מְדַבֶּרֶת is right');
  let wm = await load(adult({ learner: { native: 'en', age: 'adult', ui: 'help', g: 'm' } }));
  ok(J(wm, "formParts(FORMS.find(x => x.s === 'אֲנִי _ בַּטֶּלֶפוֹן'))").a === 'מְדַבֵּר', 'addressed as אַתָּה: אֲנִי מְדַבֵּר is right');

  // 7. "הוּא אוֹ הִיא?"
  ok(J(w, 'HESHE.length') === pats.length * 4, 'one phrase per form: ' + J(w, 'HESHE.length'));
  const hsBoard = async (win, phrase) => {
    win.eval(`fresh = (tag, pool, round) => { const x = pool.find(y => y.s === '${phrase}') || pool[0]; round.push(x); return x; }`);
    win.eval("go('heshe')"); await new Promise(r => setTimeout(r, 50));
    return [...win.document.querySelectorAll('#hsChoices button')];
  };
  let hb = await hsBoard(w, 'אוֹכֶלֶת תַּפּוּחַ');
  ok(hb.length === 2 && /הוּא/.test(hb.map(b => b.textContent).join()) && /הִיא/.test(hb.map(b => b.textContent).join()), 'a singular phrase offers הוּא and הִיא');
  ok(w.document.querySelector('#hsText').classList.contains('hidden'), 'nothing written before the answer');
  hb.find(b => /הוּא/.test(b.textContent)).click(); await new Promise(r => setTimeout(r, 30));
  ok(hb.find(b => /הוּא/.test(b.textContent)).classList.contains('no') && E('hs.firstTry') === false, 'הוּא for אוֹכֶלֶת: wrong');
  hb.find(b => /הִיא/.test(b.textContent)).click(); await new Promise(r => setTimeout(r, 30));
  ok(E("!!myStats['hs-' + plain('אוֹכֶלֶת תַּפּוּחַ')]") && E("myStats['hs-' + plain('אוֹכֶלֶת תַּפּוּחַ')].w") === 1, 'the answer is recorded, wrong on the first try');
  ok(/הִיא אוֹכֶלֶת תַּפּוּחַ/.test(w.document.querySelector('#hsText').textContent), 'after the answer: the whole sentence shows');
  hb = await hsBoard(w, 'יוֹשְׁבוֹת עַל הַכִּסֵּא');
  ok(hb.length === 2 && /הֵם/.test(hb[0].textContent + hb[1].textContent) && /הֵן/.test(hb[0].textContent + hb[1].textContent), 'a plural phrase offers הֵם and הֵן');
  ok(hb.some(b => b.textContent.includes('👩👩')), 'adults: grown-up pictures');
  k = await load(kid);
  hb = await hsBoard(k, 'רוֹצֶה מַיִם');
  ok(hb.some(b => b.textContent.includes('👦')) && !hb.some(b => b.textContent.includes('👨')), 'kids: children pictures');

  // 8. short conversations
  const talks = J(w, "STORIES.filter(s => s.talk).map(s => ({ k: s.k, n: s.lines.length, a: s.a, o: s.o }))");
  ok(talks.length >= 8 && talks.every(t => t.n >= 3 && t.o.length === 2 && !t.o.includes(t.a)), 'conversations: lines, a question, three pictures: ' + talks.length);
  ok(talks.some(t => t.k === 'adult') && talks.some(t => t.k === 'kids'), 'conversations for both looks');
  ok(J(w, "storyPool(null).every(s => s.k !== 'kids')") && J(k, "storyPool(null).every(s => s.k !== 'adult')"), 'each look sees its own conversations');
  ok(J(w, "storyPool('talk').every(s => s.talk && s.k === 'adult')") && J(w, "storyPool('talk').length") >= 4, 'the talk variant: conversations only');
  ok(!J(w, "STORIES.filter(s => s.talk).flatMap(s => s.lines).join(' ')").includes('—'), 'no dashes in the lines: the turns show by place');
  E("roundV = 'talk'; roundN = 1; go('story')"); await new Promise(r => setTimeout(r, 50));
  ok(w.document.querySelector('#syText').classList.contains('talk') && w.document.querySelectorAll('#syText .sline').length >= 3, 'a conversation shows its lines as turns');
  ok(J(k, 'levelKeys(8)').length === J(k, 'storyPool(null).length'), 'kids level 8 counts only the kids stories');

  // 9. where they come in
  const tp = (win, lv, sk) => J(win, `todayPlan(${lv}, ${JSON.stringify(sk)}, 3).steps.map(s => [s[0], s[1], s[2] || null, s.tag])`);
  const base6 = { letters: 1, nikud: 1, words: 1, long: 1, sentences: 1, at: Date.now() };
  let pl = tp(w, 6, Object.assign({ gender: .3, vocab: .9 }, base6));
  ok(pl.some(s => s[0] === 'heshe' && s[3] === 'gender') && pl.some(s => s[0] === 'form' && s[3] === 'gender'), 'gender practice mixes the right form and he or she');
  pl = tp(w, 6, Object.assign({ gender: .9, vocab: .3 }, base6));
  ok(pl.some(s => s[0] === 'story' && s[2] === 'talk' && s[3] === 'vocab'), 'meaning practice includes a conversation from level 6');
  pl = tp(w, 5, Object.assign({ vocab: .3 }, base6));
  ok(!pl.some(s => s[2] === 'talk'), 'no conversations before level 6');
  E('settings.level = 6; settings.guided = false; renderLevels()');
  const menu = w.document.querySelector('#freeMenu').textContent;
  ok(/הוּא אוֹ הִיא/.test(menu) && /שִׂיחָה קְצָרָה/.test(menu), 'extra practice offers he or she and a conversation');
  let rd = await load({ 'shalom-settings': { level: 8, levelSet: true } });
  ok(!/הוּא אוֹ הִיא/.test(rd.document.querySelector('#freeMenu').textContent), 'reading track: not offered');

  // 10. the voice list for Azure matches the app, so recording the new words is one command
  const list = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'voice-list.json'), 'utf8'));
  const app = J(w, 'voiceList()');
  ok(JSON.stringify(list) === JSON.stringify(app), 'tools/voice-list.json is up to date with the app');
  ok(['word-רופאה', 'word-בנין', 'word-מעיל', 'hs-אוכלת תפוח', 'line-חם, תודה.'].every(x => app[x]), 'new words, phrases and conversation lines are in the voice list');

  console.log(`phase6: ${pass} passed, ${fail} failed; page errors: ${errors.length}`, errors.slice(0, 3));
  process.exit(fail ? 1 : 0);
})();
