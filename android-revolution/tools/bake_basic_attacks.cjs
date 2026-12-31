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
 overhead:{duration:1.25,target:{y:.88,z:1.11,radius:.14,height:.42},beats:[[0,"Guard"],[.10,"Lift"],[.36,"Drive"],[.50,"Through target"],[.60,"Follow-through"],[.72,"Recover"],[.98,"Guard"]],
 h:[[0,guardH],[.12,[.09,.10,.36]],[.27,[.12,.275,.35]],[.34,[.12,.26,.35]],[.38,[.095,.205,.39]],[.43,[.075,.175,.42]],[.52,[.015,.045,.46]],[.60,[-.045,-.012,.445]],[.68,[.005,-.025,.415]],[.78,[.06,-.03,.425]],[.88,[.06,-.03,.41]],[1,guardH]],
 d:[[0,guardD],[.12,[.10,.97,.20]],[.27,[.02,.79,-.61]],[.34,[.01,.92,-.39]],[.43,[.01,.89,.48]],[.52,[.01,-.09,1]],[.60,[.02,-.34,.94]],[.68,[.35,-.38,.92]],[.78,[.37,.28,.92]],[.88,[.20,.66,.72]],[1,guardD]],
 p:[[0,guardP],[.12,[-.65,-.15,.75]],[.27,[-.58,.58,.60]],[.34,[-.60,.52,.58]],[.43,[-.7,-.30,.55]],[.52,[-.62,-.78,.04]],[.60,[-.62,-.72,-.30]],[.68,[-.75,-.5,-.25]],[.78,[-.55,-.45,.64]],[.88,[-.72,-.4,.39]],[1,guardP]],contactMin:.43,contactMax:.70},
 thrust:{kind:"thrust",duration:1.10,target:{y:.96,z:1.72,radius:.14,height:.36},beats:[[0,"Guard"],[.10,"Chamber"],[.34,"Extend"],[.48,"Contact"],[.57,"Withdraw"],[.83,"Recover"],[.98,"Guard"]],
 h:[[0,guardH],[.08,[.115,.035,.37]],[.16,[.165,.035,.335]],[.22,[.195,.03,.32]],[.30,[.215,.035,.265]],[.34,[.22,.045,.335]],[.38,[.145,.065,.395]],[.40,[.10,.07,.425]],[.49,[.035,.095,.475]],[.55,[.035,.09,.475]],[.64,[.085,.055,.435]],[.78,[.10,.015,.40]],[1,guardH]],
 d:[[0,guardD],[.15,[.025,.68,.73]],[.23,[.03,.44,.90]],[.30,[.035,.25,.97]],[.34,[.02,.095,1]],[.40,[0,.085,1]],[.55,[0,.085,1]],[.64,[.07,.30,.95]],[.78,[.10,.49,.87]],[1,guardD]],
 p:[[0,guardP],[.15,[-.68,.70,.03]],[.30,[-.58,.80,.04]],[.46,[-.33,.94,0]],[.61,[-.33,.94,0]],[.75,[-.55,.84,.05]],[1,guardP]],contactMin:.32,contactMax:.83}
};
cfg.halfthrust={...cfg.thrust,duration:1.10,target:{y:.96,z:1.55,radius:.14,height:.36},secondarySocket:.16,
 h:[[0,[.075,-.025,.30]],[.15,[.16,.035,.28]],[.30,[.215,.045,.24]],[.40,[.075,.07,.32]],[.49,[.035,.095,.325]],[.55,[.035,.09,.325]],[.64,[.085,.055,.32]],[.78,[.10,.015,.32]],[1,[.075,-.025,.30]]],
 d:[[0,[.08,.52,.85]],[.15,[.02,.24,.97]],[.23,[.015,.10,1]],[.30,[0,.055,1]],[.40,[0,.085,1]],[.55,[0,.085,1]],[.64,[.07,.22,.97]],[.78,[.10,.40,.92]],[1,[.08,.52,.85]]],
 p:[[0,[-.50,.68,-.05]],[.15,[-.68,.70,.03]],[.30,[-.58,.80,.04]],[.46,[-.33,.94,0]],[.61,[-.33,.94,0]],[.75,[-.55,.84,.05]],[1,[-.50,.68,-.05]]]};
