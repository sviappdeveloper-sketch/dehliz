// Dehliz — Ara 3D Gen (MIT/CC0) gerçekçi karakterlerini oyuna hazırlar.
// Kullanım (labirent-tools içinden, @gltf-transform/* ve meshoptimizer kurulu):
//   node karakterleri-hazirla.mjs <ara-cikti-klasoru> <dehliz/public/assets>
// Girdi: heroes/*.glb (animasyonsuz), anims/Athletic_man.glb (animasyonlar), wsword/.../*_sword.glb, wknife/.../*_knife.glb
// Eski KayKit silahları (arbalet, asa, balta, kalkan) eski karakter dosyalarından alınır: <assets>/chars/knight.glb vb. (git geçmişinde).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, simplify, quantize, meshopt, unpartition } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';

const [SRC, OUT, OLD] = process.argv.slice(2);
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

// oyundaki anahtar -> Ara hazır karakteri
const CHARS = Object.fromEntries(['knight', 'barbarian', 'rogue', 'mage', 'hooded', 'skel_minion', 'skel_warrior', 'skel_rogue', 'skel_mage'].map(k => [k, k]));
// karakter dosyaları: tools/karakterler/<anahtar>.json -> npx ara3d export --params ... --out <SRC>/heroes2
const DROP_MATS = /^(Teeth|Tongue)$/i;

// Görselleri küçült (Python PIL): normal haritaları kaldır, diğerlerini sınırla
function shrinkImage(buf, mime, max) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tx-'));
  const inp = path.join(tmp, 'in'), out = path.join(tmp, 'out');
  fs.writeFileSync(inp, Buffer.from(buf));
  const res = execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
