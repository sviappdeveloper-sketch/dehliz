// Dehliz — oyun verileri (kahramanlar, silahlar, eşyalar, yaratıklar, bölümler)
export const VERSION = '0.6.0';
export const CELL = 9;          // bir labirent hücresi 9x9 m: geniş ve yüksek mağara tünelleri
export const WALL_H = 0.8;      // duvar yüksekliği ölçeği (4 * 0.8 = 3.2)

export const HEROES = [
  { id: 'knight',    name: 'Kâşif Kaan',    desc: 'Dayanıklı, kalkanıyla az hasar alır', hp: 130, st: 100, speed: 5.0, armor: 0.2, price: 0,    color: '#4fb3ff' },
  { id: 'barbarian', name: 'Savaşçı Tolga',  desc: 'Yakın dövüşte en güçlü',              hp: 120, st: 110, speed: 5.0, melee: 1.3,  price: 600,  color: '#ff7a3a' },
  { id: 'rogue',     name: 'Avcı Ece',       desc: 'En hızlı koşucu, oku keskin',         hp: 95,  st: 120, speed: 5.8, ranged: 1.3, price: 800,  color: '#5fd068' },
  { id: 'mage',      name: 'Kabile Şamanı Bora', desc: 'Büyüleri iki kat güçlü',              hp: 90,  st: 140, speed: 5.1, magic: 1.6,  price: 1000, color: '#c77dff' },
  { id: 'hooded',    name: 'Komando Arda',     desc: 'Sessiz yürür, yaratıklar geç fark eder', hp: 100, st: 115, speed: 5.5, stealth: 0.55, price: 1400, color: '#9aa7b8' },
];

// tür: melee | ranged | magic | throw
export const WEAPONS = [
  { id: 'sword',   name: 'Kılıç',         ic: '🗡️', type: 'melee',  dmg: 24, cd: 0.42, range: 2.1, arc: 1.4, st: 6,  mesh: ['1H_Sword'], off: ['Round_Shield'], anim: '1H_Melee_Attack_Slice_Diagonal', price: 0,   desc: 'Hızlı ve dengeli' },
  { id: 'daggers', name: 'Çift Hançer',   ic: '🔪', type: 'melee',  dmg: 15, cd: 0.24, range: 1.8, arc: 1.2, st: 4,  mesh: ['Knife'], off: ['Knife_Offhand'], anim: '1H_Melee_Attack_Chop', price: 350, desc: 'Çok seri saldırı' },
  { id: 'axe',     name: 'Savaş Baltası', ic: '🪓', type: 'melee',  dmg: 46, cd: 0.85, range: 2.4, arc: 2.4, st: 14, mesh: ['2H_Axe'], anim: '2H_Melee_Attack_Chop', price: 500, desc: 'Geniş ve ağır darbe', knock: 2.2 },
  { id: 'crossbow',name: 'Arbalet',       ic: '🏹', type: 'ranged', dmg: 20, cd: 0.55, speed: 26, st: 2, ammo: 'bolt', mesh: ['1H_Crossbow'], anim: '1H_Ranged_Shoot', price: 0, desc: 'Uzaktan vurur, ok harcar' },
  { id: 'fire',    name: 'Ateş Asası',    ic: '🔥', type: 'magic',  dmg: 32, cd: 0.7,  speed: 17, st: 18, splash: 2.2, mesh: ['2H_Staff'], anim: 'Spellcast_Shoot', price: 650, desc: 'Patlayan ateş topu, güç harcar' },
  { id: 'ice',     name: 'Buz Değneği',   ic: '❄️', type: 'magic',  dmg: 18, cd: 0.5,  speed: 20, st: 12, slow: 2.5, mesh: ['1H_Wand'], anim: 'Spellcast_Shoot', price: 800, desc: 'Yaratıkları yavaşlatır' },
  { id: 'bomb',    name: 'Bomba',         ic: '💣', type: 'throw',  dmg: 70, cd: 0.9,  speed: 11, st: 4, splash: 3.2, ammo: 'bomb', mesh: ['Throwable'], anim: 'Throw', price: 0, desc: 'Alan hasarı, bomba harcar' },
];
export const START_WEAPONS = ['sword', 'crossbow', 'bomb'];

export const ITEMS = {
  kit:   { name: 'İlk Yardım Kiti', ic: '🩹', desc: '+55 can' },
  food:  { name: 'Yiyecek',         ic: '🍖', desc: '+45 tokluk, +10 can' },
  bolt:  { name: 'Ok Destesi',      ic: '➶',  desc: '+12 ok' },
  bomb:  { name: 'Bomba',           ic: '💣', desc: '+1 bomba' },
  map:   { name: 'Harita Parşömeni',ic: '📜', desc: 'Krokiyi 5 sn gösterir' },
  elixir:{ name: 'Güç İksiri',      ic: '🧪', desc: 'Gücü doldurur, 10 sn sınırsız güç' },
  shield:{ name: 'Koruma Tılsımı',  ic: '🛡️', desc: '15 sn hasar yarıya iner' },
};

