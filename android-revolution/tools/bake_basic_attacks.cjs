// Original lab attacks on the same baked, two-socket skeleton as the accepted diagonal.
const fs=require("node:fs"),path=require("node:path"),root=path.join(__dirname,"../app/src/main/assets/");
const T=require(root+"vendor/three.min.js"),S=require(root+"skeletal_lab.js")(T,require(root+"swordplay.js")(T),require(root+"skeletal_clips.js")),base=require(root+"twohand_clip.js"),bake=require("./coupled_grip_baker.cjs");
const V=(...x)=>new T.Vector3(...x),Q=()=>new T.Quaternion(),clamp=T.MathUtils.clamp,smooth=x=>x*x*(3-2*x);
const r=S.create(new T.Scene()),B=r.bones;
S.extendGrip(r);S.setHand(r,"R");S.sampleClip(r,base,0);
const guardH=B.handR.localToWorld(V(0,0,.055)),guardQ=B.handR.getWorldQuaternion(Q()),guardD=V(0,1,0).applyQuaternion(guardQ),guardP=V(0,0,1).applyQuaternion(guardQ),guardChest=B.spine.getWorldQuaternion(Q()),guardHead=B.head.getWorldQuaternion(Q());
const leftPalm=V(0,0,1).applyQuaternion(B.handL.getWorldQuaternion(Q()));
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
 overhead:{duration:1.86,target:{y:.88,z:1.12,radius:.14,height:.42},beats:[[0,"Guard"],[.10,"Lift"],[.32,"Drive"],[.49,"Through target"],[.60,"Follow-through"],[.74,"Recover"],[.98,"Guard"]],
 h:[[0,guardH],[.12,[.12,1.05,.39]],[.29,[.10,1.46,.27]],[.35,[.09,1.47,.26]],[.44,[.07,1.32,.42]],[.52,[.055,.99,.48]],[.60,[.04,.76,.43]],[.68,[.04,.74,.38]],[.78,[.19,.80,.30]],[.88,[.20,.91,.30]],[1,guardH]],
 d:[[0,guardD],[.12,[.12,.95,.24]],[.29,[.02,.75,-.66]],[.35,[.01,.84,-.54]],[.44,[.01,.85,.53]],[.52,[.01,-.05,1]],[.60,[-.02,-.45,.89]],[.68,[.02,-.39,.92]],[.78,[.73,.28,.62]],[.88,[.35,.65,.68]],[1,guardD]],
 p:[[0,guardP],[.12,[-.65,-.15,.75]],[.29,[-.6,.64,.5]],[.35,[-.60,.59,.55]],[.44,[-.7,-.30,.55]],[.52,[-.75,-.6,.04]],[.60,[-.75,-.45,-.32]],[.68,[-.75,-.5,-.25]],[.78,[-.55,-.45,.64]],[.88,[-.72,-.4,.39]],[1,guardP]],contactMin:.43,contactMax:.70},
 thrust:{kind:"thrust",duration:1.64,target:{y:.96,z:1.49,radius:.14,height:.36},beats:[[0,"Guard"],[.10,"Chamber"],[.32,"Extend"],[.48,"Contact"],[.61,"Withdraw"],[.83,"Recover"],[.98,"Guard"]],
 h:[[0,guardH],[.15,[.12,.88,.33]],[.30,[.13,.90,.35]],[.46,[.035,.96,.43]],[.53,[.035,.96,.53]],[.61,[.035,.96,.49]],[.75,[.08,.91,.40]],[1,guardH]],
 d:[[0,guardD],[.15,[.05,.20,.98]],[.30,[.05,.12,1]],[.46,[0,0,1]],[.61,[0,0,1]],[.75,[.10,.33,.94]],[1,guardD]],
 p:[[0,guardP],[.15,[-1,-.12,.03]],[.30,[-1,-.12,.02]],[.46,[-1,-.16,0]],[.61,[-1,-.16,0]],[.75,[-1,-.18,.05]],[1,guardP]],contactMin:.32,contactMax:.83}
};
for(const name of ["overhead","thrust"]){
 const c=cfg[name],data={duration:c.duration,beats:c.beats,target:c.target,gripSpacing:base.gripSpacing,frames:[],...(c.kind?{kind:c.kind}:{})};
 // Preserve accepted rooted leg and pelvis motion; bias the chest back toward
 // the starting forward direction for the centerline attacks.
 const options={frames:Math.round(c.duration*120),fullRoll:true,guardRolls,contactMin:c.contactMin,contactMax:c.contactMax};
 if(name==="overhead")options.edgeNormal=V(1,0,0);
 function sampleBody(t){
  if(options.edgeNormal)options.edgeWeight=100*smooth(clamp((t-.35)/.10,0,1))*smooth(clamp((.68-t)/.08,0,1));
  S.sampleClip(r,base,t);
  const w=smooth(clamp(t/.14,0,1))*smooth(clamp((1-t)/.14,0,1))*.85;
  const chest=B.spine.getWorldQuaternion(Q()).slerp(guardChest,w);
  B.spine.quaternion.copy(B.pelvis.getWorldQuaternion(Q()).invert().multiply(chest));
  r.root.updateMatrixWorld(true);
  B.head.quaternion.copy(chest.clone().invert().multiply(B.head.getWorldQuaternion(Q()).slerp(guardHead,w)));
  r.root.updateMatrixWorld(true);
 }
 function weapon(t){
  sampleBody(t);
  const h=curve(c.h,t),blade=curve(c.d,t).normalize(),palm=curve(c.p,t);
  palm.addScaledVector(blade,-palm.dot(blade)).normalize();
  return {h,blade,palm};
 }
 bake({T,S,r,data,sampleBody,weapon,options});
 const global=name==="overhead"?"OverheadClip":"ThrustClip",out="/* Original baked "+name+" lab clip. */\n(function(r,d){if(typeof module===\"object\"&&module.exports)module.exports=d;else r."+global+"=d})(globalThis,"+JSON.stringify(data)+");\n",file=path.join(root,name+"_clip.js");
 if(process.argv.includes("--check")){if(fs.readFileSync(file,"utf8")!==out)throw Error(name+" bake differs");console.log(name.toUpperCase()+"_BAKE=PASS")}else fs.writeFileSync(file,out);
}
