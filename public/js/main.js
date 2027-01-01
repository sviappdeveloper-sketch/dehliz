// Dehliz — giriş noktası: ekranlar, menü, hazırlık, kroki, HUD, kontroller
import * as THREE from 'three';
import { loadAll, Rig, A, blob, prop } from './assets.js';
import { buildRealWeapons } from './realgear.js';
import { Net } from './net.js';
import { loadCaveTextures, makeMenuField, caveMaterial, buildHeightMesh, makeDust } from './cave.js';
import { makeTorches, makeFlames } from './world.js';
import { HEROES, WEAPONS, ITEMS, TIERS, levelParams, VERSION, RIVALS, CELL } from './data.js';
import { buildLevel } from './maze.js';
import { Game } from './game.js';
import { drawKroki, drawMini } from './kroki.js';
import { Save } from './save.js';
import { Audio, pauseAll, resumeAll } from './audio.js';

const $ = (s, r = document) => r.querySelector(s);
const ui = $('#ui'), hud = $('#hud'), toastBox = $('#toast');
const canvas = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const WMAP = Object.fromEntries(WEAPONS.map(w => [w.id, w]));
const HMAP = Object.fromEntries(HEROES.map(h => [h.id, h]));
const S = Save.load();
Audio.setMusic(S.music); Audio.setSfx(S.sfx);
let game = null, state = 'loading', showcase = null, last = performance.now();
const input = { mx: 0, mz: 0, attack: false, sprint: false, dodge: false, look: 0, lookY: 0, turn: 0, runLock: false };

function screen(html, cls = 'dim') { onMain = false; ui.innerHTML = `<div class="scr ${cls}">${html}</div>`; return ui.firstChild; }
function toast(t, ms = 2200) { const d = document.createElement('div'); d.textContent = t; toastBox.appendChild(d); setTimeout(() => d.remove(), ms); while (toastBox.children.length > 3) toastBox.firstChild.remove(); }
function click(el, fn) { el.addEventListener('click', (e) => { Audio.init(); Audio.play('click'); fn(e); }); }
const coin = '<i class="coin"></i>';

// ------------------------------------------------------------------ vitrin sahnesi (menü arka planı)
function makeShowcase() {
  // Giriş sahnesi: kahraman mağara ağzında, arkası bize dönük; uzakta gün ışığı, iki yanda meşale
  const sc = new THREE.Scene(); sc.background = new THREE.Color(0x0a0705); sc.fog = new THREE.FogExp2(0x0a0705, 0.045);
  const cam = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 90);
  const mf = makeMenuField(); const mm = caveMaterial(0xffffff);
  buildHeightMesh(mf, [-9, -34, 9, 7], 0.3, sc, mm); buildHeightMesh(mf, [-9, -34, 9, 7], 0.45, sc, mm, { ceiling: true });
  const tl = [{ x: -1.62, y: 1.75, z: -3.2, rot: Math.PI / 2 }, { x: 1.68, y: 1.75, z: -6.4, rot: -Math.PI / 2 }];
  sc.add(makeTorches(tl)); const fl = makeFlames(tl.map(t => new THREE.Vector3(t.x + Math.sin(t.rot) * 0.3, 2.3, t.z + Math.cos(t.rot) * 0.3))); sc.add(fl);
  const torch = (t) => { const l = new THREE.PointLight(0xff9a3a, 9, 9, 1.5); l.position.set(t.x + Math.sin(t.rot) * 0.4, 2.4, t.z + Math.cos(t.rot) * 0.4); sc.add(l); return l; };
  const l1 = torch(tl[0]), l2 = torch(tl[1]);
  // mağara ağzından gelen soğuk gün ışığı
  const day = new THREE.SpotLight(0xcfe0ff, 60, 40, 0.5, 0.6, 1.2); day.position.set(0.6, 3.2, -28); day.target.position.set(0, 0, -2); sc.add(day, day.target);
  const gc = document.createElement('canvas'); gc.width = gc.height = 128; { const x = gc.getContext('2d'); const gr = x.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(240,246,255,1)'); gr.addColorStop(0.45, 'rgba(200,220,255,.75)'); gr.addColorStop(1, 'rgba(160,190,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); }
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(9, 8), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, fog: false, depthWrite: false }));
  glow.position.set(0.6, 1.7, -30.5); sc.add(glow);
  const haze = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color: 0xa8c0ff, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }));
  haze.position.set(0.4, 1.6, -14); sc.add(haze);
  const key = new THREE.PointLight(0xffd9b0, 5, 6, 1.6); key.position.set(0.8, 2.2, 1.2); sc.add(key);
  sc.add(new THREE.HemisphereLight(0x6f7c9a, 0x2a1a10, 0.5));
  const dust = makeDust(); sc.add(dust);
  let hero = null; const holder = new THREE.Group(); sc.add(holder);
  const setHero = (id, wpn) => { if (hero) holder.remove(hero.group); hero = new Rig(id); const w = WMAP[wpn || S.loadout[0]]; hero.setWeapon(w.mesh, w.off || []); hero.play('Idle'); holder.add(hero.group); };
  setHero(S.hero);
  let t = 0, face = Math.PI;
  return { sc, cam, setHero, get hero() { return hero; }, holder, update(dt, view = 'menu') {
    t += dt; hero?.update(dt);
    if (hero && !hero.busy() && hero.cur?.getClip().name !== 'Idle') hero.play('Idle');
    const show = view === 'prep' || view === 'heroes';
    face += ((show ? (view === 'heroes' ? 0.35 + Math.sin(t * 0.5) * 0.5 : 0.25) : Math.PI) - face) * Math.min(1, dt * 3);
    holder.rotation.y = face; holder.position.set(show ? 0.55 : 0, 0, -1.2); holder.visible = show || view === 'menu';
    const k = (Math.sin(t * 0.12) + 1) / 2;
    if (show) { cam.position.set(-0.35, 1.45, 1.35); cam.lookAt(0.55, 1.15, -1.2); }
    else { cam.position.set(0.5 + Math.sin(t * 0.07) * 0.15, 1.55 + k * 0.08, 1.9 - k * 0.6); cam.lookAt(0.1, 1.25, -12); }
    l1.intensity = 8 + Math.sin(t * 9) * 1.2; l2.intensity = 8 + Math.sin(t * 8 + 2) * 1.2; fl.material.uniforms.t.value = t;
    dust.material.uniforms.t.value = t; dust.material.uniforms.c.value.set(0, 0, -1);
    renderer.render(sc, cam);
  } };
}

