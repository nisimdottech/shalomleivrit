// the adults' app is benched: every device gets the children's reading app, and nothing stored is lost
const { load, errors } = require('./harness.cjs');
let pass = 0, fail = 0;
const ok = (c, name, info) => { if (c) pass++; else { fail++; console.log('FAIL', name, info === undefined ? '' : info); } };
(async () => {
  // a device that was set up for an English-speaking adult
  const adult = { native: 'en', age: 'adult', ui: 'help', g: 'm' };
  const w = await load({ 'shalom-adult': false, 'shalom-settings': { levelSet: true, level: 3, learner: adult, lookPref: 'adult' } }), E = s => w.eval(s);
  ok(E('look()') === 'kids' && E('document.documentElement.dataset.look') === 'kids', 'kids look', E('look()'));
  ok(E('track()') === 'reading', 'reading track', E('track()'));
  ok(!E('helpOn()') && !w.document.querySelector('.en') && !w.document.querySelector('.dash'), 'no English help, no adult dashboard');
  ok(E('JSON.stringify(settings.learner)') === JSON.stringify(adult) && E('settings.lookPref') === 'adult', 'what the device set up is kept');
  E("go('parent')");
  ok(E("$('#pLook').style.display") === 'none' && /ילד שמדבר עברית/.test(E("$('#pWho').textContent")), 'Settings: no look switch, plain learner line');
  // setup asks only how to address the child
  E("go('who')");
  ok(E("$('#whoNative').parentElement.style.display") === 'none' && E("$('#whoAge').parentElement.style.display") === 'none' && E("$('#whoUiBox').style.display") === 'none', 'setup: only the address question');
  ok(!w.document.querySelector('#who .en'), 'setup: no English');
  w.document.querySelector('#whoG button').click();
  ok(!E("$('#whoGo').disabled"), 'setup: one answer is enough');
  w.document.querySelector('#whoGo').click();
  ok(E('settings.learner.native') === 'he' && E('settings.learner.age') === 'child' && E('settings.learner.ui') === 'he', 'setup: a Hebrew-speaking child', E('JSON.stringify(settings.learner)'));
  // a first visit
  const n = await load({ 'shalom-adult': false }), N = s => n.eval(s);
  ok(N('current') === 'who' && N("$('#whoNative').parentElement.style.display") === 'none', 'first visit: the short setup', N('current'));
  // the switch brings the adults' app back on a device
  const b = await load({ 'shalom-adult': true, 'shalom-settings': { levelSet: true, level: 3, learner: adult } }), B = s => b.eval(s);
  ok(B('look()') === 'adult' && B('track()') === 'language', 'switched on: the adults\' app is back');
  console.log(`bench: ${pass} passed, ${fail} failed; page errors: ${errors.length}`, errors.slice(0, 5));
  process.exit(fail || errors.length ? 1 : 0);
})().catch(e => { console.log('TEST ERROR', e.stack); process.exit(1); });
