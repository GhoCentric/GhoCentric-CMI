// Export the actual game vertex poses at a fixed playback rate for a playblast.
// No renderer or platform runtime required. Optional helpers are external to APK.
const fs=require("node:fs"),path=require("node:path"),a=path.join(__dirname,"../app/src/main/assets/");
const T=require(a+"vendor/three.min.js"),M=require(a+"swordplay.js")(T),S=require(a+"skeletal_lab.js")(T,M,require(a+"skeletal_clips.js")),I=require(a+"infantry_model.js")(T),H=require(a+"humanoid_target.js")(T,S,I),C=require(a+"cinematic_lab.js")(T,M,S,I,H);
const dir=process.argv[2],mode=process.argv[3],fps=Number(process.argv[4]??12);
if(!dir||!C.has(mode)||!Number.isFinite(fps)||fps<1||fps>60)throw Error("Usage: preview_cinematic_lab.cjs DIR rest|walkCapture|sweepFinish|swordThrow [fps]");
fs.mkdirSync(dir,{recursive:true});
const scene=new T.Scene(),c=C.create(scene),duration=C.duration(mode)/1000;
C.sample(c,mode,0);scene.updateMatrixWorld(true);
const meshes=[c.model.mesh,...(["rest","walkCapture"].includes(mode)?[]:[c.target.model.mesh]),...(mode==="walkCapture"?[]:c.sword.children.filter(o=>o.isMesh))];
const topologies=meshes.map(o=>{
 const g=o.geometry,attr=g.attributes.position,color=g.attributes.color,mats=Array.isArray(o.material)?o.material:[o.material],idx=g.index?Array.from(g.index.array):Array.from({length:attr.count},(_,i)=>i);
 const used=new Map();
 for(const b of g.groups.length?g.groups:[{start:0,count:idx.length,materialIndex:0}])for(let j=b.start;j<b.start+b.count;j++)used.set(idx[j],mats[b.materialIndex]?.color??new T.Color(0xffffff));
 const colors=Array.from({length:attr.count},(_,i)=>{const co=used.get(i)??new T.Color(0xffffff);return color?new T.Color().fromBufferAttribute(color,i).multiply(co).toArray():co.toArray()});
 return {name:o.name,colors,idx};
});
const count=Math.ceil(duration*fps),frames=[];
for(let i=0;i<=count;i++){
 const t=Math.min(i/fps,duration),f=C.sample(c,mode,t/duration);scene.updateMatrixWorld(true);
 const points=meshes.map(o=>{const attr=o.geometry.attributes.position;return Array.from({length:attr.count},(_,i)=>{
  const p=new T.Vector3().fromBufferAttribute(attr,i);if(o.isSkinnedMesh)o.applyBoneTransform(i,p);return p.applyMatrix4(o.matrixWorld).toArray().map(v=>Math.round(v*1e5)/1e5);
 });});
 frames.push({t,phase:f.phase,points});
}
fs.writeFileSync(path.join(dir,"poses.json"),JSON.stringify({mode,duration,fps,topologies,frames}));
console.log("CINEMATIC_PLAYBLAST_EXPORT=PASS",mode,frames.length);