// ------------------------------------------------------------------ yükleme
function loadingScreen() {
  const s = screen(`<div class="title">DEHLİZ</div><div class="sub">Mağaranın derinliklerine hazırlan…</div><div class="loading"><div class="bar"><i style="transform:scaleX(0)"></i></div></div><div class="ver">v${VERSION}</div>`);
  return (p) => { const i = s.querySelector('.bar>i'); if (i) i.style.transform = `scaleX(${p})`; };
}

// ------------------------------------------------------------------ ana menü
function menu() {
  leaveNet();
  state = 'menu'; hud.classList.add('hidden'); view = 'menu'; Audio.music('menu');
  const s = screen(`
    <div class="topbar"><span class="pill">${coin} ${S.gold}</span><span class="pill">⭐ ${Save.totalStars()} / 300</span></div>
    <div class="mtitle"><div class="title">DEHLİZ</div><div class="sub">Krokiyi ezberle, mağaraya gir, doğru çıkışı bul.</div></div>
    <div class="mstrip">
      <button class="btn mplay" id="bAdv">Macera · Bölüm ${Math.min(100, S.unlocked)}</button>
      <div class="mrow">
        <button class="btn sec" id="bRace">Rekabet</button><button class="btn sec" id="bTeam">Takım</button><button class="btn" id="bOnline">🌐 Çevrimiçi</button>
        <button class="btn sec" id="bHero">Kahramanlar</button><button class="btn sec" id="bArm">Cephanelik</button><button class="btn sec" id="bSet">Ayarlar</button>
      </div>
    </div>
    <div class="ver">v${VERSION}</div>`, '');
  onMain = true;
  s.style.background = 'linear-gradient(180deg,rgba(6,4,3,.55),rgba(6,4,3,0) 30%,rgba(6,4,3,0) 55%,rgba(6,4,3,.8))';
  click($('#bAdv'), () => levelSelect());
  click($('#bRace'), () => versusSetup('race'));
  click($('#bTeam'), () => versusSetup('team'));
  click($('#bOnline'), () => onlineMenu());
  click($('#bHero'), () => heroes());
  click($('#bArm'), () => armory());
  click($('#bSet'), () => settings());
}
let view = 'menu', onMain = false;

// ------------------------------------------------------------------ bölüm seçimi
function levelSelect() {
  view = 'levels';
  let html = '';
  for (let t = 0; t < 10; t++) {
    html += `<div class="tier-h">${t * 10 + 1}–${t * 10 + 10} · ${TIERS[t].name}</div>`;
    for (let i = 1; i <= 10; i++) {
      const n = t * 10 + i, st = S.stars[n] || 0, lock = n > S.unlocked;
      html += `<div class="lv ${n % 10 === 0 ? 'boss' : ''} ${lock ? 'lock' : ''} ${n === S.unlocked ? 'cur' : ''}" data-n="${n}">${lock ? '🔒' : n % 10 === 0 ? '💀' : n}<span class="st">${lock ? '' : '★'.repeat(st) + '☆'.repeat(3 - st)}</span></div>`;
    }
  }
  const s = screen(`<div class="topbar"><button class="btn sec small" id="back">◀ Geri</button><h2 style="margin:0">Bölümler</h2><span class="pill">${coin} ${S.gold}</span></div>
    <div class="scroll" style="margin-top:7vh"><div class="levels">${html}</div></div>`);
  click($('#back'), menu);
  s.querySelectorAll('.lv').forEach(el => click(el, () => { const n = +el.dataset.n; if (n <= S.unlocked) prep({ mode: 'adventure', n }); else toast('Önce önceki bölümü bitir'); }));
  setTimeout(() => s.querySelector('.lv.cur')?.scrollIntoView({ block: 'center' }), 30);
}

