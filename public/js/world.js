// Dehliz — labirentin 3D dünyası (KayKit zindan parçalarıyla, parça parça örneklenmiş)
import * as THREE from 'three';
import { A, prop } from './assets.js';
import { CELL, WALL_H } from './data.js';
import { N, E, S, W } from './maze.js';
import { makeCaveField, buildCaveMesh, scatterRocks, makeDust, OUT_LEN } from './cave.js';
import { buildOutdoor, buildGoal, themesFor, THEMES } from './outdoor.js';

export const cx = (x) => x * CELL + CELL / 2;
export const cz = (y) => y * CELL + CELL / 2;

const CHUNK = 5;
// Bir prop modelinin tüm meshlerini toplar (yerel dönüşümleriyle)
function propParts(name) {
  const root = A.props[name]; if (!root) return [];
  const out = []; root.updateMatrixWorld(true);
    root.traverse(o => { if (o.isMesh) out.push({ geo: o.geometry, mat: o.material, local: o.matrixWorld.clone() }); });
  return out;
}

class Batcher {
  constructor(scene) { this.scene = scene; this.buckets = new Map(); }
  add(name, matrix, chunkKey = 'g') {
    const parts = propParts(name);
    parts.forEach((p, i) => {
      const k = name + '#' + i + '@' + chunkKey;
      let b = this.buckets.get(k); if (!b) { b = { p, list: [] }; this.buckets.set(k, b); }
      b.list.push(new THREE.Matrix4().multiplyMatrices(matrix, p.local));
    });
  }
  build() {
    const meshes = [];
    for (const { p, list } of this.buckets.values()) {
      const im = new THREE.InstancedMesh(p.geo, p.mat, list.length);
      list.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere(); im.frustumCulled = true; this.scene.add(im); meshes.push(im);
    }
    return meshes;
  }
}

export function buildWorld(scene, L, tier) {
  const { m } = L;
  const group = new THREE.Group(); scene.add(group);
  const B = new Batcher(group);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(1, WALL_H, 1);
  const rnd = L.seedR;
  const ck = (x, y) => Math.floor(x / CHUNK) + ',' + Math.floor(y / CHUNK);
  const yAxis = new THREE.Vector3(0, 1, 0);
  const place = (name, x, y, z, rot, chunk, sc = SC) => { Q.setFromAxisAngle(yAxis, rot); V.set(x, y, z); M.compose(V, Q, sc); B.add(name, M, chunk); };
  const exitSet = new Map(L.exits.map(e => [e.x + ',' + e.y + ',' + e.d, e]));
  const isOpening = (x, y, d) => (x === L.entry.x && y === L.entry.y && d === L.entry.d) || exitSet.has(x + ',' + y + ',' + d);
  // doğal kaya mağara (tuğla duvar yok)
  const field = makeCaveField(L);
  const cave = buildCaveMesh(L, field, group, tier.tint ?? 0xffffff);
  scatterRocks(L, field, group, cave.mat);
  // mağaranın dışındaki açık hava alanları
  const [thIn, thOut] = themesFor(L.P.tier, L.P.n || 1);
  const colliders = []; let goal = null;
  for (const Z of field.zones) {
    if (Z.r) continue; Z.theme = Z.kind === 'entry' ? thIn : thOut;
    colliders.push(...buildOutdoor(field, Z, Z.theme, group, (L.P.seed | 0) + (Z.kind === 'entry' ? 11 : 29)));
    if (Z.kind === 'exit') { const t = OUT_LEN * 0.86, gx = Z.a[0] + Z.u[0] * t, gz = Z.a[1] + Z.u[1] * t; goal = buildGoal(group, gx, field.height(gx, gz), gz, Math.atan2(-Z.u[1], Z.u[0]) + Math.PI / 2); goal.zone = Z; }
  }
  const ez = cz(L.entry.y), ex = -CELL * 3;
  // dekor
  for (const d of L.deco) { const dx2 = cx(d.x) + (rnd() - 0.5) * 1.2, dz2 = cz(d.y) + (rnd() - 0.5) * 1.2; place(d.k, dx2, Math.max(0, field.height(dx2, dz2) - 0.03), dz2, rnd() * 6, ck(d.x, d.y), new THREE.Vector3(1, 1, 1)); }

  const meshes = B.build();

  // ---- meşaleler: model örneklenir; ışıklar oyuncuya en yakın olanlara dağıtılır ----
  const torchPos = [], torchXf = [];
  for (const t of L.torches) {
    if (isOpening(t.x, t.y, t.d)) continue;
    const ox = t.d === E ? 1 : t.d === W ? -1 : 0, oz = t.d === S ? 1 : t.d === N ? -1 : 0;
    let off = 2.8; for (let s2 = 1.5; s2 < 4.4; s2 += 0.1) { if (field.height(cx(t.x) + ox * s2, cz(t.y) + oz * s2) >= 1.9) { off = s2 - 0.12; break; } }
    let x = cx(t.x) + ox * off, z = cz(t.y) + oz * off, rot = 0;
    if (t.d === N) rot = 0; if (t.d === S) rot = Math.PI; if (t.d === W) rot = Math.PI / 2; if (t.d === E) rot = -Math.PI / 2;
    torchXf.push({ x, y: 1.75, z, rot });
    torchPos.push(new THREE.Vector3(x + Math.sin(rot) * 0.3, 2.3, z + Math.cos(rot) * 0.3));
  }
  group.add(makeTorches(torchXf));
  // alevler: tek bir Points nesnesi
  const flames = makeFlames(torchPos); group.add(flames);

  // ---- çıkış ağızları: kapı yok; hepsi dışarıdan sızan gün ışığıyla aynı görünür (doğrusu krokide) ----
  const gates = [];
  const gc = document.createElement('canvas'); gc.width = gc.height = 128;
  { const x = gc.getContext('2d'); const gr = x.createRadialGradient(64, 64, 2, 64, 64, 64); gr.addColorStop(0, 'rgba(255,250,235,1)'); gr.addColorStop(0.4, 'rgba(215,228,255,.55)'); gr.addColorStop(1, 'rgba(180,200,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); }
  const glowTex = new THREE.CanvasTexture(gc);
  L.exits.forEach((e, i) => {
    let x = cx(e.x), z = cz(e.y); const h = CELL / 2;
    const out = new THREE.Vector3(e.d === E ? 1 : e.d === W ? -1 : 0, 0, e.d === S ? 1 : e.d === N ? -1 : 0);
    x += out.x * h; z += out.z * h;
    const end = new THREE.Vector3(x + out.x * CELL * 1.2, 0, z + out.z * CELL * 1.2);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0.9 }));
    glow.scale.set(14, 11, 1); glow.position.set(end.x, 4, end.z); group.add(glow);
    const lamp = new THREE.PointLight(0xcfdcff, 10, 22, 1.2); lamp.position.set(end.x - out.x * 2, 5, end.z - out.z * 2); group.add(lamp);
    gates.push({ e, pos: new THREE.Vector3(x, 0, z), out, end, glow, hazard: ['rock', 'gas', 'cliff', 'ambush'][(e.x * 7 + e.y * 13 + i) % 4] });
  });
  const dust = makeDust(); group.add(dust);

  // ---- ışıklandırma ----
  const sun = new THREE.DirectionalLight(0xfff1dc, 0); sun.position.set(-40, 60, -20); group.add(sun);
  const hemi = new THREE.HemisphereLight(0x8f9ab8, 0x4a3020, 1.5); group.add(hemi);
  const amb = new THREE.AmbientLight(0x5a4a40, 0.7); group.add(amb);
  const lights = [];
  for (let i = 0; i < 5; i++) { const l = new THREE.PointLight(0xff9a3a, 0, 22, 1.3); group.add(l); lights.push(l); }

  return { group, meshes, torchPos, lights, flames, dust, gates, field, sun, hemi, amb, caveMat: cave.mat, entryWorld: new THREE.Vector3(field.entry[0], 0, field.entry[1]), tunnelEnd: ex, colliders, goal, themes: [thIn, thOut], THEMES };
}