// Build 40 blade-assisted thrust is retained verbatim. New attacks have independent pose paths.
cfg.overhead={...cfg.overhead,duration:1.30,
 beats:[[0,"Guard"],[.10,"Lift"],[.285,"Anticipate"],[.36,"Drive"],[.50,"Through target"],[.60,"Follow-through"],[.72,"Recover"],[.98,"Guard"]],
 h:[[0,guardH],[.12,[.09,.10,.36]],[.265,[.12,.31,.35]],[.32,[.12,.31,.35]],[.36,[.12,.285,.36]],[.40,[.095,.22,.39]],[.43,[.075,.175,.42]],[.52,[.015,.045,.46]],[.60,[-.045,-.012,.445]],[.68,[.005,-.025,.415]],[.78,[.06,-.03,.425]],[.88,[.06,-.03,.41]],[1,guardH]],
 d:[[0,guardD],[.12,[.10,.97,.20]],[.265,[.02,.79,-.61]],[.32,[.02,.79,-.61]],[.36,[.01,.92,-.39]],[.43,[.01,.89,.48]],[.52,[.01,-.09,1]],[.60,[.02,-.34,.94]],[.68,[.35,-.38,.92]],[.78,[.37,.28,.92]],[.88,[.20,.66,.72]],[1,guardD]]};
cfg.thrust={...cfg.thrust,
 h:[[0,guardH],[.08,[.115,.035,.37]],[.16,[.165,.035,.335]],[.22,[.195,.03,.32]],[.30,[.215,.035,.265]],[.34,[.22,.045,.335]],[.38,[.145,.065,.395]],[.40,[.10,.07,.425]],[.49,[.035,.095,.465]],[.535,[.035,.09,.465]],[.61,[.08,.055,.39]],[.73,[.10,.015,.38]],[1,guardH]],
 d:[[0,guardD],[.15,[.025,.68,.73]],[.23,[.03,.44,.90]],[.30,[.035,.25,.97]],[.34,[.02,.095,1]],[.40,[0,.085,1]],[.535,[0,.085,1]],[.61,[.07,.30,.95]],[.73,[.10,.49,.87]],[1,guardD]]};
// Blade-supported lateral cut: independent trajectory, twist, planted base, and target geometry.
cfg.assistedsweep={kind:"sweep",duration:1.30,target:{y:.82,z:1.16,radius:.14,height:.38},secondarySocket:.23,
 beats:[[0,"Guard"],[.12,"Load left"],[.32,"Drive"],[.48,"Cross target"],[.61,"Finish right"],[.76,"Recover"],[.98,"Guard"]],
 h:[[0,[.075,-.015,.29]],[.15,[.095,.025,.293]],[.28,[.095,.025,.293]],[.38,[.10,.025,.293]],[.50,[.10,.02,.293]],[.61,[.095,.015,.293]],[.70,[.08,.015,.293]],[.84,[.07,-.005,.29]],[1,[.075,-.015,.29]]],
 d:[[0,[-.30,.62,.72]],[.15,[-.41,.22,.88]],[.28,[-.43,.025,.90]],[.38,[-.43,-.025,.90]],[.50,[-.44,-.03,.90]],[.61,[-.41,-.04,.91]],[.70,[-.37,.025,.93]],[.80,[-.35,.50,.79]],[.87,[-.31,.68,.65]],[1,[-.30,.62,.72]]],
 p:[[0,[-.50,.68,-.05]],[.15,[-.30,.94,-.10]],[.28,[-.25,.97,.04]],[.38,[-.25,.97,.04]],[.50,[-.25,.97,.02]],[.61,[-.25,.97,.06]],[.70,[-.25,.97,.02]],[.84,[-.40,.85,-.18]],[1,[-.50,.68,-.05]]],contactMin:.34,contactMax:.67};
