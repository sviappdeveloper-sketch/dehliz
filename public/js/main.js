// Dehliz — giriş noktası: ekranlar, menü, hazırlık, kroki, HUD, kontroller
import * as THREE from 'three';
import { loadAll, Rig, A, blob, prop } from './assets.js';
import { loadCaveTextures, makeMenuField, caveMaterial, buildHeightMesh } from './cave.js';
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
const input = { mx: 0, mz: 0, attack: false, sprint: false, dodge: false, look: 0 };

function screen(html, cls = 'dim') { ui.innerHTML = `<div class="scr ${cls}">${html}</div>`; return ui.firstChild; }
function toast(t, ms = 2200) { const d = document.createElement('div'); d.textContent = t; toastBox.appendChild(d); setTimeout(() => d.remove(), ms); while (toastBox.children.length > 3) toastBox.firstChild.remove(); }
function click(el, fn) { el.addEventListener('click', (e) => { Audio.init(); Audio.play('click'); fn(e); }); }
const coin = '<i class="coin"></i>';

// ------------------------------------------------------------------ vitrin sahnesi (menü arka planı)
function makeShowcase() {
  const sc = new THREE.Scene(); sc.background = new THREE.Color(0x0d0805); sc.fog = new THREE.FogExp2(0x0d0805, 0.06);
  const cam = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 80);
  const add = (n, x, z, r = 0, s = 1) => { const p = prop(n); if (p) { p.position.set(x, 0, z); p.rotation.y = r; p.scale.setScalar(s); sc.add(p); } return p; };
  { const mf = makeMenuField(); const mm = caveMaterial(0xffffff); buildHeightMesh(mf, [-12, -20, 12, 8], 0.3, sc, mm); }
  add('barrel_large', -3.4, -3.6, 0.4); add('crates_stacked', 3.6, -3.2, -0.3); add('chest_gold', 2.2, -2.6, -0.6); add('coin_stack_large', 1.4, -3.4, 0);
  const t1 = add('torch_mounted', -3.0, -4.9, 0.35); t1 && (t1.position.y = 2.2); const t2 = add('torch_mounted', 3.3, -4.6, -0.35); t2 && (t2.position.y = 2.2);
  const l1 = new THREE.PointLight(0xff9a3a, 14, 14, 1.4); l1.position.set(-2.9, 2.8, -4.4); sc.add(l1);
  const l2 = new THREE.PointLight(0xff9a3a, 14, 14, 1.4); l2.position.set(3.2, 2.8, -4.1); sc.add(l2);
  const key = new THREE.PointLight(0xffd7a0, 12, 12, 1.2); key.position.set(2.5, 3.5, 3); sc.add(key);
  const rim = new THREE.PointLight(0x6a8cff, 10, 10, 1.4); rim.position.set(-3, 2.5, -1.5); sc.add(rim);
  sc.add(new THREE.HemisphereLight(0x8a9bc8, 0x3a2414, 0.6));
  // kapıdan sızan ışık
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.4), new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false })); beam.position.set(1.3, 1.9, -15); sc.add(beam);
  // dekor yaratıklar
  const sk = new Rig('skel_warrior'); sk.setWeapon(['2H_Axe']); sk.group.position.set(-2.6, 0, -3.6); sk.group.rotation.y = 0.6; sk.play('Idle_Combat'); sc.add(sk.group);
  const sk2 = new Rig('skel_rogue'); sk2.setWeapon(['Knife']); sk2.group.position.set(3.2, 0, -2.4); sk2.group.rotation.y = -0.8; sk2.play('Idle'); sc.add(sk2.group);
  let hero = null; const holder = new THREE.Group(); sc.add(holder); holder.add(blob(1.4));
  const setHero = (id, wpn) => { if (hero) holder.remove(hero.group); hero = new Rig(id); const w = WMAP[wpn || S.loadout[0]]; hero.setWeapon(w.mesh, w.off || []); hero.play('Idle'); holder.add(hero.group); hero.once('Cheer', 1); };
  setHero(S.hero);
  let t = 0;
  return { sc, cam, setHero, get hero() { return hero; }, holder, update(dt, view = 'menu') {
    t += dt; hero?.update(dt); sk.update(dt); sk2.update(dt);
    if (hero && !hero.busy() && hero.cur?.getClip().name !== 'Idle') hero.play('Idle');
    const off = view === 'prep' ? -2.1 : view === 'heroes' ? 0 : 1.6;
    holder.position.x += (off - holder.position.x) * Math.min(1, dt * 4);
    holder.rotation.y = Math.sin(t * 0.4) * 0.35 + (view === 'heroes' ? t * 0.6 : 0.2);
    cam.position.set(Math.sin(t * 0.08) * 0.5, 1.75, 5.2); cam.lookAt(0, 1.05, 0);
    l1.intensity = 13 + Math.sin(t * 9) * 1.5; l2.intensity = 13 + Math.sin(t * 8 + 2) * 1.5;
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
  state = 'menu'; hud.classList.add('hidden'); view = 'menu'; Audio.music('menu');
  const s = screen(`
    <div class="topbar"><span class="pill">${coin} ${S.gold}</span><span class="pill">⭐ ${Save.totalStars()} / 300</span></div>
    <div style="margin-right:40vw;display:flex;flex-direction:column;align-items:center">
      <div class="title">DEHLİZ</div><div class="sub">Krokiyi ezberle, mağaraya gir, doğru çıkışı bul.</div>
      <div class="menu-btns">
        <button class="btn" id="bAdv" style="grid-column:1/-1;font-size:min(5.2vh,24px)">⚔️ Macera · Bölüm ${Math.min(100, S.unlocked)}</button>
        <button class="btn sec" id="bRace">🏁 Rekabet</button>
        <button class="btn sec" id="bTeam">🤝 Takım</button>
        <button class="btn sec" id="bHero">🧙 Kahramanlar</button>
        <button class="btn sec" id="bArm">🗡️ Cephanelik</button>
      </div>
      <div class="row" style="margin-top:12px"><button class="btn sec small" id="bSet">⚙️ Ayarlar</button></div>
    </div>
    <div class="ver">v${VERSION}</div><div class="credit">Karakterler: Ara 3D Gen (MakeHuman, CC0) · Dokular: ambientCG (CC0) · Eşyalar: KayKit (CC0) · Motor: three.js</div>`, '');
  s.style.background = 'linear-gradient(90deg,rgba(8,5,3,.85),rgba(8,5,3,.35) 55%,rgba(8,5,3,0))';
  click($('#bAdv'), () => levelSelect());
  click($('#bRace'), () => versusSetup('race'));
  click($('#bTeam'), () => versusSetup('team'));
  click($('#bHero'), () => heroes());
  click($('#bArm'), () => armory());
  click($('#bSet'), () => settings());
}
let view = 'menu';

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
      <div class="sub" style="margin:0;font-size:min(3vh,13px)">Şimdilik bilgisayar rakiplere karşı. Telefonlar arası çevrimiçi oyun sonraki sürümde geliyor.</div>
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
    <div class="sub" style="font-size:min(2.8vh,12px)">Karakterler ve animasyonlar: Ara 3D Gen (MIT; MakeHuman CC0; hareket yakalama: CMU Graphics Lab, mocap.cs.cmu.edu) · Kaya dokuları: ambientCG (CC0) · Eşyalar: KayKit Dungeon Remastered (Kay Lousberg, CC0) · Sesler: ElevenLabs · three.js (MIT) · Rubik yazı tipi (OFL)</div>
    <button class="btn sec" id="back">Tamam</button></div>`);
  click($('#tm'), () => { S.music = !S.music; Audio.setMusic(S.music); Save.save(); settings(); });
  click($('#ts'), () => { S.sfx = !S.sfx; Audio.setSfx(S.sfx); Save.save(); settings(); });
  click($('#back'), menu);
}

// ------------------------------------------------------------------ kroki ve oyun başlangıcı
function start(cfg) {
  const P = levelParams(cfg.n);
  const L = buildLevel(P, { seed: cfg.seed ?? P.seed });
  if (cfg.mode !== 'adventure') { L.boss = null; }
  state = 'kroki'; view = 'menu';
  const s = screen(`<div id="kroki"><canvas id="krokiCanvas"></canvas><div class="kside">
      <h2 style="margin:0">${cfg.mode === 'adventure' ? 'Bölüm ' + P.n : cfg.mode === 'race' ? 'Rekabet' : 'Takım Yarışı'}</h2>
      <div class="sub" style="margin:0">Krokiyi ezberle! İçeride harita yok. <b style="color:#ff8a7a">Kırmızı çarpı</b> doğru çıkış, diğer kapılar tuzak.</div>
      <div class="countdown" id="cd">${P.memorize}</div>
      <button class="btn" id="go">Başla ▶</button>
      <button class="btn sec small" id="back">Vazgeç</button></div></div>`, 'dim');
  drawKroki($('#krokiCanvas'), L, { w: 1100, h: 1100 });
  let left = P.memorize; Audio.music(null);
  const iv = setInterval(() => { left--; const el = $('#cd'); if (!el) return clearInterval(iv); el.textContent = Math.max(0, left); if (left <= 3 && left > 0) Audio.play('countdown'); if (left <= 0) { clearInterval(iv); go(); } }, 1000);
  const go = () => { clearInterval(iv); Audio.play('go'); play(L, cfg); };
  click($('#go'), go); click($('#back'), () => { clearInterval(iv); menu(); });
}

// ------------------------------------------------------------------ oyun
let hudEls = {}, dmgLayer = [];
function play(L, cfg) {
  state = 'play'; ui.innerHTML = ''; Audio.music('cave');
  if (game) game.dispose();
  game = new Game(renderer, L, cfg, {
    hud: () => updHud(), toast: (t) => toast(t), dmg: (pos, v, cls, h) => floatText(pos, v, cls, h),
    prompt: (k) => { hudEls.prompt.classList.toggle('hidden', !k); },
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
    <div id="joy"><div class="joyb hidden"><div class="joyk"></div></div></div>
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
    <div class="prompt hidden" id="hPrompt"><button class="btn" id="shopBtn">🛒 Tüccarla konuş</button></div>`;
  hudEls = { hp: $('.bar.hp>i', hud), st: $('.bar.st>i', hud), fd: $('.bar.fd>i', hud), gold: $('#hGold'), time: $('#hTime'), mini: $('#mini'), prompt: $('#hPrompt'), vign: $('.vign', hud), race: $('#hRace'), boss: $('#hBoss'), wslots: $('#wslots'), kit: $('#cKit'), food: $('#cFood'), more: $('#aMore'), cd: $('#aCd') };
  bindControls();
  click($('#hPause'), pauseMenu);
  click($('#shopBtn'), () => openShop());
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
  const joy = $('#joy'), base = $('.joyb', joy), knob = $('.joyk', joy); let jid = null, ox = 0, oy = 0;
  const R = () => base.offsetWidth / 2 || 70;
  joy.addEventListener('pointerdown', (e) => { Audio.init(); jid = e.pointerId; ox = e.clientX; oy = e.clientY; base.style.left = ox + 'px'; base.style.top = (oy - joy.getBoundingClientRect().top) + 'px'; base.classList.remove('hidden'); joy.setPointerCapture(e.pointerId); });
  joy.addEventListener('pointermove', (e) => { if (e.pointerId !== jid) return; let dx = e.clientX - ox, dy = e.clientY - oy; const r = R(), l = Math.hypot(dx, dy); if (l > r) { dx *= r / l; dy *= r / l; } input.mx = dx / r; input.mz = dy / r; knob.style.transform = `translate(${dx * 0.75}px,${dy * 0.75}px)`; });
  const up = (e) => { if (e.pointerId !== jid) return; jid = null; input.mx = input.mz = 0; base.classList.add('hidden'); knob.style.transform = ''; };
  joy.addEventListener('pointerup', up); joy.addEventListener('pointercancel', up);
  const look = $('#look'); let lid = null, lx = 0;
  look.addEventListener('pointerdown', (e) => { lid = e.pointerId; lx = e.clientX; look.setPointerCapture(e.pointerId); });
  look.addEventListener('pointermove', (e) => { if (e.pointerId !== lid) return; input.look += (e.clientX - lx) * (900 / innerWidth); lx = e.clientX; });
  look.addEventListener('pointerup', () => lid = null); look.addEventListener('pointercancel', () => lid = null);
  const hold = (el, on, off) => { el.addEventListener('pointerdown', (e) => { e.stopPropagation(); el.classList.add('down'); Audio.init(); on(); el.setPointerCapture(e.pointerId); }); const u = () => { el.classList.remove('down'); off?.(); }; el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u); };
  hold($('#aAtk'), () => input.attack = true, () => input.attack = false);
  hold($('#aRun'), () => input.sprint = !input.sprint ? true : false, null);
  hold($('#aDodge'), () => input.dodge = true);
  hold($('#aKit'), () => game?.useItem('kit')); hold($('#aFood'), () => game?.useItem('food'));
}
const keys = {};
addEventListener('keydown', (e) => { keys[e.code] = 1; Audio.init(); if (state !== 'play' || !game) return;
  if (e.code === 'Space') input.attack = true; if (e.code === 'ShiftLeft') input.sprint = true; if (e.code === 'KeyR') input.dodge = true;
  if (e.code === 'Digit1') game.equip(0); if (e.code === 'Digit2') game.equip(1); if (e.code === 'Digit3') game.equip(2);
  if (e.code === 'KeyF') game.useItem('kit'); if (e.code === 'KeyG') game.useItem('food'); if (e.code === 'KeyE' && game.nearMerchant) openShop(); if (e.code === 'Escape') pauseMenu(); });
