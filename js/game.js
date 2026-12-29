// game.js: input, riding, hazards, throwing, stunts, cameras and screens.
import { THREE, G, MAT, build, rng, clamp, lerp, damp, textSprite } from './kit.js';
import { ROUTES, BMX_LEN, ROAD, CURB, JUMPS, dirt, makeWorld } from './world.js';
import { Rider, neighbour, dog, car, kid, SKINS, BIKES } from './people.js';
import * as snd from './sound.js';

// ---- things to tune
const T = { cruise: 9.5, sprint: 15, slow: 3.5, g: 13, hop: 5.4, lives: 4, maxLives: 6, papers: 12, maxPapers: 24, bundle: 6, mailbox: 250, porch: 200, tapTime: .2, flip: 5.9, spin: 5.6 };

const $ = i => document.getElementById(i), TAU = Math.PI * 2;
const opts = { who: 'girl', bike: 0, skin: 1, route: 0, cam: 0, best: {}, muted: false };
try { Object.assign(opts, JSON.parse(localStorage.getItem('first-edition') || '{}')); } catch { }
const save = () => { try { localStorage.setItem('first-edition', JSON.stringify(opts)); } catch { } };

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
let pr = Math.min(devicePixelRatio || 1, 1.75); renderer.setPixelRatio(pr); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; $('view').append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .1, 700);

let W, rider, R, state = 'menu', time = 0, ents = [], papers = [], parts = [], kickers = [], S, back = 'menu';
const lat = 5.2;

// ---- input
const key = {}, pad = {}, touch = {}, stick = { x: 0, y: 0 }; let device = 'key', prev = {};
addEventListener('keydown', e => { if (e.repeat) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && state !== 'menu' && !document.querySelector('.veil:not([hidden])')) e.preventDefault(); key[e.code] = 1; device = 'key'; snd.start(); if (e.code === 'KeyM') mute(); });
addEventListener('keyup', e => key[e.code] = 0); addEventListener('blur', () => { for (const k in key) key[k] = 0; if (state === 'ride' || state === 'count') pause(); });
addEventListener('pointerdown', e => { snd.start(); if (e.pointerType === 'touch') { device = 'touch'; document.body.classList.add('touch'); } });
document.querySelectorAll('#pad button').forEach(b => { const k = b.dataset.k, set = v => e => { e.preventDefault(); touch[k] = v; b.classList.toggle('on', !!v); }; b.addEventListener('pointerdown', set(1)); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, set(0)); });
{ const el = $('stick'), nub = el.firstElementChild; let id = null; const mv = e => { if (e.pointerId !== id) return; const r = el.getBoundingClientRect(); let x = (e.clientX - r.left - 68) / 52, y = (e.clientY - r.top - 68) / 52; const l = Math.max(1, Math.hypot(x, y)); stick.x = x / l; stick.y = y / l; nub.style.transform = `translate(${stick.x * 40}px,${stick.y * 40}px)`; };
  el.addEventListener('pointerdown', e => { id = e.pointerId; el.setPointerCapture(id); mv(e); }); el.addEventListener('pointermove', mv); for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => { id = null; stick.x = stick.y = 0; nub.style.transform = ''; }); }
// Phones: keep the browser from treating play as a gesture. Two thumbs down reads as a pinch and quick taps as a double-tap zoom,
// and a zoomed page swallows the controls. Menus still scroll and click with one finger.
{ const stop = e => { if (e.cancelable) e.preventDefault(); }, ui = e => e.target.closest?.('#menu, .veil'), o = { passive: false };
  for (const n of ['touchstart', 'touchmove', 'touchend']) document.addEventListener(n, e => { if (!ui(e) || e.touches.length > 1) stop(e); }, o);
  for (const n of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick', 'contextmenu']) document.addEventListener(n, stop, o); }
let gp = null, navT = 0;
function readInput() {
  gp = null; try { for (const g of navigator.getGamepads?.() || []) if (g?.connected) { gp = g; break; } } catch { }
  const b = i => gp?.buttons[i]?.value > .3 ? 1 : 0, dz = v => Math.abs(v || 0) < .16 ? 0 : v; let gx = dz(gp?.axes[0]), gy = dz(gp?.axes[1]);
  if (b(14)) gx = -1; if (b(15)) gx = 1; if (b(12)) gy = -1; if (b(13)) gy = 1;
  if (gp && (gx || gy || gp.buttons.some(q => q.pressed))) { device = 'pad'; document.body.classList.remove('touch'); }
  const k = c => key[c] ? 1 : 0, kx = (k('KeyD') || k('ArrowRight')) - (k('KeyA') || k('ArrowLeft')), up = k('KeyW') || k('ArrowUp'), dn = k('KeyS') || k('ArrowDown');
  const n = {
    x: clamp(kx + gx + stick.x, -1, 1), y: clamp(dn - up + gy + stick.y, -1, 1), pedal: up || b(7) || (stick.y < -.55 ? 1 : 0), brake: dn || b(6) || (stick.y > .8 && Math.abs(stick.x) < .4 ? 1 : 0),
    hop: k('Space') || b(0) || touch.hop || 0, sup: k('KeyK') || b(1) || touch.sup || 0, whip: k('KeyJ') || b(2) || touch.whip || 0, cam: k('KeyC') || b(3) || touch.cam || 0, L: k('KeyQ') || b(4) || touch.L || 0, R: k('KeyE') || b(5) || touch.R || 0, pause: k('KeyP') || k('Escape') || b(9) || touch.pause || 0
  };
  const e = {}; for (const q of ['hop', 'cam', 'pause', 'sup', 'whip', 'L', 'R']) { e[q] = n[q] && !prev[q]; e['-' + q] = !n[q] && prev[q]; } n.e = e; n.gx = gx; n.gy = gy; n.padX = b(0); n.padO = b(1); n.padXe = n.padX && !prev.padX; n.padOe = n.padO && !prev.padO; prev = n; return n;
}
const rumble = (s, w, ms) => { try { if (device === 'pad') gp?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: w }); } catch { } };
const glyph = (p, k, t) => device === 'pad' ? p : device === 'touch' ? (t || p) : k;

// ---- screens
const show = (id, on = true) => { $(id).hidden = !on; };
function press(row, v) { row.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v == v)); }
function menuUI() { press($('who'), opts.who); press($('bike'), opts.bike); press($('skin'), opts.skin); press($('routes'), opts.route); ROUTES.forEach((r, i) => $('routes').children[i].querySelector('em').textContent = opts.best[r.id] ? 'Best ' + opts.best[r.id].toLocaleString() : ''); }
BIKES.forEach((c, i) => $('bike').insertAdjacentHTML('beforeend', `<button class="sw" data-v="${i}" style="background:${c}" aria-label="${['Red', 'Blue', 'Yellow', 'Green'][i]} bike"></button>`));
SKINS.forEach((c, i) => $('skin').insertAdjacentHTML('beforeend', `<button class="sw" data-v="${i}" style="background:${c}" aria-label="Skin tone ${i + 1}"></button>`));
$('routes').innerHTML = ROUTES.map((r, i) => `<button data-v="${i}"><i style="background:linear-gradient(${r.sky[0]},${r.sky[1]} 62%,${r.lawn} 62%)"></i><div><strong>${r.name}</strong><span>${r.blurb}</span></div><em></em></button>`).join('');
for (const id of ['who', 'bike', 'skin', 'routes']) $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const v = id === 'who' ? b.dataset.v : +b.dataset.v, k = id === 'routes' ? 'route' : id; if (opts[k] === v) return; opts[k] = v; save(); menuUI(); if (k === 'route') load(); else makeRider(); });
const click = (id, f) => $(id).addEventListener('click', f);
click('start', () => begin()); click('how', () => show('help')); click('how2', () => show('help')); $('help').addEventListener('click', e => { if (e.target === $('help') || e.target.closest('[data-close]')) show('help', false); });
click('resume', unpause); click('restart', () => { show('paused', false); begin(); }); click('quit', menu); click('tomenu', menu); click('again', () => begin());
click('next', () => { if (S.over) return begin(); opts.route = (opts.route + 1) % ROUTES.length; save(); load(); begin(); }); click('mute', mute);
function mute() { opts.muted = !opts.muted; snd.setMuted(opts.muted); $('mute').textContent = 'Sound: ' + (opts.muted ? 'off' : 'on'); save(); }
function pause() { if (state !== 'ride' && state !== 'count') return; back = state; state = 'pause'; show('paused'); show('pad', false); focusFirst(); }
function unpause() { show('paused', false); state = back; prev.hop = 1; show('pad', device === 'touch'); }
let nf = null;
const layer = () => ['help', 'paused', 'result'].map($).find(e => !e.hidden) || (!$('menu').hidden ? $('menu') : null);
function focusFirst() { nf?.classList.remove('f'); nf = null; }
function padNav(n, dt) { // controller drives whichever screen is on top
  const l = layer(); if (!l || !gp) return; navT -= dt; const bs = [...l.querySelectorAll('button')].filter(b => b.offsetParent); if (!bs.includes(nf)) { nf?.classList.remove('f'); nf = l.querySelector('.go'); nf?.classList.add('f'); }
  const go = Math.abs(n.gx) > .5 || Math.abs(n.gy) > .5; if (!go) navT = 0; else if (navT <= 0) { navT = .22; const a = nf.getBoundingClientRect(), dx = Math.abs(n.gx) > Math.abs(n.gy) ? Math.sign(n.gx) : 0, dy = dx ? 0 : Math.sign(n.gy); let best, bd = 1e9; for (const b of bs) { if (b === nf) continue; const r = b.getBoundingClientRect(), x = (r.left + r.right - a.left - a.right) / 2, y = (r.top + r.bottom - a.top - a.bottom) / 2, al = x * dx + y * dy, off = Math.abs(dx ? y : x); if (al < 6 || (dx && off > 20)) continue; const q = al + off * .4; if (q < bd) { bd = q; best = b; } } if (best) { nf.classList.remove('f'); nf = best; nf.classList.add('f'); nf.scrollIntoView({ block: 'nearest' }); } }
  if (n.padXe) { snd.start(); nf.click(); } if (n.padOe) { if (l.id === 'help') show('help', false); else if (l.id === 'paused') unpause(); }
}
function pop(text, cls = '') { const d = document.createElement('div'); d.textContent = text; d.className = cls; $('pops').append(d); while ($('pops').children.length > 4) $('pops').firstChild.remove(); setTimeout(() => d.remove(), 1500); }
function hint(t, sec = 3) { $('hint').textContent = t; S.hintT = sec; }