// ------------------------------------------------------------------ hazırlık (3 silah + kit + yiyecek)
function prep(cfg) {
  view = 'prep'; showcase.setHero(S.hero, S.loadout[0]);
  const P = levelParams(cfg.n || 1); const tier = TIERS[P.tier];
  let sel = S.loadout.filter(w => S.weapons.includes(w)).slice(0, 3);
  let extraKit = 0, extraFood = 0;
  const render = () => {
    const cost = extraKit * 40 + extraFood * 25;
    const s = screen(`<div class="topbar"><button class="btn sec small" id="back">◀ Geri</button><h2 style="margin:0">${cfg.mode === 'adventure' ? `Bölüm ${P.n} · ${tier.name}` : cfg.mode === 'race' ? 'Rekabet · Hazırlık' : 'Takım · Hazırlık'}</h2><span class="pill">${coin} ${S.gold}</span></div>
      <div class="prep" style="margin-top:6vh">
        <div class="left"><div class="chip">${HMAP[S.hero].name}</div><button class="btn sec small" id="chHero" style="margin-top:8px">Kahraman değiştir</button></div>
        <div class="right panel">
          <div class="lbl">Yanına alacağın 3 silah (${sel.length}/3)</div>
          <div class="wgrid">${WEAPONS.map(w => { const own = S.weapons.includes(w.id); return `<div class="wcard ${sel.includes(w.id) ? 'on' : ''} ${own ? '' : 'lock'}" data-w="${w.id}"><div class="ic">${w.ic}</div>${w.name}<div class="meta">${own ? w.desc : '🔒 Cephanelikte ' + w.price + ' altın'}</div></div>`; }).join('')}</div>
          <div class="lbl" style="margin-top:4px">Ücretsiz: 🩹 1 ilk yardım kiti · 🍖 1 yiyecek · ➶ 14 ok · 💣 3 bomba</div>
          <div class="row" style="justify-content:flex-start">
            <span class="chip">Fazladan kit (40) <button class="btn small sec" id="kM">−</button> ${extraKit} <button class="btn small sec" id="kP">+</button></span>
            <span class="chip">Fazladan yiyecek (25) <button class="btn small sec" id="fM">−</button> ${extraFood} <button class="btn small sec" id="fP">+</button></span>
          </div>
          <div class="row" style="justify-content:space-between;margin-top:4px">
            <div class="kv">${cfg.mode === 'adventure' ? `<span class="chip">📐 ${P.w}×${P.h}</span><span class="chip">🚪 ${P.fakeExits + 1} kapı, 1'i doğru</span><span class="chip">👹 ${P.creatures} yaratık</span>${P.boss ? `<span class="chip" style="color:#ff9a8a">💀 ${tier.boss.name}</span>` : ''}` : ''}</div>
            <button class="btn" id="go" ${sel.length < 1 || cost > S.gold ? 'disabled' : ''}>Krokiye bak ▶ ${cost ? `(${cost} ${coin})` : ''}</button>
          </div>
        </div>
      </div>`, '');
    s.style.background = 'linear-gradient(90deg,rgba(8,5,3,0),rgba(8,5,3,.55) 35%,rgba(8,5,3,.85))';
    click($('#back'), () => cfg.mode === 'adventure' ? levelSelect() : menu());
    click($('#chHero'), () => heroes(() => prep(cfg)));
    s.querySelectorAll('.wcard').forEach(el => click(el, () => { const id = el.dataset.w; if (!S.weapons.includes(id)) return toast('Bu silahı Cephanelik\'ten alabilirsin'); if (sel.includes(id)) sel = sel.filter(x => x !== id); else if (sel.length < 3) sel.push(id); else { sel.shift(); sel.push(id); } showcase.setHero(S.hero, sel[0] || 'sword'); render(); }));
    click($('#kM'), () => { extraKit = Math.max(0, extraKit - 1); render(); }); click($('#kP'), () => { if (extraKit < 3) extraKit++; render(); });
    click($('#fM'), () => { extraFood = Math.max(0, extraFood - 1); render(); }); click($('#fP'), () => { if (extraFood < 3) extraFood++; render(); });
    click($('#go'), () => {
      if (cost > S.gold) return; S.gold -= cost; S.loadout = sel.slice(); Save.save();
      start({ ...cfg, loadout: sel.slice(), kits: 1 + extraKit, foods: 1 + extraFood, hero: S.hero });
    });
  };
  render();
}

// ------------------------------------------------------------------ rekabet / takım kurulumu
function versusSetup(mode) {
  view = 'menu';
  const s = screen(`<div class="topbar"><button class="btn sec small" id="back">◀ Geri</button><h2 style="margin:0">${mode === 'race' ? '🏁 Rekabet: Kim önce çıkar?' : '🤝 Takım Yarışı'}</h2><span class="pill">${coin} ${S.gold}</span></div>
    <div class="panel col" style="width:min(640px,88vw);margin-top:6vh">
      <div class="sub" style="margin:0">${mode === 'race' ? 'Aynı labirent, aynı kroki. 3 rakip seninle birlikte giriyor. İlk çıkan kazanır!' : 'Sen ve takım arkadaşın, rakip ikiliye karşı. Takımdan biri çıkışa ulaşınca takım kazanır.'}</div>
      <div class="row"><button class="btn sec" data-d="0">Kolay</button><button class="btn" data-d="1">Orta</button><button class="btn red" data-d="2">Zor</button></div>
      <div class="sub" style="margin:0;font-size:min(3vh,13px)">Bilgisayar rakiplere karşı. Arkadaşlarınla oynamak için ana menüde 🌐 Çevrimiçi'ye dokun.</div>
    </div>`);
  click($('#back'), menu);
  s.querySelectorAll('[data-d]').forEach(el => click(el, () => {
    const d = +el.dataset.d; const n = [8, 30, 60][d] + Math.floor(Math.random() * 10);
    const pool = RIVALS.filter(r => r.hero !== S.hero).sort(() => Math.random() - 0.5);
    const skill = [0.35, 0.6, 0.85][d];
    let rivals;
    if (mode === 'race') rivals = pool.slice(0, 3).map(r => ({ ...r, skill: skill + (Math.random() - 0.5) * 0.2 }));
    else rivals = [{ ...pool[0], team: 'A', skill }, { ...pool[1], team: 'B', skill }, { ...pool[2], team: 'B', skill }];
    prep({ mode, n, rivals, seed: (Date.now() & 0xffffff), botSkill: d });
  }));
}

// ------------------------------------------------------------------ çevrimiçi oda (2-4 telefon)
let net = null;
function leaveNet() { if (net) { net.close(); net = null; } }
function onlineMenu(msg) {
  view = 'menu'; leaveNet();
  const nm = S.name || (HMAP[S.hero]?.name || 'Oyuncu').split(' ').pop();
  const s = screen(`<div class="topbar"><button class="btn sec small" id="back">◀ Geri</button><h2 style="margin:0">🌐 Çevrimiçi</h2><span></span></div>
    <div class="panel col" style="width:min(560px,88vw);margin-top:5vh">
      <div class="sub" style="margin:0">Arkadaşlarınla aynı labirentte yarış. Biri oda kurar, diğerleri oda kodunu girip katılır. En çok 4 kişi.</div>
      <label class="sub" style="margin:0">Adın <input id="nm" maxlength="14" value="${nm.replace(/"/g, '')}" class="inp"></label>
      <button class="btn" id="mk">Oda kur</button>
      <div class="row"><input id="code" maxlength="5" placeholder="ODA KODU" class="inp" style="text-transform:uppercase;letter-spacing:.2em;width:9em"><button class="btn sec" id="jn">Katıl</button></div>
      <div class="sub" id="st" style="margin:0;color:#ffb3a8">${msg || ''}</div>
    </div>`);
  const name = () => { const v = ($('#nm').value || '').trim().slice(0, 14) || nm; S.name = v; Save.save(); return v; };
  const busy = (t) => { $('#st').textContent = t; s.querySelectorAll('button').forEach(b => b.disabled = true); };
  click($('#back'), menu);
  click($('#mk'), async () => { busy('Oda kuruluyor…'); net = new Net(); bindLobby(net); try { await net.create(name(), S.hero); lobby(); } catch (e) { onlineMenu('Oda kurulamadı: ' + (e.message || e.type || 'bağlantı hatası') + '. İnternetini kontrol et.'); } });
  click($('#jn'), async () => { const c = ($('#code').value || '').trim().toUpperCase(); if (c.length !== 5) { $('#st').textContent = 'Oda kodu 5 harf'; return; } busy('Odaya bağlanılıyor…'); net = new Net(); bindLobby(net); try { await net.join(c, name(), S.hero); lobby(); } catch (e) { onlineMenu(e.message || 'Bağlanılamadı'); } });
}
let lobbyMode = 'race', lobbyDiff = 1;
function bindLobby(n) {
  n.on('lobby', () => { if (view === 'lobby') lobby(); });
  n.on('start', (cfg) => startOnline(cfg));
  n.on('closed', (why) => { if (state !== 'play') onlineMenu(why); });
  n.on('error', (e) => { if (state !== 'play' && view === 'lobby') onlineMenu('Bağlantı hatası: ' + (e.type || e.message)); });
}
function lobby() {
  if (!net) return; view = 'lobby';
  const host = net.host, P = net.players;
  const s = screen(`<div class="topbar"><button class="btn sec small" id="back">◀ Ayrıl</button><h2 style="margin:0">Oda <span style="letter-spacing:.2em;color:var(--gold)">${net.code}</span></h2><span></span></div>
    <div class="panel col" style="width:min(600px,90vw);margin-top:4vh">
      <div class="sub" style="margin:0">${host ? 'Arkadaşların ana menüden 🌐 Çevrimiçi → oda kodu <b>' + net.code + '</b> ile katılsın.' : 'Ev sahibinin oyunu başlatması bekleniyor…'}</div>
      <div class="col" style="gap:6px">${P.map(p => `<div class="pill" style="justify-content:space-between;display:flex">${p.id === net.me ? '⭐ ' : ''}${p.name} <span>${lobbyMode === 'team' ? (p.team === 'A' ? '🟢 Yeşil' : '🟡 Sarı') : ''}${p.id === 'host' ? ' · ev sahibi' : ''}</span></div>`).join('')}</div>
      ${host ? `<div class="row"><button class="btn ${lobbyMode === 'race' ? '' : 'sec'} small" id="mR">🏁 Rekabet</button><button class="btn ${lobbyMode === 'team' ? '' : 'sec'} small" id="mT">🤝 Takım</button></div>
      <div class="row"><button class="btn ${lobbyDiff === 0 ? '' : 'sec'} small" data-d="0">Kolay</button><button class="btn ${lobbyDiff === 1 ? '' : 'sec'} small" data-d="1">Orta</button><button class="btn ${lobbyDiff === 2 ? '' : 'sec'} small" data-d="2">Zor</button></div>
      <button class="btn" id="go" ${P.length < 2 ? 'disabled' : ''}>${P.length < 2 ? 'En az 2 kişi gerekiyor' : 'Başlat ▶'}</button>` : ''}
    </div>`);
  click($('#back'), () => onlineMenu());
  if (host) {
    click($('#mR'), () => { lobbyMode = 'race'; net.setTeams('race'); });
    click($('#mT'), () => { lobbyMode = 'team'; net.setTeams('team'); });
    s.querySelectorAll('[data-d]').forEach(el => click(el, () => { lobbyDiff = +el.dataset.d; lobby(); }));
    click($('#go'), () => { if (net.players.length < 2) return; const n = [8, 30, 60][lobbyDiff] + Math.floor(Math.random() * 10); net.start({ mode: lobbyMode, n, seed: Date.now() & 0xffffff }); });
  }
}
function startOnline(c) {
  const me = net.me, mine = c.players.find(p => p.id === me) || {};
  const rivals = c.players.filter(p => p.id !== me).map(p => ({ name: p.name, hero: HMAP[p.hero] ? p.hero : 'knight', team: p.team, remote: true, id: p.id }));
  start({ mode: c.mode, n: c.n, seed: c.seed, rivals, net, myTeam: mine.team || 'A', online: true, hero: S.hero, loadout: S.loadout.filter(w => S.weapons.includes(w)).slice(0, 3), kits: 1, foods: 1 });
}

// ------------------------------------------------------------------ kahramanlar
function heroes(back) {
  view = 'heroes';
  const render = () => {
    const s = screen(`<div class="topbar"><button class="btn sec small" id="back">◀ Geri</button><h2 style="margin:0">Kahramanlar</h2><span class="pill">${coin} ${S.gold}</span></div>
      <div style="flex:1"></div>
      <div class="hero-grid">${HEROES.map(h => { const own = S.heroes.includes(h.id); return `<div class="hero ${S.hero === h.id ? 'on' : ''}" data-h="${h.id}"><div class="nm" style="color:${h.color}">${h.name}</div><div class="ds">${h.desc}</div><div class="ds">❤️ ${h.hp} · ⚡ ${h.st} · 👟 ${h.speed}</div>${own ? (S.hero === h.id ? '<div class="chip" style="margin-top:6px">Seçili</div>' : '<button class="btn small" style="margin-top:6px">Seç</button>') : `<button class="btn small" style="margin-top:6px">${h.price} ${coin}</button>`}</div>`; }).join('')}</div>`, '');
    s.style.background = 'linear-gradient(0deg,rgba(8,5,3,.9),rgba(8,5,3,.2) 45%,rgba(8,5,3,0))';
    click($('#back'), () => back ? back() : menu());
    s.querySelectorAll('.hero').forEach(el => click(el, () => {
      const h = HMAP[el.dataset.h];
      if (!S.heroes.includes(h.id)) { if (S.gold < h.price) { showcase.setHero(h.id); return toast(`${h.price} altın gerekiyor`); } S.gold -= h.price; S.heroes.push(h.id); Audio.play('buy'); toast(`${h.name} artık seninle!`); }
      S.hero = h.id; Save.save(); showcase.setHero(h.id); render();
    }));
  };
  render();
}

// ------------------------------------------------------------------ cephanelik
function armory() {
  view = 'menu';
  const render = () => {
    const s = screen(`<div class="topbar"><button class="btn sec small" id="back">◀ Geri</button><h2 style="margin:0">Cephanelik</h2><span class="pill">${coin} ${S.gold}</span></div>
      <div class="shop" style="margin-top:7vh">${WEAPONS.map(w => { const own = S.weapons.includes(w.id); return `<div class="item"><div class="ic">${w.ic}</div><div class="nm">${w.name}</div><div class="ds">${w.desc}${w.dmg ? ` · Hasar ${w.dmg}` : ''}</div>${own ? '<div class="chip">Sende var</div>' : `<button class="btn small" data-w="${w.id}">${w.price} ${coin}</button>`}</div>`; }).join('')}</div>`);
    click($('#back'), menu);
    s.querySelectorAll('[data-w]').forEach(el => click(el, () => { const w = WMAP[el.dataset.w]; if (S.gold < w.price) return toast(`${w.price} altın gerekiyor`); S.gold -= w.price; S.weapons.push(w.id); Save.save(); Audio.play('buy'); toast(`${w.name} alındı!`); render(); }));
  };
  render();
}
function settings() {
  const s = screen(`<h2>Ayarlar</h2><div class="panel col">
    <div class="toggle">Müzik <button class="btn small ${S.music ? '' : 'sec'}" id="tm">${S.music ? 'Açık' : 'Kapalı'}</button></div>
    <div class="toggle">Ses efektleri <button class="btn small ${S.sfx ? '' : 'sec'}" id="ts">${S.sfx ? 'Açık' : 'Kapalı'}</button></div>
    <div class="toggle">Kamera <button class="btn small" id="tc">${(S.cam || 'tps') === 'fps' ? 'Karakterin gözünden' : 'Omuz arkasından'}</button></div>
    <div class="sub" style="font-size:min(2.8vh,12px)">Karakterler ve animasyonlar: Ara 3D Gen (MIT; MakeHuman CC0; hareket yakalama: CMU Graphics Lab, mocap.cs.cmu.edu) · Yaratıklar: Danimal, Tozan, Snabisch (OpenGameArt, CC0), Grab3D (CC0) · Kalkan ve ahşap, kabuk, metal dokuları: Poly Haven (CC0) · Kaya dokuları: ambientCG (CC0) · Eşyalar: KayKit Dungeon Remastered (Kay Lousberg, CC0) · Sesler: ElevenLabs · three.js (MIT) · Rubik yazı tipi (OFL)</div>
    <button class="btn sec" id="back">Tamam</button></div>`);
  click($('#tm'), () => { S.music = !S.music; Audio.setMusic(S.music); Save.save(); settings(); });
  click($('#ts'), () => { S.sfx = !S.sfx; Audio.setSfx(S.sfx); Save.save(); settings(); });
  click($('#tc'), () => { S.cam = (S.cam || 'tps') === 'fps' ? 'tps' : 'fps'; Save.save(); settings(); });
  click($('#back'), menu);
}

// ------------------------------------------------------------------ kroki ve oyun başlangıcı
function start(cfg) {
  cfg.cam = S.cam || 'tps';
  const P = levelParams(cfg.n);
  const L = buildLevel(P, { seed: cfg.seed ?? P.seed });
  if (cfg.mode !== 'adventure') { L.boss = null; }
  state = 'kroki'; view = 'menu';
  const s = screen(`<div id="kroki"><canvas id="krokiCanvas"></canvas><div class="kside">
      <h2 style="margin:0">${cfg.mode === 'adventure' ? 'Bölüm ' + P.n : cfg.mode === 'race' ? 'Rekabet' : 'Takım Yarışı'}</h2>
      <div class="sub" style="margin:0">Krokiyi ezberle! Yanlış ağızdan çıkan tehlikeyle karşılaşır.</div>
      <div class="countdown" id="cd">${P.memorize}</div>
      <button class="btn" id="go">Başla ▶</button>
      <button class="btn sec small" id="back">Vazgeç</button></div></div>`, 'dim');
  drawKroki($('#krokiCanvas'), L, { w: 1100, h: 1100 });
  let left = P.memorize; Audio.music(null);
  const iv = setInterval(() => { left--; const el = $('#cd'); if (!el) return clearInterval(iv); el.textContent = Math.max(0, left); if (left <= 3 && left > 0) Audio.play('countdown'); if (left <= 0) { clearInterval(iv); go(); } }, 1000);
  const go = () => { clearInterval(iv); Audio.play('go'); play(L, cfg); };
  if (cfg.online) { $('#go').remove(); $('.kside .sub').insertAdjacentHTML('afterend', '<div class="sub" style="margin:0">Herkes aynı anda başlayacak.</div>'); }
  $('#go') && click($('#go'), go); click($('#back'), () => { clearInterval(iv); if (cfg.online) leaveNet(); menu(); });
}

// ------------------------------------------------------------------ oyun
let hudEls = {}, dmgLayer = [];
function play(L, cfg) {
  state = 'play'; ui.innerHTML = ''; Audio.music('cave');
  if (game) game.dispose();
  game = new Game(renderer, L, cfg, {
    hud: () => updHud(), toast: (t) => toast(t), dmg: (pos, v, cls, h) => floatText(pos, v, cls, h),
    prompt: (o) => { hudEls.prompt.classList.toggle('hidden', !o); if (o) $('#shopBtn').innerHTML = `${ITEMS[o.id].ic} ${ITEMS[o.id].name} al · ${coin} ${o.price}`; },
    end: (r) => endScreen(r, L, cfg), boss: (b) => bossBar(b), hurt: () => { hudEls.vign.style.boxShadow = 'inset 0 0 18vh rgba(220,0,0,.55)'; setTimeout(() => hudEls.vign.style.boxShadow = '', 180); },
    showMap: (sec) => mapPeek(L, sec),
  });
  buildHud(cfg);
  toast(cfg.mode === 'adventure' ? `Bölüm ${L.P.n} · ${TIERS[L.P.tier].name}` : 'Yarış başladı! Doğru çıkışa ilk sen ulaş!');
}
function buildHud(cfg) {
  hud.classList.remove('hidden');
  hud.innerHTML = `<div class="vign"></div>
    <div class="bars"><div class="bar hp"><i></i><b>CAN</b></div><div class="bar st"><i></i><b>GÜÇ</b></div><div class="bar fd"><i></i><b>TOKLUK</b></div></div>
    <div class="hudtop"><span class="pill" id="hGold">${coin} 0</span><span class="pill" id="hTime">0:00</span></div>
    <div class="boss hidden" id="hBoss"><span id="hBossN"></span><div class="bar"><i></i></div></div>
    <div class="race" id="hRace"></div>
    <canvas class="minimap" id="mini" width="150" height="150"></canvas>
    <button class="btn sec small pause" id="hPause">⏸</button>
    <button class="btn sec small camt" id="hCam">👁️</button>
    <div id="joy"><div class="joyb"><div class="joyk"></div><div class="joyarr">▲</div></div><div class="runlock hidden" id="runLock">🔒 Koşuyor</div></div>
    <div class="turnb"><div class="abtn sm" id="aTurnL">⟲</div><div class="abtn sm" id="aTurnR">⟳</div></div>
    <div id="look"></div>
    <div class="wslots" id="wslots"></div>
    <div class="actions">
      <div class="abtn atk" id="aAtk"><span class="ic">⚔️</span><div class="cd" id="aCd"></div></div>
      <div class="abtn" id="aDodge" style="width:25%;height:25%;right:47%;bottom:0"><span class="ic">💨</span>Kaç</div>
      <div class="abtn" id="aRun" style="width:25%;height:25%;right:0;bottom:47%"><span class="ic">👟</span>Koş</div>
      <div class="abtn" id="aKit" style="width:23%;height:23%;right:40%;bottom:40%"><span class="ic">🩹</span><span class="cnt" id="cKit">0</span></div>
      <div class="abtn" id="aFood" style="width:21%;height:21%;right:69%;bottom:28%"><span class="ic">🍖</span><span class="cnt" id="cFood">0</span></div>
      <div class="abtn hidden" id="aMore" style="width:21%;height:21%;right:28%;bottom:70%"><span class="ic">🎒</span></div>
    </div>
    <div class="prompt hidden" id="hPrompt"><button class="btn" id="shopBtn"></button></div>`;
  hudEls = { hp: $('.bar.hp>i', hud), st: $('.bar.st>i', hud), fd: $('.bar.fd>i', hud), gold: $('#hGold'), time: $('#hTime'), mini: $('#mini'), prompt: $('#hPrompt'), vign: $('.vign', hud), race: $('#hRace'), boss: $('#hBoss'), wslots: $('#wslots'), kit: $('#cKit'), food: $('#cFood'), more: $('#aMore'), cd: $('#aCd') };
  bindControls();
  click($('#hPause'), pauseMenu);
  click($('#hCam'), () => { S.cam = game.camMode = game.camMode === 'fps' ? 'tps' : 'fps'; Save.save(); toast(game.camMode === 'fps' ? 'Karakterin gözünden' : 'Omuz arkasından'); });
  click($('#shopBtn'), () => { const o = game.offer; if (o && game.quickBuy(o.id)) toast(`${ITEMS[o.id].name} alındı`); });
  click(hudEls.more, () => bagMenu());
  updHud();
}
function updHud() {
  if (!game) return; const p = game.pl;
  hudEls.hp.style.transform = `scaleX(${p.hp / p.hpMax})`; hudEls.st.style.transform = `scaleX(${p.st / p.stMax})`; hudEls.fd.style.transform = `scaleX(${p.food / 100})`;
  hudEls.gold.innerHTML = `${coin} ${p.gold}`; hudEls.kit.textContent = p.kits; hudEls.food.textContent = p.foods;
  hudEls.more.classList.toggle('hidden', !(p.maps || p.elixirs || p.shields));
  hudEls.wslots.innerHTML = p.weapons.map((id, i) => { const w = WMAP[id]; const c = w.ammo === 'bolt' ? p.bolts : w.ammo === 'bomb' ? p.bombs : ''; return `<div class="ws ${i === p.wi ? 'on' : ''}" data-i="${i}">${w.ic}${c !== '' ? `<span class="cnt">${c}</span>` : ''}</div>`; }).join('');
  hudEls.wslots.querySelectorAll('.ws').forEach(el => el.addEventListener('pointerdown', (e) => { e.stopPropagation(); Audio.play('click'); game.equip(+el.dataset.i); }));
}
function bossBar(b) {
  if (!b || !b.alive) { hudEls.boss.classList.add('hidden'); return; }
  hudEls.boss.classList.remove('hidden'); $('#hBossN').textContent = '💀 ' + b.name; $('.bar>i', hudEls.boss).style.transform = `scaleX(${Math.max(0, b.hp / b.hpMax)})`;
}
function floatText(pos, v, cls = '', h = 1.8) {
  if (!game) return; const d = document.createElement('div'); d.className = 'dmg ' + cls; d.textContent = v; document.body.appendChild(d);
  dmgLayer.push({ d, pos: pos.clone().setY(h), t: 0, dx: (Math.random() - 0.5) * 0.6 });
}
function updFloat(dt) {
  const v = new THREE.Vector3();
  for (let i = dmgLayer.length - 1; i >= 0; i--) {
    const f = dmgLayer[i]; f.t += dt; f.pos.y += dt * 1.4; f.pos.x += f.dx * dt;
    v.copy(f.pos).project(game.camera); const x = (v.x * 0.5 + 0.5) * innerWidth, y = (-v.y * 0.5 + 0.5) * innerHeight;
    f.d.style.left = x + 'px'; f.d.style.top = y + 'px'; f.d.style.opacity = String(1 - Math.max(0, f.t - 0.5) * 2);
    if (f.t > 1 || v.z > 1) { f.d.remove(); dmgLayer.splice(i, 1); }
  }
}
function clearFloat() { dmgLayer.forEach(f => f.d.remove()); dmgLayer = []; }

// --- dokunmatik kontroller ---
function bindControls() {
  // PUBG tarzı sabit yön kolu: dinlenirken sol altta görünür, dokununca parmağın altına gelir;
  // kolu halkanın üstüne doğru itince koşu kilitlenir, kola yeniden dokununca bırakılır
  const joy = $('#joy'), base = $('.joyb', joy), knob = $('.joyk', joy), lock = $('#runLock'); let jid = null, ox = 0, oy = 0;
  const R = () => base.offsetWidth / 2 || 60;
  const rest = () => { base.style.left = ''; base.style.top = ''; base.classList.remove('active'); };
  const setLock = (on) => { input.runLock = on; lock.classList.toggle('hidden', !on); if (!on && !input._sprintBtn) input.sprint = false; };
  joy.addEventListener('pointerdown', (e) => { Audio.init(); jid = e.pointerId; if (input.runLock) setLock(false); const jr = joy.getBoundingClientRect(); ox = e.clientX; oy = e.clientY; base.style.left = (ox - jr.left) + 'px'; base.style.top = (oy - jr.top) + 'px'; base.classList.add('active'); joy.setPointerCapture(e.pointerId); });
  joy.addEventListener('pointermove', (e) => { if (e.pointerId !== jid) return; let dx = e.clientX - ox, dy = e.clientY - oy; const r = R(), l = Math.hypot(dx, dy);
    const wantLock = dy < -r * 1.45 && Math.abs(dx) < r * 0.8; lock.classList.toggle('hidden', !wantLock && !input.runLock); lock.classList.toggle('arm', wantLock);
    if (l > r) { dx *= r / l; dy *= r / l; } input.mx = dx / r; input.mz = dy / r; input._wantLock = wantLock; knob.style.transform = `translate(${dx * 0.8}px,${dy * 0.8}px)`; });
  const up = (e) => { if (e.pointerId !== jid) return; jid = null; knob.style.transform = ''; rest(); lock.classList.remove('arm');
    if (input._wantLock) { input._wantLock = false; setLock(true); input.mx = 0; input.mz = -1; input.sprint = true; } else { input.mx = input.mz = 0; lock.classList.add('hidden'); } };
  joy.addEventListener('pointerup', up); joy.addEventListener('pointercancel', up);
  const look = $('#look'); let lid = null, lx = 0, ly = 0;
  look.addEventListener('pointerdown', (e) => { lid = e.pointerId; lx = e.clientX; ly = e.clientY; look.setPointerCapture(e.pointerId); });
  look.addEventListener('pointermove', (e) => { if (e.pointerId !== lid) return; input.look += (e.clientX - lx) * (900 / innerWidth); input.lookY += (e.clientY - ly) * (700 / innerHeight); lx = e.clientX; ly = e.clientY; });
  look.addEventListener('pointerup', () => lid = null); look.addEventListener('pointercancel', () => lid = null);
  const hold = (el, on, off) => { el.addEventListener('pointerdown', (e) => { e.stopPropagation(); el.classList.add('down'); Audio.init(); on(); el.setPointerCapture(e.pointerId); }); const u = () => { el.classList.remove('down'); off?.(); }; el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u); };
  hold($('#aAtk'), () => input.attack = true, () => input.attack = false);
  hold($('#aRun'), () => { input.sprint = !input.sprint; input._sprintBtn = input.sprint; $('#aRun').classList.toggle('on', input.sprint); }, null);
  hold($('#aTurnL'), () => input.turn = -1, () => input.turn = 0); hold($('#aTurnR'), () => input.turn = 1, () => input.turn = 0);
  hold($('#aDodge'), () => input.dodge = true);
  hold($('#aKit'), () => game?.useItem('kit')); hold($('#aFood'), () => game?.useItem('food'));
}
const keys = {};
addEventListener('keydown', (e) => { keys[e.code] = 1; Audio.init(); if (state !== 'play' || !game) return;
  if (e.code === 'Space') input.attack = true; if (e.code === 'ShiftLeft') input.sprint = true; if (e.code === 'KeyR') input.dodge = true;
  if (e.code === 'Digit1') game.equip(0); if (e.code === 'Digit2') game.equip(1); if (e.code === 'Digit3') game.equip(2);
  if (e.code === 'KeyF') game.useItem('kit'); if (e.code === 'KeyG') game.useItem('food'); if (e.code === 'KeyE' && game.offer) game.quickBuy(game.offer.id); if (e.code === 'Escape') pauseMenu(); });
addEventListener('keyup', (e) => { keys[e.code] = 0; if (e.code === 'Space') input.attack = false; if (e.code === 'ShiftLeft') input.sprint = false; });
function keyMove() { if (input.turn) input.look += input.turn * 9; if (input.runLock) { input.mz = -1; input.mx = 0; } const kx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), kz = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0); if (kx || kz) { input.mx = kx; input.mz = kz; input._k = 1; } else if (input._k) { input.mx = input.mz = 0; input._k = 0; } if (keys.ArrowLeft) input.look -= 8; if (keys.ArrowRight) input.look += 8; if (keys.ArrowUp) input.lookY -= 6; if (keys.ArrowDown) input.lookY += 6; }

function pauseMenu() {
  if (!game || game.over) return; game.paused = true;
  const s = screen(`<h2>Duraklatıldı</h2><div class="col"><button class="btn" id="res">Devam et</button><button class="btn sec" id="rst">Yeniden başla</button><button class="btn red" id="quit">Bölümden çık</button></div>`);
  click($('#res'), () => { ui.innerHTML = ''; game.paused = false; });
  click($('#rst'), () => { ui.innerHTML = ''; const c = game.cfg; endGame(); start(c); });
  click($('#quit'), () => { endGame(); menu(); });
}
function bagMenu() {
  const p = game.pl; game.paused = true;
  const list = [['map', p.maps], ['elixir', p.elixirs], ['shield', p.shields]].filter(x => x[1] > 0);
  const s = screen(`<h2>Çanta</h2><div class="shop">${list.map(([k, c]) => `<div class="item"><div class="ic">${ITEMS[k].ic}</div><div class="nm">${ITEMS[k].name} ×${c}</div><div class="ds">${ITEMS[k].desc}</div><button class="btn small" data-k="${k}">Kullan</button></div>`).join('')}</div><button class="btn sec" id="close" style="margin-top:12px">Kapat</button>`);
  s.querySelectorAll('[data-k]').forEach(el => click(el, () => { ui.innerHTML = ''; game.paused = false; game.useItem(el.dataset.k); }));
  click($('#close'), () => { ui.innerHTML = ''; game.paused = false; });
}
function openShop() {
  const mc = game.nearMerchant; if (!mc) return; game.paused = true;
  const render = () => {
    const p = game.pl;
    const s = screen(`<div class="topbar"><span></span><span class="pill">${coin} ${p.gold}</span></div>
      <h2 style="margin:0">🛒 Tünel Tüccarı</h2><div class="sub" style="margin:0 0 8px">"Altının varsa malım var, yabancı. Ama stok az…"</div>
      <div class="shop shop4">${mc.stock.map((s, i) => `<div class="item"><div class="ic">${ITEMS[s.id].ic}</div><div class="nm">${ITEMS[s.id].name}</div><div class="ds">${ITEMS[s.id].desc} · Stok: ${s.stock}</div><button class="btn small" data-i="${i}" ${s.stock <= 0 || p.gold < s.price ? 'disabled' : ''}>${s.price} ${coin}</button></div>`).join('')}</div>
      <button class="btn sec" id="close" style="margin-top:12px">Yola devam</button>`);
    s.querySelectorAll('[data-i]').forEach(el => click(el, () => { if (game.buy(mc, +el.dataset.i)) toast('Satın alındı!'); render(); }));
    click($('#close'), () => { ui.innerHTML = ''; game.paused = false; });
  };
  render();
}
function mapPeek(L, sec) {
  const s = screen(`<canvas id="peek" style="height:88vh;border-radius:10px;box-shadow:0 0 0 3px #6b4a2a"></canvas>`, 'dim'); s.style.pointerEvents = 'none';
  drawKroki($('#peek'), L, { w: 1000, h: 1000, explored: game.explored, player: game.pl.pos });
  game.paused = true; setTimeout(() => { if (state === 'play') { ui.innerHTML = ''; game.paused = false; } }, sec * 1000);
}
function endGame() { Audio.boss(false); clearFloat(); hud.classList.add('hidden'); hud.innerHTML = ''; if (game) { game.dispose(); game = null; } state = 'menu'; Audio.music(null); }

function endScreen(r, L, cfg) {
  const P = L.P; let reward = 0, title, body = '';
  if (cfg.mode === 'adventure') {
    if (r.won) {
      reward = r.gold + 20 + P.n * 4 + (P.boss ? 100 + P.n * 5 : 0);
      S.stars[P.n] = Math.max(S.stars[P.n] || 0, r.stars); if (S.unlocked === P.n && P.n < 100) S.unlocked = P.n + 1;
      title = P.boss ? '🏆 Boss Yenildi!' : '🎉 Çıkışı Buldun!';
    } else { reward = Math.floor(r.gold * 0.5); title = '💀 Dehliz seni yuttu…'; }
  } else if (cfg.mode === 'race') {
    S.races++; if (r.won && r.place === 1) S.raceWins++;
    reward = r.won ? [0, 150, 80, 40, 20][r.place] || 10 : 5; reward += Math.floor(r.gold * 0.5);
    title = r.won ? (r.place === 1 ? '🥇 Birinci oldun!' : `🏁 ${r.place}. oldun`) : cfg.online ? '🏁 Rakibin çıkışa senden önce ulaştı' : '💀 Yarışı tamamlayamadın';
  } else { reward = r.won ? 140 : 15; reward += Math.floor(r.gold * 0.5); title = r.won ? '🏆 Takımın kazandı!' : '😓 Rakip takım önce çıktı'; }
  S.gold += reward; Save.save();
  const t = Math.round(r.time), mm = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  const st = cfg.mode === 'adventure' && r.won ? `<div class="stars">${[1, 2, 3].map(i => `<span class="${i <= r.stars ? 'on' : ''}">★</span>`).join('')}</div>` : '';
  const s = screen(`<h2 style="font-size:min(8vh,40px)">${title}</h2>${st}
    <div class="panel"><div class="stat"><span>Süre</span><span>${mm}</span><span>Yenilen yaratık</span><span>${r.kills}</span><span>Toplanan altın</span><span>${r.gold}</span><span>Kazanç</span><span>+${reward} ${coin}</span></div></div>
    ${cfg.mode === 'adventure' && r.won ? `<div class="sub">⭐ ${r.stars}/3 · Hızlı bitir (${Math.round(r.par)} sn altı) ve canının yarısını koru</div>` : ''}
    <div class="row" style="margin-top:14px">
      ${cfg.mode === 'adventure' && r.won && P.n < 100 ? '<button class="btn" id="next">Sonraki bölüm ▶</button>' : ''}
      ${cfg.online ? '' : `<button class="btn ${r.won ? 'sec' : ''}" id="again">${r.won ? 'Tekrar oyna' : 'Tekrar dene'}</button>`}
      <button class="btn sec" id="menu">Menü</button></div>`);
  $('#next') && click($('#next'), () => { endGame(); prep({ mode: 'adventure', n: P.n + 1 }); });
  $('#again') && click($('#again'), () => { endGame(); prep(cfg); });
  click($('#menu'), () => { endGame(); if (cfg.online) leaveNet(); menu(); });
}

// ------------------------------------------------------------------ döngü
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (state === 'play' && game) {
    keyMove(); game.update(dt, input); updFloat(dt);
    if (hudEls.hp) {
      const p = game.pl; hudEls.hp.style.transform = `scaleX(${p.hp / p.hpMax})`; hudEls.st.style.transform = `scaleX(${p.st / p.stMax})`; hudEls.fd.style.transform = `scaleX(${p.food / 100})`;
      const t = Math.floor(game.time); hudEls.time.textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
      hudEls.cd.style.transform = `scaleY(${Math.max(0, Math.min(1, p.cd / (game.weapon.cd || 1)))})`;
      if ((game._mini = (game._mini || 0) + dt) > 0.1) { game._mini = 0; drawMini(hudEls.mini, game); if (game.bots.length) { const st = game.raceStandings(); hudEls.race.innerHTML = st.map((x, i) => `<div class="${x.me ? 'me' : ''}">${i + 1}. ${x.name}${x.done ? ' ✓' : ''}${cfg_team(x)}</div>`).join(''); } if (game.boss && game.bossAwake) bossBar(game.boss); }
    }
  } else if (showcase && state !== 'loading' && state !== 'kroki') showcase.update(dt, view);
  else if (state === 'kroki' && showcase) showcase.update(dt, 'menu');
}
const cfg_team = (x) => game.cfg.mode === 'team' ? (x.team === 'A' ? ' 🟢' : ' 🔴') : '';
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); game?.resize(); if (showcase) { showcase.cam.aspect = innerWidth / innerHeight; showcase.cam.updateProjectionMatrix(); } });
// Android geri tuşu ve arka plan
function askExit() {
  const inPlay = state === 'play' && game && !game.over; if (inPlay) game.paused = true;
  const d = document.createElement('div'); d.id = 'exitAsk'; d.className = 'scr dim'; d.style.cssText = 'position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;pointer-events:auto;background:rgba(0,0,0,.55)';
  d.innerHTML = `<div class="panel col" style="max-width:min(90vw,420px)"><h2 style="margin:0">Çıkmak istiyor musun?</h2>${inPlay ? '<div class="sub">Bu bölümdeki ilerlemen kaybolur.</div>' : ''}<div class="row"><button class="btn red" id="exYes">Evet, çık</button><button class="btn sec" id="exNo">Hayır</button></div></div>`;
  document.body.appendChild(d);
  click(d.querySelector('#exNo'), () => { d.remove(); if (inPlay) game.paused = false; });
  click(d.querySelector('#exYes'), () => { d.remove(); if (state === 'menu') { window.DehlizApp?.exit(); return; } if (game) endGame(); menu(); });
}
window.kfsBack = () => { const ask = document.getElementById('exitAsk'); if (ask) { ask.remove(); if (game && state === 'play') game.paused = false; return true; } if (state === 'play' || state === 'kroki' || (state === 'menu' && onMain)) { askExit(); return true; } menu(); return true; };
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseAll(); else resumeAll(); });
window.kfsPause = () => { pauseAll(); if (state === 'play' && game && !game.over && !game.paused) pauseMenu(); };

(async () => {
  const prog = loadingScreen();
  requestAnimationFrame(frame);
  try { await Promise.all([loadAll(prog), loadCaveTextures(renderer)]); buildRealWeapons(A); } catch (e) { screen(`<h2>Yükleme hatası</h2><div class="sub">${e.message}</div>`); console.error(e); return; }
  showcase = makeShowcase();
  if (location.hash.startsWith('#test')) { const n = +(location.hash.split('=')[1] || 1); S.weapons = WEAPONS.map(w => w.id); start({ mode: 'adventure', n, loadout: ['sword', 'crossbow', 'fire'], kits: 1, foods: 1, hero: S.hero }); window.__go = () => document.querySelector('#go')?.click(); return; }
  menu();
  const tap = () => { Audio.init(); Audio.music(state === 'play' ? 'cave' : 'menu'); removeEventListener('pointerdown', tap); };
  addEventListener('pointerdown', tap);
})();
window.__dbg = () => game;
