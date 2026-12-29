const assert=require("node:assert/strict"),T=require("../app/src/main/assets/vendor/three.min.js");
const Motion=require("../app/src/main/assets/swordplay.js")(T),data=require("../app/src/main/assets/skeletal_clips.js"),S=require("../app/src/main/assets/skeletal_lab.js")(T,Motion,data);
const stage=new T.Scene(),r=S.create(stage),B=r.bones,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const point=(name)=>B[name].getWorldPosition(V()),snap=()=>S.names.flatMap(n=>[...B[n].position.toArray(),...B[n].quaternion.toArray()]);
assert.equal(r.skeleton.bones.length,15);assert.equal(r.sword.parent,B.handR);
assert.deepEqual(data.names,S.names);
// Preserve every accepted pelvis/spine/head/leg track exactly, including
// the previous slash body shift. Only six arm bone channels may differ.
const digest=clip=>require("node:crypto").createHash("sha256").update(JSON.stringify(clip.frames.map(a=>[...a.slice(0,15),...a.slice(39)]))).digest("hex");
assert.equal(digest(data.clips.idle),"287dbaad728aa6daa019974ae9af29c192cf636b4d7fdcc7fa2b8554b7c4dadf");
assert.equal(digest(data.clips.step),"ac6bd190ea81d23cc109888a14662a42d8c3f1ba0be10c0786e122cecad11e8e");
assert.equal(digest(data.clips.slash),"97a5b7e97016033e462b37719ed2d196998c5e1ea46fd9257738db16b13129d2");
const gripQ=r.sword.quaternion.clone(),gripP=r.sword.position.clone();
let worstPlant=0,worstSwing=0,minGround=Infinity,maxJointSpeed=0,maxBladeSpeed=0,samples=0,closest=Infinity,closestT=0;
const left=V(-.135,.075,.120),right=V(.135,.075,-.145),target=V(0,1.1,1.12);
for(const mode of S.modes){
 const duration=S.duration(mode)/1000;
 let prev=null,prevTip=null,prevHilt=null,prevAxis=null,sweep=0,tipTravel=0,hiltTravel=0,contactPush=0,flatFraction=0,offMin=180,offMax=0,armMin=180,prevMid=null,peakKnee=0,peakWrist=0,driveSpeed=0,recoverySpeed=0,contactSamples=0,contactStart=null,contactEnd=null;
 for(let i=0;i<=720;i++){
  const u=i/720;S.sample(r,mode,u);samples++;
  for(const n of S.names){assert.ok(B[n].isBone);assert.ok(Math.abs(B[n].quaternion.length()-1)<1e-6);assert.ok(point(n).toArray().every(Number.isFinite));}
  for(const s of ["L","R"]){
   for(const [a,b,len] of [["arm","elbow",.285],["elbow","hand",.29],["thigh","knee",.337],["knee","foot",.337]])assert.ok(Math.abs(point(a+s).distanceTo(point(b+s))-len)<1e-6,"fixed bone length");
   const knee=point("knee"+s),ankle=point("foot"+s),hip=point("thigh"+s);
   peakKnee=Math.max(peakKnee,(Math.PI-hip.clone().sub(knee).angleTo(ankle.clone().sub(knee)))*180/Math.PI);
   const p=ankle;minGround=Math.min(minGround,p.y-.075);
   assert.ok(p.y>=.07475,"foot penetrates floor");
   const boot=B["foot"+s].children.find(x=>x.isMesh&&x.scale.x>.1);assert.ok(boot);
   for(const x of [-.5,.5])for(const z of [-.5,.5]){const ground=boot.localToWorld(V(x,-.5,z));assert.ok(ground.y>=-.00025,"sole penetrates floor");}
   if(mode!=="step"||s==="L"&&u<=.16||s==="R"&&u<=.53){
     const error=p.distanceTo(s==="L"?left:right);worstPlant=Math.max(worstPlant,error);assert.ok(error<.00025,"planted ankle drift");
   }
   if(mode==="step"&&(s==="L"&&u>=.44||s==="R"&&u>=.88)){
    const error=p.distanceTo((s==="L"?left:right).clone().add(V(0,0,.22)));worstPlant=Math.max(worstPlant,error);assert.ok(error<.00025,"landed ankle drift");
   }
  }
  const hilt=r.sword.getWorldPosition(V()),tip=r.sword.localToWorld(V(0,.93,0)),axis=tip.clone().sub(hilt).normalize();
  assert.ok(Math.abs(hilt.distanceTo(tip)-.93)<1e-6);
  const wrist=point("handR"),elbow=point("elbowR");
  const palm=V(0,0,1).applyQuaternion(B.handR.getWorldQuaternion(new T.Quaternion()));
  peakWrist=Math.max(peakWrist,palm.angleTo(wrist.clone().sub(elbow))*180/Math.PI);
  assert.ok(Math.abs(hilt.distanceTo(wrist)-.055)<1e-6,"hilt attached to palm");
  assert.ok(r.sword.quaternion.angleTo(gripQ)<1e-7&&r.sword.position.distanceTo(gripP)<1e-7,"constant weapon grip");
  const elbowAngle=s=>point("arm"+s).sub(point("elbow"+s)).angleTo(point("hand"+s).sub(point("elbow"+s)))*180/Math.PI;
  const free=elbowAngle("L");offMin=Math.min(offMin,free);offMax=Math.max(offMax,free);armMin=Math.min(armMin,elbowAngle("R"));
  const mid=r.sword.localToWorld(V(0,.55,0));
  assert.ok(B.handL.quaternion.angleTo(new T.Quaternion())<.07,"offhand relaxed alignment");
  assert.ok(B.pelvis.position.y>=.67&&B.pelvis.position.y<=.716,"upright pelvis height");
  if(mode==="slash"){
    const distance=Motion.bladeDistance(target,hilt,axis);if(distance<closest){closest=distance;closestT=u}
    if(distance<.13){
     assert.ok(u>=data.clips.slash.contact[0]&&u<=data.clips.slash.contact[1],"unintended target pass");
     if(contactEnd!==null)assert.ok(u-contactEnd<2/720,"one continuous contact window");
     contactStart??=u;contactEnd=u;contactSamples++;
     if(prevHilt)contactPush=Math.max(contactPush,Math.abs(hilt.clone().sub(prevHilt).normalize().dot(axis)));
     if(prevMid){
       const flat=V(0,0,1).applyQuaternion(r.sword.getWorldQuaternion(new T.Quaternion()));
       flatFraction=Math.max(flatFraction,Math.abs(mid.clone().sub(prevMid).normalize().dot(flat)));
     }
    }
    // Coarse clearance proxy; not a mesh collision guarantee.
    for(const [p,min] of [[point("head"),.25],[point("spine").lerp(point("head"),.35),.23],[point("pelvis"),.26],[point("handL"),.15],[point("elbowL"),.15]]){
     const start=hilt.clone().addScaledVector(axis,.145),seg=tip.clone().sub(start);
     const near=start.clone().addScaledVector(seg,T.MathUtils.clamp(p.clone().sub(start).dot(seg)/seg.lengthSq(),0,1));
     assert.ok(p.distanceTo(near)>min,"blade clearance from body centers");
    }
    if(prevTip&&u>=.32&&u<=.66){
      sweep+=axis.angleTo(prevAxis);tipTravel+=tip.distanceTo(prevTip);hiltTravel+=hilt.distanceTo(prevHilt);
    }
    if(prevTip){const speed=tip.distanceTo(prevTip)/(duration/720);if(u>=.32&&u<=.58)driveSpeed=Math.max(driveSpeed,speed);if(u>=.66)recoverySpeed=Math.max(recoverySpeed,speed);}

  }
  const current=S.names.map(n=>B[n].quaternion.clone());
  if(prev){for(let k=0;k<current.length;k++)maxJointSpeed=Math.max(maxJointSpeed,prev[k].angleTo(current[k])/(duration/720));maxBladeSpeed=Math.max(maxBladeSpeed,tip.distanceTo(prevTip)/(duration/720));}
  prev=current;prevTip=tip;prevHilt=hilt;prevAxis=axis;prevMid=mid;
  if(i%90===0){const a=snap();S.sample(r,mode,1-u);S.sample(r,mode,u);assert.deepEqual(snap(),a,"deterministic seek");}
  if(mode==="step")worstSwing=Math.max(worstSwing,point("footL").y-.075,point("footR").y-.075);
 }
 assert.ok(peakKnee<{idle:38,step:67,slash:50}[mode],"excessive knee bend "+mode+" "+peakKnee);
 assert.ok(peakWrist<13,"wrist alignment "+mode+" "+peakWrist);
 assert.ok(offMin>95&&offMax<150,"free arm not held in tight bend");
 assert.ok(armMin>42,"weapon elbow not folded shut");
 if(mode==="slash"){
  assert.ok(contactSamples>5&&contactEnd-contactStart<.04,"one short contact");
  assert.ok(driveSpeed>1.2*recoverySpeed,"cut must be faster than return");
  assert.ok(sweep>Math.PI*.8,"large, uninterrupted blade arc");
  assert.ok(tipTravel>2.6*hiltTravel,"blade tip must sweep farther than the fist");
  assert.ok(contactPush<.27,"contact motion must be transverse, not a forward punch");
  assert.ok(flatFraction<.16,"blade must present its edge during contact "+flatFraction);
  assert.ok(offMax-offMin>20,"free arm responds to movement");
  S.sample(r,"slash",.25);
  const loadTip=r.sword.localToWorld(V(0,.93,0));
  assert.ok(loadTip.x>.95&&loadTip.z<-.35,"readable side backswing");
  assert.ok(point("handR").y<point("armR").y,"no raised throwing wrist");
  S.sample(r,"slash",.66);
  const followTip=r.sword.localToWorld(V(0,.93,0));
  assert.ok(followTip.x<-.85&&followTip.z>.35&&followTip.y<1.35,"distinct opposite-side finish");
  console.log("CUT_ARC=PASS",JSON.stringify({sweepDegrees:sweep*180/Math.PI,tipTravel,hiltTravel,contactAxisFraction:contactPush,bladeFlatMotionFraction:flatFraction,contactStart,contactEnd}));
 }
 console.log("STANCE",mode,"peak knee flexion",peakKnee.toFixed(2),"peak wrist deviation",peakWrist.toFixed(2),"offhand elbow range",offMin.toFixed(2),offMax.toFixed(2));
}
S.sample(r,"idle",0);const guard=snap();S.sample(r,"idle",1);assert.deepEqual(snap(),guard,"idle seam");
// Accepted guard and comparison cut stay byte-for-byte identical; only step arms change.
assert.equal(require("node:crypto").createHash("sha256").update(JSON.stringify(data.clips.idle)).digest("hex"),"1cf016301540230032d89748a5ac4c3cc3ead1d07b8923af118348871ade3773");
assert.equal(require("node:crypto").createHash("sha256").update(JSON.stringify(data.clips.slash)).digest("hex"),"94a6d4fbd7f945539793130efa6ee06c8040aead38004670380e424d895b2c83");
S.sample(r,"slash",0);const previousGuard=snap();S.sample(r,"slash",1);assert.deepEqual(snap(),previousGuard,"previous cut seam");
assert.notDeepEqual(previousGuard,guard,"new guard differs from the prior comparison cut");
S.sample(r,"idle",0);
for(const side of ["L","R"]){
 const elbow=B.spine.worldToLocal(point("elbow"+side)),hand=B.spine.worldToLocal(point("hand"+side));
 assert.ok(Math.abs(elbow.x)>.25&&Math.abs(elbow.x)<.34&&elbow.y<-.10,"elbow down and clear of torso");
 assert.ok(hand.y<-.33&&Math.abs(hand.x)>.26,"hand below belt and beside body");
}
assert.ok(B.spine.worldToLocal(point("handR")).z>.16,"sword hand comfortably forward");
S.sample(r,"step",0);assert.deepEqual(snap(),guard,"step opening");
const handZ=side=>B.spine.worldToLocal(point("hand"+side)).z;
const openingZ=[handZ("L"),handZ("R")],openingArms=S.names.filter(n=>/^(arm|elbow|hand)/.test(n)).map(n=>B[n].quaternion.clone());
S.sample(r,"step",.36);const leftBack=handZ("L"),rightFront=handZ("R");
S.sample(r,"step",.72);const leftFront=handZ("L"),rightBack=handZ("R");
assert.ok(leftBack<openingZ[0]-.08&&leftFront>openingZ[0]+.08,"free arm swings fore and aft");
assert.ok(rightFront>openingZ[1]+.025&&rightBack<openingZ[1]-.025,"loaded arm counter-swings");
assert.ok(leftFront-leftBack>2*(rightFront-rightBack),"loaded arm has smaller swing");
S.sample(r,"step",1);assert.ok(Math.abs(B.pelvis.position.z-.215)<1e-6);
S.names.filter(n=>/^(arm|elbow|hand)/.test(n)).forEach((n,i)=>assert.ok(B[n].quaternion.angleTo(openingArms[i])<1e-6,"step ends in guard arm pose"));

assert.ok(worstSwing>=.055&&worstSwing<=.065);assert.ok(closest<.04);assert.ok(maxJointSpeed<12,"joint angular velocity "+maxJointSpeed);
assert.ok(maxBladeSpeed<15,"blade velocity "+maxBladeSpeed);
S.debug(r,true);assert.ok(r.helper.visible&&r.joints.every(x=>x.visible));S.debug(r,false);assert.ok(!r.helper.visible&&r.joints.every(x=>!x.visible));
console.log("SKELETAL_LAB=PASS",samples,"samples; plant drift",worstPlant.toFixed(6),"lowest ankle offset",minGround.toFixed(6),"step lift",worstSwing.toFixed(4),"closest target",closest.toFixed(4),"at",closestT.toFixed(4),"max angular speed",maxJointSpeed.toFixed(2),"rad/s; max blade speed",maxBladeSpeed.toFixed(2));
