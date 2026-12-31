// Dehliz — yordamsal sesler ve mağara müziği (WebAudio, dosya gerekmez)
let BUF = {}, LAST = {}, curMode = null, bossOn = false, tracks = {};
const FILES = ['swing','heavy','hit','hurt','crossbow','fire','ice','boom','coin','pickup','heal','eat','bat','growl','hiss','bones','die','splat','locked','door','trap','boss','win','lose'];
const VOL = { step: 0.5, coin: 0.6, pickup: 0.7, swing: 0.7, hit: 0.85, bones: 0.6, bat: 0.5, hiss: 0.6, growl: 0.7, boom: 1, boss: 1, win: 0.9, lose: 0.9, door: 0.8 };
let ctx, master, sfxBus, musBus, noiseBuf, musicTimer, tension = 0, musicOn = true, sfxOn = true;
export const Audio = {
  init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.8; sfxBus.connect(master);
    musBus = ctx.createGain(); musBus.gain.value = 0.32; musBus.connect(master);
    const len = ctx.sampleRate * 1.5; noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const rv = ctx.createConvolver(); rv.buffer = impulse(2.6); rv.connect(master); this.reverb = ctx.createGain(); this.reverb.gain.value = 0.35; this.reverb.connect(rv);
    sfxBus.connect(this.reverb);
    loadFiles();
  },
  setMusic(on) { musicOn = on; if (ctx) setMusic(curMode); },
  setSfx(on) { sfxOn = on; if (sfxBus) sfxBus.gain.value = on ? 0.8 : 0; if (ctx) setMusic(curMode); },
  setTension(t) { tension = t; },
  play(name, vol = 1) {
    if (!ctx || !sfxOn) return;
    const b = BUF[name];
    if (b) { const now_ = ctx.currentTime; if (LAST[name] && now_ - LAST[name] < 0.05) return; LAST[name] = now_; const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = 0.94 + Math.random() * 0.12; const g = ctx.createGain(); g.gain.value = vol * (VOL[name] ?? 0.8); s.connect(g); g.connect(sfxBus); s.start(); return; }
    const f = SFX[name]; if (f) try { f(vol); } catch (e) {}
  },
  music(mode) { if (!ctx) return; setMusic(mode); },
  boss(on) { bossOn = on; setMusic(curMode); },
};
function impulse(sec) { const r = ctx.sampleRate, l = r * sec, b = ctx.createBuffer(2, l, r); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < l; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / l, 3.2); } return b; }
const now = () => ctx.currentTime;
export function pauseAll() { for (const a of Object.values(tracks)) a.pause(); }
export function resumeAll() { setMusic(curMode); }
function env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
function tone(type, f0, f1, dur, vol, dest = sfxBus, a = 0.005) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; const t = now(); o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur); env(g, t, a, vol, dur); o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + a + 0.05); }
function noise(dur, vol, type = 'lowpass', f = 1200, q = 1, f1, dest = sfxBus, a = 0.004) { const s = ctx.createBufferSource(); s.buffer = noiseBuf; const fl = ctx.createBiquadFilter(); fl.type = type; fl.Q.value = q; const t = now(); fl.frequency.setValueAtTime(f, t); if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur); const g = ctx.createGain(); env(g, t, a, vol, dur); s.connect(fl); fl.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.1); }
const SFX = {
  swing: v => noise(0.18, 0.5 * v, 'bandpass', 2400, 1.5, 700),
  heavy: v => { noise(0.3, 0.6 * v, 'bandpass', 1600, 1.2, 300); tone('sine', 120, 60, 0.25, 0.3 * v); },
  hit: v => { noise(0.12, 0.7 * v, 'lowpass', 2600, 1, 400); tone('square', 180, 70, 0.1, 0.18 * v); },
  hurt: v => { tone('sawtooth', 260, 120, 0.25, 0.22 * v); noise(0.15, 0.4 * v, 'lowpass', 900); },
  crossbow: v => { tone('triangle', 900, 300, 0.08, 0.3 * v); noise(0.1, 0.4 * v, 'highpass', 3000); },
  fire: v => { noise(0.45, 0.6 * v, 'bandpass', 600, 0.8, 2400); tone('sine', 220, 520, 0.3, 0.15 * v); },
  ice: v => { tone('sine', 1800, 2600, 0.25, 0.15 * v); tone('triangle', 2400, 1200, 0.3, 0.1 * v); noise(0.3, 0.2 * v, 'highpass', 5000); },
  boom: v => { noise(0.9, 1.0 * v, 'lowpass', 900, 0.7, 80); tone('sine', 90, 30, 0.7, 0.6 * v); },
  coin: v => { tone('square', 1320, 0, 0.07, 0.12 * v); setTimeout(() => tone('square', 1760, 0, 0.12, 0.12 * v), 70); },
  pickup: v => { tone('triangle', 520, 1040, 0.16, 0.25 * v); },
  heal: v => { [523, 659, 784].forEach((f, i) => setTimeout(() => tone('sine', f, 0, 0.2, 0.18 * v), i * 70)); },
  eat: v => { for (let i = 0; i < 3; i++) setTimeout(() => noise(0.07, 0.4 * v, 'bandpass', 1400, 2), i * 110); },
  step: v => noise(0.06, 0.12 * v, 'lowpass', 500 + Math.random() * 300),
  bat: v => { tone('sawtooth', 2400, 3400, 0.08, 0.06 * v); },
  growl: v => { tone('sawtooth', 90 + Math.random() * 40, 55, 0.5, 0.2 * v, sfxBus, 0.05); noise(0.5, 0.15 * v, 'lowpass', 400); },
  hiss: v => noise(0.4, 0.3 * v, 'highpass', 3500, 0.7),
  bones: v => { for (let i = 0; i < 4; i++) setTimeout(() => tone('square', 600 + Math.random() * 900, 300, 0.04, 0.1 * v), i * 45); },
  die: v => { tone('sawtooth', 400, 60, 0.6, 0.2 * v); noise(0.5, 0.3 * v, 'lowpass', 1000, 1, 200); },
  splat: v => { noise(0.25, 0.5 * v, 'lowpass', 700, 3, 200); tone('sine', 160, 60, 0.2, 0.2 * v); },
  door: v => { tone('sawtooth', 70, 50, 1.2, 0.25 * v, sfxBus, 0.1); noise(1.2, 0.3 * v, 'lowpass', 300, 2); },
  trap: v => { tone('square', 300, 1500, 0.1, 0.15 * v); noise(0.15, 0.4 * v, 'highpass', 2000); },
  win: v => { [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => setTimeout(() => tone('triangle', f, 0, 0.35, 0.2 * v), i * 120)); },
  lose: v => { [392, 349, 311, 262].forEach((f, i) => setTimeout(() => tone('sawtooth', f, 0, 0.5, 0.12 * v), i * 260)); },
  click: v => tone('triangle', 880, 660, 0.06, 0.15 * v),
  buy: v => { SFX.coin(v); setTimeout(() => tone('sine', 1046, 0, 0.2, 0.15 * v), 150); },
  boss: v => { tone('sawtooth', 55, 40, 2.2, 0.35 * v, sfxBus, 0.2); tone('sawtooth', 82, 58, 2.2, 0.25 * v, sfxBus, 0.2); noise(2, 0.25 * v, 'lowpass', 200, 1); },
  locked: v => { tone('square', 200, 140, 0.18, 0.2 * v); setTimeout(() => tone('square', 150, 100, 0.25, 0.2 * v), 180); },
  magicHit: v => { tone('sine', 900, 200, 0.25, 0.2 * v); noise(0.2, 0.3 * v, 'bandpass', 1800, 2); },
  dodge: v => noise(0.22, 0.35 * v, 'bandpass', 1200, 1, 3200),
  countdown: v => tone('square', 660, 0, 0.12, 0.15 * v),
  go: v => tone('square', 990, 0, 0.35, 0.2 * v),
};
// --- müzik: koyu drone + damla sesleri + gerilim arpeji ---
const SCALE = [0, 3, 5, 7, 10, 12, 15];
function startMusic(mode) {
  const base = mode === 'menu' ? 55 : 49;
  const drone = []; for (const m of [1, 1.5, 2.003]) { const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = base * m; f.type = 'lowpass'; f.frequency.value = 320; g.gain.value = 0.0; g.gain.linearRampToValueAtTime(0.12 / m, now() + 3); o.connect(f); f.connect(g); g.connect(musBus); o.start(); drone.push({ o, g, f }); }
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = ctx.createGain(); lg.gain.value = 140; lfo.connect(lg); drone.forEach(d => lg.connect(d.f.frequency)); lfo.start();
  let step = 0;
  const tick = () => {
    const t = now();
    if (Math.random() < 0.3) { // su damlası
      const f = 1400 + Math.random() * 1400; const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.12); env(g, t, 0.002, 0.08, 0.15); o.connect(g); g.connect(musBus); g.connect(Audio.reverb); o.start(t); o.stop(t + 0.3);
    }
    const intense = mode === 'menu' ? 0.35 : 0.2 + tension * 0.8;
    if (Math.random() < intense) { // arpej notası
      const n = SCALE[(step * 3 + Math.floor(Math.random() * 3)) % SCALE.length]; const f = base * 4 * Math.pow(2, n / 12);
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = tension > 0.5 ? 'sawtooth' : 'triangle'; o.frequency.value = f; env(g, t, 0.01, 0.05 + tension * 0.04, 0.5); const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1800; o.connect(fl); fl.connect(g); g.connect(musBus); g.connect(Audio.reverb); o.start(t); o.stop(t + 0.7);
    }
    if (tension > 0.45 && step % 2 === 0) { // gerilimde davul
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.2); env(g, t, 0.003, 0.25 * tension, 0.25); o.connect(g); g.connect(musBus); o.start(t); o.stop(t + 0.4);
    }
    step++;
  };
  musicTimer = { iv: setInterval(tick, 260), drone, lfo };
}
function stopMusic() { if (!musicTimer) return; clearInterval(musicTimer.iv); for (const d of musicTimer.drone) { try { d.g.gain.linearRampToValueAtTime(0, now() + 0.5); d.o.stop(now() + 0.6); } catch (e) {} } try { musicTimer.lfo.stop(); } catch (e) {} musicTimer = null; }