// ---- building a run
function makeRider() { if (rider) scene.remove(rider.root); rider = new Rider(opts); rider.root.traverse(o => { if (o.isMesh) o.castShadow = true; }); scene.add(rider.root); if (S) rider.setPapers(S.papers); }
function load() { W?.dispose(); clearEnts(); R = ROUTES[opts.route]; W = makeWorld(scene, R); resetRun(); populate(); renderer.shadowMap.needsUpdate = true; }
function clearEnts() { for (const e of [...ents, ...papers, ...parts]) if (e.o) scene.remove(e.o); ents = []; papers = []; parts = []; kickers = []; }
function resetRun() { S = { s: 6, d: 2.4, y: 0, vy: 0, v: 0, psi: 0, steer: 0, air: false, airT: 0, vis: 0, pitch: 0, flip: 0, spin: 0, flipIn: 0, spinIn: 0, lives: T.lives, papers: T.papers, score: 0, del: 0, mail: 0, porch: 0, glass: 0, close: 0, tricks: 0, bestTrick: '', bestAir: 0, stunt: 0, crashes: 0, crash: 0, inv: 0, wob: 0, hold: { L: 0, R: 0 }, trick: null, trickT: {}, hype: 0, bmx: false, done: 0, t: 0, hintT: 0, shot: false, boost: 0, total: W.houses.filter(h => h.sub).length, over: false }; rider?.setPapers(S.papers); }
const paperIcon = (() => { const mk = (bg, fg) => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = bg; x.beginPath(); x.moveTo(64, 126); x.lineTo(44, 98); x.lineTo(84, 98); x.fill(); x.beginPath(); x.arc(64, 54, 50, 0, 7); x.fill(); x.fillStyle = fg; x.fillRect(36, 30, 56, 48); x.fillStyle = bg; x.fillRect(42, 36, 44, 9); x.fillRect(42, 50, 20, 22); for (let i = 0; i < 3; i++) x.fillRect(67, 50 + i * 9, 19, 4); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.SpriteMaterial({ map: t, fog: false, toneMapped: false }); }; return { idle: mk('#ffffff', '#15171c'), hot: mk('#19b866', '#ffffff') }; })();
const ent = (type, o, s, d, x = {}) => { const e = { type, o, s, d, y: 0, r: .5, h: 1, yaw: 0, ph: Math.random() * 6, ...x }; scene.add(o); ents.push(e); return e; };
const CARC = ['#c9382e', '#2f6fb0', '#e8e6df', '#3d4148', '#e0a52a', '#4d8a66', '#8a9aa5'];
function populate() {
  const rand = rng(R.seed * 7 + 3), pick = a => a[Math.floor(rand() * a.length)], L = W.L;
  for (const h of W.houses) if (h.sub) { const o = new THREE.Sprite(paperIcon.idle); W.place(o, h.mb, h.side * 5.5, 0); scene.add(o); h.icon = o; ents.push({ type: 'icon', o, h, s: h.mb, d: h.side * 5.5 }); ents.push({ type: 'post', s: h.mb, d: h.side * 5.5, r: .16, h: 1.4 }); h.done = false; if (h.flag) h.flag.visible = true; }
  const yard = [...W.houses].sort((a, b) => a.s - b.s), D = R.danger; let deck = [];
  const refill = () => { deck = ['dog', 'grump', 'back', 'bins', 'sprink', 'pot', 'kid', 'works', 'dog', 'grump', 'back', 'mow']; if (R.sea) deck.push('dog', 'dog', 'sprink'); if (R.lamp) deck.push('back', 'pot', 'kid', 'grump'); if (R.id === 'maple') deck.push('leaves', 'leaves', 'bins'); for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1));[deck[i], deck[j]] = [deck[j], deck[i]]; } };
  const add = {
    dog(h, sd, s) { ent('dog', dog(rand), s, sd * 11, { home: sd * 11, side: sd, r: .42, h: .85, st: 0, yaw: sd * Math.PI / 2 }); },
    grump(h, sd, s) { const o = neighbour(rand); ent('grump', o, s, sd * 10.6, { side: sd, r: .42, h: 1.8, st: 0, yaw: sd * Math.PI / 2 }); },
    back(h, sd, s) { const dr = W.drives.filter(q => !q.used && Math.abs(q.s - s) < 26).sort((a, b) => Math.abs(a.s - s) - Math.abs(b.s - s))[0]; if (!dr) return add.bins(h, sd, s); dr.used = 1; const k = pick(['sedan', 'wagon']); ent('back', car(k, pick(CARC)), dr.s, dr.side * 13.2, { side: dr.side, car: 1, st: 0, hl: 1, hw: 2.1, h: 1.4, yaw: -dr.side * Math.PI / 2, v: 0 }); },
    bins(h, sd, s) { for (let i = 0; i < 2 + (rand() < .5); i++) { const c = pick(['#2d6b45', '#2c4f86', '#5b5e63']); ent('bin', build(b => { b.add(G.taper, c, 0, .45, 0, .62, .9, .62, Math.PI); b.cyl(c, 0, .93, 0, .7, .08); b.box('#ddd', 0, .8, -.3, .3, .04, .06); b.cyl('#222', -.2, .1, .25, .2, .08, .2, 0, 0, Math.PI / 2); b.cyl('#222', .2, .1, .25, .2, .08, .2, 0, 0, Math.PI / 2); }), s + i * .85, sd * (i % 2 ? 6.7 : 5.4), { r: .36, h: .98, solid: 1, yaw: rand() * 6 }); } if (rand() < .6) for (let i = 0; i < 2; i++) ents.push(Object.assign(ent('bag', build(b => { b.add(G.blob, '#26282d', 0, .28, 0, .36, .34, .34); b.add(G.cone, '#26282d', 0, .68, 0, .2, .22, .2); }), s - 1 - i * .7, sd * 5.5, { r: .3, h: .6, solid: 1 })) && 0); ents = ents.filter(e => e); },
    sprink(h, sd, s) { ent('sprink', build(b => { b.cyl('#3a8d5b', 0, .12, 0, .09, .24); b.cyl('#c9ccd1', 0, .28, 0, .26, .05, .06); }), s, sd * 9.6, { r: 0, side: sd, a: 0 }); },
    pot(h, sd, s) { for (let i = 0; i < 2; i++) ent('pot', build(b => { b.cyl('#26272b', 0, .03, 0, 1.3, .012, .95); b.cyl('#3a3c42', 0, .026, 0, 1.6, .01, 1.2); }, MAT.decal, false), s + i * 5, sd * (1.4 + rand() * 2), { r: .55, h: .12 }); },
    kid(h, sd, s) { ent('kid', kid(rand), s, sd * 8, { r: .4, h: 1.5, st: 0, dir: -sd, side: sd }); },
    works(h, sd, s) { const d = sd * 2.6; ent('works', build(b => { b.box('#6d4b32', 0, .02, 0, 2.2, .06, 3); b.add(G.blob, '#8a6242', 1.3, .2, .4, .8, .55, 1); for (const x of [-.95, .95]) { b.box('#f4f4f4', x, .5, -2.1, .08, 1, .08); b.box('#f4f4f4', x, .5, -1.8, .08, 1, .08); } for (const y of [.55, .9]) for (let i = 0; i < 6; i++) b.box(i % 2 ? '#fff' : '#ef6a1f', -.92 + i * .37, y, -1.95, .37, .24, .05); }), s + 7, d, { hw: 1.2, hl: 2.1, h: .95, solid: 1, box: 1 }); for (let i = 0; i < 4; i++) ent('cone', build(b => { b.box('#ef6a1f', 0, .03, 0, .42, .05, .42); b.add(G.cone, '#ef6a1f', 0, .35, 0, .3, .62, .3); b.add(G.taper, '#fff', 0, .34, 0, .22, .13, .22); }), s + 1 + i * 1.1, d - sd * 1.6 + sd * i * .1, { r: .2, h: .62, solid: 1, soft: 1 });
      addKicker(s - 1, d); },
    mow(h, sd, s) { const g = new THREE.Group(), n = neighbour(rand, 'mow'); n.position.z = .75; g.add(n, build(b => { b.box('#d8342c', 0, .28, -.2, .6, .26, .7); b.box('#26272b', 0, .47, -.2, .34, .18, .34); for (const x of [-.32, .32]) for (const z of [-.45, .1]) b.cyl('#17181b', x, .16, z, .32, .1, .32, 0, 0, Math.PI / 2); for (const x of [-.22, .22]) b.cyl('#8b8f96', x, .66, .3, .035, .95, .035, .75); b.cyl('#8b8f96', 0, 1, .63, .035, .5, .035, 0, 0, Math.PI / 2); })); ent('mow', g, s, sd * 11, { r: .65, h: 1.6, side: sd, dir: -1, n }); },
    leaves(h, sd, s) { ent('leaves', build(b => { const c = R.trees; for (let i = 0; i < 9; i++) b.add(G.blob, c[i % c.length], (rand() - .5) * 1.5, .16, (rand() - .5) * 1.5, .7, .42, .7, 0, i); for (let i = 0; i < 40; i++) b.box(c[i % c.length], (rand() - .5) * 3.4, .05 + rand() * .2, (rand() - .5) * 3.4, .16, .02, .13, rand() * 3, rand()); }), s, sd * (5.4 + rand() * 1.8), { r: .9, h: .7 }); }
  };
  function addKicker(s, d, h = 1.05) { kickers.push({ s, d, len: 3.4, h, w: 1.15 }); const o = build(b => { for (let i = 0; i < 9; i++) { const t0 = i / 9, t1 = (i + 1) / 9, y0 = h * Math.pow(t0, 1.35), y1 = h * Math.pow(t1, 1.35), dz = 3.4 / 9; b.box(i % 2 ? '#d3a566' : '#c99a5c', 0, (y0 + y1) / 2 - .02, -(t0 + t1) / 2 * 3.4, 2.3, .06, Math.hypot(dz, y1 - y0) + .01, 0, Math.atan2(y1 - y0, dz)); } for (const x of [-1, 1]) { b.box('#8a5f35', x, h / 2, -3.3, .1, h, .1); b.box('#8a5f35', x, h * .22, -2.1, .08, h * .4, .08); } b.box('#e2342d', 0, h - .06, -3.4, 2.3, .1, .06); }); W.place(o, s, d, .01); ent('kick', o, s, d, { r: 0, st: 1 }); }
  let k = 0; for (const h of yard) { if (h.s < 78) continue; k++; if (rand() < (D < 1 ? .3 : D > 1.2 ? .05 : .15)) continue; if (!deck.length) refill(); add[deck.pop()](h, h.side, h.s + h.side * -1.5 + rand() * 4); if (!h.sub && rand() < .4 * D) add.grump(h, h.side, h.s + 3); }
  // parked cars, traffic, bundles, route kickers
  for (let s = 58; s < L - 45; s += 38 + rand() * 40) { const sd = rand() < .5 ? -1 : 1, c = pick(['sedan', 'wagon', 'van', 'sedan']); if (W.drives.some(q => q.side === sd && Math.abs(q.s - s) < 4.6) || W.houses.some(h => h.sub && h.side === sd && Math.abs(h.mb - s) < 4)) continue; if (ents.some(e => (e.box || e.type === 'pot' || e.type === 'kick') && Math.abs(e.s - s) < 7)) continue; const o = car(c, pick(CARC)); ent('parked', o, s, sd * 3.5, { hw: .92, hl: o.len, h: 1.4, solid: 1, box: 1, yaw: sd > 0 ? 0 : Math.PI }); }
  const cars = []; for (let s = 50; s < L - 120; s += (62 - D * 18) + rand() * 45) cars.push({ at: s, dir: rand() < .62 ? -1 : 1, c: pick(['sedan', 'wagon', 'van', 'sedan']), col: pick(CARC) }); S.traffic = cars;
  for (let s = 95; s < L - 40; s += 62) { let d = pick([-7.3, 7.3, 7.3, 0, -7.3]), q = s; for (let j = 0; j < 20 && ents.some(e => e.type !== 'icon' && Math.abs(e.s - q) < 3.4 && Math.abs(e.d - d) < 1.8); j++) q += 1.5; ent('bundle', build(b => { for (let i = 0; i < 5; i++) b.box(i % 2 ? '#f6f6f2' : '#dcdedb', 0, .06 + i * .1, 0, .62, .09, .46, (i % 3 - 1) * .06); b.box('#d92b23', 0, .28, 0, .06, .54, .49); b.box('#d92b23', 0, .28, 0, .65, .54, .06); }), q, d, { r: .75, h: .9, bob: 1 }); }
  for (let s = 170; s < L - 60; s += 190) { let q = s; for (let j = 0; j < 30 && ents.some(e => e.type !== 'icon' && Math.abs(e.d - 7.3) < 2.4 && e.s > q - 5 && e.s < q + 20); j++) q += 2; addKicker(q, 7.3, .95); }
  // hoops hang over the big jumps, offset so the line matters
  JUMPS.forEach((j, i) => { const o = build(b => { b.add(G.torus, '#ffd23c', 0, 0, 0, 2.6, 2.6, 1.9); }, new THREE.MeshStandardMaterial({ vertexColors: true, emissive: '#c98a00', roughness: .4 })); ent('hoop', o, L + j.s + j.up + j.gap * .42, [-2.4, 2.6, -1.2, 1.8][i], { r: 0, y: CURB + j.h + 1.7, got: false }); });
  for (const e of ents) if (e.o && !e.o.isSprite && e.type !== 'kick') W.place(e.o, e.s, e.d, (e.type === 'hoop' ? 0 : lift(e.d)) + e.y, e.yaw);
}
const lift = d => Math.abs(d) < ROAD ? 0 : CURB;
function ramp(s, d) { if (s > W.L) return Math.abs(d) < 6.45 ? dirt(s - W.L) : 0; for (const k of kickers) if (s >= k.s && s < k.s + k.len && Math.abs(d - k.d) < k.w) return k.h * Math.pow((s - k.s) / k.len, 1.35); return 0; }

