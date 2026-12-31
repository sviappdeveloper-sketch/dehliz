// Dehliz — doğal kaya mağara: labirent yollarından tek parça yükseklik örgüsü + üç yönlü (triplanar) gerçek kaya dokusu
import * as THREE from 'three';
import { CELL } from './data.js';
import { N, E, S, W } from './maze.js';

export const TEX = {};
export const OUT_LEN = 50;
const TEX_FILES = { rockCol: 'rock_col', rockNor: 'rock_nor', groundCol: 'ground_col', groundNor: 'ground_nor', woodCol: 'wood_col', woodNor: 'wood_nor', barkCol: 'bark_col', barkNor: 'bark_nor', metalCol: 'metal_col', metalNor: 'metal_nor', rustCol: 'rust_col' };
export async function loadCaveTextures(renderer) {
  const ld = new THREE.TextureLoader();
  const aniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  await Promise.all(Object.entries(TEX_FILES).map(([k, f]) => new Promise((res) => {
    ld.load(`assets/tex/${f}.jpg`, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso;
      t.colorSpace = k.endsWith('Col') ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      TEX[k] = t; res();
    }, undefined, () => res());
  })));
}

// ---------- gürültü (tohumlu değer gürültüsü + fbm) ----------
function makeNoise(seed) {
  const P = new Uint8Array(512); const p = [...Array(256).keys()];
  let s = (seed * 2654435761) >>> 0;
  for (let i = 255; i > 0; i--) { s = (s * 1664525 + 1013904223) >>> 0; const j = s % (i + 1); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
  const V = new Float32Array(256); for (let i = 0; i < 256; i++) { s = (s * 1664525 + 1013904223) >>> 0; V[i] = s / 4294967296 * 2 - 1; }
  const n2 = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = V[P[(P[xi & 255] + yi) & 511]], b = V[P[(P[(xi + 1) & 255] + yi) & 511]];
    const c = V[P[(P[xi & 255] + yi + 1) & 511]], d = V[P[(P[(xi + 1) & 255] + yi + 1) & 511]];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm = (x, y, o = 4) => { let t = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < o; i++) { t += n2(x * f + i * 17.3, y * f - i * 9.1) * a; n += a; a *= 0.5; f *= 2.03; } return t / n; };
  return { n2, fbm };
}

const segDist = (px, pz, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  let t = l2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = ax + dx * t - px, qz = az + dz * t - pz; return Math.sqrt(qx * qx + qz * qz);
};

export const WALL_TOP = 10.5;

