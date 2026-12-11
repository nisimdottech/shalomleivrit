const { load, errors } = require('./harness.cjs');
(async () => { const w = await load(); const E = s => w.eval(s);
const allL = JSON.parse(E('JSON.stringify(LETTERS.map(l=>l.id))')), allV = JSON.parse(E('JSON.stringify(ALL_VOWELS)'));
const pickN = (a, n) => a.slice().sort(() => Math.random() - .5).slice(0, n);
let crash = 0, bad = 0;
for (let t = 0; t < 3000; t++) {
  E(`settings.letters=${JSON.stringify(pickN(allL, 3 + t % 8))}; settings.vowels=${JSON.stringify(pickN(allV, 1 + t % 4))};`);
  try { E("roundV='plain'; roundN=6; go('sound'); for (let i=0;i<5;i++){ sd.q=0; nextSound(); }");
    const n = E("document.querySelectorAll('#sdChoices button').length"); if (n < 2) bad++;
  } catch (e) { crash++; }
}
console.log('plain first-sound, 3000 setups x 6 questions: crashes', crash, 'rounds with <2 choices', bad, 'errors', errors.length);
})();