function menu() { for (const i of ['paused', 'result', 'hud', 'pad', 'help']) show(i, false); show('menu'); load(); state = 'menu'; menuUI(); resize(); focusFirst(); }
function begin() { snd.start(); for (const i of ['menu', 'paused', 'result']) show(i, false); resize(); load(); show('hud'); show('pad', device === 'touch'); state = 'count'; S.cd = 3.2; S.lastCd = 4; drawHud(true); $('pops').replaceChildren(); cam.init = false; document.activeElement?.blur?.(); const n = device; hint(`${glyph('L1 / R1', 'Q / E')} throws at green markers. Tap for the mailbox, hold for the porch.${n === 'touch' ? ' Push the stick forward to sprint.' : ''}`, 9); }

// ---- scoring helpers
const score = (n, label, cls) => { S.score = Math.max(0, S.score + n); if (label) pop(`${label} ${n > 0 ? '+' : n < 0 ? '−' : ''}${n ? Math.abs(n) : ''}`, cls || (n < 0 ? 'bad' : '')); };
const panOf = e => clamp((e.d - S.d) / 8, -1, 1);
function say(e, text) { if (e.say) e.o.remove(e.say); e.say = textSprite(text); e.say.position.y = 2.6; e.o.add(e.say); e.sayT = 1.9; }
const YELLS = ['Get off my lawn!', 'Hey! You kid!', 'My begonias!', 'I know your mother!', 'Not on my watch!', 'Every single morning!', 'You again?!'];

