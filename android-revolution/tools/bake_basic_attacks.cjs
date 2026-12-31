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
const v=a=>Array.isArray(a)?V(...a):a.clone();
// Cubic Hermite with nonuniform phase times, zero end slopes, componentwise
// limited tangents. No repeated stop/start at intermediate drive keys.
function curve(keys,t){
 const next=keys.findIndex(k=>k[0]>t),i=next<0?keys.length-2:Math.max(0,next-1);
 const a=keys[i],b=keys[i+1],d=b[0]-a[0],u=clamp((t-a[0])/d,0,1),av=v(a[1]),bv=v(b[1]);
 function slope(k){if(k===0||k===keys.length-1)return V(0,0,0);
  const [l,c,h]=keys.slice(k-1,k+2),p=v(c[1]).sub(v(l[1])).divideScalar(c[0]-l[0]),q=v(h[1]).sub(v(c[1])).divideScalar(h[0]-c[0]);
  return V(...["x","y","z"].map(axis=>p[axis]*q[axis]>0?2*p[axis]*q[axis]/(p[axis]+q[axis]):0));
 }
 return av.multiplyScalar(2*u**3-3*u*u+1).addScaledVector(bv,-2*u**3+3*u*u).addScaledVector(slope(i),d*(u**3-2*u*u+u)).addScaledVector(slope(i+1),d*(u**3-u*u));
}
const cfg={
 overhead:{duration:1.40,target:{y:.88,z:1.11,radius:.14,height:.42},beats:[[0,"Guard"],[.10,"Lift"],[.36,"Drive"],[.50,"Through target"],[.60,"Follow-through"],[.72,"Recover"],[.98,"Guard"]],
 h:[[0,guardH],[.12,[.09,.16,.34]],[.27,[.12,.50,.23]],[.34,[.12,.515,.22]],[.43,[.08,.39,.36]],[.52,[.065,.045,.46]],[.60,[.035,-.012,.445]],[.68,[.035,-.015,.44]],[.78,[.055,-.06,.42]],[.88,[.06,-.04,.39]],[1,guardH]],
 d:[[0,guardD],[.12,[.10,.97,.20]],[.27,[.02,.67,-.74]],[.34,[.01,.88,-.48]],[.43,[.01,.89,.48]],[.52,[.01,-.09,1]],[.60,[.02,-.34,.94]],[.68,[.15,-.38,.92]],[.78,[.27,.28,.92]],[.88,[.22,.66,.72]],[1,guardD]],
 p:[[0,guardP],[.12,[-.65,-.15,.75]],[.27,[-.58,.58,.60]],[.34,[-.60,.52,.58]],[.43,[-.7,-.30,.55]],[.52,[-.75,-.6,.04]],[.60,[-.75,-.45,-.32]],[.68,[-.75,-.5,-.25]],[.78,[-.55,-.45,.64]],[.88,[-.72,-.4,.39]],[1,guardP]],contactMin:.43,contactMax:.70},
 thrust:{kind:"thrust",duration:1.20,target:{y:.96,z:1.72,radius:.14,height:.36},beats:[[0,"Guard"],[.10,"Chamber"],[.34,"Extend"],[.48,"Contact"],[.57,"Withdraw"],[.83,"Recover"],[.98,"Guard"]],
 h:[[0,guardH],[.15,[.10,.025,.335]],[.30,[.125,.045,.315]],[.40,[.075,.07,.445]],[.49,[.035,.095,.475]],[.55,[.035,.09,.475]],[.64,[.085,.055,.435]],[.78,[.10,.015,.40]],[1,guardH]],
 d:[[0,guardD],[.15,[.015,.78,.63]],[.30,[-.07,.80,.59]],[.40,[0,.085,1]],[.55,[0,.085,1]],[.64,[.07,.30,.95]],[.78,[.10,.49,.87]],[1,guardD]],
 p:[[0,guardP],[.15,[-.68,.70,.03]],[.30,[-.58,.80,.04]],[.46,[-.33,.94,0]],[.61,[-.33,.94,0]],[.75,[-.55,.84,.05]],[1,guardP]],contactMin:.32,contactMax:.83}
};
for(const name of ["overhead","thrust"]){
 const c=cfg[name],data={duration:c.duration,beats:c.beats,target:c.target,compactGrip:true,gripSpacing:base.gripSpacing,frames:[],...(c.kind?{kind:c.kind}:{})};
 // Centerline attacks have independent weight transfer and chest poses.
 // Guard contacts and the thrust step use exact two-link leg IK.
 const options={frames:name==="overhead"?233:197,fullRoll:true,compactGrip:true,guardRolls,contactMin:c.contactMin,contactMax:c.contactMax,elbowWeight:name==="overhead"?.62:.18,postureCost:name==="overhead"?130:85,smoothRadius:26,smoothSigma:9,leftSmoothRadius:25,leftSmoothSigma:8,guardEase:23};
 if(name==="overhead"){options.edgeNormal=V(1,0,0);options.authoredPlane=true;options.smoothAuthoredElbow=true;}
 const rot=(x,y,z)=>Q().setFromEuler(new T.Euler(x,y,z,"YXZ"));
 function plant(side){
  const upper=B["thigh"+side],lower=B["knee"+side],foot=B["foot"+side],goal=guardFeet[side],origin=upper.getWorldPosition(V());
  const footTarget=goal.p.clone();
  // One explicit swing phase, planted lead foot during drive, return after withdrawal.
  if(name==="thrust"&&side==="L"){
   const u=phase<.65?clamp((phase-.21)/.17,0,1):clamp((phase-.65)/.25,0,1);
   const progress=u**3*(10-15*u+6*u*u),lift=.06*64*(u*(1-u))**3;
   footTarget.add(V(0,lift,.22*(phase<.65?progress:1-progress)));
  }
  const axis=footTarget.clone().sub(origin),d=axis.length(),l=S.lengths.thigh;
  if(d>=2*l-.0005)throw Error("Planted foot unreachable "+side+" "+d);
  axis.normalize();const guide=goal.kneePole.clone();
  const bend=guide.clone().addScaledVector(axis,-guide.dot(axis)).normalize(),knee=origin.clone().addScaledVector(axis,d/2).addScaledVector(bend,Math.sqrt(l*l-d*d/4));
  const normal=axis.clone().cross(bend).normalize(),ori=delta=>{const y=delta.normalize().negate();return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(normal,y,normal.clone().cross(y).normalize()))};
  const u=ori(knee.clone().sub(origin)),f=ori(footTarget.clone().sub(knee));
  upper.quaternion.copy(B.pelvis.getWorldQuaternion(Q()).invert().multiply(u));lower.quaternion.copy(u.clone().invert().multiply(f));foot.quaternion.copy(f.clone().invert().multiply(goal.q));
 }
 let phase=0;
 const guides=side=>{
  const k=side==="R"?1:-1,g=V(k*.33,-.06,.21);
  if(name==="overhead"&&side==="L")return [[0,g],[.13,[-.34,.025,.14]],[.25,[-.35,.25,.12]],[.34,[-.35,.24,.13]],[.45,[-.33,.04,.21]],[.55,[-.33,-.09,.20]],[.69,[-.33,-.13,.16]],[.85,[-.30,-.12,.13]],[1,g]];
  return name==="overhead"?[[0,g],[.13,[k*.37,.02,.16]],[.27,[k*.39,.26,.11]],[.34,[k*.39,.25,.13]],[.45,[k*.35,.12,.20]],[.57,[k*.32,-.08,.16]],[.69,[k*.32,-.12,.12]],[.84,[k*.33,-.10,.12]],[1,g]]:
   [[0,g],[.15,[k*.33,-.13,.09]],[.30,[k*.32,-.13,.10]],[.50,[k*.30,-.13,.22]],[.61,[k*.30,-.10,.20]],[.78,[k*.32,-.12,.12]],[1,g]];
 };
 options.elbowGuide=side=>curve(guides(side),phase);
 const untunedWeight=1-options.elbowWeight;
 function sampleBody(t){
  phase=t;options.authoredPlane=name==="overhead"&&t>0&&t<1;S.sampleClip(r,base,0);
  const settle=smooth(clamp(t/.13,0,1))*smooth(clamp((1-t)/.13,0,1));
  options.elbowFilterWeight=settle;options.elbowWeight=1-untunedWeight*settle; const chamber=smooth(clamp(t/.13,0,1))*smooth(clamp((.41-t)/.12,0,1));
  options.rightElbowWeight=name==="overhead"?1-.76*settle:options.elbowWeight+.13*chamber;
  if(name==="thrust")options.elbowWeight+=.14*chamber;
  const w=smooth(clamp(t/.12,0,1))*smooth(clamp((1-t)/.12,0,1));
  if(options.edgeNormal)options.edgeWeight=180*smooth(clamp((t-.35)/.10,0,1))*smooth(clamp((.60-t)/.05,0,1));
  const motion=curve(name==="overhead"?[[0,[0,0,0]],[.24,[0,-.018,-.052]],[.33,[0,-.037,.025]],[.45,[0,-.088,.135]],[.56,[0,-.103,.16]],[.70,[0,-.052,.075]],[1,[0,0,0]]]:
   [[0,[0,0,0]],[.27,[0,-.036,-.07]],[.34,[0,-.075,.08]],[.42,[0,-.115,.24]],[.49,[0,-.12,.30]],[.56,[0,-.12,.29]],[.65,[0,-.085,.17]],[.79,[0,-.045,.07]],[1,[0,0,0]]],t);
  B.pelvis.position.copy(guardRoot).add(motion);
  B.pelvis.quaternion.copy(guardHip).slerp(rot(.05,0,0),.60*w);
  const pitch=curve(name==="overhead"?[[0,[0,0,0]],[.24,[-.18,0,0]],[.33,[.16,0,0]],[.43,[.44,0,0]],[.55,[.37,0,0]],[.68,[.24,0,0]],[1,[0,0,0]]]:[[0,[0,0,0]],[.27,[-.12,0,0]],[.38,[.24,0,0]],[.49,[.29,0,0]],[.57,[.28,0,0]],[.70,[.12,0,0]],[1,[0,0,0]]],t).x;
  const yaw=name==="thrust"?curve([[0,[0,0,0]],[.15,[.06,0,0]],[.29,[.12,0,0]],[.40,[.03,0,0]],[.49,[0,0,0]],[.65,[0,0,0]],[1,[0,0,0]]],t).x:0;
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
