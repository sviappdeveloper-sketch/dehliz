// Dehliz — gerçek dokulu (Poly Haven / ambientCG, CC0) yordamsal silahlar ve yaratıklar
// Silahlar: uzun eksen +Y, kabza başlangıçta (normWeapon ile aynı düzen). Yaratıklar: makeCreature ile aynı parça adları.
import * as THREE from 'three';
import { TEX } from './cave.js';

const cache = {};
function tex(key, rx = 1, ry = rx) {
  const k = key + rx + 'x' + ry; if (cache[k]) return cache[k];
  const t = TEX[key]; if (!t) return null;
  const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(rx, ry); c.needsUpdate = true; return (cache[k] = c);
}
const std = (o) => new THREE.MeshStandardMaterial(o);
const wood = (rx = 1, ry = 3, color = 0xc8b8a4) => std({ color, map: tex('woodCol', rx, ry), normalMap: tex('woodNor', rx, ry), roughness: 0.72, metalness: 0 });
const bark = (rx = 1, ry = 4) => std({ color: 0xc9b9a6, map: tex('barkCol', rx, ry), normalMap: tex('barkNor', rx, ry), normalScale: new THREE.Vector2(1.4, 1.4), roughness: 0.9 });
const steel = (r = 1) => std({ color: 0xc4c8cc, map: tex('metalCol', r), normalMap: tex('metalNor', r), roughness: 0.32, metalness: 0.85 });
const iron = (r = 1) => std({ color: 0x9a8f86, map: tex('rustCol', r), roughness: 0.6, metalness: 0.6 });
const leather = () => std({ color: 0x3b2618, map: tex('woodCol', 2, 6), roughness: 0.85, metalness: 0 });
let glowT;
function glowSprite(color, size) {
  if (!glowT) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); glowT = new THREE.CanvasTexture(c); }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar(size); return s;
}
// ufak gürültü: köşe noktalarını hafifçe oynatır (doğal görünüm)
function jitter(geo, amt, seed = 1) {
  const p = geo.attributes.position; let s = seed * 9301;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280 - 0.5; };
  const key = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let d = key.get(k); if (!d) { d = [rnd() * amt, rnd() * amt, rnd() * amt]; key.set(k, d); }
    p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]);
  }
  geo.computeVertexNormals(); return geo;
}
const shadow = (g) => { g.traverse(o => { if (o.isMesh) { o.castShadow = true; } }); return g; };

