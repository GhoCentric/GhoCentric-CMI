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

// The exact approved video was independently sampled and compared with
// this implementation; the golden includes both rigs, sword, and visible effects.
const approvedScene=new T.Scene(),approvedC=C.create(approvedScene),approved=[];
assert.equal(C.duration("sweepFinish"),2650);
for(let i=0;i<=636;i++){
 C.sample(approvedC,"sweepFinish",i/636,true);approvedScene.updateMatrixWorld(true);
 const q=approvedC;
 const visible=[q.sword,q.target.marker,q.target.wound,q.target.stain,q.marker,...q.target.particles,...(q.sliceMark?[q.sliceMark]:[])];
 const effects=visible.filter(o=>o.visible).map(o=>[...o.matrixWorld.elements,o.material?.color?.getHex?.()??0,o.geometry?.drawRange.count??0]);
 const pose=[...q.sword.matrixWorld.elements,...[q.rig,q.target.rig].flatMap(r=>S.names.flatMap(n=>r.bones[n].matrixWorld.elements))];
 approved.push([...pose,...effects.flat()].map(v=>Number.isFinite(v)?Math.round(v*1e6):String(v)));
}
assert.equal(require("node:crypto").createHash("sha256").update(JSON.stringify(approved)).digest("hex"),"b0e40cfe9e7aec77603bd1d75121cc58f6660e3803027903433f49afc2c18430");
console.log("APPROVED_SWEEP50_PREVIEW=PASS",approved.length);
const initial=at("sweepFinish",0);
function actualClock(poseTime){
 let lo=0,hi=2.65;
 for(let i=0;i<42;i++){const mid=(lo+hi)/2;if(at("sweepFinish",mid).poseClock<poseTime)lo=mid;else hi=mid;}
 return hi;
}
const events={first:actualClock(initial.firstClock),entry:actualClock(initial.entryClock),exit:actualClock(initial.exitClock),pull:actualClock(2.16),hold:actualClock(1.60)};
assert.ok(events.first>.32&&events.first<.34&&events.entry>.71&&events.entry<.73&&Math.abs(events.exit-1.4)<1e-8);
at("sweepFinish",0);
const h0=c.sword.position.clone(),p0=c.sword.localToWorld(V(0,-.15,0)),tip0=c.sword.localToWorld(V(0,.93,0)),q0=c.sword.quaternion.clone();
assert.ok(h0.x>.20&&h0.x<.32&&h0.y<.85&&tip0.z<h0.z-.80&&p0.z>h0.z+.12,"approved side carry");
assert.ok(Math.abs(tip0.x-h0.x)<.15);
at("sweepFinish",.055);assert.ok(h0.distanceTo(c.sword.position)<.001,"brief stationary start");
const draw=at("sweepFinish",.20),drawH=c.sword.position.clone();
assert.ok(drawH.x<h0.x-.20&&drawH.z>h0.z+.30,"hilt leads whole-sword travel");
const armReach=side=>c.rig.bones["arm"+side].getWorldPosition(V()).distanceTo(c.rig.bones["hand"+side].getWorldPosition(V()));
const finish=at("sweepFinish",.51),finishH=c.sword.position.clone(),finishBody=c.rig.bones.pelvis.position.clone(),finishTip=c.sword.localToWorld(V(0,.93,0));
assert.ok(finishH.x<-.45&&finishH.y<.80&&axis().z>.93,"low left finish, tip forward");
assert.ok(armReach("L")>.40&&armReach("R")>.46);
assert.ok(c.sword.localToWorld(V(0,-.15,0)).distanceTo(p0)>.70&&finishTip.distanceTo(tip0)>1.7);
assert.ok(Math.abs(finish.torsoYaw-draw.torsoYaw)>1.4&&Math.abs(finish.localYaw-draw.localYaw)<.08);
at("sweepFinish",.83);assert.ok(c.sword.position.z>finishH.z+.35&&c.sword.position.y>finishH.y+.20&&c.sword.localToWorld(V(0,.93,0)).y>finishTip.y+.40,"rising lunge");
assert.ok(c.rig.bones.pelvis.position.z>finishBody.z+.25,"weight shifts forward");
const slot=()=>c.target.rig.bones.head.localToWorld(V(0,.028,.138));
const depth=()=>c.sword.localToWorld(V(0,.93,0)).sub(slot()).dot(axis());
const align=()=>{
 const a=axis(),width=V(1,0,0).applyQuaternion(c.target.rig.bones.head.getWorldQuaternion(new T.Quaternion()));
 width.addScaledVector(a,-width.dot(a)).normalize();
 const d=slot().sub(c.sword.position);d.addScaledVector(a,-d.dot(a));
 return {lateral:d.length(),flat:Math.abs(width.dot(V(1,0,0).applyQuaternion(c.sword.quaternion)))};
};
let f=at("sweepFinish",events.first-.0001);assert.equal(f.outcome,null);assert.ok(!torsoHit());assert.equal(c.sliceMark.visible,false);
const preCut=c.target.rig.bones.spine.getWorldPosition(V());
f=at("sweepFinish",events.first+.0001);assert.equal(f.outcome,"Wounded");assert.ok(torsoHit());assert.equal(c.sliceMark.visible,true);
assert.ok(c.target.rig.bones.spine.getWorldPosition(V()).distanceTo(preCut)<.002);
at("sweepFinish",events.first+.075);assert.ok(c.target.rig.bones.spine.getWorldPosition(V()).distanceTo(preCut)>.012);
assert.equal(c.target.wound.visible,false);
assert.equal(c.sliceMark.parent,c.target.rig.bones.spine);
assert.equal(c.sliceMark.geometry.drawRange.count,240);
at("sweepFinish",events.first+.025);assert.ok(c.sliceMark.geometry.drawRange.count>0&&c.sliceMark.geometry.drawRange.count<240);
at("sweepFinish",events.first+.080);assert.equal(c.sliceMark.geometry.drawRange.count,240);
const positions=c.sliceMark.geometry.attributes.position;
assert.equal(positions.count,82);assert.ok([...positions.array].every(Number.isFinite));
assert.ok(positions.getX(80)-positions.getX(0)>.33,"full torso-spanning mark");
let cutSamples=0,minK=1,holdSamples=0,maxGrip=0,maxFlat=0,maxLateral=0,maxPull=0,maxPullAngle=0,anchor=null,worst240=0,previous=null;
for(let i=0;i<=636;i++){
 const t=2.65*i/636;f=at("sweepFinish",t);
 const residual=Math.max(socket("L").distanceTo(c.sword.localToWorld(V(0,-.055,0))),socket("R").distanceTo(c.sword.localToWorld(V(0,f.bladeGrip,0))));
 assert.ok(residual<.005&&f.gripError<.005);maxGrip=Math.max(maxGrip,residual);
 const hit=torsoHit();
 if(hit){cutSamples++;minK=Math.min(minK,hit.k);assert.ok(t>.32&&t<.41,"distal passing contact only");}
 const blade=[...c.sword.localToWorld(V(0,.085,0)).toArray(),...c.sword.localToWorld(V(0,.93,0)).toArray()];
 for(const [bone,center,size] of [["spine",[0,.012,0],[.21,.20,.155]],["head",[0,.04,0],[.13,.17,.15]]]){
  const shape={bone,region:bone,center:V(...center),size:V(...size),inv:c.rig.bones[bone].matrixWorld.clone().invert()};
  assert.ok(!H.hitAt([shape],{blade:[blade,blade]},0),"attacker proxy clear");
 }
 if(f.poseClock>=1.31&&f.poseClock<=2.44){
  const g=align();maxFlat=Math.max(maxFlat,1-g.flat);maxLateral=Math.max(maxLateral,g.lateral);
  assert.ok(g.flat>.999&&g.lateral<1e-6,"visor line and broad face alignment");
 }
 if(f.holding){assert.ok(Math.abs(depth()-.21)<1e-6,"moving embedded hold");holdSamples++;}
 if(f.poseClock>2.16&&f.poseClock<2.44){
  if(!anchor)anchor={h:c.sword.position.clone(),axis:axis(),q:c.sword.quaternion.clone()};
  const d=c.sword.position.clone().sub(anchor.h);maxPull=Math.max(maxPull,d.addScaledVector(anchor.axis,-d.dot(anchor.axis)).length());
  maxPullAngle=Math.max(maxPullAngle,c.sword.quaternion.angleTo(anchor.q));
 }
 const qs=[...S.names.map(n=>c.rig.bones[n].quaternion.clone()),...S.names.map(n=>c.target.rig.bones[n].quaternion.clone())];
 if(previous)qs.forEach((q,k)=>worst240=Math.max(worst240,q.angleTo(previous[k])*180/Math.PI));
 previous=qs;
}
assert.ok(cutSamples>=15&&minK>.80&&minK<.96,"passing slice near tip");
assert.ok(holdSamples>=60&&maxPull<1e-8&&maxPullAngle<1e-6,"full straight, rotation-free extraction");
assert.ok(worst240<10,"fast but continuous joint motion "+worst240);
at("sweepFinish",events.entry-.0001);const pre=c.target.rig.bones.head.getWorldPosition(V()),preQ=c.target.rig.bones.head.getWorldQuaternion(new T.Quaternion());
assert.ok(Math.abs(depth())<.001,"entry meets visor plane");
f=at("sweepFinish",events.entry+.0001);assert.equal(f.region,"visor");assert.ok(Math.abs(depth())<.001);
assert.ok(c.target.rig.bones.head.getWorldPosition(V()).distanceTo(pre)<.002);
at("sweepFinish",events.entry+.10);assert.ok(c.target.rig.bones.head.getWorldPosition(V()).distanceTo(pre)>.02);
assert.ok(preQ.angleTo(c.target.rig.bones.head.getWorldQuaternion(new T.Quaternion()))>.10);
at("sweepFinish",events.pull);const anchorH=c.sword.position.clone(),anchorQ=c.sword.quaternion.clone(),anchorAxis=axis(),before=c.target.rig.bones.pelvis.getWorldPosition(V());
assert.ok(Math.abs(depth()-.21)<1e-6);
f=at("sweepFinish",events.exit-.000001);assert.equal(f.outcome,"Wounded");assert.ok(Math.abs(depth()+.04)<1e-6);
assert.ok(c.sword.position.distanceTo(anchorH.clone().addScaledVector(anchorAxis,-.25))<1e-6);
assert.ok(c.sword.quaternion.angleTo(anchorQ)<1e-6);
assert.ok(c.target.rig.bones.pelvis.getWorldPosition(V()).distanceTo(before)<1e-6);
f=at("sweepFinish",events.exit+.0001);assert.equal(f.outcome,"Fatal");assert.ok(c.target.rig.bones.pelvis.getWorldPosition(V()).distanceTo(before)<.002);
at("sweepFinish",events.exit+1/60);assert.ok(c.target.rig.bones.pelvis.getWorldPosition(V()).y<before.y);
at("sweepFinish",events.exit+.30);assert.ok(c.target.rig.bones.pelvis.getWorldPosition(V()).y<before.y-.16);
f=at("sweepFinish",2.65);assert.equal(f.outcome,"Fatal");assert.ok(c.target.rig.bones.spine.getWorldPosition(V()).y<.32);
assert.ok(c.sword.position.distanceTo(h0)<1e-6&&c.sword.quaternion.angleTo(q0)<1e-6,"approved return to side carry");
assert.ok(Math.abs(c.sword.children[0].scale.y-.17)<1e-8);
assert.equal(c.sliceMark.geometry.drawRange.count,240);
console.log("SWEEP50_CONTACTS=PASS",events,{cutSamples,minK,holdSamples,maxGrip,maxFlat,maxLateral,maxPull,maxPullAngle,worst240});
at("swordThrow",.58);assert.equal(c.sliceMark.visible,false,"sweep mark does not leak into throw");assert.ok(Math.abs(c.sword.children[0].scale.y-.17)<1e-8,"throw handle restored");assert.ok(socket("R").distanceTo(c.sword.localToWorld(V(0,.423,0)))<.005,"original blade grip socket");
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
for(const [mode,begin,end] of [["sweepFinish",events.exit,2.65],["swordThrow",1.27,2.10]]){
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
 // Faster approved animation covers more angle per 60Hz frame; the
 // 240Hz bound above separately guards against abrupt discontinuity.
 assert.ok(worst<(mode==="sweepFinish"?34:21),mode+" no single-frame joint flip: "+worst);
 for(let i=frames;i>=0;i-=7){C.sample(c,mode,i/frames);assert.ok(witness().every((x,k)=>Math.abs(x-snapshots[i][k])<1e-7),mode+" reverse seek at "+i);}
 console.log("CINEMATIC_TIMELINE=PASS",mode,"60Hz samples",frames+1,"max joint step",worst.toFixed(2),"max socket residual",reach.toFixed(4),"sole residual",feet.toFixed(6));
}
C.hide(c);assert.equal(c.group.visible,false);assert.equal(c.rig.helper.visible,false);
console.log("CINEMATIC_LAB=PASS approved polish pose/effect parity, paired grip, passing slice, flat visor alignment, straight extraction, supported fall, preserved throw/retrieve and walk, deterministic seek");
