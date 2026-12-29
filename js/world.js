// world.js: the three routes. The street is a curve; everything is placed by s (metres along it) and d (metres to the right).
import { THREE, G, MAT, Builder, build, rng, clamp, lerp } from './kit.js';

export const ROUTES = [
  { id: 'maple', name: 'Maple Row', paper: 'The Maple Row Bugle', blurb: 'Crisp fall morning. Leaf piles, sleepy drivers.', len: 720, seed: 11, hill: 3, danger: .8, speed: 1,
    sky: ['#4f9fe0', '#ffe3bd'], sun: '#ffe0b0', sunI: 3.1, sunDir: [-.62, .5, .3], hemi: ['#cfe6ff', '#8a7a55', 1.25], fog: [70, 250], grass: '#7fa045', lawn: '#8bb04a', road: '#565a61', far: '#a9974d',
    walls: ['#f1e6cf', '#c6d6d9', '#e5b9a0', '#ffffff', '#b9c7a2', '#e9cf8b'], roofs: ['#5a4640', '#474d57', '#7a4334'], trees: ['#e0701e', '#d9a01f', '#c23b22', '#e78f2a', '#9aa03a'], win: '#ffdf9a', lamp: 0 },
  { id: 'salt', name: 'Saltbox Lane', paper: 'The Saltbox Tide', blurb: 'Bright and breezy by the water. More dogs.', len: 820, seed: 29, hill: 2, danger: 1, speed: 1.06, sea: 1,
    sky: ['#1f86dc', '#d5f1fb'], sun: '#fff6e2', sunI: 3.5, sunDir: [.5, .85, .35], hemi: ['#d8f0ff', '#b3a57e', 1.4], fog: [90, 320], grass: '#a3b065', lawn: '#94b558', road: '#6b6e73', far: '#cdbd86',
    walls: ['#b9bab2', '#a9aea9', '#ffffff', '#c9c3b2', '#8fb2bf', '#d6d4c9'], roofs: ['#6c6a67', '#575c60', '#7d776d'], trees: ['#4f8a45', '#6b9b47', '#3f7a4c'], win: '#33475a', lamp: 0 },
  { id: 'lantern', name: 'Lantern Hill', paper: 'The Lantern Hill Late', blurb: 'The evening edition. Big hills, heavy traffic.', len: 940, seed: 47, hill: 8, danger: 1.3, speed: 1.12,
    sky: ['#1b1f5e', '#ff7d5c'], sun: '#ff9d6b', sunI: 2.1, sunDir: [.6, .3, -.55], hemi: ['#b3b0ff', '#7a6480', 2.7], fog: [60, 230], grass: '#4c7153', lawn: '#55805a', road: '#43455a', far: '#4e5a66',
    walls: ['#a8574a', '#c98d6b', '#d9cdb8', '#7d6a8c', '#5f7f8f', '#b98a4a'], roofs: ['#2f3042', '#43364a', '#352e3a'], trees: ['#2f6b57', '#3f7a4c', '#6b4a7d'], win: '#ffc861', lamp: 1 }
];
export const BMX_LEN = 292, ROAD = 4.5, CURB = .13;
// The stunt course. up = takeoff ramp, fill = tabletop height between takeoff and landing (0 is a true gap), dn = landing length
export const JUMPS = [
  { s: 52, up: 6, h: 1.7, gap: 7, fill: 1.55, dn: 9 },
  { s: 92, up: 6, h: 2.1, gap: 10, fill: 1.9, dn: 10 },
  { s: 138, up: 6.5, h: 2.5, gap: 11, fill: .5, dn: 12 },
  { s: 190, up: 8, h: 3.4, gap: 15, fill: 1.2, dn: 16 }
];
const ROLL = [22, 29, 36];
export function dirt(u) { // height of the course u metres past the gate
  for (const r of ROLL) if (u > r - 2.6 && u < r + 2.6) return .55 * (.5 + .5 * Math.cos((u - r) / 2.6 * Math.PI));
  for (const j of JUMPS) {
    if (u < j.s) break; let x = u - j.s; if (x < j.up) return j.h * Math.pow(x / j.up, 1.65); x -= j.up;
    if (x < j.gap) return j.fill; x -= j.gap; if (x < j.dn) { const t = x / j.dn; return j.h * .96 * (1 - t * t * (3 - 2 * t)); }
  }
  return 0;
}