// ---------------------------------------------------------------- silahlar
function makeAxe() {
  const g = new THREE.Group(); g.name = '2H_Axe';
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.024, 1.04, 10), wood(1, 4)); shaft.position.y = 0.33; g.add(shaft);
  for (let i = 0; i < 2; i++) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.16, 10), leather()); w.position.y = i ? 0.33 : 0.02; g.add(w); }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.05, 10), iron()); cap.position.y = -0.18; g.add(cap);
  // balta ağzı: hilal biçimli çelik
  const sh = new THREE.Shape(); sh.moveTo(0.02, 0.05); sh.lineTo(0.11, 0.06); sh.quadraticCurveTo(0.17, 0.13, 0.25, 0.17); sh.quadraticCurveTo(0.29, 0.0, 0.25, -0.17); sh.quadraticCurveTo(0.17, -0.12, 0.11, -0.06); sh.lineTo(0.02, -0.05); sh.lineTo(0.02, 0.05);
  const blade = new THREE.ExtrudeGeometry(sh, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.008, bevelSegments: 2, curveSegments: 10 }); blade.translate(0, 0, -0.011);
  const headY = 0.76;
  const b = new THREE.Mesh(blade, steel(2)); b.position.y = headY; g.add(b);
  const spike = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.13, 6), iron()); spike.rotation.z = Math.PI / 2; spike.position.set(-0.08, headY, 0); g.add(spike);
  const socket = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.13, 0.05), iron()); socket.position.y = headY; g.add(socket);
  return shadow(g);
}
function makeCrossbow() {
  const g = new THREE.Group(); g.name = '1H_Crossbow';
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.6, 0.055), wood(1, 3)); stock.position.y = 0.0; g.add(stock);
  const butt = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.085), wood(1, 1)); butt.position.set(0, -0.26, -0.015); g.add(butt);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.44, 0.012), iron()); rail.position.set(0, 0.06, 0.033); g.add(rail);
  // yay: çelik kollar (kıvrık tüp)
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.27, 0.22, -0.04), new THREE.Vector3(0, 0.33, 0.02), new THREE.Vector3(0.27, 0.22, -0.04));
  const limbs = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.011, 6), steel(1)); g.add(limbs);
  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.54, 4), std({ color: 0xd8cdb0, roughness: 0.9 })); string.rotation.z = Math.PI / 2; string.position.set(0, 0.17, 0.0); g.add(string);
  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.07), iron()); clamp.position.y = 0.29; g.add(clamp);
  const trig = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.07, 0.012), iron()); trig.position.set(0, -0.08, -0.04); trig.rotation.x = 0.4; g.add(trig);
  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.34, 5), wood(1, 1, 0xc8a27a)); bolt.position.set(0, 0.16, 0.042); g.add(bolt);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.04, 4), steel()); tip.position.set(0, 0.345, 0.042); g.add(tip);
  return shadow(g);
}
function makeStaff(kind) {
  const fire = kind === 'fire';
  const g = new THREE.Group(); g.name = fire ? '2H_Staff' : '1H_Wand';
  const L = fire ? 1.55 : 0.42, r = fire ? 0.024 : 0.011, y0 = -L * 0.18;
  const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector3(Math.sin(t * 7) * r * 0.35, y0 + t * L, Math.cos(t * 5) * r * 0.3)); }
  const path = new THREE.CatmullRomCurve3(pts);
  const shaftG = jitter(new THREE.TubeGeometry(path, fire ? 40 : 16, r, 8), r * 0.25, fire ? 3 : 7);
  const shaft = new THREE.Mesh(shaftG, fire ? bark(1, 6) : wood(1, 2, 0xd9c7a8)); g.add(shaft);
  const top = y0 + L;
  // taşı tutan pençe dalları
  const claws = fire ? 4 : 3;
  for (let i = 0; i < claws; i++) {
    const a = (i / claws) * Math.PI * 2, R = fire ? 0.055 : 0.02, H = fire ? 0.16 : 0.05;
    const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, top - H * 0.4, 0), new THREE.Vector3(Math.cos(a) * R * 1.6, top + H * 0.3, Math.sin(a) * R * 1.6), new THREE.Vector3(Math.cos(a) * R * 0.5, top + H, Math.sin(a) * R * 0.5));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 8, fire ? 0.008 : 0.004, 5), fire ? bark(1, 1) : iron()));
  }
  const color = fire ? 0xff7a1a : 0x8fe6ff;
  const gem = new THREE.Mesh(jitter(new THREE.OctahedronGeometry(fire ? 0.06 : 0.026, 0), fire ? 0.01 : 0.004, 5), std({ color, emissive: color, emissiveIntensity: fire ? 1.6 : 1.3, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.92 }));
  gem.scale.set(1, 1.5, 1); gem.position.y = top + (fire ? 0.08 : 0.025); g.add(gem);
  const halo = glowSprite(color, fire ? 0.42 : 0.16); halo.position.copy(gem.position); g.add(halo);
  if (!fire) { const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.4, r * 1.4, 0.02, 8), iron()); band.position.y = y0 + L * 0.3; g.add(band); }
  return shadow(g);
}
export function buildRealWeapons(A) {
  if (!TEX.woodCol) return;
  const axe = makeAxe(), xb = makeCrossbow(), st = makeStaff('fire'), wd = makeStaff('ice');
  A.weapons['2H_Axe'] = axe; A.weapons['1H_Axe'] = axe; A.weapons['1H_Crossbow'] = xb; A.weapons['2H_Crossbow'] = xb; A.weapons['2H_Staff'] = st; A.weapons['1H_Wand'] = wd;
}

