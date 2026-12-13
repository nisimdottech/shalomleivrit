const { load, errors } = require('./harness.cjs');
// seeded, so a failure can be replayed: SEED=<n> node <test> ..
const SEED = +process.env.SEED || 12345;
const rng = (a => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; })(SEED);
(async () => { const w = await load(); const E = s => w.eval(s); w.Math.random = rng;
const allL = JSON.parse(E('JSON.stringify(LETTERS.map(l=>l.id))')), allV = JSON.parse(E('JSON.stringify(ALL_VOWELS)'));
const pickN = (a, n) => a.slice().sort(() => rng() - .5).slice(0, n);
let crash = 0, bad = 0;
for (let t = 0; t < 3000; t++) {
  E(`settings.letters=${JSON.stringify(pickN(allL, 3 + t % 8))}; settings.vowels=${JSON.stringify(pickN(allV, 1 + t % 4))};`);
  try { E("roundV='plain'; roundN=6; go('sound'); for (let i=0;i<5;i++){ sd.q=0; nextSound(); }");
    const n = E("document.querySelectorAll('#sdChoices button').length"); if (n < 2) bad++;
  } catch (e) { crash++; }
}
console.log('plain first-sound, 3000 setups x 6 questions: crashes', crash, 'rounds with <2 choices', bad, 'errors', errors.length, '(seed ' + SEED + ')');
process.exit(crash || bad || errors.length ? 1 : 0);
})().catch(e => { console.log('TEST ERROR', e.stack); process.exit(1); });