// tüccar ürünleri: fiyat ve tüccar başına stok
export const MERCHANT_STOCK = [
  { id: 'kit', price: 40, stock: 2 },
  { id: 'food', price: 25, stock: 3 },
  { id: 'bolt', price: 30, stock: 2 },
  { id: 'bomb', price: 45, stock: 2 },
  { id: 'map', price: 90, stock: 1 },
  { id: 'elixir', price: 60, stock: 1 },
  { id: 'shield', price: 70, stock: 1 },
];

// yaratıklar. model: skel_* GLB, gerçekçi CC0 model (bat, rat, limule, golem; assets/beasts) ya da yordamsal (spider, slime, ghost, worm)
export const CREATURES = {
  bat:      { name: 'Mağara Yarasası', model: 'bat',    hp: 22,  dmg: 6,  speed: 4.6, range: 1.3, cd: 0.9, sight: 9,  fly: true, gold: [2, 5], drop: { food: 0.15 }, xp: 1 },
  minion:   { name: 'Mağara Hortlağı', model: 'skel_minion', tint: 0x9aa58e, hp: 45, dmg: 9, speed: 2.6, range: 1.6, cd: 1.2, sight: 8, gold: [4, 9], drop: { bolt: 0.2, food: 0.1 }, weapon: '1H_Sword', xp: 2 },
  rat:      { name: 'Dev Mağara Faresi', model: 'rat',  hp: 34,  dmg: 7,  speed: 4.4, range: 1.5, cd: 0.9, sight: 9, gold: [2, 6], drop: { food: 0.3 }, xp: 1 },
  limule:   { name: 'Bataklık Kabuklusu', model: 'limule', hp: 90, dmg: 12, speed: 2.4, range: 1.7, cd: 1.2, sight: 7, armor: 0.3, poison: 2, gold: [6, 12], drop: { food: 0.25, kit: 0.08 }, xp: 3 },
  spider:   { name: 'Zehirli Örümcek', model: 'spider', hp: 38,  dmg: 8,  speed: 4.0, range: 1.4, cd: 1.0, sight: 8, poison: 3, gold: [3, 8], drop: { food: 0.25 }, xp: 2 },
  rogue:    { name: 'Maskeli Haydut',  model: 'skel_rogue', hp: 55, dmg: 11, speed: 3.8, range: 1.6, cd: 0.8, sight: 10, gold: [6, 12], drop: { kit: 0.12, bolt: 0.2 }, weapon: 'Knife', xp: 3 },
  slime:    { name: 'Balçık',          model: 'slime',  hp: 60,  dmg: 10, speed: 1.9, range: 1.5, cd: 1.3, sight: 7, split: true, gold: [4, 10], drop: { food: 0.3 }, xp: 2 },
  warrior:  { name: 'Dev Madenci',     model: 'skel_warrior', hp: 95, dmg: 15, speed: 2.4, range: 1.8, cd: 1.4, sight: 8, armor: 0.3, gold: [9, 16], drop: { kit: 0.2, bomb: 0.15 }, weapon: '2H_Axe', xp: 4 },
  ghost:    { name: 'Hayalet',         model: 'ghost',  hp: 50,  dmg: 9,  speed: 3.2, range: 1.4, cd: 1.0, sight: 11, drain: 8, fly: true, gold: [7, 13], drop: { elixir: 0.06 }, xp: 3 },
  mageSk:   { name: 'Kara Büyücü',     model: 'skel_mage', tint: 0xb9a8d8, hp: 60, dmg: 14, speed: 2.2, range: 9, cd: 2.0, sight: 12, ranged: true, gold: [10, 18], drop: { kit: 0.2, elixir: 0.08 }, weapon: '2H_Staff', xp: 4 },
  golem:    { name: 'Kaya Golemi',     model: 'golem',  hp: 170, dmg: 22, speed: 1.8, range: 2.0, cd: 1.8, sight: 8, armor: 0.4, gold: [14, 24], drop: { kit: 0.3, bomb: 0.25 }, xp: 6 },
  worm:     { name: 'Kum Solucanı',    model: 'worm',   hp: 120, dmg: 18, speed: 3.4, range: 1.8, cd: 1.3, sight: 9, gold: [12, 20], drop: { food: 0.4 }, xp: 5 },
};