// ---- throwing
function target(side) { // the paper you would throw right now
  const out = { mail: null, porch: null }; for (const h of W.houses) { if (!h.sub || h.done || h.side !== side) continue; const a = h.mb - S.s, b = h.s - S.s; if (a > 1 && a < 11.5) out.mail = h; if (b > .5 && b < 13) out.porch = h; } return out;
}
const pmesh = () => build(b => { b.cyl('#f7f7f3', 0, 0, 0, .1, .42); b.cyl('#c6c8c5', 0, .211, 0, .07, .005); b.cyl(BIKES[opts.bike], 0, 0, 0, .106, .04); });
function toss(side, held) {
  if (S.papers <= 0) { pop('Out of papers', 'bad'); hint('Ride over a red-tied bundle to restock'); return; }
  S.papers--; rider.setPapers(S.papers); rider.throwArm(side); snd.play('throw', side * .5);
  const p = { o: pmesh(), s: S.s + .2, d: S.d + side * .4, y: S.y + 1.25, vs: S.v * .45, vd: 0, vy: 0, side, t: 0, goal: null }; const tg = target(side);
  let to = null; const chaser = ents.find(e => (e.type === 'dog' || e.type === 'grump') && e.st === 1 && Math.sign(e.d - S.d) === side && Math.abs(e.s - S.s) < 7 && Math.abs(e.d - S.d) < 7);
  if (held && tg.porch) { to = { s: tg.porch.s, d: side * 14.7, y: W.H(tg.porch.s) + .62, h: tg.porch, k: 'porch' }; } else if (tg.mail && !held) { to = { s: tg.mail.mb, d: side * 5.35, y: W.H(tg.mail.mb) + 1.25, h: tg.mail, k: 'mail' }; } else if (chaser) to = { s: chaser.s + 1, d: chaser.d, y: W.H(chaser.s) + .7, k: 'foe', e: chaser };
  if (to) { const t = to.k === 'mail' ? clamp(Math.abs(to.d - S.d) / 14, .3, .6) : to.k === 'foe' ? .28 : clamp(Math.abs(to.d - S.d) / 15, .6, 1); p.goal = to; p.T = t; p.vs = (to.s - p.s) / t; p.vd = (to.d - p.d) / t; p.vy = (to.y - p.y + .5 * T.g * t * t) / t; }
  else { p.vd = side * (held ? 15 : 9); p.vy = held ? 6.6 : 3.2; }
  scene.add(p.o); papers.push(p);
}
function deliver(h, k) {
  h.done = true; h.icon.visible = false; if (h.flag) h.flag.visible = false; S.del++; S[k === 'mail' ? 'mail' : 'porch']++; const all = S.del === S.total; score(k === 'mail' ? T.mailbox : T.porch, k === 'mail' ? 'In the box' : 'On the porch'); snd.play(k === 'mail' ? 'mailbox' : 'porch', h.side * .6); rumble(.1, .4, 80);
  if (S.del % 10 === 0 && S.lives < T.maxLives) { S.lives++; pop('Extra life', 'big'); snd.play('pickup'); }
  if (all) { score(1500, 'Every subscriber served!', 'big'); snd.play('cheer'); }
}
function burst(s, d, y, cols, n, sp = 4, size = .12, g = 9) { const m = W.mat(s, d, y); for (let i = 0; i < n; i++) { const o = new THREE.Mesh(burst.g ||= new THREE.BoxGeometry(1, 1, .3), (burst.m ||= {})[cols[i % cols.length]] ||= new THREE.MeshLambertMaterial({ color: cols[i % cols.length] })); o.scale.setScalar(size * (.6 + Math.random() * .8)); o.position.setFromMatrixPosition(m); const a = Math.random() * TAU; scene.add(o); parts.push({ o, v: new THREE.Vector3(Math.cos(a) * sp * Math.random(), sp * (.4 + Math.random() * .7), Math.sin(a) * sp * Math.random()), t: .9 + Math.random() * .5, g }); } }
function stepPapers(dt) {
  for (const p of papers) {
    if (p.rest) { p.rest -= dt; if (p.rest <= 0) p.dead = 1; continue; } p.t += dt; const d0 = p.d; p.vy -= T.g * dt; p.s += p.vs * dt; p.d += p.vd * dt; p.y += p.vy * dt;
    W.pos(p.s, p.d, 0, p.o.position); p.o.position.y = p.y; p.o.rotation.set(p.t * 13, -W.heading(p.s), p.t * 5 * p.side + 1.57);
    if (p.goal && p.t >= p.T) { const g = p.goal; if (g.k === 'foe') hitFoe(g.e), p.dead = 1; else if (!g.h.done) { deliver(g.h, g.k); if (g.k === 'porch') { p.o.position.y = W.H(g.h.s) + CURB + .52; p.o.rotation.set(0, .4, 1.57); p.rest = 12; } else p.dead = 1; } else { p.goal = null; p.vs *= .3; p.vd *= .3; } continue; }
    if (p.goal) continue;
    for (const e of ents) if ((e.type === 'dog' || e.type === 'grump' || e.type === 'kid' || e.type === 'mow') && Math.abs(e.s - p.s) < .9 && Math.abs(e.d - p.d) < .8 && p.y < W.H(e.s) + e.h + .4) { hitFoe(e); p.dead = 1; } else if (e.car && Math.abs(e.s - p.s) < 1.6 && Math.abs(e.d - p.d) < 1.6 && p.y < W.H(e.s) + 1.5 && !e.honk) { e.honk = 1; snd.play('horn', panOf(e)); score(-25, 'Hit a car'); p.dead = 1; }
    const D = Math.abs(p.d); if (D > 15.95 && Math.abs(d0) <= 16.2) { const h = W.houses.find(h => h.side === Math.sign(p.d) && Math.abs(h.s - p.s) < h.W / 2 + .3), y = p.y - W.H(p.s); if (h && y < h.h) { const u = (p.s - h.s) * h.side, w = h.wins.find(w => !w.broke && Math.abs(w.x - u) < w.w / 2 + .3 && Math.abs(w.y - y) < w.h / 2 + .35); p.d = h.side * 15.8; p.vd *= -.15; p.vs *= .2; if (w) smash(h, w); } }
    const gy = W.H(p.s) + (D > 13.8 && D < 16 && W.houses.some(h => h.side === Math.sign(p.d) && Math.abs(h.s - p.s) < 2) ? CURB + .45 : lift(p.d)) + .06; if (p.y < gy) { p.o.position.y = gy; p.o.rotation.set(0, p.t * 3, 1.57); p.rest = 6; snd.play('lawn'); }
  }
  papers = papers.filter(p => { if (p.dead) scene.remove(p.o); return !p.dead; });
}
function smash(h, w) { w.broke = 1; S.glass++; const o = build(b => { b.box('#0c0e12', 0, 0, 0, w.w * .92, w.h * .92, .02); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; b.add(G.cone, '#cfe6ee', Math.cos(a) * w.w * .4, Math.sin(a) * w.h * .4, -.02, .22, .4, .02, 0, 0, a + 1.57); } }, MAT.matte, false); o.applyMatrix4(W.mat(h.s, h.side * 16, 0, h.side * Math.PI / 2)); o.translateX(w.x); o.translateY(w.y); o.translateZ(-.15); scene.add(o); ents.push({ type: 'prop', o, s: h.s, d: 0 });
  burst(h.s + h.side * w.x, h.side * 15.6, w.y, ['#d9eef5', '#ffffff', '#a9cfdc'], 22, 4, .13); snd.play('glass', h.side * .7); score(-100, 'Broken window'); if (!h.angry) { h.angry = true; const n = neighbour(Math.random); const e = ent('grump', n, h.s, h.side * 13.4, { side: h.side, r: .42, h: 1.8, st: 1, fast: 1, life: 6, yaw: h.side * Math.PI / 2 }); say(e, 'MY WINDOW!'); snd.play('shout', h.side * .6); } }
function hitFoe(e) { if (e.type === 'dog') { e.st = 3; score(75, 'Good dog, have a paper'); } else { e.st = 3; e.stun = 2.6; score(50, 'Read all about it'); if (e.o.anim) say(e, 'Oof!'); } snd.play('porch', panOf(e)); burst(e.s, e.d, 1.2, ['#f6f6f2', '#d5d7d4'], 10, 3, .16, 5); }

