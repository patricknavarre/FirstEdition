// sound.js: every effect is synthesised here.
// To use a recorded sound instead, publish the file beside the page and name it in FILES, e.g. bark: 'sfx/bark.mp3'
export const FILES = {
  // throw:'', mailbox:'', porch:'', glass:'', bark:'', horn:'', crash:'', pickup:'', hop:'', land:'', cheer:'', bell:'', splash:'', shout:'', trick:'', beep:'', leaves:'', ding:''
};
let ac, out, noiseBuf, roll, wind, muted = false; const bufs = {};
export function start() {
  if (ac) { ac.resume(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const comp = ac.createDynamicsCompressor(); out = ac.createGain(); out.gain.value = muted ? 0 : .8; out.connect(comp).connect(ac.destination);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  roll = loop('bandpass', 420, .8); wind = loop('bandpass', 900, .5);
  for (const [k, u] of Object.entries(FILES)) if (u) fetch(u).then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b)).then(b => bufs[k] = b).catch(() => { });
}
function loop(type, f, q) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(out); s.start(); return { b, g }; }
export function setMuted(m) { muted = m; if (out) out.gain.value = m ? 0 : .8; }
export const isMuted = () => muted;
let click = 0;
export function ride(speed, ground, air, active, rough, dt, coasting) {
  if (!ac) return; const t = ac.currentTime;
  roll.g.gain.setTargetAtTime(active && ground ? speed * .006 * (rough ? 2.2 : 1) : 0, t, .05); roll.b.frequency.setTargetAtTime((rough ? 260 : 420) + speed * 28, t, .08);
  wind.g.gain.setTargetAtTime(active ? (air ? .11 : Math.max(0, speed - 9) * .008) : 0, t, .12); wind.b.frequency.setTargetAtTime(500 + speed * 55, t, .1);
  if (active && coasting) { click += speed * dt * 2.2; if (click > 1) { click = 0; noise(.012, 4200, 6, .05); } } // freewheel ticks
}
function env(g, t, a, v, d) { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); }
function panner(p) { const n = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain(); if (n.pan) n.pan.value = Math.max(-1, Math.min(1, p || 0)); n.connect(out); return n; }
let curPan = 0;
function tone(type, f0, f1, d, v, delay = 0, a = .004) { const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); env(g, t, a, v, d); o.connect(g).connect(panner(curPan)); o.start(t); o.stop(t + d + a + .05); }
function noise(d, f, q, v, delay = 0, type = 'bandpass', f1, a = .003) { const t = ac.currentTime + delay, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; b.type = type; b.frequency.setValueAtTime(f, t); if (f1) b.frequency.exponentialRampToValueAtTime(f1, t + d); b.Q.value = q; env(g, t, a, v, d); s.connect(b).connect(g).connect(panner(curPan)); s.start(t, Math.random()); s.stop(t + d + a + .05); }
const S = {
  throw() { noise(.2, 700, 1.2, .5, 0, 'bandpass', 2600, .05); },
  mailbox() { tone('triangle', 520, 380, .16, .35); tone('square', 1310, 1180, .09, .08); noise(.06, 2400, 2, .4); S.ding(); },
  porch() { noise(.09, 260, 1, .9, 0, 'lowpass'); S.ding(); },
  ding() { tone('sine', 880, 880, .28, .16, .06); tone('sine', 1318, 1318, .4, .16, .14); },
  lawn() { noise(.1, 500, 1, .3, 0, 'lowpass'); },
  glass() { noise(.35, 5200, .8, .7, 0, 'highpass'); for (let i = 0; i < 7; i++) tone('sine', 2200 + Math.random() * 3600, 2000 + Math.random() * 1500, .12 + Math.random() * .2, .1, Math.random() * .3); },
  bark() { for (const d of [0, .22]) { tone('sawtooth', 330, 150, .11, .32, d); noise(.1, 900, 1.5, .5, d); } },
  horn() { tone('square', 392, 390, .4, .1); tone('square', 494, 492, .4, .1); },
  crash() { noise(.45, 1400, .5, .9, 0, 'lowpass', 200); tone('square', 210, 60, .25, .3); for (let i = 0; i < 4; i++) tone('triangle', 900 + Math.random() * 900, 500, .1, .14, .1 + i * .11); },
  pickup() { tone('triangle', 520, 520, .08, .25); tone('triangle', 780, 780, .08, .25, .07); tone('triangle', 1040, 1040, .16, .25, .14); },
  hop() { tone('sine', 180, 380, .13, .25); noise(.06, 900, 1, .2); },
  land() { noise(.14, 240, .8, 1, 0, 'lowpass'); tone('sine', 110, 55, .14, .45); },
  cheer() { noise(1.7, 1100, .7, .5, 0, 'bandpass', 1500, .25); noise(1.3, 2300, 1.2, .25, .1, 'bandpass', 1800, .2); for (let i = 0; i < 5; i++) tone('sine', 900 + Math.random() * 500, 1500 + Math.random() * 600, .28, .035, Math.random() * .7, .08); },
  bell() { for (const d of [0, .13]) { tone('sine', 2093, 2080, .5, .16, d); tone('sine', 3140, 3120, .3, .07, d); } },
  splash() { noise(.5, 2600, .6, .4, 0, 'bandpass', 900); },
  shout() { for (const [d, f] of [[0, 230], [.16, 280], [.32, 190]]) { tone('sawtooth', f, f * .8, .13, .2, d, .02); noise(.12, 850, 3, .3, d); } },
  trick() { tone('triangle', 440, 900, .18, .16); },
  beep() { tone('square', 1040, 1040, .16, .07); },
  leaves() { noise(.4, 3600, .7, .45, 0, 'bandpass', 1700); },
  tick() { tone('square', 660, 660, .07, .1); }, go() { tone('square', 990, 990, .3, .12); }
};
export function play(name, pan = 0) {
  if (!ac || muted) return; curPan = pan;
  if (bufs[name]) { const s = ac.createBufferSource(); s.buffer = bufs[name]; s.connect(panner(pan)); s.start(); } else S[name]?.();
  curPan = 0;
}
