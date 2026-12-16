const { load, errors } = require('./harness.cjs');
// seeded, so a failure can be replayed: SEED=<n> node <test> ..
const SEED = +process.env.SEED || 12345;
const rng = (a => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; })(SEED);
(async () => {
  const w = await load();
  const E = s => w.eval(s);
  w.Math.random = rng;
  const acts = { listen: ['name', 'syl', 'finals', 'dagesh', 'vowel', 'v-a', 'v-i', 'v-e', 'v-o', 'v-u', 'shva'], sound: ['letter', 'syl', 'shva-na', 'plain'], rows: [null, 'shva-nach', 'plain'], read: ['easy', 'long', 'shva', 'hataf', 'gnuva'], build: ['easy', 'long'],
    sentence: [null, 'plain'], pick: ['easy', 'long', null, 'plain'], gap: [null, 'plain'], story: [null, 'plain', 'talk'], find: ['easy', 'long', 'mix', 'plain'], miss: ['easy', 'long', 'finals'], meaning: [null], heshe: [null] };
  const next = { listen: 'nextListen', sound: 'nextSound', rows: 'nextRow', read: 'nextWord', build: 'nextBuild', sentence: 'nextSentence', pick: 'nextPick', gap: 'nextGap', story: 'nextStory', find: 'nextFind', miss: 'nextMiss', meaning: 'nextMeaning', heshe: 'nextHeshe' };
  const state = { listen: 'ls', sound: 'sd', rows: 'rw', read: 'rd', build: 'bd', sentence: 'st', pick: 'pk', gap: 'gp', story: 'sy', find: 'fd', miss: 'ms', meaning: 'mn', heshe: 'hs' };
  const fails = {};
  const allL = JSON.parse(E('JSON.stringify(LETTERS.map(l=>l.id))')), allV = JSON.parse(E('JSON.stringify(ALL_VOWELS)'));
  const pickN = (arr, n) => arr.slice().sort(() => rng() - .5).slice(0, n);
  for (let trial = 0; trial < 400; trial++) {
    const letters = trial % 4 === 0 ? allL : pickN(allL, 3 + Math.floor(rng() * 6));
    const vowels = trial % 5 === 0 ? allV : pickN(allV, 1 + Math.floor(rng() * 3));
    E(`settings.letters = ${JSON.stringify(letters)}; settings.vowels = ${JSON.stringify(vowels)}; settings.level = ${1 + trial % 9};`);
    // every other setup runs in the adults' look, as an English-speaking adult
    E(trial % 2 ? `settings.learner = {native:'en', age:'adult', ui:'en'}; applyLook();` : `settings.learner = null; applyLook();`);
    for (const [a, vs] of Object.entries(acts)) for (const v of vs) {
      try {
        E(`roundV = ${JSON.stringify(v)}; roundN = 6; go('${a}');`);
        for (let i = 0; i < 4; i++) E(`${state[a]}.q = 0; ${next[a]}();`);
      } catch (e) {
        const k = `${a}/${v}: ${e.message}`; (fails[k] = fails[k] || []).push({ letters, vowels });
      }
    }
  }
  for (const [k, l] of Object.entries(fails)) console.log(l.length, 'x', k, JSON.stringify(l[0]));
  const nf = Object.values(fails).reduce((a, l) => a + l.length, 0);
  console.log(`fuzz (seed ${SEED}): ${nf} failed rounds; page errors: ${errors.length}`, errors.slice(0, 5));
  process.exit(nf || errors.length ? 1 : 0);
})().catch(e => { console.log('TEST ERROR', e.stack); process.exit(1); });