// ---- crashing
function crash(why, e) {
  if (S.inv > 0 || S.crash > 0 || state !== 'ride') return; S.crash = 1.9; S.cv = S.v; S.crashes++; S.trick = null; S.combo = null; S.hold.L = S.hold.R = 0; S.air = false; S.flipIn = S.spinIn = 0;
  snd.play('crash'); rumble(1, .8, 380); shake = .6; if (!S.bmx) S.lives--; pop(why, 'bad'); burst(S.s, S.d, 1, ['#f6f6f2', '#dfe1de', '#ffffff'], 16, 5, .2, 5); if (S.lives <= 0 && !S.bmx) S.over = true;
}
function stepCrash(dt) {
  S.crash -= dt; const u = 1.9 - S.crash, v = S.cv * Math.max(0, 1 - u * 1.1); S.s = Math.min(S.s + v * dt * .7, S.bmx ? 1e9 : W.L - 3); S.y = damp(S.y, gnd(S.s, S.d), 14, dt); S.v = v;
  const b = rider.body, k = Math.min(1, u / .75), arc = Math.sin(k * Math.PI) * 1.3; rider.bike.rotation.z = lerp(0, 1.45, Math.min(1, u * 3)); rider.bike.position.y = -.8 + .12; rider.flip.rotation.x = 0; rider.flip.rotation.y = 0;
  b.rotation.x = -k * TAU; b.position.set(.5 * k, -.8 + arc - k * .62 + (1 - Math.cos(k * TAU)) * .5, -k * 2.2);
  if (S.crash <= 0) { b.rotation.set(0, 0, 0); b.position.set(0, -.8, 0); rider.bike.rotation.set(0, 0, 0); if (S.over) return finish(); S.inv = 2.4; S.v = S.bmx ? 9 : 5; S.vy = 0; S.air = false; S.flip = S.spin = S.pitch = S.psi = 0; if (!S.bmx) { let best = S.d, bd = -1; for (const d of [2, 7.3, -7.3, -2, 0]) { let m = 9; for (const e of ents) if (e.o && e.type !== 'bundle' && e.type !== 'icon' && e.s > S.s - 1 && e.s < S.s + 9) m = Math.min(m, Math.abs(e.d - d)); m -= Math.abs(d - S.d) * .15; if (m > bd) { bd = m; best = d; } } S.d = best; } S.y = gnd(S.s, S.d); }
}
const gnd = (s, d) => W.H(s) + lift(d) + ramp(s, d);

// ---- riding
const tmp = new THREE.Vector3(), fwd = new THREE.Vector3();
function step(n, dt) {
  S.t += dt; if (S.crash > 0) return stepCrash(dt); S.inv = Math.max(0, S.inv - dt); S.wob = Math.max(0, S.wob - dt); S.boost = Math.max(0, S.boost - dt);
  if (!S.bmx && S.s > W.L) { S.bmx = true; S.hype = 1; S.stuntFrom = S.score; snd.play('cheer'); pop('Back lot BMX', 'big'); S.missed = S.total - S.del; hint(`In the air: stick flips and spins, ${glyph('□ ○ L1 R1', 'J K Q E')} for tricks. Let go to level out.`, 6); }
  const bmx = S.bmx, lawn = !bmx && Math.abs(S.d) > 8.4, done = S.s > W.L + BMX_LEN - 26; if (done && !S.done) { S.done = .01; snd.play('cheer'); S.hype = 1; pop('Finish!', 'big'); }
  // speed
  let want = n.brake && !S.air ? T.slow : n.pedal || S.boost ? T.sprint * R.speed : T.cruise * R.speed; if (bmx) want = done ? 0 : n.brake ? 7 : n.pedal ? 15 : 13; if (lawn) want = Math.min(want, 7.5); if (S.wob) want *= .72;
  if (!S.air) { S.v = damp(S.v, want, want > S.v ? .95 : n.brake || done ? 2.2 : lawn ? 2 : .8, dt); const sl = (W.H(S.s + 1) - W.H(S.s)); S.v = clamp(S.v - sl * 5 * dt, 0, 18); }
  if (S.done) { S.done += dt; if (S.done > 2.6) return finish(); }
  // steering
  const tricking = S.air && (bmx || S.launch), sx = tricking && bmx ? 0 : n.x; S.steer = damp(S.steer, sx, 9, dt); const wob = S.wob ? Math.sin(S.t * 22) * .16 * S.wob : 0;
  if (!S.air) S.psi = damp(S.psi, S.steer * lerp(.75, .42, clamp(S.v / 15, 0, 1)) + wob, 9, dt); else S.psi = damp(S.psi, S.steer * .22, 2, dt);
  const s0 = S.s, g0 = gnd(S.s, S.d) - lift(S.d); S.s += S.v * Math.cos(S.psi) * dt; S.d += S.v * Math.sin(S.psi) * dt; const lim = bmx ? 5.7 : S.s > W.L - 24 ? lerp(12, 5.7, clamp((S.s - W.L + 24) / 22, 0, 1)) : 12; if (Math.abs(S.d) > lim) { S.d = Math.sign(S.d) * lim; S.psi *= .5; }
  // height
  const G1 = gnd(S.s, S.d), g1 = G1 - lift(S.d), vg = (g1 - g0) / dt;
  if (!S.air) {
    if (S.vg > 1.6 && vg < S.vg - 1.5) { S.air = true; S.airT = 0; S.launch = true; S.latch = Math.abs(n.y) > .3;  S.vy = Math.min(S.vg * .88, 11) + (S.pop || 0); S.top = S.y; S.trickT = {}; S.flipIn = S.spinIn = 0; S.pop = 0; if (bmx) hint(''); snd.play('hop'); S.y += S.vy * dt; }
    else if (g1 < g0 - .32) { S.air = true; S.airT = 0; S.launch = false; S.vy = 0; S.trickT = {}; }
    else { S.y = G1; if (n.e.hop) { if (S.vg > 1.2) { S.pop = 1.3; } else { S.air = true; S.airT = 0; S.launch = false; S.vy = T.hop; S.y += .02; S.trickT = {}; snd.play('hop'); } } }
    S.vg = vg; S.pitch = damp(S.pitch, Math.atan2(vg, Math.max(3, S.v)), 16, dt);
  } else {
    S.airT += dt; S.vy -= T.g * dt; S.y += S.vy * dt; S.vg = 0; S.pitch = damp(S.pitch, Math.atan2(S.vy, S.v) * .55, 3, dt);
    if (tricking && S.airT > .06) {
      if (Math.abs(n.y) < .3) S.latch = false; // sprinting off a lip shouldn't start a flip: let go, then push again
      const fi = bmx && !S.latch && Math.abs(n.y) > .45 && Math.abs(n.y) >= Math.abs(n.x) ? n.y : 0, si = bmx && Math.abs(n.x) > .45 && !fi ? -n.x : 0;
      if (fi) S.flip += Math.sign(fi) * T.flip * dt; else level('flip', dt); if (si) S.spin += Math.sign(si) * T.spin * dt; else level('spin', dt);
      const tr = n.whip ? 'whip' : n.sup ? 'sup' : bmx && n.L ? 'noh' : bmx && n.R ? 'table' : null; if (tr && tr !== S.trick) snd.play('trick'); S.trick = tr; if (tr) S.trickT[tr] = (S.trickT[tr] || 0) + dt;
    }
    if (S.vy < 0 && !S.apex) { S.apex = true; const h = S.y - W.H(S.s); if (bmx && (Math.abs(S.flip) + Math.abs(S.spin) + (S.trick ? 2 : 0) + h * .3 > (S.shotV || 0))) { S.shotV = Math.abs(S.flip) + Math.abs(S.spin) + (S.trick ? 2 : 0) + h * .3; S.snap = true; S.hype = 1; } }
    if (S.y <= G1) land(G1, bmx);
  }
  // throwing: route only, so L1/R1 are free for tricks on the course
  if (!bmx) for (const [q, sd] of [['L', -1], ['R', 1]]) { if (n[q]) { if (n.e[q]) S.hold[q] = .001; else if (S.hold[q]) S.hold[q] += dt; if (S.hold[q] > .55) { toss(sd, true); S.hold[q] = 0; } } else if (S.hold[q]) { toss(sd, S.hold[q] > T.tapTime); S.hold[q] = 0; } }
  spawnTraffic();
}
function level(k, dt) { const a = S[k], n = Math.round(a / TAU) * TAU, d = n - a; S[k] += clamp(d, -4.4 * dt, 4.4 * dt); }
function land(G1, bmx) {
  const depth = G1 - S.y, ef = Math.abs(S.flip - Math.round(S.flip / TAU) * TAU), es = Math.abs(S.spin - Math.round(S.spin / TAU) * TAU); S.air = false; S.apex = false; const vy = S.vy; S.y = G1; S.vg = 0; S.vy = 0;
  const flips = Math.round(Math.abs(S.flip) / TAU), spins = Math.round(Math.abs(S.spin) / TAU), tr = S.trickT; const back = S.flip > 0; S.flip = S.spin = 0; S.trick = null; snd.play('land'); rumble(.5, .2, 120);
  if (depth > 1.15) return crash('Came up short'); if (ef > 1.05 || es > 1.25) return crash('Bailed the landing');
  squash = Math.min(.16, Math.abs(vy) * .014); burst(S.s, S.d, lift(S.d) + ramp(S.s, S.d) + .1, bmx ? ['#a9713f', '#8a5a33'] : ['#b9b5aa'], 8, 2, .09);
  const list = []; let pts = 0; if (flips) { list.push((flips > 1 ? 'Double ' : '') + (back ? 'backflip' : 'front flip')); pts += 500 * flips * flips; } if (spins) { list.push(spins * 360 + ''); pts += 400 * spins * spins; }
  for (const [k, nm, v] of [['whip', 'tailwhip', 350], ['sup', 'superman', 300], ['noh', 'no-hander', 250], ['table', 'tabletop', 250]]) if (tr[k] > .18) { list.push(nm); pts += v + Math.round(tr[k] * 200 / 10) * 10; }
  if (S.launch && S.airT > .55) { pts += Math.round(S.airT * 10) * 10; if (!list.length) list.push('clean air'); } S.bestAir = Math.max(S.bestAir, S.airT);
  if (list.length) { const m = Math.max(1, list.length), tot = pts * m; let nm = list.join(' + '); nm = nm[0].toUpperCase() + nm.slice(1); if (nm !== 'Clean air') S.tricks++; score(tot, nm + (m > 1 ? ` ×${m}` : ''), tot > 900 ? 'big' : ''); if (bmx) { S.stunt += tot; S.hype = 1; if (tot > 500) snd.play('cheer'); } if (tot > (S.bt || 0)) { S.bt = tot; S.bestTrick = nm; } }
  S.launch = false;
}
function spawnTraffic() { while (S.traffic.length && S.traffic[0].at < S.s) { const c = S.traffic.shift(), o = car(c.c, c.col), s = c.dir < 0 ? S.s + 135 : S.s - 26; if (s > W.L - 30 || s < -60) { continue; } ent('drive', o, s, c.dir * 2.1, { dir: c.dir, car: 1, v: c.dir < 0 ? 8.5 * R.speed : 13.4 * R.speed, hl: o.len, hw: .92, h: 1.4, yaw: c.dir < 0 ? Math.PI : 0 }); } }

