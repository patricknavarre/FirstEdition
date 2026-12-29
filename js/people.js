// people.js: the rider and bike (posed live with two-bone IK), neighbours, dogs and cars.
import { THREE, G, MAT, Builder, build, clamp, damp } from './kit.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const _d = V(), _k = V(), _h = V();
const bone = (col, r0, r1) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, 1, 12), new THREE.MeshStandardMaterial({ color: col, roughness: .85 })); m.castShadow = true; return m; };
const joint = (col, r) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), new THREE.MeshStandardMaterial({ color: col, roughness: .85 })); m.castShadow = true; return m; };
function span(m, a, b) { _d.subVectors(b, a); const l = _d.length() || .001; m.position.addVectors(a, b).multiplyScalar(.5); m.scale.set(1, l, 1); m.quaternion.setFromUnitVectors(UP, _d.divideScalar(l)); }
function limb(L, a, b, len, bend) { // L = {up, lo, mid, end}
  const dist = Math.min(a.distanceTo(b), len * 1.995); _d.subVectors(b, a).normalize();
  const h = Math.sqrt(Math.max(0, len * len - dist * dist / 4));
  _h.copy(bend).addScaledVector(_d, -bend.dot(_d)).normalize();
  _k.copy(a).addScaledVector(_d, dist / 2).addScaledVector(_h, h);
  const e = L.e.copy(a).addScaledVector(_d, dist), k = L.k.copy(_k);
  span(L.up, a, k); span(L.lo, k, e); L.mid.position.copy(k); L.end.position.copy(e);
}

export const SKINS = ['#f2c7a5', '#d49a6a', '#9a6038', '#5f3a22'];
export const BIKES = ['#e2342d', '#1f6fe0', '#f2b807', '#12a07a'];

