// Poly Haven kite_shield (CC0) -> oyunun kalkanı
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, quantize, meshopt, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { execFileSync } from 'child_process'; import fs from 'fs';
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder': MeshoptEncoder});
const doc = await io.read('/home/claude/tex/polyhaven-models-weapons/kite_shield/1k/kite_shield_1k.gltf'); const r = doc.getRoot();
for (const m of r.listMaterials()) { m.setNormalTexture(null); m.setMetallicRoughnessTexture(null); m.setOcclusionTexture(null); m.setRoughnessFactor(0.75); m.setMetallicFactor(0.1); }
await doc.transform(prune());
let i = 0; for (const t of r.listTextures()) { const tmp = `/tmp/sh${i++}.jpg`; fs.writeFileSync(tmp, t.getImage()); execFileSync('python3', ['-I','-c',`from PIL import Image;im=Image.open('${tmp}').convert('RGB');im.thumbnail((512,512));im.save('${tmp}',quality=82)`]); t.setImage(fs.readFileSync(tmp)); t.setMimeType('image/jpeg'); }
r.listScenes()[0].listChildren().forEach(n => console.log('root', n.getName(), n.getTranslation(), n.getRotation()));
await doc.transform(dedup(), weld(), quantize({ quantizeTexcoord: 12 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(process.argv[2], doc); console.log((fs.statSync(process.argv[2]).size/1024|0)+'KB');