function stepEnts(dt) {
  const live = state === 'ride', ry = S.y;
  for (const e of ents) {
    if (!e.o) { if (live) hit(e, ry); continue; } const ds = e.s - S.s; e.o.visible = ds < 170 && ds > -40 && !e.gone && !(e.h?.done && e.type === 'icon');
    if (e.type === 'icon') { if (!e.o.visible) continue; const near = ds > 1 && ds < 11.5 || e.h.s - S.s > .5 && e.h.s - S.s < 13; e.o.material = near && state !== 'menu' ? paperIcon.hot : paperIcon.idle; const k = near ? 1.25 : .95; e.o.scale.set(k, k, 1); e.o.position.y = W.H(e.s) + 2.5 + Math.sin(time * 3 + e.s) * .1; continue; }
    if (!e.o.visible || e.gone) continue; e.ph += dt * 11; if (e.say && (e.sayT -= dt) < 0) { e.o.remove(e.say); e.say = null; } if (e.say) e.say.visible = Math.abs(ds) > 4 || opts.cam !== 2;
    let y = lift(e.d) + (e.y || 0); const ahead = ds > -2 && live;
    switch (e.type) {
      case 'dog':
        if (e.st === 0) { e.o.anim(e.ph * .3, false); if (ahead && ds < 17) { e.st = 1; e.t = 0; snd.play('bark', panOf(e)); } }
        else if (e.st === 1) { e.t += dt; const v = Math.min(12.4 * Math.sqrt(R.speed), 6 + e.t * 7); const ts = S.s + (S.crash > 0 ? 3 : -.1), td = S.d + (S.crash > 0 ? 2 * e.side : 0), a = ts - e.s, b = td - e.d, l = Math.hypot(a, b) || 1; e.s += a / l * Math.min(v, l * 9) * dt; e.d += b / l * Math.min(v * .62, l * 9) * dt; e.yaw = damp(e.yaw, -Math.atan2(b, a), 9, dt); e.o.anim(e.ph * 1.7, true); if ((e.bk = (e.bk || .8) - dt) < 0) { e.bk = 1; snd.play('bark', panOf(e)); } if (e.t > 4.6 || S.crash > 0 && e.t > 1) e.st = 2; }
        else { e.o.anim(e.ph * .5, e.st === 2 && Math.abs(e.d) < 9); if (e.st === 2 && Math.abs(e.d) < 9) { e.d += e.side * 3 * dt; e.yaw = -e.side * Math.PI / 2; } } break;
      case 'grump':
        if (e.st === 0) { e.o.anim(e.ph * .5, false); if (ahead && ds < 23) { e.st = 1; e.t = 0; say(e, YELLS[Math.floor(Math.random() * YELLS.length)]); snd.play('shout', panOf(e)); } }
        else if (e.st === 1) { e.t = (e.t || 0) + dt; const v = (e.fast ? 6.4 : 4.3) * R.speed, lead = Math.max(0, ds) / Math.max(4, S.v), a = S.s + S.v * .35 - e.s, b = S.d + Math.sin(S.psi) * S.v * lead * .5 - e.d, l = Math.hypot(a, b) || 1; const cap = Math.abs(e.d) < 2.5 && Math.sign(b) !== e.side ? 0 : 1; e.s += a / l * v * dt * (ds > 0 ? .55 : 1); e.d += b / l * v * dt * cap; e.yaw = damp(e.yaw, -Math.atan2(b, a), 8, dt); e.o.anim(e.ph, true); if (e.t > 4.5 || ds < -7 || S.crash > 0 && e.t > .8) { e.st = 2; } }
        else if (e.st === 3) { e.o.anim(0, false); e.o.rotation.z = 0; if ((e.stun -= dt) < 0) e.st = 2; } else e.o.anim(e.ph * .5, false); break;
      case 'mow': e.n.anim(e.ph * .6, true); e.d += e.dir * 1.9 * dt * (e.st === 3 ? 0 : 1); if (Math.abs(e.d) < 5.6) e.dir = e.side; if (Math.abs(e.d) > 12.5) e.dir = -e.side; e.yaw = damp(e.yaw, -e.dir * Math.PI / 2, 6, dt); break;
      case 'kid': if (e.st === 0 && ahead && ds < 24) e.st = 1; if (e.st === 1) { e.d += e.dir * 4.4 * dt; e.yaw = -e.dir * Math.PI / 2; if (Math.abs(e.d) > 11) e.st = 2; } e.o.rotation.z = 0; break;
      case 'back': if (e.st === 0 && ahead && ds < 25 + S.v * .5) { e.st = 1; e.bp = 0; } if (e.st === 1) { e.v = damp(e.v, 4.2, 2, dt); e.d -= e.side * e.v * dt; if ((e.bp -= dt) < 0) { e.bp = .42; snd.play('beep', panOf(e)); } if (Math.abs(e.d) < 2.2) { e.st = 2; } } break;
      case 'drive': { let v = e.v; const gap = (S.s - e.s) * e.dir; if (gap > 0 && gap < 16 && Math.abs(S.d - e.d) < 1.7 && S.crash <= 0 && !e.honked) { e.honked = 1; snd.play('horn', panOf(e)); } if (S.crash > 0 && gap > 0 && gap < 9) v = 0; else if (e.dir > 0 && gap > 0 && gap < 9 && Math.abs(S.d - e.d) < 1.8) v = Math.min(v, S.v * (gap < 6 ? .7 : 1)); for (const o of ents) if ((o.type === 'back' && o.st || o.box) && o !== e) { const q = (o.s - e.s) * e.dir; if (q > 0 && q < 8 && Math.abs(o.d - e.d) < 2.2) v = o.box ? v : 0; } e.cv = damp(e.cv ?? e.v, v, 4, dt); e.s += e.dir * e.cv * dt; let td = e.dir * 2.1; for (const o of ents) if (o.box && Math.sign(o.d) === e.dir) { const q = (o.s - e.s) * e.dir; if (q > -5 && q < 12) td = -e.dir * .2; } e.d = damp(e.d, td, 2.2, dt); if (e.s > W.L - 14 || ds < -38 && e.dir < 0 || e.s < -60) { e.gone = 1; e.o.visible = false; } break; }
      case 'sprink': e.a += dt * 1.5; if (ds < 60) { e.em = (e.em || 0) + dt; while (e.em > .012) { e.em -= .012; const a = Math.sin(e.a) * 1.25, sp = 5.2 + Math.random(); drop(e, a, sp); } if (live && Math.hypot(ds, e.d - S.d) < 4.4 && Math.sign(S.d) === e.side && Math.abs(S.d) < 9.4 && Math.abs(S.d) > 5.2 && !S.wob && !S.inv && !S.air) { const a = Math.atan2(S.s - e.s, (e.d - S.d) * e.side), q = Math.sin(e.a) * 1.25; if (Math.abs(a - q) < .3) { S.wob = 1; snd.play('splash', panOf(e)); score(-25, 'Soaked'); } } } break;
      case 'bundle': y += .12 + Math.sin(time * 3 + e.s) * .06; e.yaw += dt * .9; break;
      case 'hoop': break;
      case 'fly': e.vy -= 12 * dt; e.y += e.vy * dt; e.s += e.vs * dt; e.d += e.vd * dt; e.o.rotation.x += dt * 9; if (e.y < 0) { e.y = 0; e.type = 'prop'; } break;
    }
    if (e.type !== 'prop' && e.type !== 'kick' && e.type !== 'hoop') { W.place(e.o, e.s, e.d, y, e.yaw); }
    if (live) hit(e, ry);
  }
}
const dropG = new THREE.PlaneGeometry(.07, .2), dropM = new THREE.MeshBasicMaterial({ color: '#e8f7ff', transparent: true, opacity: .75, side: THREE.DoubleSide });
function drop(e, a, sp) { if (parts.length > 420) return; const o = new THREE.Mesh(dropG, dropM); W.pos(e.s, e.d, CURB + .3, o.position); const h = W.heading(e.s), ls = Math.sin(a) * sp, ld = -Math.cos(a) * sp * e.side; o.rotation.y = Math.random() * 3; scene.add(o); parts.push({ o, v: new THREE.Vector3(Math.sin(h) * ls + Math.cos(h) * ld, 3.4 + Math.random() * .5, -Math.cos(h) * ls + Math.sin(h) * ld), t: .78, g: 9 }); }
function hit(e, ry) {
  if (e.gone || e.type === 'prop' || e.type === 'fly' || e.type === 'kick') return; const ds = Math.abs(e.s - S.s), dd = Math.abs(e.d - S.d), up = ry - W.H(e.s) - lift(e.d);
  if (e.type === 'hoop') { if (!e.got && ds < .5 && dd < 1.9 && Math.abs(up + .9 + CURB - e.y) < 2.1) { e.got = 1; e.gone = 1; e.o.visible = false; score(300, 'Through the hoop'); S.stunt += 300; snd.play('pickup'); burst(e.s, e.d, e.y, ['#ffd23c', '#fff'], 16, 4, .12); } return; }
  if (S.crash > 0) return; const bx = e.hl !== undefined, inS = ds < (bx ? e.hl + .45 : e.r + .32), inD = dd < (bx ? e.hw + .26 : e.r + .26);
  if (!bx || !inS || !inD) { if ((e.car || e.type === 'dog' && e.st === 1) && !e.cc && ds < 1 && dd < (bx ? e.hw + 1.15 : 1.1) && S.v > 7 && !S.inv) { e.cc = 1; S.close++; score(50, 'Close call'); } }
  if (!inS || !inD) return;
  switch (e.type) {
    case 'bundle': e.gone = 1; e.o.visible = false; S.papers = Math.min(T.maxPapers, S.papers + T.bundle); rider.setPapers(S.papers); score(25, `${T.bundle} papers`); snd.play('pickup'); return;
    case 'leaves': if (e.got || S.y - gnd(S.s, S.d) > .7) return; e.got = 1; e.gone = 1; e.o.visible = false; score(100, 'Leaf pile'); snd.play('leaves'); burst(e.s, e.d, .4, R.trees, 46, 5, .2, 3.5); return;
    case 'pot': if (S.air || S.wob || S.inv) return; S.wob = .9; shake = .25; rumble(.7, .3, 160); snd.play('land'); pop('Pothole', 'bad'); return;
    case 'sprink': return;
  }
  if (up > (e.h || 1) - .12) { if (!e.over) { e.over = 1; score(75, 'Cleared it'); } return; } if (S.inv) return;
  if (e.type === 'dog' && (e.st === 2 || e.st === 3) || e.type === 'grump' && (e.st === 3)) return;
  if (e.soft || e.type === 'bin' || e.type === 'bag') { e.solid = 0; Object.assign(e, { type: 'fly', vy: 4, vs: S.v * .8, vd: (Math.random() - .5) * 5 }); if (e.soft) { S.wob = .5; snd.play('hop'); return; } }
  crash({ dog: 'Dog got you', grump: 'Caught by the neighbor', back: 'Backed into you', drive: 'Hit by a car', parked: 'Hit a parked car', works: 'Road closed', kid: 'Skater collision', mow: 'Mower trouble', bin: 'Trash day', bag: 'Trash day', post: 'Hit a mailbox' }[e.type] || 'Wipeout', e); if (e.type === 'dog') e.st = 2; if (e.car) snd.play('horn', panOf(e));
}