export class Rider {
  constructor({ who = 'girl', skin = 1, bike = 0 } = {}) {
    this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt); // tilt pivots at the wheels
    this.flip = new THREE.Group(); this.flip.position.y = .8; this.tilt.add(this.flip); // flips and rolls turn about the body
    this.body = new THREE.Group(); this.bike = new THREE.Group(); this.body.position.y = this.bike.position.y = -.8; this.flip.add(this.body, this.bike);
    const sk = SKINS[skin], girl = who === 'girl', bc = BIKES[bike];
    const top = girl ? '#ffb72b' : '#2f7d5b', sleeve = girl ? '#ffffff' : '#e9e4d8', pants = girl ? '#28508f' : '#a07d50', shoe = girl ? '#e2342d' : '#f4f4f4', hair = girl ? '#5a2c18' : '#2b1a12';
    // --- bike
    const tube = (b, x0, y0, z0, x1, y1, z1, r, c) => { const a = V(x0, y0, z0), e = V(x1, y1, z1), m = a.clone().add(e).multiplyScalar(.5), q = new THREE.Quaternion().setFromUnitVectors(UP, e.clone().sub(a).normalize()), eu = new THREE.Euler().setFromQuaternion(q); b.add(G.cyl, c, m.x, m.y, m.z, r, a.distanceTo(e), r, eu.x, eu.y, eu.z, 0); };
    const frame = build(b => {
      tube(b, 0, .32, .05, 0, .72, .2, .042, bc); tube(b, 0, .66, .17, 0, .74, -.27, .042, bc); tube(b, 0, .34, .04, 0, .64, -.29, .05, bc);
      for (const x of [-.06, .06]) { tube(b, x, .32, .06, x, .3, .47, .024, bc); tube(b, x, .3, .47, x * .5, .66, .18, .02, bc); }
      b.add(G.cap, '#191a1e', 0, .77, .23, .12, .13, .045, Math.PI / 2, 0, 0); b.cyl('#c9ccd1', 0, .32, .05, .15, .02, .15, 0, 0, Math.PI / 2);
      tube(b, .05, .39, .05, .05, .335, .47, .012, '#3a3a3a'); tube(b, .05, .25, .05, .05, .265, .47, .012, '#3a3a3a');
    }, MAT.gloss); this.bike.add(frame);
    this.fork = new THREE.Group(); this.fork.position.set(0, .72, -.29); this.bike.add(this.fork);
    this.fork.add(build(b => {
      tube(b, 0, -.1, -.02, 0, .12, .01, .05, bc); for (const x of [-.06, .06]) tube(b, x, -.06, -.02, x, -.42, -.19, .026, bc);
      tube(b, 0, .12, .01, 0, .16, -.03, .04, '#c9ccd1');
      for (const s of [-1, 1]) { tube(b, 0, .16, -.03, .13 * s, .28, -.02, .026, '#c9ccd1'); tube(b, .13 * s, .28, -.02, .3 * s, .3, .03, .026, '#c9ccd1'); tube(b, .21 * s, .29, .01, .32 * s, .3, .036, .042, '#191a1e'); }
      tube(b, -.1, .24, -.025, .1, .24, -.025, .02, '#c9ccd1');
      // basket
      const y0 = .02, y1 = .24, z0 = -.09, z1 = -.4, w = .17, c = '#d8d2c4';
      for (const y of [y0, .13, y1]) { tube(b, -w, y, z0, w, y, z0, .011, c); tube(b, -w, y, z1, w, y, z1, .011, c); tube(b, -w, y, z0, -w, y, z1, .011, c); tube(b, w, y, z0, w, y, z1, .011, c); }
      for (let i = -3; i <= 3; i++) { const x = i * w / 3; tube(b, x, y0, z1, x, y1, z1, .009, c); tube(b, x, y0, z0, x, y1, z0, .009, c); tube(b, x, y0, z0, x, y0, z1, .009, c); }
      for (let i = 1; i < 4; i++) for (const x of [-w, w]) { const z = z0 + (z1 - z0) * i / 4; tube(b, x, y0, z, x, y1, z, .009, c); }
      b.cyl('#f4d35e', .1, .33, -.04, .055, .035); // bell
    }, MAT.gloss));
    this.papers = []; for (let i = 0; i < 12; i++) { const p = build(b => { b.cyl('#f4f4ef', 0, 0, 0, .062, .27); b.cyl('#c8c9c6', 0, .137, 0, .04, .004); b.cyl(bc, 0, .02, 0, .065, .022); }); p.position.set(-.125 + (i % 4) * .083, .19 + (i % 3) * .018, -.15 - Math.floor(i / 4) * .095); p.rotation.set((i % 3 - 1) * .12, 0, ((i * 7) % 5 - 2) * .06); this.fork.add(p); this.papers.push(p); }
    const wheel = () => build(b => { b.add(G.torus, '#1d1e22', 0, 0, 0, .56, .56, .75, 0, Math.PI / 2, 0, 0); b.add(G.torus, '#d6d9dd', 0, 0, 0, .49, .49, .3, 0, Math.PI / 2, 0, 0); b.cyl('#c9ccd1', 0, 0, 0, .05, .09, .05, 0, 0, Math.PI / 2); for (let i = 0; i < 9; i++) b.add(G.cyl, '#cfd2d6', 0, 0, 0, .007, .5, .007, i * Math.PI / 9, 0, 0, 0); }, MAT.gloss);
    this.wf = wheel(); this.wf.position.set(0, -.42, -.19); this.fork.add(this.wf); this.wr = wheel(); this.wr.position.set(0, .3, .47); this.bike.add(this.wr);
    this.crank = new THREE.Group(); this.crank.position.set(0, .32, .05); this.bike.add(this.crank);
    this.crank.add(build(b => { for (const s of [-1, 1]) { tube(b, .075 * s, 0, 0, .08 * s, -.16 * s, 0, .022, '#c9ccd1'); b.box('#26272b', .125 * s, -.16 * s, 0, .09, .022, .08); } }, MAT.gloss));
    // --- torso, bag, head
    this.torso = new THREE.Group(); this.body.add(this.torso); // origin at hips
    this.torso.add(build(b => {
      b.add(G.cap, top, 0, .25, 0, .3, .235, .2, 0, 0, 0, .1); b.ball(pants, 0, .03, 0, .3, .24, .24);
      if (girl) { b.box(pants, 0, .22, -.085, .19, .2, .05); for (const s of [-1, 1]) b.box(pants, .075 * s, .37, -.02, .035, .16, .2); b.cyl('#f4d35e', -.07, .3, -.115, .025, .01, .025, Math.PI / 2); b.cyl('#f4d35e', .07, .3, -.115, .025, .01, .025, Math.PI / 2); }
      else { b.add(G.torus, '#276a4d', 0, .47, .02, .25, .2, .7, Math.PI / 2 - .3, 0, 0); b.box('#276a4d', 0, .16, -.1, .17, .11, .03); b.add(G.ball, '#276a4d', 0, .42, .12, .26, .2, .14); }
      b.cyl(sk, 0, .49, 0, .1, .12);
      for (const z of [-.122, .122]) b.box('#6d4526', .03, .27, z, .036, .44, .014, 0, 0, .7); b.box('#6d4526', -.115, .435, 0, .036, .014, .23, 0, 0, .5); // strap
      b.box('#8a5a33', .21, .02, .1, .1, .27, .34, .1); b.box('#6d4526', .265, .09, .1, .02, .16, .33, .1);
      for (let i = 0; i < 4; i++) b.cyl('#f4f4ef', .2, .19, .0 + i * .065, .055, .2, .055, .1, 0, -.1);
    }));
    this.head = new THREE.Group(); this.head.position.set(0, .66, -.02); this.torso.add(this.head);
    this.head.add(build(b => {
      b.add(G.ball, sk, 0, 0, 0, .25, .28, .26, 0, 0, 0, .05); b.ball(sk, 0, -.03, -.13, .035, .035, .04); for (const s of [-1, 1]) { b.ball(sk, .125 * s, -.01, .01, .04, .07, .05); b.ball('#fff', .05 * s, .015, -.113, .052, .058, .03); b.ball('#1b1512', .049 * s, .012, -.126, .028, .036, .02); b.box(hair, .052 * s, .062, -.12, .055, .012, .02, 0, 0, -.16 * s); }
      b.box('#a8483f', 0, -.079, -.116, .045, .013, .02); for (const s of [-1, 1]) b.box('#a8483f', .029 * s, -.073, -.112, .022, .012, .02, 0, 0, .5 * s);
      b.add(G.ball, hair, 0, .02, .035, .275, .29, .26, 0, 0, 0, 0);
      if (girl) { b.ball(hair, -.11, -.04, .02, .07, .2, .12); b.ball(hair, .11, -.04, .02, .07, .2, .12); }
      const hc = bc; b.add(G.dome, hc, 0, .045, .01, .325, .32, .37, -.06, 0, 0, 0); b.add(G.torus, '#fff', 0, .04, .01, .3, .345, .3, Math.PI / 2 - .06, 0, 0, 0);
      for (let i = -1; i <= 1; i++) b.add(G.cap, '#1b1c20', i * .075, .175 - Math.abs(i) * .02, 0, .022, .08, .02, Math.PI / 2, 0, 0, 0);
      b.box(hc, 0, .058, -.19, .2, .018, .09, 0, .15); for (const s of [-1, 1]) b.box('#1b1c20', .127 * s, -.05, -.02, .008, .15, .02, 0, -.25);
    }, MAT.matte));
    if (girl) { this.tail = new THREE.Group(); this.tail.position.set(0, .0, .14); this.head.add(this.tail); this.tail.add(build(b => { b.ball('#e2342d', 0, 0, 0, .07); b.add(G.cap, hair, 0, -.13, .04, .09, .13, .08, -.25, 0, 0, 0); b.add(G.cone, hair, 0, -.29, .085, .08, .12, .07, Math.PI - .25, 0, 0, 0); })); }
    // --- limbs
    const mk = (cu, cl, cj, re, ru, rl) => { const L = { up: bone(cu, ru, ru * .85), lo: bone(cl, ru * .85, rl), mid: joint(cj, ru * .88), e: V(), k: V() }; L.end = re; this.body.add(L.up, L.lo, L.mid, L.end); return L; };
    const shoeM = () => build(b => { b.add(G.cap, shoe, 0, -.01, -.045, .085, .09, .075, Math.PI / 2, 0, 0, 0); b.box('#fff', 0, -.045, -.045, .09, .02, .24); });
    const short = !girl;
    this.legs = [-1, 1].map(s => { const L = mk(pants, short ? sk : pants, short ? pants : pants, shoeM(), .078, .05); if (short) L.sock = 0; L.s = s; return L; });
    this.arms = [-1, 1].map(s => { const L = mk(sleeve, girl ? sleeve : sk, sleeve, joint(sk, .045), .056, .038); L.s = s; return L; });
    this.phase = 0; this.pose = { sup: 0, noh: 0, whip: 0, table: 0, stand: 0, thr: [9, 9] }; this.whipA = 0;
    this.pedal = 0; this.steer = 0; this.update(0, { v: 0 });
  }
  setPapers(n) { this.papers.forEach((p, i) => p.visible = i < n); }
  throwArm(side) { this.pose.thr[side < 0 ? 0 : 1] = 0; }
  update(dt, { v = 0, pedalling = false, steer = 0, trick = null, air = false, fp = false, idle = false, t = 0 }) {
    const P = this.pose; for (const k of ['sup', 'noh', 'table']) P[k] = damp(P[k], trick === k ? 1 : 0, 9, dt);
    if (trick === 'whip') { this.whipA += dt * 8.6; } else { const f = Math.ceil(this.whipA / 6.2832 - .02) * 6.2832; this.whipA = Math.min(f, this.whipA + dt * 9); if (this.whipA >= f - .001) this.whipA = 0; }
    const wh = this.whipA > 0 ? 1 : 0; P.whip = damp(P.whip, wh, 12, dt);
    P.stand = damp(P.stand, (pedalling && v > 11) || air ? 1 : 0, 6, dt);
    if (pedalling) this.phase -= v * dt * 1.15; this.wf.rotation.x -= v * dt / .3; this.wr.rotation.x -= v * dt / .3; this.steer = damp(this.steer, steer, 10, dt);
    this.fork.rotation.y = -this.steer * .35; this.crank.rotation.x = this.phase;
    // tailwhip: swing the bike round the steering column
    const px = 0, pz = -.29, a = this.whipA; this.bike.rotation.y = a; this.bike.position.set(px - (px * Math.cos(a) + pz * Math.sin(a)), -.8, pz - (-px * Math.sin(a) + pz * Math.cos(a)));
    if (a) this.fork.rotation.y -= a;
    this.bike.rotation.z = P.table * 1.15; if (P.table > .01) this.bike.position.x += P.table * .35;
    const bob = Math.sin(this.phase * 2) * .012 * (pedalling ? 1 : 0), hip = V(this.steer * .03 + (P.stand && pedalling ? Math.sin(this.phase) * .05 * P.stand : 0), .85 + bob + P.stand * .1 + P.sup * .22 + P.whip * .22, .2 - P.stand * .08 + P.sup * .3);
    const lean = -.42 - P.stand * .16 - P.sup * .85 + P.noh * .35 + (idle ? .16 : 0) + (fp ? .12 : 0);
    this.torso.position.copy(hip); this.torso.rotation.set(lean, 0, -this.steer * .12); this.head.rotation.x = -lean * .82 + (idle ? .02 : 0); this.head.rotation.y = -this.steer * .3 + (idle ? Math.sin(t * .7) * .35 - .2 : 0);
    this.head.visible = !fp; this.torso.visible = !fp;
    if (this.tail) { this.tail.rotation.x = damp(this.tail.rotation.x, -clamp(v * .06, .12, 1) - (air ? .5 : 0), 5, dt); this.tail.rotation.z = Math.sin(t * 9) * .07 * Math.min(1, v / 6); }
    this.torso.updateMatrix(); this.fork.updateMatrix(); this.bike.updateMatrix();
    for (const L of this.legs) {
      const s = L.s, hp = V(.085 * s, -.0, 0).applyMatrix4(this.torso.matrix), c = Math.cos(this.phase), sn = Math.sin(this.phase);
      const ped = V(.125 * s, .32 - .16 * s * c + .065, .05 - .16 * s * sn); // pedal in bike space
      if (P.table > .01) ped.applyMatrix4(this.bike.matrix).add(V(0, .8, 0));
      if (idle && s < 0) ped.set(-.25, .06, .02);
      ped.lerp(V(.1 * s, .98, 1.02), P.sup); ped.lerp(V(.16 * s, .62, .22), P.whip);
      limb(L, hp, ped, .425, V(s * .22, .2, -1)); L.end.rotation.set(P.sup * 1.3, idle && s < 0 ? .3 : 0, 0);
    }
    this.arms.forEach((L, i) => {
      const s = L.s, sh = V(.165 * s, .43, 0).applyMatrix4(this.torso.matrix);
      const g = V(.275 * s, .325, .03).applyMatrix4(this.fork.matrix); if (P.table > .01) g.applyMatrix4(this.bike.matrix).add(V(0, .8, 0)); else if (a) { g.set(.275 * s, 1.045, -.26); }
      g.lerp(V(.62 * s, 1.62, .02), P.noh);
      P.thr[i] += dt; const T = P.thr[i]; if (T < .42) { const u = T / .42, w = Math.sin(Math.min(1, u * 1.15) * Math.PI), ang = -1.1 + u * 3.2; g.lerp(V(s * (.35 + .28 * Math.sin(ang)), 1.3 + .22 * Math.cos(ang), .05 - .3 * Math.sin(ang)), clamp(w * 1.5, 0, 1)); }
      limb(L, sh, g, .285, V(s * .8, -.7, .35));
    });
  }
}

