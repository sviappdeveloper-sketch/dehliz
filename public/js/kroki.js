import { CELL } from './data.js';
// Dehliz — yukarıdan kroki (parşömen) ve mini harita çizimi
import { N, E, S, W } from './maze.js';

export function drawKroki(canvas, L, opts = {}) {
  const { m } = L; const pad = Math.round(Math.min(opts.w || 900, opts.h || 900) * 0.11);
  const maxW = opts.w || 900, maxH = opts.h || 900;
  const cs = Math.floor(Math.min((maxW - pad * 2) / (m.w + 0.8), (maxH - pad * 2) / m.h));
  const W_ = Math.round(cs * (m.w + 0.8) + pad * 2), H_ = cs * m.h + pad * 2;
  canvas.width = W_; canvas.height = H_;
  const x = canvas.getContext('2d');
  // eski harita: yırtık kenarlı, kenarları yanık, lekeli parşömen
  const rnd = mulberry(L.P.seed + 5);
  const edge = []; const step = 18, j = (a) => (rnd() - 0.5) * a;
  for (let px = 8; px < W_ - 8; px += step) edge.push([px, 8 + j(10)]);
  for (let py = 8; py < H_ - 8; py += step) edge.push([W_ - 8 + j(10), py]);
  for (let px = W_ - 8; px > 8; px -= step) edge.push([px, H_ - 8 + j(10)]);
  for (let py = H_ - 8; py > 8; py -= step) edge.push([8 + j(10), py]);
  x.save(); x.beginPath(); edge.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.clip();
  const g = x.createRadialGradient(W_ / 2, H_ / 2, 40, W_ / 2, H_ / 2, Math.max(W_, H_) * 0.72);
  g.addColorStop(0, '#e9d3a0'); g.addColorStop(0.6, '#d3b27a'); g.addColorStop(0.9, '#a97f48'); g.addColorStop(1, '#6e4a22');
  x.fillStyle = g; x.fillRect(0, 0, W_, H_);
  for (let i = 0; i < 46; i++) { x.fillStyle = `rgba(110,70,25,${0.03 + rnd() * 0.06})`; x.beginPath(); x.arc(rnd() * W_, rnd() * H_, 8 + rnd() * 70, 0, 7); x.fill(); }
  for (let i = 0; i < 3; i++) { const cx = rnd() * W_, cy = rnd() * H_, r = 30 + rnd() * 50; x.strokeStyle = `rgba(100,60,20,${0.12 + rnd() * 0.1})`; x.lineWidth = 3 + rnd() * 4; x.beginPath(); x.arc(cx, cy, r, rnd() * 6, rnd() * 6 + 4.5); x.stroke(); }
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(60,35,10,${rnd() * 0.08})`; x.fillRect(rnd() * W_, rnd() * H_, 1 + rnd() * 2, 1 + rnd() * 2); }
  // yanık kenar
  x.lineJoin = 'round'; for (let w = 26; w > 0; w -= 6) { x.strokeStyle = `rgba(55,30,8,${0.09 + (26 - w) * 0.012})`; x.lineWidth = w; x.beginPath(); edge.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.stroke(); }
  x.restore();
  const ox = pad + cs * 0.8, oy = pad;
  // izlenen yol (opsiyonel)
  if (opts.explored) { x.fillStyle = 'rgba(255,240,200,.55)'; for (let yy = 0; yy < m.h; yy++) for (let xx = 0; xx < m.w; xx++) if (opts.explored[m.idx(xx, yy)]) x.fillRect(ox + xx * cs, oy + yy * cs, cs, cs); }
  // duvarlar: mürekkep
  x.strokeStyle = 'rgba(52,30,10,.88)'; x.lineCap = 'round'; x.lineWidth = Math.max(2, cs * 0.15);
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
  // kenardaki açıklığın dış noktası ve dışa doğru yönü
  const DV = { [N]: [0, -1], [S]: [0, 1], [E]: [1, 0], [W]: [-1, 0] };
  const mouth = (c, k) => { const [dx, dy] = DV[c.d]; return [cxp(c) + dx * cs * k, cyp(c) + dy * cs * k, dx, dy]; };
  // doğru yol: girişten çıkışa ayak izleri
  const real = L.exits.find(e => e.real);
  if (real && opts.steps !== false) {
    const cells = m.path(L.entry.x, L.entry.y, real.x, real.y) || [];
    const pts = [mouth(L.entry, 1.15).slice(0, 2), ...cells.map(c => [cxp({ x: c[0], y: c[1] }), cyp({ x: c[0], y: c[1] })]), mouth(real, 0.55).slice(0, 2)];
    const step = cs * 0.44; let carry = step * 0.5, side = 1;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i]; const len = Math.hypot(bx - ax, by - ay); if (!len) continue; const ux = (bx - ax) / len, uy = (by - ay) / len;
      for (let t = carry; t < len; t += step) { foot(x, ax + ux * t - uy * side * cs * 0.1, ay + uy * t + ux * side * cs * 0.1, Math.atan2(uy, ux), cs, side); side = -side; carry = t + step - len; }
      if (carry < 0) carry = 0;
    }
  }
  // giriş oku: dışarıdan içeri
  { const [mx, my, dx, dy] = mouth(L.entry, 1.3); arrow(x, mx - dx * cs * 0.6, my - dy * cs * 0.6, -dx, -dy, cs * 1.1, '#24502a', rnd); }
  // çıkış oku: içeriden dışarı (diğer açıklıklar işaretsiz: oradan çıkmak tehlikeli)
  if (real) { const [mx, my, dx, dy] = mouth(real, 0.45); arrow(x, mx, my, dx, dy, cs * 1.1, '#7a1a0e', rnd); }
  if (L.boss) emoji(x, '💀', ox + L.boss.x * cs + cs / 2, oy + L.boss.y * cs + cs / 2, cs * 0.7);
  // oyuncu (harita parşömeni)
  if (opts.player) { const p = opts.player; x.fillStyle = '#1550c8'; x.beginPath(); x.arc(ox + p.x / CELL * cs, oy + p.z / CELL * cs, cs * 0.22, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 2; x.stroke(); }
  // pusula
  compass(x, W_ - pad * 0.62, pad * 0.62, pad * 0.48);
  return { cs, ox, oy };
}
function label(x, t, px, py, cs, col) { x.font = `900 ${Math.max(12, Math.round(cs * 0.5))}px Rubik,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  { const w = x.measureText(t).width / 2 + 6, h = Math.max(12, cs * 0.5) / 2 + 4, W = x.canvas.width / (x.getTransform().a || 1), H = x.canvas.height / (x.getTransform().d || 1); px = Math.max(w, Math.min(W - w, px)); py = Math.max(h, Math.min(H - h, py)); } x.lineWidth = 4; x.strokeStyle = 'rgba(241,223,179,.9)'; x.strokeText(t, px, py); x.fillStyle = col; x.fillText(t, px, py); }
// eski harita oku: mürekkeple elle çizilmiş gövde, tüylü kuyruk, dolu uç
function arrow(x, px, py, dx, dy, len, ink, rnd) {
  const a = Math.atan2(dy, dx); x.save(); x.translate(px, py); x.rotate(a); x.strokeStyle = ink; x.fillStyle = ink; x.lineCap = 'round'; x.lineJoin = 'round';
  const wob = () => (rnd() - 0.5) * len * 0.03;
  x.lineWidth = Math.max(3, len * 0.09); x.beginPath(); x.moveTo(len * 0.08, wob()); x.quadraticCurveTo(len * 0.45, len * 0.05 + wob(), len * 0.7, wob()); x.stroke();
  x.beginPath(); x.moveTo(len, 0); x.lineTo(len * 0.62, -len * 0.26); x.quadraticCurveTo(len * 0.7, 0, len * 0.62, len * 0.26); x.closePath(); x.fill();
  x.lineWidth = Math.max(1.5, len * 0.035); for (let i = 0; i < 3; i++) { const t = len * (0.06 + i * 0.09); x.beginPath(); x.moveTo(t, 0); x.lineTo(t - len * 0.12, -len * 0.16); x.moveTo(t, 0); x.lineTo(t - len * 0.12, len * 0.16); x.stroke(); }
  x.restore();
}
// pusula gülü (kuzey kolu koyu)
function compass(x, cx, cy, r) {
  x.save(); x.translate(cx, cy); x.strokeStyle = 'rgba(50,28,8,.8)'; x.lineWidth = 1.5;
  x.beginPath(); x.arc(0, 0, r * 0.78, 0, 7); x.stroke(); x.beginPath(); x.arc(0, 0, r * 0.62, 0, 7); x.stroke();
  for (let i = 0; i < 8; i++) { const L = i % 2 ? r * 0.55 : r, w = i % 2 ? r * 0.1 : r * 0.16; x.save(); x.rotate(i * Math.PI / 4);
    x.fillStyle = i === 0 ? 'rgba(90,20,10,.85)' : i % 2 ? 'rgba(70,45,20,.55)' : 'rgba(50,28,8,.75)'; x.beginPath(); x.moveTo(0, -L); x.lineTo(w, 0); x.lineTo(0, w * 0.6); x.lineTo(-w, 0); x.closePath(); x.fill(); x.restore(); }
  x.restore();
}
// tek ayak izi: taban, topuk ve parmaklar
function foot(x, px, py, a, cs, side) {
  x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = 'rgba(70,38,12,.7)'; const L = cs * 0.21, W = cs * 0.075;
  x.beginPath(); x.ellipse(L * 0.15, 0, L * 0.42, W, 0, 0, 7); x.fill();
  x.beginPath(); x.ellipse(-L * 0.42, 0, L * 0.2, W * 0.85, 0, 0, 7); x.fill();
  for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(L * 0.62, (i - 1.5) * W * 0.5 * side, W * 0.24, 0, 7); x.fill(); }
  x.restore();
}
function emoji(x, e, px, py, s) { x.font = `${Math.round(s)}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e, px, py); }
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// mini harita: sadece keşfedilen yerler, oyuncu ortada
export function drawMini(canvas, game) {
  // labirentin tamamı: duvarlar bir kez çizilir; üstüne oyuncu, yaratıklar ve rakipler noktalar hâlinde
  const x = canvas.getContext('2d'); const W_ = canvas.width, H_ = canvas.height; const m = game.m;
  const k = (Math.min(W_, H_) - 14) / (Math.max(m.w, m.h) * CELL), ox = (W_ - m.w * CELL * k) / 2, oy = (H_ - m.h * CELL * k) / 2;
  const P = (wx, wz) => [Math.max(3, Math.min(W_ - 3, ox + wx * k)), Math.max(3, Math.min(H_ - 3, oy + wz * k))];
  if (!game._miniBg || game._miniBg.width !== W_) {
    const bg = document.createElement('canvas'); bg.width = W_; bg.height = H_; const b = bg.getContext('2d'); const cs = CELL * k;
    b.strokeStyle = 'rgba(255,214,150,.85)'; b.lineWidth = Math.max(1.2, cs * 0.14); b.lineCap = 'round'; b.beginPath();
    const isEntry = (xx, yy, d) => xx === game.L.entry.x && yy === game.L.entry.y && d === game.L.entry.d;
    const isExit = (xx, yy, d) => game.L.exits.some(e => e.x === xx && e.y === yy && e.d === d);
    for (let yy = 0; yy < m.h; yy++) for (let xx = 0; xx < m.w; xx++) {
      const px = ox + xx * cs, py = oy + yy * cs;
      if (m.wall(xx, yy, N) && !isEntry(xx, yy, N) && !isExit(xx, yy, N)) { b.moveTo(px, py); b.lineTo(px + cs, py); }
      if (m.wall(xx, yy, W) && !isEntry(xx, yy, W) && !isExit(xx, yy, W)) { b.moveTo(px, py); b.lineTo(px, py + cs); }
      if (xx === m.w - 1 && m.wall(xx, yy, E) && !isExit(xx, yy, E)) { b.moveTo(px + cs, py); b.lineTo(px + cs, py + cs); }
      if (yy === m.h - 1 && m.wall(xx, yy, S) && !isExit(xx, yy, S)) { b.moveTo(px, py + cs); b.lineTo(px + cs, py + cs); }
    }
    b.stroke();
    // doğru çıkış: küçük kırmızı ok
    const re = game.L.exits.find(e => e.real);
    if (re) { const dx = re.d === E ? 1 : re.d === W ? -1 : 0, dy = re.d === S ? 1 : re.d === N ? -1 : 0; const cx = ox + (re.x + 0.5 + dx * 0.5) * cs, cy = oy + (re.y + 0.5 + dy * 0.5) * cs;
      b.save(); b.translate(cx, cy); b.rotate(Math.atan2(dy, dx)); b.fillStyle = '#ff4a3a'; b.beginPath(); b.moveTo(cs * 0.55, 0); b.lineTo(-cs * 0.1, -cs * 0.35); b.lineTo(-cs * 0.1, cs * 0.35); b.closePath(); b.fill(); b.restore(); }
    game._miniBg = bg;
  }
  x.clearRect(0, 0, W_, H_); x.drawImage(game._miniBg, 0, 0);
  const dot = (wx, wz, r, col) => { const [px, py] = P(wx, wz); x.fillStyle = col; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); x.lineWidth = 1; x.strokeStyle = 'rgba(0,0,0,.6)'; x.stroke(); };
  // yaratıklar ve düşmanlar: kırmızı; insan düşmanlar turuncu; bölüm bekçisi mor ve büyük
  for (const mb of game.mobs) { if (!mb.alive || !mb.mesh.visible) continue; if (mb.boss) dot(mb.pos.x, mb.pos.z, 4.2, '#c45bff'); else dot(mb.pos.x, mb.pos.z, 2.4, mb.d.model.startsWith('skel') ? '#ff9a2a' : '#ff3b30'); }
  for (const b of game.bots) if (b.alive && !b.finished) dot(b.pos.x, b.pos.z, 3, b.team === 'A' ? '#7fffa0' : '#ffe14a');
  // oyuncu: mavi-beyaz ok
  const [px, py] = P(game.pl.pos.x, game.pl.pos.z);
  x.save(); x.translate(px, py); x.rotate(-game.pl.rot + Math.PI); x.fillStyle = '#4fd2ff'; x.strokeStyle = '#fff'; x.lineWidth = 1.5;
  x.beginPath(); x.moveTo(0, -7); x.lineTo(5, 5); x.lineTo(0, 2); x.lineTo(-5, 5); x.closePath(); x.fill(); x.stroke(); x.restore();
}
