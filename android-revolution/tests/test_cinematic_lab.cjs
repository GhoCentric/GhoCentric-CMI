// Deterministic visual fixture checks, not a claim of device acceptance.
const assert=require("node:assert/strict"),path=require("node:path"),a=path.join(__dirname,"../app/src/main/assets/");
const T=require(a+"vendor/three.min.js"),M=require(a+"swordplay.js")(T),S=require(a+"skeletal_lab.js")(T,M,require(a+"skeletal_clips.js")),I=require(a+"infantry_model.js")(T),H=require(a+"humanoid_target.js")(T,S,I),C=require(a+"cinematic_lab.js")(T,M,S,I,H);
const V=(...a)=>new T.Vector3(...a),scene=new T.Scene(),c=C.create(scene);
const at=(mode,t)=>C.sample(c,mode,t*1000/C.duration(mode));
const axis=()=>c.sword.localToWorld(V(0,.93,0)).sub(c.sword.position).normalize();
const tipLocal=()=>c.target.rig.bones.spine.worldToLocal(c.sword.localToWorld(V(0,.93,0)));
const socket=side=>c.rig.bones["hand"+side].localToWorld(V(0,0,.055));
const torsoHit=()=>{
 const b=c.target.rig.bones.spine,shape={bone:"spine",region:"torso",center:V(0,.012,0),size:V(.232,.222,.177),inv:b.matrixWorld.clone().invert()};
 const blade=[...c.sword.localToWorld(V(0,.085,0)).toArray(),...c.sword.localToWorld(V(0,.93,0)).toArray()];
 return H.hitAt([shape],{blade:[blade,blade]},0);
};
assert.equal(C.has("halfthrust"),false);assert.equal(C.has("idle"),false);assert.equal(c.group.visible,false);
at("rest",0);assert.ok(axis().y<-.25);assert.ok(axis().x>.80);assert.ok(socket("R").distanceTo(c.sword.position)<1e-6);
assert.equal(c.target.rig.root.visible,false);
const start=c.sword.position.clone();at("rest",2.8);assert.ok(c.sword.position.distanceTo(start)<1e-8);
// Whole-sword arc: measure BOTH rigid endpoints, real grip sockets, arm
// extension and forward travel. An angular-only pivot cannot pass.
const initial=at("sweepFinish",0),events={first:initial.firstClock,entry:initial.entryClock,exit:initial.exitClock};
const h0=c.sword.position.clone(),load=at("sweepFinish",.32);
const loadH=c.sword.position.clone(),loadPommel=c.sword.localToWorld(V(0,-.285,0)),loadTip=c.sword.localToWorld(V(0,.93,0));
const loadBody=c.rig.bones.spine.getWorldQuaternion(new T.Quaternion());
assert.ok(loadH.x<-.35&&axis().x<-.9);
at("sweepFinish",.70);
assert.ok(c.sword.position.z-h0.z>.36,"whole rigid hilt extends outward");
const armReach=side=>c.rig.bones["arm"+side].getWorldPosition(V()).distanceTo(c.rig.bones["hand"+side].getWorldPosition(V()));
assert.ok(armReach("L")>.44&&armReach("R")>.46,"both actual arms extend during passing arc");
assert.ok(torsoHit(),"first contact intersects torso");
at("sweepFinish",1.04);
assert.ok(c.sword.position.x-loadH.x>.77,"hilt traverses the body");
assert.ok(c.sword.localToWorld(V(0,-.285,0)).distanceTo(loadPommel)>.50,"pommel travels independently of blade tip");
assert.ok(c.sword.localToWorld(V(0,.93,0)).distanceTo(loadTip)>.9,"tip traverses the sweep");
assert.ok(axis().z<-.93&&c.sword.position.x>.42,"pommel forward at follow-through");
assert.ok(armReach("L")>.40&&armReach("R")>.51,"arms do not retract to chest at follow-through");
assert.ok(loadBody.angleTo(c.rig.bones.spine.getWorldQuaternion(new T.Quaternion()))>1.9);
at("sweepFinish",1.30);
assert.ok(axis().z>.98&&c.sword.position.z<.25,"distinct quick reset");
assert.ok(!torsoHit(),"reset is clear before second drive");
assert.ok(events.first>.60&&events.first<.72&&events.entry>1.30&&events.entry<1.50);
assert.ok(!torsoHit());
let f=at("sweepFinish",events.entry-.0001);assert.ok(!torsoHit());
const pre=c.target.rig.bones.spine.getWorldPosition(V()),preQ=c.target.rig.bones.spine.getWorldQuaternion(new T.Quaternion());
f=at("sweepFinish",events.entry+.0001);assert.ok(torsoHit(),"second contact triggered by entering blade");
assert.ok(c.target.rig.bones.spine.getWorldPosition(V()).distanceTo(pre)<.002,"entry continuous");
at("sweepFinish",events.entry+.10);
assert.ok(c.target.rig.bones.spine.getWorldPosition(V()).distanceTo(pre)>.035,"dedicated entry recoil");
assert.ok(preQ.angleTo(c.target.rig.bones.spine.getWorldQuaternion(new T.Quaternion()))>.15,"entry changes torso orientation");
const heldTarget=c.target.rig.bones.spine.getWorldPosition(V());
let moving=0,holdSamples=0;
for(let t=1.60;t<2.16;t+=1/60){
 const f=at("sweepFinish",t);
 assert.ok(f.holding&&torsoHit(),"continuous held contact at "+t);
 assert.ok(tipLocal().z<-.18,"visible depth through torso proxy");
 moving=Math.max(moving,c.target.rig.bones.spine.getWorldPosition(V()).distanceTo(heldTarget));holdSamples++;
}
assert.ok(holdSamples>=33&&moving>.035,"half-second hold retains a moving reaction");
for(let t=0;t<=3.75;t+=1/120){
 const f=at("sweepFinish",t);
 assert.ok(socket("L").distanceTo(c.sword.position)<.005);
 assert.ok(socket("R").distanceTo(c.sword.localToWorld(V(0,-.17,0)))<.005,"second grip stays on elongated handle");
 assert.ok(f.gripError<.005);
}
const exit=events.exit;
assert.ok(exit>2.16&&exit<2.46);
f=at("sweepFinish",exit-.0001);assert.equal(f.outcome,"Wounded");assert.ok(torsoHit());
const before=c.target.rig.bones.pelvis.getWorldPosition(V());
f=at("sweepFinish",exit+.0001);assert.equal(f.outcome,"Fatal");assert.ok(!torsoHit(),"blade clears at collapse event");
const after=c.target.rig.bones.pelvis.getWorldPosition(V());
assert.ok(before.distanceTo(after)<.002,"continuous collapse begins at clearance");
at("sweepFinish",exit+1/60);
assert.ok(c.target.rig.bones.pelvis.getWorldPosition(V()).y<before.y,"next frame loses support");
at("sweepFinish",exit+.30);
assert.ok(c.target.rig.bones.pelvis.getWorldPosition(V()).y<before.y-.16,"knees buckle before the fall");
f=at("sweepFinish",3.75);assert.equal(f.outcome,"Fatal");assert.ok(c.target.rig.bones.spine.getWorldPosition(V()).y<.32);
assert.ok(Math.abs(c.sword.children[0].scale.y-.31)<1e-8);
console.log("SWEEP48_CONTACTS=PASS",events,"hold samples",holdSamples);
at("swordThrow",.58);assert.ok(Math.abs(c.sword.children[0].scale.y-.17)<1e-8,"throw handle restored");assert.ok(socket("R").distanceTo(c.sword.localToWorld(V(0,.423,0)))<.005,"original blade grip socket");
for(let t=.25;t<=.86;t+=.01){
 at("swordThrow",t);
 const b=c.rig.bones,forearm=b.handR.getWorldPosition(V()).sub(b.elbowR.getWorldPosition(V())).normalize();
 const palm=V(0,0,1).applyQuaternion(b.handR.getWorldQuaternion(new T.Quaternion()));
 assert.ok(forearm.dot(palm)>.42,"throw wrist extends toward grip, not folded backwards at "+t);
}
assert.equal(at("swordThrow",.99).owner,"flight");
assert.ok(torsoHit()===null);
f=at("swordThrow",1.09);assert.equal(f.outcome,"Fatal");assert.ok(torsoHit(),"reaction aligns with entering blade");
assert.equal(at("swordThrow",1.13).owner,"opponent");
const embedded=tipLocal();assert.ok(embedded.z>-.12&&embedded.z<.10,"tip embedded, not protruding at back");
at("swordThrow",2.40);assert.ok(tipLocal().distanceTo(embedded)<1e-7,"same local tip during collapse");
assert.ok(c.target.rig.bones.spine.getWorldPosition(V()).y<.32,"target grounded before retrieval");
at("swordThrow",4.50);
const sole=c.rig.bones.footL.localToWorld(V(0,-.075,0)),chest=c.target.rig.bones.spine.localToWorld(V(0,.055,.155));
assert.ok(sole.distanceTo(chest)<.09,"braced sole contacts target surface");
assert.equal(at("swordThrow",4.70).owner,"hand");assert.equal(at("swordThrow",5.10).owner,"hand");assert.ok(tipLocal().z>.22,"blade withdrawn");
at("swordThrow",6.50);assert.ok(axis().y<-.25&&axis().x>.80);assert.ok(!torsoHit(),"recovered sword clear");
// The user's purple circle identifies the empty hand in final recovery.
for(let t=6.0;t<=6.50;t+=1/60){
 at("swordThrow",t);
 const b=c.rig.bones,forearm=b.handL.getWorldPosition(V()).sub(b.elbowL.getWorldPosition(V())).normalize();
 const palm=V(0,0,1).applyQuaternion(b.handL.getWorldQuaternion(new T.Quaternion()));
 assert.ok(forearm.dot(palm)>.90,"free hand follows the forearm in recovery");
}
// Verify ground support using the actual skinned opponent, not just the
// rigid subset used by the runtime floor correction.
function floorMesh(mesh){
 let low=Infinity;const p=mesh.geometry.attributes.position;
 for(let i=0;i<p.count;i++){const v=V().fromBufferAttribute(p,i);mesh.applyBoneTransform(i,v);low=Math.min(low,v.applyMatrix4(mesh.matrixWorld).y);}
 return low;
}
for(const [mode,begin,end] of [["sweepFinish",events.exit,3.75],["swordThrow",1.27,2.10]]){
 let min=Infinity,max=-Infinity;
 for(let t=begin;t<=end;t+=1/30){at(mode,t);const y=floorMesh(c.target.model.mesh);min=Math.min(min,y);max=Math.max(max,y);}
 assert.ok(min>-.035&&max<.025,mode+" actual ground support "+min+" "+max);
 console.log("TARGET_GROUND=PASS",mode,min,max);
}
// Ground clearance is measured from actual skinned vertices rather than a
// procedural IK residual for a captured pose.
const capture=require(a+"captured_motion.js");
assert.equal(require("node:crypto").createHash("sha256").update(JSON.stringify(capture.walk.frames)).digest("hex"),"88fd365ff3e46557e4cdece3b202e59a5c6d1deac015a56ec3e83fe28221f76b");
const mesh=c.model.mesh,attr=mesh.geometry.attributes.position;
function bottom(){
 let y=Infinity;for(let i=0;i<attr.count;i++){const v=V().fromBufferAttribute(attr,i);mesh.applyBoneTransform(i,v);y=Math.min(y,v.applyMatrix4(mesh.matrixWorld).y)}return y;
}
let low=Infinity,high=-Infinity,approachFrames=0;
for(let i=0;i<capture.walk.frames.length;i++){
 const f=C.sample(c,"walkCapture",i/(capture.walk.frames.length-1));
 assert.ok(f.captured&&!c.sword.visible&&!c.target.rig.root.visible);
 const y=bottom();low=Math.min(low,y);high=Math.max(high,y);
}
assert.ok(low>-.025&&high<.025,"approved walk ground envelope "+low+" "+high);
assert.ok(Math.abs(c.rig.bones.pelvis.position.z-2.939202)<.000001);
for(let i=0;i<156;i++){
 const f=at("swordThrow",i/24);
 if(f.captured){approachFrames++;assert.ok(Math.abs(bottom())<.04,"captured approach foot-ground envelope");}
}
assert.ok(approachFrames>=30,"captured walk is actually used during approach");
console.log("CAPTURED_WALK=PASS",capture.walk.frames.length,"frames, ground range",low,high,"approach samples",approachFrames);
function witness(){
 const r=c.rig,other=c.target.rig;
 return [...c.sword.position.toArray(),...c.sword.quaternion.toArray(),...r.bones.pelvis.position.toArray(),...other.root.position.toArray(),...other.bones.pelvis.position.toArray(),
 ...S.names.flatMap(n=>[...r.bones[n].quaternion.toArray(),...other.bones[n].quaternion.toArray()])];
}
for(const mode of ["rest","walkCapture","sweepFinish","swordThrow"]){
 const frames=Math.ceil(C.duration(mode)*.06),snapshots=[];let prev=null,worst=0,reach=0,feet=0;
 for(let i=0;i<=frames;i++){
  const f=C.sample(c,mode,i/frames),ws=witness(),qs=[...S.names.map(n=>c.rig.bones[n].quaternion.clone()),...S.names.map(n=>c.target.rig.bones[n].quaternion.clone())];
  assert.ok(ws.every(Number.isFinite));assert.ok(f.gripError<(mode==="sweepFinish"?.005:.026),mode+" reachable grip at "+i);if(!f.captured)assert.ok(f.footError<.002,mode+" authored foot at "+i);
  assert.ok(Math.abs(c.sword.localToWorld(V(0,.085,0)).distanceTo(c.sword.localToWorld(V(0,.93,0)))-.845)<1e-7);
  if(prev)qs.forEach((q,k)=>worst=Math.max(worst,q.angleTo(prev[k])*180/Math.PI));
  prev=qs;reach=Math.max(reach,f.gripError);feet=Math.max(feet,f.footError);snapshots.push(ws);
 }
 assert.ok(worst<21,mode+" no single-frame joint flip: "+worst);
 for(let i=frames;i>=0;i-=7){C.sample(c,mode,i/frames);assert.ok(witness().every((x,k)=>Math.abs(x-snapshots[i][k])<1e-7),mode+" reverse seek at "+i);}
 console.log("CINEMATIC_TIMELINE=PASS",mode,"60Hz samples",frames+1,"max joint step",worst.toFixed(2),"max socket residual",reach.toFixed(4),"sole residual",feet.toFixed(6));
}
C.hide(c);assert.equal(c.group.visible,false);assert.equal(c.rig.helper.visible,false);
console.log("CINEMATIC_LAB=PASS full outward sword arc, two handle sockets, two contact transitions, active hold, ground-supported fall, free recovery wrist, throw/retrieve, captured walk and deterministic seek");
