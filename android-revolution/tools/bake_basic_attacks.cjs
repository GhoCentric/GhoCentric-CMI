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
 overhead:{duration:1.86,target:{y:.88,z:1.11,radius:.14,height:.42},beats:[[0,"Guard"],[.10,"Lift"],[.32,"Drive"],[.49,"Through target"],[.60,"Follow-through"],[.74,"Recover"],[.98,"Guard"]],
 h:[[0,guardH],[.12,[.09,.12,.36]],[.29,[.07,.43,.32]],[.35,[.07,.42,.33]],[.44,[.08,.29,.38]],[.52,[.10,.035,.41]],[.60,[.035,-.030,.425]],[.68,[.035,-.030,.431]],[.78,[.08,-.07,.42]],[.88,[.06,-.04,.39]],[1,guardH]],
 d:[[0,guardD],[.12,[.12,.95,.24]],[.29,[.02,.75,-.66]],[.35,[.01,.94,-.35]],[.44,[.01,.88,.48]],[.52,[.01,-.05,1]],[.60,[.02,-.46,.89]],[.68,[.08,-.40,.92]],[.78,[.35,.20,.90]],[.88,[.22,.66,.72]],[1,guardD]],
 p:[[0,guardP],[.12,[-.65,-.15,.75]],[.29,[-.6,.64,.5]],[.35,[-.60,.59,.55]],[.44,[-.7,-.30,.55]],[.52,[-.75,-.6,.04]],[.60,[-.75,-.45,-.32]],[.68,[-.75,-.5,-.25]],[.78,[-.55,-.45,.64]],[.88,[-.72,-.4,.39]],[1,guardP]],contactMin:.43,contactMax:.70},
 thrust:{kind:"thrust",duration:1.64,target:{y:.96,z:1.52,radius:.14,height:.36},beats:[[0,"Guard"],[.10,"Chamber"],[.32,"Extend"],[.48,"Contact"],[.61,"Withdraw"],[.83,"Recover"],[.98,"Guard"]],
 h:[[0,guardH],[.15,[.085,.015,.385]],[.30,[.12,-.015,.40]],[.46,[.035,.043,.43]],[.53,[.035,.064,.452]],[.61,[.035,.043,.439]],[.75,[.085,.015,.39]],[1,guardH]],
 d:[[0,guardD],[.15,[.05,.48,.88]],[.30,[.05,.25,.97]],[.46,[0,0,1]],[.61,[0,0,1]],[.75,[.10,.49,.87]],[1,guardD]],
 p:[[0,guardP],[.15,[-.64,.77,.03]],[.30,[-.45,.89,.02]],[.46,[-.33,.94,0]],[.61,[-.33,.94,0]],[.75,[-.55,.84,.05]],[1,guardP]],contactMin:.32,contactMax:.83}
};
for(const name of ["overhead","thrust"]){
 const c=cfg[name],data={duration:c.duration,beats:c.beats,target:c.target,compactGrip:true,gripSpacing:base.gripSpacing,frames:[],...(c.kind?{kind:c.kind}:{})};
 // Centerline attacks have independent weight transfer and chest poses.
 // Preserve guard feet in world space with exact two-link leg IK.
 const options={frames:Math.round(c.duration*120),fullRoll:true,compactGrip:true,guardRolls,contactMin:c.contactMin,contactMax:c.contactMax,elbowWeight:name==="overhead"?.20:.10,postureCost:name==="overhead"?100:80,smoothRadius:26,smoothSigma:9,leftSmoothRadius:25,leftSmoothSigma:8,guardEase:23};
 if(name==="overhead")options.edgeNormal=V(1,0,0);
 const rot=(x,y,z)=>Q().setFromEuler(new T.Euler(x,y,z,"YXZ"));
 function plant(side){
  const upper=B["thigh"+side],lower=B["knee"+side],foot=B["foot"+side],goal=guardFeet[side],origin=upper.getWorldPosition(V());
  const axis=goal.p.clone().sub(origin),d=axis.length(),l=S.lengths.thigh;
  if(d>=2*l-.0005)throw Error("Planted foot unreachable "+side+" "+d);
  axis.normalize();const guide=goal.kneePole.clone();
  const bend=guide.clone().addScaledVector(axis,-guide.dot(axis)).normalize(),knee=origin.clone().addScaledVector(axis,d/2).addScaledVector(bend,Math.sqrt(l*l-d*d/4));
  const normal=axis.clone().cross(bend).normalize(),ori=delta=>{const y=delta.normalize().negate();return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(normal,y,normal.clone().cross(y).normalize()))};
  const u=ori(knee.clone().sub(origin)),f=ori(goal.p.clone().sub(knee));
  upper.quaternion.copy(B.pelvis.getWorldQuaternion(Q()).invert().multiply(u));lower.quaternion.copy(u.clone().invert().multiply(f));foot.quaternion.copy(f.clone().invert().multiply(goal.q));
 }
 let phase=0;
 const guides=side=>{
  const k=side==="R"?1:-1,g=V(k*.33,-.06,.21);
  if(name==="overhead"&&side==="L")return [[0,g],[.13,[-.32,-.06,.18]],[.25,[-.32,.18,.23]],[.35,[-.32,.20,.23]],[.45,[-.31,.06,.22]],[.55,[-.29,-.13,.14]],[.69,[-.30,-.12,.13]],[.85,[-.28,-.12,.13]],[1,g]];
  return name==="overhead"?[[0,g],[.13,[k*.38,-.02,.18]],[.30,[k*.37,.24,.20]],[.36,[k*.37,.24,.22]],[.46,[k*.35,.18,.18]],[.57,[k*.32,-.08,.16]],[.69,[k*.32,-.12,.12]],[.84,[k*.33,-.10,.12]],[1,g]]:
   [[0,g],[.15,[k*.34,-.11,.11]],[.30,[k*.32,-.11,.14]],[.50,[k*.30,-.065,.24]],[.61,[k*.30,-.07,.20]],[.78,[k*.32,-.12,.12]],[1,g]];
 };
 options.elbowGuide=side=>curve(guides(side),phase);
 const untunedWeight=1-options.elbowWeight;
 function sampleBody(t){
  phase=t;S.sampleClip(r,base,0);
  const settle=smooth(clamp(t/.13,0,1))*smooth(clamp((1-t)/.13,0,1));
  options.elbowWeight=1-untunedWeight*settle;
  const w=smooth(clamp(t/.12,0,1))*smooth(clamp((1-t)/.12,0,1));
  if(options.edgeNormal)options.edgeWeight=180*smooth(clamp((t-.35)/.10,0,1))*smooth(clamp((.60-t)/.05,0,1));
  const motion=curve(name==="overhead"?[[0,[0,0,0]],[.24,[0,-.008,-.036]],[.33,[0,-.028,.015]],[.45,[0,-.066,.102]],[.56,[0,-.079,.127]],[.70,[0,-.045,.065]],[1,[0,0,0]]]:
   [[0,[0,0,0]],[.27,[0,-.016,-.022]],[.39,[0,-.025,.018]],[.53,[0,-.050,.12]],[.61,[0,-.04,.09]],[1,[0,0,0]]],t);
  B.pelvis.position.copy(guardRoot).add(motion);
  B.pelvis.quaternion.copy(guardHip).slerp(rot(.05,0,0),.60*w);
  const pitch=curve(name==="overhead"?[[0,[0,0,0]],[.24,[-.12,0,0]],[.33,[.08,0,0]],[.43,[.36,0,0]],[.55,[.42,0,0]],[.68,[.17,0,0]],[1,[0,0,0]]]:[[0,[0,0,0]],[.27,[-.035,0,0]],[.53,[.14,0,0]],[.66,[.09,0,0]],[1,[0,0,0]]],t).x;
  const chest=guardChest.clone().slerp(rot(pitch,0,0),w*.85);
  r.root.updateMatrixWorld(true);
  B.spine.quaternion.copy(B.pelvis.getWorldQuaternion(Q()).invert().multiply(chest));
  B.head.quaternion.copy(chest.clone().invert().multiply(guardHead.clone().slerp(rot(0,0,0),w*.8)));
  r.root.updateMatrixWorld(true);
  plant("R");plant("L");r.root.updateMatrixWorld(true);
 }
 function weapon(t){
  sampleBody(t);
  const h=B.spine.localToWorld(curve(c.h,t)),blade=curve(c.d,t).normalize(),palm=curve(c.p,t);
  palm.addScaledVector(blade,-palm.dot(blade)).normalize();
  return {h,blade,palm};
 }
 bake({T,S,r,data,sampleBody,weapon,options});
 const global=name==="overhead"?"OverheadClip":"ThrustClip",out="/* Original baked "+name+" lab clip. */\n(function(r,d){if(typeof module===\"object\"&&module.exports)module.exports=d;else r."+global+"=d})(globalThis,"+JSON.stringify(data)+");\n",file=path.join(root,name+"_clip.js");
 if(process.argv.includes("--check")){if(fs.readFileSync(file,"utf8")!==out)throw Error(name+" bake differs");console.log(name.toUpperCase()+"_BAKE=PASS")}else fs.writeFileSync(file,out);
}