// Mağara alanı: labirent yolları iskeletinden uzaklık alanı -> yükseklik
export function makeCaveField(L) {
  const { m } = L; const NZ = makeNoise((L.P?.seed ?? 7) | 0);
  const c = (i) => i * CELL + CELL / 2;
  const segs = new Map(); // hücre -> o hücreye dokunan yol parçaları
  const push = (k, s) => { let a = segs.get(k); if (!a) segs.set(k, a = []); a.push(s); };
  const junction = new Float32Array(m.w * m.h);
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    let deg = 0;
    for (const [d, dx, dy] of [[N, 0, -1], [E, 1, 0], [S, 0, 1], [W, -1, 0]]) {
      if (!m.wall(x, y, d) && m.inside(x + dx, y + dy)) { deg++; const s = [c(x), c(y), c(x + dx), c(y + dy)]; push(x + ',' + y, s); }
    }
    push(x + ',' + y, [c(x), c(y), c(x), c(y)]);
    junction[y * m.w + x] = deg >= 3 ? 1 : deg === 1 ? -0.25 : 0;
  }
  const special = [];
  const ez = c(L.entry.y);
  const W_ = m.w * CELL, H_ = m.h * CELL;
  // açık hava alanları: girişten önce ve doğru çıkıştan sonra ~50 m'lik vadi (orman, harabe, bataklık...)
  // her alan: a (mağara ağzı, kaya yüzü), u (dışa doğru birim yön), len, hw (yarı genişlik)
  const zones = [];
  const MOUTH = CELL * 2.6;
  special.push([c(0), ez, -MOUTH - 2, ez]);
  zones.push({ kind: 'entry', a: [-MOUTH, ez], u: [-1, 0], len: OUT_LEN, hw: 12 });
  const EX = [];
  for (const e of L.exits) {
    const ox = e.d === E ? 1 : e.d === W ? -1 : 0, oz = e.d === S ? 1 : e.d === N ? -1 : 0;
    if (e.real) {
      // doğru çıkış: tünel kaya yüzüne kadar uzar, ardından açık hava vadisi
      const bx = ox > 0 ? W_ + CELL * 2 : ox < 0 ? -MOUTH : c(e.x), bz = oz > 0 ? H_ + CELL * 2 : oz < 0 ? -CELL * 2 : c(e.y);
      special.push([c(e.x), c(e.y), bx + ox * 2, bz + oz * 2]);
      zones.push({ kind: 'exit', a: [bx, bz], u: [ox, oz], len: OUT_LEN, hw: 12 });
      EX.push([bx + ox * OUT_LEN * 0.82, bz + oz * OUT_LEN * 0.82]);
    } else {
      special.push([c(e.x), c(e.y), c(e.x) + ox * CELL * 1.55, c(e.y) + oz * CELL * 1.55]);
      const q = [c(e.x) + ox * CELL * 1.6, c(e.y) + oz * CELL * 1.6];
      zones.push({ kind: 'hazard', a: q, r: 2.2 }); EX.push(q);
    }
  }
  // alan içinde negatif; ağza yakın yerde huni gibi daralır, kenarlar dalgalı
  function zoneSdf(Z, x, z) {
    if (Z.r) return Math.hypot(x - Z.a[0], z - Z.a[1]) - Z.r;
    const dx = x - Z.a[0], dz = z - Z.a[1]; const t = dx * Z.u[0] + dz * Z.u[1], q = Math.abs(-dx * Z.u[1] + dz * Z.u[0]);
    const k = Math.min(1, Math.max(0, t / 9)), hw = 3.4 + (Z.hw - 3.4) * k * k * (3 - 2 * k) + NZ.fbm(x * 0.05 + 3, z * 0.05 - 9, 2) * 3 * k;
    return Math.max(-t - 1.5, t - Z.len, q - hw);
  }
  function zoneMin(x, z, big) { let d = 1e9; for (const Z of zones) if (!big || !Z.r) d = Math.min(d, zoneSdf(Z, x, z)); return d; }
  const ENTRY = [-MOUTH - OUT_LEN + 6, ez];
  // dışarısı: yalnız açık hava alanlarında 1 (tünelin içi tavanlı kalır)
  function outside(x, z) { return Math.min(1, Math.max(0, (-zoneMin(x, z) + 0.6) / 2.6)); }
  // iskelete uzaklık eksi yarıçap (negatif: yol)
  function sdf(x, z) {
    const wx = x + NZ.fbm(x * 0.06, z * 0.06, 2) * 0.45, wz = z + NZ.fbm(z * 0.06 + 31, x * 0.06 - 7, 2) * 0.45;
    const gx = Math.floor(wx / CELL), gy = Math.floor(wz / CELL);
    let best = 1e9;
    for (let yy = gy - 1; yy <= gy + 1; yy++) for (let xx = gx - 1; xx <= gx + 1; xx++) {
      const a = segs.get(xx + ',' + yy); if (!a) continue;
      for (const s of a) { const d = segDist(wx, wz, s[0], s[1], s[2], s[3]); if (d < best) best = d; }
    }
    let sp = 1e9; for (const s of special) { const d = segDist(wx, wz, s[0], s[1], s[2], s[3]); if (d < sp) sp = d; }
    if (sp < best) best = sp;
    const jx = Math.min(m.w - 1, Math.max(0, gx)), jy = Math.min(m.h - 1, Math.max(0, gy));
    const jn = m.inside(gx, gy) ? junction[jy * m.w + jx] : 0;
    const r = Math.max(2.3, Math.min(3.6, 2.75 + NZ.fbm(x * 0.12 + 5, z * 0.12, 3) * 0.7 + jn * 0.75));
    return Math.min(best - r, zoneMin(wx, wz));
  }
  // yükseklik: zemin hafif engebeli, duvar doğal kaya gibi yükselir, tepe dalgalı
  function height(x, z) {
    const d = sdf(x, z);
    const fine = NZ.fbm(x * 0.9, z * 0.9, 3), mid = NZ.fbm(x * 0.35 - 11, z * 0.35 + 3, 3);
    if (d <= 0) return 0.07 * fine + 0.06 * mid + Math.max(-0.2, d * 0.03);
    // açık hava alanlarının çevresi: daha yumuşak yamaçlar ve tepeler
    const near = Math.min(1, Math.max(0, 1 - zoneMin(x, z, true) / 14));
    const t = Math.min(1, d / (2.6 + 7 * near));
    const prof = 1 - Math.pow(1 - t, 2.4); // dibe yakın dik, yukarıda kubbe
    const top = (WALL_TOP + mid * 1.2 + NZ.fbm(x * 0.13, z * 0.13, 2) * 0.9) * (1 + near * (NZ.fbm(x * 0.04, z * 0.04, 2) * 0.5 + 0.15));
    return prof * top + fine * 0.6 * Math.min(1, d * 1.2) + 0.06 * fine + Math.max(0, mid) * 0.5 * Math.min(1, d);
  }
  function wet(x, z) { return NZ.fbm(x * 0.11 + 40, z * 0.11 - 20, 3); }
  // tavan: yolun üstünde 3.1-3.9 m, duvara doğru alçalır; yer yer sarkıt çıkıntıları
  function ceil(x, z) {
    const d = sdf(x, z), mid = NZ.fbm(x * 0.22 + 7, z * 0.22 - 5, 3), fine = NZ.fbm(x * 1.1 - 3, z * 1.1 + 8, 2);
    if (outside(x, z) > 0.02) return 99; // açık hava: tavan yok
    let c = 6.4 + mid * 1.4 + Math.min(2.2, Math.max(0, -d) * 0.75) - Math.max(0, fine - 0.2) * 2.2;
    if (d > 0) c -= Math.min(4.5, d * 1.6);
    return c;
  }
  return { sdf, height, wet, ceil, outside, NZ, entry: ENTRY, exits: EX, zones, zoneSdf };
}

