// Dehliz — mağaranın dışındaki ~50 m'lik açık hava alanları: orman, harabe şehir, bataklık, kanyon, çöl, mezarlık, volkanik arazi
// Hepsi kodla, Poly Haven / ambientCG (CC0) dokularıyla kurulur; ağır sahneler InstancedMesh ile tek çizimde.
import * as THREE from 'three';
import { TEX, caveMaterial, buildHeightMesh, OUT_LEN } from './cave.js';
import { CELL } from './data.js';
import { mergeGeometries } from '../lib/BufferGeometryUtils.js';

export const THEMES = {
  forest:    { ground: 0x93a36c, sky: 0xa9c2d6, fog: 0.011, sun: 2.6, props: { tree: 26, bush: 22, grass: 160, rock: 10 } },
  darkwood:  { ground: 0x6f7c58, sky: 0x6f7f8c, fog: 0.022, sun: 1.6, props: { tree: 34, deadtree: 6, bush: 18, grass: 120, rock: 8 } },
  ruins:     { ground: 0xb9ae9c, sky: 0xbcb6aa, fog: 0.012, sun: 2.4, props: { wall: 14, column: 16, rubble: 40, deadtree: 4, grass: 70 } },
  swamp:     { ground: 0x66704c, sky: 0x8d977f, fog: 0.032, sun: 1.5, props: { deadtree: 16, water: 9, reed: 120, bush: 10 } },
  canyon:    { ground: 0xcf9a68, sky: 0xd9c2a0, fog: 0.008, sun: 2.9, props: { spire: 12, rock: 26, deadbush: 20 } },
  desert:    { ground: 0xe2c28a, sky: 0xe6d7ba, fog: 0.007, sun: 3.0, props: { rock: 16, deadbush: 24, cactus: 14, bones: 6 } },
  graveyard: { ground: 0x84857a, sky: 0x747c8a, fog: 0.03, sun: 1.3, props: { tomb: 36, deadtree: 10, fence: 1, grass: 60 } },
  volcanic:  { ground: 0x5a4a44, sky: 0x5c3a2e, fog: 0.02, sun: 1.6, props: { spire: 10, rock: 24, lava: 8 } },
};
// kademe -> giriş alanı; çıkış alanı bölüm numarasına göre değişir
const TIER_THEME = ['forest', 'darkwood', 'canyon', 'swamp', 'ruins', 'graveyard', 'ruins', 'canyon', 'desert', 'volcanic'];
const ALL = Object.keys(THEMES);
export function themesFor(tierIdx, n) {
  const a = TIER_THEME[tierIdx % TIER_THEME.length] || 'forest';
  let b = ALL[(n * 5 + 3) % ALL.length]; if (b === a) b = ALL[(n * 5 + 4) % ALL.length];
  return [a, b];
}

function rng(seed) { let a = seed | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const texr = (k, rx, ry = rx) => { const t = TEX[k]; if (!t) return null; const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(rx, ry); c.needsUpdate = true; return c; };
function jitter(geo, amt, rnd) {
  const p = geo.attributes.position, key = new Map();
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; let d = key.get(k); if (!d) { d = [(rnd() - .5) * amt, (rnd() - .5) * amt, (rnd() - .5) * amt]; key.set(k, d); } p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]); }
  geo.computeVertexNormals(); return geo;
}
const M = {};
function mats() {
  if (M.bark) return M;
  M.bark = new THREE.MeshStandardMaterial({ color: 0xb8a690, map: texr('barkCol', 1, 3), normalMap: texr('barkNor', 1, 3), roughness: 0.95 });
  M.leaf = new THREE.MeshStandardMaterial({ color: 0x4f6b2c, roughness: 0.85, normalMap: texr('groundNor', 2), normalScale: new THREE.Vector2(1.5, 1.5), flatShading: true });
  M.leafDark = new THREE.MeshStandardMaterial({ color: 0x33472a, roughness: 0.9, normalMap: texr('groundNor', 2), normalScale: new THREE.Vector2(1.5, 1.5), flatShading: true });
  M.grass = new THREE.MeshStandardMaterial({ color: 0x6f8a3a, roughness: 0.95, side: THREE.DoubleSide });
  M.reed = new THREE.MeshStandardMaterial({ color: 0x8a8a4a, roughness: 0.95, side: THREE.DoubleSide });
  M.stone = caveMaterial(0xffffff); M.stone.color.setRGB(1.9, 1.8, 1.65); M.stoneDark = caveMaterial(0xffffff); M.stoneDark.color.setRGB(1.25, 1.2, 1.12); M.sand = caveMaterial(0xe0b080); M.basalt = caveMaterial(0x4a3e3a);
  M.water = new THREE.MeshStandardMaterial({ color: 0x27331f, roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.88, normalMap: texr('groundNor', 3), normalScale: new THREE.Vector2(0.15, 0.15) });
  M.lava = new THREE.MeshStandardMaterial({ color: 0x5a1a05, emissive: 0xff5a10, emissiveIntensity: 1.4, roughness: 0.6, emissiveMap: texr('rockCol', 2) });
  M.cactus = new THREE.MeshStandardMaterial({ color: 0x5f7a3c, roughness: 0.8, normalMap: texr('woodNor', 1, 4) });
  M.bone = new THREE.MeshStandardMaterial({ color: 0xd8ccb0, roughness: 0.7 });
  M.iron = new THREE.MeshStandardMaterial({ color: 0x3a3430, roughness: 0.6, metalness: 0.6, map: texr('rustCol', 1) });
  return M;
}

