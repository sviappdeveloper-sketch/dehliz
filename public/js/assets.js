// Dehliz — model yükleme, karakter kopyalama, yordamsal yaratıklar
import * as THREE from 'three';
import { GLTFLoader } from '../lib/GLTFLoader.js';
import { MeshoptDecoder } from '../lib/meshopt_decoder.module.js';
import * as SkeletonUtils from '../lib/SkeletonUtils.js';
import { realSpider, realSlime, realGhost, realWorm } from './realgear.js';
import { TEX } from './cave.js';
const REAL = { spider: realSpider, slime: realSlime, ghost: realGhost, worm: realWorm };

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

export const A = { chars: {}, clips: {}, props: {}, weapons: {}, hipsY: {}, animHipsY: 1, clipCache: {}, beasts: {} };
// gerçekçi CC0 yaratıklar: boy (m), boy ekseni, yüz yönü düzeltmesi
export const BEAST_INFO = { bat: { size: 1.5, axis: 'x', yaw: 0 }, rat: { size: 1.9, axis: 'z', yaw: 0 }, limule: { size: 2.6, axis: 'z', yaw: 0 }, golem: { size: 2.5, axis: 'y', yaw: 0 } };
const CHAR_FILES = ['knight', 'barbarian', 'rogue', 'mage', 'hooded', 'skel_minion', 'skel_warrior', 'skel_rogue', 'skel_mage'];
const WEAPON_NAMES = ['1H_Sword', 'Round_Shield', '2H_Sword', '2H_Axe', '1H_Axe', 'Knife', 'Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Throwable', '2H_Staff', '1H_Wand', 'Spellbook', 'Mug', 'Barbarian_Round_Shield'];

function load(url) { return new Promise((res, rej) => loader.load(url, res, undefined, rej)); }

export async function loadAll(onProgress) {
  const jobs = [['anims', 'assets/anims.glb'], ['dungeon', 'assets/dungeon.glb'], ['weapons', 'assets/weapons.glb'], ...CHAR_FILES.map(c => [c, `assets/chars/${c}.glb`]), ...Object.keys(BEAST_INFO).map(b => ['beast:' + b, `assets/beasts/${b}.glb`]), ['shield', 'assets/props/kite_shield.glb']];
  let done = 0;
  const results = await Promise.all(jobs.map(async ([k, u]) => { const g = await load(u); done++; onProgress?.(done / jobs.length); return [k, g]; }));
  for (const [k, g] of results) {
    if (k === 'shield') { g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; fixMat(o.material); } }); const w = new THREE.Group(); w.name = 'Kite_Shield'; w.add(g.scene); A.kite = w; continue; }
    if (k.startsWith('beast:')) { const n = k.slice(6); g.scene.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; fixMat(o.material); } }); g.scene.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(g.scene); const sz = bb.getSize(new THREE.Vector3()); const I = BEAST_INFO[n]; A.beasts[n] = { scene: g.scene, clips: Object.fromEntries(g.animations.map(c => [c.name, c])), k: I.size / (sz[I.axis] || 1), minY: bb.min.y }; continue; }
    if (k === 'anims') { for (const c of g.animations) A.clips[c.name] = c; g.scene.updateMatrixWorld(true); const h = g.scene.getObjectByName('Hips'); if (h) A.animHipsY = h.getWorldPosition(new THREE.Vector3()).y || 1; }
    else if (k === 'weapons') { g.scene.updateMatrixWorld(true); for (const child of g.scene.children) { child.traverse(o => { if (o.isMesh) fixMat(o.material); }); A.weapons[child.name] = normWeapon(child); } }
    else if (k === 'dungeon') {
      g.scene.updateMatrixWorld(true);
      for (const child of g.scene.children) A.props[child.name] = child;
    } else {
      g.scene.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; fixMat(o.material); } });
      A.chars[k] = g.scene; g.scene.updateMatrixWorld(true);
      const h = g.scene.getObjectByName('Hips'); A.hipsY[k] = h ? h.getWorldPosition(new THREE.Vector3()).y : 1;
    }
  }
  // gerçekçi kılıç/bıçak eski adlarla
  A.weapons['1H_Sword'] = A.weapons.ara_sword; A.weapons['2H_Sword'] = A.weapons.ara_sword; A.weapons['1H_Axe'] = A.weapons['2H_Axe'];
  A.weapons['Knife'] = A.weapons.ara_knife; A.weapons['Knife_Offhand'] = A.weapons.ara_knife; A.weapons['2H_Crossbow'] = A.weapons['1H_Crossbow'];
  if (A.kite) A.weapons.Round_Shield = normWeapon(A.kite); // gerçekçi Poly Haven kalkanı
  for (const p of Object.values(A.props)) p.traverse(o => { if (o.isMesh) fixMat(o.material); });
}
// KayKit silah parçalarını gerçek boyuta getir: kabza başlangıçta, uzun ekseni +Y
const WLEN = { '2H_Axe': 1.05, '1H_Crossbow': 0.62, '2H_Staff': 1.55, '1H_Wand': 0.42, 'Throwable': 0.2, 'Round_Shield': 0.62, Kite_Shield: 0.78, ara_sword: 0, ara_knife: 0 };
function normWeapon(node) {
  const g = new THREE.Group(); g.name = node.name; const inner = node.clone(); inner.position.set(0, 0, 0); inner.quaternion.identity(); inner.scale.set(1, 1, 1); g.add(inner);
  const want = WLEN[node.name];
  if (want) {
    const b = new THREE.Box3().setFromObject(inner), sz = b.getSize(new THREE.Vector3()), mx = Math.max(sz.x, sz.y, sz.z);
    const s = want / mx; inner.scale.setScalar(s);
    // en uzun ekseni Y'ye çevir; kabza (alt uç) başlangıca
    if (sz.x === mx) inner.rotation.z = Math.PI / 2; else if (sz.z === mx) inner.rotation.x = -Math.PI / 2;
    inner.updateMatrixWorld(true); const b2 = new THREE.Box3().setFromObject(inner); const c = b2.getCenter(new THREE.Vector3());
    const grip = node.name === 'Round_Shield' || node.name === 'Kite_Shield' || node.name === 'Throwable' || node.name === '1H_Crossbow' ? c.y : b2.min.y + (b2.max.y - b2.min.y) * 0.18;
    inner.position.set(-c.x, -grip, -c.z);
    if (node.name === 'Kite_Shield') { const turn = new THREE.Group(); turn.rotation.set(0, 0, -Math.PI / 2); g.remove(inner); turn.add(inner); g.add(turn); }
  }
  return g;
}
function fixMat(m) { if (!m) return; m.metalness = Math.min(m.metalness ?? 0, 0.15); m.roughness = Math.max(m.roughness ?? 1, 0.7); }

