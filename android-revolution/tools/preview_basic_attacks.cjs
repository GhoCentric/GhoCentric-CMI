// Offline visual acceptance aid. Export actual skinned game geometry, not
// stick figures or simulated anatomy. No new runtime dependency.
const fs=require("node:fs"),path=require("node:path"),a=path.join(__dirname,"../app/src/main/assets/");
const T=require(a+"vendor/three.min.js"),S=require(a+"skeletal_lab.js")(T,require(a+"swordplay.js")(T),require(a+"skeletal_clips.js")),I=require(a+"infantry_model.js")(T);
const dir=process.argv[2],timeline=process.argv.includes("--timeline");
if(!dir)throw Error("Usage: node tools/preview_basic_attacks.cjs OUTPUT_DIR [--timeline | --blocks=DIR] [--only=CLIP]");
fs.mkdirSync(dir,{recursive:true});
const result=[],blockDir=process.argv.find(x=>x.startsWith("--blocks="))?.slice(9),only=process.argv.find(x=>x.startsWith("--only="))?.slice(7);
for(const name of ["overhead","thrust","halfthrust","assistedsweep"]){
 if(only&&name!==only)continue;
 const clip=blockDir?JSON.parse(fs.readFileSync(path.join(blockDir,name+".json"),"utf8")):require(a+name+"_clip.js"),scene=new T.Scene(),r=S.create(scene),model=I.create(r,true);
 S.setHand(r,"R");I.setHand(model,"R");S.extendGrip(r,clip.compactGrip);
 const count=Math.round(24*clip.duration),phases=blockDir?clip.blockPhases:timeline?Array.from({length:count+1},(_,i)=>i/count):
  [...new Set([0,.15,.29,.36,.43,.49,.56,.70,.85,1])];
 const topologies=[],objects=[];
 scene.traverse(o=>{
  if(!o.isMesh||o===r.shadow)return;
  for(let p=o;p;p=p.parent)if(!p.visible)return;
  const geo=o.geometry,attr=geo.attributes.position;if(!attr)return;
  const color=geo.attributes.color,materials=Array.isArray(o.material)?o.material:[o.material],idx=geo.index?Array.from(geo.index.array):Array.from({length:attr.count},(_,i)=>i);
  if(!idx.length||idx.length%3)return;
  const used=new Map();
  for(const g of geo.groups.length?geo.groups:[{start:0,count:idx.length,materialIndex:0}])
   for(let j=g.start;j<g.start+g.count;j++)used.set(idx[j],materials[g.materialIndex]?.color??new T.Color(0xffffff));
  const colors=Array.from({length:attr.count},(_,i)=>{const c=used.get(i)??new T.Color(0xffffff);return color?new T.Color().fromBufferAttribute(color,i).multiply(c).toArray():c.toArray()});
  topologies.push({name:o.name,colors,idx});objects.push(o);
 });
 const frames=phases.map((u,i)=>{
  S.sampleClip(r,clip,blockDir?i/(phases.length-1):u);scene.updateMatrixWorld(true);
  const points=objects.map(o=>{
   const attr=o.geometry.attributes.position;
   return Array.from({length:attr.count},(_,i)=>{const v=new T.Vector3().fromBufferAttribute(attr,i);if(o.isSkinnedMesh)o.applyBoneTransform(i,v);return v.applyMatrix4(o.matrixWorld).toArray().map(x=>Math.round(x*1e6)/1e6)});
  });
  return {u,points};
 });
 result.push({name,duration:clip.duration,topologies,frames});
}
fs.writeFileSync(path.join(dir,"poses.json"),JSON.stringify(result));
console.log("POSE_PREVIEW_EXPORT=PASS",result.map(x=>[x.name,x.frames.length,x.topologies.length]));