// ---------------------------------------------------------- tek tek modeller (birleştirilmiş geometri)
function treeGeo(rnd, dead) {
  const parts = [], leaves = [];
  const h = 5 + rnd() * 4, r = 0.18 + rnd() * 0.12;
  const trunk = new THREE.CylinderGeometry(r * 0.6, r, h, 8, 4); trunk.translate(0, h / 2, 0); parts.push(jitter(trunk, r * 0.3, rnd));
  const nb = dead ? 5 : 3;
  for (let i = 0; i < nb; i++) {
    const bl = 1.2 + rnd() * 1.6, b = new THREE.CylinderGeometry(r * 0.18, r * 0.35, bl, 5); b.translate(0, bl / 2, 0);
    b.rotateZ(0.6 + rnd() * 0.6); b.rotateY(rnd() * 6.28); b.translate(0, h * (0.45 + rnd() * 0.45), 0); parts.push(b);
  }
  if (!dead) for (let i = 0; i < 6; i++) {
    const s = 1.1 + rnd() * 1.2, g = new THREE.IcosahedronGeometry(s, 1); jitter(g, s * 0.35, rnd);
    g.scale(1, 0.8, 1); g.translate((rnd() - .5) * 2.4, h * 0.75 + rnd() * 2.2, (rnd() - .5) * 2.4); leaves.push(g);
  }
  return [mergeGeometries(parts), leaves.length ? mergeGeometries(leaves) : null];
}
function bushGeo(rnd) { const a = []; for (let i = 0; i < 4; i++) { const s = 0.4 + rnd() * 0.45, g = new THREE.IcosahedronGeometry(s, 1); jitter(g, s * 0.4, rnd); g.translate((rnd() - .5) * 0.9, s * 0.7, (rnd() - .5) * 0.9); a.push(g); } return mergeGeometries(a); }
function grassGeo(rnd, h = 0.5) { const a = []; for (let i = 0; i < 7; i++) { const g = new THREE.ConeGeometry(0.025, h * (0.6 + rnd() * 0.8), 3, 1, true); g.translate(0, h * 0.4, 0); g.rotateZ((rnd() - .5) * 0.5); g.translate((rnd() - .5) * 0.25, 0, (rnd() - .5) * 0.25); a.push(g); } return mergeGeometries(a); }
function rockGeo(rnd, s) { const g = new THREE.DodecahedronGeometry(s, 1); jitter(g, s * 0.35, rnd); g.scale(1, 0.6 + rnd() * 0.5, 1); g.translate(0, s * 0.3, 0); return g; }
function wallGeo(rnd) {
  const L = 3 + rnd() * 4, H = 1.5 + rnd() * 3, a = [];
  const g = new THREE.BoxGeometry(L, H, 0.6, Math.ceil(L), Math.ceil(H), 1); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); if (y > 0) p.setY(i, y - Math.max(0, Math.sin(x * 1.7 + rnd()) * H * 0.35)); }
  g.computeVertexNormals(); g.translate(0, H / 2, 0); a.push(jitter(g, 0.08, rnd));
  if (rnd() < 0.5) { const arch = new THREE.TorusGeometry(1.1, 0.25, 6, 10, Math.PI); arch.translate(0, H * 0.55, 0); a.push(arch); }
  return mergeGeometries(a.map(x => x.index ? x.toNonIndexed() : x));
}
function columnGeo(rnd) {
  const h = 1.5 + rnd() * 4.5, a = [];
  const base = new THREE.BoxGeometry(1.1, 0.35, 1.1); base.translate(0, 0.17, 0); a.push(base);
  const c = new THREE.CylinderGeometry(0.36, 0.42, h, 14, 6); const p = c.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > h / 2 - 0.05) p.setY(i, y - rnd() * 0.6); } c.translate(0, 0.35 + h / 2, 0); a.push(jitter(c, 0.03, rnd));
  if (h > 4.5) { const cap = new THREE.BoxGeometry(1.0, 0.3, 1.0); cap.translate(0, 0.35 + h, 0); a.push(cap); }
  return mergeGeometries(a.map(x => x.index ? x.toNonIndexed() : x));
}
function spireGeo(rnd) { const h = 6 + rnd() * 9, g = new THREE.CylinderGeometry(0.5 + rnd(), 1.8 + rnd() * 1.6, h, 9, 8); jitter(g, 0.6, rnd); g.translate(0, h / 2 - 0.3, 0); return g; }
function tombGeo(rnd) {
  const a = []; const k = rnd();
  if (k < 0.55) { const g = new THREE.BoxGeometry(0.7, 1.0, 0.16, 2, 3, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.4) p.setX(i, p.getX(i) * 0.82); g.translate(0, 0.5, 0); a.push(g); }
  else if (k < 0.8) { const v = new THREE.BoxGeometry(0.14, 1.3, 0.14); v.translate(0, 0.65, 0); const h = new THREE.BoxGeometry(0.7, 0.14, 0.14); h.translate(0, 0.95, 0); a.push(v, h); }
  else { const g = new THREE.BoxGeometry(0.9, 0.5, 1.9); g.translate(0, 0.25, 0); a.push(g); }
  a.forEach(g => jitter(g, 0.03, rnd)); return mergeGeometries(a.map(x => x.index ? x.toNonIndexed() : x));
}
function cactusGeo(rnd) {
  const a = [], h = 1.6 + rnd() * 2; const t = new THREE.CapsuleGeometry(0.22, h, 4, 10); t.translate(0, h / 2 + 0.2, 0); a.push(t);
  for (const s of [-1, 1]) if (rnd() < 0.75) { const l = 0.6 + rnd() * 0.8, y = h * (0.35 + rnd() * 0.3); const arm = new THREE.CapsuleGeometry(0.14, l, 4, 8); arm.translate(s * 0.45, y + l / 2, 0); const j = new THREE.CapsuleGeometry(0.14, 0.32, 4, 8); j.rotateZ(Math.PI / 2); j.translate(s * 0.28, y, 0); a.push(arm, j); }
  return mergeGeometries(a.map(x => x.index ? x.toNonIndexed() : x));
}
function bonesGeo(rnd) { const a = []; const sk = new THREE.SphereGeometry(0.4, 10, 8); sk.scale(1, 0.7, 1.4); sk.translate(0, 0.25, 0); a.push(sk); for (let i = 0; i < 6; i++) { const r = new THREE.TorusGeometry(0.55, 0.05, 4, 10, Math.PI); r.rotateY(Math.PI / 2); r.translate(0, 0.05, -0.6 - i * 0.28); a.push(r); } return mergeGeometries(a.map(x => x.index ? x.toNonIndexed() : x)); }