export function makeWorld(scene, R) {
  const rand = rng(R.seed), L = R.len, END = L + BMX_LEN, OFF = 90, N = END + 160 + OFF, group = new THREE.Group(); scene.add(group);
  const pick = a => a[Math.floor(rand() * a.length)];
  // --- path
  const px = new Float32Array(N), pz = new Float32Array(N), ph = new Float32Array(N), pt = new Float32Array(N); let th = 0, x = 0, z = 0; const f1 = R.seed;
  for (let i = 0; i < N; i++) {
    const s = i - OFF, w = clamp(s / 60, 0, 1) * clamp((L - 50 - s) / 80, 0, 1);
    th += w * (Math.sin(s / 47 + f1) * .0085 + Math.sin(s / 83 + f1 * 2) * .006); px[i] = x; pz[i] = z; pt[i] = th; x += Math.sin(th); z -= Math.cos(th);
    ph[i] = R.hill * (Math.sin(s / 62 + f1) + .5 * Math.sin(s / 37)) * w + (R.id === 'lantern' ? -Math.min(Math.max(s, 0), L) * .018 : 0);
  }
  for (let k = 0; k < 6; k++) for (let i = 1; i < N - 1; i++) ph[i] = (ph[i - 1] + ph[i] * 2 + ph[i + 1]) / 4;
  const samp = (a, s) => { const t = clamp(s + OFF, 0, N - 2), i = t | 0; return lerp(a[i], a[i + 1], t - i); };
  const H = s => samp(ph, s), heading = s => samp(pt, s);
  const far = (s, d) => { const a = Math.abs(d); if (R.sea && d < -34) return -Math.min(1, (a - 34) / 14) * 3.2; if (a < 40) return 0; const k = clamp((a - 40) / 80, 0, 1); return k * k * (10 + 9 * Math.sin(s / 70 + (d > 0 ? 1 : 4)) + 5 * Math.sin(s / 31)); };
  const pos = (s, d, y = 0, out = new THREE.Vector3()) => { const t = heading(s); return out.set(samp(px, s) + Math.cos(t) * d, H(s) + y, samp(pz, s) + Math.sin(t) * d); };
  const _q = new THREE.Quaternion(), _e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3();
  const mat = (s, d, y = 0, yaw = 0) => new THREE.Matrix4().compose(pos(s, d, y, _p), _q.setFromEuler(_e.set(0, -heading(s) + yaw, 0)), one);
  const place = (o, s, d, y = 0, yaw = 0) => { pos(s, d, y, o.position); o.rotation.y = -heading(s) + yaw; };

  // --- chunks
  const CH = 64, chunks = {}; const B = (s, kind = 'matte') => { const k = kind + Math.floor(s / CH); return (chunks[k] ||= Object.assign(new Builder(), { kind })); };
  const at = (s, d, y, yaw, kind) => B(s, kind).at(mat(s, d, y, yaw));

  // --- ground ribbons, with one noise texture for grain
  const nc = document.createElement('canvas'); nc.width = nc.height = 256; const nx = nc.getContext('2d'), im = nx.createImageData(256, 256);
  for (let i = 0; i < 65536; i++) { const v = 226 + rand() * 29 - (rand() < .04 ? 22 : 0); im.data.set([v, v, v, 255], i * 4); } nx.putImageData(im, 0, 0);
  nx.globalAlpha = .045; for (let i = 0; i < 40; i++) { nx.fillStyle = i % 2 ? '#fff' : '#888'; nx.beginPath(); nx.ellipse(rand() * 256, rand() * 256, 12 + rand() * 30, 8 + rand() * 20, rand() * 3, 0, 7); nx.fill(); }
  const tex = new THREE.CanvasTexture(nc); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const gmat = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, roughness: .96, side: THREE.DoubleSide });
  function ribbon(s0, s1, step, cols, col, uv = .22, jitter = 0) { // cols = [[d, y], ...]
    const P = [], C = [], U = [], I = [], c = new THREE.Color(col), n = Math.ceil((s1 - s0) / step), w = cols.length;
    for (let i = 0; i <= n; i++) { const s = Math.min(s1, s0 + i * step); for (const [d, y] of cols) { pos(s, d, typeof y === 'function' ? y(s, d) : y, _p); P.push(_p.x, _p.y, _p.z); const k = 1 - jitter * (.5 + .5 * Math.sin(s * .21 + d) * Math.sin(s * .067 + d * .3)); C.push(c.r * k, c.g * k, c.b * k); U.push(d * uv, s * uv); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j; I.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, gmat); m.receiveShadow = true; group.add(m); return m;
  }
  const S0 = -OFF + 2, SE = END + 150;
  ribbon(S0, L, 2, [[-ROAD, 0], [0, .05], [ROAD, 0]], R.road, .3, .1);
  for (const s of [-1, 1]) {
    const e = (a, b) => s < 0 ? [[-b, CURB], [-a, CURB]] : [[a, CURB], [b, CURB]];
    ribbon(S0, L, 2, s < 0 ? [[-ROAD - .22, CURB], [-ROAD, CURB], [-ROAD, -.02]] : [[ROAD, -.02], [ROAD, CURB], [ROAD + .22, CURB]], '#c9c7c0');
    ribbon(S0, L, 2, e(ROAD + .22, 6.3), R.lawn, .2, .16); ribbon(S0, L, 2, e(6.3, 8.3), '#c4beb2', .3, .06); ribbon(S0, L, 2, e(8.3, 26), R.lawn, .16, .2);
    ribbon(S0, SE, 4, (s < 0 ? [-240, -170, -120, -85, -60, -48, -40, -34, -26] : [26, 40, 50, 60, 85, 120, 170, 240]).map(d => [d, (q, dd) => CURB + far(q, dd) - (Math.abs(dd) > 26 && !far(q, dd) ? .02 : 0)]), R.sea && s < 0 ? '#dfcf9f' : R.far, .08, .22);
  }
  for (let s = S0; s < L - 6; s += 5) { at(s, 0, .075, 0, 'decal').box('#f0d27a', 0, 0, 0, .13, .01, 2.2); }
  for (let s = S0; s < L; s += 2) for (const e of [-7.3, 7.3]) at(s, e, CURB + .012, 0, 'decal').box('#a39d92', 0, 0, 0, 2, .008, .035);
  // --- sea
  if (R.sea) { const m = new THREE.Mesh(new THREE.PlaneGeometry(900, 1700).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2f8fb0', roughness: .18, metalness: .1 })); pos(L / 2, -470, 0, m.position); let lo = 1e9; for (const v of ph) lo = Math.min(lo, v); m.position.y = -2.3; m.rotation.y = -heading(L / 2); group.add(m); }

  // --- trees and planting
  function tree(s, d, k = 1, y = CURB) {
    const b = at(s, d, y + far(s, d), rand() * 6), c = pick(R.trees), h = (3.6 + rand() * 1.6) * k; const bl = Math.abs(d) > 24 ? G.blobLo : G.blob, pine = R.lamp ? rand() < .5 : R.sea ? rand() < .35 : rand() < .12;
    b.add(G.taper, '#6a4a35', 0, h * .32, 0, .34 * k, h * .72, .34 * k);
    if (pine) { for (let i = 0; i < 4; i++) b.add(G.cone, R.lamp ? '#24574c' : '#3b6b45', 0, h * (.42 + i * .24), 0, (2.9 - i * .62) * k, h * .42, (2.9 - i * .62) * k, 0, i, 0, .3); }
    else { b.add(bl, c, 0, h * .92, 0, 1.7 * k, 1.45 * k, 1.7 * k, 0, rand() * 6, 0, .3); b.add(bl, c, .9 * k, h * .74, .4 * k, 1.1 * k, .95 * k, 1.1 * k, 0, rand() * 6, 0, .3); b.add(bl, c, -.8 * k, h * .78, -.5 * k, 1.15 * k, 1 * k, 1.1 * k, 1, rand() * 6, 0, .3); if (!R.sea && !R.lamp) for (let i = 0; i < 9; i++) b.box(c, (rand() - .5) * 5, .012, (rand() - .5) * 5, .16, .01, .13, rand() * 3); }
  }
  const bush = (b, x, z, c, r) => b.add(G.blobLo, c, x, r * .55, z, r, r * .85, r, 0, x * 3, 0, .3);

  // --- houses. Local frame: front faces -z, x runs along the street
  const houses = [], drives = [], lots = [];
  function house(s, side, sub) {
    const m = mat(s, side * 16, CURB, side * Math.PI / 2), b = B(s).at(m), gl = B(s, 'glow').at(m), wall = pick(R.walls), roof = pick(R.roofs), trim = wall === '#ffffff' ? '#dfe4e6' : '#ffffff', W = 8.6 + rand() * 1.4, D = 8, two = rand() < .6, h = two ? 5.6 : 3.3, door = sub ? pick(['#d8342c', '#1f78c8', '#f0a818']) : '#5d5a55';
    const wc = sub ? wall : '#a49f96', win = sub ? R.win : '#20242b', wins = [];
    b.box('#8d8880', 0, -.45, D / 2, W + .3, 1.7, D + .3); b.box(wc, 0, .4 + h / 2, D / 2, W, h, D);
    for (let y = .75; y < h + .3; y += .42) b.box(wc, 0, y, -.012, W, .03, .03); // clapboard shadow lines
    for (const x of [-W / 2, W / 2]) b.box(trim, x, .4 + h / 2, 0, .2, h, .2);
    const rh = 2.1 + rand() * .9, side2 = rand() < .45;
    if (side2) { b.add(G.prism, roof, 0, .38 + h, D / 2, D + 1, rh + .25, W + .9, 0, Math.PI / 2, 0, .1); b.add(G.prism, wc, 0, .4 + h, D / 2 - .42, D - .02, rh - .1, W - .3, 0, Math.PI / 2, 0, 0); b.cyl(win, 0, h + 1.15, -.06, .8, .1, .8, Math.PI / 2); }
    else { b.add(G.prism, roof, 0, .38 + h, D / 2, W + .8, rh + .2, D + 1, 0, 0, 0, .1); if (rand() < .6) for (const x of [-W / 4, W / 4]) { b.box(wc, x, h + 1.25, 1.1, 1.3, 1.2, 1.7); b.add(G.prism, roof, x, h + 1.83, 1.1, 1.95, .6, 1.6, 0, Math.PI / 2, 0, 0); (sub && R.lamp ? gl : b).box(win, x, h + 1.28, .24, .75, .8, .05); } }
    b.box('#96604d', W / 2 - 1.3, h + rh, D * .62, .8, 2.4, .8); b.box('#6f4538', W / 2 - 1.3, h + rh + 1.2, D * .62, .95, .16, .95);
    const window_ = (x, y, w = 1.15, hh = 1.35) => { b.box(trim, x, y, -.03, w + .26, hh + .26, .09); (sub && (R.lamp || R.id === 'maple') ? gl : b).box(win, x, y, -.075, w, hh, .03); b.box(trim, x, y, -.1, .06, hh, .03); b.box(trim, x, y, -.1, w, .06, .03); b.box(trim, x, y - hh / 2 - .16, -.12, w + .4, .08, .2); if (sub) for (const q of [-1, 1]) b.box(door, x + q * (w / 2 + .34), y, -.05, .38, hh + .1, .06); else { b.box('#7a6a55', x, y, -.13, w + .5, .2, .04, 0, 0, .3); } wins.push({ x, y: y + CURB, w, h: hh }); };
    for (const x of [-W / 2 + 1.75, W / 2 - 1.75]) { window_(x, 2.05); if (two) window_(x, 4.75); } if (two) window_(0, 4.75, .9);
    b.box(trim, 0, 1.5, -.03, 1.4, 2.4, .1); b.box(door, 0, 1.42, -.09, 1.05, 2.1, .08); b.ball('#f4d35e', .38, 1.4, -.16, .1); (sub && R.lamp ? gl : b).box(win, 0, 2.15, -.14, .6, .35, .02);
    // porch, steps, path, mat
    const pw = rand() < .5 ? W : 3.6; b.box('#b8ab97', 0, .2, -1.1, pw, .42, 2.2); b.box(trim, 0, .4, -2.18, pw + .1, .06, .08); b.box('#a79a86', 0, .12, -2.5, 1.9, .24, .7);
    for (const x of [-pw / 2 + .15, pw / 2 - .15]) b.box(trim, x, 1.65, -2.05, .16, 2.5, .16); b.box(roof, 0, 3.02, -1.1, pw + .5, .16, 2.6, 0, .14); if (pw > 5) for (const q of [-1, 1]) { b.box(trim, q * (pw / 4 + .5), 1.15, -2.05, pw / 2 - 1.1, .07, .07); for (let x = 1.05; x < pw / 2 - .1; x += .32) b.box(trim, q * x, .78, -2.05, .05, .74, .05); }
    b.box(sub ? '#d9a441' : '#5b5850', 0, .43, -1.3, 1.3, .04, .8); b.box('#bcb5a7', 0, .012, -5.1, 1.2, .03, 5.2);
    if (sub) { for (const q of [-1, 1]) { b.add(G.taper, '#b3603f', q * 1.15, .6, -1.9, .42, .4, .42, Math.PI); bush(b, q * 1.15, -1.9, pick(['#e85d75', '#f2b134', '#ffffff']), .3); } }
    for (let x = -W / 2 + .4; x < W / 2; x += .95) if (Math.abs(x) > pw / 2 + .3 || pw > 5 && Math.abs(x) > 1.6) bush(b, x, pw > 5 ? -2.9 : -.8, sub ? pick(['#5d8c3f', '#6c9a47', '#e07b9a', '#5d8c3f']) : '#8a8756', .5 + rand() * .18);
    if (!sub) { b.at(mat(s + side * 2.6, side * 10.4, CURB, side * Math.PI / 2)); b.box('#7a5b3d', 0, .5, 0, .09, 1.1, .09); b.box('#f3efe4', 0, 1, -.05, 1, .56, .05); b.box('#c8322a', 0, 1.1, -.085, .74, .1, .02); b.box('#c8322a', 0, .92, -.085, .5, .1, .02); }
    // garage and driveway
    const gx = W / 2 + 2.3; b.at(m).box(wc, gx, 1.55, D / 2 + 1, 4, 2.9, D - 2); b.add(G.prism, roof, gx, 2.95, D / 2 + 1, D - 1.2, 1.2, 4.6, 0, Math.PI / 2, 0, 0); b.box(trim, gx, 1.4, 1.98, 3, 2.3, .06); for (let i = 0; i < 4; i++) b.box('#d5d8d8', gx, .58 + i * .56, 1.93, 2.85, .04, .04);
    ribbon(s + side * gx - 1.6, s + side * gx + 1.6, 1.6, side < 0 ? [[-18, CURB + .022], [-6.2, CURB + .022], [-5, .06], [-4.4, .035]] : [[4.4, .035], [5, .06], [6.2, CURB + .022], [18, CURB + .022]], '#a9a59b', .3);
    drives.push({ s: s + side * gx, side });
    // mailbox (subscribers only)
    const mb = s - 5; let flag = null;
    if (sub) { const q = at(mb, side * 5.5, CURB, side * Math.PI / 2); q.box('#ffffff', 0, .5, 0, .11, 1.05, .11); q.box(door, 0, 1.06, .04, .27, .2, .52); q.add(G.cyl, door, 0, 1.16, .04, .27, .52, .27, Math.PI / 2); q.box('#1f2126', 0, 1.1, -.225, .2, .22, .01); flag = build(f => { f.box('#ffd23c', 0, .16, 0, .03, .32, .04); f.box('#ffd23c', 0, .27, .08, .03, .12, .18); }); place(flag, mb, side * 5.5, CURB + 1.1, side * Math.PI / 2); flag.position.add(new THREE.Vector3(.17 * side, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), -heading(mb))); group.add(flag); }
    houses.push({ s, side, sub, wins, W, h: h + .4, mb, flag, done: false, angry: false });
    // fence or hedge between lots
    const fs = s - side * (W / 2 + 1.3), k = rand(); if (k < .4) for (let d = 10.5; d < 25; d += 1.5) { const f = at(fs, side * d, CURB, 0); f.box(trim, 0, .45, 0, .1, 1, .1); if (d < 23.6) for (const y of [.35, .75]) f.box(trim, side * .75, y, 0, 1.5, .1, .05); for (let i = 1; i < 5; i++) f.box(trim, side * i * .3, .5, 0, .1, .85, .03); } else if (k < .75) { const f = at(fs, 0, CURB, 0); for (let d = 11; d < 24; d += .9) bush(f, side * d, 0, R.lamp ? '#2c5e4a' : '#55803c', .72); }
  }
  const HS = 26; let i = 0;
  for (let s = 44; s < L - 34; s += HS) { for (const side of [-1, 1]) { const S = s + (side < 0 ? 0 : 11); if (S > L - 26) continue; if (rand() < (R.sea && side < 0 ? .36 : .08) && i > 1) { if (!R.sea || side > 0) for (let q = 0; q < 3; q++) tree(S + (rand() - .5) * 14, side * (12.5 + rand() * 10), 1.05); lots.push({ s: S, side }); } else house(S, side, i < 2 || rand() < .56); if (rand() < .75) tree(S - side * 3 - 8 * side * (rand() < .5 ? 1 : 0), side * (11.4 + rand()), .8 + rand() * .3); i++; } }
  for (let s = S0 + 4; s < SE; s += 5.5) for (const side of [-1, 1]) { if (s > L - 20 && s < END + 30 && rand() < .3) continue; if (R.sea && side < 0) { if (rand() < .5) { const f = at(s, -30 - rand() * 14, .0, 0); for (let q = 0; q < 7; q++) f.add(G.cone, '#9fae62', (rand() - .5) * 2, .4, (rand() - .5) * 2, .16, .9, .16, (rand() - .5) * .5, 0, (rand() - .5) * .5); } continue; } tree(s + rand() * 3, side * (30 + rand() * 12), 1.1 + rand() * .5); if (rand() < .8) tree(s, side * (48 + rand() * 60), 1.6 + rand()); }
  // distant sailboats
  if (R.sea) for (let k = 0; k < 7; k++) { const o = build(b => { b.add(G.cap, '#fff', 0, .2, 0, 2, 3, 1.6, Math.PI / 2); b.cyl('#6a4a35', 0, 5, 0, .2, 10); b.add(G.cone, pick(['#ffffff', '#f3664b', '#f7d154']), 0, 5.6, 1.5, .3, 8, 4.4); }); pos(80 + k * 120, -120 - rand() * 90, 0, o.position); o.position.y = -2.2; o.rotation.y = rand() * 3; group.add(o); }
  const pools = [];
  // utility poles / street lamps
  for (let s = 14; s < L - 8; s += R.lamp ? 27 : 40) { const d = R.lamp ? (Math.round(s / 27) % 2 ? 5.35 : -5.35) : 8.9, b = at(s, d, CURB, 0), q = Math.sign(d); if (R.lamp) { b.cyl('#23242f', 0, 2.1, 0, .13, 4.2); b.cyl('#23242f', 0, .2, 0, .3, .4); b.cyl('#23242f', -q * .45, 4.15, 0, .08, 1, .08, 0, 0, Math.PI / 2); b.add(G.cone, '#23242f', -q * .9, 4.2, 0, .5, .3, .5); at(s, d, CURB, 0, 'glow').ball('#ffe2a0', -q * .9, 4, 0, .3); pools.push(mat(s, d - q * 1.2, CURB + .03, 0)); } else { b.cyl('#77604b', 0, 3.8, 0, .24, 7.6); b.box('#77604b', 0, 7, 0, 2, .14, .14); for (const x of [-.8, 0, .8]) b.cyl('#dfe6e6', x, 7.17, 0, .1, .2); } }
  if (!R.lamp) { const pts = []; for (const x of [-.8, 0, .8]) for (let s = 14; s + 40 < L - 8; s += 40) for (let k = 0; k < 10; k++) for (const q of [k, k + 1]) { const u = q / 10; const a = pos(s, 8.9 + x, CURB + 7.25), c = pos(s + 40, 8.9 + x, CURB + 7.25); a.lerp(c, u); a.y -= Math.sin(u * Math.PI) * .9; pts.push(a); } group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#2a2a2e' }))); }

  // --- BMX course
  const dirtC = R.lamp ? '#8a5a48' : '#a9713f', W2 = 6.4;
  { const cut = new Set(); for (let u = -4; u <= BMX_LEN + 40; u += 1) cut.add(u); for (const j of JUMPS) for (const q of [j.s, j.s + j.up, j.s + j.up + .06, j.s + j.up + j.gap, j.s + j.up + j.gap + .06, j.s + j.up + j.gap + j.dn]) cut.add(q); for (const j of JUMPS) for (let q = .5; q < j.up; q += .5) cut.add(j.s + q);
    const us = [...cut].sort((a, b) => a - b), P = [], C = [], U = [], I = [], c = new THREE.Color(dirtC), dk = new THREE.Color(R.lamp ? '#5c3a34' : '#7d4f2b'), cols = [[-W2 - 1.3, 0], [-W2, 1], [-3, 1], [0, 1], [3, 1], [W2, 1], [W2 + 1.3, 0]];
    for (const u of us) for (const [d, k] of cols) { const h = u < 0 ? 0 : dirt(u); pos(L + u, d, CURB + (k ? h : -.02) + .02, _p); P.push(_p.x, _p.y, _p.z); const q = k ? c : dk, t = 1 - .12 * Math.abs(Math.sin(u * 1.7 + d)); C.push(q.r * t, q.g * t, q.b * t); U.push(d * .3, u * .3); }
    const w = cols.length; for (let a = 0; a < us.length - 1; a++) for (let j = 0; j < w - 1; j++) { const k = a * w + j; I.push(k, k + 1, k + w, k + 1, k + w + 1, k + w); }
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g = g.toNonIndexed(); g.computeVertexNormals(); const m = new THREE.Mesh(g, gmat); m.castShadow = m.receiveShadow = true; group.add(m); }
  for (const s of [-1, 1]) ribbon(L, SE, 3, s < 0 ? [[-26, CURB], [-W2 - 1.2, CURB]] : [[W2 + 1.2, CURB], [26, CURB]], R.lawn, .16, .2);
  ribbon(END + 38, SE, 3, [[-8, CURB], [8, CURB]], R.lawn, .16, .2);
  for (const j of JUMPS) { const s = L + j.s + j.up; for (const d of [-W2, W2]) { const b = at(s, d, CURB + j.h, 0); b.cyl('#f4f4f4', 0, .5, 0, .07, 1.3); b.box('#e2342d', Math.sign(d) * .32, .95, 0, .6, .36, .03); } at(s, 0, CURB + j.h + .03, 0, 'decal').box('#ffffff', 0, 0, -.0, W2 * 2, .02, .12); }
  for (let u = 4; u < BMX_LEN; u += 2.6) for (const d of [-8.6, 8.6]) { const b = at(L + u, d, CURB, 0); if (Math.floor(u / 2.6) % 3) { b.add(G.torus, '#222327', 0, .16, 0, .75, .75, 2.1, Math.PI / 2, 0, 0); b.add(G.torus, Math.floor(u) % 2 ? '#e2342d' : '#f4f4f4', 0, .4, 0, .75, .75, 2.1, Math.PI / 2, 0, 0); } else b.box('#d9b36a', 0, .35, 0, 1, .7, 1.5); }
  const arch = (s, text, c1) => { const b = at(s, 0, CURB, 0); for (const d of [-7.6, 7.6]) { b.box('#2b2d33', d, 2.9, 0, .4, 5.8, .4); b.box('#d9b36a', d, .4, 0, 1.4, .8, 1.4); } b.box(c1, 0, 5.4, 0, 15.8, 1.5, .3); const c = document.createElement('canvas'); c.width = 1024; c.height = 96; const x = c.getContext('2d'); x.fillStyle = c1; x.fillRect(0, 0, 1024, 96); x.fillStyle = '#fff'; x.font = '700 80px "Barlow Condensed",Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 512, 52); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const p = new THREE.Mesh(new THREE.PlaneGeometry(15.4, 1.44), new THREE.MeshBasicMaterial({ map: t })); place(p, s, 0, CURB + 5.4); p.translateZ(.17); group.add(p); };
  arch(L + 6, 'BACK LOT BMX', '#e2342d'); arch(L + BMX_LEN - 26, 'FINISH', '#1f6fe0');
  for (let k = 0; k < 16; k++) for (let j = 0; j < 2; j++) at(L + BMX_LEN - 26 + j * .8, -6 + k * .8, CURB + .035, 0, 'decal').box((k + j) % 2 ? '#fff' : '#17181b', 0, 0, 0, .8, .01, .8);
  // stands and crowd
  const fans = []; for (const [u, side] of [[66, 1], [104, -1], [156, 1], [214, -1], [238, 1]]) { const b = at(L + u, side * 11, CURB, side * Math.PI / 2); for (let r = 0; r < 5; r++) { b.box('#c98d4b', 0, .45 + r * .5, r * .85, 17, .1, .6); b.box('#5d636e', 0, .2 + r * .25, r * .85 + .25, 17, .4 + r * .5, .08); for (let k = 0; k < 16; k++) if (rand() < .8) fans.push({ m: mat(L + u + side * (-8 + k * 1.05), side * (11 + r * .85), CURB + .5 + r * .5, side * Math.PI / 2), p: rand() * 6, c: pick(['#e2342d', '#1f6fe0', '#f2b807', '#ffffff', '#12a07a', '#ef7aa5', '#5b4a9a']), k: pick(['#f2c7a5', '#d49a6a', '#9a6038', '#5f3a22']) }); } }
  const fb = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.24, .42, 4, 8).translate(0, .4, 0), new THREE.MeshStandardMaterial({ roughness: .9 }), fans.length), fh = new THREE.InstancedMesh(new THREE.SphereGeometry(.17, 10, 8).translate(0, 1.02, 0), new THREE.MeshStandardMaterial({ roughness: .9 }), fans.length);
  fans.forEach((f, k) => { fb.setMatrixAt(k, f.m); fh.setMatrixAt(k, f.m); fb.setColorAt(k, new THREE.Color(f.c)); fh.setColorAt(k, new THREE.Color(f.k)); }); fb.frustumCulled = fh.frustumCulled = false; group.add(fb, fh);
  const _fm = new THREE.Matrix4(); const crowd = (t, hype) => { fans.forEach((f, k) => { _fm.copy(f.m); _fm.elements[13] += Math.max(0, Math.sin(t * (4 + hype * 6) + f.p)) * (.04 + hype * .4); fb.setMatrixAt(k, _fm); fh.setMatrixAt(k, _fm); }); fb.instanceMatrix.needsUpdate = fh.instanceMatrix.needsUpdate = true; };
  if (R.lamp) for (const u of [40, 120, 200]) for (const d of [-13.5, 13.5]) { const b = at(L + u, d, CURB, 0); b.cyl('#23242f', 0, 4.5, 0, .24, 9); at(L + u, d, CURB, 0, 'glow').box('#fff3cf', 0, 9, 0, .3, 1, 2.6); }
  // bunting over the course
  for (const u of [46, 86, 132, 182]) for (let k = 0; k <= 26; k++) { const t = k / 26, y = 6.6 - Math.sin(t * Math.PI) * 1.1; const b = at(L + u, 0, CURB, 0); b.add(G.cone, ['#e2342d', '#ffffff', '#1f6fe0', '#f2b807'][k % 4], -9 + t * 18, y - .2, 0, .42, .42, .04, Math.PI); if (k === 0 || k === 26) b.cyl('#77604b', -9 + t * 18, 3.3, 0, .16, 6.7); }

  // --- light, sky, chunks
  if (pools.length) { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#ffc870'); g.addColorStop(.5, '#7a5424'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), pools.length); pools.forEach((q, i) => m.setMatrixAt(i, q)); m.frustumCulled = false; group.add(m); }
  for (const k in chunks) { const b = chunks[k]; if (!b.P.length) continue; const m = b.mesh(MAT[b.kind], b.kind === 'matte'); group.add(m); }
  const c0 = new THREE.Color(R.sky[0]), c1 = new THREE.Color(R.sky[1]), sd = new THREE.Vector3(...R.sunDir).normalize();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: c0 }, b: { value: c1 }, s: { value: sd }, g: { value: new THREE.Color(R.sun) }, n: { value: R.lamp } },
    vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 v;uniform vec3 a,b,s,g;uniform float n;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);} float q(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){vec3 d=normalize(v);float y=max(d.y,0.);vec3 c=mix(b,a,pow(clamp(y*1.7,0.,1.),.6));float k=max(dot(d,s),0.);c+=g*(pow(k,900.)*3.+pow(k,14.)*.28);
      vec2 p=d.xz/(y+.12)*1.3;float f=q(p)*.5+q(p*2.1)*.3+q(p*4.3)*.2;float w=smoothstep(.52,.78,f)*smoothstep(.02,.2,y);c=mix(c,mix(vec3(1.),b,.35+n*.4)*(1.-n*.25),w*.8);
      if(n>.5){vec2 u=floor(d.xz/(y+.3)*130.);c+=step(.9965,h(u))*smoothstep(.25,.6,y)*.8;}
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      }` })); sky.renderOrder = -1; group.add(sky);
  scene.fog = new THREE.Fog(c1.clone().lerp(c0, .12), R.fog[0], R.fog[1]);
  const sun = new THREE.DirectionalLight(R.sun, R.sunI); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = sc.bottom = -38; sc.right = sc.top = 38; sc.near = 1; sc.far = 190; sun.shadow.bias = -.0004; sun.shadow.normalBias = .04; group.add(sun, sun.target, new THREE.HemisphereLight(R.hemi[0], R.hemi[1], R.hemi[2]));
  const focus = (p, fwd) => { sky.position.copy(p); sun.target.position.copy(p).addScaledVector(fwd, 20); sun.target.position.x = Math.round(sun.target.position.x); sun.target.position.z = Math.round(sun.target.position.z); sun.position.copy(sun.target.position).addScaledVector(sd, 95); };
  const dispose = () => { scene.remove(group); group.traverse(o => { o.geometry?.dispose(); if (o.material?.map) { o.material.map.dispose(); } }); sun.shadow.map?.dispose(); };
  return { R, L, END, group, rand, pick, H, heading, pos, place, mat, houses, drives, lots, crowd, focus, dispose, tree };
}
