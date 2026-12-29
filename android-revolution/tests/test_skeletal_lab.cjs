const assert=require("node:assert/strict"),T=require("../app/src/main/assets/vendor/three.min.js");
const Motion=require("../app/src/main/assets/swordplay.js")(T),data=require("../app/src/main/assets/skeletal_clips.js"),S=require("../app/src/main/assets/skeletal_lab.js")(T,Motion,data);
const stage=new T.Scene(),r=S.create(stage),B=r.bones,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const point=(name)=>B[name].getWorldPosition(V()),snap=()=>S.names.flatMap(n=>[...B[n].position.toArray(),...B[n].quaternion.toArray()]);
assert.equal(r.skeleton.bones.length,15);assert.equal(r.sword.parent,B.handR);
assert.deepEqual(data.names,S.names);
let worstPlant=0,worstSwing=0,minGround=Infinity,maxJointSpeed=0,maxBladeSpeed=0,samples=0,closest=Infinity,closestT=0;
const left=V(-.15,.075,.17),right=V(.15,.075,-.18),target=V(0,1.1,1.12);
for(const mode of S.modes){
 const duration=S.duration(mode)/1000;
 let prev=null,prevTip=null;
 for(let i=0;i<=720;i++){
  const u=i/720;S.sample(r,mode,u);samples++;
  for(const n of S.names){assert.ok(B[n].isBone);assert.ok(Math.abs(B[n].quaternion.length()-1)<1e-6);assert.ok(point(n).toArray().every(Number.isFinite));}
  for(const s of ["L","R"]){
   for(const [a,b,len] of [["arm","elbow",.285],["elbow","hand",.29],["thigh","knee",.337],["knee","foot",.337]])assert.ok(Math.abs(point(a+s).distanceTo(point(b+s))-len)<1e-6,"fixed bone length");
   const p=point("foot"+s);minGround=Math.min(minGround,p.y-.075);
   assert.ok(p.y>=.07475,"foot penetrates floor");
   const boot=B["foot"+s].children.find(x=>x.isMesh&&x.scale.x>.1);assert.ok(boot);
   for(const x of [-.5,.5])for(const z of [-.5,.5]){const ground=boot.localToWorld(V(x,-.5,z));assert.ok(ground.y>=-.00025,"sole penetrates floor");}
   if(mode!=="step"||s==="L"&&u<=.10||s==="R"&&u<=.51){
     const error=p.distanceTo(s==="L"?left:right);worstPlant=Math.max(worstPlant,error);assert.ok(error<.00025,"planted ankle drift");
   }
   if(mode==="step"&&(s==="L"&&u>=.47||s==="R"&&u>=.88)){
    const error=p.distanceTo((s==="L"?left:right).clone().add(V(0,0,.3)));worstPlant=Math.max(worstPlant,error);assert.ok(error<.00025,"landed ankle drift");
   }
  }
  const hilt=r.sword.getWorldPosition(V()),tip=r.sword.localToWorld(V(0,.93,0)),axis=tip.clone().sub(hilt).normalize();
  assert.ok(Math.abs(hilt.distanceTo(tip)-.93)<1e-6);
  if(mode==="slash"){
    const distance=Motion.bladeDistance(target,hilt,axis);if(distance<closest){closest=distance;closestT=u}
    if(distance<.13)assert.ok(u>=.47&&u<=.49,"unintended target pass");
  }
  const current=S.names.map(n=>B[n].quaternion.clone());
  if(prev){for(let k=0;k<current.length;k++)maxJointSpeed=Math.max(maxJointSpeed,prev[k].angleTo(current[k])/(duration/720));maxBladeSpeed=Math.max(maxBladeSpeed,tip.distanceTo(prevTip)/(duration/720));}
  prev=current;prevTip=tip;
  if(i%90===0){const a=snap();S.sample(r,mode,1-u);S.sample(r,mode,u);assert.deepEqual(snap(),a,"deterministic seek");}
  if(mode==="step")worstSwing=Math.max(worstSwing,point("footL").y-.075,point("footR").y-.075);
 }
}
S.sample(r,"idle",0);const guard=snap();S.sample(r,"idle",1);assert.deepEqual(snap(),guard,"idle seam");
S.sample(r,"slash",0);assert.deepEqual(snap(),guard,"same opening guard");
S.sample(r,"slash",1);assert.deepEqual(snap(),guard,"same closing guard");
S.sample(r,"step",0);assert.deepEqual(snap(),guard,"step opening");
S.sample(r,"step",1);assert.ok(Math.abs(B.pelvis.position.z-.3)<1e-6);
assert.ok(worstSwing>=.10&&worstSwing<=.116);assert.ok(closest<.04);assert.ok(maxJointSpeed<24,"joint angular velocity "+maxJointSpeed);
assert.ok(maxBladeSpeed<15,"blade velocity "+maxBladeSpeed);
S.debug(r,true);assert.ok(r.helper.visible&&r.joints.every(x=>x.visible));S.debug(r,false);assert.ok(!r.helper.visible&&r.joints.every(x=>!x.visible));
console.log("SKELETAL_LAB=PASS",samples,"samples; plant drift",worstPlant.toFixed(6),"lowest ankle offset",minGround.toFixed(6),"step lift",worstSwing.toFixed(4),"closest target",closest.toFixed(4),"at",closestT.toFixed(4),"max angular speed",maxJointSpeed.toFixed(2),"rad/s; max blade speed",maxBladeSpeed.toFixed(2));