addEventListener('keyup', (e) => { keys[e.code] = 0; if (e.code === 'Space') input.attack = false; if (e.code === 'ShiftLeft') input.sprint = false; });
function keyMove() { const kx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), kz = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0); if (kx || kz) { input.mx = kx; input.mz = kz; input._k = 1; } else if (input._k) { input.mx = input.mz = 0; input._k = 0; } if (keys.ArrowLeft) input.look -= 8; if (keys.ArrowRight) input.look += 8; }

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
    title = r.won ? (r.place === 1 ? '🥇 Birinci oldun!' : `🏁 ${r.place}. oldun`) : '💀 Yarışı tamamlayamadın';
  } else { reward = r.won ? 140 : 15; reward += Math.floor(r.gold * 0.5); title = r.won ? '🏆 Takımın kazandı!' : '😓 Rakip takım önce çıktı'; }
  S.gold += reward; Save.save();
  const t = Math.round(r.time), mm = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  const st = cfg.mode === 'adventure' && r.won ? `<div class="stars">${[1, 2, 3].map(i => `<span class="${i <= r.stars ? 'on' : ''}">★</span>`).join('')}</div>` : '';
  const s = screen(`<h2 style="font-size:min(8vh,40px)">${title}</h2>${st}
    <div class="panel"><div class="stat"><span>Süre</span><span>${mm}</span><span>Yenilen yaratık</span><span>${r.kills}</span><span>Toplanan altın</span><span>${r.gold}</span><span>Kazanç</span><span>+${reward} ${coin}</span></div></div>
    ${cfg.mode === 'adventure' && r.won ? `<div class="sub">⭐ ${r.stars}/3 · Hızlı bitir (${Math.round(r.par)} sn altı) ve canının yarısını koru</div>` : ''}
    <div class="row" style="margin-top:14px">
      ${cfg.mode === 'adventure' && r.won && P.n < 100 ? '<button class="btn" id="next">Sonraki bölüm ▶</button>' : ''}
      <button class="btn ${r.won ? 'sec' : ''}" id="again">${r.won ? 'Tekrar oyna' : 'Tekrar dene'}</button>
      <button class="btn sec" id="menu">Menü</button></div>`);
  $('#next') && click($('#next'), () => { endGame(); prep({ mode: 'adventure', n: P.n + 1 }); });
  click($('#again'), () => { endGame(); prep(cfg); });
  click($('#menu'), () => { endGame(); menu(); });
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
window.kfsBack = () => { if (state === 'play' && game && !game.over) { if (game.paused) { ui.innerHTML = ''; game.paused = false; } else pauseMenu(); return true; } if (state !== 'menu') { menu(); return true; } return false; };
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseAll(); else resumeAll(); });
window.kfsPause = () => { pauseAll(); if (state === 'play' && game && !game.over && !game.paused) pauseMenu(); };

(async () => {
  const prog = loadingScreen();
  requestAnimationFrame(frame);
  try { await Promise.all([loadAll(prog), loadCaveTextures(renderer)]); } catch (e) { screen(`<h2>Yükleme hatası</h2><div class="sub">${e.message}</div>`); console.error(e); return; }
  showcase = makeShowcase();
  if (location.hash.startsWith('#test')) { const n = +(location.hash.split('=')[1] || 1); S.weapons = WEAPONS.map(w => w.id); start({ mode: 'adventure', n, loadout: ['sword', 'crossbow', 'fire'], kits: 1, foods: 1, hero: S.hero }); window.__go = () => document.querySelector('#go')?.click(); return; }
  menu();
  const tap = () => { Audio.init(); Audio.music(state === 'play' ? 'cave' : 'menu'); removeEventListener('pointerdown', tap); };
  addEventListener('pointerdown', tap);
})();
window.__dbg = () => game;
