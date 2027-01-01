// Dehliz — oyun dünyası, oyuncu, yaratıklar, savaş, ganimet, yarış botları
import * as THREE from 'three';
import { A, Rig, Beast, makeCreature, blob, prop } from './assets.js';
import { CELL, HEROES, WEAPONS, CREATURES, TIERS, ITEMS, MERCHANT_STOCK } from './data.js';
import { buildWorld, collide, collideField, los, cx, cz } from './world.js';
import { N, E, S, W, DIRS } from './maze.js';
import { Audio } from './audio.js';
import { OUT_LEN } from './cave.js';

const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpV3 = new THREE.Vector3();
const WMAP_G = Object.fromEntries(WEAPONS.map(w => [w.id, w]));
const WMAP = Object.fromEntries(WEAPONS.map(w => [w.id, w]));
const HMAP = Object.fromEntries(HEROES.map(h => [h.id, h]));
const ang = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const lerpAng = (a, b, t) => a + ang(b - a) * t;

function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
export class Game {
  constructor(renderer, L, cfg, cb) {
    this.r = renderer; this.L = L; this.cfg = cfg; this.cb = cb; this.m = L.m;
    this.tier = TIERS[L.P.tier]; this.P = L.P;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.tier.fog);
    this.scene.fog = new THREE.FogExp2(this.tier.fog, 0.028);
    this.camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 120);
    this.world = buildWorld(this.scene, L, this.tier);
    this.time = 0; this.over = false; this.paused = false;
    this.mobs = []; this.shots = []; this.items = []; this.fx = []; this.bots = []; this.merchants = []; this.traps = [];
    this.kills = 0; this.explored = new Uint8Array(this.m.w * this.m.h); this.kitUsed = 0;
    this.finishOrder = [];
    this.flowFrom = -1; this.flow = null;
    this.makePlayer();
    this.spawnObjects();
    for (const mb of L.mobs) if (!(cfg.mode !== 'adventure' && Math.random() < 0.35)) this.spawnMob(mb.type, mb.x, mb.y);
    if (L.boss && cfg.mode === 'adventure') this.spawnBoss(L.boss);
    this.net = cfg.net || null; this.myTeam = cfg.myTeam || 'A';
    if (cfg.mode !== 'adventure') this.makeBots();
    if (this.net) this.bindNet();
    this.camYaw = -Math.PI / 2; this.camPitch = 0.98; this.camDist = 10; this.camMode = this.cfg.cam || 'tps'; this.camLook = -0.08; this.lookT = 0; this.turnRate = 0; this.introT = this.cam0 = 2.8;
    this.camera.position.set(this.pl.pos.x - 6, 7, this.pl.pos.z);
    this.shake = 0; this.bossAwake = false; Audio.boss(false);
  }

  // ------------------------------------------------------------- oyuncu
  makePlayer() {
    const h = HMAP[this.cfg.hero];
    const rig = new Rig(h.id); this.scene.add(rig.group);
    rig.group.add(blob(1.3));
    const lantern = new THREE.PointLight(0xffc89a, 16, 26, 1.1); this.scene.add(lantern);
    if (this.r.shadowMap.enabled) { lantern.castShadow = true; lantern.shadow.mapSize.set(512, 512); lantern.shadow.bias = -0.004; lantern.shadow.radius = 3; lantern.shadow.camera.near = 0.3; lantern.shadow.camera.far = 22; }
    const s = this.world.entryWorld;
    this.pl = {
      rig, hero: h, pos: new THREE.Vector3(s.x, 0, s.z), rot: Math.PI / 2, vel: new THREE.Vector3(),
      hp: h.hp, hpMax: h.hp, st: h.st, stMax: h.st, food: 100,
      gold: 0, kits: this.cfg.kits ?? 1, foods: this.cfg.foods ?? 1, bolts: 14, bombs: 3, maps: 0, elixirs: 0, shields: 0,
      weapons: this.cfg.loadout.slice(0, 3), wi: 0, cd: 0, iframe: 0, dodgeT: 0, poison: 0, elixirT: 0, shieldT: 0, alive: true, stepT: 0, lantern,
      attackHold: false,
    };
    this.equip(0);
  }
  equip(i) {
    const p = this.pl; if (i >= p.weapons.length) return; p.wi = i; const w = WMAP[p.weapons[i]];
    p.rig.setWeapon(w.mesh, w.off || []);
    this.cb.hud?.();
  }
  get weapon() { return WMAP[this.pl.weapons[this.pl.wi]]; }

  // ------------------------------------------------------------- nesneler
  spawnObjects() {
    for (const o of this.L.objs) {
      const x = cx(o.x), z = cz(o.y);
      if (o.kind === 'merchant') continue;
      else if (o.kind === 'trap') this.spawnTrap(o, x, z);
      else this.dropItem(o.kind, x, z, o.gold, true);
    }
  }
  spawnMerchant(o, x, z) {
    const rig = new Rig('hooded', { tint: 0xd9b382 }); rig.group.position.set(x, 0, z);
    rig.play('Sit_Floor_Idle'); this.scene.add(rig.group);
    // tezgâh, mum ve fener ışığı
    const add = (n, dx, dz, s = 1, ry = 0) => { const p = prop(n); if (!p) return; p.position.set(x + dx, 0, z + dz); p.scale.setScalar(s); p.rotation.y = ry; this.scene.add(p); return p; };
    add('table_small', 0, 0.9, 0.9); add('candle_lit', 0.3, 0.9, 1); add('barrel_small_stack', -1.1, -0.9, 0.8); add('banner_patternA_blue', 0, -1.6, 0.7);
    const l = new THREE.PointLight(0x9fd0ff, 5, 7, 1.6); l.position.set(x, 2.4, z); this.scene.add(l);
    const sign = makeLabel('🛒 Tüccar', '#7fd0ff'); sign.position.set(x, 2.6, z); this.scene.add(sign);
    this.merchants.push({ o, rig, pos: new THREE.Vector3(x, 0, z), stock: o.stock });
  }
  spawnTrap(o, x, z) {
    const sp = prop('floor_tile_big_spikes'); if (!sp) return;
    sp.position.set(x, -0.6, z); sp.scale.set(0.75, 1, 0.75); this.scene.add(sp);
    this.traps.push({ mesh: sp, pos: new THREE.Vector3(x, 0, z), phase: o.phase, up: false, hitT: 0 });
  }
  dropItem(kind, x, z, gold = 0, placed = false) {
    let mesh;
    if (kind === 'gold') { mesh = prop(gold > 15 ? 'coin_stack_large' : 'coin_stack_small') || new THREE.Group(); }
    else if (kind === 'coin') { mesh = prop('coin') || new THREE.Group(); mesh.scale.setScalar(1.4); }
    else if (kind === 'chest') { mesh = prop('chest_gold') || new THREE.Group(); }
    else if (kind === 'food') { mesh = prop('plate_food_A') || new THREE.Group(); mesh.scale.setScalar(1.3); }
    else if (kind === 'kit') { mesh = makeKit(); }
    else if (kind === 'bolt') { mesh = makeBolts(); }
    else if (kind === 'bomb') { mesh = makeBombMesh(); mesh.scale.setScalar(1.3); }
    else if (kind === 'elixir') { mesh = prop('bottle_A_green') || new THREE.Group(); mesh.scale.setScalar(1.5); }
    else mesh = new THREE.Group();
    const g = new THREE.Group(); g.add(mesh); g.position.set(x, 0, z);
    if (kind !== 'chest') { const ring = glowRing(kind === 'kit' ? 0xff5a4a : kind === 'food' ? 0x7aff6a : kind === 'gold' || kind === 'coin' ? 0xffd24a : 0x7fd0ff); g.add(ring); }
    this.scene.add(g);
    const it = { kind, g, mesh, pos: g.position, gold, t: Math.random() * 6, opened: false, vy: placed ? 0 : 4 + Math.random() * 2, vx: placed ? 0 : (Math.random() - .5) * 3, vz: placed ? 0 : (Math.random() - .5) * 3, y: placed ? 0 : 0.6, age: 0 };
    this.items.push(it); return it;
  }

  // ------------------------------------------------------------- yaratıklar
  spawnMob(type, gx, gy, opts = {}) {
    const d = CREATURES[type]; if (!d) return;
    const mult = this.P.mult * (opts.mult || 1) * (this.cfg.mode !== 'adventure' ? 0.8 : 1);
    let rig = null, mesh, beast = null;
    const scale = opts.scale || 1;
    if (d.model.startsWith('skel_')) { rig = new Rig(d.model, { scale, tint: opts.tint ?? d.tint, emissive: opts.emissive }); mesh = rig.group; if (d.weapon) rig.setWeapon([d.weapon]); rig.play('Idle', 0, 0.8 + Math.random() * 0.4); }
    else if (A.beasts[d.model]) { beast = new Beast(d.model, scale, { tint: opts.tint, emissive: opts.emissive }); mesh = new THREE.Group(); mesh.add(beast.group); beast.play(beast.has('fly') ? 'fly' : beast.has('idle') ? 'idle' : 'walk', 0, beast.has('idle') || beast.has('fly') ? 1 : 0); beast.mixer.update(Math.random()); }
    else { mesh = new THREE.Group(); const c = makeCreature(d.model, opts.tint); c.scale.setScalar(scale * (d.model === 'golem' ? 1.15 : 1.15)); mesh.add(c); mesh.userData.c = c; }
    mesh.add(blob(1.2 * scale));
    const x = opts.x ?? cx(gx) + (Math.random() - 0.5) * 1.2, z = opts.z ?? cz(gy) + (Math.random() - 0.5) * 1.2;
    mesh.position.set(x, 0, z); this.scene.add(mesh);
    const mob = {
      type, d, rig, beast, mesh, pos: mesh.position, rot: Math.random() * 6, hp: d.hp * mult * (opts.hpMul || 1), hpMax: d.hp * mult * (opts.hpMul || 1), dmg: d.dmg * (0.7 + mult * 0.3) * (opts.dmgMul || 1),
      speed: d.speed * (0.9 + Math.random() * 0.2) * (opts.speedMul || 1), state: opts.alert ? 'chase' : 'wander', target: null, cd: 1 + Math.random(), wind: 0, slowT: 0, hitT: 0, lost: 0, alive: true,
      scale, small: opts.small, boss: opts.boss, t: Math.random() * 10, home: [gx, gy], wanderT: 0, vk: new THREE.Vector3(), aggro: null,
    };
    if (opts.boss) mob.radius = 0.9 * scale * 0.7; else mob.radius = 0.45 * scale;
    if (rig && opts.alert) rig.once('Skeletons_Awaken_Standing', 1.4);
    this.mobs.push(mob); return mob;
  }
  spawnBoss(b) {
    const base = CREATURES[b.base];
    const mob = this.spawnMob(b.base, b.x, b.y, { scale: b.scale, boss: b, hpMul: b.hp / base.hp / this.P.mult, dmgMul: b.dmg / base.dmg, speedMul: 1.05, tint: b.base.startsWith('skel') || ['minion', 'warrior', 'rogue', 'mageSk'].includes(b.base) ? 0xff8a7a : 0xff6a4a, emissive: 0x551100 });
    mob.state = 'sleep'; mob.name = b.name; mob.specT = 6; this.boss = mob;
    const l = new THREE.PointLight(0xff4a2a, 8, 12, 1.5); l.position.set(0, 3, 0); mob.mesh.add(l);
  }

  // ------------------------------------------------------------- yarış botları
  makeBots() {
    const rivals = this.cfg.rivals || [];
    const realExit = this.L.exits[0]; this.exitDist = this.m.bfs(realExit.x, realExit.y);
    rivals.forEach((rv, i) => {
      const rig = new Rig(rv.hero); this.scene.add(rig.group); rig.group.add(blob(1.3));
      const w = ['sword', 'axe', 'daggers'][i % 3]; const wd = WMAP[w]; rig.setWeapon(wd.mesh, wd.off || []);
      const tag = makeLabel(rv.name, rv.team === 'A' ? '#7fffa0' : '#ff9a8a'); tag.position.y = 2.6; rig.group.add(tag);
      const s = this.world.entryWorld;
      const bot = { rig, name: rv.name, team: rv.team, hero: rv.hero, pos: new THREE.Vector3(s.x - 1 - i * 0.6, 0, s.z + (i % 2 ? 0.8 : -0.8)), rot: Math.PI / 2, hp: 120, hpMax: 120,
        speed: 4.1 + Math.random() * 0.6 + (this.cfg.botSkill || 0) * 0.5, route: rv.remote ? [] : this.botRoute(rv.skill ?? 0.5), ri: 0, cd: 0, alive: true, dead: 0, finished: false, wait: 1.2 + i * 0.4,
        remote: !!rv.remote, id: rv.id, tgt: null };
      rig.group.position.copy(bot.pos); this.bots.push(bot);
    });
  }
  botRoute(skill) {
    const m = this.m, L = this.L; const path = L.realPath; const route = [];
    for (let i = 0; i < path.length; i++) {
      const [x, y] = path[i]; route.push([x, y]);
      // kavşakta yanlış dala sapma (beceri düştükçe daha sık)
      if (i > 0 && i < path.length - 2 && m.degree(x, y) >= 3 && Math.random() > skill) {
        const nextK = path[i + 1][0] + ',' + path[i + 1][1], prevK = path[i - 1][0] + ',' + path[i - 1][1];
        const opts = m.neighbors(x, y).filter(([nx, ny]) => nx + ',' + ny !== nextK && nx + ',' + ny !== prevK);
        if (opts.length) {
          let [cx_, cy_] = opts[Math.floor(Math.random() * opts.length)]; const det = [[cx_, cy_]]; let px = x, py = y; const depth = 1 + Math.floor(Math.random() * 4);
          for (let k = 1; k < depth; k++) { const nn = m.neighbors(cx_, cy_).filter(([a, b]) => !(a === px && b === py)); if (!nn.length) break; px = cx_; py = cy_; [cx_, cy_] = nn[Math.floor(Math.random() * nn.length)]; det.push([cx_, cy_]); }
          route.push(...det, ...det.slice(0, -1).reverse(), [x, y]);
        }
      }
    }
    return route;
  }

  // ------------------------------------------------------------- ana döngü
  update(dt, inp) {
    if (this.paused || this.over) { this.render(); return; }
    dt = Math.min(dt, 0.05); this.time += dt;
    this.updatePlayer(dt, inp);
    this.updateMobs(dt);
    this.updateBots(dt);
    this.updateShots(dt);
    this.updateItems(dt);
    this.updateTraps(dt);
    this.updateFx(dt);
    this.updateGates(dt); this.updateGoal(dt); this.netSend(dt);
    this.updateCamera(dt, inp);
    this.updateLights();
    this.updateOutdoor(dt);
    this.render();
  }
  render() { this.world.flames.material.uniforms.t.value = this.time; if (this.world.dust) { this.world.dust.material.uniforms.t.value = this.time; this.world.dust.material.uniforms.c.value.copy(this.pl.pos); } this.r.render(this.scene, this.camera); }

  col(pos, r) {
    collideField(this.world.field, pos, r);
    // açık havadaki ağaç, sütun, kaya: daire çarpışma
    const C = this.world.colliders; if (C && C.length && this.world.field.outside(pos.x, pos.z) > 0.01) for (const c of C) { const dx = pos.x - c[0], dz = pos.z - c[1], rr = c[2] + r, d2 = dx * dx + dz * dz; if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2), k = (rr - d) / d; pos.x += dx * k; pos.z += dz * k; } }
    this.clampTunnel(pos);
  }
  cellOf(pos) { return [Math.floor(pos.x / CELL), Math.floor(pos.z / CELL)]; }
  extraOpen = (x, y, d) => {
    // giriş ve çıkış açıklıkları (çıkışlar kapalı tutulur; doğru çıkış zafer anında tetiklenir)
    const e = this.L.entry; return (x === e.x && y === e.y && d === e.d);
  };

  updatePlayer(dt, inp) {
    const p = this.pl; if (!p.alive) { p.rig.update(dt); return; }
    const h = p.hero;
    // açlık ve durum etkileri
    p.food = Math.max(0, p.food - this.P.hunger * dt * (inp.sprint ? 1.6 : 1));
    if (p.food <= 0) this.hurtPlayer(2.2 * dt, true);
    if (p.poison > 0) { p.poison -= dt; this.hurtPlayer(3.5 * dt, true); }
    if (p.elixirT > 0) { p.elixirT -= dt; p.st = p.stMax; }
    if (p.shieldT > 0) p.shieldT -= dt;
    p.iframe -= dt; p.cd -= dt;
    // hareket (kameraya göre)
    let mx = inp.mx, mz = inp.mz; const mag = Math.min(1, Math.hypot(mx, mz));
    const moving = mag > 0.12 && p.dodgeT <= 0;
    let sprint = inp.sprint && moving && p.st > 2;
    if (sprint) p.st = Math.max(0, p.st - 16 * dt); else p.st = Math.min(p.stMax, p.st + (p.food > 20 ? 14 : 6) * dt);
    const fx = -Math.sin(this.camYaw), fz = -Math.cos(this.camYaw), rx = Math.cos(this.camYaw), rz = -Math.sin(this.camYaw);
    const fps = this.camMode === 'fps'; p.loco = 'idle';
    if (p.dodgeT > 0) {
      p.dodgeT -= dt; tmpV.set(Math.sin(p.dodgeDir ?? p.rot), 0, Math.cos(p.dodgeDir ?? p.rot)).multiplyScalar(9 * dt); p.pos.add(tmpV);
    } else if (moving) {
      const fwd = -mz, side = mx;
      const wx = rx * mx + fx * -mz, wz = rz * mx + fz * -mz;
      const back = fwd < -0.5 && Math.abs(side) < 0.65, strafe = Math.abs(side) > 0.72 && Math.abs(fwd) < 0.42;
      let face, mul = 1;
      if (fps || back || strafe) {
        face = Math.atan2(fx, fz);
        if (back || (fps && fwd < -0.3)) { p.loco = 'back'; mul = 0.6; } else if (strafe || (fps && Math.abs(side) > Math.abs(fwd))) { p.loco = side > 0 ? 'right' : 'left'; mul = 0.78; } else p.loco = 'fwd';
      } else { face = Math.atan2(wx, wz); p.loco = 'fwd'; }
      const walk = mag < 0.55 && !sprint; if (walk) mul *= 0.42;
      p.walk = walk;
      const sp = h.speed * (sprint ? 1.45 : 1) * (p.food <= 0 ? 0.7 : 1) * (p.rig.busy() ? 0.55 : 1) * mul;
      const l = Math.hypot(wx, wz) || 1; p.pos.x += wx / l * sp * dt; p.pos.z += wz / l * sp * dt; p.speedNow = sp;
      const before = p.rot; p.rot = lerpAng(p.rot, face, Math.min(1, dt * (fps ? 20 : 9)));
      this.turnRate += (angDiff(p.rot, before) / Math.max(dt, 1e-3) - this.turnRate) * Math.min(1, dt * 8);
      // omuz arkası kamera: ileri yürürken yavaşça karakterin arkasına döner
      if (!fps && p.loco === 'fwd' && this.lookT <= 0) this.camYaw = lerpAng(this.camYaw, p.rot + Math.PI, Math.min(1, dt * 1.7));
      p.stepT -= dt * (sprint ? 1.6 : walk ? 0.6 : 1); if (p.stepT <= 0) { p.stepT = 0.33; Audio.play('step', walk ? 0.4 : 0.7); }
    } else { this.turnRate *= 0.8; if (fps) p.rot = lerpAng(p.rot, Math.atan2(fx, fz), Math.min(1, dt * 20)); }
    this.col(p.pos, 0.42);
    this.clampTunnel(p.pos);
    // saldırı
    if (inp.attack && p.cd <= 0) this.attack();
    if (inp.dodge) { inp.dodge = false; if (p.st >= 18 && p.dodgeT <= 0) { p.st -= 18; p.dodgeT = 0.34; p.iframe = 0.45;
      const dir = moving ? Math.atan2(rx * mx + fx * -mz, rz * mx + fz * -mz) : p.rot; p.dodgeDir = dir;
      const rel = angDiff(dir, p.rot); const clip = Math.abs(rel) < 0.8 ? 'Dodge_Forward' : Math.abs(rel) > 2.3 ? 'Dodge_Forward' : rel > 0 ? 'Dodge_Left' : 'Dodge_Right';
      if (clip === 'Dodge_Forward') p.rot = dir; p.rig.once(clip, clip === 'Dodge_Forward' ? 1.45 : 1.6); Audio.play('dodge'); } }
    // animasyon
    if (!p.rig.busy() && p.dodgeT <= 0) {
      let clip = 'Idle', rate = 1; const sp = p.speedNow || 0;
      if (moving) {
        if (p.loco === 'back') { clip = 'Walk_Back'; rate = sp / 1.35; }
        else if (p.loco === 'left' || p.loco === 'right') { clip = p.loco === 'left' ? 'Strafe_Left' : 'Strafe_Right'; rate = sp / (p.walk ? 1.4 : 2.6); }
        else if (p.walk) { clip = 'Walking_A'; rate = sp / 1.45; }
        else { clip = this.turnRate > 2.2 ? 'Run_Lean_Left' : this.turnRate < -2.2 ? 'Run_Lean_Right' : 'Running_A'; rate = sp / 4.3; }
      } else if (this.mobs.some(mb => mb.alive && mb.state === 'chase' && mb.pos.distanceTo(p.pos) < 7)) clip = 'Idle_Combat';
      p.rig.play(clip, 0.22, Math.max(0.6, Math.min(1.7, rate)));
    }
    p.rig.group.position.copy(p.pos); p.rig.group.rotation.y = p.rot; p.rig.update(dt);
    // keşif
    const [gx, gy] = this.cellOf(p.pos);
    if (this.m.inside(gx, gy)) {
      for (let yy = gy - 1; yy <= gy + 1; yy++) for (let xx = gx - 1; xx <= gx + 1; xx++) if (this.m.inside(xx, yy) && (xx === gx || yy === gy) && los(this.m, p.pos.x, p.pos.z, cx(xx), cz(yy))) this.explored[this.m.idx(xx, yy)] = 1;
      this.explored[this.m.idx(gx, gy)] = 1;
      if (this.flowFrom !== this.m.idx(gx, gy)) { this.flowFrom = this.m.idx(gx, gy); this.flow = this.m.bfs(gx, gy); }
    }
    // tüccar yakınlığı
    // eksilen malzeme: altın yetiyorsa satın almayı öner (tüccar yok)
    this._offT = (this._offT || 0) - dt;
    if (this._offT <= 0) { this._offT = 0.4; const o = this.pickOffer(); if ((o && o.id) !== (this.offer && this.offer.id) || (o && this.offer && o.price !== this.offer.price)) { this.offer = o; this.cb.prompt?.(o); } }
    // gerilim (müzik)
    let threat = 0; for (const mb of this.mobs) if (mb.alive && mb.state === 'chase') threat = Math.max(threat, 1 - Math.min(1, mb.pos.distanceTo(p.pos) / 14));
    if (this.boss?.alive && this.bossAwake) threat = 1;
    Audio.setTension(threat);
  }
  clampTunnel(pos) {
    // giriş tüneli: labirent dışında sadece tünel koridoru
    // dış sınır: girişteki açıklık ve çıkış ağızları açık; kaya zaten çarpışmayla tutar
    const mw = this.m.w * CELL, mh = this.m.h * CELL, mg = CELL * 2.2 + OUT_LEN + 14;
    pos.x = Math.max(-CELL * 2.6 - OUT_LEN - 14, Math.min(mw + mg, pos.x)); pos.z = Math.max(-mg, Math.min(mh + mg, pos.z));
  }

  autoAim(range = 9) {
    const p = this.pl; let best = null, bd = range;
    const fx = -Math.sin(this.camYaw), fz = -Math.cos(this.camYaw);
    for (const mb of this.mobs) { if (!mb.alive || mb.state === 'sleep') continue; const d = mb.pos.distanceTo(p.pos);
      const dot = d > 0.01 ? ((mb.pos.x - p.pos.x) * fx + (mb.pos.z - p.pos.z) * fz) / d : 1; if (d > 2.2 && dot < 0.35) continue; // önündekileri hedefle
      if (d < bd && los(this.m, p.pos.x, p.pos.z, mb.pos.x, mb.pos.z)) { bd = d; best = mb; } }
    return best;
  }
  attack() {
    const p = this.pl, w = this.weapon, h = p.hero; this.fpSwing = 1;
    const tgt = this.autoAim(w.type === 'melee' ? 4 : 12);
    if (tgt) p.rot = Math.atan2(tgt.pos.x - p.pos.x, tgt.pos.z - p.pos.z); else p.rot = Math.atan2(-Math.sin(this.camYaw), -Math.cos(this.camYaw));
    const dirx = Math.sin(p.rot), dirz = Math.cos(p.rot);
    if (w.type === 'melee') {
      if (p.st < w.st * 0.5) { this.cb.toast?.('Gücün tükendi!'); p.cd = 0.4; return; }
      p.st = Math.max(0, p.st - w.st); p.cd = w.cd;
      p.rig.once(w.anim, w.id === 'axe' ? 1.25 : w.id === 'daggers' ? 1.8 : 1.5);
      Audio.play(w.id === 'axe' ? 'heavy' : 'swing');
      setTimeout(() => {
        if (!p.alive) return; let hit = false;
        for (const mb of this.mobs) {
          if (!mb.alive || mb.state === 'sleep') continue;
          tmpV.subVectors(mb.pos, p.pos); const d = tmpV.length() - mb.radius * 0.6;
          if (d > w.range) continue; const a = Math.abs(ang(Math.atan2(tmpV.x, tmpV.z) - p.rot)); if (a > w.arc / 2 + 0.25) continue;
          const crit = Math.random() < 0.12; const dmg = w.dmg * (h.melee || 1) * (crit ? 1.8 : 1) * (0.9 + Math.random() * 0.2);
          this.damageMob(mb, dmg, crit, tmpV.normalize().multiplyScalar(w.knock || 1)); hit = true;
        }
        if (hit) { Audio.play('hit'); this.shake = Math.max(this.shake, w.id === 'axe' ? 0.35 : 0.15); }
      }, w.id === 'axe' ? 330 : 170);
    } else if (w.type === 'ranged') {
      if (p.bolts <= 0) { this.cb.toast?.('Ok kalmadı!'); p.cd = 0.5; Audio.play('locked'); return; }
      p.bolts--; p.cd = w.cd; p.rig.once(w.anim, 1.8); Audio.play('crossbow');
      this.shoot({ from: 'p', kind: 'bolt', x: p.pos.x + dirx * 0.8, z: p.pos.z + dirz * 0.8, y: 1.25, dx: dirx, dz: dirz, speed: w.speed, dmg: w.dmg * (h.ranged || 1) });
    } else if (w.type === 'magic') {
      if (p.st < w.st) { this.cb.toast?.('Büyü için güç yetmiyor!'); p.cd = 0.4; return; }
      p.st -= w.st; p.cd = w.cd; p.rig.once(w.anim, 1.7); Audio.play(w.id === 'ice' ? 'ice' : 'fire');
      this.shoot({ from: 'p', kind: w.id, x: p.pos.x + dirx * 0.9, z: p.pos.z + dirz * 0.9, y: 1.35, dx: dirx, dz: dirz, speed: w.speed, dmg: w.dmg * (h.magic || 1), splash: w.splash, slow: w.slow });
    } else if (w.type === 'throw') {
      if (p.bombs <= 0) { this.cb.toast?.('Bomba kalmadı!'); p.cd = 0.5; Audio.play('locked'); return; }
      p.bombs--; p.cd = w.cd; p.rig.once('Throw', 1.6);
      const dist = tgt ? Math.min(10, tgt.pos.distanceTo(p.pos)) : 6;
      setTimeout(() => this.shoot({ from: 'p', kind: 'bomb', x: p.pos.x + dirx * 0.6, z: p.pos.z + dirz * 0.6, y: 1.6, dx: dirx, dz: dirz, speed: dist / 0.9, vy: 4.4, dmg: w.dmg, splash: w.splash, fuse: 0.9 }), 260);
    }
    this.cb.hud?.();
  }
  shoot(s) {
    let mesh;
    if (s.kind === 'bolt') { mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 5), new THREE.MeshStandardMaterial({ color: 0xd9b27a, emissive: 0x332200 })); mesh.rotation.x = Math.PI / 2; const g = new THREE.Group(); g.add(mesh); mesh = g; }
    else if (s.kind === 'fire' || s.kind === 'ice' || s.kind === 'ebolt') { mesh = new THREE.Mesh(new THREE.SphereGeometry(s.kind === 'ebolt' ? 0.22 : 0.28, 12, 10), new THREE.MeshBasicMaterial({ color: s.kind === 'fire' ? 0xffa040 : s.kind === 'ice' ? 0xa8e8ff : 0xc070ff })); const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: s.kind === 'fire' ? 0xff6a10 : s.kind === 'ice' ? 0x40c0ff : 0xa040ff, blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.setScalar(1.6); mesh.add(halo); }
    else if (s.kind === 'bomb') { mesh = makeBombMesh(); }
    mesh.position.set(s.x, s.y, s.z); this.scene.add(mesh);
    this.shots.push({ ...s, mesh, t: 0, vy: s.vy || 0 });
  }
  updateShots(dt) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; s.t += dt; const m = s.mesh;
      const ox = m.position.x, oz = m.position.z;
      m.position.x += s.dx * s.speed * dt; m.position.z += s.dz * s.speed * dt;
      if (s.kind === 'bomb') { s.vy -= 12 * dt; m.position.y = Math.max(0.25, m.position.y + s.vy * dt); m.rotation.x += dt * 8; if (m.position.y <= 0.25) { s.speed *= 0.9; s.vy = Math.abs(s.vy) * 0.3; } }
      else m.lookAt(m.position.x + s.dx, m.position.y, m.position.z + s.dz);
      let dead = false;
      if (!los(this.m, ox, oz, m.position.x, m.position.z) || this.world.field.sdf(m.position.x, m.position.z) > 0.15 || s.t > 3) { if (s.kind === 'bomb') { s.dx = -s.dx * 0.3; s.dz = -s.dz * 0.3; m.position.x = ox; m.position.z = oz; } else { dead = true; if (s.splash && s.from === 'p') this.explode(tmpV2.set(ox, 0, oz).clone(), s.splash, s.dmg, false, s.kind); else this.spark(m.position, s.kind === 'ice' ? 0x9fe8ff : 0xffcc66); } }
      if (s.kind === 'bomb') { if (s.t >= s.fuse) { this.explode(m.position, s.splash, s.dmg, true); dead = true; } }
      else if (s.from === 'p' && !dead) {
        for (const mb of this.mobs) { if (!mb.alive || mb.state === 'sleep') continue; const d = Math.hypot(mb.pos.x - m.position.x, mb.pos.z - m.position.z); if (d < mb.radius + 0.35) {
          if (s.splash) { this.explode(m.position, s.splash, s.dmg, false, s.kind); }
          else { this.damageMob(mb, s.dmg * (0.9 + Math.random() * 0.2), Math.random() < 0.1, tmpV.set(s.dx, 0, s.dz).multiplyScalar(0.6)); Audio.play('hit', 0.7); }
          if (s.slow) mb.slowT = s.slow; dead = true; break; } }
        if (dead && !s.splash && s.kind !== 'bolt') this.spark(m.position, s.kind === 'ice' ? 0x9fe8ff : 0xffa040);
      } else if (s.from === 'm') {
        const p = this.pl; const d = Math.hypot(p.pos.x - m.position.x, p.pos.z - m.position.z);
        if (d < 0.6 && p.alive) { this.hurtPlayer(s.dmg); this.spark(m.position, 0xc070ff); Audio.play('magicHit'); dead = true; }
        for (const b of this.bots) if (b.alive && Math.hypot(b.pos.x - m.position.x, b.pos.z - m.position.z) < 0.6) { b.hp -= s.dmg; dead = true; }
      }
      if (dead) { this.scene.remove(m); this.shots.splice(i, 1); }
    }
  }
  explode(pos, r, dmg, hurtsPlayer, kind = 'bomb') {
    Audio.play(kind === 'ice' ? 'ice' : 'boom'); this.shake = Math.max(this.shake, kind === 'bomb' ? 0.7 : 0.3);
    const col = kind === 'ice' ? 0x9fe8ff : 0xff8a20;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    ball.position.set(pos.x, 0.8, pos.z); this.scene.add(ball);
    const light = new THREE.PointLight(col, 30, r * 4, 1.5); light.position.copy(ball.position); this.scene.add(light);
    this.fx.push({ mesh: ball, light, t: 0, life: 0.45, r, kind: 'boom' });
    for (const mb of this.mobs) { if (!mb.alive || mb.state === 'sleep') continue; const d = Math.hypot(mb.pos.x - pos.x, mb.pos.z - pos.z); if (d < r + mb.radius) { this.damageMob(mb, dmg * (1 - d / (r + mb.radius) * 0.5), false, tmpV.set(mb.pos.x - pos.x, 0, mb.pos.z - pos.z).normalize().multiplyScalar(2)); if (kind === 'ice') mb.slowT = 3; } }
    if (hurtsPlayer) { const d = Math.hypot(this.pl.pos.x - pos.x, this.pl.pos.z - pos.z); if (d < r) this.hurtPlayer(dmg * 0.35 * (1 - d / r)); }
    for (let i = 0; i < 14; i++) this.spark(tmpV2.set(pos.x, 0.8, pos.z), col, true);
  }
  spark(pos, color, big) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(big ? 0.12 : 0.08, 6, 5), new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(pos); this.scene.add(m);
    const v = new THREE.Vector3((Math.random() - .5) * 6, Math.random() * 5 + 1, (Math.random() - .5) * 6);
    this.fx.push({ mesh: m, v, t: 0, life: 0.5 + Math.random() * 0.3, kind: 'spark' });
  }
  updateFx(dt) {
    for (const f of this.fx) { if (f.rock) { f.vy -= 22 * dt; f.m.position.y = Math.max(0.3, f.m.position.y + f.vy * dt); f.m.rotation.x += dt * 3; } if (f.gas) { f.m.scale.setScalar(1 + f.t * 0.3); f.m.material.opacity = 0.28 * (1 - f.t / f.life); } }
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]; f.t += dt; const k = f.t / f.life;
      if (f.kind === 'boom') { f.mesh.scale.setScalar(f.r * (0.3 + k)); f.mesh.material.opacity = 0.85 * (1 - k); f.light.intensity = 30 * (1 - k); }
      else if (f.kind === 'spark') { f.v.y -= 12 * dt; f.mesh.position.addScaledVector(f.v, dt); if (f.mesh.position.y < 0.05) { f.mesh.position.y = 0.05; f.v.multiplyScalar(0.5); } f.mesh.material.opacity = 1 - k; }
      else if (f.kind === 'fade') { f.mesh.position.y -= dt * 0.6; f.mesh.traverse(o => { if (o.material) { o.material.transparent = true; o.material.opacity = 1 - k; } }); }
      if (k >= 1) { this.scene.remove(f.mesh); if (f.light) this.scene.remove(f.light); this.fx.splice(i, 1); }
    }
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 1.8);
  }

  damageMob(mb, dmg, crit, push) {
    if (!mb.alive) return;
    dmg *= 1 - (mb.d.armor || 0) * 0.6; if (mb.boss) dmg *= 1;
    mb.hp -= dmg; mb.hitT = 0.18; if (mb.state !== 'chase' && mb.state !== 'sleep') { mb.state = 'chase'; }
    mb.aggro = this.pl;
    if (push && !mb.boss) { mb.pos.addScaledVector(push, 0.35); this.col(mb.pos, mb.radius); }
    this.cb.dmg?.(mb.pos, Math.round(dmg), crit ? 'crit' : '', mb.boss ? 3.2 : 1.8);
    if (mb.rig && !mb.boss && Math.random() < 0.6) mb.rig.once(Math.random() < 0.5 ? 'Hit_A' : 'Hit_B', 1.6);
    else if (mb.beast && !mb.boss && mb.beast.has('hit') && mb.wind <= 0 && Math.random() < 0.5) mb.beast.once('hit', 1.4);
    if (mb.d.model.startsWith('skel')) Audio.play('bones', 0.6);
    if (mb.hp <= 0) this.killMob(mb);
    if (mb.boss) this.cb.boss?.(mb);
  }
  killMob(mb) {
    mb.alive = false; this.kills++;
    if (mb.rig) { mb.rig.once(mb.d.model.startsWith('skel') ? 'Death_C_Skeletons' : 'Death_A', 1, 0.05); }
    else if (mb.beast) { mb.beast.flash(false); if (!mb.beast.once('die', 1, true)) mb.beast.topple = true; }
    Audio.play(mb.d.model === 'slime' ? 'splat' : 'die', mb.boss ? 1.4 : 0.8);
    setTimeout(() => this.fx.push({ mesh: mb.mesh, t: 0, life: 1.2, kind: 'fade' }), mb.rig || mb.beast ? 1300 : 50);
    // ganimet
    const [g0, g1] = mb.d.gold; let gold = Math.round((g0 + Math.random() * (g1 - g0)) * (1 + this.P.n * 0.03));
    if (mb.boss) gold = 120 + this.P.n * 12;
    const coins = Math.min(6, Math.max(1, Math.round(gold / 6)));
    for (let i = 0; i < coins; i++) this.dropItem('coin', mb.pos.x, mb.pos.z, Math.ceil(gold / coins));
    for (const [k, pr] of Object.entries(mb.d.drop || {})) if (Math.random() < pr * (mb.boss ? 6 : 1)) this.dropItem(k, mb.pos.x, mb.pos.z);
    if (mb.boss) { Audio.boss(false); this.dropItem('kit', mb.pos.x, mb.pos.z); this.dropItem('food', mb.pos.x, mb.pos.z); this.cb.toast?.(`${mb.name} yenildi! Çıkış açıldı.`); Audio.play('door'); this.cb.boss?.(null); }
    // balçık bölünür
    if (mb.d.split && !mb.small) for (let i = 0; i < 2; i++) { const s = this.spawnMob(mb.type, 0, 0, { x: mb.pos.x + (i ? 0.6 : -0.6), z: mb.pos.z, scale: 0.6, small: true, hpMul: 0.35, alert: true }); }
  }
  hurtPlayer(dmg, dot) {
    const p = this.pl; if (!p.alive) return;
    if (!dot && (p.iframe > 0 || p.dodgeT > 0)) return;
    dmg *= 1 - (p.hero.armor || 0); if (p.shieldT > 0) dmg *= 0.5;
    p.hp -= dmg;
    if (!dot) { p.iframe = 0.35; Audio.play('hurt'); this.cb.hurt?.(); this.shake = Math.max(this.shake, 0.25); if (!p.rig.busy()) p.rig.once('Hit_A', 1.7); this.cb.dmg?.(p.pos, Math.round(dmg), 'me', 2); }
    if (p.hp <= 0) { p.hp = 0; p.alive = false; p.rig.once('Death_A', 1, 0.1); Audio.play('lose'); setTimeout(() => this.finish(false), 1800); this.over = 'dying'; }
    this.cb.hud?.();
  }

  updateMobs(dt) {
    const p = this.pl;
    const targets = [p, ...this.bots.filter(b => b.alive && !b.finished && !b.remote)];
    for (const mb of this.mobs) {
      if (!mb.alive) { mb.rig?.update(dt); if (mb.beast) { const B = mb.beast; B.update(dt); if (B.topple) B.group.rotation.x = Math.min(1.45, B.group.rotation.x + dt * 2.6); if (mb.d.fly) B.group.position.y = Math.max(0.15, B.group.position.y - dt * 5); } continue; }
      mb.t += dt; mb.cd -= dt; mb.hitT -= dt; mb.slowT -= dt;
      const dP = mb.pos.distanceTo(p.pos);
      // uzaktakiler uyur (performans)
      const far = dP > 30; mb.mesh.visible = dP < 34;
      if (far && mb.state !== 'chase') continue;
      // hedef: en yakın görünen oyuncu/bot
      let tgt = null, td = 1e9;
      for (const t of targets) { if (!t.alive) continue; const d = mb.pos.distanceTo(t.pos); if (d < td) { td = d; tgt = t; } }
      if (mb.aggro && mb.aggro.alive && mb.pos.distanceTo(mb.aggro.pos) < td + 3) { tgt = mb.aggro; td = mb.pos.distanceTo(tgt.pos); }
      const sight = mb.d.sight * (tgt === p ? (p.hero.stealth || 1) : 1);
      const see = tgt && td < sight && los(this.m, mb.pos.x, mb.pos.z, tgt.pos.x, tgt.pos.z);
      if (mb.state === 'sleep') {
        if (dP < 13 && los(this.m, mb.pos.x, mb.pos.z, p.pos.x, p.pos.z)) { mb.state = 'chase'; this.bossAwake = true; Audio.boss(true); mb.rig?.once('Taunt', 1.1); Audio.play('boss'); this.cb.boss?.(mb); this.cb.toast?.(`${mb.name} uyandı!`); mb.cd = 2; }
        mb.rig?.update(dt); this.animProc(mb, dt, false); continue;
      }
      if (see) { if (mb.state !== 'chase') { mb.state = 'chase'; if (Math.random() < 0.5) Audio.play(mb.d.model === 'bat' ? 'bat' : mb.d.model === 'spider' ? 'hiss' : 'growl', 0.6); } mb.lost = 0; mb.target = tgt; }
      else if (mb.state === 'chase') { mb.lost += dt; if (mb.lost > 6 && !mb.boss) mb.state = 'wander'; }
      let spd = mb.speed * (mb.slowT > 0 ? 0.45 : 1);
      let move = null;
      if (mb.state === 'chase' && mb.target) {
        const t = mb.target; const d = mb.pos.distanceTo(t.pos);
        const range = mb.d.range + mb.radius * 0.5;
        if (mb.d.ranged && see && d < mb.d.range) {
          // büyücü: mesafeyi korur ve büyü atar
          if (d < 4) move = tmpV.subVectors(mb.pos, t.pos).normalize();
          mb.rot = lerpAng(mb.rot, Math.atan2(t.pos.x - mb.pos.x, t.pos.z - mb.pos.z), dt * 8);
          if (mb.cd <= 0) { mb.cd = mb.d.cd * (mb.boss ? 0.6 : 1); mb.rig?.once('Spellcast_Shoot', 1.4); const dx = (t.pos.x - mb.pos.x) / d, dz = (t.pos.z - mb.pos.z) / d; setTimeout(() => mb.alive && this.shoot({ from: 'm', kind: 'ebolt', x: mb.pos.x + dx, z: mb.pos.z + dz, y: 1.3, dx, dz, speed: 11, dmg: mb.dmg }), 300); }
        } else if (d < range) {
          mb.rot = lerpAng(mb.rot, Math.atan2(t.pos.x - mb.pos.x, t.pos.z - mb.pos.z), dt * 10);
          if (mb.cd <= 0 && mb.wind <= 0) { mb.wind = 0.38; if (mb.beast) mb.beast.once('attack', 1.1); if (mb.rig) mb.rig.once(mb.d.weapon === '2H_Axe' ? '2H_Melee_Attack_Chop' : mb.d.weapon ? '1H_Melee_Attack_Chop' : 'Unarmed_Melee_Attack_Punch_A', 1.5); }
        } else {
          // yol bul: görüyorsa düz, görmüyorsa akış haritası
          if (see) move = tmpV.subVectors(t.pos, mb.pos).normalize();
          else move = this.flowDir(mb, t);
        }
        if (mb.wind > 0) { mb.wind -= dt; move = null; if (mb.wind <= 0) { mb.cd = mb.d.cd * (mb.boss ? 0.7 : 1); if (mb.pos.distanceTo(t.pos) < range * 1.25) this.mobHit(mb, t); } }
        // boss özel saldırıları
        if (mb.boss) this.bossSpecial(mb, t, dt);
      } else {
        // dolaş
        mb.wanderT -= dt;
        if (mb.wanderT <= 0 || !mb.wp) { const [gx, gy] = this.cellOf(mb.pos); const nb = this.m.inside(gx, gy) ? this.m.neighbors(gx, gy) : []; mb.wp = nb.length && Math.random() < 0.7 ? new THREE.Vector3(cx(nb[0 | Math.random() * nb.length][0]), 0, cz(nb[0 | Math.random() * nb.length][1])) : null; if (nb.length) { const c = nb[0 | Math.random() * nb.length]; mb.wp = new THREE.Vector3(cx(c[0]), 0, cz(c[1])); } mb.wanderT = 2 + Math.random() * 3; }
        if (mb.wp && mb.pos.distanceTo(mb.wp) > 0.4) move = tmpV.subVectors(mb.wp, mb.pos).normalize(); spd *= 0.45;
      }
      if (move) {
        mb.pos.x += move.x * spd * dt; mb.pos.z += move.z * spd * dt;
        mb.rot = lerpAng(mb.rot, Math.atan2(move.x, move.z), dt * 8);
      }
      // ayrışma
      for (const o of this.mobs) { if (o === mb || !o.alive) continue; const dx = mb.pos.x - o.pos.x, dz = mb.pos.z - o.pos.z, dd = Math.hypot(dx, dz), min = mb.radius + o.radius; if (dd < min && dd > 1e-4) { mb.pos.x += dx / dd * (min - dd) * 0.5; mb.pos.z += dz / dd * (min - dd) * 0.5; } }
      this.col(mb.pos, mb.radius);
      mb.mesh.rotation.y = mb.rot;
      if (mb.rig) { if (!mb.rig.busy()) mb.rig.play(move ? (mb.state === 'chase' ? (mb.d.model === 'skel_minion' ? 'Walking_D_Skeletons' : 'Running_C') : 'Walking_A') : (mb.state === 'chase' ? 'Idle_Combat' : 'Idle'), 0.2, move ? spd / 3.2 : 1); mb.rig.update(dt); }
      this.animProc(mb, dt, !!move);
    }
  }
  flowDir(mb, t) {
    const [gx, gy] = this.cellOf(mb.pos); if (!this.m.inside(gx, gy)) return tmpV.subVectors(t.pos, mb.pos).normalize();
    let flow = this.flow;
    if (t !== this.pl) { const [tx, ty] = this.cellOf(t.pos); if (!this.m.inside(tx, ty)) return null; if (!t._flow || t._flowFrom !== this.m.idx(tx, ty)) { t._flow = this.m.bfs(tx, ty); t._flowFrom = this.m.idx(tx, ty); } flow = t._flow; }
    if (!flow) return null;
    const here = flow[this.m.idx(gx, gy)]; if (here <= 0) return tmpV.subVectors(t.pos, mb.pos).normalize();
    for (const [nx, ny] of this.m.neighbors(gx, gy)) if (flow[this.m.idx(nx, ny)] === here - 1) {
      // hücre merkezine doğru, ama hedef yönde kesişmeyi yumuşat
      tmpV.set(cx(nx) - mb.pos.x, 0, cz(ny) - mb.pos.z); const l = tmpV.length(); return l > 0.01 ? tmpV.divideScalar(l) : null;
    }
    return null;
  }
  mobHit(mb, t) {
    if (t === this.pl) {
      this.hurtPlayer(mb.dmg * (0.85 + Math.random() * 0.3));
      if (mb.d.poison && this.pl.iframe > 0.2) this.pl.poison = Math.max(this.pl.poison, mb.d.poison);
      if (mb.d.drain) this.pl.st = Math.max(0, this.pl.st - mb.d.drain);
    } else { t.hp -= mb.dmg; Audio.play('hit', 0.4); }
  }
  bossSpecial(mb, t, dt) {
    mb.specT -= dt; if (mb.specT > 0) return;
    const b = mb.boss; mb.specT = 7 + Math.random() * 3;
    if (b.summon) { for (let i = 0; i < 2; i++) { const s = this.spawnMob(b.summon, 0, 0, { x: mb.pos.x + (Math.random() - .5) * 3, z: mb.pos.z + (Math.random() - .5) * 3, alert: true, scale: b.summon === 'spider' ? 0.75 : 1 }); if (s) { this.col(s.pos, s.radius); } } this.cb.toast?.(`${mb.name} yardım çağırdı!`); mb.rig?.once('Spellcast_Raise', 1.2); }
    else if (b.blink) { const [gx, gy] = this.cellOf(t.pos); const nb = this.m.inside(gx, gy) ? this.m.neighbors(gx, gy) : []; if (nb.length) { const c = nb[0 | Math.random() * nb.length]; this.spark(mb.pos.clone().setY(1), 0x8a6aff, true); mb.pos.set(cx(c[0]), 0, cz(c[1])); Audio.play('magicHit'); } }
    else if (b.dash) { mb.speed *= 2.2; setTimeout(() => mb.speed /= 2.2, 1400); this.cb.toast?.(`${mb.name} saldırıya geçti!`); }
    else { // yere vuruş: çevresine alan hasarı
      mb.rig?.once('2H_Melee_Attack_Spin', 1.2); setTimeout(() => { if (!mb.alive) return; this.explode(mb.pos, 3.6, mb.dmg * 1.1, false, 'bomb'); const d = mb.pos.distanceTo(this.pl.pos); if (d < 3.6) this.hurtPlayer(mb.dmg * 0.9); }, 500);
    }
  }
  animBeast(mb, dt, moving) {
    const B = mb.beast, t = mb.t; B.flash(mb.hitT > 0);
    if (!B.busy()) {
      if (B.has('fly')) B.play('fly', 0.2, mb.state === 'chase' ? 1.15 : 0.9);
      else if (moving) { const run = mb.state === 'chase' && B.has('run'); B.play(run ? 'run' : 'walk', 0.2, Math.max(0.6, Math.min(1.6, mb.speed / (run ? 4 : 2.6)))); }
      else B.play(B.has('idle') ? 'idle' : 'walk', 0.25, B.has('idle') ? 1 : 0);
    }
    B.update(dt);
    if (mb.d.fly) B.group.position.y = 1.15 + Math.sin(t * 3) * 0.25;
    // kendi saldırı kaydı olmayan golem: öne eğilip yumruk indirir
    B.group.rotation.x = !B.has('attack') && mb.wind > 0 ? 0.32 : B.group.rotation.x * 0.8;
  }
  animProc(mb, dt, moving) {
    if (mb.beast) return this.animBeast(mb, dt, moving);
    const c = mb.mesh.userData.c; if (!c) return; const P = c.userData.parts, t = mb.t;
    const hit = mb.hitT > 0 ? 1.15 : 1; c.scale.setScalar(mb.scale * 1.15 * (mb.hitT > 0 ? 1.1 : 1));
    if (mb.d.model === 'bat') { const f = Math.sin(t * 22) * 0.9; P['wing-1'].rotation.z = f; P['wing1'].rotation.z = -f; c.position.y = 1.3 + Math.sin(t * 3) * 0.25; }
    else if (mb.d.model === 'spider') { for (const L of P.legs) L.hip.rotation.y = L.hip.userData.base + (moving ? Math.sin(t * 16 + L.i * 1.6 + (L.s > 0 ? Math.PI : 0)) * 0.35 : 0); c.position.y = moving ? Math.abs(Math.sin(t * 16)) * 0.04 : 0; }
    else if (mb.d.model === 'slime') { const k = Math.sin(t * (moving ? 9 : 3)); P.body.scale.set(1 + k * 0.12, 0.8 - k * 0.12, 1 + k * 0.12); c.position.y = moving ? Math.max(0, k) * 0.25 : 0; }
    else if (mb.d.model === 'ghost') { c.position.y = 0.3 + Math.sin(t * 2.2) * 0.2; P['arm-1'].position.y = 0.5 + Math.sin(t * 3) * 0.08; P['arm1'].position.y = 0.5 - Math.sin(t * 3) * 0.08; P.body.rotation.z = Math.sin(t * 1.7) * 0.08; }
    else if (mb.d.model === 'golem') { const s = moving ? Math.sin(t * 5) : 0; P['arm-1'].rotation.x = s * 0.5 + (mb.wind > 0 ? -2.2 : 0); P['arm1'].rotation.x = -s * 0.5 + (mb.wind > 0 ? -2.2 : 0); P['leg-1'].position.z = s * 0.2; P['leg1'].position.z = -s * 0.2; P.torso.rotation.z = s * 0.06; }
    else if (mb.d.model === 'worm') { P.seg.forEach((s, i) => { s.position.x = Math.sin(t * 7 - i * 0.9) * 0.18 * (moving ? 1 : 0.3); s.position.y = s.geometry.parameters.radius + Math.max(0, Math.sin(t * 7 - i * 0.9)) * 0.12; }); if (mb.wind > 0) P.seg[0].position.y += 0.4; }
    if (mb.wind > 0 && !mb.rig) c.rotation.x = -0.25; else c.rotation.x = 0;
  }

  updateBots(dt) {
    if (!this.bots.length) return;
    for (const b of this.bots) {
      b.rig.update(dt); if (b.finished) continue;
      if (b.remote) { this.updateRemote(b, dt); continue; }
      if (!b.alive) { b.dead -= dt; if (b.dead <= 0) { b.alive = true; b.hp = b.hpMax; b.pos.copy(this.world.entryWorld); b.ri = 0; b.rig.group.visible = true; } continue; }
      if (b.hp <= 0) { b.alive = false; b.dead = 6; b.rig.once('Death_A', 1); setTimeout(() => { if (!b.alive) b.rig.group.visible = false; }, 1500); this.cb.toast?.(`${b.name} yere serildi!`); continue; }
      if (b.wait > 0) { b.wait -= dt; b.rig.play('Idle'); b.rig.group.position.copy(b.pos); continue; }
      // yakında yaratık varsa savaş
      let foe = null; for (const mb of this.mobs) if (mb.alive && mb.state !== 'sleep' && mb.pos.distanceTo(b.pos) < 2.3) { foe = mb; break; }
      b.cd -= dt;
      if (foe) {
        b.rot = Math.atan2(foe.pos.x - b.pos.x, foe.pos.z - b.pos.z);
        if (b.cd <= 0) { b.cd = 0.7; b.rig.once('1H_Melee_Attack_Slice_Diagonal', 1.5); setTimeout(() => { if (foe.alive) { foe.hp -= 16 + Math.random() * 8; foe.hitT = 0.15; if (foe.hp <= 0) { foe.alive = false; this.killMobSilent(foe); } } }, 180); }
      } else {
        let tgt;
        if (b.ri < b.route.length) { const [x, y] = b.route[b.ri]; tgt = tmpV2.set(cx(x), 0, cz(y)); }
        if (b.pos.x < 0) tgt = tmpV2.set(cx(0), 0, cz(this.L.entry.y));
        if (!tgt && this.world.goal) { const w = this.world.goal.group.position; if (Math.hypot(w.x - b.pos.x, w.z - b.pos.z) > 4) tgt = tmpV2.set(w.x, 0, w.z); }
        if (tgt) {
          const dx = tgt.x - b.pos.x, dz = tgt.z - b.pos.z, d = Math.hypot(dx, dz);
          if (d < 0.5 && b.pos.x >= 0 && b.ri < b.route.length) b.ri++;
          else { b.pos.x += dx / d * b.speed * dt; b.pos.z += dz / d * b.speed * dt; b.rot = lerpAng(b.rot, Math.atan2(dx, dz), dt * 10); }
          if (!b.rig.busy()) b.rig.play('Running_A', 0.2, b.speed / 4.6);
        } else this.botFinish(b);
      }
      b.rig.group.position.copy(b.pos); b.rig.group.rotation.y = b.rot;
    }
  }
  // ---- çevrimiçi: diğer telefonlardaki oyuncular
  bindNet() {
    const n = this.net;
    n.on('state', (l) => { for (const [id, x, z, r, a, hp] of l) { if (id === n.me) continue; const b = this.bots.find(q => q.id === id); if (b) { b.tgt = { x, z, r, a }; b.hp = hp; } } });
    n.on('fin', (ev) => { if (ev.id === n.me) { this.myPlace = ev.place; return; } const b = this.bots.find(q => q.id === ev.id); if (b && !b.finished && !this.over) this.botFinish(b); });
    n.on('bye', (id, p) => { const b = this.bots.find(q => q.id === id); if (b) { b.finished = true; b.left = true; b.rig.group.visible = false; this.bots = this.bots.filter(q => q !== b); } this.cb.toast?.(`${p?.name || 'Bir oyuncu'} oyundan ayrıldı`); });
    n.on('closed', (why) => this.cb.toast?.(why + '. Tek başına devam ediyorsun.'));
    this._netT = 0;
  }
  netSend(dt) {
    if (!this.net) return; this._netT -= dt; if (this._netT > 0) return; this._netT = 0.1; const p = this.pl;
    const sp = this._lp ? Math.hypot(p.pos.x - this._lp.x, p.pos.z - this._lp.z) / 0.1 : 0; this._lp = { x: p.pos.x, z: p.pos.z };
    this.net.sendPos({ x: +p.pos.x.toFixed(2), z: +p.pos.z.toFixed(2), r: +p.rot.toFixed(2), a: !p.alive ? 3 : sp > 5 ? 2 : sp > 0.6 ? 1 : 0, hp: Math.round(p.hp) });
  }
  updateRemote(b, dt) {
    const t = b.tgt; if (!t) { b.rig.play('Idle'); b.rig.group.position.copy(b.pos); return; }
    const k = Math.min(1, dt * 10); b.pos.x += (t.x - b.pos.x) * k; b.pos.z += (t.z - b.pos.z) * k; b.rot = lerpAng(b.rot, t.r, k);
    b.pos.y = this.world.field ? Math.max(0, this.world.field.height(b.pos.x, b.pos.z)) : 0;
    b.rig.group.visible = t.a !== 3;
    if (!b.rig.busy()) b.rig.play(t.a === 2 ? 'Running_A' : t.a === 1 ? 'Walking_A' : 'Idle', 0.2);
    b.rig.group.position.copy(b.pos); b.rig.group.rotation.y = b.rot;
  }
  killMobSilent(mb) { this.kills; Audio.play('die', 0.4); setTimeout(() => this.fx.push({ mesh: mb.mesh, t: 0, life: 1, kind: 'fade' }), 400); mb.rig?.once('Death_A', 1); if (mb.beast && !mb.beast.once('die', 1, true)) mb.beast.topple = true; for (let i = 0; i < 2; i++) this.dropItem('coin', mb.pos.x, mb.pos.z, 3); }
  botFinish(b) {
    b.finished = true; this.finishOrder.push(b); b.rig.once('Cheer', 1); b.rig.group.visible = false;
    this.cb.toast?.(`${b.name} çıkışa ulaştı!`); Audio.play('door', 0.6);
    if (this.cfg.mode === 'team') { this.finish(b.team === this.myTeam); return; }
    if (this.finishOrder.length >= this.bots.length) setTimeout(() => !this.over && this.finish(false), 1500);
  }
  raceStandings() {
    if (!this.exitDist) return [];
    const dOf = (pos) => { const [gx, gy] = this.cellOf(pos); if (!this.m.inside(gx, gy)) return 9999; return this.exitDist[this.m.idx(gx, gy)]; };
    const list = [{ name: 'Sen', me: true, d: this.over ? -1 - this.finishOrder.findIndex(x => x.me) * 0.01 : this.pl.alive ? dOf(this.pl.pos) : 9999, team: this.myTeam }];
    for (const b of this.bots) list.push({ name: b.name, d: b.finished ? -1 - this.finishOrder.indexOf(b) * 0.01 : (b.alive ? dOf(b.pos) : 9000), team: b.team, done: b.finished });
    list.sort((a, b) => a.d - b.d); return list;
  }

  updateItems(dt) {
    const p = this.pl;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i]; it.t += dt; it.age += dt;
      if (it.vy || it.y > 0) { it.vy -= 14 * dt; it.y = Math.max(0, it.y + it.vy * dt); it.pos.x += it.vx * dt; it.pos.z += it.vz * dt; if (it.y <= 0) { it.vy = 0; it.vx *= 0.5; it.vz *= 0.5; } this.col(it.pos, 0.3); }
      if (it.kind !== 'chest') { it.mesh.position.y = it.y + 0.25 + Math.sin(it.t * 3) * 0.1; it.mesh.rotation.y += dt * 1.6; }
      if (!p.alive || it.age < 0.4) continue;
      const d = Math.hypot(it.pos.x - p.pos.x, it.pos.z - p.pos.z);
      if ((it.kind === 'coin' || it.kind === 'gold') && d < 3) { it.pos.x += (p.pos.x - it.pos.x) * dt * 8; it.pos.z += (p.pos.z - it.pos.z) * dt * 8; }
      if (it.kind === 'chest') { if (d < 1.9 && !it.opened) this.openChest(it); continue; }
      if (d < 1.0) this.pickup(it, i);
    }
  }
  pickup(it, i) {
    const p = this.pl; let txt = null, cls = 'heal';
    switch (it.kind) {
      case 'coin': case 'gold': p.gold += it.gold; txt = '+' + it.gold; cls = 'gold'; Audio.play('coin'); break;
      case 'kit': p.kits++; txt = '+1 🩹'; Audio.play('pickup'); break;
      case 'food': p.foods++; txt = '+1 🍖'; Audio.play('pickup'); break;
      case 'bolt': p.bolts += 6; txt = '+6 ➶'; Audio.play('pickup'); break;
      case 'bomb': p.bombs += 1; txt = '+1 💣'; Audio.play('pickup'); break;
      case 'elixir': p.elixirs++; txt = '+1 🧪'; Audio.play('pickup'); break;
    }
    if (txt) this.cb.dmg?.(p.pos, txt, cls, 2.2);
    this.scene.remove(it.g); this.items.splice(i, 1); this.cb.hud?.();
  }
  openChest(it) {
    it.opened = true; Audio.play('door', 0.5); Audio.play('coin');
    const lid = it.mesh; lid.rotation.x = -0.15;
    const p = this.pl; p.gold += it.gold; this.cb.dmg?.(it.pos, '+' + it.gold, 'gold', 2);
    const r = Math.random(); const extra = r < 0.35 ? 'kit' : r < 0.6 ? 'bomb' : r < 0.8 ? 'bolt' : 'elixir';
    this.dropItem(extra, it.pos.x, it.pos.z);
    this.cb.toast?.('Sandık açıldı! +' + it.gold + ' altın'); this.cb.hud?.();
  }
  updateTraps(dt) {
    const p = this.pl;
    for (const t of this.traps) {
      const ph = (this.time + t.phase) % 3; const up = ph > 2.1;
      const y = up ? Math.min(0, t.mesh.position.y + dt * 8) : Math.max(-0.62, t.mesh.position.y - dt * 2);
      if (up && !t.up && t.pos.distanceTo(p.pos) < 8) Audio.play('trap', 0.5);
      t.up = up; t.mesh.position.y = y;
      if (up && y > -0.3 && p.alive && Math.abs(p.pos.x - t.pos.x) < 1.5 && Math.abs(p.pos.z - t.pos.z) < 1.5) { t.hitT -= dt; if (t.hitT <= 0) { this.hurtPlayer(12 * (1 + this.P.n * 0.01)); t.hitT = 0.8; } } else t.hitT = 0;
    }
  }
  updateGates(dt) {
    const p = this.pl; if (!p.alive) return;
    for (const g of this.world.gates) {
      g.glow.material.opacity = 0.75 + Math.sin(this.time * 1.3 + g.pos.x) * 0.1;
      g.cd = Math.max(0, (g.cd || 0) - dt);
      const t = (p.pos.x - g.pos.x) * g.out.x + (p.pos.z - g.pos.z) * g.out.z;           // sınırdan dışarı ne kadar çıkıldı
      const side = Math.abs((p.pos.x - g.pos.x) * g.out.z - (p.pos.z - g.pos.z) * g.out.x);
      if (t < 1.5 || side > CELL * 0.8) { if (t < -3) g.warned = false; continue; }
      if (g.e.real) {
        if (this.boss && this.boss.alive) { if (!g.warned) { g.warned = true; this.cb.toast?.(`Çıkışı ${this.boss.name} koruyor! Önce onu yen.`); Audio.play('locked'); } this.pushBack(p, g, 2.5); }
        else if (!this.over && !this.world.goal && t > 3.5) this.win(g);
      } else if (g.cd <= 0) { g.cd = 3.5; this.hazard(g); }
    }
  }
  // doğru çıkıştan sonraki açık havada varış yeri (sancak ve ateş)
  updateGoal(dt) {
    const G = this.world.goal; if (!G) return; const p = this.pl;
    G.fire.intensity = 15 + Math.sin(this.time * 17) * 2 + Math.sin(this.time * 7.3) * 2;
    const pos = G.flag.geometry.attributes.position; for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) + 0.8; pos.setZ(i, Math.sin(this.time * 5 + x * 3) * 0.12 * x); } pos.needsUpdate = true;
    if (!p.alive || this.over || (this.boss && this.boss.alive)) return;
    const w = G.group.position; if (Math.hypot(p.pos.x - w.x, p.pos.z - w.z) < 5) { const g = this.world.gates.find(q => q.e.real); this.win(g); }
  }
  pushBack(p, g, d) { p.pos.x -= g.out.x * d * 0.2; p.pos.z -= g.out.z * d * 0.2; }
  // yanlış çıkış: dışarıda bir tehlike bekler
  hazard(g) {
    const p = this.pl; this.shake = 0.6; Audio.play('trap');
    const back = (d) => { p.pos.x -= g.out.x * d; p.pos.z -= g.out.z * d; this.col(p.pos, 0.42); };
    if (g.hazard === 'rock') {
      this.cb.toast?.('Yanlış çıkış! Tavandan kayalar düşüyor!'); Audio.play('boom');
      for (let i = 0; i < 6; i++) { const r = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35 + Math.random() * 0.4, 1), this.world.caveMat); r.position.set(p.pos.x + (Math.random() - .5) * 3, 7 + Math.random() * 3, p.pos.z + (Math.random() - .5) * 3); this.scene.add(r); this.fx.push({ m: r, mesh: r, t: 0, life: 2.2, vy: 0, rock: true }); }
      if (p.iframe <= 0) this.hurtPlayer(26); back(4);
    } else if (g.hazard === 'gas') {
      this.cb.toast?.('Yanlış çıkış! Zehirli gaz yükseliyor!');
      const gas = new THREE.Mesh(new THREE.SphereGeometry(4, 16, 12), new THREE.MeshBasicMaterial({ color: 0x7fe05a, transparent: true, opacity: 0.28, depthWrite: false }));
      gas.position.set(g.pos.x + g.out.x * 4, 1.5, g.pos.z + g.out.z * 4); this.scene.add(gas); this.fx.push({ m: gas, mesh: gas, t: 0, life: 4, gas: true });
      p.poison = Math.max(p.poison, 7); this.hurtPlayer(8); back(3);
    } else if (g.hazard === 'cliff') {
      this.cb.toast?.('Yanlış çıkış! Zemin çöktü, aşağı yuvarlandın!'); p.rig.once('Knockdown', 1.2);
      this.hurtPlayer(32); back(6);
    } else {
      this.cb.toast?.('Yanlış çıkış! Dışarıda pusu kurulmuş!');
      const pool = this.tier.pool;
      for (let i = 0; i < (g.e.ambush || 2); i++) { const mm = this.spawnMob(pool[i % pool.length], 0, 0, { x: g.pos.x + g.out.x * (2 + i), z: g.pos.z + g.out.z * (2 + i) + (i % 2 ? 1.5 : -1.5), alert: true }); if (mm) mm.target = p; }
      if (p.iframe <= 0) this.hurtPlayer(10); back(2.5);
    }
    this.cb.hud?.();
  }
  win(g) {
    this.over = 'winning'; const p = this.pl; p.rig.once('Cheer', 1, 0.1, 'Cheer'); Audio.play('door'); Audio.play('win');
    if (this.cfg.mode !== 'adventure') { this.finishOrder.push({ me: true, name: 'Sen' }); this.net?.finished(this.time); }
    setTimeout(() => this.finish(true), 1600);
  }
  finish(won) {
    if (this.over === true) return; this.over = true;
    const p = this.pl; const par = this.L.realPath.length * CELL / 4.2 * 1.7 + 25;
    let stars = 0; if (won) { stars = 1 + (this.time <= par ? 1 : 0) + (p.hp / p.hpMax >= 0.5 ? 1 : 0); }
    let place = 0; if (this.cfg.mode === 'race') { place = won ? this.finishOrder.findIndex(x => x.me) + 1 : 0; won = won && place === 1 ? true : won; }
    this.cb.end?.({ won, stars, time: this.time, par, gold: p.gold, kills: this.kills, place, mode: this.cfg.mode, teamWin: this.cfg.mode === 'team' ? won : undefined });
  }

  // ------------------------------------------------------------- eşya kullanımı
  useItem(k) {
    const p = this.pl; if (!p.alive || this.over) return;
    if (k === 'kit') { if (p.kits <= 0 || p.hp >= p.hpMax) return this.cb.toast?.(p.kits <= 0 ? 'İlk yardım kitin yok' : 'Canın zaten dolu'); p.kits--; this.kitUsed++; p.hp = Math.min(p.hpMax, p.hp + 55); p.poison = 0; p.rig.once('Use_Item', 1.5); Audio.play('heal'); this.cb.dmg?.(p.pos, '+55', 'heal', 2.2); }
    if (k === 'food') { if (p.foods <= 0) return this.cb.toast?.('Yiyeceğin yok'); p.foods--; p.food = Math.min(100, p.food + 45); p.hp = Math.min(p.hpMax, p.hp + 10); p.rig.once('Use_Item', 1.5); Audio.play('eat'); this.cb.dmg?.(p.pos, '+45 🍖', 'heal', 2.2); }
    if (k === 'elixir') { if (p.elixirs <= 0) return; p.elixirs--; p.elixirT = 10; Audio.play('heal'); this.cb.toast?.('Güç iksiri: 10 sn sınırsız güç!'); }
    if (k === 'shield') { if (p.shields <= 0) return; p.shields--; p.shieldT = 15; Audio.play('heal'); this.cb.toast?.('Koruma tılsımı: 15 sn hasar yarıya indi!'); }
    if (k === 'map') { if (p.maps <= 0) return; p.maps--; this.cb.showMap?.(5); }
    this.cb.hud?.();
  }
  pickOffer() {
    const p = this.pl; if (!this.supply) this.supply = Object.fromEntries(MERCHANT_STOCK.map(s => [s.id, { ...s, stock: s.stock + 1 }]));
    const has = (t) => p.weapons.some(id => WMAP_G[id]?.ammo === t);
    const need = [];
    if (p.kits === 0 && p.hp < p.hpMax * 0.6) need.push('kit');
    if (p.foods === 0 && p.food < 35) need.push('food');
    if (has('bolt') && p.bolts <= 2) need.push('bolt');
    if (has('bomb') && p.bombs === 0) need.push('bomb');
    for (const id of need) { const s = this.supply[id]; if (s && s.stock > 0 && p.gold >= s.price) return { id, price: s.price }; }
    return null;
  }
  quickBuy(id) {
    const p = this.pl, s = this.supply?.[id]; if (!s || s.stock <= 0 || p.gold < s.price) return false;
    p.gold -= s.price; s.stock--;
    const map = { kit: 'kits', food: 'foods', bolt: 'bolts', bomb: 'bombs', map: 'maps', elixir: 'elixirs', shield: 'shields' };
    p[map[id]] += id === 'bolt' ? 12 : 1; Audio.play('buy'); this.offer = null; this._offT = 0; this.cb.prompt?.(null); this.cb.hud?.(); return true;
  }
  buy(merchant, idx) {
    const s = merchant.stock[idx], p = this.pl; if (!s || s.stock <= 0 || p.gold < s.price) return false;
    p.gold -= s.price; s.stock--;
    const map = { kit: 'kits', food: 'foods', bolt: 'bolts', bomb: 'bombs', map: 'maps', elixir: 'elixirs', shield: 'shields' };
    p[map[s.id]] += s.id === 'bolt' ? 12 : 1; Audio.play('buy'); this.cb.hud?.(); return true;
  }

  // ------------------------------------------------------------- kamera & ışık
  updateCamera(dt, inp) {
    if (inp.look) { this.camYaw -= inp.look * 0.006; inp.look = 0; this.lookT = 1.2; }
    if (inp.lookY) { this.camLook = Math.max(-0.75, Math.min(0.6, this.camLook - inp.lookY * 0.004)); inp.lookY = 0; this.lookT = 1.2; }
    this.lookT -= dt;
    const p = this.pl, cam = this.camera, fps = this.camMode === 'fps';
    const fx = -Math.sin(this.camYaw), fz = -Math.cos(this.camYaw), rx = Math.cos(this.camYaw), rz = -Math.sin(this.camYaw);
    const cl = Math.cos(this.camLook), sl = Math.sin(this.camLook);
    if (!p.headBone) p.headBone = p.rig.root.getObjectByName('Head');
    const head = p.headBone ? p.headBone.getWorldPosition(tmpV) : tmpV.set(p.pos.x, 1.6, p.pos.z + 0);
    p.rig.root.visible = !fps;
    if (fps) {
      this._eye = this._eye || head.clone(); this._eye.lerp(head, Math.min(1, dt * 18));
      cam.position.set(this._eye.x + fx * 0.14, this._eye.y + 0.06, this._eye.z + fz * 0.14);
    } else {
      // omzun hemen arkası: ~1 m geride, sağ omuz üstü; kaya duvara girerse kamera yaklaşır
      const ax = p.pos.x + rx * 0.42, az = p.pos.z + rz * 0.42, ay = Math.max(1.45, head.y + 0.08);
      let dist = 1.3; const f = this.world.field;
      for (; dist > 0.25; dist -= 0.1) { const x = ax - fx * dist * cl, z = az - fz * dist * cl, y = ay - sl * dist; if (!f || (f.height(x, z) < y - 0.3 && (!f.ceil || f.ceil(x, z) > y + 0.2))) break; }
      const want = tmpV2.set(ax - fx * dist * cl, ay - sl * dist + 0.12, az - fz * dist * cl);
      cam.position.lerp(want, Math.min(1, dt * 12));
    }
    if (this.shake > 0) { cam.position.x += (Math.random() - .5) * this.shake * 0.25; cam.position.y += (Math.random() - .5) * this.shake * 0.25; }
    tmpV3.set(cam.position.x + fx * cl * 10, cam.position.y + sl * 10, cam.position.z + fz * cl * 10);
    // açılış: karakter kameraya hafif yan dönük, yüzü görünür; sonra kamera omuz arkasına süzülür
    if (this.introT > 0 && !fps) {
      this.introT -= dt; if (Math.hypot(inp.mx, inp.mz) > 0.2 || inp.attack) this.introT = Math.min(this.introT, 0.55);
      const k = Math.min(1, Math.max(0, this.introT) / 0.9), e = k * k * (3 - 2 * k), r = p.rot + 0.72;
      const iv = this._iv || (this._iv = new THREE.Vector3()), lv = this._lv || (this._lv = new THREE.Vector3());
      iv.set(p.pos.x + Math.sin(r) * 2.3, head.y + 0.02, p.pos.z + Math.cos(r) * 2.3); cam.position.lerp(iv, e);
      lv.set(head.x, head.y - 0.25, head.z); tmpV3.lerp(lv, e);
    }
    cam.lookAt(tmpV3);
    this.updateFpWeapon(dt);
  }
  // birinci şahısta elde tutulan silah
  updateFpWeapon(dt) {
    const fps = this.camMode === 'fps', p = this.pl;
    if (!fps) { if (this.fpw) this.fpw.visible = false; return; }
    const wid = p.weapons[p.wi];
    if (!this.fpw || this.fpw.userData.id !== wid) {
      if (this.fpw) this.camera.remove(this.fpw);
      const w = WMAP_G[wid]; this.fpw = new THREE.Group(); this.fpw.userData.id = wid;
      const src = A.weapons[(w?.mesh || [])[0]]; if (src) { const c = src.clone(); c.rotation.set(-1.15, 0.25, 0.2); this.fpw.add(c); }
      this.fpw.position.set(0.27, -0.3, -0.5); this.camera.add(this.fpw); if (!this.camera.parent) this.scene.add(this.camera);
    }
    this.fpw.visible = true;
    const sw = this.fpSwing || 0; this.fpSwing = Math.max(0, sw - dt * 3.2);
    const bob = (p.speedNow && p.loco !== 'idle') ? Math.sin(this.time * 10) * 0.015 : 0;
    this.fpw.rotation.set(-Math.sin(sw * Math.PI) * 1.1, Math.sin(sw * Math.PI) * 0.6, 0); this.fpw.position.y = -0.3 + bob;
  }
  updateLights() {
    const p = this.pl.pos; const tp = this.world.torchPos;
    if (!this._li || this.time - this._li > 0.25) {
      this._li = this.time;
      const near = tp.map((v, i) => [v.distanceToSquared(p), i]).sort((a, b) => a[0] - b[0]).slice(0, this.world.lights.length);
      this.world.lights.forEach((l, k) => { const n = near[k]; if (n && n[0] < 400) { l.position.copy(tp[n[1]]); l.userData.on = 1; } else l.userData.on = 0; });
    }
    this.world.lights.forEach((l, k) => { l.intensity = l.userData.on ? 16 + Math.sin(this.time * 9 + k * 2) * 1.4 + Math.sin(this.time * 23 + k) * 0.8 : 0; });
    this.pl.lantern.intensity = 18 + Math.sin(this.time * 5) * 0.4;
    { const pp = this.pl.pos, c = this.camera.position; if (this.camMode === 'fps') this.pl.lantern.position.set(c.x + Math.cos(this.camYaw) * 0.35, c.y + 0.25, c.z - Math.sin(this.camYaw) * 0.35); else this.pl.lantern.position.set(pp.x + Math.sin(this.camYaw) * 1.4, 2.7, pp.z + Math.cos(this.camYaw) * 1.4); }
  }
  updateOutdoor(dt) {
    const f = this.world.field; if (!f?.outside) return;
    const c = this.camera.position; const o = f.outside(c.x, c.z);
    this._out = (this._out ?? o) + (o - (this._out ?? o)) * Math.min(1, dt * 2.5); const k = this._out;
    if (!this._fogIn) { this._fogIn = new THREE.Color(this.tier.fog); this._fogOut = new THREE.Color(0x9db0c6); this._skyT = new THREE.Color(); }
    // hangi açık hava alanındayız: o alanın göğü, sisi ve güneşi
    let th = null, best = 1e9; for (const Z of f.zones || []) { if (Z.r || !Z.theme) continue; const d = f.zoneSdf(Z, c.x, c.z); if (Z.group) Z.group.visible = d < 42; if (d < best) { best = d; th = this.world.THEMES[Z.theme]; } }
    if (th) { this._skyT.setHex(th.sky); this._fogOut.lerp(this._skyT, Math.min(1, dt * 2)); this._fogD = (this._fogD ?? th.fog) + (th.fog - (this._fogD ?? th.fog)) * Math.min(1, dt * 2); this._sunK = th.sun; }
    this.scene.fog.color.copy(this._fogIn).lerp(this._fogOut, k); this.scene.background.copy(this.scene.fog.color);
    this.scene.fog.density = 0.028 + ((this._fogD ?? 0.012) - 0.028) * k;
    // görüş mesafesi: mağarada sis zaten 60 m'de kapatır, uzak parçaları hiç çizme
    const far = 85 + 150 * k; if (Math.abs(this.camera.far - far) > 6) { this.camera.far = far; this.camera.updateProjectionMatrix(); }
    this.world.sun.intensity = (this._sunK ?? 2.6) * k; this.world.hemi.intensity = 1.5 + 1.6 * k; this.world.amb.intensity = 0.7 + 0.4 * k;
  }
  resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }
  dispose() {
    this.scene.traverse(o => { if (o.isMesh && o.geometry && !o.geometry.userData?.shared) { /* paylaşılan geometriler model önbelleğinde kalır */ } });
    this.scene.clear();
  }
}

