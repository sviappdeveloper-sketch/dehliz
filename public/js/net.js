// Dehliz — telefonlar arası çevrimiçi oda (PeerJS, MIT). Kuran telefon "ev sahibi"dir; diğerleri ona bağlanır,
// ev sahibi konumları herkese dağıtır. Bağlantı kurmak için PeerJS'in ücretsiz genel sunucusu, aktarım doğrudan telefonlar arası.
const ICE = [
  { urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:openrelay.metered.ca:80' },
  { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' },
];
const PFX = 'dehliz-v1-';
// deneme için başka bir PeerJS sunucusu seçilebilir (window.__peerOpts); telefonda PeerJS'in genel sunucusu kullanılır
const popts = () => ({ config: { iceServers: ICE }, debug: 0, ...(window.__peerOpts || {}) });
let libP;
function loadLib() {
  if (window.peerjs) return Promise.resolve(window.peerjs);
  if (!libP) libP = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'lib/peerjs.min.js'; s.onload = () => res(window.peerjs); s.onerror = () => rej(new Error('PeerJS yüklenemedi')); document.head.appendChild(s); });
  return libP;
}
const code5 = () => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)]; return s; };

export class Net {
  constructor() { this.h = {}; this.players = []; this.conns = new Map(); this.me = null; this.host = false; this.state = new Map(); this.closed = false; }
  on(ev, fn) { this.h[ev] = fn; return this; }
  emit(ev, ...a) { try { this.h[ev]?.(...a); } catch (e) { console.error(e); } }
  // ---------------- oda kur
  async create(name, hero) {
    const { Peer } = await loadLib();
    for (let tries = 0; tries < 4; tries++) {
      this.code = code5();
      try { await this._open(new Peer(PFX + this.code, popts())); break; }
      catch (e) { if (tries === 3 || !/unavailable|taken/i.test(e.type + ' ' + e.message)) throw e; }
    }
    this.host = true; this.me = 'host';
    this.players = [{ id: 'host', name, hero, team: 'A' }];
    this.peer.on('connection', (c) => this._guest(c));
    this.emit('lobby', this.players);
    return this.code;
  }
  _open(peer) {
    this.peer = peer;
    return new Promise((res, rej) => {
      const to = setTimeout(() => rej(new Error('Sunucuya bağlanılamadı')), 12000);
      peer.on('open', () => { clearTimeout(to); res(); });
      peer.on('error', (e) => { clearTimeout(to); rej(e); if (this.me) this.emit('error', e); });
      peer.on('disconnected', () => { if (!this.closed) try { peer.reconnect(); } catch (e) { } });
    });
  }
  _guest(c) {
    c.on('data', (m) => {
      if (m.t === 'hi') {
        if (this.started || this.players.length >= 4) { c.send({ t: 'full', started: !!this.started }); setTimeout(() => c.close(), 500); return; }
        const id = c.peer; this.conns.set(id, c);
        this.players.push({ id, name: String(m.name || 'Oyuncu').slice(0, 14), hero: m.hero, team: this.players.length % 2 ? 'B' : 'A' });
        this._lobby();
      } else if (m.t === 'p') { this.state.set(c.peer, m); }
      else if (m.t === 'fin') { this._fin(c.peer, m); }
    });
    c.on('close', () => { if (!this.conns.has(c.peer)) return; this.conns.delete(c.peer); const p = this.players.find(x => x.id === c.peer); this.players = this.players.filter(x => x.id !== c.peer); this.state.delete(c.peer);
      if (this.started) { this._all({ t: 'bye', id: c.peer }); this.emit('bye', c.peer, p); } else this._lobby(); });
  }
  _lobby() { this._all({ t: 'lobby', players: this.players }); this.emit('lobby', this.players); }
  _all(m) { for (const c of this.conns.values()) if (c.open) c.send(m); }
  setTeams(mode) { this.players.forEach((p, i) => p.team = mode === 'team' ? (i % 2 ? 'B' : 'A') : 'A'); this._lobby(); }
  // ev sahibi başlatır: herkes aynı tohumla aynı labirente girer
  start(cfg) {
    this.started = true; this.order = [];
    const msg = { t: 'start', cfg: { ...cfg, players: this.players } }; this._all(msg); this.emit('start', msg.cfg);
    clearInterval(this._iv); this._iv = setInterval(() => this._tick(), 100);
  }
  _tick() {
    const l = []; for (const [id, s] of this.state) l.push([id, s.x, s.z, s.r, s.a, s.hp]);
    if (l.length) { this._all({ t: 's', l }); this.emit('state', l); }
  }
  _fin(id, m) {
    if (this.order.includes(id)) return; this.order.push(id);
    const p = this.players.find(x => x.id === id); const ev = { t: 'fin', id, name: p?.name, team: p?.team, place: this.order.length };
    this._all(ev); this.emit('fin', ev);
  }
  // ---------------- odaya katıl
  async join(code, name, hero) {
    const { Peer } = await loadLib();
    this.code = code.toUpperCase().trim();
    await this._open(new Peer(popts()));
    this.me = this.peer.id;
    return new Promise((res, rej) => {
      const c = this.peer.connect(PFX + this.code, { reliable: true }); this.hc = c;
      const to = setTimeout(() => rej(new Error('Oda bulunamadı ya da bağlantı kurulamadı')), 15000);
      this.peer.on('error', (e) => { if (/peer-unavailable/.test(e.type)) { clearTimeout(to); rej(new Error('Bu kodla bir oda yok')); } });
      c.on('open', () => { c.send({ t: 'hi', name, hero }); });
      c.on('data', (m) => {
        if (m.t === 'full') { clearTimeout(to); rej(new Error(m.started ? 'Oyun başlamış' : 'Oda dolu (en çok 4 kişi)')); return; }
        if (m.t === 'lobby') { clearTimeout(to); this.players = m.players; this.emit('lobby', m.players); res(this.code); }
        else if (m.t === 'start') { this.started = true; this.players = m.cfg.players; this.emit('start', m.cfg); }
        else if (m.t === 's') this.emit('state', m.l);
        else if (m.t === 'fin') this.emit('fin', m);
        else if (m.t === 'bye') this.emit('bye', m.id, this.players.find(x => x.id === m.id));
      });
      c.on('close', () => { if (!this.closed) this.emit('closed', 'Ev sahibiyle bağlantı koptu'); });
    });
  }
  // ---------------- oyun içinde
  sendPos(s) {
    if (this.host) this.state.set('host', s);
    else if (this.hc?.open) this.hc.send({ t: 'p', ...s });
  }
  finished(time) {
    if (this.host) this._fin('host', { time }); else if (this.hc?.open) this.hc.send({ t: 'fin', time });
  }
  close() { this.closed = true; clearInterval(this._iv); try { this.peer?.destroy(); } catch (e) { } }
}
