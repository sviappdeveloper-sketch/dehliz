// Dehliz — tohumlu labirent üretimi ve yerleşim
import { CREATURES, TIERS, MERCHANT_STOCK } from './data.js';

export function rng(seed) {
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.int = (lo, hi) => lo + Math.floor(f() * (hi - lo + 1));
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
  return f;
}

// duvar bitleri
export const N = 1, E = 2, S = 4, W = 8;
const DX = { [N]: 0, [E]: 1, [S]: 0, [W]: -1 };
const DY = { [N]: -1, [E]: 0, [S]: 1, [W]: 0 };
const OPP = { [N]: S, [E]: W, [S]: N, [W]: E };
export const DIRS = [N, E, S, W];

export class Maze {
  constructor(w, h) {
    this.w = w; this.h = h;
    this.cells = new Uint8Array(w * h).fill(N | E | S | W);
  }
  idx(x, y) { return y * this.w + x; }
  inside(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  wall(x, y, d) { return (this.cells[this.idx(x, y)] & d) !== 0; }
  open(x, y, d) {
    this.cells[this.idx(x, y)] &= ~d;
    const nx = x + DX[d], ny = y + DY[d];
    if (this.inside(nx, ny)) this.cells[this.idx(nx, ny)] &= ~OPP[d];
  }
  close(x, y, d) {
    this.cells[this.idx(x, y)] |= d;
    const nx = x + DX[d], ny = y + DY[d];
    if (this.inside(nx, ny)) this.cells[this.idx(nx, ny)] |= OPP[d];
  }
  neighbors(x, y) {
    const out = [];
    for (const d of DIRS) if (!this.wall(x, y, d)) { const nx = x + DX[d], ny = y + DY[d]; if (this.inside(nx, ny)) out.push([nx, ny, d]); }
    return out;
  }
  degree(x, y) { let c = 0; for (const d of DIRS) if (!this.wall(x, y, d)) c++; return c; }
  // BFS mesafe haritası
  bfs(sx, sy) {
    const dist = new Int32Array(this.w * this.h).fill(-1);
    const q = [sx, sy]; dist[this.idx(sx, sy)] = 0; let h = 0;
    while (h < q.length) {
      const x = q[h++], y = q[h++]; const d0 = dist[this.idx(x, y)];
      for (const [nx, ny] of this.neighbors(x, y)) { const i = this.idx(nx, ny); if (dist[i] < 0) { dist[i] = d0 + 1; q.push(nx, ny); } }
    }
    return dist;
  }
  path(sx, sy, tx, ty) {
    const dist = this.bfs(tx, ty); if (dist[this.idx(sx, sy)] < 0) return null;
    const p = [[sx, sy]]; let x = sx, y = sy;
    while (!(x === tx && y === ty)) {
      let best = null;
      for (const [nx, ny] of this.neighbors(x, y)) { const v = dist[this.idx(nx, ny)]; if (v >= 0 && v < dist[this.idx(x, y)]) { best = [nx, ny]; break; } }
      if (!best) break; [x, y] = best; p.push(best);
    }
    return p;
  }
}

function carve(m, r) {
  // yinelemeli geri izleme (uzun, kıvrımlı koridorlar)
  const seen = new Uint8Array(m.w * m.h);
  const stack = [[r.int(0, m.w - 1), r.int(0, m.h - 1)]];
  seen[m.idx(...stack[0])] = 1;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const opts = r.shuffle(DIRS.slice()).filter(d => { const nx = x + DX[d], ny = y + DY[d]; return m.inside(nx, ny) && !seen[m.idx(nx, ny)]; });
    if (!opts.length) { stack.pop(); continue; }
    // ara sıra aynı yönde devam et: daha uzun koridorlar
    const d = opts[0];
    m.open(x, y, d); const nx = x + DX[d], ny = y + DY[d];
    seen[m.idx(nx, ny)] = 1; stack.push([nx, ny]);
  }
}

function braid(m, r, p) {
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (m.degree(x, y) === 1 && r() < p) {
      const opts = DIRS.filter(d => m.wall(x, y, d) && m.inside(x + DX[d], y + DY[d]));
      if (opts.length) m.open(x, y, r.pick(opts));
    }
  }
}

function sideCells(m, side) {
  const out = [];
  if (side === W) for (let y = 0; y < m.h; y++) out.push([0, y, W]);
  if (side === E) for (let y = 0; y < m.h; y++) out.push([m.w - 1, y, E]);
  if (side === N) for (let x = 0; x < m.w; x++) out.push([x, 0, N]);
  if (side === S) for (let x = 0; x < m.w; x++) out.push([x, m.h - 1, S]);
  return out;
}