// Karakter boyuna göre kalça yüksekliği ölçeklenmiş klip (ayaklar yere basar)
function clipFor(name, k) {
  const c = A.clips[name]; if (!c) return null; if (Math.abs(k - 1) < 0.01) return c;
  const key = name + '@' + k.toFixed(2); if (A.clipCache[key]) return A.clipCache[key];
  const cc = c.clone(); for (const t of cc.tracks) if (/Hips\.position$/.test(t.name)) { const v = t.values; for (let i = 0; i < v.length; i++) v[i] *= k; }
  return (A.clipCache[key] = cc);
}
// Karakter örneği: model + karışım (mixer) + silah yuvaları
export class Rig {
  constructor(key, opts = {}) {
    this.root = SkeletonUtils.clone(A.chars[key]);
    this.root.traverse(o => { if (o.isMesh) { o.frustumCulled = false; if (WEAPON_NAMES.includes(o.name) || /Shield|Spellbook|Mug|Offhand|Crossbow|Throwable|Staff|Wand|Knife|Sword|Axe/.test(o.name)) o.visible = false; } });
    if (opts.tint) this.root.traverse(o => { if (o.isMesh && !o.userData.wpn) { o.material = o.material.clone(); o.material.color = new THREE.Color(opts.tint); if (opts.emissive) { o.material.emissive = new THREE.Color(opts.emissive); o.material.emissiveIntensity = 0.35; } } });
    this.key = key; this.hipK = (A.hipsY[key] || A.animHipsY) / A.animHipsY;
    this.handR = this.root.getObjectByName('WeaponR') || this.root.getObjectByName('RightHand');
    const lh = this.root.getObjectByName('LeftHand'); if (lh) { this.handL = new THREE.Group(); this.handL.position.set(0.02, 0.09, 0.03); this.handL.rotation.set(0, 0, -Math.PI / 2); lh.add(this.handL); }
    this.mixer = new THREE.AnimationMixer(this.root);
    this.actions = {}; this.cur = null; this.attached = [];
    this.group = new THREE.Group(); this.group.add(this.root);
    if (opts.scale) this.root.scale.setScalar(opts.scale);
  }
  act(name) {
    if (!this.actions[name]) { const c = clipFor(name, this.hipK); if (!c) return null; this.actions[name] = this.mixer.clipAction(c); }
    return this.actions[name];
  }
  play(name, fade = 0.18, speed = 1) {
    const a = this.act(name); if (!a) return;
    if (this.cur === a) { a.timeScale = speed; return; }
    a.reset(); a.setLoop(THREE.LoopRepeat); a.clampWhenFinished = false; a.timeScale = speed; a.enabled = true;
    if (this.cur) a.crossFadeFrom(this.cur, fade, false); a.play(); this.cur = a;
  }
  once(name, speed = 1, fade = 0.08, back = 'Idle') {
    const a = this.act(name); if (!a) return 0;
    a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.timeScale = speed; a.enabled = true;
    if (this.cur && this.cur !== a) a.crossFadeFrom(this.cur, fade, false);
    a.play(); this.cur = a; this.onceUntil = performance.now() + (a.getClip().duration / speed) * 1000 * 0.92; this.back = back;
    return a.getClip().duration / speed;
  }
  busy() { return this.onceUntil && performance.now() < this.onceUntil; }
  setWeapon(meshes = [], off = []) {
    for (const o of this.attached) o.parent?.remove(o); this.attached = [];
    const add = (name, slot) => { const src = A.weapons[name]; if (!src || !slot) return; const c = src.clone(); c.visible = true; c.userData.wpn = 1; c.traverse(o => { if (o.isMesh) { o.castShadow = true; o.userData.wpn = 1; } }); slot.add(c); this.attached.push(c); };
    meshes.forEach(n => add(n, this.handR)); off.forEach(n => add(n, this.handL));
  }
  update(dt) { this.mixer.update(dt); }
}