im = Image.open(sys.argv[1]); m = int(sys.argv[3])
alpha = im.mode in ('RGBA','LA','P') and (im.convert('RGBA').getextrema()[3][0] < 250)
im = im.convert('RGBA' if alpha else 'RGB')
if max(im.size) > m: im = im.resize((min(m, im.size[0]), min(m, im.size[1])), Image.LANCZOS)
if alpha: im.save(sys.argv[2], 'PNG', optimize=True); print('image/png')
else: im.save(sys.argv[2], 'JPEG', quality=80, optimize=True); print('image/jpeg')
`, inp, out, String(max)]).toString().trim();
  const data = fs.readFileSync(out); fs.rmSync(tmp, { recursive: true, force: true });
  return { data: new Uint8Array(data), mime: res };
}

async function processChar(key, file) {
  const doc = await io.read(file); const root = doc.getRoot();
  root.listAnimations().forEach(a => { a.listChannels().forEach(c => c.dispose()); a.listSamplers().forEach(s => s.dispose()); a.dispose(); });
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      prim.listTargets().forEach(t => { prim.removeTarget(t); t.dispose(); });
      const mn = prim.getMaterial()?.getName() || '';
      if (DROP_MATS.test(mn)) { mesh.removePrimitive(prim); prim.dispose(); }
    }
    mesh.setWeights([]);
  }
  // normal haritaları çıkar (üstten kamerada fark edilmez), kalan görselleri küçült
  for (const mat of root.listMaterials()) {
    const n = mat.getNormalTexture(); if (n) mat.setNormalTexture(null);
    const mr = mat.getMetallicRoughnessTexture(); if (mr) mat.setMetallicRoughnessTexture(null);
    mat.setRoughnessFactor(Math.max(0.65, mat.getRoughnessFactor())); mat.setMetallicFactor(Math.min(0.1, mat.getMetallicFactor()));
  }
  await doc.transform(prune());
  for (const tex of root.listTextures()) {
    const name = (tex.getName() || tex.getURI() || '').toLowerCase();
    const max = /skin_|look_/.test(name) ? 1024 : /hair/.test(name) ? 512 : 512;
    const r = shrinkImage(tex.getImage(), tex.getMimeType(), max); tex.setImage(r.data).setMimeType(r.mime);
  }
  await doc.transform(dedup(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.5, error: 0.0015, lockBorder: true }), prune(),
    quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const outF = path.join(OUT, 'chars', key + '.glb'); await io.write(outF, doc);
  let tris = 0; root.listMeshes().forEach(m => m.listPrimitives().forEach(p => tris += (p.getIndices()?.getCount() || 0) / 3));
  console.log(key, '<-', path.basename(file), (fs.statSync(outF).size / 1024 | 0) + 'KB', tris | 0, 'üçgen');
}

// animasyonlar: oyundaki (eski) klip adlarına eşle
const CLIP_MAP = {
  'Idle': 'Idle', 'Sword idle (guard)': ['Idle_Combat'], 'Walk': ['Walking_A', 'Walking_D_Skeletons'], 'Run': ['Running_A', 'Running_C'],
  'Sword slash': ['1H_Melee_Attack_Slice_Diagonal', '2H_Melee_Attack_Chop'], 'Sword thrust': ['1H_Melee_Attack_Chop', '1H_Melee_Attack_Stab'],
  'Sword combo (three cuts)': ['2H_Melee_Attack_Spin'], 'Punch': ['Unarmed_Melee_Attack_Punch_A', 'Spellcast_Shoot'],
  'Throw grenade': ['Throw'], 'Pistol fire': ['1H_Ranged_Shoot', '2H_Ranged_Shoot'], 'Hit from front': ['Hit_A'], 'Hit from back': ['Hit_B'],
  'Death (fall backward)': ['Death_A'], 'Death (fall forward)': ['Death_C_Skeletons'], 'Cheer': ['Cheer', 'Spellcast_Raise'],
  'Forward roll': ['Dodge_Forward'], 'Pick up (ground)': ['PickUp'], 'Use / press': ['Use_Item', 'Interact'], 'Sword block': ['Block'],
  'Look around': ['Look_Around'], 'Fighting stance': ['Taunt'], 'Jump': ['Jump_Full_Short'], 'Get up (from back)': ['Skeletons_Awaken_Standing'], 'Walk backwards': ['Walk_Back'], 'Run leaning left': ['Run_Lean_Left'], 'Run leaning right': ['Run_Lean_Right'], 'Side dodge left': ['Dodge_Left'], 'Side dodge right': ['Dodge_Right'], 'Stumble and recover': ['Stumble'], 'Sit idle (chair)': ['Sit_Floor_Idle'], 'Crouch idle': ['Crouch'], 'Turn left 90°': ['Turn_Left'], 'Turn right 90°': ['Turn_Right'],
  'Sit idle': ['Sit_Floor_Idle'], 'Crouch': ['Crouch'], 'Walk backward': ['Walk_Back'], 'Strafe left': ['Strafe_Left'], 'Strafe right': ['Strafe_Right'],
  'Run lean left': ['Run_Lean_Left'], 'Run, leaning left': ['Run_Lean_Left'], 'Run lean right': ['Run_Lean_Right'], 'Run, leaning right': ['Run_Lean_Right'],
  'Dodge left': ['Dodge_Left'], 'Dodge right': ['Dodge_Right'], 'Stumble': ['Stumble'], 'Running jump': ['Jump_Running'], 'Jump (running)': ['Jump_Running'],
  'Turn left 90': ['Turn_Left'], 'Turn right 90': ['Turn_Right'], 'Front kick': ['Kick'], 'Kick (front)': ['Kick'], 'Knockdown': ['Knockdown'], 'Knocked down': ['Knockdown'],
};
async function processAnims(file) {
  const doc = await io.read(file); const root = doc.getRoot();
  for (const m of root.listMeshes()) { m.listPrimitives().forEach(p => p.dispose()); m.dispose(); }
  root.listMaterials().forEach(m => m.dispose()); root.listTextures().forEach(t => t.dispose());
  const names = root.listAnimations().map(a => a.getName());
  for (const a of root.listAnimations()) {
    let to = CLIP_MAP[a.getName()];
    if (!to) { const k = Object.keys(CLIP_MAP).find(k => a.getName().toLowerCase().startsWith(k.toLowerCase())); to = k && CLIP_MAP[k]; }
    if (!to) { console.log('eşlenmedi:', a.getName()); a.listChannels().forEach(c => c.dispose()); a.listSamplers().forEach(s => s.dispose()); a.dispose(); continue; }
    to = [].concat(to); a.setName(to[0]);
    for (const extra of to.slice(1)) { const b = doc.createAnimation(extra); for (const ch of a.listChannels()) { const s = ch.getSampler(); b.addSampler(s); b.addChannel(doc.createAnimationChannel().setTargetNode(ch.getTargetNode()).setTargetPath(ch.getTargetPath()).setSampler(s)); } }
  }
  // yüz/parmak dışı ölçek kanallarını at (boyut küçülür)
  for (const a of root.listAnimations()) for (const ch of a.listChannels()) if (ch.getTargetPath() === 'scale') ch.dispose();
  await doc.transform(prune({ keepLeaves: true }), dedup(), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(path.join(OUT, 'anims.glb'), doc);
  console.log('anims.glb', (fs.statSync(path.join(OUT, 'anims.glb')).size / 1024 | 0) + 'KB', root.listAnimations().map(a => a.getName()).join(', '), '| kaynak:', names.length);
}

// silahlar: Ara kılıç/bıçak + eski KayKit parçaları; hepsi kabzası başlangıçta, namlu +Y
async function processWeapons() {
  const out = new (await import('@gltf-transform/core')).Document(); const sc = out.createScene('weapons'); out.createBuffer();
  const { copyToDocument } = await import('@gltf-transform/functions');
  const addFrom = async (file, pick, name) => {
    const d = await io.read(file); const r = d.getRoot();
    const nodes = r.listNodes().filter(n => n.getMesh() && pick(n));
    if (!nodes.length) { console.log('silah yok:', name, file); return; }
    const map = copyToDocument(out, d, [nodes[0]]); const nn = map.get(nodes[0]);
    nn.setName(name).setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]); sc.addChild(nn);
  };
  const swordF = fs.readdirSync(path.join(SRC, 'wsword')).map(d => path.join(SRC, 'wsword', d)).filter(d => fs.statSync(d).isDirectory())[0];
  const knifeF = fs.readdirSync(path.join(SRC, 'wknife')).map(d => path.join(SRC, 'wknife', d)).filter(d => fs.statSync(d).isDirectory())[0];
  await addFrom(fs.readdirSync(swordF).filter(f => f.endsWith('_sword.glb')).map(f => path.join(swordF, f))[0], () => true, 'ara_sword');
  await addFrom(fs.readdirSync(knifeF).filter(f => f.endsWith('_knife.glb')).map(f => path.join(knifeF, f))[0], () => true, 'ara_knife');
  for (const [w, from] of [['2H_Axe', 'barbarian'], ['1H_Crossbow', 'rogue'], ['2H_Staff', 'mage'], ['1H_Wand', 'mage'], ['Throwable', 'rogue'], ['Round_Shield', 'knight']]) {
    await addFrom(path.join(OLD, from + '.glb'), (n) => n.getName() === w, w);
  }
  await out.transform(unpartition(), prune(), dedup(), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(path.join(OUT, 'weapons.glb'), out);
  console.log('weapons.glb', (fs.statSync(path.join(OUT, 'weapons.glb')).size / 1024 | 0) + 'KB');
}

fs.mkdirSync(path.join(OUT, 'chars'), { recursive: true });
if (OLD) await processWeapons();
for (const [k, n] of Object.entries(CHARS)) await processChar(k, path.join(SRC, 'heroes2', n + '.glb'));
await processAnims(path.join(SRC, 'anims', fs.readdirSync(path.join(SRC, 'anims')).find(f => f.endsWith('.glb'))));