// ---------- triplanar kaya malzemesi ----------
export function caveMaterial(tint = 0xffffff) {
  const mat = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.9, metalness: 0.0 });
  mat.userData.u = { rockCol: { value: TEX.rockCol }, rockNor: { value: TEX.rockNor }, groundCol: { value: TEX.groundCol }, groundNor: { value: TEX.groundNor } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, mat.userData.u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aWet; attribute float aAo; varying vec3 vWP; varying vec3 vWN; varying float vWet; varying float vAo;`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>
{ vec4 wp = vec4(transformed, 1.0); vec3 wn = objectNormal;
#ifdef USE_INSTANCING
  wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * wn;
#endif
  wp = modelMatrix * wp; vWP = wp.xyz; vWN = normalize(mat3(modelMatrix) * wn); }
#ifdef USE_INSTANCING
  vWet = 0.0; vAo = 1.0;
#else
  vWet = aWet; vAo = aAo;
#endif
`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D rockCol; uniform sampler2D rockNor; uniform sampler2D groundCol; uniform sampler2D groundNor;
varying vec3 vWP; varying vec3 vWN; varying float vWet; varying float vAo;
vec3 gBw; float gGround; float gWet;`)
      .replace('#include <map_fragment>', `
{ vec3 n = normalize(vWN); gBw = pow(abs(n), vec3(4.0)); gBw /= (gBw.x + gBw.y + gBw.z);
  const float SC = 0.18;
  vec3 cX = texture2D(rockCol, vWP.zy * SC).rgb, cZ = texture2D(rockCol, vWP.xy * SC).rgb;
  vec3 cYr = texture2D(rockCol, vWP.xz * SC).rgb, cYg = texture2D(groundCol, vWP.xz * 0.28).rgb;
  gGround = smoothstep(0.72, 0.93, n.y) * (1.0 - smoothstep(0.35, 1.2, vWP.y));
  vec3 cY = mix(cYr, cYg * vec3(0.85, 0.8, 0.75), gGround);
  vec3 col = cX * gBw.x + cY * gBw.y + cZ * gBw.z;
  gWet = smoothstep(0.18, 0.42, vWet) * (1.0 - smoothstep(0.8, 3.5, vWP.y));
  col *= mix(1.0, 0.55, gWet);
  col *= mix(1.0, 0.55, smoothstep(3.0, 8.0, vWP.y));   // yukarısı karanlık: derinlik hissi
  col *= vAo;
  diffuseColor.rgb *= col; }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(roughness, 0.28, gWet);`)
      .replace('#include <normal_fragment_maps>', `
{ vec3 wn = normalize(vWN); const float SC = 0.18; vec3 sg = sign(wn);
  vec3 tX = texture2D(rockNor, vWP.zy * SC).xyz * 2.0 - 1.0;
  vec3 tZ = texture2D(rockNor, vWP.xy * SC).xyz * 2.0 - 1.0;
  vec3 tYr = texture2D(rockNor, vWP.xz * SC).xyz * 2.0 - 1.0;
  vec3 tYg = texture2D(groundNor, vWP.xz * 0.28).xyz * 2.0 - 1.0;
  vec3 tY = mix(tYr, tYg, gGround); float k = mix(1.1, 0.5, gWet);
  tX.xy *= k; tY.xy *= k; tZ.xy *= k;
  tX.x *= sg.x; tY.x *= sg.y; tZ.x *= -sg.z;
  vec3 nX = vec3(tX.xy + wn.zy, abs(tX.z) * wn.x);
  vec3 nY = vec3(tY.xy + wn.xz, abs(tY.z) * wn.y);
  vec3 nZ = vec3(tZ.xy + wn.xy, abs(tZ.z) * wn.z);
  vec3 w = normalize(nX.zyx * gBw.x + nY.xzy * gBw.y + nZ.xyz * gBw.z);
  normal = normalize((viewMatrix * vec4(w, 0.0)).xyz); }`);
  };
  mat.customProgramCacheKey = () => 'dehliz-cave-v1';
  return mat;
}

// ---------- mağara örgüsü (parça parça; komşu parçalar aynı fonksiyonla birleşir) ----------
export function buildCaveMesh(L, field, group, tint) {
  const { m } = L; const B = [-CELL * 2.6, -CELL * 2.0, m.w * CELL + CELL * 2.0, m.h * CELL + CELL * 2.0];
  const res = buildHeightMesh(field, B, m.w > 13 ? 0.75 : 0.6, group, caveMaterial(tint), { cullAbove: 9.2 });
  if (field.ceil) buildHeightMesh(field, B, m.w > 13 ? 1.1 : 0.9, group, res.mat, { ceiling: true });
  return res;
}
export function buildHeightMesh(field, [x0, z0, x1, z1], STEP, group, mat, opts = {}) {
  const hf = opts.ceiling ? field.ceil : field.height; const flip = !!opts.ceiling;
  const CH = 20; // 20 m parçalar
  const meshes = [];
  const eps = STEP;
  for (let cz0 = z0; cz0 < z1; cz0 += CH) for (let cx0 = x0; cx0 < x1; cx0 += CH) {
    const nx = Math.ceil(Math.min(CH, x1 - cx0) / STEP) + 1, nz = Math.ceil(Math.min(CH, z1 - cz0) / STEP) + 1;
    // önce yükseklik ızgarası (kenarlarda 1 fazla: normaller için)
    const W2 = nx + 2, H2 = nz + 2; const hgt = new Float32Array(W2 * H2);
    for (let j = 0; j < H2; j++) for (let i = 0; i < W2; i++) hgt[j * W2 + i] = hf(cx0 + (i - 1) * STEP, cz0 + (j - 1) * STEP);
    const solid = flip ? new Uint8Array(nx * nz) : null;
    const pos = new Float32Array(nx * nz * 3), nor = new Float32Array(nx * nz * 3), wet = new Float32Array(nx * nz), ao = new Float32Array(nx * nz);
    let allTop = true;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, x = cx0 + i * STEP, z = cz0 + j * STEP, h = hgt[(j + 1) * W2 + i + 1];
      if (h < WALL_TOP * 0.55) allTop = false;
      pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
      const hl = hgt[(j + 1) * W2 + i], hr = hgt[(j + 1) * W2 + i + 2], hd = hgt[j * W2 + i + 1], hu = hgt[(j + 2) * W2 + i + 1];
      let ax = hl - hr, ay = 2 * eps, az = hd - hu; const l = Math.hypot(ax, ay, az) * (flip ? -1 : 1); nor[k * 3] = ax / l; nor[k * 3 + 1] = ay / l; nor[k * 3 + 2] = az / l;
      if (flip) solid[k] = field.sdf(x, z) > 3.2 ? 1 : 0;
      wet[k] = field.wet(x, z);
      // kuytu gölgesi: çevresine göre çukur noktalar koyu
      const avg = (hl + hr + hd + hu) * 0.25; const cav = Math.max(0, avg - h);
      ao[k] = Math.max(0.45, 1 - cav * 1.8 - (h > 0.15 && h < 1.2 ? 0.12 : 0));
    }
    if (allTop && cx0 > x0 && cz0 > z0) { /* tamamen kaya tepesi: yine de çiz (kamera üstten bakıyor) */ }
    const idx = new (nx * nz > 65535 ? Uint32Array : Uint16Array)((nx - 1) * (nz - 1) * 6); let t = 0;
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      if (flip && ((solid[a] && solid[b] && solid[c] && solid[d]) || pos[a * 3 + 1] > 50 || pos[b * 3 + 1] > 50 || pos[c * 3 + 1] > 50 || pos[d * 3 + 1] > 50)) continue;
      if (!flip && opts.cullAbove && pos[a * 3 + 1] > opts.cullAbove && pos[b * 3 + 1] > opts.cullAbove && pos[c * 3 + 1] > opts.cullAbove && pos[d * 3 + 1] > opts.cullAbove) continue;
      // köşegeni yüksekliğe göre seç: daha yumuşak sırtlar
      if (Math.abs(pos[a * 3 + 1] - pos[d * 3 + 1]) < Math.abs(pos[b * 3 + 1] - pos[c * 3 + 1])) { if (flip) { idx[t++] = a; idx[t++] = d; idx[t++] = c; idx[t++] = a; idx[t++] = b; idx[t++] = d; } else { idx[t++] = a; idx[t++] = c; idx[t++] = d; idx[t++] = a; idx[t++] = d; idx[t++] = b; } }
      else if (flip) { idx[t++] = a; idx[t++] = b; idx[t++] = c; idx[t++] = b; idx[t++] = d; idx[t++] = c; }
      else { idx[t++] = a; idx[t++] = c; idx[t++] = b; idx[t++] = b; idx[t++] = c; idx[t++] = d; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('aWet', new THREE.BufferAttribute(wet, 1)); g.setAttribute('aAo', new THREE.BufferAttribute(ao, 1));
    g.setIndex(new THREE.BufferAttribute(t < idx.length ? idx.slice(0, t) : idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
    const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; group.add(mesh); meshes.push(mesh);
  }
  return { meshes, mat };
}

// ---------- sarkıt/dikit ve kaya parçaları (aynı kaya malzemesiyle) ----------
function rockGeo(seed, kind) {
  const NZ = makeNoise(seed);
  let g;
  if (kind === 'spike') { g = new THREE.ConeGeometry(0.55, 1, 10, 6, false); g.translate(0, 0.5, 0); }
  else { g = new THREE.IcosahedronGeometry(0.6, 2); }
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = NZ.fbm(x * 2.2 + 3, z * 2.2 + y * 1.7, 3);
    if (kind === 'spike') { const s = 1 + n * 0.45; p.setX(i, x * s + NZ.n2(y * 3, 1) * 0.06); p.setZ(i, z * s); }
    else { const s = 1 + n * 0.5; p.setXYZ(i, x * s, y * s * 0.62, z * s); }
  }
  g.computeVertexNormals(); return g;
}

export function scatterRocks(L, field, group, mat) {
  const { m } = L; const rnd = L.seedR;
  const kinds = [['spike', rockGeo(11, 'spike')], ['spike', rockGeo(23, 'spike')], ['boulder', rockGeo(37, 'boulder')], ['boulder', rockGeo(51, 'boulder')]];
  const lists = kinds.map(() => []);
  const Mx = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const tries = m.w * m.h * 26;
  for (let i = 0; i < tries; i++) {
    const x = -CELL * 2 + rnd() * (m.w * CELL + CELL * 2), z = rnd() * m.h * CELL;
    const d = field.sdf(x, z);
    if (d < 0.1 || d > 1.4) continue; // yalnız duvar diplerinde
    const ki = Math.floor(rnd() * kinds.length); const spike = kinds[ki][0] === 'spike';
    const h = field.height(x, z);
    const s = spike ? 0.45 + rnd() * 0.6 : 0.4 + rnd() * 0.9;
    Q.setFromAxisAngle(up, rnd() * 6.28);
    if (spike) { const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(rnd() - 0.5, 0, rnd() - 0.5).normalize(), (rnd() - 0.5) * 0.35); Q.multiply(tilt); }
    V.set(x, h - 0.08, z); Sc.set(s, spike ? s * (0.9 + rnd() * 1.0) : s, s);
    lists[ki].push(Mx.compose(V, Q, Sc).clone());
  }
  // tepe kenarlarından sarkan sivri kayalar (yukarıdan bakınca sarkıt hissi)
  for (let i = 0; i < m.w * m.h * 4; i++) {
    const x = rnd() * m.w * CELL, z = rnd() * m.h * CELL, d = field.sdf(x, z);
    if (d < 1.4 || d > 3.2) continue;
    const ki = Math.floor(rnd() * 2), s = 0.3 + rnd() * 0.35, h = field.height(x, z);
    Q.setFromAxisAngle(up, rnd() * 6.28); V.set(x, h - 0.2, z); Sc.set(s, s * (0.9 + rnd() * 0.9), s);
    lists[ki].push(Mx.compose(V, Q, Sc).clone());
  }
  kinds.forEach(([, g], i) => {
    if (!lists[i].length) return;
    const im = new THREE.InstancedMesh(g, mat, lists[i].length);
    lists[i].forEach((mm, k) => im.setMatrixAt(k, mm)); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere();
    im.castShadow = false; im.receiveShadow = true; group.add(im);
  });
}

// toz zerreleri: fener ışığında süzülen tanecikler
export function makeDust() {
  const n = 260; const g = new THREE.BufferGeometry(); const p = new Float32Array(n * 3), s = new Float32Array(n);
  for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - 0.5) * 16; p[i * 3 + 1] = Math.random() * 3.2; p[i * 3 + 2] = (Math.random() - 0.5) * 16; s[i] = Math.random(); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, c: { value: new THREE.Vector3() }, px: { value: window.devicePixelRatio || 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float seed; uniform float t; uniform vec3 c; uniform float px; varying float vA;
      void main(){ vec3 q = position; q.x += sin(t*0.3+seed*40.0)*0.6; q.z += cos(t*0.25+seed*31.0)*0.6; q.y = mod(q.y + t*0.08*(0.3+seed), 3.2);
      vec3 w = c + vec3(mod(q.x - c.x + 8.0, 16.0) - 8.0, q.y, mod(q.z - c.z + 8.0, 16.0) - 8.0);
      float dd = length(w.xz - c.xz); vA = (1.0 - smoothstep(3.0, 8.0, dd)) * (0.35 + 0.65*fract(seed*7.0)) * (0.6+0.4*sin(t*2.0+seed*20.0));
      vec4 mv = modelViewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = (14.0 + seed*12.0) * px / -mv.z; }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(1.0, 0.86, 0.62, smoothstep(0.5, 0.0, d) * vA * 0.55); }`,
  });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; return pts;
}

