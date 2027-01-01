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
 overhead:{duration:1.30,target:{y:.88,z:1.11,radius:.14,height:.42},
 p:[[0,guardP],[.12,[-.65,-.15,.75]],[.27,[-.58,.58,.60]],[.34,[-.60,.52,.58]],[.43,[-.7,-.30,.55]],[.52,[-.62,-.78,.04]],[.60,[-.62,-.72,-.30]],[.68,[-.75,-.5,-.25]],[.78,[-.55,-.45,.64]],[.88,[-.72,-.4,.39]],[1,guardP]],contactMin:.43,contactMax:.70},
 thrust:{kind:"thrust",duration:1.10,target:{y:.96,z:1.72,radius:.14,height:.36},
 beats:[[0,"Guard"],[.10,"Chamber"],[.34,"Extend"],[.48,"Contact"],[.57,"Withdraw"],[.83,"Recover"],[.98,"Guard"]],
 h:[[0,guardH],[.08,[.115,.035,.37]],[.16,[.165,.035,.335]],[.22,[.195,.03,.32]],[.30,[.215,.035,.265]],[.34,[.22,.045,.335]],[.38,[.145,.065,.395]],[.40,[.10,.07,.425]],[.49,[.035,.095,.465]],[.535,[.035,.09,.465]],[.61,[.08,.055,.39]],[.73,[.10,.015,.38]],[1,guardH]],
 d:[[0,guardD],[.15,[.025,.68,.73]],[.23,[.03,.44,.90]],[.30,[.035,.25,.97]],[.34,[.02,.095,1]],[.40,[0,.085,1]],[.535,[0,.085,1]],[.61,[.07,.30,.95]],[.73,[.10,.49,.87]],[1,guardD]],
 p:[[0,guardP],[.15,[-.68,.70,.03]],[.30,[-.58,.80,.04]],[.46,[-.33,.94,0]],[.61,[-.33,.94,0]],[.75,[-.55,.84,.05]],[1,guardP]],contactMin:.32,contactMax:.83},
 halfthrust:{kind:"thrust",duration:1.10,target:{y:.89,z:1.43,radius:.14,height:.36},secondarySocket:.28,contactMin:.30,contactMax:.72,
 p:[[0,[-.50,.68,-.05]],[.15,[-.68,.70,.03]],[.30,[-.58,.80,.04]],[.46,[-.33,.94,0]],[.61,[-.33,.94,0]],[.75,[-.55,.84,.05]],[1,[-.50,.68,-.05]]]},
 assistedsweep:{kind:"sweep",duration:1.30,target:{y:.82,z:1.19,radius:.14,height:.38},secondarySocket:.23,
 p:[[0,[-.50,.68,-.05]],[.15,[-.30,.94,-.10]],[.28,[-.25,.97,.04]],[.38,[-.25,.97,.04]],[.50,[-.25,.97,.02]],[.61,[-.25,.97,.06]],[.70,[-.25,.97,.02]],[.84,[-.40,.85,-.18]],[1,[-.50,.68,-.05]]],contactMin:.34,contactMax:.70}
};
// Pose-first authoring: the same named blocks drive the stepped preview and full bake.
const blocks=require("./attack_pose_blocks.cjs")({guardH,guardD});
for(const [name,keys] of Object.entries(blocks)){
 const key=i=>keys.map(k=>[k[0],k[i]]);
 cfg[name]={...cfg[name],h:key(2),d:key(3),body:key(4),chest:key(5),beats:keys.map(k=>k.slice(0,2)),blocks:keys.map(k=>k[0])};
}
const blockDir=process.argv.find(x=>x.startsWith("--blocks="))?.slice(9),only=process.argv.find(x=>x.startsWith("--only="))?.slice(7);
if(only&&!["overhead","thrust","halfthrust","assistedsweep"].includes(only)||(only||blockDir)&&process.argv.includes("--check"))throw Error("Invalid clip selection");
if(blockDir)fs.mkdirSync(blockDir,{recursive:true});
for(const name of ["overhead","thrust","halfthrust","assistedsweep"]){
 if(only&&name!==only)continue;
 const c=cfg[name],thrust=c.kind==="thrust",half=name==="halfthrust",sweep=name==="assistedsweep",bladeSupport=half||sweep,data={duration:c.duration,beats:c.beats,target:c.target,compactGrip:bladeSupport?"blade":true,gripSpacing:base.gripSpacing,frames:[],...(c.kind?{kind:c.kind}:{}),...(bladeSupport?{secondarySocket:c.secondarySocket}:{})};
 // Centerline attacks have independent weight transfer and chest poses.
 // Guard contacts and the thrust step use exact two-link leg IK.
 const options={frames:name==="overhead"||sweep?233:197,fullRoll:true,compactGrip:bladeSupport?"blade":true,guardRolls,contactMin:c.contactMin,contactMax:c.contactMax,elbowWeight:name==="overhead"?.82:.18,postureCost:name==="overhead"?300:100,smoothRadius:26,smoothSigma:9,leftSmoothRadius:25,leftSmoothSigma:8,guardEase:23};
 if(thrust||sweep){options.optimizeElbowPlane=true;options.wristCost=120;options.postureCost=160;options.elbowOutwardLimit=.425;options.elbowOutwardCost=2500;options.elbowHeightCost=3500;options.limitElbowHeight=true;options.elbowCeiling=.135;options.bothAuthoredPlanes=false;}
 if(bladeSupport){delete options.guardRolls;options.elbowWeight=.30;options.postureCost=85;options.wristCost=100;options.elbowCeiling=.16;}
 if(sweep||half){options.stableElbowFilter=true;options.stableElbowMix=1;options.stableRadius=half?38:34;options.stableSigma=half?13:11;if(sweep){options.edgeNormal=V(0,1,0);options.solidStopLead=.025;options.smoothRadius=27;options.smoothSigma=9;options.leftSmoothRadius=34;options.leftSmoothSigma=11;options.leftElbowRadius=36;options.leftElbowSigma=12;}options.wristCost=450;options.postureCost=110;options.elbowCeiling=.15;options.elbowHeightCost=16000;}
 if(name==="overhead"){options.edgeNormal=V(1,0,0).applyAxisAngle(V(0,0,1),-.30);options.authoredPlane=true;options.bothAuthoredPlanes=true;options.limitElbowHeight=true;options.wristCost=225;options.smoothAuthoredElbow=true;options.smoothAuthoredRight=true;options.rightElbowFilterMix=.65;options.leftElbowFilterMix=.45;}
 const rot=(x,y,z)=>Q().setFromEuler(new T.Euler(x,y,z,"YXZ"));
 function plant(side){
  const g=guardFeet[side],deg=Math.PI/180;
  let travel=0,lift=0,roll=0;
  if(side==="R"){
   roll=scalar(name==="overhead"||sweep?[[0,0],[.26,0],[.42,15],[.56,name==="overhead"?25:19],[.68,18],[.88,0],[1,0]]:
    [[0,0],[.27,0],[.39,22],[.49,27],[.60,23],[.73,10],[.90,0],[1,0]],phase)*deg;
  }else if(sweep){
   roll=scalar([[0,0],[.28,0],[.46,12],[.58,20],[.68,18],[.85,0],[1,0]],phase)*deg;
  }else if(thrust){
   const u=phase<.65?clamp((phase-(half?.16:.205))/(half?.20:.175),0,1):clamp((phase-.65)/.25,0,1);
   const progress=u**3*(10-15*u+6*u*u);
   lift=(half?.052:.075)*64*(u*(1-u))**3; travel=(half?.18:.24)*(phase<.65?progress:1-progress);
   roll=6*deg*Math.sin(2*Math.PI*u)*Math.sin(Math.PI*u)**2;
  }
  const yaw=sweep?scalar([[0,0],[.26,.10],[.39,-.08],[.55,side==="R"?-.25:-.35],[.66,side==="R"?-.40:-.50],[.82,-.15],[1,0]],phase):0;
  F.poseLeg(side,g,F.footGoal(g,travel,lift,roll,side==="L"&&thrust,yaw));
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
  if(options.edgeNormal)options.edgeWeight=(sweep?310:450)*smooth(clamp((t-.35)/.10,0,1))*smooth(clamp((.60-t)/.05,0,1));
  const motion=curve(c.body??[[0,[0,0,0]],[.27,[0,-.024,-.08]],[.34,[0,-.036,.055]],[.42,[0,-.058,.205]],[.49,[0,-.065,.275]],[.535,[0,-.065,.265]],[.65,[0,-.046,.145]],[.77,[0,-.024,.05]],[1,[0,0,0]]],t);
  B.pelvis.position.copy(guardRoot).add(motion);
  if(bladeSupport){
   const hip=curve(sweep?[[0,[0,0,0]],[.24,[-.04,.62,-.04]],[.35,[.10,.16,.02]],[.46,[.14,-.40,.085]],[.56,[.17,-.73,.09]],[.65,[.12,-.76,.07]],[.83,[.04,-.20,0]],[1,[0,0,0]]]:[[0,[0,0,0]],[.29,[-.04,.14,-.035]],[.36,[.08,.21,.02]],[.45,[.12,.12,.04]],[.52,[.11,.10,.03]],[.72,[.04,.03,0]],[1,[0,0,0]]],t);
   B.pelvis.quaternion.copy(guardHip).slerp(rot(hip.x,hip.y,hip.z),w*.87);
  }else B.pelvis.quaternion.copy(guardHip).slerp(rot(.05,0,0),.60*w);
  const pitch=c.chest?(sweep?weaponCurve(c.chest,t):curve(c.chest,t)).x:curve([[0,[0,0,0]],[.27,[-.12,0,0]],[.38,[.24,0,0]],[.49,[.42,0,0]],[.535,[.38,0,0]],[.65,[.09,0,0]],[.77,[.03,0,0]],[1,[0,0,0]]],t).x;
  const yaw=c.chest?(sweep?weaponCurve(c.chest,t):curve(c.chest,t)).y:scalar([[0,0],[.15,.09],[.29,.23],[.40,.05],[.49,0],[.65,0],[1,0]],t);
  const chest=guardChest.clone().slerp(rot(pitch,yaw,bladeSupport?curve(c.chest,t).z:0),w*(sweep?.98:.85));
  r.root.updateMatrixWorld(true);
  B.spine.quaternion.copy(B.pelvis.getWorldQuaternion(Q()).invert().multiply(chest));
  B.head.quaternion.copy(chest.clone().invert().multiply(guardHead.clone().slerp(rot(0,0,0),w*.8)));
  r.root.updateMatrixWorld(true);
  plant("R");plant("L");r.root.updateMatrixWorld(true);
 }
 function weaponCurve(keys,t){
  if(blockDir||t===0||t===1)return curve(keys,t);
  const out=V(0,0,0);let weight=0;
  const fade=clamp(Math.min(t,1-t)/.16,0,1),envelope=fade**3*(10-15*fade+6*fade*fade);
  const span=(sweep?.09:half?.06:thrust?.035:.035)*(sweep?envelope:Math.min(1,t/.06,(1-t)/.06));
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
  if(bladeSupport){const chest=B.spine.getWorldQuaternion(Q());palm.applyQuaternion(chest);}
  palm.addScaledVector(blade,-palm.dot(blade)).normalize();
  return {h,blade,palm};
 }
 if(blockDir){options.blockPhases=c.blocks??[0,.15,.30,.40,.49,.55,.68,.83,1];bake({T,S,r,data,sampleBody,weapon,options});fs.writeFileSync(path.join(blockDir,name+".json"),JSON.stringify(data));continue;}
 bake({T,S,r,data,sampleBody,weapon,options});
 const global=name==="overhead"?"OverheadClip":sweep?"AssistedSweepClip":half?"HalfThrustClip":"ThrustClip",out="/* Original baked "+name+" lab clip. */\n(function(r,d){if(typeof module===\"object\"&&module.exports)module.exports=d;else r."+global+"=d})(globalThis,"+JSON.stringify(data)+");\n",file=path.join(root,name+"_clip.js");
 if(process.argv.includes("--check")){if(fs.readFileSync(file,"utf8")!==out)throw Error(name+" bake differs");console.log(name.toUpperCase()+"_BAKE=PASS")}else fs.writeFileSync(file,out);
}