// ---------------- yordamsal yaratıklar (çizgi film tarzı) ----------------
const toon = (c, e = 0, opts = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.05, emissive: e ? new THREE.Color(e) : new THREE.Color(0), emissiveIntensity: e ? 0.9 : 0, ...opts });
function eyes(parent, y, z, sep, r, color = 0xfff3c2, glow = 0xffcc44) {
  const g = new THREE.SphereGeometry(r, 12, 10);
  const pg = new THREE.SphereGeometry(r * 0.5, 10, 8);
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(g, toon(color, glow)); e.position.set(s * sep, y, z); parent.add(e);
    const p = new THREE.Mesh(pg, toon(0x120804)); p.position.set(s * sep, y, z + r * 0.62); parent.add(p);
  }
}

export function makeCreature(model, tint) {
  const g = new THREE.Group(); const parts = {}; g.userData.parts = parts;
  if (REAL[model] && TEX.rockNor) { REAL[model](g, parts, tint); if (model === 'ghost') g.userData.hover = 0.35; g.traverse(o => { if (o.isMesh) { o.frustumCulled = false; if (!o.material.transparent) o.castShadow = true; } }); return g; }
  if (model === 'bat') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), toon(tint || 0x5b3a6e)); body.scale.set(1, 0.9, 1.1); g.add(body);
    const ear = new THREE.ConeGeometry(0.1, 0.26, 8);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(ear, toon(0x4a2c5a)); e.position.set(s * 0.15, 0.32, 0); e.rotation.z = -s * 0.3; body.add(e); }
    eyes(body, 0.06, 0.24, 0.12, 0.085, 0xff5a3a, 0xff2200);
    const fang = new THREE.ConeGeometry(0.03, 0.09, 6);
    for (const s of [-1, 1]) { const f = new THREE.Mesh(fang, toon(0xffffff)); f.position.set(s * 0.06, -0.12, 0.27); f.rotation.x = Math.PI; body.add(f); }
    const wingShape = new THREE.Shape(); wingShape.moveTo(0, 0); wingShape.quadraticCurveTo(0.5, 0.35, 0.95, 0.15); wingShape.lineTo(0.8, -0.05); wingShape.lineTo(0.62, 0.05); wingShape.lineTo(0.45, -0.1); wingShape.lineTo(0.28, 0.02); wingShape.lineTo(0, -0.1);
    const wg = new THREE.ShapeGeometry(wingShape);
    for (const s of [-1, 1]) { const p = new THREE.Group(); p.position.set(s * 0.22, 0.05, 0); const w = new THREE.Mesh(wg, toon(0x3a2347, 0, { side: THREE.DoubleSide })); w.scale.x = s; w.rotation.x = -Math.PI / 2; p.add(w); g.add(p); parts['wing' + s] = p; }
    g.userData.hover = 1.5;
  } else if (model === 'spider') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), toon(tint || 0x2f3a2a)); body.scale.set(1, 0.75, 1.25); body.position.set(0, 0.5, -0.25); g.add(body);
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 6, 20), toon(0xc6ff3a, 0x7aff00)); stripe.rotation.x = Math.PI / 2; stripe.position.y = 0.2; body.add(stripe);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10), toon(tint ? new THREE.Color(tint).multiplyScalar(0.8) : 0x263022)); head.position.set(0, 0.45, 0.25); g.add(head);
    eyes(head, 0.05, 0.2, 0.1, 0.07, 0xff3b3b, 0xff0000); eyes(head, 0.15, 0.17, 0.05, 0.04, 0xff3b3b, 0xff0000);
    const legG = new THREE.CylinderGeometry(0.035, 0.025, 0.6, 6); legG.translate(0, -0.3, 0);
    parts.legs = [];
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      const hip = new THREE.Group(); hip.position.set(s * 0.22, 0.48, 0.18 - i * 0.16); g.add(hip);
      const up = new THREE.Mesh(legG, toon(0x1d241a)); up.rotation.z = s * 1.0; hip.add(up);
      const knee = new THREE.Group(); knee.position.set(s * 0.5, -0.3, 0); up.add(knee);
      const lo = new THREE.Mesh(legG, toon(0x1d241a)); lo.rotation.z = -s * 1.7; lo.position.set(0, 0, 0); knee.add(lo);
      hip.userData.base = (0.5 - i * 0.25) * s; hip.rotation.y = hip.userData.base; parts.legs.push({ hip, i, s });
    }
  } else if (model === 'slime') {
    const mat = toon(tint || 0x5ad45a, 0, { transparent: true, opacity: 0.88, roughness: 0.2 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 16), mat); body.position.y = 0.45; body.scale.set(1, 0.8, 1); g.add(body); parts.body = body;
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), toon(0x2a8a2a)); core.position.set(0.1, -0.05, -0.05); body.add(core);
    eyes(body, 0.12, 0.42, 0.16, 0.1); const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 6, 12, Math.PI), toon(0x113311)); mouth.position.set(0, -0.05, 0.5); mouth.rotation.z = Math.PI; body.add(mouth);
  } else if (model === 'ghost') {
    const mat = toon(tint || 0xd8e6ff, 0x5a7cff, { transparent: true, opacity: 0.72, emissiveIntensity: 0.35 });
    const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(Math.sin(t * Math.PI) * 0.45 * (t < 0.5 ? 1 : 1 - (t - 0.5) * 0.4) + (t > 0.95 ? 0 : 0), 1.1 - t * 1.2)); }
    const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), mat); body.position.y = 0.2; g.add(body); parts.body = body;
    eyes(body, 0.78, 0.36, 0.14, 0.09, 0x10162a, 0x2244ff);
    const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), toon(0x10162a)); mouth.scale.set(1, 1.4, 0.5); mouth.position.set(0, 0.55, 0.42); body.add(mouth);
    for (const s of [-1, 1]) { const arm = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), mat); arm.scale.set(0.7, 1.4, 0.7); arm.position.set(s * 0.48, 0.5, 0.1); body.add(arm); parts['arm' + s] = arm; }
    g.userData.hover = 0.35;
  } else if (model === 'golem') {
    const rock = toon(tint || 0x7d7468); const dark = toon(0x4c453d);
    const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 0), rock); torso.position.y = 1.2; torso.scale.set(1.1, 0.95, 0.8); g.add(torso); parts.torso = torso;
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3, 0), dark); head.position.set(0, 0.68, 0.12); torso.add(head);
    eyes(head, 0.04, 0.24, 0.11, 0.07, 0xffa52a, 0xff6a00);
    const crack = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.05), toon(0xff7a1a, 0xff5500)); crack.position.set(0.15, 0, 0.5); crack.rotation.z = 0.4; torso.add(crack);
    for (const s of [-1, 1]) {
      const sh = new THREE.Group(); sh.position.set(s * 0.75, 1.45, 0); g.add(sh);
      const arm = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), rock); arm.position.y = -0.35; arm.scale.set(0.9, 1.3, 0.9); sh.add(arm);
      const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3, 0), dark); fist.position.y = -0.85; sh.add(fist);
      parts['arm' + s] = sh;
      const leg = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3, 0), dark); leg.position.set(s * 0.3, 0.32, 0); leg.scale.set(1, 1.2, 1); g.add(leg); parts['leg' + s] = leg;
    }
  } else if (model === 'worm') {
    const mat = toon(tint || 0xc9925a); const belly = toon(0xe8c28a);
    parts.seg = [];
    for (let i = 0; i < 7; i++) {
      const r = 0.42 - i * 0.04; const s = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), i % 2 ? belly : mat);
      s.position.set(0, r, -i * 0.42); g.add(s); parts.seg.push(s);
    }
    const head = parts.seg[0];
    eyes(head, 0.18, 0.3, 0.16, 0.08, 0xffffff, 0xffee99);
    const jaw = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 6, 14), toon(0x6a2a1a)); jaw.position.set(0, -0.05, 0.38); head.add(jaw);
  }
  g.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  return g;
}

