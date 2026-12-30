const assert=require("node:assert/strict"),root="../app/src/main/assets/",T=require(root+"vendor/three.min.js"),S=require(root+"skeletal_lab.js")(T,require(root+"swordplay.js")(T),require(root+"skeletal_clips.js")),I=require(root+"infantry_model.js")(T),H=require(root+"humanoid_target.js")(T,S,I),stage=new T.Scene(),target=H.create(stage),rig=S.create(stage);
const snapshot=()=>JSON.stringify([target.rig.root.position.toArray(),target.rig.bones.spine.quaternion.toArray(),target.marker.visible,target.rig.root.visible]);
assert.equal(target.rig.root.visible,false);assert.equal(target.rig.sword.visible,false);
for(const name of ["diagonal","twohand","overhead","thrust"]){
 const clip=require(root+name+"_clip.js"),plan=H.prepare(target,clip);
 assert.ok(plan.u>.26&&plan.u<.72&&plan.stop<plan.u&&plan.region);
 assert.equal(H.prepare(target,clip),plan,"cached contact plan");
 assert.equal(H.sweep(H.proxies(target,8),clip),null,"out of range cannot hit");
 assert.equal(H.hitAt(plan.shapes,clip,plan.stop),null,"clear stop");
 assert.equal(H.hitAt(plan.shapes,clip,plan.u).region,plan.region,"region from first contact");
 S.setHand(rig,name==="diagonal"?"L":"R");if(name!=="diagonal")S.extendGrip(rig,!!clip.compactGrip);
 for(const mode of ["solid","cut"]){
  const duration=H.duration(plan,mode),hold=(plan.stop*clip.duration*1000+30)/duration;
  let f=H.sample(rig,plan,0,mode);H.effects(target,plan,f);const rest=snapshot();
  assert.equal(f.region,null);assert.equal(f.recoil,0);assert.equal(target.rig.root.visible,true);
  f=H.sample(rig,plan,hold,mode);H.effects(target,plan,f);
  assert.equal(f.holding,true);assert.equal(f.region,plan.region);assert.equal(target.marker.visible,true);
  const hit=snapshot();assert.notEqual(hit,rest);
  for(let i=0;i<=500;i++){
   f=H.sample(rig,plan,i/500,mode);H.effects(target,plan,f);
   assert.ok(f.u<=plan.stop+1e-12);assert.equal(H.hitAt(plan.shapes,clip,f.u),null,"no blade-centerline penetration of static proxies");
  }
  assert.equal(snapshot(),rest,"returns exactly to neutral");
  f=H.sample(rig,plan,hold,mode);H.effects(target,plan,f);assert.equal(snapshot(),hit,"seek determinism");
 }
 let f=H.sample(rig,plan,.5,"off");H.effects(target,plan,f);assert.equal(target.rig.root.visible,false);assert.equal(target.marker.visible,false);
 console.log("HUMANOID",name,plan.region,plan.u.toFixed(4),"range",plan.z);
}
const miss={clip:require(root+"thrust_clip.js"),u:null,z:8};
const f=H.sample(rig,miss,.5,"solid");assert.equal(f.contact,false);assert.equal(f.region,null);
H.hide(target);assert.equal(target.rig.shadow.visible,false);
console.log("HUMANOID_TARGET=PASS");
