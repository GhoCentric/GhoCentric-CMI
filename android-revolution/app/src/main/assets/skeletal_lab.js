/* Build 21: a separate, rigid-mesh humanoid skeleton and baked local rotation player.
   No contact/IK calculation during playback; no dependency on campaign state. */
(function(root,factory){
 if(typeof module==="object"&&module.exports)module.exports=factory;
 else root.SkeletalLab=factory(root.THREE,root.Swordplay,root.SkeletalClips);
})(typeof globalThis!=="undefined"?globalThis:this,function(T,Motion,data){
"use strict";
const names=["pelvis","spine","head","armL","elbowL","handL","armR","elbowR","handR","thighL","kneeL","footL","thighR","kneeR","footR"];
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const lengths={upperArm:.285,forearm:.29,thigh:.337,shin:.337};
function create(scene){
 // Reuse the game's original armor, body and weapon meshes, not its pose solver.
 const old=Motion.create(new T.Group(),0),root=new T.Group(),bones={},joints=[];
 root.name="Skeletal soldier";scene.add(root);
 function bone(name,parent,x=0,y=0,z=0){
  const b=new T.Bone();b.name=name;b.position.set(x,y,z);parent.add(b);bones[name]=b;return b;
 }
 function attach(mesh,parent,x=0,y=0,z=0){
  parent.add(mesh);mesh.position.set(x,y,z);mesh.quaternion.identity();return mesh;
 }
 function link(mesh,parent,len){
  attach(mesh,parent,0,-len/2,0);mesh.scale.y=len;
 }
 const pelvis=bone("pelvis",root),spine=bone("spine",pelvis,0,.27,0),head=bone("head",spine,0,.34,0);
 attach(old.torso,spine);attach(old.head,head);
 for(const [i,sign,side] of [[0,-1,"L"],[1,1,"R"]]){
  const a=old.arms[i],upper=bone("arm"+side,spine,sign*.245,.15,0),
   elbow=bone("elbow"+side,upper,0,-lengths.upperArm,0),hand=bone("hand"+side,elbow,0,-lengths.forearm,0);
  link(a.upper,upper,lengths.upperArm);link(a.lower,elbow,lengths.forearm);
  attach(a.shoulder,upper);attach(a.joint,elbow);attach(a.hand,hand);
  const l=old.legs[i],thigh=bone("thigh"+side,pelvis,sign*.12,0,0),
   knee=bone("knee"+side,thigh,0,-lengths.thigh,0),foot=bone("foot"+side,knee,0,-lengths.shin,0);
  link(l.upper,thigh,lengths.thigh);link(l.lower,knee,lengths.shin);
  attach(l.knee,knee);attach(l.boot,foot,0,-.0225,.05);
 }
 // The forearm terminates at the wrist; move the weapon into the palm.
 attach(old.sword,bones.handR,0,0,.055);
 // Fixed roll of the circular handle: the blade edge, not its flat, leads
 // the broad lab slice. Never animate this weapon-relative transform.
 old.sword.rotation.y=Math.PI*.23;
 old.arms[1].hand.position.z=.045;
 // The exact same rigid components move with their parents; no skin-weight distortion.
 const skeleton=new T.Skeleton(names.map(n=>bones[n]));
 const markerGeo=new T.SphereGeometry(.025,8,6),markerMat=new T.MeshBasicMaterial({color:0x7ef2ca,depthTest:false});
 for(const name of names){const m=new T.Mesh(markerGeo,markerMat);m.visible=false;m.renderOrder=10;bones[name].add(m);joints.push(m)}
 const helper=new T.SkeletonHelper(root);helper.material.depthTest=false;helper.renderOrder=9;helper.visible=false;scene.add(helper);
 const shadow=new T.Mesh(new T.CircleGeometry(.33,24),new T.MeshBasicMaterial({color:0x292d26,opacity:.20,transparent:true,depthWrite:false}));
 shadow.rotation.x=-Math.PI/2;shadow.position.y=.024;scene.add(shadow);
 const rig={root,bones,joints,helper,skeleton,shadow,sword:old.sword,ordered:names.map(n=>bones[n]),scratch:new T.Quaternion()};
 return rig;
}
function debug(rig,on){rig.helper.visible=on;for(const m of rig.joints)m.visible=on}
function duration(mode){return data.clips[mode].duration*1000}
function setHand(rig,side){
 if(side!=="L"&&side!=="R")throw Error("Unknown sword hand");
 rig.bones["hand"+side].add(rig.sword);
 // A separate fixed edge index on the longer hilt; the short sword is unchanged.
 rig.sword.position.set(0,0,.055);rig.sword.rotation.set(0,(side==="L"?-1:1)*(Math.PI*.23+(rig.longGrip?65*Math.PI/180:0)),0);rig.sword.scale.x=side==="L"?-1:1;
}
// Extend only the independent two-handed lab weapon. Its blade and
// crossguard are identical to the ordinary sword; the short-grip rig is untouched.
function extendGrip(rig,compact=false){
 if(rig.longGrip&&rig.compactGrip===compact)return;
 const [handle,pommel]=rig.sword.children;
 handle.scale.y=compact==="blade"?.125:compact?.235:.30;handle.position.y=compact==="blade"?-.0175:compact?-.0725:-.105; pommel.position.y=compact==="blade"?-.105:compact?-.215:-.28;
 rig.compactGrip=compact;
 rig.longGrip=true;
}
function sample(rig,mode,phase){return sampleClip(rig,data.clips[mode],phase)}
function sampleClip(rig,clip,phase){
 const x=T.MathUtils.clamp(phase,0,1)*(clip.frames.length-1),i=Math.floor(x),j=Math.min(i+1,clip.frames.length-1),w=x-i;
 const a=clip.frames[i],b=clip.frames[j];
 const p=rig.bones.pelvis.position;p.set(a[0]+(b[0]-a[0])*w,a[1]+(b[1]-a[1])*w,a[2]+(b[2]-a[2])*w);
 for(let k=0;k<rig.ordered.length;k++){
  const q=rig.ordered[k].quaternion,o=3+4*k;
  q.set(a[o],a[o+1],a[o+2],a[o+3]).normalize();
  rig.scratch.set(b[o],b[o+1],b[o+2],b[o+3]).normalize();q.slerp(rig.scratch,w);
 }
 rig.shadow.position.x=p.x;rig.shadow.position.z=p.z;
 rig.root.updateMatrixWorld(true);rig.skeleton.update();
 let phaseLabel=clip.beats[0][1];for(const beat of clip.beats)if(phase>=beat[0])phaseLabel=beat[1];
 return {phase:phaseLabel,contact:!!clip.contact&&phase>=clip.contact[0]&&phase<=clip.contact[1]};
}
return {create,debug,duration,sample,sampleClip,setHand,extendGrip,names,lengths,modes:Object.keys(data?.clips??{})};
});