// gerçekçi duvar meşalesi: demir kelepçe + duvardan dışa eğik ahşap sap (örneklenmiş)
export function makeTorches(list) {
  const g = new THREE.Group(); if (!list.length) return g;
  const wood = new THREE.CylinderGeometry(0.03, 0.022, 0.58, 7); wood.translate(0, 0.29, 0); wood.rotateX(0.55);
  const head = new THREE.CylinderGeometry(0.055, 0.04, 0.14, 8); head.translate(0, 0.6, 0); head.rotateX(0.55);
  const clamp = new THREE.TorusGeometry(0.05, 0.012, 6, 10); clamp.rotateX(Math.PI / 2); clamp.translate(0, 0.16, 0.08);
  const plate = new THREE.BoxGeometry(0.08, 0.22, 0.02); plate.translate(0, 0.14, 0);
  const mW = new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.9 }), mH = new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 1, emissive: 0x501400, emissiveIntensity: 0.8 });
  const mI = new THREE.MeshStandardMaterial({ color: 0x2b2b2e, roughness: 0.55, metalness: 0.7 });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  for (const [geo, mat] of [[wood, mW], [head, mH], [clamp, mI], [plate, mI]]) {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((t, i) => { Q.setFromAxisAngle(up, t.rot); V.set(t.x, t.y, t.z); im.setMatrixAt(i, M.compose(V, Q, one)); });
    im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); g.add(im);
  }
  return g;
}
export function makeFlames(pos) {
  const n = pos.length * 6; const g = new THREE.BufferGeometry();
  const p = new Float32Array(n * 3), s = new Float32Array(n), ph = new Float32Array(n);
  pos.forEach((v, i) => { for (let k = 0; k < 6; k++) { const j = i * 6 + k; p[j * 3] = v.x + (Math.random() - 0.5) * 0.12; p[j * 3 + 1] = v.y; p[j * 3 + 2] = v.z + (Math.random() - 0.5) * 0.12; s[j] = Math.random(); ph[j] = Math.random() * 6.28; } });
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 1)); g.setAttribute('phase', new THREE.BufferAttribute(ph, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, px: { value: window.devicePixelRatio || 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float seed; attribute float phase; uniform float t; uniform float px; varying float vA; varying float vS;
      void main(){ float life = fract(t*1.4 + seed); vec3 p = position; p.y += life*0.55; p.x += sin(t*6.0+phase)*0.04*life; p.z += cos(t*5.0+phase)*0.04*life;
      vA = 1.0-life; vS = seed; vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv; gl_PointSize = (90.0*(1.0-life*0.6))*px/ -mv.z; }`,
    fragmentShader: `varying float vA; varying float vS; void main(){ vec2 c = gl_PointCoord-0.5; float d = length(c); if(d>0.5) discard; float a = smoothstep(0.5,0.0,d)*vA;
      vec3 col = mix(vec3(1.0,0.35,0.05), vec3(1.0,0.85,0.4), vA); gl_FragColor = vec4(col, a*0.9); }`,
  });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; return pts;
}

// Doğal kaya çarpışması: mağara alanından (sdf) dışarı it; görünen kaya ile aynı sınır
export function collideField(field, pos, r) {
  const e = 0.12;
  for (let it = 0; it < 3; it++) {
    const d = field.sdf(pos.x, pos.z); if (d < -r) return;
    let gx = field.sdf(pos.x + e, pos.z) - field.sdf(pos.x - e, pos.z), gz = field.sdf(pos.x, pos.z + e) - field.sdf(pos.x, pos.z - e);
    const l = Math.hypot(gx, gz) || 1; gx /= l; gz /= l; const push = d + r + 0.01;
    pos.x -= gx * push; pos.z -= gz * push;
  }
}
// Duvar çarpışması: daire (r) ile ızgara duvarları
export function collide(m, pos, r, extraOpen) {
  const half = 1.5; // duvar kalınlığının yarısı (doğal kaya duvar daha kalın)
  const gx = Math.floor(pos.x / CELL), gy = Math.floor(pos.z / CELL);
  for (let yy = gy - 1; yy <= gy + 1; yy++) for (let xx = gx - 1; xx <= gx + 1; xx++) {
    if (!m.inside(xx, yy)) continue;
    const segs = [];
    if (m.wall(xx, yy, N) && !(extraOpen && extraOpen(xx, yy, N))) segs.push([xx * CELL, yy * CELL - half, (xx + 1) * CELL, yy * CELL + half]);
    if (m.wall(xx, yy, W) && !(extraOpen && extraOpen(xx, yy, W))) segs.push([xx * CELL - half, yy * CELL, xx * CELL + half, (yy + 1) * CELL]);
    if (m.wall(xx, yy, S) && !(extraOpen && extraOpen(xx, yy, S))) segs.push([xx * CELL, (yy + 1) * CELL - half, (xx + 1) * CELL, (yy + 1) * CELL + half]);
    if (m.wall(xx, yy, E) && !(extraOpen && extraOpen(xx, yy, E))) segs.push([(xx + 1) * CELL - half, yy * CELL, (xx + 1) * CELL + half, (yy + 1) * CELL]);
    // köşe sütunları
    for (const [px, pz] of [[xx * CELL, yy * CELL], [(xx + 1) * CELL, yy * CELL], [xx * CELL, (yy + 1) * CELL], [(xx + 1) * CELL, (yy + 1) * CELL]]) segs.push([px - 1.6, pz - 1.6, px + 1.6, pz + 1.6]);
    for (const [x0, z0, x1, z1] of segs) {
      const qx = Math.max(x0, Math.min(pos.x, x1)), qz = Math.max(z0, Math.min(pos.z, z1));
      const dx = pos.x - qx, dz = pos.z - qz, d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 > 1e-8) { const d = Math.sqrt(d2), push = (r - d) / d; pos.x += dx * push; pos.z += dz * push; }
        else { // merkezde: en kısa kenardan it
          const l = pos.x - x0, rr = x1 - pos.x, t = pos.z - z0, b = z1 - pos.z, mn = Math.min(l, rr, t, b);
          if (mn === l) pos.x = x0 - r; else if (mn === rr) pos.x = x1 + r; else if (mn === t) pos.z = z0 - r; else pos.z = z1 + r;
        }
      }
    }
  }
}

// görüş hattı (ızgarada DDA ile duvar kontrolü)
export function los(m, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz); const steps = Math.ceil(len / 0.5);
  let px = Math.floor(ax / CELL), py = Math.floor(az / CELL);
  for (let i = 1; i <= steps; i++) {
    const x = ax + dx * i / steps, z = az + dz * i / steps; const nx = Math.floor(x / CELL), ny = Math.floor(z / CELL);
    if (nx !== px || ny !== py) {
      if (!m.inside(nx, ny) || !m.inside(px, py)) return false;
      if (nx > px && m.wall(px, py, E)) return false; if (nx < px && m.wall(px, py, W)) return false;
      if (ny > py && m.wall(px, py, S)) return false; if (ny < py && m.wall(px, py, N)) return false;
      if (nx !== px && ny !== py) return false; // köşeden geçiş yok
      px = nx; py = ny;
    }
  }
  return true;
}
