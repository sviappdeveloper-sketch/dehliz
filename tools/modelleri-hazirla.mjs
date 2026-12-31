import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, quantize, meshopt, weld, resample, mergeDocuments, unpartition } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import fs from 'fs';
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder': MeshoptEncoder});
const OUT = process.argv[2]; fs.mkdirSync(OUT+'/chars',{recursive:true});
const A='/home/claude/kaykit-game-assets/kaykit-character-pack-adventures-1.0/addons/kaykit_character_pack_adventures/Characters/gltf/';
const S='/home/claude/kaykit-game-assets/kaykit-character-pack-skeletons-1.0/addons/kaykit_character_pack_skeletons/Characters/gltf/';
const D='/home/claude/kaykit-game-assets/kaykit-dungeon-remastered-1.0/addons/kaykit_dungeon_remastered/Assets/gltf/';
const KEEP = new Set(['Idle','Idle_Combat','Running_A','Running_C','Walking_A','Walking_D_Skeletons','1H_Melee_Attack_Slice_Diagonal','1H_Melee_Attack_Chop','2H_Melee_Attack_Chop','2H_Melee_Attack_Spin','1H_Ranged_Shoot','2H_Ranged_Shoot','Spellcast_Shoot','Spellcast_Raise','Throw','Hit_A','Hit_B','Death_A','Death_C_Skeletons','Cheer','Dodge_Forward','Use_Item','PickUp','Sit_Floor_Idle','Taunt','Skeletons_Awaken_Standing','Unarmed_Melee_Attack_Punch_A','Jump_Full_Short','Interact','Block']);
const opt = async (doc)=>{ await doc.transform(resample(), prune(), dedup(), weld(), quantize({quantizeTexcoord:12}), meshopt({encoder: MeshoptEncoder, level:'medium'})); return doc; };
async function charNoAnim(src, name){
  const doc = await io.read(src);
  doc.getRoot().listAnimations().forEach(a=>{a.listChannels().forEach(c=>c.dispose()); a.listSamplers().forEach(x=>x.dispose()); a.dispose();});
  await opt(doc); await io.write(`${OUT}/chars/${name}.glb`, doc);
}
const chars = {knight:A+'Knight.glb', barbarian:A+'Barbarian.glb', mage:A+'Mage.glb', rogue:A+'Rogue.glb', hooded:A+'Rogue_Hooded.glb',
  skel_minion:S+'Skeleton_Minion.glb', skel_warrior:S+'Skeleton_Warrior.glb', skel_mage:S+'Skeleton_Mage.glb', skel_rogue:S+'Skeleton_Rogue.glb'};
for (const [n,p] of Object.entries(chars)) await charNoAnim(p,n);
// animations: keep skeleton file's rig + anims only (drop meshes)
{ const doc = await io.read(S+'Skeleton_Minion.glb');
  doc.getRoot().listAnimations().forEach(a=>{ if(!KEEP.has(a.getName())){a.listChannels().forEach(c=>c.dispose()); a.listSamplers().forEach(x=>x.dispose()); a.dispose();} });
  doc.getRoot().listNodes().forEach(n=>{ if(n.getMesh()){ n.getMesh().dispose(); n.setMesh(null);} });
  doc.getRoot().listSkins().forEach(s=>s.dispose());
  await doc.transform(resample(), prune({keepLeaves:true}), dedup(), quantize(), meshopt({encoder: MeshoptEncoder, level:'medium'}));
  await io.write(`${OUT}/anims.glb`, doc); }
// dungeon props merged into one doc
const PROPS = ['wall','wall_cracked','wall_broken','wall_corner','floor_dirt_large','floor_dirt_large_rocky','floor_tile_large','floor_tile_large_rocks','torch_mounted','pillar','column','barrel_large','barrel_small_stack','crates_stacked','box_small','rubble_large','rubble_half','chest','chest_gold','coin','coin_stack_small','coin_stack_large','table_small','candle_lit','banner_red','banner_patternA_blue','wall_gated','wall_doorway','sword_shield','plate_food_A','keg','floor_tile_big_spikes','bottle_A_green','trunk_small_A','key'];
const target = new Document(); target.createBuffer();
for (const p of PROPS){
  const f = fs.existsSync(D+p+'.gltf.glb')? D+p+'.gltf.glb' : D+p+'.glb';
  const d = await io.read(f);
  d.getRoot().listScenes()[0].listChildren().forEach((n,i)=>n.setName(p));
  mergeDocuments(target, d);
}
// collect all scene roots into one scene
const scenes = target.getRoot().listScenes(); const main = scenes[0];
for (const s of scenes.slice(1)){ s.listChildren().forEach(c=>main.addChild(c)); s.dispose(); }
await target.transform(unpartition());
await opt(target); await io.write(`${OUT}/dungeon.glb`, target);
console.log('ok');
