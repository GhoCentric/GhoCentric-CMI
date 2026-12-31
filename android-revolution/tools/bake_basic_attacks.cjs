// Original lab attacks on the same baked, two-socket skeleton as the accepted diagonal.
const fs=require("node:fs"),path=require("node:path"),root=path.join(__dirname,"../app/src/main/assets/");
const T=require(root+"vendor/three.min.js"),S=require(root+"skeletal_lab.js")(T,require(root+"swordplay.js")(T),require(root+"skeletal_clips.js")),base=require(root+"twohand_clip.js"),bake=require("./coupled_grip_baker.cjs");
const V=(...x)=>new T.Vector3(...x),Q=()=>new T.Quaternion(),clamp=T.MathUtils.clamp,smooth=x=>x*x*(3-2*x);
const r=S.create(new T.Scene()),B=r.bones;
S.extendGrip(r,true);S.setHand(r,"R");S.sampleClip(r,base,0);
const guardH=V(.055,-.035,.36),guardQ=B.handR.getWorldQuaternion(Q()),guardD=V(.12,.82,.56).normalize(),guardP=V(0,0,1).applyQuaternion(guardQ),guardChest=B.spine.getWorldQuaternion(Q()),guardHead=B.head.getWorldQuaternion(Q());
const guardRoot=B.pelvis.position.clone(),guardHip=B.pelvis.quaternion.clone();
const guardFeet=Object.fromEntries(["R","L"].map(side=>[side,{p:B["foot"+side].getWorldPosition(V()),q:B["foot"+side].getWorldQuaternion(Q()),kneePole:B["knee"+side].getWorldPosition(V()).sub(B["thigh"+side].getWorldPosition(V())),elbow:B.spine.worldToLocal(B["elbow"+side].getWorldPosition(V()))}]));
guardP.addScaledVector(guardD,-guardP.dot(guardD)).normalize();
const leftPalm=V(0,0,1).applyQuaternion(B.handL.getWorldQuaternion(Q()));
leftPalm.addScaledVector(guardD,-leftPalm.dot(guardD)).normalize();
const guardRolls={R:0,L:Math.atan2(guardD.dot(guardP.clone().cross(leftPalm)),guardP.dot(leftPalm))};
const F=require("./pose_foundation.cjs")(T,S,r),{curve,scalar}=F;
const cfg={
 overhead:{duration:1.40,target:{y:.88,z:1.11,radius:.14,height:.42},beats:[[0,"Guard"],[.10,"Lift"],[.36,"Drive"],[.50,"Through target"],[.60,"Follow-through"],[.72,"Recover"],[.98,"Guard"]],
 h:[[0,guardH],[.12,[.09,.10,.36]],[.27,[.10,.285,.35]],[.34,[.10,.315,.35]],[.43,[.07,.24,.42]],[.52,[.065,.045,.46]],[.60,[.035,-.012,.445]],[.68,[.035,-.015,.44]],[.78,[.055,-.06,.42]],[.88,[.06,-.04,.39]],[1,guardH]],
 d:[[0,guardD],[.12,[.10,.97,.20]],[.27,[.02,.79,-.61]],[.34,[.01,.92,-.39]],[.43,[.01,.89,.48]],[.52,[.01,-.09,1]],[.60,[.02,-.34,.94]],[.68,[.15,-.38,.92]],[.78,[.27,.28,.92]],[.88,[.22,.66,.72]],[1,guardD]],
 p:[[0,guardP],[.12,[-.65,-.15,.75]],[.27,[-.58,.58,.60]],[.34,[-.60,.52,.58]],[.43,[-.7,-.30,.55]],[.52,[-.62,-.78,.04]],[.60,[-.62,-.72,-.30]],[.68,[-.75,-.5,-.25]],[.78,[-.55,-.45,.64]],[.88,[-.72,-.4,.39]],[1,guardP]],contactMin:.43,contactMax:.70},
 thrust:{kind:"thrust",duration:1.20,target:{y:.96,z:1.72,radius:.14,height:.36},beats:[[0,"Guard"],[.10,"Chamber"],[.34,"Extend"],[.48,"Contact"],[.57,"Withdraw"],[.83,"Recover"],[.98,"Guard"]],
 h:[[0,guardH],[.15,[.105,.015,.34]],[.30,[.15,.035,.30]],[.40,[.075,.07,.445]],[.49,[.035,.095,.475]],[.55,[.035,.09,.475]],[.64,[.085,.055,.435]],[.78,[.10,.015,.40]],[1,guardH]],
 d:[[0,guardD],[.15,[.015,.80,.60]],[.30,[.015,.77,.64]],[.40,[0,.085,1]],[.55,[0,.085,1]],[.64,[.07,.30,.95]],[.78,[.10,.49,.87]],[1,guardD]],
 p:[[0,guardP],[.15,[-.68,.70,.03]],[.30,[-.58,.80,.04]],[.46,[-.33,.94,0]],[.61,[-.33,.94,0]],[.75,[-.55,.84,.05]],[1,guardP]],contactMin:.32,contactMax:.83}
};
for(const name of ["overhead","thrust"]){
 const c=cfg[name],data={duration:c.duration,beats:c.beats,target:c.target,compactGrip:true,gripSpacing:base.gripSpacing,frames:[],...(c.kind?{kind:c.kind}:{})};
 // Centerline attacks have independent weight transfer and chest poses.
 // Guard contacts and the thrust step use exact two-link leg IK.
 const options={frames:name==="overhead"?233:197,fullRoll:true,compactGrip:true,guardRolls,contactMin:c.contactMin,contactMax:c.contactMax,elbowWeight:name==="overhead"?.82:.18,postureCost:name==="overhead"?300:100,smoothRadius:26,smoothSigma:9,leftSmoothRadius:25,leftSmoothSigma:8,guardEase:23};
 if(name==="overhead"){options.edgeNormal=V(1,0,0);options.authoredPlane=true;options.bothAuthoredPlanes=true;options.limitElbowHeight=true;options.wristCost=66;options.smoothAuthoredElbow=true;}
 const rot=(x,y,z)=>Q().setFromEuler(new T.Euler(x,y,z,"YXZ"));
 function plant(side){
  const g=guardFeet[side],deg=Math.PI/180;
  let travel=0,lift=0,roll=0;
  if(side==="R"){
   roll=scalar(name==="overhead"?[[0,0],[.26,0],[.42,15],[.56,23],[.68,18],[.88,0],[1,0]]:
    [[0,0],[.27,0],[.39,22],[.49,27],[.60,23],[.73,10],[.90,0],[1,0]],phase)*deg;
  }else if(name==="thrust"){
   const u=phase<.65?clamp((phase-.205)/.175,0,1):clamp((phase-.65)/.25,0,1);
   const progress=u**3*(10-15*u+6*u*u);
   lift=.075*64*(u*(1-u))**3; travel=.24*(phase<.65?progress:1-progress);
   roll=6*deg*Math.sin(2*Math.PI*u)*Math.sin(Math.PI*u)**2;
  }
  F.poseLeg(side,g,F.footGoal(g,travel,lift,roll,side==="L"&&name==="thrust"));
 }
 let phase=0;
 const guides=side=>{
  const k=side==="R"?1:-1,g=V(k*.33,-.06,.21);
  if(name==="overhead"&&side==="L")return [[0,g],[.13,[-.34,-.035,.16]],[.25,[-.34,.075,.16]],[.34,[-.35,.09,.18]],[.45,[-.33,-.015,.24]],[.55,[-.33,-.09,.20]],[.69,[-.33,-.13,.16]],[.85,[-.30,-.12,.13]],[1,g]];
  if(name==="thrust"&&side==="L")return [[0,g],[.15,[-.35,-.14,.15]],[.30,[-.37,-.14,.19]],[.50,[-.30,-.13,.22]],[.61,[-.30,-.10,.20]],[.78,[-.32,-.12,.12]],[1,g]];
  return name==="overhead"?[[0,g],[.13,[k*.35,.00,.17]],[.27,[k*.37,.085,.16]],[.34,[k*.37,.095,.18]],[.45,[k*.34,.045,.23]],[.57,[k*.32,-.08,.16]],[.69,[k*.32,-.12,.12]],[.84,[k*.33,-.10,.12]],[1,g]]:
   [[0,g],[.15,[k*.33,-.13,.09]],[.30,[k*.32,-.13,.10]],[.50,[k*.30,-.13,.22]],[.61,[k*.30,-.10,.20]],[.78,[k*.32,-.12,.12]],[1,g]];
 };
 options.elbowGuide=side=>curve(guides(side),phase);
 const untunedWeight=1-options.elbowWeight;
 function sampleBody(t){
  phase=t;options.authoredPlane=name==="overhead"&&t>0&&t<1;S.sampleClip(r,base,0);
  const settle=smooth(clamp(t/.13,0,1))*smooth(clamp((1-t)/.13,0,1));
  options.elbowFilterWeight=settle;options.elbowWeight=1-untunedWeight*settle; const chamber=smooth(clamp(t/.13,0,1))*smooth(clamp((.41-t)/.12,0,1));
  options.rightElbowWeight=name==="overhead"?1-(.35+.57*smooth(clamp((t-.45)/.10,0,1)))*settle:options.elbowWeight+.26*chamber;
  if(name==="thrust")options.elbowWeight+=.34*chamber;
  const w=smooth(clamp(t/.12,0,1))*smooth(clamp((1-t)/.12,0,1));
  if(options.edgeNormal)options.edgeWeight=450*smooth(clamp((t-.35)/.10,0,1))*smooth(clamp((.60-t)/.05,0,1));
  const motion=curve(name==="overhead"?[[0,[0,0,0]],[.24,[0,-.012,-.042]],[.33,[0,-.018,.025]],[.45,[0,-.046,.12]],[.56,[0,-.058,.145]],[.70,[0,-.032,.075]],[1,[0,0,0]]]:
   [[0,[0,0,0]],[.27,[0,-.024,-.08]],[.34,[0,-.036,.055]],[.42,[0,-.058,.205]],[.49,[0,-.065,.275]],[.56,[0,-.065,.265]],[.65,[0,-.046,.16]],[.79,[0,-.024,.055]],[1,[0,0,0]]],t);
  B.pelvis.position.copy(guardRoot).add(motion);
  B.pelvis.quaternion.copy(guardHip).slerp(rot(.05,0,0),.60*w);
  const pitch=curve(name==="overhead"?[[0,[0,0,0]],[.24,[-.12,0,0]],[.33,[.08,0,0]],[.43,[.34,0,0]],[.55,[.29,0,0]],[.68,[.18,0,0]],[1,[0,0,0]]]:[[0,[0,0,0]],[.27,[-.12,0,0]],[.38,[.24,0,0]],[.49,[.29,0,0]],[.57,[.28,0,0]],[.70,[.12,0,0]],[1,[0,0,0]]],t).x;
  const yaw=name==="thrust"?curve([[0,[0,0,0]],[.15,[.06,0,0]],[.29,[.16,0,0]],[.40,[.03,0,0]],[.49,[0,0,0]],[.65,[0,0,0]],[1,[0,0,0]]],t).x:0;
  const chest=guardChest.clone().slerp(rot(pitch,yaw,0),w*.85);
  r.root.updateMatrixWorld(true);
  B.spine.quaternion.copy(B.pelvis.getWorldQuaternion(Q()).invert().multiply(chest));
  B.head.quaternion.copy(chest.clone().invert().multiply(guardHead.clone().slerp(rot(0,0,0),w*.8)));
  r.root.updateMatrixWorld(true);
  plant("R");plant("L");r.root.updateMatrixWorld(true);
 }
 function weaponCurve(keys,t){
  if(t===0||t===1)return curve(keys,t);
  const out=V(0,0,0);let weight=0;
  const span=.017*Math.min(1,t/.06,(1-t)/.06);
  for(let i=-4;i<=4;i++){const w=Math.exp(-.5*(i/2)**2);out.addScaledVector(curve(keys,t+i*span/4),w);weight+=w;}
  return out.divideScalar(weight);
 }
 function weapon(t){
  sampleBody(t);
  const h=B.spine.localToWorld(weaponCurve(c.h,t)),blade=weaponCurve(c.d,t).normalize(),palm=weaponCurve(c.p,t);
  palm.addScaledVector(blade,-palm.dot(blade)).normalize();
  return {h,blade,palm};
 }
 bake({T,S,r,data,sampleBody,weapon,options});
 const global=name==="overhead"?"OverheadClip":"ThrustClip",out="/* Original baked "+name+" lab clip. */\n(function(r,d){if(typeof module===\"object\"&&module.exports)module.exports=d;else r."+global+"=d})(globalThis,"+JSON.stringify(data)+");\n",file=path.join(root,name+"_clip.js");
 if(process.argv.includes("--check")){if(fs.readFileSync(file,"utf8")!==out)throw Error(name+" bake differs");console.log(name.toUpperCase()+"_BAKE=PASS")}else fs.writeFileSync(file,out);
}