// aynı geometriden çok kopya: InstancedMesh
function inst(group, geo, mat, list, shadow = true) {
  if (!list.length || !geo) return; const im = new THREE.InstancedMesh(geo, mat, list.length); const o = new THREE.Object3D();
  list.forEach((t, i) => { o.position.set(t[0], t[1], t[2]); o.rotation.set(0, t[3], 0); o.scale.setScalar(t[4] || 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
  im.castShadow = false; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im);
}

// bir alanın zemini ve süsleri; dönüş: çarpışma daireleri
export function buildOutdoor(field, Z, theme, parent, seed) {
  const T = THEMES[theme] || THEMES.forest; const rnd = rng(seed); mats();
  const group = new THREE.Group(); parent.add(group); Z.group = group;
  const [ax, az] = Z.a, [ux, uz] = Z.u, px = -uz, pz = ux;
  const L = Z.len, HW = Z.hw + 16;
  // zemin: alanın çevresiyle birlikte (yamaçlar görünsün)
  const xs = [ax, ax + ux * (L + 12)], zs = [az, az + uz * (L + 12)];
  const B = [Math.min(...xs) - (ux ? 0 : HW), Math.min(...zs) - (uz ? 0 : HW), Math.max(...xs) + (ux ? 0 : HW), Math.max(...zs) + (uz ? 0 : HW)];
  if (ux > 0) B[0] = ax; if (ux < 0) B[2] = ax; if (uz > 0) B[1] = az; if (uz < 0) B[3] = az;
  const groundMat = caveMaterial(T.ground);
  buildHeightMesh(field, B, 1.0, group, groundMat, {});
  const colliders = [];
  // yerleşim: alan içinde rastgele nokta; ortadaki yürüme yolu boş kalır
  const pick = (minQ, maxQ, inside = true) => {
    for (let k = 0; k < 30; k++) {
      const t = 4 + rnd() * (L - 2), q = (rnd() < 0.5 ? -1 : 1) * (minQ + rnd() * (maxQ - minQ));
      const x = ax + ux * t + px * q, z = az + uz * t + pz * q;
      const d = field.zoneSdf(Z, x, z); if (inside ? d < -0.5 : d < 6) return [x, field.height(x, z) - 0.05, z, rnd() * 6.28];
    }
    return null;
  };
  const many = (n, minQ, maxQ, inside, s0 = 1, s1 = 1) => { const a = []; for (let i = 0; i < n; i++) { const p = pick(minQ, maxQ, inside); if (p) { p.push(s0 + rnd() * (s1 - s0)); a.push(p); } } return a; };
  const P = T.props;
  if (P.tree || P.deadtree) {
    const live = theme === 'darkwood' ? M.leafDark : M.leaf;
    for (let v = 0; v < 3; v++) {
      const [tg, lg] = treeGeo(rnd, false), [dg] = treeGeo(rnd, true);
      if (P.tree) { const a = [...many(Math.ceil(P.tree * 0.55 / 3), 4.5, Z.hw + 2, true, 0.8, 1.3), ...many(Math.ceil(P.tree * 0.45 / 3), Z.hw, Z.hw + 14, false, 0.9, 1.5)]; inst(group, tg, M.bark, a); inst(group, lg, live, a); a.forEach(t => t[1] < 3 && colliders.push([t[0], t[2], 0.5 * t[4]])); }
      if (P.deadtree) { const a = many(Math.ceil(P.deadtree / 3), 4, Z.hw + 8, rnd() < 0.6, 0.8, 1.3); inst(group, dg, M.bark, a); a.forEach(t => colliders.push([t[0], t[2], 0.4 * t[4]])); }
    }
  }
  if (P.bush) inst(group, bushGeo(rnd), theme === 'swamp' || theme === 'darkwood' ? M.leafDark : M.leaf, many(P.bush, 3.5, Z.hw + 4, true, 0.7, 1.4));
  if (P.grass) inst(group, grassGeo(rnd), M.grass, many(P.grass, 0.5, Z.hw + 3, true, 0.8, 1.6), false);
  if (P.reed) inst(group, grassGeo(rnd, 1.4), M.reed, many(P.reed, 2.5, Z.hw + 2, true, 0.8, 1.4), false);
  if (P.rock) { for (let v = 0; v < 2; v++) { const a = many(Math.ceil(P.rock / 2), 3.5, Z.hw + 10, rnd() < 0.6, 0.5, 2.2); inst(group, rockGeo(rnd, 1), theme === 'volcanic' ? M.basalt : theme === 'desert' || theme === 'canyon' ? M.sand : M.stoneDark, a); a.forEach(t => t[4] > 1.2 && colliders.push([t[0], t[2], 0.9 * t[4]])); } }
  if (P.spire) { const a = many(P.spire, 6, Z.hw + 10, false, 0.8, 1.4); inst(group, spireGeo(rnd), theme === 'volcanic' ? M.basalt : M.sand, a); a.forEach(t => colliders.push([t[0], t[2], 2 * t[4]])); }
  if (P.deadbush) inst(group, treeGeo(rnd, true)[0], M.bark, many(P.deadbush, 3, Z.hw + 4, true, 0.12, 0.22));
  if (P.wall) { for (let v = 0; v < 3; v++) { const a = many(Math.ceil(P.wall / 3), 5, Z.hw + 4, true, 0.9, 1.2); inst(group, wallGeo(rnd), M.stone, a); a.forEach(t => colliders.push([t[0], t[2], 1.6])); } }
  if (P.column) { for (let v = 0; v < 2; v++) { const a = many(Math.ceil(P.column / 2), 4, Z.hw, true, 0.9, 1.1); inst(group, columnGeo(rnd), M.stone, a); a.forEach(t => colliders.push([t[0], t[2], 0.55])); } }
  if (P.rubble) inst(group, rockGeo(rnd, 0.35), M.stone, many(P.rubble, 1.5, Z.hw + 2, true, 0.5, 1.6));
  if (P.tomb) { for (let v = 0; v < 3; v++) inst(group, tombGeo(rnd), M.stoneDark, many(Math.ceil(P.tomb / 3), 3.5, Z.hw, true, 0.9, 1.2)); }
  if (P.cactus) { for (let v = 0; v < 2; v++) { const a = many(Math.ceil(P.cactus / 2), 4, Z.hw + 6, rnd() < 0.7, 0.8, 1.3); inst(group, cactusGeo(rnd), M.cactus, a); a.forEach(t => colliders.push([t[0], t[2], 0.35])); } }
  if (P.bones) inst(group, bonesGeo(rnd), M.bone, many(P.bones, 4, Z.hw, true, 1.2, 2.2));
  if (P.water || P.lava) {
    const isLava = !!P.lava, n = P.water || P.lava;
    for (let i = 0; i < n; i++) { const p = pick(4.5, Z.hw - 1, true); if (!p) continue; const r = 1.8 + rnd() * 2.8; const g = new THREE.CircleGeometry(r, 18); jitter(g, r * 0.25, rnd); const mm = new THREE.Mesh(g, isLava ? M.lava : M.water); mm.rotation.x = -Math.PI / 2; mm.position.set(p[0], p[1] + 0.12, p[2]); group.add(mm); }
    if (isLava) { const l = new THREE.PointLight(0xff5a10, 10, 26, 1.5); l.position.set(ax + ux * L * 0.5, 2, az + uz * L * 0.5); group.add(l); }
  }
  if (P.fence) {
    const posts = []; for (let t = 6; t < L - 2; t += 2.2) for (const s of [-1, 1]) { const q = s * 4.2, x = ax + ux * t + px * q, z = az + uz * t + pz * q; posts.push([x, field.height(x, z), z, 0, 1]); }
    const g = new THREE.CylinderGeometry(0.04, 0.05, 1.4, 6); g.translate(0, 0.7, 0); const sp = new THREE.ConeGeometry(0.07, 0.2, 6); sp.translate(0, 1.5, 0);
    inst(group, mergeGeometries([g.toNonIndexed(), sp.toNonIndexed()]), M.iron, posts);
  }
  // mağara ağzının üstünü kapatan kaya kemer
  { const s = 1, g = new THREE.IcosahedronGeometry(1, 2); jitter(g, 0.35, rnd);
    const arch = new THREE.Mesh(g, M.stoneDark); arch.scale.set(ux ? 4.5 : 9, 4.2, uz ? 4.5 : 9); arch.position.set(ax + ux * 1.2, 9.6, az + uz * 1.2); group.add(arch);
    for (const sd of [-1, 1]) { const r = new THREE.Mesh(g, M.stoneDark); r.scale.set(ux ? 4 : 3.6, 6.5, uz ? 4 : 3.6); r.position.set(ax + ux * 0.8 + px * sd * 6.4, 4.5, az + uz * 0.8 + pz * sd * 6.4); group.add(r); colliders.push([r.position.x, r.position.z, 3.2]); }
  }
  return colliders;
}

// doğru çıkışın varış yeri: ateş, sancak ve ışık
export function buildGoal(group, x, y, z, rot) {
  mats(); const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot; group.add(g);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 4.5, 8), M.bark); pole.position.y = 2.25; g.add(pole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.0, 6, 3), new THREE.MeshStandardMaterial({ color: 0xb8241a, roughness: 0.9, side: THREE.DoubleSide })); flag.position.set(0.82, 3.9, 0); g.add(flag);
  const ring = []; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), M.stoneDark); s.position.set(2.2 + Math.cos(a) * 0.7, 0.12, Math.sin(a) * 0.7); g.add(s); }
  const fire = new THREE.PointLight(0xffa040, 18, 18, 1.4); fire.position.set(2.2, 1, 0); g.add(fire);
  return { group: g, flag, fire, fireAt: new THREE.Vector3(2.2, 0.3, 0) };
}
export { OUT_LEN };