// ---------------------------------------------------------------- yaratıklar
function hairTex(base, spots) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { const v = Math.random(); x.strokeStyle = `rgba(${v > 0.5 ? '210,180,140' : '0,0,0'},${0.05 + Math.random() * 0.12})`; const px = Math.random() * 256, py = Math.random() * 256, a = Math.random() * 6.28; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * 6, py + Math.sin(a) * 6); x.stroke(); }
  if (spots) { x.fillStyle = spots; for (let i = 0; i < 5; i++) { x.beginPath(); x.ellipse(128, 40 + i * 42, 30 - i * 3, 9, 0, 0, 6.28); x.fill(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
let spiderMats;
export function realSpider(g, parts, tint) {
  if (!spiderMats) spiderMats = {
    body: std({ color: 0xffffff, map: hairTex('#2a1d14'), normalMap: tex('rockNor', 2), normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.78 }),
    abd: std({ color: 0xffffff, map: hairTex('#231710', 'rgba(150,52,24,.85)'), normalMap: tex('rockNor', 2), normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.7 }),
    leg: std({ color: 0xffffff, map: hairTex('#20160f'), roughness: 0.75 }),
    eye: std({ color: 0x050505, roughness: 0.05, metalness: 0.3 }), fang: std({ color: 0x2a0d06, roughness: 0.35 }),
  };
  const M = spiderMats; const tm = tint ? (m) => { const c = m.clone(); c.color = new THREE.Color(tint).lerp(new THREE.Color(0xffffff), 0.55); return c; } : (m) => m;
  const abd = new THREE.Mesh(jitter(new THREE.SphereGeometry(0.4, 22, 16), 0.012, 2), tm(M.abd)); abd.scale.set(0.95, 0.8, 1.25); abd.position.set(0, 0.52, -0.42); abd.rotation.x = -0.25; g.add(abd);
  const ceph = new THREE.Mesh(jitter(new THREE.SphereGeometry(0.24, 18, 14), 0.008, 4), tm(M.body)); ceph.scale.set(1, 0.62, 1.2); ceph.position.set(0, 0.46, 0.06); g.add(ceph);
  const pedicel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.14, 8), M.leg); pedicel.rotation.x = Math.PI / 2; pedicel.position.set(0, 0.47, -0.14); g.add(pedicel);
  // 8 göz: iki sıra parlak siyah
  [[-0.05, 0.08, 0.035], [0.05, 0.08, 0.035], [-0.11, 0.06, 0.022], [0.11, 0.06, 0.022], [-0.035, 0.12, 0.02], [0.035, 0.12, 0.02], [-0.09, 0.11, 0.016], [0.09, 0.11, 0.016]].forEach(([x, y, r]) => { const e = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), M.eye); e.position.set(x, 0.46 + y * 0.6, 0.3); ceph.parent.add(e); });
  for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.16, 7), M.fang); f.position.set(s * 0.045, 0.37, 0.32); f.rotation.x = Math.PI * 0.85; g.add(f);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.012, 0.18, 6), M.leg); p.position.set(s * 0.1, 0.4, 0.34); p.rotation.x = 1.1; g.add(p); }
  // bacaklar: kalça yukarı kalkık, diz yüksek, uç yere iner
  const segG = (l, r0, r1) => { const geo = new THREE.CylinderGeometry(r1, r0, l, 7); geo.translate(0, l / 2, 0); return geo; };
  const fem = segG(0.5, 0.03, 0.024), tib = segG(0.6, 0.022, 0.012);
  parts.legs = [];
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.15, 0.46, 0.16 - i * 0.09); g.add(hip);
    const up = new THREE.Mesh(fem, M.leg); up.rotation.z = -s * 0.75; hip.add(up);
    const knee = new THREE.Group(); knee.position.y = 0.5; up.add(knee);
    const jt = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), M.leg); knee.add(jt);
    const lo = new THREE.Mesh(tib, M.leg); lo.rotation.z = -s * 1.95; knee.add(lo);
    hip.userData.base = (0.75 - i * 0.42) * s; hip.rotation.y = hip.userData.base; parts.legs.push({ hip, i, s });
  }
}
export function realSlime(g, parts, tint) {
  const col = new THREE.Color(tint || 0x3b4a1c);
  const gel = std({ color: col, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.55, emissive: col.clone().multiplyScalar(0.06), normalMap: tex('groundNor', 1), normalScale: new THREE.Vector2(0.5, 0.5), depthWrite: false });
  const geo = new THREE.IcosahedronGeometry(0.55, 4); const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const n = 1 + Math.sin(x * 9 + z * 4) * 0.035 + Math.sin(y * 11 + x * 3) * 0.03 + (y < -0.25 ? (y + 0.25) * 0.5 : 0); p.setXYZ(i, x * n, y < -0.32 ? -0.32 + (y + 0.32) * 0.15 : y, z * n); }
  geo.computeVertexNormals();
  const body = new THREE.Mesh(geo, gel); body.position.y = 0.42; body.scale.set(1, 0.8, 1); body.renderOrder = 2; g.add(body); parts.body = body;
  // içinde yutulmuş kemikler ve kabarcıklar
  const bone = std({ color: 0xcfc2a0, roughness: 0.7 });
  const skull = new THREE.Mesh(jitter(new THREE.SphereGeometry(0.11, 12, 10), 0.008, 3), bone); skull.scale.set(1, 0.9, 1.15); skull.position.set(0.12, -0.05, 0.05); body.add(skull);
  for (const [x, y, z, rz] of [[-0.18, -0.12, -0.05, 0.6], [0.05, -0.18, -0.15, -0.9]]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.26, 6), bone); b.position.set(x, y, z); b.rotation.z = rz; body.add(b); }
  const bub = std({ color: 0xe8ffd0, roughness: 0.05, transparent: true, opacity: 0.35, depthWrite: false });
  for (let i = 0; i < 9; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.015 + Math.random() * 0.03, 8, 6), bub); s.position.set((Math.random() - 0.5) * 0.6, (Math.random() - 0.3) * 0.5, (Math.random() - 0.5) * 0.6); body.add(s); }
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), std({ color: col.clone().multiplyScalar(0.4), emissive: col, emissiveIntensity: 0.5 })); core.position.set(-0.05, 0.08, -0.02); body.add(core);
}
export function realGhost(g, parts, tint) {
  const col = new THREE.Color(tint || 0x7d8794);
  const cloth = std({ color: col, roughness: 0.95, transparent: true, opacity: 0.3, side: THREE.DoubleSide, emissive: new THREE.Color(0x26324a), emissiveIntensity: 0.4, depthWrite: false, normalMap: tex('woodNor', 2, 2), normalScale: new THREE.Vector2(0.6, 0.6) });
  // yırtık kefen: alt kenar dişli, yüzey dalgalı
  const pts = []; for (let i = 0; i <= 18; i++) { const t = i / 18; pts.push(new THREE.Vector2(Math.max(0.02, Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5) * 0.42 * (1 + t * 0.25)), 1.25 - t * 1.4)); }
  const geo = new THREE.LatheGeometry(pts, 28); const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const a = Math.atan2(z, x); const w = Math.sin(a * 5 + y * 6) * 0.04 * (1.3 - y); let ny = y; if (y < -0.05) ny = y + (Math.sin(a * 11) * 0.5 + 0.5) * 0.18 + Math.sin(a * 23) * 0.05; p.setXYZ(i, x * (1 + w), ny, z * (1 + w)); }
  geo.computeVertexNormals();
  const body = new THREE.Mesh(geo, cloth); body.position.y = 0.2; body.renderOrder = 2; g.add(body); parts.body = body;
  // başlığın içinde kafatası
  const bone = std({ color: 0xb8b0a0, roughness: 0.8, normalMap: tex('rockNor', 1), normalScale: new THREE.Vector2(0.4, 0.4) });
  const skull = new THREE.Mesh(jitter(new THREE.SphereGeometry(0.15, 16, 12), 0.006, 9), bone); skull.scale.set(0.85, 0.95, 0.95); skull.position.set(0, 0.96, 0.03); body.add(skull);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.05, 0.1), bone); jaw.position.set(0, 0.83, 0.09); body.add(jaw);
  const hole = std({ color: 0x000000, roughness: 1 });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), hole); e.position.set(s * 0.05, 0.98, 0.15); body.add(e); const gl = glowSprite(0x8ab4ff, 0.08); gl.position.set(s * 0.05, 0.98, 0.17); body.add(gl); }
  // kemik eller, yırtık yenler
  const sleeve = jitter(new THREE.CylinderGeometry(0.05, 0.11, 0.5, 10, 3, true), 0.03, 4); sleeve.translate(0, -0.2, 0);
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * 0.42, 0.5, 0.12); body.add(arm); parts['arm' + s] = arm;
    const sl = new THREE.Mesh(sleeve, cloth); sl.rotation.z = s * 0.5; sl.rotation.x = -0.6; arm.add(sl);
    for (let f = 0; f < 3; f++) { const fg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.005, 0.12, 4), bone); fg.position.set(s * (0.12 + f * 0.02), -0.4, 0.22 + f * 0.02); fg.rotation.x = -0.9; arm.add(fg); }
  }
  const aura = glowSprite(0x6f8cff, 1.6); aura.position.y = 0.9; aura.material.opacity = 0.25; body.add(aura);
}
export function realWorm(g, parts, tint) {
  const flesh = std({ color: tint || 0x7a6656, map: tex('groundCol', 1, 1), normalMap: tex('rockNor', 2, 2), normalScale: new THREE.Vector2(2, 2), roughness: 0.62 });
  const ring = std({ color: 0x4a3a30, roughness: 0.7, normalMap: tex('rockNor', 3, 1) });
  parts.seg = [];
  for (let i = 0; i < 7; i++) {
    const r = 0.44 - i * 0.04; const s = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), flesh); s.scale.z = 1.15;
    s.position.set(0, r, -i * 0.42); g.add(s); parts.seg.push(s);
    const band = new THREE.Mesh(new THREE.TorusGeometry(r * 0.96, r * 0.06, 6, 24), ring); band.position.z = -r * 0.55; s.add(band);
  }
  // ağız: dişlerle çevrili halka, içi kapkara
  const head = parts.seg[0], R = 0.44;
  const lip = new THREE.Mesh(new THREE.TorusGeometry(R * 0.62, R * 0.12, 8, 24), std({ color: 0x5a2a22, roughness: 0.5 })); lip.position.z = R * 0.95; head.add(lip);
  const throat = new THREE.Mesh(new THREE.CircleGeometry(R * 0.58, 20), std({ color: 0x0a0303, roughness: 1 })); throat.position.z = R * 0.97; head.add(throat);
  const tooth = std({ color: 0xd9ccb0, roughness: 0.4 });
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; const t = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.12, 5), tooth); t.position.set(Math.cos(a) * R * 0.56, Math.sin(a) * R * 0.56, R * 1.0); t.rotation.set(Math.sin(a) * 1.25, 0, 0); t.lookAt(new THREE.Vector3(0, 0, R * 1.4).add(t.position.clone().multiplyScalar(-0.5))); t.rotateX(Math.PI / 2); head.add(t); }
}
