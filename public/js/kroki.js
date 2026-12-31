import { CELL } from './data.js';
// Dehliz — yukarıdan kroki (parşömen) ve mini harita çizimi
import { N, E, S, W } from './maze.js';

export function drawKroki(canvas, L, opts = {}) {
  const { m } = L; const pad = 46;
  const maxW = opts.w || 900, maxH = opts.h || 900;
  const cs = Math.floor(Math.min((maxW - pad * 2) / (m.w + 0.8), (maxH - pad * 2) / m.h));
  const W_ = Math.round(cs * (m.w + 0.8) + pad * 2), H_ = cs * m.h + pad * 2;
  canvas.width = W_; canvas.height = H_;
  const x = canvas.getContext('2d');
  // parşömen zemini
  const g = x.createRadialGradient(W_ / 2, H_ / 2, 40, W_ / 2, H_ / 2, Math.max(W_, H_) * 0.7);
  g.addColorStop(0, '#f1dfb3'); g.addColorStop(0.7, '#dcc08a'); g.addColorStop(1, '#a8834e');
  x.fillStyle = g; x.fillRect(0, 0, W_, H_);
  // lekeler
  const rnd = mulberry(L.P.seed + 5);
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(120,80,30,${0.03 + rnd() * 0.05})`; x.beginPath(); x.arc(rnd() * W_, rnd() * H_, 10 + rnd() * 60, 0, 7); x.fill(); }
  x.strokeStyle = 'rgba(90,55,20,.55)'; x.lineWidth = 6; x.strokeRect(10, 10, W_ - 20, H_ - 20);
  const ox = pad + cs * 0.8, oy = pad;
  // izlenen yol (opsiyonel)
  if (opts.explored) { x.fillStyle = 'rgba(255,240,200,.55)'; for (let yy = 0; yy < m.h; yy++) for (let xx = 0; xx < m.w; xx++) if (opts.explored[m.idx(xx, yy)]) x.fillRect(ox + xx * cs, oy + yy * cs, cs, cs); }
  // duvarlar: mürekkep
  x.strokeStyle = '#3b230e'; x.lineCap = 'round'; x.lineWidth = Math.max(2, cs * 0.16);
  const isEntry = (xx, yy, d) => xx === L.entry.x && yy === L.entry.y && d === L.entry.d;
  const exitAt = (xx, yy, d) => L.exits.find(e => e.x === xx && e.y === yy && e.d === d);
  x.beginPath();
  const jit = () => (rnd() - 0.5) * cs * 0.04;
  for (let yy = 0; yy < m.h; yy++) for (let xx = 0; xx < m.w; xx++) {
    const px = ox + xx * cs, py = oy + yy * cs;
    const seg = (a, b, c, d) => { x.moveTo(a + jit(), b + jit()); x.lineTo(c + jit(), d + jit()); };
    if (m.wall(xx, yy, N) && !isEntry(xx, yy, N) && !exitAt(xx, yy, N)) seg(px, py, px + cs, py);
    if (m.wall(xx, yy, W) && !isEntry(xx, yy, W) && !exitAt(xx, yy, W)) seg(px, py, px, py + cs);
    if (xx === m.w - 1 && m.wall(xx, yy, E) && !exitAt(xx, yy, E)) seg(px + cs, py, px + cs, py + cs);
    if (yy === m.h - 1 && m.wall(xx, yy, S) && !exitAt(xx, yy, S)) seg(px, py + cs, px + cs, py + cs);
  }
  x.stroke();
  const cxp = (c) => ox + c.x * cs + cs / 2, cyp = (c) => oy + c.y * cs + cs / 2;
  // tüccarlar
  if (opts.merchants !== false) for (const o of L.objs) if (o.kind === 'merchant') { emoji(x, '🛒', cxp(o), cyp(o), cs * 0.62); }
  // tehlikeli kapılar: sahte çıkışlar sadece kapı olarak çizilir (hangisi doğru, sadece işaret söyler)
  for (const e of L.exits) {
    const ex = cxp(e) + (e.d === E ? cs / 2 : e.d === W ? -cs / 2 : 0), ey = cyp(e) + (e.d === S ? cs / 2 : e.d === N ? -cs / 2 : 0);
    x.fillStyle = '#5a3a1a'; x.fillRect(ex - cs * 0.22, ey - cs * 0.22, cs * 0.44, cs * 0.44);
    if (e.real) {
      // kırmızı çarpı + parıltı
      x.save(); x.shadowColor = 'rgba(220,30,10,.8)'; x.shadowBlur = 14; x.strokeStyle = '#c41a0c'; x.lineWidth = Math.max(3, cs * 0.18);
      const r = cs * 0.5; x.beginPath(); x.moveTo(ex - r, ey - r); x.lineTo(ex + r, ey + r); x.moveTo(ex + r, ey - r); x.lineTo(ex - r, ey + r); x.stroke(); x.restore();
      label(x, 'ÇIKIŞ', ex, ey + (e.d === S ? -cs * 0.95 : cs * 0.95), cs, '#a3120a');
    }
  }
  // giriş
  const gx = ox - cs * 0.55, gy = cyp(L.entry);
  x.fillStyle = '#1f7a2a'; x.beginPath(); x.moveTo(gx - cs * 0.3, gy - cs * 0.3); x.lineTo(gx + cs * 0.45, gy); x.lineTo(gx - cs * 0.3, gy + cs * 0.3); x.closePath(); x.fill();
  label(x, 'GİRİŞ', gx + cs * 0.1, gy - cs * 0.85, cs, '#1f6a25');
  if (L.boss) emoji(x, '💀', ox + L.boss.x * cs + cs / 2, oy + L.boss.y * cs + cs / 2, cs * 0.7);
  // oyuncu (harita parşömeni)
  if (opts.player) { const p = opts.player; x.fillStyle = '#1550c8'; x.beginPath(); x.arc(ox + p.x / CELL * cs, oy + p.z / CELL * cs, cs * 0.22, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 2; x.stroke(); }
  // pusula
  x.fillStyle = 'rgba(60,35,12,.8)'; x.font = `900 ${Math.round(cs * 0.6 + 8)}px Rubik,sans-serif`; x.textAlign = 'right'; x.font = `900 ${Math.round(cs * 0.4 + 7)}px Rubik,sans-serif`; x.fillText('K ↑', W_ - 10, Math.round(cs * 0.4 + 10));
  return { cs, ox, oy };
}
function label(x, t, px, py, cs, col) { x.font = `900 ${Math.max(12, Math.round(cs * 0.5))}px Rubik,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  { const w = x.measureText(t).width / 2 + 6, h = Math.max(12, cs * 0.5) / 2 + 4, W = x.canvas.width / (x.getTransform().a || 1), H = x.canvas.height / (x.getTransform().d || 1); px = Math.max(w, Math.min(W - w, px)); py = Math.max(h, Math.min(H - h, py)); } x.lineWidth = 4; x.strokeStyle = 'rgba(241,223,179,.9)'; x.strokeText(t, px, py); x.fillStyle = col; x.fillText(t, px, py); }
function emoji(x, e, px, py, s) { x.font = `${Math.round(s)}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e, px, py); }
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// mini harita: sadece keşfedilen yerler, oyuncu ortada
export function drawMini(canvas, game) {
  const x = canvas.getContext('2d'); const W_ = canvas.width, H_ = canvas.height; const m = game.m;
  x.clearRect(0, 0, W_, H_);
  const cs = 13; const p = game.pl.pos; const cxp = W_ / 2 - p.x / 4 * cs, cyp = H_ / 2 - p.z / 4 * cs;
  x.save(); x.beginPath(); x.roundRect(0, 0, W_, H_, 10); x.clip();
  x.fillStyle = 'rgba(255,220,160,.16)';
  for (let yy = 0; yy < m.h; yy++) for (let xx = 0; xx < m.w; xx++) if (game.explored[m.idx(xx, yy)]) x.fillRect(cxp + xx * cs, cyp + yy * cs, cs, cs);
  x.strokeStyle = 'rgba(255,214,150,.85)'; x.lineWidth = 2; x.beginPath();
  for (let yy = 0; yy < m.h; yy++) for (let xx = 0; xx < m.w; xx++) {
    if (!game.explored[m.idx(xx, yy)]) continue; const px = cxp + xx * cs, py = cyp + yy * cs;
    if (m.wall(xx, yy, N)) { x.moveTo(px, py); x.lineTo(px + cs, py); } if (m.wall(xx, yy, W)) { x.moveTo(px, py); x.lineTo(px, py + cs); }
    if (m.wall(xx, yy, E)) { x.moveTo(px + cs, py); x.lineTo(px + cs, py + cs); } if (m.wall(xx, yy, S)) { x.moveTo(px, py + cs); x.lineTo(px + cs, py + cs); }
  }
  x.stroke();
  for (const mc of game.merchants) { const gx = Math.floor(mc.pos.x / CELL), gy = Math.floor(mc.pos.z / CELL); if (game.explored[m.idx(gx, gy)]) { x.font = '11px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🛒', cxp + mc.pos.x / CELL * cs, cyp + mc.pos.z / CELL * cs); } }
  for (const b of game.bots) if (b.alive && !b.finished) { x.fillStyle = b.team === 'A' ? '#7fffa0' : '#ff8a7a'; x.beginPath(); x.arc(cxp + b.pos.x / 4 * cs, cyp + b.pos.z / 4 * cs, 3, 0, 7); x.fill(); }
  // oyuncu oku
  x.translate(W_ / 2, H_ / 2); x.rotate(-game.pl.rot + Math.PI); x.fillStyle = '#ffb63b'; x.beginPath(); x.moveTo(0, -7); x.lineTo(5, 5); x.lineTo(0, 2); x.lineTo(-5, 5); x.closePath(); x.fill();
  x.restore();
}
