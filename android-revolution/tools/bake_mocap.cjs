"use strict";
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const a=path.resolve(__dirname,"../app/src/main/assets")+"/";
const T=require(a+"vendor/three.min.js"), M=require(a+"swordplay.js")(T), S=require(a+"skeletal_lab.js")(T,M,require(a+"skeletal_clips.js")), I=require(a+"infantry_model.js")(T);
const V=(...v)=>new T.Vector3(...v),Q=()=>new T.Quaternion();
function bake(name){
const src=fs.readFileSync(path.join(__dirname,"mocap",name+".bvh"),"utf8"),[hier,motion]=src.split(/\bMOTION\s*/);
const toks=hier.match(/[^\s{}]+|[{}]/g);let j=1,channels=0;const bones={};
function read(parent){
 const kind=toks[j++],name=kind==="End"?(j++,parent.name+"_end"):toks[j++];assert.equal(toks[j++],"{");assert.equal(toks[j++],"OFFSET");
 const b={name,parent,offset:V(...toks.slice(j,j+=3).map(Number)),keys:[],start:channels};
 if(toks[j]==="CHANNELS"){j++;const n=Number(toks[j++]);b.keys=toks.slice(j,j+=n);channels+=n}
 bones[name]=b;
 while(toks[j]!=="}")read(b);j++;
}
read(null);
const lines=motion.trim().split(/\r?\n/),count=Number(lines[0].split(":")[1]),dt=Number(lines[1].split(":")[1]),rows=lines.slice(2).map(s=>s.trim().split(/\s+/).map(Number));
assert.equal(rows.length,count);assert.ok(rows.every(x=>x.length===channels&&x.every(Number.isFinite)));
function evaluate(f){
 const out={};for(const b of Object.values(bones)){
  const p=b.offset.clone(),q=Q(), values=rows[f].slice(b.start,b.start+b.keys.length);
  b.keys.forEach((key,i)=>{const axis=key[0].toLowerCase();if(key.endsWith("position"))p[axis]+=values[i];else q.multiply(Q().setFromAxisAngle(V(axis==="x"?1:0,axis==="y"?1:0,axis==="z"?1:0),values[i]*Math.PI/180))});
  if(b.parent){const r=out[b.parent.name];p.applyQuaternion(r.q).add(r.p);q.premultiply(r.q)}
  out[b.name]={p,q};
 }return out;
}
const rest=evaluate(0),start=evaluate(1),end=evaluate(count-1);
const scale=.674/((bones.LeftLeg.offset.length()+bones.LeftFoot.offset.length()+bones.RightLeg.offset.length()+bones.RightFoot.offset.length())/2);
const delta=end.Hips.p.clone().sub(start.Hips.p);const heading=Math.atan2(delta.x,delta.z);
const forward=V(0,0,1).applyQuaternion(start.Hips.q);
const normalize=Q().setFromAxisAngle(V(0,1,0),name==="35_01"?-heading:-Math.atan2(forward.x,forward.z));
console.log("source count",count,"dt",dt,"scale",scale,"delta",delta.toArray(),"heading",heading,"root_start",start.Hips.p.toArray());
const scene=new T.Scene(),r=S.create(scene),model=I.create(r),mesh=model.mesh;r.sword.visible=false;
const map={pelvis:"Hips",spine:"Spine1",head:"Head",armL:"RightArm",elbowL:"RightForeArm",handL:"RightHand",armR:"LeftArm",elbowR:"LeftForeArm",handR:"LeftHand",thighL:"RightUpLeg",kneeL:"RightLeg",footL:"RightFoot",thighR:"LeftUpLeg",kneeR:"LeftLeg",footR:"LeftFoot"};
const child={armL:"RightForeArm",elbowL:"RightHand",armR:"LeftForeArm",elbowR:"LeftHand",thighL:"RightLeg",kneeL:"RightFoot",thighR:"LeftLeg",kneeR:"LeftFoot"};
const calib={};
for(const n of S.names){const s=map[n],srcQ=rest[s].q, dir=child[n]?rest[child[n]].p.clone().sub(rest[s].p).normalize():null;
 const targetRest=dir?Q().setFromUnitVectors(V(0,-1,0),dir):Q();calib[n]=srcQ.clone().invert().multiply(targetRest);
}
const attr=mesh.geometry.attributes.position;
const frames=[],tracks=[], fps=24, footSamples=[];
function pts(){return Array.from({length:attr.count},(_,i)=>mesh.applyBoneTransform(i,V().fromBufferAttribute(attr,i)).applyMatrix4(mesh.matrixWorld).toArray())}
const startH=start.Hips.p.clone();
let ground=null,last=null,maxStep=0;
for(let f=1;f<count;f+=5){
 const sample=evaluate(f),pos=sample.Hips.p.clone().sub(startH).multiplyScalar(scale).applyQuaternion(normalize);pos.y+=.73;
 r.bones.pelvis.position.copy(pos);r.root.updateMatrixWorld(true);
 for(const n of S.names){const b=r.bones[n],q=sample[map[n]].q.clone().multiply(calib[n]).premultiply(normalize);if(n==="handL"||n==="handR"){
  // Rotate hand with forearm; raw CMU fingers are not tracked.
  q.copy(b.parent.getWorldQuaternion(Q()));
 }
 b.quaternion.copy(b.parent.getWorldQuaternion(Q()).invert().multiply(q));b.updateWorldMatrix(false,true);
 }
 r.root.updateMatrixWorld(true);r.skeleton.update();
 // Raw orientation transfer, no foot-lock pass. Normalize global height once.
 const p=pts();if(ground===null)ground=Math.min(...p.map(v=>v[1]));
 const q=S.names.flatMap(n=>r.bones[n].quaternion.toArray());
 const feet=["L","R"].map(s=>r.bones["foot"+s].getWorldPosition(V()).toArray());
 footSamples.push(feet);
 const lower=Math.min(...p.map(v=>v[1]-ground));
 tracks.push({p:[pos.x,pos.y-ground,pos.z],q,lower});
 if(last){let d=0;for(let n=0;n<q.length;n+=4)d=Math.max(d,Q().fromArray(q,n).angleTo(Q().fromArray(last,n)));maxStep=Math.max(maxStep,d)} last=q;
 frames.push([...tracks.at(-1).p,...q].map(x=>Math.round(x*1e6)/1e6));
}
const duration=(frames.length-1)/fps;const d=tracks.at(-1).p[2]-tracks[0].p[2];const mn=Math.min(...tracks.map(t=>t.lower)),mx=Math.max(...tracks.map(t=>t.lower));
console.log("CAPTURE_RETARGET",JSON.stringify({sourceFrames:count,actualRecordedFrames:count-1,outputFrames:frames.length,fps,duration,forwardTravel:d,groundRange:[mn,mx],maxStepDegrees:maxStep*180/Math.PI}));
return {duration,frames};
}
const clips={walk:bake("35_01"),lift:bake("26_10")};
const result="/* The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. Retargeted; see tools/mocap/NOTICE.md. Generated by bake_mocap.cjs. */\n(function(r,d){if(typeof module===\"object\"&&module.exports)module.exports=d;else r.CapturedMotion=d;})(globalThis,"+JSON.stringify(clips)+");\n";
const out=path.resolve(__dirname,"../app/src/main/assets/captured_motion.js");
if(process.argv.includes("--check"))assert.equal(fs.readFileSync(out,"utf8"),result,"captured bake mismatch");else fs.writeFileSync(out,result);
console.log("CAPTURED_MOTION_BAKE=PASS",Object.keys(clips));