async function loadFiles() {
  await Promise.all(FILES.map(async (n) => { try { const r = await fetch(`sfx/${n}.mp3`); const ab = await r.arrayBuffer(); BUF[n] = await ctx.decodeAudioData(ab); } catch (e) {} }));
}
function track(name, vol) {
  if (!tracks[name]) { const a = new window.Audio(`sfx/${name}.mp3`); a.loop = true; a.preload = 'auto'; a.volume = 0; a.dataset.v = vol; tracks[name] = a; }
  return tracks[name];
}
const TRACK_VOL = { 'music-menu': 0.55, 'music-cave': 0.42, 'music-boss': 0.55, 'ambience': 0.5 };
function setMusic(mode) {
  curMode = mode;
  const want = new Set();
  if (mode === 'menu') want.add('music-menu');
  if (mode === 'cave') { want.add('ambience'); want.add(bossOn ? 'music-boss' : 'music-cave'); }
  for (const n of Object.keys(TRACK_VOL)) {
    const on = want.has(n) && (n === 'ambience' ? sfxOn : musicOn);
    if (on) { const a = track(n); if (a.paused) { if (n === 'music-boss') a.currentTime = 0; a.play().catch(() => {}); } fade(a, TRACK_VOL[n]); }
    else if (tracks[n]) fade(tracks[n], 0, true);
  }
}
function fade(a, to, pause) {
  clearInterval(a._f); const step = (to - a.volume) / 12;
  a._f = setInterval(() => { const v = a.volume + step; if ((step >= 0 && v >= to) || (step < 0 && v <= to)) { a.volume = Math.max(0, Math.min(1, to)); clearInterval(a._f); if (pause && to === 0) a.pause(); } else a.volume = Math.max(0, Math.min(1, v)); }, 60);
}
