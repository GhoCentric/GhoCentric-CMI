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

// Build 49 uses the exact approved side-carry preview through the held pose.
// Independently sampled pose witness covers every joint, pelvis and sword.
const approved=[];
for(let i=0;i<=216;i++){
 at("sweepFinish",i/100);const r=c.rig;
 approved.push([...c.sword.position.toArray(),...c.sword.quaternion.toArray(),...r.bones.pelvis.position.toArray(),...S.names.flatMap(n=>r.bones[n].quaternion.toArray())].map(v=>Math.round(v*1e6)));
}
assert.equal(require("node:crypto").createHash("sha256").update(JSON.stringify(approved)).digest("hex"),"d0c4dd7c40687dca88cf679e2a2d27776dcd2c27eac55ba8e1578df18f71cfe2");
const initial=at("sweepFinish",0),events={first:initial.firstClock,entry:initial.entryClock,exit:initial.exitClock};
const h0=c.sword.position.clone(),p0=c.sword.localToWorld(V(0,-.15,0)),tip0=c.sword.localToWorld(V(0,.93,0));
assert.ok(h0.x>.20&&h0.x<.32&&h0.y<.85&&tip0.z<h0.z-.80&&p0.z>h0.z+.12,"side carry with forward pommel and trailing blade");
assert.ok(Math.abs(tip0.x-h0.x)<.15,"blade alongside right hip");
at("sweepFinish",.18);assert.ok(h0.distanceTo(c.sword.position)<.001,"stationary start");
const draw=at("sweepFinish",.48),drawH=c.sword.position.clone();
assert.ok(drawH.x<h0.x-.20&&drawH.z>h0.z+.30,"hilt draw and outward travel");
const armReach=side=>c.rig.bones["arm"+side].getWorldPosition(V()).distanceTo(c.rig.bones["hand"+side].getWorldPosition(V()));
const finish=at("sweepFinish",1.01),finishH=c.sword.position.clone();
assert.ok(finishH.x<-.45&&finishH.y<.80&&axis().z>.93,"low left finish with tip already forward");
assert.ok(armReach("L")>.40&&armReach("R")>.46,"both arms retain extension");
assert.ok(c.sword.localToWorld(V(0,-.15,0)).distanceTo(p0)>.70);
assert.ok(c.sword.localToWorld(V(0,.93,0)).distanceTo(tip0)>1.7);
assert.ok(Math.abs(finish.torsoYaw-draw.torsoYaw)>1.4&&Math.abs(finish.localYaw-draw.localYaw)<.08,"chest drives world arc");
const finishBody=c.rig.bones.pelvis.position.clone(),finishTip=c.sword.localToWorld(V(0,.93,0));
at("sweepFinish",1.54);assert.ok(c.sword.position.z>finishH.z+.40&&c.sword.position.y>finishH.y+.20&&c.sword.localToWorld(V(0,.93,0)).y>finishTip.y+.40,"direct rising lunge");
assert.ok(c.rig.bones.pelvis.position.z>finishBody.z+.25,"body shifts forward");
const highHit=()=>{
 const b=c.target.rig.bones.head,shape={bone:"head",region:"lower helmet",center:V(0,-.07,0),size:V(.13,.10,.15),inv:b.matrixWorld.clone().invert()};
 const blade=[...c.sword.localToWorld(V(0,.085,0)).toArray(),...c.sword.localToWorld(V(0,.93,0)).toArray()];
 return H.hitAt([shape],{blade:[blade,blade]},0);
};
assert.ok(events.first>.60&&events.first<.80&&events.entry>1.30&&events.entry<1.54&&events.exit>2.16&&events.exit<2.64);
let f=at("sweepFinish",events.first-.0001);assert.equal(f.outcome,null);assert.ok(!torsoHit());
const preCut=c.target.rig.bones.spine.getWorldPosition(V());
f=at("sweepFinish",events.first+.0001);assert.equal(f.outcome,"Wounded");assert.ok(torsoHit());
assert.ok(c.target.rig.bones.spine.getWorldPosition(V()).distanceTo(preCut)<.002,"first contact continuous");
at("sweepFinish",events.first+.13);assert.ok(c.target.rig.bones.spine.getWorldPosition(V()).distanceTo(preCut)>.012,"cut reaction");
let cutSamples=0,minK=1;
for(let i=0;i<=450;i++){
 const t=i/120;f=at("sweepFinish",t);
 assert.ok(socket("L").distanceTo(c.sword.localToWorld(V(0,-.055,0)))<.005,"hilt grip");
 assert.ok(socket("R").distanceTo(c.sword.localToWorld(V(0,f.bladeGrip,0)))<.005,"blade grip");
 assert.ok(f.gripError<.005);
 if(t<1.11){const hit=torsoHit();if(hit){cutSamples++;minK=Math.min(minK,hit.k);assert.ok(t>.60&&t<.95,"passing slice only");}}
 if(t<events.entry-.0001)assert.ok(!highHit(),"no premature high contact");
 const blade=[...c.sword.localToWorld(V(0,.085,0)).toArray(),...c.sword.localToWorld(V(0,.93,0)).toArray()];
 for(const [bone,center,size] of [["spine",[0,.012,0],[.21,.20,.155]],["head",[0,.04,0],[.13,.17,.15]]]){
  const shape={bone,region:bone,center:V(...center),size:V(...size),inv:c.rig.bones[bone].matrixWorld.clone().invert()};
  assert.ok(!H.hitAt([shape],{blade:[blade,blade]},0),"attacker proxy clear");
 }
}
assert.ok(cutSamples>=3&&minK>.80&&minK<.96,"distal passing contact");
f=at("sweepFinish",events.entry-.0001);assert.ok(!highHit());
const pre=c.target.rig.bones.head.getWorldPosition(V()),preQ=c.target.rig.bones.head.getWorldQuaternion(new T.Quaternion());
f=at("sweepFinish",events.entry+.0001);assert.ok(highHit(),"second contact enters lower helmet proxy");assert.equal(f.region,"lower helmet");
assert.ok(c.target.rig.bones.head.getWorldPosition(V()).distanceTo(pre)<.002,"entry continuous");
at("sweepFinish",events.entry+.10);
assert.ok(c.target.rig.bones.head.getWorldPosition(V()).distanceTo(pre)>.02,"dedicated entry recoil");
assert.ok(preQ.angleTo(c.target.rig.bones.head.getWorldQuaternion(new T.Quaternion()))>.10,"head reacts to second contact");
const heldTarget=c.target.rig.bones.head.getWorldPosition(V());
let moving=0,holdSamples=0;
for(let t=1.60;t<2.16;t+=1/60){
 const f=at("sweepFinish",t);assert.ok(f.holding&&highHit(),"continuous held high contact at "+t);
 moving=Math.max(moving,c.target.rig.bones.head.getWorldPosition(V()).distanceTo(heldTarget));holdSamples++;
}
assert.ok(holdSamples>=33&&moving>.005,"half-second moving hold");
const exit=events.exit;
f=at("sweepFinish",exit-.0001);assert.equal(f.outcome,"Wounded");assert.ok(highHit());
const before=c.target.rig.bones.pelvis.getWorldPosition(V());
f=at("sweepFinish",exit+.0001);assert.equal(f.outcome,"Fatal");assert.ok(!highHit(),"blade clears at collapse event");
const after=c.target.rig.bones.pelvis.getWorldPosition(V());
assert.ok(before.distanceTo(after)<.002,"continuous collapse begins at clearance");
at("sweepFinish",exit+1/60);assert.ok(c.target.rig.bones.pelvis.getWorldPosition(V()).y<before.y,"next frame loses support");
at("sweepFinish",exit+.30);assert.ok(c.target.rig.bones.pelvis.getWorldPosition(V()).y<before.y-.16,"knees buckle before the fall");
f=at("sweepFinish",3.75);assert.equal(f.outcome,"Fatal");assert.ok(c.target.rig.bones.spine.getWorldPosition(V()).y<.32);
assert.ok(c.sword.position.distanceTo(h0)<1e-6&&axis().z<-.90,"return to approved side-carry opening");
assert.ok(Math.abs(c.sword.children[0].scale.y-.17)<1e-8,"approved short handle");
console.log("SWEEP49_CONTACTS=PASS",events,"hold samples",holdSamples,"slice samples",cutSamples,"distal fraction",minK);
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
console.log("CINEMATIC_LAB=PASS approved side-carry pose parity, blade and hilt sockets, two contact transitions, active hold, ground-supported fall, free recovery wrist, throw/retrieve, captured walk and deterministic seek");