// Giriş ekranı için mağara tüneli: kameranın önünden uzaktaki ağza doğru kıvrılarak uzanır
export function makeMenuField() {
  const NZ = makeNoise(4242);
  const P = [[0, 4], [0.1, -4], [-0.4, -12], [0.5, -21], [0.6, -32]];
  function sdf(x, z) {
    const wx = x + NZ.fbm(x * 0.15, z * 0.15, 2) * 0.35, wz = z + NZ.fbm(z * 0.15 + 9, x * 0.15, 2) * 0.35;
    let best = 1e9; for (let i = 0; i < P.length - 1; i++) best = Math.min(best, segDist(wx, wz, P[i][0], P[i][1], P[i + 1][0], P[i + 1][1]));
    const r = 1.75 + NZ.fbm(x * 0.25 + 3, z * 0.25, 3) * 0.45 + (z < -26 ? (-26 - z) * 0.12 : 0);
    return best - r;
  }
  function height(x, z) {
    const d = sdf(x, z); const fine = NZ.fbm(x * 0.9, z * 0.9, 3), mid = NZ.fbm(x * 0.35 - 11, z * 0.35 + 3, 3);
    if (d <= 0) return 0.06 * fine + 0.03 * mid;
    const t = Math.min(1, d / 1.4); const prof = 1 - Math.pow(1 - t, 2.2);
    return prof * (5.5 + mid * 1.2) + fine * 0.4 * Math.min(1, d * 1.4);
  }
  function ceil(x, z) {
    const d = sdf(x, z), mid = NZ.fbm(x * 0.22 + 7, z * 0.22 - 5, 3), fine = NZ.fbm(x * 1.1 - 3, z * 1.1 + 8, 2);
    let c = 3.6 + mid * 0.5 - Math.max(0, fine - 0.25) * 1.3 + (z < -24 ? (-24 - z) * 0.35 : 0);
    if (d > 0) c -= Math.min(1.8, d * 1.1);
    return c;
  }
  return { sdf, height, ceil, wet: (x, z) => NZ.fbm(x * 0.15 + 40, z * 0.15 - 20, 3) };
}
