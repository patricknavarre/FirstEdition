// kit.js: shared building blocks. Everything in the world is made from coloured primitives merged into chunks.
import * as THREE from 'three';
export { THREE };

export function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

const flat = g => { const n = g.index ? g.toNonIndexed() : g; return n; };
const mkBlob = detail => {
  const g = flat(new THREE.IcosahedronGeometry(1, detail)), N = g.attributes.normal, p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = 1 + .13 * Math.sin(v.x * 5.1 + 1) * Math.sin(v.y * 4.3 + 2) + .09 * Math.sin(v.z * 7.7);
    p.setXYZ(i, v.x * n, v.y * n, v.z * n); v.multiplyScalar(1.15 - n * .15); v.x += .28 * Math.sin(v.y * 7 + v.z * 5); v.y += .22 * Math.sin(v.x * 8); v.normalize(); N.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}, blob = mkBlob(2), blobLo = mkBlob(1);
const prism = (() => { // gable roof: unit wide (x), unit tall (y), unit deep (z), ridge along x
  const s = new THREE.Shape([new THREE.Vector2(-.5, 0), new THREE.Vector2(.5, 0), new THREE.Vector2(0, 1)]);
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -.5); g.rotateY(Math.PI / 2); return flat(g);
})();
export const G = {
  box: flat(new THREE.BoxGeometry(1, 1, 1)),
  cyl: flat(new THREE.CylinderGeometry(.5, .5, 1, 14)),
  cone: flat(new THREE.CylinderGeometry(.02, .5, 1, 12)),
  taper: flat(new THREE.CylinderGeometry(.36, .5, 1, 14)),
  ball: flat(new THREE.SphereGeometry(.5, 16, 12)),
  cap: flat(new THREE.CapsuleGeometry(.5, 1, 5, 12)),
  dome: flat(new THREE.SphereGeometry(.5, 16, 8, 0, 6.2832, 0, 1.65)),
  torus: flat(new THREE.TorusGeometry(.5, .07, 8, 24)),
  blob, blobLo, prism
};

const _m = new THREE.Matrix4(), _l = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _c = new THREE.Color();
export class Builder {
  constructor() { this.P = []; this.N = []; this.C = []; this.base = new THREE.Matrix4(); }
  at(m) { this.base.copy(m); return this; }
  // geo, colour, position, scale, rotation; shade darkens the foot of the piece so shapes sit on the ground
  add(geo, col, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, shade = .14) {
    _l.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
    _m.multiplyMatrices(this.base, _l); _n.getNormalMatrix(_m); _c.set(col);
    const p = geo.attributes.position, n = geo.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const k = 1 - shade * clamp(.5 - p.getY(i), 0, 1);
      _v.fromBufferAttribute(p, i).applyMatrix4(_m); this.P.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(n, i).applyMatrix3(_n).normalize(); this.N.push(_v.x, _v.y, _v.z);
      this.C.push(_c.r * k, _c.g * k, _c.b * k);
    }
    return this;
  }
  box(c, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) { return this.add(G.box, c, x, y, z, w, h, d, rx, ry, rz); }
  cyl(c, x, y, z, w, h, d = w, rx = 0, ry = 0, rz = 0) { return this.add(G.cyl, c, x, y, z, w, h, d, rx, ry, rz); }
  ball(c, x, y, z, w, h = w, d = w) { return this.add(G.ball, c, x, y, z, w, h, d); }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    return g;
  }
  mesh(mat = MAT.matte, cast = true) { const m = new THREE.Mesh(this.geometry(), mat); m.castShadow = cast; m.receiveShadow = true; return m; }
}

export const MAT = {
  matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88 }),
  gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .28, metalness: .15 }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  decal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
};
export const build = (fn, mat, cast) => { const b = new Builder(); fn(b); return b.mesh(mat, cast); };

export function textSprite(text, { bg = '#fff', fg = '#16181d', size = 44, tail = true } = {}) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), f = `700 ${size}px "Barlow Condensed",Arial Narrow,sans-serif`;
  x.font = f; const w = Math.ceil(x.measureText(text).width) + 44; c.width = w; c.height = 92;
  x.font = f; x.fillStyle = bg; x.beginPath(); x.roundRect(2, 2, w - 4, 66, 18); x.fill();
  if (tail) { x.beginPath(); x.moveTo(w / 2 - 14, 66); x.lineTo(w / 2 + 14, 66); x.lineTo(w / 2, 90); x.fill(); }
  x.fillStyle = fg; x.textBaseline = 'middle'; x.fillText(text, 22, 37);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, fog: false, depthWrite: false })); s.scale.set(w / 92 * .85, .85, 1); return s;
}