// prop kopyası: kök düğümün kendi ölçeği korunur, dıştan bir gruba sarılır
export function prop(name) { const src = A.props[name]; if (!src) return null; const g = new THREE.Group(); g.add(src.clone()); return g; }

// basit yumuşak gölge (karakterin altında)
let blobTex;
export function blob(size = 1) {
  if (!blobTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    blobTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.03; m.renderOrder = 1; return m;
}

// gerçekçi yaratık: kendi kemikleri ve kendi hareket kayıtları
export class Beast {
  constructor(name, scale = 1, opts = {}) {
    const B = A.beasts[name]; this.name = name; this.group = new THREE.Group();
    this.inner = SkeletonUtils.clone(B.scene); const k = B.k * scale; this.inner.scale.multiplyScalar(k); this.inner.position.y = -B.minY * k; this.inner.rotation.y = BEAST_INFO[name].yaw;
    this.group.add(this.inner); this.mixer = new THREE.AnimationMixer(this.inner); this.clips = B.clips; this.cur = null; this.busyT = 0; this.dead = false;
    this.bones = {}; this.inner.traverse(o => { if (o.isBone) this.bones[o.name] = o; if (o.isMesh) { o.material = o.material.clone(); } });
    this.mats = []; this.inner.traverse(o => { if (o.isMesh) this.mats.push(o.material); });
    this.baseE = new THREE.Color(opts.emissive || 0);
    for (const m of this.mats) { if (opts.tint != null && m.color) m.color.lerp(new THREE.Color(opts.tint), 0.35); if (m.emissive) m.emissive.copy(this.baseE); }
  }
  has(n) { return !!this.clips[n]; }
  play(n, fade = 0.2, ts = 1) {
    if (!this.clips[n] || this.dead) return; const a = this.mixer.clipAction(this.clips[n]); a.timeScale = ts;
    if (this.cur === a) return; a.reset().setLoop(THREE.LoopRepeat).fadeIn(fade).play(); if (this.cur) this.cur.fadeOut(fade); this.cur = a;
  }
  once(n, ts = 1, hold = false) {
    if (!this.clips[n]) return false; const a = this.mixer.clipAction(this.clips[n]); a.reset(); a.timeScale = ts; a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = hold; a.fadeIn(0.08).play();
    if (this.cur && this.cur !== a) this.cur.fadeOut(0.08); this.cur = a; this.busyT = this.clips[n].duration / ts; if (hold) this.dead = true; return true;
  }
  busy() { return this.busyT > 0; }
  flash(on) { if (on === this._fl) return; this._fl = on; for (const m of this.mats) if (m.emissive) { if (on) m.emissive.setRGB(0.45, 0.08, 0.05); else m.emissive.copy(this.baseE); } }
  update(dt) { this.busyT -= dt; this.mixer.update(dt); }
}
