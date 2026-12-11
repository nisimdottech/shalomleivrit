const { load, errors } = require('./harness.cjs');
(async () => {
  const w = await load();
  const E = s => w.eval(s);
  const acts = { listen: ['name', 'syl'], sound: ['letter', 'syl', 'plain'], rows: [null, 'plain'], read: ['easy', 'long'], build: ['easy', 'long'],
    sentence: [null, 'plain'], pick: ['easy', 'long', null, 'plain'], gap: [null, 'plain'], story: [null, 'plain', 'talk'], find: ['easy', 'long', 'mix', 'plain'], miss: ['easy', 'long'], meaning: [null], heshe: [null] };
  const next = { listen: 'nextListen', sound: 'nextSound', rows: 'nextRow', read: 'nextWord', build: 'nextBuild', sentence: 'nextSentence', pick: 'nextPick', gap: 'nextGap', story: 'nextStory', find: 'nextFind', miss: 'nextMiss', meaning: 'nextMeaning', heshe: 'nextHeshe' };
  const state = { listen: 'ls', sound: 'sd', rows: 'rw', read: 'rd', build: 'bd', sentence: 'st', pick: 'pk', gap: 'gp', story: 'sy', find: 'fd', miss: 'ms', meaning: 'mn', heshe: 'hs' };
  const fails = {};
  const allL = JSON.parse(E('JSON.stringify(LETTERS.map(l=>l.id))')), allV = JSON.parse(E('JSON.stringify(ALL_VOWELS)'));
  const pickN = (arr, n) => arr.slice().sort(() => Math.random() - .5).slice(0, n);
  for (let trial = 0; trial < 400; trial++) {
    const letters = trial % 4 === 0 ? allL : pickN(allL, 3 + Math.floor(Math.random() * 6));
    const vowels = trial % 5 === 0 ? allV : pickN(allV, 1 + Math.floor(Math.random() * 3));
    E(`settings.letters = ${JSON.stringify(letters)}; settings.vowels = ${JSON.stringify(vowels)}; settings.level = ${1 + trial % 9};`);
    // every other setup runs in the adults' look, as an English-speaking adult
    E(trial % 2 ? `settings.learner = {native:'en', age:'adult', ui:'en'}; applyLook();` : `settings.learner = null; applyLook();`);
    for (const [a, vs] of Object.entries(acts)) for (const v of vs) {
      try {
        E(`roundV = ${JSON.stringify(v)}; roundN = 6; go('${a}');`);
        for (let i = 0; i < 4; i++) E(`${state[a]}.q = 0; ${next[a]}();`);
        // check the rendered choices: need >=2 options and exactly one target
      } catch (e) {
        const k = `${a}/${v}: ${e.message}`; (fails[k] = fails[k] || []).push({ letters, vowels });
      }
    }
  }
  for (const [k, l] of Object.entries(fails)) console.log(l.length, 'x', k, JSON.stringify(l[0]));
  console.log('other errors', errors.slice(0, 5));
})();