// Tüm bölüm: labirent + giriş/çıkışlar + nesneler
export function buildLevel(P, opts = {}) {
  const r = rng(opts.seed ?? P.seed);
  const m = new Maze(P.w, P.h);
  carve(m, r); braid(m, r, P.braid);

  // giriş batı kenarında (ortaya yakın), doğru çıkış uzak kenarda
  const ey = r.int(Math.floor(m.h * 0.25), Math.floor(m.h * 0.75));
  const entry = { x: 0, y: ey, d: W };
  const dist = m.bfs(entry.x, entry.y);
  const border = [...sideCells(m, E), ...sideCells(m, N), ...sideCells(m, S)].filter(([x, y]) => !(x === 0));
  border.sort((a, b) => dist[m.idx(b[0], b[1])] - dist[m.idx(a[0], a[1])]);
  // doğru çıkış: en uzak %15'ten rastgele
  const far = border.slice(0, Math.max(3, Math.floor(border.length * 0.15)));
  const ex = r.pick(far);
  const exits = [{ x: ex[0], y: ex[1], d: ex[2], real: true }];
  // sahte çıkışlar: doğru çıkıştan uzak, birbirinden ayrık kenar hücreleri
  const cand = r.shuffle(border.filter(([x, y]) => Math.abs(x - ex[0]) + Math.abs(y - ex[1]) > Math.max(4, m.w * 0.35) && dist[m.idx(x, y)] > m.w * 0.6));
  for (const c of cand) {
    if (exits.length > P.fakeExits) break;
    if (exits.every(e => Math.abs(e.x - c[0]) + Math.abs(e.y - c[1]) > 4)) exits.push({ x: c[0], y: c[1], d: c[2], real: false });
  }

  const realPath = m.path(entry.x, entry.y, exits[0].x, exits[0].y) || [];
  const onPath = new Set(realPath.map(([x, y]) => m.idx(x, y)));
  const used = new Set([m.idx(entry.x, entry.y), m.idx(entry.x + 1, entry.y)]);
  for (const e of exits) used.add(m.idx(e.x, e.y));
  const free = [];
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (!used.has(m.idx(x, y))) free.push([x, y]);
  r.shuffle(free);
  const take = (filter) => { for (let i = 0; i < free.length; i++) { const c = free[i]; if (!filter || filter(c)) { free.splice(i, 1); used.add(m.idx(c[0], c[1])); return c; } } return null; };
  const d = (c) => dist[m.idx(c[0], c[1])];
  const maxD = Math.max(...dist);

  const objs = [];
  // tüccarlar: yolun ortalarında, ana yola yakın
  for (let i = 0; i < P.merchants; i++) {
    const t = (i + 1) / (P.merchants + 1);
    const c = take(c => onPath.has(m.idx(c[0], c[1])) && Math.abs(d(c) / maxD - t) < 0.18 && m.degree(c[0], c[1]) <= 2) || take();
    if (c) objs.push({ kind: 'merchant', x: c[0], y: c[1], stock: MERCHANT_STOCK.map(s => ({ ...s })) });
  }
  // ölü uçlara sandık ve altın
  const deadEnds = free.filter(c => m.degree(c[0], c[1]) === 1);
  for (let i = 0; i < P.chests; i++) { const c = take(c => m.degree(c[0], c[1]) === 1 && d(c) > 3); if (c) objs.push({ kind: 'chest', x: c[0], y: c[1], gold: 30 + Math.round(P.n * 3 + r() * 40) }); }
  for (let i = 0; i < P.kits; i++) { const c = take(c => d(c) > 2); if (c) objs.push({ kind: 'kit', x: c[0], y: c[1] }); }
  for (let i = 0; i < P.food; i++) { const c = take(c => d(c) > 2); if (c) objs.push({ kind: 'food', x: c[0], y: c[1] }); }
  for (let i = 0; i < P.goldPiles; i++) { const c = take(); if (c) objs.push({ kind: 'gold', x: c[0], y: c[1], gold: 6 + Math.round(P.n * 0.8 + r() * 10) }); }
  for (let i = 0; i < P.traps; i++) { const c = take(c => d(c) > 3 && m.degree(c[0], c[1]) === 2); if (c) objs.push({ kind: 'trap', x: c[0], y: c[1], phase: r() * 3 }); }

  // yaratıklar: girişten uzaklaştıkça yoğun
  const tier = TIERS[P.tier];
  const mobs = [];
  for (let i = 0; i < P.creatures; i++) {
    const c = take(c => d(c) > 4) || take(c => d(c) > 2); if (!c) break;
    let type = r.pick(tier.pool);
    // ilk bölümlerde zayıf yaratıklar
    if (P.n <= 3 && r() < 0.6) type = tier.pool[0];
    mobs.push({ type, x: c[0], y: c[1] });
  }
  // sahte çıkışlarda pusu
  for (const e of exits) if (!e.real) e.ambush = Math.min(4, 1 + Math.floor(P.n / 12));
  // boss: doğru çıkışın önünde bekler
  let boss = null;
  if (P.boss && realPath.length > 3) {
    const bc = realPath[realPath.length - 3];
    boss = { ...tier.boss, x: bc[0], y: bc[1] };
  }
  // dekor: ölü uçlarda ve rastgele
  const deco = [];
  for (const c of deadEnds) if (!used.has(m.idx(c[0], c[1])) && r() < 0.55) deco.push({ x: c[0], y: c[1], k: r.pick(['barrel_large', 'crates_stacked', 'barrel_small_stack', 'rubble_large', 'keg', 'trunk_small_A', 'box_small']) });
  // meşaleler: duvar yüzlerine
  const torches = [];
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (r() < 0.16) { const ds = DIRS.filter(dd => m.wall(x, y, dd)); if (ds.length) torches.push({ x, y, d: r.pick(ds) }); }
  }
  return { m, entry, exits, objs, mobs, boss, deco, torches, realPath, dist, P, seedR: r };
}