// ---- cameras: 0 near, 1 far, 2 first person
const cam = { p: new THREE.Vector3(), l: new THREE.Vector3(), init: false }; let shake = 0, squash = 0; const cq = new THREE.Quaternion(), cq2 = new THREE.Quaternion(), ce = new THREE.Euler();
const CAMS = ['Near camera', 'Far camera', 'First person'];
function moveCamera(dt) {
  const fp = opts.cam === 2 && S.crash <= 0 && state !== 'menu'; shake = Math.max(0, shake - dt * 1.6); const j = shake * shake * .5, a = camera.aspect;
  if (state === 'menu') { camera.fov = 38; const t = Math.sin(time * .25) * .28 + .62, r = 4.5 / Math.min(1, a); W.pos(S.s + Math.cos(t) * r, S.d + Math.sin(t) * r, 1.35, camera.position); W.pos(S.s, S.d, .86, tmp); camera.lookAt(tmp); camera.updateProjectionMatrix(); cam.init = false; return; }
  const speed = clamp((S.v - 8) / 9, 0, 1);
  if (fp) { rider.root.updateMatrixWorld(true); tmp.set(0, .95, .36); rider.flip.localToWorld(tmp); camera.position.copy(tmp); rider.flip.getWorldQuaternion(cq); cq2.setFromEuler(ce.set(-.3 + Math.sin(rider.phase * 2) * .004, -S.steer * .12, 0)); camera.quaternion.copy(cq).multiply(cq2); camera.fov = damp(camera.fov, (a < 1 ? 88 : 78) + speed * 8, 5, dt); cam.init = false; }
  else {
    const far = opts.cam === 1, air = S.air && S.launch ? 1 : 0; cam.air = damp(cam.air || 0, air, 3, dt); let back = (far ? 9.6 : 4.3) + cam.air * (far ? .8 : 1.1), up = (far ? 5.4 : 2.05) + cam.air * .5, side = cam.air * (S.bmx ? (far ? 2.4 : 1.4) : 0); if (a < 1) back *= 1.25; const d = S.d * (far ? .82 : .93) + side;
    W.pos(S.s - back, d, 0, tmp); const gy = Math.max(gnd(S.s - back, d), S.y - (S.air ? .9 : .3)); tmp.y = Math.max(gy, lerp(S.y, W.H(S.s - back), .35)) + up; if (!cam.init) { cam.p.copy(tmp); } cam.p.x = damp(cam.p.x, tmp.x, 16, dt); cam.p.z = damp(cam.p.z, tmp.z, 16, dt); cam.p.y = damp(cam.p.y, tmp.y, 7, dt);
    W.pos(S.s + (far ? 6 : 5) * (1 - cam.air * .8), S.d * .95 + S.psi * 1.5, 0, tmp); tmp.y = lerp(tmp.y, S.y, .8) + (far ? .7 : 1) ; if (!cam.init) { cam.l.copy(tmp); cam.init = true; } cam.l.x = damp(cam.l.x, tmp.x, 18, dt); cam.l.z = damp(cam.l.z, tmp.z, 18, dt); cam.l.y = damp(cam.l.y, tmp.y, 9, dt); camera.position.copy(cam.p); camera.up.set(0, 1, 0); camera.lookAt(cam.l); camera.fov = damp(camera.fov, (a < 1 ? 72 : far ? 52 : 62) + speed * 8, 4, dt);
  }
  camera.position.x += (Math.random() - .5) * j; camera.position.y += (Math.random() - .5) * j; camera.updateProjectionMatrix();
}
function poseRider(n, dt) {
  const r = rider, fp = opts.cam === 2 && S.crash <= 0 && state !== 'menu'; S.vis = S.air ? S.y : S.crash > 0 ? S.y : damp(S.vis || S.y, S.y, Math.abs(S.vis - S.y) > .3 ? 60 : 30, dt); squash = damp(squash, 0, 9, dt);
  W.pos(S.s, S.d, 0, r.root.position); r.root.position.y = S.vis; r.root.rotation.y = -W.heading(S.s) - S.psi;
  if (S.crash <= 0) { r.tilt.rotation.set(S.pitch, 0, -S.steer * clamp(S.v / 15, 0, 1) * .34 - (S.wob ? Math.sin(S.t * 22) * .12 * S.wob : 0)); r.flip.rotation.set(S.flip, S.spin, 0, 'YXZ'); r.body.position.y = -.8 - squash; r.root.visible = !(S.inv > 0 && Math.floor(S.inv * 9) % 2) || fp; r.update(dt, { v: S.v, pedalling: !S.air && S.v > .5 && !n.brake && !S.done, steer: S.steer, trick: S.trick, air: S.air && S.airT > .1, fp, idle: state === 'menu' || state === 'count', t: time }); r.body.position.y = -.8 - squash; } else { r.root.visible = true; r.head.visible = r.torso.visible = true; }
}

