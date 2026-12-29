const assert=require("node:assert/strict"),T=require("../app/src/main/assets/vendor/three.min.js");
const Motion=require("../app/src/main/assets/swordplay.js")(T),data=require("../app/src/main/assets/skeletal_clips.js"),S=require("../app/src/main/assets/skeletal_lab.js")(T,Motion,data);
const stage=new T.Scene(),r=S.create(stage),B=r.bones,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const point=(name)=>B[name].getWorldPosition(V()),snap=()=>S.names.flatMap(n=>[...B[n].position.toArray(),...B[n].quaternion.toArray()]);
assert.equal(r.skeleton.bones.length,15);assert.equal(r.sword.parent,B.handR);
assert.deepEqual(data.names,S.names);
// The user accepted the guard and step, so lock the complete previous baked clips.
const digest=clip=>require("node:crypto").createHash("sha256").update(JSON.stringify(clip)).digest("hex");
assert.equal(digest(data.clips.idle),"620819783dfe864a26ef764e104490254c859156d9de5c095cc0bfa2b9a3a970");
assert.equal(digest(data.clips.step),"c05b4d6d65c3d721f97264b0136983c90576343593a4003b4f2cdec88c2d7460");
let worstPlant=0,worstSwing=0,minGround=Infinity,maxJointSpeed=0,maxBladeSpeed=0,samples=0,closest=Infinity,closestT=0;
const left=V(-.135,.075,.120),right=V(.135,.075,-.145),target=V(0,1.1,1.12);
for(const mode of S.modes){
 const duration=S.duration(mode)/1000;
 let prev=null,prevTip=null,prevHilt=null,prevAxis=null,sweep=0,tipTravel=0,hiltTravel=0,contactPush=0,peakKnee=0,peakWrist=0,driveSpeed=0,recoverySpeed=0,contactSamples=0,contactStart=null,contactEnd=null;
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
  assert.ok(B.handL.quaternion.angleTo(new T.Quaternion())<.07,"offhand relaxed alignment");
  assert.ok(B.pelvis.position.y>=.67&&B.pelvis.position.y<=.716,"upright pelvis height");
  if(mode==="slash"){
    const distance=Motion.bladeDistance(target,hilt,axis);if(distance<closest){closest=distance;closestT=u}
    if(distance<.13){
     assert.ok(u>=data.clips.slash.contact[0]&&u<=data.clips.slash.contact[1],"unintended target pass");
     if(contactEnd!==null)assert.ok(u-contactEnd<2/720,"one continuous contact window");
     contactStart??=u;contactEnd=u;contactSamples++;
     if(prevHilt)contactPush=Math.max(contactPush,Math.abs(hilt.clone().sub(prevHilt).normalize().dot(axis)));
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
  prev=current;prevTip=tip;prevHilt=hilt;prevAxis=axis;
  if(i%90===0){const a=snap();S.sample(r,mode,1-u);S.sample(r,mode,u);assert.deepEqual(snap(),a,"deterministic seek");}
  if(mode==="step")worstSwing=Math.max(worstSwing,point("footL").y-.075,point("footR").y-.075);
 }
 assert.ok(peakKnee<{idle:38,step:67,slash:50}[mode],"excessive knee bend "+mode+" "+peakKnee);
 assert.ok(peakWrist<65,"wrist angle "+mode+" "+peakWrist);
 if(mode==="slash"){
  assert.ok(contactSamples>5&&contactEnd-contactStart<.04,"one short contact");
  assert.ok(driveSpeed>1.2*recoverySpeed,"cut must be faster than return");
  assert.ok(sweep>Math.PI*1.15,"large, uninterrupted blade arc");
  assert.ok(tipTravel>3*hiltTravel,"blade tip must sweep farther than the fist");
  assert.ok(contactPush<.25,"contact motion must be transverse, not a forward punch");
  S.sample(r,"slash",.23);
  const loadTip=r.sword.localToWorld(V(0,.93,0));
  assert.ok(loadTip.z<-.5&&loadTip.y>1.85,"visible high backswing");
  assert.ok(point("handR").y-point("armR").y>.14,"raised load silhouette");
  S.sample(r,"slash",.66);
  const followTip=r.sword.localToWorld(V(0,.93,0));
  assert.ok(followTip.x<-.9&&followTip.y<.55,"distinct low cross-body finish");
  console.log("CUT_ARC=PASS",JSON.stringify({sweepDegrees:sweep*180/Math.PI,tipTravel,hiltTravel,contactAxisFraction:contactPush,contactStart,contactEnd}));
 }
 console.log("STANCE",mode,"peak knee flexion",peakKnee.toFixed(2),"peak wrist deviation",peakWrist.toFixed(2));
}
S.sample(r,"idle",0);const guard=snap();S.sample(r,"idle",1);assert.deepEqual(snap(),guard,"idle seam");
S.sample(r,"slash",0);assert.deepEqual(snap(),guard,"same opening guard");
S.sample(r,"slash",1);assert.deepEqual(snap(),guard,"same closing guard");
S.sample(r,"step",0);assert.deepEqual(snap(),guard,"step opening");
S.sample(r,"step",1);assert.ok(Math.abs(B.pelvis.position.z-.215)<1e-6);
assert.ok(worstSwing>=.055&&worstSwing<=.065);assert.ok(closest<.04);assert.ok(maxJointSpeed<24,"joint angular velocity "+maxJointSpeed);
assert.ok(maxBladeSpeed<15,"blade velocity "+maxBladeSpeed);
S.debug(r,true);assert.ok(r.helper.visible&&r.joints.every(x=>x.visible));S.debug(r,false);assert.ok(!r.helper.visible&&r.joints.every(x=>!x.visible));
console.log("SKELETAL_LAB=PASS",samples,"samples; plant drift",worstPlant.toFixed(6),"lowest ankle offset",minGround.toFixed(6),"step lift",worstSwing.toFixed(4),"closest target",closest.toFixed(4),"at",closestT.toFixed(4),"max angular speed",maxJointSpeed.toFixed(2),"rad/s; max blade speed",maxBladeSpeed.toFixed(2));
