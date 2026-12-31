// Dehliz — labirentin 3D dünyası (KayKit zindan parçalarıyla, parça parça örneklenmiş)
import * as THREE from 'three';
import { A, prop } from './assets.js';
import { CELL, WALL_H } from './data.js';
import { N, E, S, W } from './maze.js';
import { makeCaveField, buildCaveMesh, scatterRocks, makeDust } from './cave.js';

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
  const ez = cz(L.entry.y), ex = -CELL * 3;
  // dekor
  for (const d of L.deco) { const dx2 = cx(d.x) + (rnd() - 0.5) * 1.2, dz2 = cz(d.y) + (rnd() - 0.5) * 1.2; place(d.k, dx2, Math.max(0, field.height(dx2, dz2) - 0.03), dz2, rnd() * 6, ck(d.x, d.y), new THREE.Vector3(1, 1, 1)); }

  const meshes = B.build();

  // ---- meşaleler: model örneklenir; ışıklar oyuncuya en yakın olanlara dağıtılır ----
  const T = new Batcher(group); const torchPos = [];
  for (const t of L.torches) {
    if (isOpening(t.x, t.y, t.d)) continue;
    const ox = t.d === E ? 1 : t.d === W ? -1 : 0, oz = t.d === S ? 1 : t.d === N ? -1 : 0;
    let off = 1.5; for (let s2 = 0.9; s2 < 2.6; s2 += 0.08) { if (field.height(cx(t.x) + ox * s2, cz(t.y) + oz * s2) >= 1.7) { off = s2 - 0.1; break; } }
    let x = cx(t.x) + ox * off, z = cz(t.y) + oz * off, rot = 0;
    if (t.d === N) rot = 0; if (t.d === S) rot = Math.PI; if (t.d === W) rot = Math.PI / 2; if (t.d === E) rot = -Math.PI / 2;
    Q.setFromAxisAngle(yAxis, rot); V.set(x, 1.9, z); M.compose(V, Q, new THREE.Vector3(1, 1, 1)); T.add('torch_mounted', M, ck(t.x, t.y));
    const dx = t.d === E ? -0.35 : t.d === W ? 0.35 : 0, dz = t.d === S ? -0.35 : t.d === N ? 0.35 : 0;
    torchPos.push(new THREE.Vector3(x + dx, 2.45, z + dz));
  }
  T.build();
  // alevler: tek bir Points nesnesi
  const flames = makeFlames(torchPos); group.add(flames);

  // ---- çıkış kapıları (hepsi aynı görünür: doğrusu krokide) ----
  const gates = [];
  for (const e of L.exits) {
    let x = cx(e.x), z = cz(e.y), rot = 0; const h = CELL / 2;
    if (e.d === N) z -= h; if (e.d === S) z += h; if (e.d === E) { x += h; rot = Math.PI / 2; } if (e.d === W) { x -= h; rot = Math.PI / 2; }
    const gate = new THREE.Group(); gate.position.set(x, 0, z); gate.rotation.y = rot; group.add(gate);
    const frame = prop('wall_doorway'); if (frame) { frame.scale.set(1, WALL_H, 1); gate.add(frame); }
    const bars = prop('wall_gated'); if (bars) { bars.scale.set(0.98, WALL_H * 0.98, 0.6); gate.add(bars); }
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.6), new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    glow.position.y = 1.4; gate.add(glow);
    // dışarıdaki ışık huzmesi (bütün kapılarda aynı)
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.6, 7, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd08a, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const out = new THREE.Vector3(); if (e.d === N) out.set(0, 0, -1.4); if (e.d === S) out.set(0, 0, 1.4); if (e.d === E) out.set(1.4, 0, 0); if (e.d === W) out.set(-1.4, 0, 0);
    beam.position.set(x + out.x, 3.5, z + out.z); group.add(beam);
    gates.push({ e, gate, bars, glow, beam, pos: new THREE.Vector3(x, 0, z) });
  }
  const dust = makeDust(); group.add(dust);

  // ---- ışıklandırma ----
  const hemi = new THREE.HemisphereLight(0x8a94b0, 0x3a2618, 0.95); group.add(hemi);
  const amb = new THREE.AmbientLight(0x4a3c34, 0.45); group.add(amb);
  const lights = [];
  for (let i = 0; i < 5; i++) { const l = new THREE.PointLight(0xff9a3a, 0, 11, 1.6); group.add(l); lights.push(l); }

  return { group, meshes, torchPos, lights, flames, dust, gates, field, caveMat: cave.mat, entryWorld: new THREE.Vector3(-CELL * 2.5, 0, ez), tunnelEnd: ex };
}

function makeFlames(pos) {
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
