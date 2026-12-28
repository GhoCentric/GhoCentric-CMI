const assert=require("node:assert/strict"),T=require("../app/src/main/assets/vendor/three.min.js"),M=require("../app/src/main/assets/swordplay.js")(T);
const V=(x,y,z)=>new T.Vector3(x,y,z);
const scene=new T.Group(),r=M.create(scene,0);
let samples=0;
for(const role of ["infantry","shield","cavalry","archer"]){
 M.setRole(r,role);
 for(const style of M.styles)for(let n=0;n<=100;n++){
  const pose=M.pose(r,{t:n/100,contact:V(0,.99,1.15),style,guard:1,step:.4});
  assert.ok(pose.hilt.toArray().every(Number.isFinite));
  assert.ok(Math.abs(pose.axis.length()-1)<1e-9);
  for(const arm of r.arms){assert.ok(Math.abs(arm.upper.scale.y-.285)<1e-8);assert.ok(Math.abs(arm.lower.scale.y-.29)<1e-8)}
  for(const leg of r.legs){assert.ok(Math.abs(leg.upper.scale.y-.337)<1e-8);assert.ok(Math.abs(leg.lower.scale.y-.337)<1e-8)}
  assert.equal(r.sword.visible,role!=="archer");
  assert.equal(r.horse.visible,role==="cavalry");
  if(n===62&&role!=="archer"){assert.ok(pose.contactError<.015);scene.updateMatrixWorld(true);const hilt=r.sword.getWorldPosition(V(0,0,0)),tip=r.sword.localToWorld(V(0,M.BLADE,0));assert.ok(Math.abs(hilt.distanceTo(tip)-M.BLADE)<1e-8)}
  samples++;
 }
}
M.setRole(r,"infantry");
const winds=M.styles.map(style=>M.pose(r,{t:.30,contact:V(0,.99,1.15),style}).hilt.toArray().map(v=>v.toFixed(3)).join(","));
assert.equal(new Set(winds).size,M.styles.length);
M.pose(r,{fall:1});assert.ok(Math.abs(r.body.rotation.z)>1.4);
console.log("SWORDPLAY_ASSET=PASS",samples,"poses; fixed bone lengths, distinct clips, rigid blade and impact geometry");

M.pose(r,{fall:1,disarmed:true});assert.equal(r.sword.visible,false);M.pose(r,{});assert.equal(r.sword.visible,true);

M.setRole(r,"shield");M.pose(r,{t:.62,bash:true,contact:V(0,1.0,1.1)});assert(r.shield.position.z>.35);

// Different windup tempos must not move the authoritative impact or blade bind.
for(const variant of [-1,-.5,0,.5,1]){
 for(const t of [0,M.BIND,M.IMPACT,1])assert.ok(Math.abs(M.choreoTime(t,variant)-t)<1e-10);
 let previous=-1;
 for(let i=0;i<=100;i++){const t=M.choreoTime(i/100,variant);assert(t>=previous);previous=t}
}
assert.notEqual(M.choreoTime(.13,-1),M.choreoTime(.13,1));
M.setRole(r,"infantry");
const coat=[];
for(const casualty of ["sit","kneel","crawl","pain","execution",null]){
 M.pose(r,{fall:1,casualty,crawlTime:800,variant:.5});
 assert.equal(r.head.visible,casualty!=="execution");
 assert.equal(r.lostHead.visible,casualty==="execution");
 coat.push([casualty,r.torso.position.y,r.body.rotation.x,r.body.rotation.z,r.legs[1].upper.visible].join("|"));
}
assert.equal(new Set(coat.map(x=>x.split("|").slice(1).join("|"))).size>=4,true);
M.pose(r,{});assert(r.head.visible&&!r.lostHead.visible&&r.legs[1].upper.visible);
M.setRole(r,"cavalry");M.pose(r,{gallop:{phase:2,weight:1}});assert(r.horseKnees.some(k=>k.rotation.x>.2));
console.log("CHOREOGRAPHY=PASS phase anchors, distinct casualties, effects reset and articulated horse knees");

// Idle and wounded figures remain independently alive without altering blade contact.
const idleRig=M.create(new T.Group(),0);M.setRole(idleRig,"shield");
M.pose(idleRig,{idle:0,identity:3,guard:0});const low=idleRig.shield.position.y,chest=idleRig.torso.position.clone();
M.pose(idleRig,{idle:900,identity:3,guard:1});assert.ok(idleRig.shield.position.y>low+.12);assert.ok(idleRig.torso.position.distanceTo(chest)>.003);
M.pose(idleRig,{idle:0,identity:7,fall:1,casualty:"kneel",crawlTime:0});const wounded=idleRig.torso.position.clone();
M.pose(idleRig,{idle:800,identity:7,fall:1,casualty:"kneel",crawlTime:800});assert.ok(idleRig.torso.position.distanceTo(wounded)>.003);
console.log("IDLE_AND_WOUNDED_BREATHING=PASS raised shield, independent torso motion");
const fresh=M.create(new T.Group(),0),marked=M.create(new T.Group(),0);
const clean=fresh.sword.children[3].material,rev=marked.poseRevision;
M.tintSword(marked,1);assert.notEqual(marked.sword.children[3].material,clean);assert.ok(marked.sword.children[3].geometry.attributes.color);assert.equal(fresh.sword.children[3].material,clean);assert.ok(marked.poseRevision>rev);
const light=marked.sword.children[3].material;M.tintSword(marked,2);assert.notEqual(marked.sword.children[3].material,light);
M.tintSword(marked,0);assert.equal(marked.sword.children[3].material,clean);
for(const style of M.styles){const params={t:.62,contact:V(0,.99,1.15),style};
 M.pose(fresh,params);const ordinary=fresh.torso.rotation.y;
 const featured=M.pose(fresh,{...params,featured:true});
 assert.ok(featured.contactError<.015);assert.notEqual(fresh.torso.rotation.y,ordinary);
}
console.log("BUILD16_RIG=PASS isolated blade materials, reset, featured torso mechanics and rigid contact");

// Build 18: dense sustained contact, not just the single impact keyframe.
const pairedRoot=new T.Group(),leftRig=M.create(pairedRoot,0),rightRig=M.create(pairedRoot,1);
leftRig.g.position.set(0,0,-.72);rightRig.g.position.set(0,0,.72);rightRig.g.rotation.y=Math.PI;
let worst=0,lastHands=null,maxJump=0;
for(let i=0;i<=1000;i++){
 const t=i/1000,slide=.18*Math.max(0,Math.min(1,(t-.27)/.18)),shared=V(slide,1.23+slide*.6,0);
 pairedRoot.updateMatrixWorld(true);
 const poses=[leftRig,rightRig].map((r,j)=>{
  const contact=r.g.worldToLocal(V(0,1.0,j?-.72:.72)),bind=r.g.worldToLocal(shared.clone());
  const o={t,contact,bind,sustainBind:true,featured:true,featureKind:j?"receive":"parry",style:j?"diagonal":"parry"};
  const result=M.pose(r,o);
  if(t>=.27&&t<=.43)worst=Math.max(worst,result.bindError);
  assert.ok(Number.isFinite(result.axis.length()));
  return result.hilt.clone();
 });
 if(lastHands)for(let j=0;j<2;j++)maxJump=Math.max(maxJump,poses[j].distanceTo(lastHands[j]));
 lastHands=poses;
}
assert.ok(worst<.065,"sustained bind error "+worst);assert.ok(maxJump<.055,"hand discontinuity "+maxJump);
console.log("BUILD18_PAIRED_BIND=PASS",1001,"samples; max bind error",worst,"max hand delta",maxJump);