// ---------------------------------------------------------------- yardımcı görseller
let _glow;
function glowTex() {
  if (_glow) return _glow; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return (_glow = new THREE.CanvasTexture(c));
}
function glowRing(color) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.62, 24), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.05; return m;
}
function makeKit() {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.38, 0.4), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.5 })); g.add(box);
  const mat = new THREE.MeshStandardMaterial({ color: 0xe02a20, emissive: 0x550000 });
  const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.02), mat); c1.position.z = 0.21; g.add(c1);
  const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.02), mat); c2.position.z = 0.21; g.add(c2);
  const h = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 6, 12, Math.PI), new THREE.MeshStandardMaterial({ color: 0x555555 })); h.position.y = 0.19; g.add(h);
  return g;
}
function makeBolts() {
  const g = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: 0xc8a06a }); const tip = new THREE.MeshStandardMaterial({ color: 0x999999, metalness: 0.5 });
  for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 5), m); s.rotation.z = 1.2; s.position.set(0, i * 0.05, (i - 2) * 0.06); g.add(s); const t = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 5), tip); t.position.set(0.33, i * 0.05 + 0.13, (i - 2) * 0.06); t.rotation.z = -0.37; g.add(t); }
  return g;
}
function makeBombMesh() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), new THREE.MeshStandardMaterial({ color: 0x22252b, roughness: 0.4, metalness: 0.3 })); g.add(b);
  const f = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 6), new THREE.MeshStandardMaterial({ color: 0x8a6a3a })); f.position.y = 0.25; g.add(f);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffaa33, blending: THREE.AdditiveBlending, depthWrite: false })); sp.scale.setScalar(0.35); sp.position.y = 0.34; g.add(sp);
  return g;
}
export function makeLabel(text, color = '#ffe2b0') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  x.font = '900 30px Rubik, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const w = Math.min(250, x.measureText(text).width + 30);
  x.fillStyle = 'rgba(15,9,5,.75)'; x.beginPath(); x.roundRect((256 - w) / 2, 10, w, 44, 22); x.fill();
  x.fillStyle = color; x.fillText(text, 128, 33);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true })); s.scale.set(2.4, 0.6, 1); s.renderOrder = 10; return s;
}
