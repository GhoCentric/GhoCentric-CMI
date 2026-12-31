/* Lab-only deterministic contact and regional reaction playback.
   The selected outcome is a test fixture, not a campaign damage decision. */
(function(root,factory){
 if(typeof module==="object"&&module.exports)module.exports=factory;
 else root.HumanoidTarget=factory(root.THREE,root.SkeletalLab,root.InfantryModel);
})(globalThis,function(T,S,Infantry){
"use strict";
const V=(...a)=>new T.Vector3(...a),clamp=T.MathUtils.clamp,holdMs=55,returnMs=760,bodyHold=42,terminalMs=1400;
const body=[["spine","torso",[0,.012,0],[.21,.20,.155]],["head","head",[0,.04,0],[.13,.17,.15]],["pelvis","hips",[0,-.035,0],[.19,.15,.13]]];
for(const side of ["L","R"]){
 const label=side==="L"?"left":"right";
 body.push(["arm"+side,label+" upper arm",[0,-.14,0],[.095,.16,.10]],["elbow"+side,label+" forearm",[0,-.14,0],[.075,.16,.085]],["hand"+side,label+" hand",[0,0,.04],[.055,.07,.06]],["thigh"+side,label+" thigh",[0,-.17,0],[.093,.19,.10]],["knee"+side,label+" shin",[0,-.17,0],[.078,.19,.09]]);
}
function create(stage){
 const rig=S.create(stage),model=Infantry.create(rig);
 rig.root.name="Armored practice opponent";rig.sword.visible=false;
 for(const material of model.mesh.material)material.color.setHex(0xc5a188);
 S.sample(rig,"idle",0);
 for(const side of ["L","R"]){
  rig.bones["arm"+side].rotation.set(-.10,0,side==="L"?-.13:.13);
  rig.bones["elbow"+side].rotation.set(-.32,0,0);rig.bones["hand"+side].quaternion.identity();
 }
 const rest=Object.fromEntries(S.names.map(n=>[n,rig.bones[n].quaternion.clone()])),pelvis=rig.bones.pelvis.position.clone();
 const marker=new T.Mesh(new T.SphereGeometry(.025,8,6),new T.MeshBasicMaterial({color:0xffca73}));
 const wound=new T.Mesh(new T.SphereGeometry(1,12,8),new T.MeshStandardMaterial({color:0x731819,roughness:1}));wound.scale.set(.042,.042,.012);
 const stain=new T.Mesh(new T.CircleGeometry(.20,20),new T.MeshBasicMaterial({color:0x541616,transparent:true,opacity:.75,depthWrite:false}));stain.rotation.x=-Math.PI/2;
 const particles=Array.from({length:9},(_,i)=>{const m=new T.Mesh(new T.SphereGeometry(.012,5,4),new T.MeshBasicMaterial({color:0xffc578}));stage.add(m);return m});
 stage.add(marker,wound,stain);const target={rig,model,rest,pelvis,marker,wound,stain,particles,stage,plans:new WeakMap(),parts:new Map()};
 place(target,0);const B=rig.bones;
 target.feet=Object.fromEntries(["L","R"].map(side=>[side,{p:B["foot"+side].getWorldPosition(V()),q:B["foot"+side].getWorldQuaternion(new T.Quaternion()),upper:B["thigh"+side].getWorldQuaternion(Q()),lower:B["knee"+side].getWorldQuaternion(Q()),pole:B["knee"+side].getWorldPosition(V()).sub(B["thigh"+side].getWorldPosition(V()))}]));
 hide(target);return target;
}
const ease=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
const Q=()=>new T.Quaternion(),rot=(x,y,z)=>Q().setFromEuler(new T.Euler(x,y,z,"YXZ"));
function place(target,z){
 const {rig,rest,pelvis}=target;
 rig.root.position.set(0,0,z);rig.root.rotation.set(0,Math.PI,0);
 rig.bones.pelvis.position.copy(pelvis);
 for(const n of S.names)rig.bones[n].quaternion.copy(rest[n]);
 rig.root.updateMatrixWorld(true);rig.skeleton.update();
 rig.shadow.position.set(0,.024,z);
}
function bend(target,name,x=0,y=0,z=0){target.rig.bones[name].quaternion.copy(target.rest[name]).multiply(rot(x,y,z));}
// Fixed-length leg solution for stagger steps; world feet hold their position
// until the deliberate step, instead of translating the whole mannequin.
function plant(target,side,goal){
 const B=target.rig.bones,upper=B["thigh"+side],lower=B["knee"+side],foot=B["foot"+side],origin=upper.getWorldPosition(V()),axis=goal.clone().sub(origin);
 const len=S.lengths.thigh,d=clamp(axis.length(),.04,2*len-.001);axis.normalize();
 const end=origin.clone().addScaledVector(axis,d),pole=target.feet[side].pole.clone();pole.addScaledVector(axis,-pole.dot(axis)).normalize();
 const knee=origin.clone().addScaledVector(axis,d/2).addScaledVector(pole,Math.sqrt(len*len-d*d/4));
 const orientation=(v,q)=>Q().setFromUnitVectors(V(0,-1,0).applyQuaternion(q),v.normalize()).multiply(q);
 const u=orientation(knee.clone().sub(origin),target.feet[side].upper),l=orientation(end.sub(knee),target.feet[side].lower);
 upper.quaternion.copy(B.pelvis.getWorldQuaternion(Q()).invert().multiply(u));lower.quaternion.copy(u.clone().invert().multiply(l));
 foot.quaternion.copy(l.clone().invert().multiply(target.feet[side].q));
}
function pose(target,plan,frame){
 const age=frame.age,mode=frame.mode,rig=target.rig,B=rig.bones;
 if(mode==="fatal"&&age>.15&&!plan.fallLegs){
  pose(target,plan,{...frame,age:.15});plan.fallLegs=Object.fromEntries(["thighL","thighR","kneeL","kneeR","footL","footR"].map(n=>[n,B[n].quaternion.clone()]));
 }
 place(target,plan.z);if(age<=0||mode==="off"||mode==="solid"&&age>=.59)return;
 const pulse=ease(age/.085)*(1-ease((age-.13)/.46)),recover=ease((age-.27)/.67);
 const hurt=mode==="cut"?ease(age/.15)*(1-.52*recover):mode==="severe"?ease(age/.20):mode==="fatal"?ease(age/.14):0;
 const collapse=mode==="fatal"?ease((age-.15)/.79):0,down=mode==="severe"?ease((age-.16)/.55):0;
 const sign=plan.clip.kind==="sweep"&&Math.abs(plan.direction[0])>.12?Math.sign(plan.direction[0]):plan.point[0]>=0?-1:1,side=plan.region.startsWith("left")?"L":"R",other=side==="L"?"R":"L";
 // Armor is a short flinch; body hit shifts the balance and retains a hurt
 // pose; severe descends into a braced crouch; fatal settles on the floor.
 const step=mode==="solid"?0:ease((age-.065)/.30),second=mode==="solid"?0:ease((age-.29)/.38);
 const distance=mode==="cut"?.19:mode==="severe"?.27:.30;
 B.pelvis.position.z-=.032*pulse+distance*(.59*step+.41*second);
 B.pelvis.position.y-=.028*pulse+.045*hurt+.20*down;B.pelvis.position.y=T.MathUtils.lerp(B.pelvis.position.y,.15,collapse);
 bend(target,"pelvis",-.07*pulse-.075*hurt,sign*.09*hurt,sign*.06*pulse);B.pelvis.quaternion.slerp(rot(-Math.PI/2,0,0),collapse);
 bend(target,"spine",-.13*pulse+.18*hurt+.27*down+.11*collapse,sign*(.16*pulse+.24*hurt),sign*(.10*pulse+.11*hurt));
 bend(target,"head",-.21*pulse+.26*hurt+.23*down,sign*.24*pulse,sign*.13*hurt);
 bend(target,"arm"+side,-.28*pulse-.45*hurt+.25*collapse,0,(side==="L"?-1:1)*(.14*pulse+.28*hurt+.32*collapse));
 bend(target,"elbow"+side,-.43*pulse-.58*hurt+.28*collapse);
 bend(target,"arm"+other,-.22*pulse-.50*hurt-.13*collapse,0,(other==="L"?-1:1)*(.20*pulse+.20*hurt+.52*collapse));
 bend(target,"elbow"+other,-.38*pulse-.62*hurt+.32*collapse);
 if(plan.region==="head"){bend(target,"head",-.42*pulse+.30*hurt,sign*.32*pulse,sign*.23*hurt)}
 if(plan.region==="torso"||plan.region==="hips"){bend(target,"spine",-.10*pulse+.48*hurt+.25*down+.10*collapse,sign*.12*hurt,sign*.08*hurt)}
 if(collapse>0){
  B.spine.quaternion.slerp(rot(.025,0,.025),collapse);B.head.quaternion.slerp(rot(0,sign*.15,0),collapse);
  for(const s of ["L","R"]){const sign=s==="L"?-1:1;B["arm"+s].quaternion.slerp(rot(.02,0,sign*.68),collapse);B["elbow"+s].quaternion.slerp(rot(-.16,0,0),collapse);B["hand"+s].quaternion.slerp(Q(),collapse);}
 }
 rig.root.updateMatrixWorld(true);
 for(const s of ["L","R"]){
  if(collapse===0){const f=target.feet[s].p.clone();f.z+=plan.z+distance*(s==="R"?step:second);const phase=s==="R"?step:second;f.y+=.085*Math.sin(Math.PI*phase);plant(target,s,f);}
  // Continuous transition from the braced step into a choreographed fall.
  if(collapse>0){const sign=s==="L"?-1:1;B["thigh"+s].quaternion.copy(plan.fallLegs["thigh"+s]).slerp(rot(-.02,0,sign*.12),collapse);B["knee"+s].quaternion.copy(plan.fallLegs["knee"+s]).slerp(rot(-.09,0,0),collapse);B["foot"+s].quaternion.copy(plan.fallLegs["foot"+s]).slerp(rot(.15,0,0),collapse);}
 }
 rig.root.updateMatrixWorld(true);
 if(collapse>0){
  const bottoms=body.map(([bone,_region,c,size])=>{
   const q=B[bone].getWorldQuaternion(Q()).invert(),up=V(0,1,0).applyQuaternion(q);
   return B[bone].localToWorld(V(...c)).y-Math.hypot(up.x*size[0],up.y*size[1],up.z*size[2]);
  });
  for(const s of ["L","R"])for(const corner of [[0,-.075,-.07],[0,-.075,.17]])bottoms.push(B["foot"+s].localToWorld(V(...corner)).y);
  const bottom=Math.min(...bottoms);rig.root.position.y+=Math.max(0,.014-bottom)*ease(collapse/.12)-Math.max(0,bottom-.024)*collapse;
  rig.root.updateMatrixWorld(true);
 }
 rig.shadow.position.z=B.pelvis.getWorldPosition(V()).z;rig.skeleton.update();
}
function proxies(target,z){
 place(target,z);
 return body.map(([bone,region,c,size])=>({bone,region,center:V(...c),size:V(...size).addScalar(.022),inv:target.rig.bones[bone].matrixWorld.clone().invert()}));
}
function hitAt(shapes,clip,u){
 const n=clip.blade.length-1,x=clamp(u,0,1)*n,i=Math.floor(x),j=Math.min(n,i+1),a=clip.blade[i].map((v,k)=>v+(clip.blade[j][k]-v)*(x-i));
 const start=V(...a.slice(0,3)),end=V(...a.slice(3)),delta=end.clone().sub(start);let hit=null;
 for(const shape of shapes){
  const A=start.clone().applyMatrix4(shape.inv).sub(shape.center).divide(shape.size),B=end.clone().applyMatrix4(shape.inv).sub(shape.center).divide(shape.size),d=B.sub(A);
  const aa=d.lengthSq(),bb=A.dot(d),cc=A.lengthSq()-1,disc=bb*bb-aa*cc;
  if(aa<=0||disc<0)continue;
  const k=cc<=0?0:(-bb-Math.sqrt(disc))/aa;
  if(k>=0&&k<=1&&(!hit||k<hit.k))hit={k,bone:shape.bone,region:shape.region,point:start.clone().addScaledVector(delta,k).toArray()};
 }
 return hit;
}
function sweep(shapes,clip){
 const n=(clip.blade.length-1)*4;let lo=0;
 for(let i=0;i<=n;i++){
  const u=i/n,h=hitAt(shapes,clip,u);
  if(h){let hi=u;for(let k=0;k<14;k++){const mid=(lo+hi)/2;if(hitAt(shapes,clip,mid))hi=mid;else lo=mid;}
   return {...hitAt(shapes,clip,hi),u:hi,stop:Math.max(0,lo-.001)};
  }lo=u;
 }return null;
}
function prepare(target,clip){
 if(target.plans.has(clip))return target.plans.get(clip);
 let plan=null;
 // Fit practice range, never synthesize a hit. Skip positions where guard
 // or backswing already intersects; prefer the original target range.
 for(const offset of [0,.08,.16,.24,.32,-.08,-.16,-.24]){
  const z=clip.target.z+offset,shapes=proxies(target,z),hit=sweep(shapes,clip);
  if(hit&&hit.u>=.26&&hit.u<=.72){plan={...hit,z,clip,shapes};break;}
 }
 if(!plan)plan={clip,z:clip.target.z,shapes:proxies(target,clip.target.z),u:null,stop:null};
 if(plan.u!==null){
  const i=Math.min(clip.blade.length-2,Math.floor(plan.u*(clip.blade.length-1))),a=clip.blade[Math.max(0,i-1)],b=clip.blade[Math.min(clip.blade.length-1,i+2)],k=plan.k;
  const p=row=>V(...row.slice(0,3)).lerp(V(...row.slice(3)),k);
  plan.direction=p(b).sub(p(a)).normalize().toArray();
  place(target,plan.z);const bone=target.rig.bones[plan.bone],shape=plan.shapes.find(s=>s.region===plan.region);
  plan.local=bone.worldToLocal(V(...plan.point)).toArray();
  plan.normal=V(...plan.local).sub(shape.center).normalize().toArray();
 }
 target.plans.set(clip,plan);return plan;
}
function duration(plan,mode){
 const motion=plan.clip.duration*1000;
 if(mode==="off"||plan.u===null)return motion;
 if(mode==="solid")return plan.stop*motion+holdMs+returnMs;
 return Math.max(motion+bodyHold,plan.u*motion+bodyHold+(mode==="cut"?1050:terminalMs));
}
function sample(rig,plan,phase,mode){
 const motion=plan.clip.duration*1000,time=clamp(phase,0,1)*duration(plan,mode),blank={mode,region:null,age:0,outcome:null,holding:false};
 if(mode==="off"||plan.u===null)return {...S.sampleClip(rig,plan.clip,time/motion),...blank,contact:false,u:clamp(time/motion,0,1)};
 const armor=mode==="solid",contact=(armor?plan.stop:plan.u)*motion,hold=armor?holdMs:bodyHold,age=Math.max(0,(time-contact)/1000),holding=time>=contact&&time<contact+hold;
 const back=clamp((time-contact-hold)/returnMs,0,1);
 const u=time<contact?time/motion:armor?plan.stop*(1-ease(back)):clamp((time-hold)/motion,plan.u,1);
 const f=S.sampleClip(rig,plan.clip,u);
 // On a block, absorb and settle after releasing the collision. Both hands
 // stay coupled because this changes the common parent, not their sockets.
 if(armor&&back>0&&back<1){
  const settle=.12*Math.sin(Math.PI*back)**2*ease((back-.18)/.22);
  rig.bones.spine.quaternion.multiply(rot(-settle,0,0));rig.root.updateMatrixWorld(true);rig.skeleton.update();
 }
 const outcome=time<contact?null:armor?"Blocked":mode==="cut"?"Wounded":mode==="severe"?"Incapacitated":"Fatal";
 return {...f,mode,u,age,outcome,phase:holding?"Impact hold":armor&&time>=contact+hold?"Recoil / guard":f.phase,contact:holding,holding,region:time>=contact?plan.region:null};
}
function partBone(plan){
 if(plan.clip.kind==="thrust")return null;
 if(plan.bone==="head")return "head";
 if(/^arm[LR]$/.test(plan.bone))return plan.bone;
 if(/^elbow[LR]$/.test(plan.bone))return plan.bone;
 return null;
}
// Partition the actual weighted target mesh once for a joint-level breakaway.
// Keep original vertex skinning for the remaining body; the released part is a
// rigid snapshot of the intact rest pose, with a simple dark seam cap.
function makePart(target,name){
 if(target.parts.has(name))return target.parts.get(name);
 const {rig,model,stage}=target,B=rig.bones,g=model.original,si=g.attributes.skinIndex,sw=g.attributes.skinWeight;
 const owned=new Set();B[name].traverse(b=>{if(b.isBone)owned.add(S.names.indexOf(b.name))});
 const weights=i=>{let w=0;for(let k=0;k<4;k++)if(owned.has(si.array[4*i+k]))w+=sw.array[4*i+k];return w};
 const main=g.clone(),piece=g.clone(),kept=[],released=[],idx=g.index.array;
 main.clearGroups();piece.clearGroups();
 for(const group of g.groups){const ma=kept.length,pa=released.length;
  for(let i=group.start;i<group.start+group.count;i+=3){const tri=[idx[i],idx[i+1],idx[i+2]],out=tri.reduce((sum,v)=>sum+weights(v),0)>=1.5?released:kept;out.push(...tri)}
  main.addGroup(ma,kept.length-ma,group.materialIndex);piece.addGroup(pa,released.length-pa,group.materialIndex);
 }
 main.setIndex(kept);piece.setIndex(released);
 const orig=g.attributes.position,pos=piece.attributes.position,inv=B[name].matrixWorld.clone().invert();
 const support=[];for(const i of new Set(released)){const p=V().fromBufferAttribute(orig,i);model.mesh.applyBoneTransform(i,p);p.applyMatrix4(model.mesh.matrixWorld).applyMatrix4(inv);pos.setXYZ(i,p.x,p.y,p.z);support.push(p.x,p.y,p.z);}
 piece.deleteAttribute("skinIndex");piece.deleteAttribute("skinWeight");piece.computeVertexNormals();
 const mesh=new T.Mesh(piece,model.mesh.material);mesh.frustumCulled=false;mesh.visible=false;stage.add(mesh);
 const cap=new T.Mesh(new T.SphereGeometry(name==="head"?.065:.066,10,8),new T.MeshStandardMaterial({color:0x40181a,roughness:1}));cap.scale.y=.26;cap.visible=false;B[name].parent.add(cap);cap.position.copy(B[name].position);
 const part={mesh,cap,main,name,support:new Float32Array(support)};target.parts.set(name,part);return part;
}
function resetParts(target){
 target.model.mesh.geometry=target.model.original;
 for(const part of target.parts.values()){part.mesh.visible=false;part.cap.visible=false;}
}
function hide(target){
 target.rig.root.visible=false;target.rig.shadow.visible=false;target.marker.visible=false;target.wound.visible=false;target.stain.visible=false;
 for(const p of target.particles)p.visible=false;resetParts(target);
}
function effects(target,plan,frame){
 if(frame.mode==="off"){hide(target);return;}
 target.rig.root.visible=true;target.rig.shadow.visible=true;resetParts(target);
 const age=frame.age,hit=!!frame.outcome,injured=hit&&frame.mode!=="solid",fatal=frame.mode==="fatal"&&injured,partName=fatal?partBone(plan):null;
 let part=null,origin=null,orientation=null;
 if(partName&&age>=.075){
  if(!plan.detachment){
   place(target,plan.z);part=makePart(target,partName);
   pose(target,plan,{...frame,age:.075});plan.detachment={part,origin:target.rig.bones[partName].getWorldPosition(V()),orientation:target.rig.bones[partName].getWorldQuaternion(Q())};
  }
  ({part,origin,orientation}=plan.detachment);
 }
 pose(target,plan,frame);
 target.marker.visible=hit&&frame.mode==="solid"&&age<.10;
 if(target.marker.visible)target.marker.position.fromArray(plan.point);
 target.wound.visible=injured&&age>=.04&&!part;
 if(target.wound.visible){const bone=target.rig.bones[plan.bone],n=V(...plan.normal).applyQuaternion(bone.getWorldQuaternion(Q()));target.wound.position.copy(bone.localToWorld(V(...plan.local))).addScaledVector(n,.003);target.wound.quaternion.setFromUnitVectors(V(0,0,1),n);}
 target.stain.visible=injured&&(frame.mode==="severe"||fatal)&&age>.45;
 if(target.stain.visible){target.stain.position.set(0,.013,plan.z+.25);target.stain.scale.setScalar(ease((age-.45)/.75)*.85+.15);}
 if(part){
  target.model.mesh.geometry=part.main;part.cap.visible=true;part.mesh.visible=true;
  const t=Math.min(age-.075,.88),dir=V(...plan.direction);if(dir.lengthSq()<.01)dir.set(0,0,1);
  // A small directional separation bias keeps the detached piece clear of
  // the fallen silhouette; this is authored staging, not physical simulation.
  const lateral=Math.abs(dir.x)>.12?Math.sign(dir.x):Math.sign(plan.point[0]||1);
  part.mesh.position.copy(origin).addScaledVector(dir,t*.53).add(V(lateral*.39*ease(t/.8),.42*t-2.8*t*t,.28*t));
  part.mesh.quaternion.copy(orientation).multiply(rot(t*2.2,t*.8,t*1.3));
  if(partName!=="head")part.mesh.quaternion.slerp(rot(0,1.1,Math.PI/2),ease(t/.72));
  const up=V(0,1,0).applyQuaternion(part.mesh.quaternion.clone().invert());let bottom=Infinity;for(let k=0;k<part.support.length;k+=3)bottom=Math.min(bottom,part.support[k]*up.x+part.support[k+1]*up.y+part.support[k+2]*up.z);
  part.mesh.position.y=Math.max(.014-bottom,part.mesh.position.y);
 }
 for(let i=0;i<target.particles.length;i++){
  const p=target.particles[i],armor=frame.mode==="solid",life=armor?.15:.32;p.visible=hit&&age<life;
  if(p.visible){
   const a=i*2.39996,spread=armor?1.1:.54,dir=V(...plan.direction).multiplyScalar(.45).add(V(Math.cos(a)*spread,.32+i*.042,Math.sin(a)*spread));
   p.position.copy(V(...plan.point)).addScaledVector(dir,age).add(V(0,-2.5*age*age,0));p.position.y=Math.max(.025,p.position.y);
   p.material.color.setHex(armor?0xffc578:0x9f2225);p.scale.setScalar((1-age/life)*(armor?.75:1.1)+.08);
  }
 }
}
return {create,proxies,hitAt,sweep,prepare,duration,sample,hide,effects};
});