// ---- hud, photo, results
let hudKey = '';
function drawHud(force) {
  const k = [S.score, S.papers, S.del, S.lives, S.bmx, Math.round(S.s)].join(); if (k !== hudKey || force) { hudKey = k; $('score').textContent = S.score.toLocaleString(); $('papers').textContent = S.papers; $('deliv').textContent = S.bmx ? 'Stunts ' + S.stunt.toLocaleString() : `${S.del} of ${S.total} delivered`; $('lives').innerHTML = Array.from({ length: Math.max(T.lives, S.lives) }, (_, i) => `<i class="${i < S.lives ? '' : 'x'}"></i>`).join(''); const tot = W.L + BMX_LEN - 26; $('bar').children[0].style.width = clamp(S.s / tot * 100, 2, 100) + '%'; $('bar').children[1].style.width = (BMX_LEN - 26) / tot * 100 + '%'; }
  for (const [id, sd, g] of [['tl', -1, glyph('L1', 'Q')], ['tr', 1, glyph('R1', 'E')]]) { const t = state === 'ride' && !S.bmx && S.crash <= 0 ? target(sd) : {}, el = $(id), txt = t.mail ? g + ' mailbox' : t.porch ? 'Hold ' + g + ' porch' : ''; el.classList.toggle('on', !!txt); if (txt && el.textContent !== txt) el.textContent = txt; }
}
const shotC = document.createElement('canvas'); shotC.width = 720; shotC.height = 450; shotC.getContext('2d', { willReadFrequently: true });
function snap() { const c = renderer.domElement, x = shotC.getContext('2d'), a = 720 / 450, w = c.width, h = c.height, cw = Math.min(w, h * a) * (opts.cam === 2 ? 1 : .62), ch = cw / a; tmp.set(0, 0, 0); rider.flip.localToWorld(tmp).project(camera); x.drawImage(c, clamp((tmp.x + 1) / 2 * w - cw / 2, 0, w - cw), clamp((1 - tmp.y) / 2 * h - ch / 2, 0, h - ch), cw, ch, 0, 0, 720, 450); S.shot = true; }
function printPhoto() { // halftone, like newsprint
  const x = shotC.getContext('2d'), d = x.getImageData(0, 0, 720, 450).data, o = $('shot').getContext('2d'), q = 4; o.fillStyle = '#e6e8e6'; o.fillRect(0, 0, 720, 450); o.fillStyle = '#17191e';
  for (let r = 0, y = 0; y < 452; y += q, r++) for (let X = r % 2 ? q / 2 : 0; X < 722; X += q) { const i = (Math.min(449, y) * 720 + Math.min(719, X | 0)) * 4, l = (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) / 255, k = clamp((1 - Math.pow(l, .62)) * 1.25, 0, 1); if (k > .04) { o.beginPath(); o.arc(X, y, Math.sqrt(k) * q * .68, 0, 7); o.fill(); } }
}
function finish() {
  if (state === 'result') return; state = 'result'; if (!S.shot) { renderer.render(scene, camera); snap(); } printPhoto(); const who = opts.who, pc = S.del / S.total, nm = R.name;
  if (!S.over) { const lb = S.lives * 250; S.score += lb; S.lifeB = lb; if (S.score > (opts.best[R.id] || 0)) { opts.best[R.id] = S.score; S.rec = true; } save(); }
  $('mast').textContent = R.paper; $('dateline').textContent = `Delivered by bicycle · ${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}`;
  $('headline').textContent = S.over ? `Papers strewn across ${nm}` : pc === 1 ? 'Every porch, every paper' : S.bt > 2500 ? 'Local kid defies gravity' : S.glass > 2 ? 'Window repairs up sharply' : pc > .7 ? `${nm} wakes to its news` : S.stunt > 2500 ? 'Few papers, plenty of air' : `${nm} still waiting on its paper`;
  $('cap').textContent = S.bestTrick ? `The rider lands a ${S.bestTrick[0].toLowerCase() + S.bestTrick.slice(1)} worth ${S.bt.toLocaleString()} points.` : S.over ? 'The scene moments after the last spill.' : 'The rider on the back lot course.';
  const rows = [['Delivered', `${S.del} of ${S.total}`], ['In the mailbox', S.mail], ['On the porch', S.porch], ['Close calls', S.close], ['Windows broken', S.glass], ['Spills', S.crashes]]; if (!S.over) rows.push(['Stunt points', S.stunt.toLocaleString()], ['Unused lives', '+' + S.lifeB]);
  $('tally').innerHTML = rows.map(r => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('') + `<dt class="tot">Score</dt><dd class="tot">${S.score.toLocaleString()}</dd>`;
  $('story').textContent = S.over ? 'The route went unfinished. Hop the small stuff, and sprint past the dogs.' : S.rec ? 'A new route record.' : `Record to beat: ${opts.best[R.id].toLocaleString()}.`; $('next').textContent = S.over ? 'Try again' : `Next: ${ROUTES[(opts.route + 1) % ROUTES.length].name}`; $('again').hidden = S.over;
  show('hud', false); show('pad', false); show('result'); $('result').scrollTop = 0; focusFirst(); snd.play(S.over ? 'bell' : 'cheer');
}

// ---- loop
let last = performance.now(), slow = 0;
function resize() { // on the menu the scene gets only the part of the screen the panel leaves free
  let x = 0, w = innerWidth, h = innerHeight; if (!$('menu').hidden) { const m = $('menu').getBoundingClientRect(); if (m.width > w * .9) h = Math.max(120, m.top); else { x = m.width; w -= x; } }
  $('view').style.cssText = `left:${x}px;width:${w}px;height:${h}px`; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); } addEventListener('resize', resize); resize();
function tick(dt) {
  time += dt; const n = readInput(); padNav(n, dt);
  if (state === 'ride' || state === 'count') { if (n.e.pause) pause(); if (n.e.cam) { opts.cam = (opts.cam + 1) % 3; save(); cam.init = false; pop(CAMS[opts.cam]); } } else if (state === 'pause' && n.e.pause) unpause();
  if (state === 'pause') { snd.ride(0, false, false, false, false, dt); return renderer.render(scene, camera); }
  if (state === 'count') { S.cd -= dt; const c = Math.ceil(S.cd - .2); if (c !== S.lastCd) { S.lastCd = c; $('count').textContent = c > 0 ? c : c === 0 ? 'Go' : ''; snd.play(c > 0 ? 'tick' : 'go'); } S.y = gnd(S.s, S.d); if (S.cd <= .2) { state = 'ride'; S.v = 5; snd.play('bell'); setTimeout(() => $('count').textContent = '', 500); } }
  if (state === 'menu') { S.y = gnd(S.s, S.d); }
  if (state === 'ride') { const k = Math.ceil(dt / .009); for (let i = 0; i < k && state === 'ride'; i++) { step(n, dt / k); n.e = {}; } }
  stepEnts(dt); stepPapers(dt); for (const p of parts) { p.t -= dt; p.v.y -= p.g * dt; p.o.position.addScaledVector(p.v, dt); p.o.rotation.x += dt * 6; if (p.t < 0) scene.remove(p.o); } parts = parts.filter(p => p.t > 0);
  poseRider(n, dt); moveCamera(dt); W.pos(S.s, S.d, 0, tmp); const h = W.heading(S.s); W.focus(tmp, fwd.set(Math.sin(h), 0, -Math.cos(h))); S.hype = Math.max(0, S.hype - dt * .5); if (S.s > W.L - 150) W.crowd(time, S.hype);
  if (S.hintT > 0 && (S.hintT -= dt) <= 0) $('hint').textContent = ''; if (state !== 'menu' && state !== 'result') drawHud();
  snd.ride(S.v, !S.air, S.air && S.launch, state === 'ride' && S.crash <= 0, S.bmx || Math.abs(S.d) > 8.4, dt, !n.pedal && S.v > 6);
  renderer.render(scene, camera); if (S.snap) { S.snap = false; snap(); }
}
function frame(now) { const raw = (now - last) / 1000; last = now; requestAnimationFrame(frame); tick(Math.min(raw, 1 / 20)); if (raw > 1 / 38) slow++; else slow = Math.max(0, slow - .5); if (slow > 90 && pr > .8) { pr = Math.max(.75, pr * .8); renderer.setPixelRatio(pr); resize(); slow = 0; } }
snd.setMuted(opts.muted); $('mute').textContent = 'Sound: ' + (opts.muted ? 'off' : 'on');
async function boot(d) { if (d?.opts) Object.assign(opts, d.opts); try { await Promise.race([document.fonts.load('700 40px "Barlow Condensed"'), new Promise(r => setTimeout(r, 1500))]); } catch { } makeRider(); menu(); $('load').remove(); last = performance.now(); if (!window.__manual) requestAnimationFrame(frame); }
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ opts })); hot?.ready ? hot.ready(boot) : boot(hot?.data);
window.firstEdition = { get S() { return S; }, get W() { return W; }, get ents() { return ents; }, get state() { return state; }, opts, key, tick, begin, renderer, info: () => renderer.info.render };
