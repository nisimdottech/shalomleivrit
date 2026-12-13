// work that waits (a feedback cue, a microphone permission) must not carry on after the screen changed
const { load, errors } = require('./harness.cjs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, name, info) => { if (c) pass++; else { fail++; console.log('FAIL', name, info === undefined ? '' : info); } };
const fakeAudio = w => {
  const node = () => ({ type: '', frequency: { setValueAtTime() {} }, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} });
  w.AudioContext = function () { return { state: 'running', currentTime: 0, destination: {}, resume() {}, close: async () => {}, createOscillator: node, createGain: node }; };
};
(async () => {
  // 1. the child answers right, then taps home while the "correct" cue plays: no word on the home screen, no next question
  const w = await load({ 'shalom-settings': { levelSet: true, level: 2, cues: true } }), E = s => w.eval(s);
  fakeAudio(w);
  // a sound "ends" shortly after it starts (jsdom plays nothing)
  w.HTMLMediaElement.prototype.play = function () { setTimeout(() => this.dispatchEvent(new w.Event('ended')), 30); return Promise.resolve(); };
  E("roundV = 'syl'; roundN = 6; go('listen')");
  const played = [];
  E("window.__play = Sound.play.bind(Sound); Sound.play = (items, node) => { window.__played.push(current); return window.__play(items, node); }");
  w.__played = played;
  const q = E('ls.q'), right = E('ls.cur.options.indexOf(ls.cur.target)');
  w.document.querySelectorAll('#lsChoices button')[right].click();
  await sleep(50);
  E("go('home')");
  await sleep(1500);
  ok(E('current') === 'home', 'left for home', E('current'));
  ok(!played.length, 'no word played after leaving during the cue', JSON.stringify(played));
  ok(E('ls.q') === q, 'the old round did not move on', E('ls.q'));
  ok(E('ls.results.length') === 1, 'the answer itself was recorded', E('ls.results.length'));

  // 2. the same answer without leaving: the word plays and the round moves on
  played.length = 0;
  E("roundV = 'syl'; roundN = 6; go('listen')");
  const q2 = E('ls.q'), right2 = E('ls.cur.options.indexOf(ls.cur.target)');
  w.document.querySelectorAll('#lsChoices button')[right2].click();
  await sleep(2500);
  ok(played.length >= 1 && played[0] === 'listen', 'staying: the word plays', JSON.stringify(played));
  ok(E('ls.q') === q2 + 1, 'staying: the next question comes', E('ls.q'));

  // 3. microphone permission answered after the parent left the recording screen: the stream is released at once
  let release, stopped = 0;
  w.navigator.mediaDevices = { getUserMedia: () => new Promise(r => { release = () => r({ getTracks: () => [{ stop: () => stopped++ }] }); }) };
  E("go('parent')");
  const res = E('Mic.listen()');
  await sleep(20);
  E("go('home')");
  release();
  const got = await res;
  ok(got === null, 'a late microphone answer gives no recording', got);
  ok(stopped === 1 && !E('Mic.stream'), 'the late stream is stopped and not kept', stopped);

  // 3b. clearing practice data asks first: the button only opens the question, "cancel" keeps everything
  const w3 = await load({ 'shalom-settings': { levelSet: true }, 'shalom-stats': { 'w-x': { n: 3, w: 1, label: 'x' } } }), E3 = s => w3.eval(s);
  E3("go('parent')");
  const tap3 = sel => w3.document.querySelector(sel).click();
  tap3('#resetStats');
  ok(E3("$('#statsConfirm').style.display") === '' && E3("!!myStats['w-x']"), 'practice reset: asks, nothing cleared yet');
  tap3('#statsNo');
  ok(E3("$('#statsConfirm').style.display") === 'none' && E3("!!myStats['w-x']"), 'practice reset: cancel keeps the data');
  tap3('#resetStats'); tap3('#statsYes');
  ok(!E3("myStats['w-x']") && /נמחקו/.test(E3("$('#resetMsg').textContent")) && E3("$('#statsConfirm').style.display") === 'none', 'practice reset: yes clears and says so');

  // 4. a reset that cannot be saved on this device does not start the app again (that would bring the old state back)
  const w2 = await load({ 'shalom-settings': { levelSet: true, level: 5, font: 'print' } }), E2 = s => w2.eval(s);
  E2("go('parent')");
  w2.Storage.prototype.setItem = () => { throw new Error('QuotaExceededError'); };
  await E2("resetApp('settings')"); await sleep(20);
  ok(/⚠/.test(E2("$('#resetMsg').textContent")), 'failed reset: the parent is told', E2("$('#resetMsg').textContent"));
  ok(E2('current') === 'parent' && E2('settings.level') === 5 && E2('settings.font') !== 'print', 'failed reset: still applied for now, progress kept', E2('JSON.stringify([current, settings.level, settings.font])'));
  ok(E2("$('#storageWarn').style.display") !== 'none', 'failed reset: the storage warning shows');

  console.log(`reliability: ${pass} passed, ${fail} failed; page errors: ${errors.length}`, errors.slice(0, 5));
  process.exit(fail || errors.length ? 1 : 0);
})().catch(e => { console.log('TEST ERROR', e.stack); process.exit(1); });
