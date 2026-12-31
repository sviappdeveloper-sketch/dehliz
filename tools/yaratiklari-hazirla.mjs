// CC0 yaratık modellerini oyuna hazırlar: gereksiz düğüm/klip/doku atılır, golem sadeleştirilir, dokular 512 px
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, quantize, meshopt, weld, resample, simplify } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { execFileSync } from 'child_process';
import fs from 'fs';
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder});
const SRC='/home/claude/tex/cc0-monsters/files/', OUT=process.argv[2];
const JOBS = {
  bat:   { f:'converted/vampire-bat-animated/bat_v5.glb', drop:['Bat_LP','Frost_Bat_LP','Armature_Frost_Bat','Plane'], keep:{fly:'Bat_Flying', attack:'Bat_Attack', die:'Bat_Die'} },
  rat:   { f:'converted/evil-giant-rat/rat_2.glb', drop:['Plane','Plane.001','Hair'], keep:{idle:'Idle.000', walk:'Walk', run:'Run', attack:'Attack.000', hit:'Hit', die:'Die'} },
  limule:{ f:'converted/swamp-limule/limule-final.glb', drop:['Plane','Plane.004'], keep:{idle:'Idle', walk:'Forward', attack:'Attack.000', die:'OnBack'} },
  golem: { f:'grab3d/stone-golem/rigged/stone-golem-rigged.glb', drop:[], keep:{walk:'walk', run:'run'}, simplify:0.035 },
};
for (const [name, J] of Object.entries(JOBS)) {
  const doc = await io.read(SRC + J.f); const root = doc.getRoot();
  const dropSet = new Set(J.drop);
  const kill = (n) => { n.listChildren().forEach(kill); n.dispose(); };
  for (const n of root.listNodes()) if (!n.isDisposed() && dropSet.has(n.getName()) && (n.getMesh() || root.listScenes().some(s => s.listChildren().includes(n)))) kill(n);
  const want = new Map(Object.entries(J.keep).map(([k, v]) => [v, k])); const seen = new Set();
  for (const a of root.listAnimations()) {
    const valid = a.listChannels().filter(c => c.getTargetNode() && !c.getTargetNode().isDisposed()).length;
    const k = want.get(a.getName());
    if (!k || seen.has(k) || valid === 0) { a.listChannels().forEach(c => c.dispose()); a.listSamplers().forEach(s => s.dispose()); a.dispose(); continue; }
    seen.add(k); a.setName(k);
    a.listChannels().forEach(c => { if (!c.getTargetNode() || c.getTargetNode().isDisposed()) c.dispose(); });
  }
  // normal / metal-roughness dokularını at, renk dokusunu küçült
  if (name === 'rat') for (const m of root.listMaterials()) { const n = m.getName(); if (n === 'body' || n.startsWith('head')) m.setBaseColorFactor([0.04, 0.035, 0.032, 1]); if (n === 'Teeth') m.setBaseColorFactor([0.6, 0.55, 0.38, 1]); }
  if (name === 'rat') for (const me of root.listMeshes()) for (const pr of me.listPrimitives()) { const a = pr.getAttribute('COLOR_0'); if (a) pr.setAttribute('COLOR_0', null); }
  if (name === 'limule') for (const m of root.listMaterials()) m.setBaseColorFactor([0.055, 0.045, 0.025, 1]);
  for (const m of root.listMaterials()) { m.setNormalTexture(null); m.setMetallicRoughnessTexture(null); m.setOcclusionTexture(null); m.setRoughnessFactor(0.85); m.setMetallicFactor(0); }
  await doc.transform(prune());
  for (const t of root.listTextures()) {
    const tmp = `/tmp/bt_${name}.jpg`; fs.writeFileSync(tmp, t.getImage());
    execFileSync('python3', ['-I', '-c', `from PIL import Image;im=Image.open('${tmp}').convert('RGB');im.thumbnail((512,512));im.save('${tmp}',quality=82)`]);
    t.setImage(fs.readFileSync(tmp)); t.setMimeType('image/jpeg');
  }
  const steps = [resample(), prune(), dedup(), weld()];
  if (J.simplify) steps.push(simplify({ simplifier: MeshoptSimplifier, ratio: J.simplify, error: 0.02 }));
  steps.push(quantize({ quantizeTexcoord: 12 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await doc.transform(...steps);
  await io.write(`${OUT}/${name}.glb`, doc);
  const tris = root.listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((q, p) => q + (p.getIndices()?.getCount() || 0) / 3, 0), 0);
  console.log(name, (fs.statSync(`${OUT}/${name}.glb`).size / 1024).toFixed(0) + 'KB', 'tris', tris | 0, 'anims', root.listAnimations().map(a => a.getName()).join(','));
}