for(const name of ["overhead","thrust","halfthrust","assistedsweep"]){
 const c=cfg[name],thrust=c.kind==="thrust",half=name==="halfthrust",sweep=name==="assistedsweep",bladeSupport=half||sweep,data={duration:c.duration,beats:c.beats,target:c.target,compactGrip:bladeSupport?"blade":true,gripSpacing:base.gripSpacing,frames:[],...(c.kind?{kind:c.kind}:{}),...(bladeSupport?{secondarySocket:c.secondarySocket}:{})};
 // Centerline attacks have independent weight transfer and chest poses.
 // Guard contacts and the thrust step use exact two-link leg IK.
 const options={frames:name==="overhead"||sweep?233:197,fullRoll:true,compactGrip:bladeSupport?"blade":true,guardRolls,contactMin:c.contactMin,contactMax:c.contactMax,elbowWeight:name==="overhead"?.82:.18,postureCost:name==="overhead"?300:100,smoothRadius:26,smoothSigma:9,leftSmoothRadius:25,leftSmoothSigma:8,guardEase:23};
 if(thrust||sweep){options.optimizeElbowPlane=true;options.wristCost=120;options.postureCost=160;options.elbowOutwardLimit=.425;options.elbowOutwardCost=2500;options.elbowHeightCost=3500;options.limitElbowHeight=true;options.elbowCeiling=.135;options.bothAuthoredPlanes=false;}
 if(bladeSupport){delete options.guardRolls;options.elbowWeight=.30;options.postureCost=85;options.wristCost=100;options.elbowCeiling=.16;}
 if(sweep){options.stableElbowFilter=true;options.edgeNormal=V(0,1,0);options.wristCost=400;options.postureCost=110;options.elbowCeiling=.15;options.elbowHeightCost=16000;}
 if(name==="overhead"){options.edgeNormal=V(1,0,0).applyAxisAngle(V(0,0,1),-.30);options.authoredPlane=true;options.bothAuthoredPlanes=true;options.limitElbowHeight=true;options.wristCost=78;options.smoothAuthoredElbow=true;options.smoothAuthoredRight=true;options.rightElbowFilterMix=.85;options.leftElbowFilterMix=.55;}
 const rot=(x,y,z)=>Q().setFromEuler(new T.Euler(x,y,z,"YXZ"));
 function plant(side){
  const g=guardFeet[side],deg=Math.PI/180;
  let travel=0,lift=0,roll=0;
  if(side==="R"){
   roll=scalar(name==="overhead"||sweep?[[0,0],[.26,0],[.42,15],[.56,23],[.68,18],[.88,0],[1,0]]:
    [[0,0],[.27,0],[.39,22],[.49,27],[.60,23],[.73,10],[.90,0],[1,0]],phase)*deg;
  }else if(thrust){
   const u=phase<.65?clamp((phase-.205)/.175,0,1):clamp((phase-.65)/.25,0,1);
   const progress=u**3*(10-15*u+6*u*u);
   lift=.075*64*(u*(1-u))**3; travel=.24*(phase<.65?progress:1-progress);
   roll=6*deg*Math.sin(2*Math.PI*u)*Math.sin(Math.PI*u)**2;
  }
  F.poseLeg(side,g,F.footGoal(g,travel,lift,roll,side==="L"&&thrust));
 }
 let phase=0;
 const guides=side=>{
  const k=side==="R"?1:-1,g=V(k*.33,-.06,.21);
  if(name==="overhead"&&side==="L")return [[0,g],[.13,[-.34,-.035,.16]],[.24,[-.34,.055,.18]],[.30,[-.34,.018,.23]],[.36,[-.34,-.035,.27]],[.43,[-.30,-.105,.29]],[.55,[-.30,-.13,.20]],[.69,[-.33,-.13,.16]],[.85,[-.30,-.12,.13]],[1,g]];
  if(sweep)return side==="L"?[[0,[-.30,.01,.22]],[.27,[-.34,-.07,.18]],[.45,[-.28,-.10,.25]],[.60,[-.18,-.08,.26]],[.72,[-.20,-.05,.20]],[.88,[-.31,-.03,.22]],[1,[-.30,.01,.22]]]:[[0,[.32,-.08,.18]],[.27,[.33,-.14,.16]],[.43,[.30,-.12,.25]],[.60,[.23,-.08,.29]],[.72,[.25,-.12,.25]],[.88,[.31,-.10,.20]],[1,[.32,-.08,.18]]];
  if(thrust&&side==="L")return [[0,g],[.15,[-.35,-.14,.15]],[.30,[-.37,-.14,.19]],[.50,[-.30,-.13,.22]],[.61,[-.30,-.10,.20]],[.78,[-.32,-.12,.12]],[1,g]];
  return name==="overhead"?[[0,g],[.13,[k*.35,.00,.17]],[.27,[k*.37,.085,.16]],[.34,[k*.37,.095,.18]],[.45,[k*.34,.045,.23]],[.57,[k*.32,-.08,.16]],[.69,[k*.32,-.12,.12]],[.84,[k*.33,-.10,.12]],[1,g]]:
   [[0,g],[.15,[k*.33,-.13,.09]],[.30,[k*.32,-.13,.10]],[.50,[k*.30,-.13,.22]],[.61,[k*.30,-.10,.20]],[.78,[k*.32,-.12,.12]],[1,g]];
 };
 options.elbowGuide=side=>curve(guides(side),phase);
 const untunedWeight=1-options.elbowWeight;
 function sampleBody(t){
  phase=t;options.authoredPlane=!bladeSupport&&t>0&&t<1;options.optimizeElbowPlane=thrust||sweep;S.sampleClip(r,base,0);
  const settle=smooth(clamp(t/.13,0,1))*smooth(clamp((1-t)/.13,0,1));
  options.planeBlend=bladeSupport?1:settle;options.elbowFilterWeight=settle;options.elbowWeight=1-untunedWeight*settle; const chamber=smooth(clamp(t/.13,0,1))*smooth(clamp((.41-t)/.12,0,1));
  options.rightElbowWeight=name==="overhead"?1-(.35+.57*smooth(clamp((t-.45)/.10,0,1)))*settle:half?options.elbowWeight*(1-.80*chamber):options.elbowWeight+.10*chamber;
  if(thrust)options.elbowWeight+=(half?.34:.44)*chamber;
  const w=smooth(clamp(t/.12,0,1))*smooth(clamp((1-t)/.12,0,1));
  if(options.edgeNormal)options.edgeWeight=(sweep?100:450)*smooth(clamp((t-.35)/.10,0,1))*smooth(clamp((.60-t)/.05,0,1));
  const motion=curve(sweep?[[0,[0,0,0]],[.27,[-.025,-.018,-.035]],[.38,[0,-.035,.035]],[.52,[.035,-.045,.105]],[.64,[.035,-.045,.12]],[.82,[.01,-.018,.055]],[1,[0,0,0]]]:name==="overhead"?[[0,[0,0,0]],[.27,[0,-.012,-.042]],[.33,[0,-.018,-.005]],[.45,[0,-.046,.12]],[.56,[0,-.058,.145]],[.70,[0,-.032,.075]],[1,[0,0,0]]]:name==="thrust"?[[0,[0,0,0]],[.27,[0,-.024,-.08]],[.34,[0,-.036,.055]],[.42,[0,-.058,.205]],[.49,[0,-.065,.275]],[.535,[0,-.065,.265]],[.65,[0,-.046,.145]],[.77,[0,-.024,.05]],[1,[0,0,0]]]:
   [[0,[0,0,0]],[.27,[0,-.024,-.08]],[.34,[0,-.036,.055]],[.42,[0,-.058,.205]],[.49,[0,-.065,.275]],[.56,[0,-.065,.265]],[.65,[0,-.046,.16]],[.79,[0,-.024,.055]],[1,[0,0,0]]],t);
  B.pelvis.position.copy(guardRoot).add(motion);
  B.pelvis.quaternion.copy(guardHip).slerp(rot(.05,sweep?scalar([[0,0],[.26,-.54],[.38,-.22],[.55,.46],[.67,.65],[.86,.20],[1,0]],t):0,0),.60*w);
  const pitch=curve(sweep?[[0,[0,0,0]],[.28,[-.05,0,0]],[.45,[.12,0,0]],[.60,[.16,0,0]],[.80,[.06,0,0]],[1,[0,0,0]]]:name==="overhead"?[[0,[0,0,0]],[.27,[-.12,0,0]],[.33,[-.055,0,0]],[.43,[.34,0,0]],[.55,[.29,0,0]],[.68,[.18,0,0]],[1,[0,0,0]]]:name==="thrust"?[[0,[0,0,0]],[.27,[-.12,0,0]],[.38,[.24,0,0]],[.49,[.335,0,0]],[.535,[.30,0,0]],[.65,[.09,0,0]],[.77,[.03,0,0]],[1,[0,0,0]]]:[[0,[0,0,0]],[.27,[-.12,0,0]],[.38,[.24,0,0]],[.49,[.29,0,0]],[.57,[.28,0,0]],[.70,[.12,0,0]],[1,[0,0,0]]],t).x;
  const yaw=scalar(sweep?[[0,0],[.27,-.70],[.38,-.33],[.51,.82],[.65,1.42],[.80,.80],[1,0]]:thrust?(half?[[0,0],[.15,.09],[.29,.18],[.40,.04],[.49,0],[.65,0],[1,0]]:[[0,0],[.15,.09],[.29,.23],[.40,.05],[.49,0],[.65,0],[1,0]]):[[0,0],[.24,.14],[.34,.11],[.43,-.055],[.56,-.14],[.70,-.05],[1,0]],t);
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
  const span=(sweep?.045:thrust?.035:.028)*Math.min(1,t/.06,(1-t)/.06);
  for(let i=-4;i<=4;i++){const w=Math.exp(-.5*(i/2)**2);out.addScaledVector(curve(keys,t+i*span/4),w);weight+=w;}
  return out.divideScalar(weight);
 }
 function weapon(t){
  sampleBody(t);
  const h=B.spine.localToWorld(weaponCurve(c.h,t)),blade=weaponCurve(c.d,t).normalize(),palm=weaponCurve(c.p,t);
  if(name==="overhead"){
   const angle=-.30*smooth(clamp(t/.19,0,1))*smooth(clamp((.79-t)/.20,0,1));
   blade.applyAxisAngle(V(0,0,1),angle);palm.applyAxisAngle(V(0,0,1),angle);
  }
  if(sweep){const chest=B.spine.getWorldQuaternion(Q());blade.applyQuaternion(chest);palm.applyQuaternion(chest);}
  palm.addScaledVector(blade,-palm.dot(blade)).normalize();
  return {h,blade,palm};
 }
 bake({T,S,r,data,sampleBody,weapon,options});
 const global=name==="overhead"?"OverheadClip":sweep?"AssistedSweepClip":half?"HalfThrustClip":"ThrustClip",out="/* Original baked "+name+" lab clip. */\n(function(r,d){if(typeof module===\"object\"&&module.exports)module.exports=d;else r."+global+"=d})(globalThis,"+JSON.stringify(data)+");\n",file=path.join(root,name+"_clip.js");
 if(process.argv.includes("--check")){if(fs.readFileSync(file,"utf8")!==out)throw Error(name+" bake differs");console.log(name.toUpperCase()+"_BAKE=PASS")}else fs.writeFileSync(file,out);
}
