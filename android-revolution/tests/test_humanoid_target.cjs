const assert=require("node:assert/strict"),root="../app/src/main/assets/",T=require(root+"vendor/three.min.js"),S=require(root+"skeletal_lab.js")(T,require(root+"swordplay.js")(T),require(root+"skeletal_clips.js")),I=require(root+"infantry_model.js")(T),H=require(root+"humanoid_target.js")(T,S,I),stage=new T.Scene(),target=H.create(stage),rig=S.create(stage);
const V=(...x)=>new T.Vector3(...x),B=target.rig.bones;
const snapshot=()=>JSON.stringify([target.rig.root.position.toArray(),...S.names.map(n=>[B[n].position.toArray(),B[n].quaternion.toArray()]),target.marker.visible,target.wound.visible,target.stain.visible,target.rig.root.visible,target.model.mesh.geometry.index.count,[...target.parts.values()].filter(p=>p.mesh.visible).map(p=>[p.name,p.mesh.position.toArray(),p.mesh.quaternion.toArray()])]);
const pose=(p,mode,u)=>{const f=H.sample(rig,p,u,mode);H.effects(target,p,f);return f};
assert.equal(target.rig.root.visible,false);assert.equal(target.rig.sword.visible,false);
for(const name of ["diagonal","twohand","overhead","thrust","halfthrust","assistedsweep"]){
 const clip=require(root+name+"_clip.js"),plan=H.prepare(target,clip);
 assert.ok(plan.u>.26&&plan.u<.72&&plan.stop<plan.u&&plan.region);
 if(clip.kind==="thrust")assert.ok(plan.stop>=.38&&plan.u<.49&&plan.region==="torso","lead foot plants before blocked/body contact");
 assert.equal(H.prepare(target,clip),plan,"cached contact plan");
 assert.equal(H.sweep(H.proxies(target,8),clip),null,"out of range cannot hit");
 assert.equal(H.hitAt(plan.shapes,clip,plan.stop),null,"clear stop");
 assert.equal(H.hitAt(plan.shapes,clip,plan.u).region,plan.region,"region from first contact");
 S.setHand(rig,name==="diagonal"?"L":"R");if(name!=="diagonal")S.extendGrip(rig,clip.compactGrip||false);
 const ends={},regions={};
 for(const [mode,outcome] of [["solid","Blocked"],["cut","Wounded"],["severe","Incapacitated"],["fatal","Fatal"]]){
  const duration=H.duration(plan,mode),contact=(mode==="solid"?plan.stop:plan.u)*clip.duration*1000,hold=(contact+24)/duration;
  let f=pose(plan,mode,0);const rest=snapshot(),restY=B.pelvis.getWorldPosition(V()).y;assert.equal(f.region,null);assert.equal(target.rig.root.visible,true);
  f=pose(plan,mode,hold);assert.equal(f.holding,true);assert.equal(f.region,plan.region);assert.equal(f.outcome,outcome);
  assert.equal(target.marker.visible,mode==="solid");assert.equal(target.particles.filter(p=>p.visible).length,9);
  const hit=snapshot();assert.notEqual(hit,rest);
  let maxU=0,old=null;
  for(let i=0;i<=240;i++){
   f=pose(plan,mode,i/240);maxU=Math.max(maxU,f.u);
   if(mode==="solid"){
    assert.ok(f.u<=plan.stop+1e-12);
    // Actual rendered blade, including the new recoil settlement, must not
    // penetrate the original stationary proxy.
    const row=[...rig.sword.localToWorld(V(0,.085,0)).toArray(),...rig.sword.localToWorld(V(0,.93,0)).toArray()];
    assert.equal(H.hitAt(plan.shapes,{blade:[row,row]},0),null,"blocked blade must not enter target");
   }
   const now=B.pelvis.getWorldPosition(V());if(old)assert.ok(now.distanceTo(old)<.10,"continuous pelvis response");old=now;
   assert.ok(S.names.every(n=>B[n].quaternion.toArray().every(Number.isFinite)));
  }
  ends[mode]=snapshot();regions[mode]=B.pelvis.getWorldPosition(V()).y;
  if(mode==="solid"){assert.equal(ends[mode],rest,"armor returns to intact neutral");assert.ok(maxU<=plan.stop);}
  else{assert.equal(maxU,1,"landed attacks play the full authored clip");assert.equal(f.outcome,outcome);}
  if(mode==="cut"){assert.equal(target.wound.visible,true);assert.ok(B.pelvis.getWorldPosition(V()).z>plan.z+.1);}
  if(mode==="severe"){assert.ok(regions[mode]<restY-.15);assert.ok(target.stain.visible);}
  if(mode==="fatal"){
   assert.ok(regions[mode]<.22);assert.ok(target.stain.visible);
   stage.updateMatrixWorld(true);
   function floor(mesh){let y=Infinity;const attr=mesh.geometry.attributes.position;for(const i of new Set(mesh.geometry.index.array)){const v=V().fromBufferAttribute(attr,i);if(mesh.isSkinnedMesh)mesh.applyBoneTransform(i,v);y=Math.min(y,v.applyMatrix4(mesh.matrixWorld).y)}return y;}
   assert.ok(floor(target.model.mesh)>-.025&&floor(target.model.mesh)<.065,"fallen body is at ground level");
   const detached=[...target.parts.values()].filter(p=>p.mesh.visible);
   const expectedPart=clip.kind!=="thrust"&&(plan.bone==="head"||/^(arm|elbow)[LR]$/.test(plan.bone));
   assert.equal(detached.length,expectedPart?1:0);
   if(name==="diagonal"||name==="twohand")assert.equal(detached.length,1,"accepted cut retains breakaway");
   if(detached.length){assert.equal(target.model.mesh.geometry.index.count+detached[0].mesh.geometry.index.count,target.model.original.index.count);assert.ok(detached[0].cap.visible);assert.ok(floor(detached[0].mesh)>-.005&&floor(detached[0].mesh)<.035,"detached mesh rests on ground");}
  }
  pose(plan,mode,hold);assert.equal(snapshot(),hit,"backward seek reconstructs the impact");
  pose(plan,mode,1);assert.equal(snapshot(),ends[mode],"end state repeatable");
  pose(plan,mode,0);assert.equal(snapshot(),rest,"replay resets injury/geometry");
 }
 assert.equal(new Set(Object.values(ends)).size,4,"four distinct end states");
 assert.ok(regions.fatal<regions.severe&&regions.severe<regions.cut&&regions.cut<regions.solid);
 const f=pose(plan,"off",.5);assert.equal(f.outcome,null);assert.equal(target.rig.root.visible,false);assert.equal(target.marker.visible,false);assert.equal(target.wound.visible,false);
 console.log("HUMANOID",name,plan.region,plan.u.toFixed(4),"range",plan.z,"pelvis height",regions);
}
const miss={clip:require(root+"thrust_clip.js"),u:null,z:8};
const f=H.sample(rig,miss,.5,"fatal");assert.equal(f.contact,false);assert.equal(f.region,null);assert.equal(f.outcome,null);
H.hide(target);assert.equal(target.rig.shadow.visible,false);assert.equal(target.model.mesh.geometry,target.model.original);
console.log("HUMANOID_TARGET=PASS independent outcomes, contact, regional pose, detached mesh, replay and seek");