export function neighbour(rand, kind) {
  const pick = a => a[Math.floor(rand() * a.length)], sk = pick(SKINS), g = new THREE.Group(), robe = kind !== 'mow' && rand() < .5;
  const top = robe ? pick(['#b0415d', '#4d6fb3', '#7b5aa6']) : pick(['#f4f4f4', '#d9603b', '#4a8f8c', '#e0b23c']), leg = robe ? '#d9d4e8' : pick(['#3d4a63', '#6c5a44', '#50555c']), hair = pick(['#e6e3dd', '#8f8b86', '#6b3b1f', '#d8a24a']);
  const torso = build(b => {
    b.add(G.cap, top, 0, 1.12, 0, .46, .33, .34, 0, 0, 0, .1); b.ball(robe ? top : leg, 0, .86, 0, .44, .36, .36); if (robe) { b.add(G.taper, top, 0, .72, 0, .56, .42, .46); b.add(G.torus, '#fff', 0, .98, 0, .45, .36, .7, Math.PI / 2, 0, 0); } b.cyl(sk, 0, 1.5, 0, .13, .14);
    b.add(G.ball, sk, 0, 1.68, 0, .29, .33, .3); b.ball(sk, 0, 1.65, -.16, .07, .06, .07); for (const s of [-1, 1]) { b.ball('#fff', .062 * s, 1.71, -.13, .065, .06, .04); b.ball('#1b1512', .058 * s, 1.705, -.15, .032); b.box('#3a2618', .066 * s, 1.765, -.145, .09, .024, .03, 0, 0, .42 * s); }
    b.ball('#5b1d18', 0, 1.575, -.135, .1, .06, .04);
    if (rand() < .4) { for (let i = 0; i < 9; i++) b.cyl(pick(['#e98fb0', '#8fc3e9']), Math.sin(i * .7) * .13, 1.8 + Math.cos(i * 1.3) * .04, Math.cos(i * .7) * .12, .075, .1, .075, 0, 0, Math.PI / 2); } else b.add(G.ball, hair, 0, 1.73, .04, .33, .27, .3);
  });
  g.add(torso); const L = [];
  for (const s of [-1, 1]) { const p = new THREE.Group(); p.position.set(.12 * s, .82, 0); p.add(build(b => { b.cyl(robe ? sk : leg, 0, -.36, 0, .15, .74); b.add(G.cap, robe ? '#f29ab8' : '#33251b', 0, -.76, -.06, .12, .1, .1, Math.PI / 2, 0, 0); })); g.add(p); L.push(p); }
  const A = []; for (const s of [-1, 1]) {
    const p = new THREE.Group(); p.position.set(.25 * s, 1.36, 0); p.add(build(b => {
      b.cyl(top, 0, -.16, 0, .13, .36); b.cyl(sk, 0, -.43, 0, .09, .28); b.ball(sk, 0, -.59, 0, .11);
      if (s > 0 && kind !== 'mow') { if (rand() < .5) { b.cyl('#b98a55', 0, -.6, -.3, .035, 1.2, .035, Math.PI / 2); for (let i = -3; i <= 3; i++) b.box('#c33c2e', i * .06, -.64, -.92, .02, .14, .02); b.box('#c33c2e', 0, -.58, -.9, .42, .03, .03); } else { b.cyl('#d9ab72', 0, -.6, -.2, .09, .4, .09, Math.PI / 2); b.cyl('#a87a45', 0, -.6, -.2, .035, .58, .035, Math.PI / 2); } }
    })); g.add(p); A.push(p);
  }
  g.anim = (ph, run) => { const a = run ? .95 : 0; L[0].rotation.x = Math.sin(ph) * a; L[1].rotation.x = -Math.sin(ph) * a; if (kind === 'mow') { A[0].rotation.x = A[1].rotation.x = 1.0; } else { A[1].rotation.x = 2.5 + Math.sin(ph * 1.6) * .4; A[0].rotation.x = run ? Math.sin(ph) * .9 : 2.2 + Math.sin(ph * 1.6 + 2) * .3; } torso.position.y = run ? Math.abs(Math.sin(ph)) * .05 : 0; torso.rotation.x = run ? -.12 : 0; };
  return g;
}
export function kid(rand) { // skateboarder
  const g = new THREE.Group(), c = ['#7a4bd0', '#1f9bd1', '#ef6a3a'][Math.floor(rand() * 3)], sk = SKINS[Math.floor(rand() * 4)];
  g.add(build(b => { b.box('#c98d4b', 0, .13, 0, .24, .03, .85); for (const z of [-.28, .28]) for (const x of [-.09, .09]) b.cyl('#fff', x, .06, z, .08, .05, .08, 0, 0, Math.PI / 2); for (const z of [-.2, .2]) { b.cyl('#3b4559', 0, .45, z * .8, .13, .62, .13, z * .5); b.ball('#fff', 0, .18, z, .14, .1, .22); } b.add(G.cap, c, 0, .95, 0, .28, .24, .32); for (const s of [-1, 1]) b.cyl(c, 0, 1.05, .32 * s, .09, .5, .09, s * 1.2); b.ball(sk, 0, 1.45, 0, .26, .29, .26); b.add(G.dome, '#1b1c20', 0, 1.48, 0, .32, .3, .32); }));
  return g;
}
export function dog(rand) {
  const c = ['#8a5a33', '#d9a45c', '#4a4038', '#e9e2d5'][Math.floor(rand() * 4)], d = '#2a1d15', g = new THREE.Group();
  const body = build(b => { b.add(G.cap, c, 0, .48, .02, .27, .32, .29, Math.PI / 2, 0, 0); b.ball(c, 0, .55, -.3, .3, .34, .3); b.add(G.ball, c, 0, .74, -.45, .24, .24, .27); b.ball(c, 0, .69, -.62, .14, .12, .2); b.ball('#17110d', 0, .73, -.72, .06, .05, .05); b.box('#b3403a', 0, .64, -.6, .09, .03, .15); for (const s of [-1, 1]) { b.add(G.cone, d, .1 * s, .87, -.42, .1, .17, .06); b.ball('#fff', .06 * s, .77, -.56, .05); b.ball('#120d0a', .06 * s, .77, -.578, .032); } b.add(G.torus, '#e2342d', 0, .62, -.36, .28, .28, .5, .5); });
  g.add(body); const tail = new THREE.Group(); tail.position.set(0, .56, .32); tail.add(build(b => b.add(G.cap, c, 0, .14, .06, .07, .13, .07, .5))); g.add(tail); const L = [];
  for (const [x, z] of [[-.09, -.26], [.09, -.26], [-.09, .24], [.09, .24]]) { const p = new THREE.Group(); p.position.set(x, .4, z); p.add(build(b => { b.cyl(c, 0, -.18, 0, .085, .38); b.ball(d, 0, -.37, -.02, .1, .07, .13); })); g.add(p); L.push(p); }
  g.anim = (ph, run) => { const a = run ? 1 : 0; L[0].rotation.x = Math.sin(ph) * a; L[1].rotation.x = Math.sin(ph + .6) * a; L[2].rotation.x = Math.sin(ph + 3) * a; L[3].rotation.x = Math.sin(ph + 3.6) * a; body.rotation.x = Math.sin(ph) * .1 * a; tail.rotation.z = Math.sin(ph * 1.4) * .6; };
  return g;
}
const profile = (pts, w, bevel) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))), g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 }); g.translate(0, 0, -(w - bevel * 2) / 2); g.rotateY(Math.PI / 2); return g; };
const CAR = {
  sedan: { body: profile([[-2, .34], [2, .34], [2.02, .62], [1.85, .8], [.95, .9], [-1.35, .92], [-1.98, .84]], 1.72, .08), glass: profile([[-1.3, .9], [.92, .88], [.25, 1.36], [-.85, 1.36]], 1.5, .06), roof: [-.28, 1.41, 1.05, 1.34], l: 2.1 },
  wagon: { body: profile([[-2.1, .36], [2, .36], [2.02, .7], [1.85, .88], [1, .98], [-2.1, 1]], 1.76, .08), glass: profile([[-2.02, .98], [1, .96], [.35, 1.5], [-1.85, 1.5]], 1.56, .06), roof: [-.72, 1.55, 2.1, 1.42], l: 2.15 },
  van: { body: profile([[-2.5, .4], [2.2, .4], [2.25, .95], [1.9, 1.15], [1.35, 2.1], [-2.5, 2.1]], 1.86, .1), glass: profile([[1.0, 1.25], [1.92, 1.22], [1.42, 2.0], [1.0, 2.0]], 1.9, .04), roof: null, l: 2.5 }
};
export function car(kind, col) {
  const C = CAR[kind], m = build(b => {
    b.add(C.body, col, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0); b.add(C.glass, '#1c2733', 0, 0, 0, 1, 1, 1, 0, 0, 0, 0); if (C.roof) b.box(col, 0, C.roof[1], -C.roof[0], C.roof[3], .07, C.roof[2]);
    const f = kind === 'van' ? -2.32 : -2.08, r = kind === 'van' ? 2.58 : kind === 'wagon' ? 2.17 : 2.06;
    b.box('#2b2d31', 0, .42, f + .02, 1.7, .16, .1); b.box('#2b2d31', 0, .42, r - .02, 1.7, .16, .1);
    for (const s of [-1, 1]) { b.add(G.ball, '#fffbe8', .62 * s, .66, f + .03, .34, .2, .12, 0, 0, 0, 0); b.box('#e02a20', .68 * s, .74, r - .01, .26, .14, .06); b.box(col, .93 * s, 1, -.75, .14, .11, .1); for (const z of [-1.3, 1.3]) { b.cyl('#17181b', .76 * s, .32, z, .64, .22, .64, 0, 0, Math.PI / 2); b.cyl('#c7cace', .8 * s, .32, z, .36, .17, .36, 0, 0, Math.PI / 2); } }
    b.box('#f4f4f4', 0, .56, r + .005, .4, .14, .03); if (kind === 'van') { b.box('#fff', .945, 1.35, .7, .02, .5, 2.4); b.box('#fff', -.945, 1.35, .7, .02, .5, 2.4); }
  }, MAT.gloss); m.len = C.l; return m;
}
