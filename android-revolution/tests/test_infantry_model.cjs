const assert=require("node:assert/strict"),T=require("../app/src/main/assets/vendor/three.min.js");
const Motion=require("../app/src/main/assets/swordplay.js")(T),data=require("../app/src/main/assets/skeletal_clips.js");
const S=require("../app/src/main/assets/skeletal_lab.js")(T,Motion,data),I=require("../app/src/main/assets/infantry_model.js")(T);
const stage=new T.Scene(),rig=S.create(stage),model=I.create(rig),mesh=model.mesh,g=mesh.geometry;
const {position:p,normal:n,skinIndex:si,skinWeight:sw,color}=g.attributes,count=p.count,V=()=>new T.Vector3();
assert.ok(mesh.isSkinnedMesh);assert.equal(mesh.skeleton,rig.skeleton);assert.equal(mesh.parent,rig.root);
assert.equal(model.vertices,count);assert.equal(model.triangles,g.index.count/3);
assert.ok(count>4000&&count<=10000);assert.ok(model.triangles>6000&&model.triangles<=16000);
assert.equal(g.groups.length,5);assert.equal(mesh.material.length,5);
let end=0;for(const [i,group] of g.groups.entries()){assert.equal(group.start,end);assert.equal(group.materialIndex,i);assert.ok(group.count>0&&group.count%3===0);end+=group.count;}assert.equal(end,g.index.count);
for(const index of g.index.array)assert.ok(Number.isInteger(index)&&index>=0&&index<count);
for(const a of [p,n,color,si,sw])assert.ok(a.array.every(Number.isFinite));assert.equal(si.count,count);assert.equal(sw.count,count);
const rest=[],weighted=[],rigid=[],owner=[],weights=[];
const get4=(a,i)=>[a.getX(i),a.getY(i),a.getZ(i),a.getW(i)];
let maxNeutralError=0;
for(let i=0;i<count;i++){
 const b=get4(si,i),w=get4(sw,i),sum=w.reduce((a,x)=>a+x,0);
 assert.ok(Math.abs(sum-1)<1e-6);assert.ok(w.every(x=>x>=0&&x<=1));assert.ok(b.every(x=>Number.isInteger(x)&&x>=0&&x<rig.ordered.length));
 const base=V().fromBufferAttribute(p,i);rest.push(base);owner.push(b[w.indexOf(Math.max(...w))]);weights.push(w);
 (w.filter(x=>x>1e-6).length>1?weighted:rigid).push(i);
 maxNeutralError=Math.max(maxNeutralError,mesh.applyBoneTransform(i,base.clone()).distanceTo(base));
}
assert.ok(weighted.length>500);assert.ok(rigid.length>4000);assert.ok(maxNeutralError<1e-6);
const patches=new Map(model.patches.map(p=>[p.name,p]));
const expected=["weighted tailored arming coat","weighted split tunic L","weighted split tunic R","continuous weighted sleeve L","continuous weighted sleeve R","continuous weighted trouser L","continuous weighted trouser R","shaped steel cuirass","closed helmet crown and brow","full enclosed angular visor","recessed eye slot interior","pale knee wrap L","pale knee wrap R","pale boot ankle collar L","pale boot ankle collar R","sword grip palm","flat boot sole L","flat boot sole R"];
for(const name of expected)assert.ok(patches.has(name),name);
assert.ok(!model.patches.some(p=>p.kind==="skin"||/shaped head|eye socket|nose tip|mouth/.test(p.name)));
function srgb(i){return new T.Color().fromBufferAttribute(color,i).convertLinearToSRGB();}
for(const name of ["weighted tailored arming coat","weighted split tunic L","weighted split tunic R","continuous weighted sleeve L","continuous weighted sleeve R"]){
 const patch=patches.get(name);for(let i=patch.start;i<patch.start+patch.count;i++){
  const c=srgb(i);assert.ok(Math.max(c.r,c.g,c.b)<.17&&Math.max(c.r,c.g,c.b)-Math.min(c.r,c.g,c.b)<.03,"neutral black textile");
 }
}
for(const name of ["pale knee wrap L","pale knee wrap R","pale boot ankle collar L","pale boot ankle collar R"]){
 const patch=patches.get(name);assert.equal(patch.kind,"cloth");for(let i=patch.start;i<patch.start+patch.count;i++){
  const c=srgb(i);assert.ok(Math.min(c.r,c.g,c.b)>.60&&Math.max(c.r,c.g,c.b)>.64,"light textile wrap");
 }
}
const yoke=patches.get("weighted hip yoke");assert.ok(yoke&&yoke.kind==="cloth");
const soft=[...expected.slice(0,7).map(n=>patches.get(n)),yoke];
let threeBoneHip=0;for(let i=yoke.start;i<yoke.start+yoke.count;i++)if(weights[i].filter(w=>w>1e-6).length===3)threeBoneHip++;
assert.ok(threeBoneHip>0,"hip yoke blends pelvis and both thighs");
for(const patch of soft)assert.ok(weighted.some(i=>i>=patch.start&&i<patch.start+patch.count),patch.name);
const hard=model.patches.filter(p=>p.kind!=="cloth");
for(const patch of hard)for(let i=patch.start;i<patch.start+patch.count;i++)assert.equal(Math.max(...weights[i]),1,patch.name);
const soles=["L","R"].map(s=>patches.get("flat boot sole "+s));
const x=V(),y=V(),matrix=new T.Matrix4();
const deformed=Array.from({length:count},V);
let samples=0,minY=Infinity,maxY=-Infinity,maxRigidError=0,maxBlend=0,maxEdgeRatio=0;
const edgeMap=new Map();
for(const patch of soft){
 for(let f=0;f<g.index.count;f+=3){
  const tri=[g.index.getX(f),g.index.getX(f+1),g.index.getX(f+2)];
  if(tri.every(i=>i>=patch.start&&i<patch.start+patch.count))for(let k=0;k<3;k++){
   const a=tri[k],b=tri[(k+1)%3],key=Math.min(a,b)+":"+Math.max(a,b),d=rest[a].distanceTo(rest[b]);
   if(d>.005)edgeMap.set(key,[a,b,d]);
  }
 }
}
const edges=[...edgeMap.values()];assert.ok(edges.length>1500);
for(const mode of S.modes){
 const frames=data.clips[mode].frames.length;
 for(let f=0;f<=2*(frames-1);f++){
  S.sample(rig,mode,f/(2*(frames-1)));samples++;
  for(let i=0;i<count;i++){
   const v=mesh.applyBoneTransform(i,deformed[i].copy(rest[i]));
   assert.ok(Number.isFinite(v.x)&&Number.isFinite(v.y)&&Number.isFinite(v.z),"finite vertices");
   assert.ok(Math.abs(v.x)<1.2&&Math.abs(v.z)<1.5&&v.y<1.9,"bounded deformation");
   minY=Math.min(minY,v.y);maxY=Math.max(maxY,v.y);
  }
  for(const patch of soles)for(let i=patch.start;i<patch.start+patch.count;i++)assert.ok(deformed[i].y>=-.0003,"boot sole below floor");
  for(const [a,b,d] of edges)maxEdgeRatio=Math.max(maxEdgeRatio,deformed[a].distanceTo(deformed[b])/d);
  if(f%12===0){
   for(const i of rigid){
    const k=owner[i];matrix.multiplyMatrices(rig.ordered[k].matrixWorld,rig.skeleton.boneInverses[k]);
    maxRigidError=Math.max(maxRigidError,x.copy(rest[i]).applyMatrix4(matrix).distanceTo(deformed[i]));
   }
   for(const i of weighted){
    const k=owner[i];matrix.multiplyMatrices(rig.ordered[k].matrixWorld,rig.skeleton.boneInverses[k]);
    maxBlend=Math.max(maxBlend,y.copy(rest[i]).applyMatrix4(matrix).distanceTo(deformed[i]));
   }
  }
 }
}
assert.ok(minY>=-.001,"model penetrates floor "+minY);assert.ok(maxRigidError<1e-6,"rigid plate distortion");
assert.ok(maxBlend>.005,"weighted vertices actually deform");assert.ok(maxEdgeRatio<2.5,"soft-surface edge stretch "+maxEdgeRatio);
S.sample(rig,"slash",.48);
const snapshot=()=>rig.ordered.flatMap(b=>[...b.position.toArray(),...b.quaternion.toArray()]);
const pose=snapshot(),tip=rig.sword.localToWorld(new T.Vector3(0,.93,0)).toArray();
const points=weighted.slice(0,40).map(i=>mesh.applyBoneTransform(i,rest[i].clone()).toArray());
S.debug(rig,true);I.select(model,"legacy");assert.equal(mesh.visible,false);assert.ok(model.legacy.length>10);
assert.ok(model.legacy.every(x=>x.mesh.visible===x.visible));assert.ok(rig.joints.every(x=>x.visible));assert.ok(rig.sword.visible);
I.select(model,"infantry");assert.ok(mesh.visible);assert.ok(model.legacy.every(x=>!x.mesh.visible));assert.deepEqual(snapshot(),pose);
assert.deepEqual(rig.sword.localToWorld(new T.Vector3(0,.93,0)).toArray(),tip);assert.ok(rig.joints.every(x=>x.visible));
S.sample(rig,"idle",.55);S.sample(rig,"slash",.48);
assert.deepEqual(snapshot(),pose);assert.deepEqual(weighted.slice(0,40).map(i=>mesh.applyBoneTransform(i,rest[i].clone()).toArray()),points);
assert.throws(()=>I.select(model,"unknown"),/Unknown/);
assert.throws(()=>I.create(rig),/neutral bind/);
console.log("INFANTRY_MODEL=PASS",JSON.stringify({vertices:count,triangles:model.triangles,materialGroups:g.groups.length,weightedVertices:weighted.length,rigidVertices:rigid.length,samples,softEdges:edges.length,neutralError:maxNeutralError,rigidError:maxRigidError,weightedDisplacement:maxBlend,maxEdgeStretch:maxEdgeRatio,minY,maxY}));