// her 10 bölümlük kademe: yaratık havuzu, boss, tema
export const TIERS = [
  { name: 'Yarasa İni',        pool: ['bat', 'rat', 'minion'],          boss: { base: 'minion',  name: 'Hortlak Bey', scale: 1.9, hp: 520, dmg: 18 },       floor: 'floor_dirt_large', tint: 0xffffff, fog: 0x120c08 },
  { name: 'Örümcek Yuvası',    pool: ['bat', 'spider', 'rat', 'minion'], boss: { base: 'spider',  name: 'Örümcek Ana', scale: 2.6, hp: 760, dmg: 20, summon: 'spider' }, floor: 'floor_dirt_large_rocky', tint: 0xd8e8ff, fog: 0x0c0d10 },
  { name: 'Haydut Geçidi',     pool: ['spider', 'rogue', 'minion'],     boss: { base: 'rogue',   name: 'Haydut Reis', scale: 1.9, hp: 950, dmg: 24, dash: true }, floor: 'floor_tile_large', tint: 0xfff0d8, fog: 0x100a07 },
  { name: 'Balçık Bataklığı',  pool: ['slime', 'limule', 'spider', 'bat'], boss: { base: 'slime',   name: 'Balçık Kral', scale: 2.8, hp: 1200, dmg: 26 },       floor: 'floor_dirt_large', tint: 0xd8ffd0, fog: 0x08100a },
  { name: 'Muhafız Kalesi',    pool: ['warrior', 'minion', 'rogue'],    boss: { base: 'warrior', name: 'Kara Muhafız', scale: 2.0, hp: 1500, dmg: 30 },     floor: 'floor_tile_large_rocks', tint: 0xffe6d0, fog: 0x0f0908 },
  { name: 'Hayaletli Dehliz',  pool: ['ghost', 'bat', 'minion'],        boss: { base: 'ghost',   name: 'Hayalet Sultan', scale: 2.4, hp: 1750, dmg: 30, blink: true }, floor: 'floor_tile_large', tint: 0xcfd8ff, fog: 0x0a0a14 },
  { name: 'Büyü Mahzeni',      pool: ['mageSk', 'warrior', 'ghost'],    boss: { base: 'mageSk',  name: 'Kara Büyücü Reis', scale: 2.0, hp: 2000, dmg: 34, summon: 'minion' }, floor: 'floor_tile_large_rocks', tint: 0xe8d8ff, fog: 0x0c0812 },
  { name: 'Taş Derinlikleri',  pool: ['golem', 'spider', 'mageSk'],     boss: { base: 'golem',   name: 'Lav Golemi', scale: 2.2, hp: 2600, dmg: 40 },       floor: 'floor_dirt_large_rocky', tint: 0xffd0b0, fog: 0x140806 },
  { name: 'Solucan Tünelleri', pool: ['worm', 'limule', 'golem', 'rat', 'rogue'], boss: { base: 'worm',  name: 'Dev Solucan', scale: 2.6, hp: 3000, dmg: 42 },      floor: 'floor_dirt_large', tint: 0xfff0c0, fog: 0x120e06 },
  { name: 'Karanlığın Kalbi',  pool: ['warrior', 'mageSk', 'ghost', 'golem', 'worm'], boss: { base: 'warrior', name: 'Dehliz Bekçisi', scale: 2.5, hp: 4200, dmg: 48, summon: 'ghost', blink: true }, floor: 'floor_tile_large_rocks', tint: 0xffc8c8, fog: 0x140606 },
];

// bölüm parametreleri (1..100), kolaydan zora
export function levelParams(n) {
  const t = Math.min(9, Math.floor((n - 1) / 10));
  const k = (n - 1) % 10;            // kademe içi 0..9
  const g = (n - 1) / 99;            // genel zorluk 0..1
  const size = Math.round(5 + g * 12 + k * 0.2);  // 5x5 -> ~18x18 (hücreler büyük: 9 m)
  return {
    n, tier: t, size,
    w: size + (n > 20 ? 2 : 0), h: size,
    braid: 0.18 - g * 0.1,           // ölü uçların bir kısmı açılır
    fakeExits: Math.min(4, 1 + Math.floor(n / 14)),
    creatures: Math.round(3 + size * size * (0.045 + g * 0.05)),
    kits: Math.max(1, Math.round(size * size * 0.012 * (1.1 - g * 0.5))),
    food: Math.max(1, Math.round(size * size * 0.012 * (1.1 - g * 0.5))),
    goldPiles: Math.round(3 + size * 0.5),
    chests: 1 + Math.floor(size / 9),
    merchants: 0, // tüccar yok: eksilen malzeme altınla tek dokunuşla alınır
    traps: n < 4 ? 0 : Math.round(size * (0.2 + g * 0.5)),
    memorize: Math.round(Math.max(7, 22 - g * 15 - k * 0.3)),
    boss: (n % 10 === 0),
    mult: 1 + g * 2.6 + k * 0.04,    // yaratık güç çarpanı
    hunger: 0.16 + g * 0.12,         // saniyede tokluk kaybı
    seed: 9137 + n * 7919,
  };
}

export const RIVALS = [
  { hero: 'barbarian', name: 'Tolga' },
  { hero: 'rogue', name: 'Ece' },
  { hero: 'mage', name: 'Defne' },
  { hero: 'hooded', name: 'Arda' },
  { hero: 'knight', name: 'Kaan' },
];
