/* Lab-only passive armored target. Bone-local ellipsoids, swept baked blade
   sampling, deterministic first-contact stop and recoil; no campaign damage. */
(function(root,factory){
 if(typeof module==="object"&&module.exports)module.exports=factory;
 else root.HumanoidTarget=factory(root.THREE,root.SkeletalLab,root.InfantryModel);
})(globalThis,function(T,S,Infantry){
"use strict";
const V=(...a)=>new T.Vector3(...a),clamp=T.MathUtils.clamp,holdMs=65,returnMs=800;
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
 const rest=rig.bones.spine.quaternion.clone(),marker=new T.Mesh(new T.SphereGeometry(.035,10,8),new T.MeshBasicMaterial({color:0xffca73}));
 stage.add(marker);const target={rig,model,rest,marker,plans:new WeakMap()};hide(target);return target;
}
function place(target,z,recoil=0){
 const {rig,rest}=target;
 rig.root.position.set(0,0,z+recoil*.11);rig.root.rotation.set(0,Math.PI,0);
 rig.bones.spine.quaternion.copy(rest).multiply(new T.Quaternion().setFromAxisAngle(V(1,0,0),-recoil*.16));
 rig.root.updateMatrixWorld(true);rig.skeleton.update();
 rig.shadow.position.x=0;rig.shadow.position.z=z+recoil*.11;
}
function proxies(target,z){
 place(target,z);
 return body.map(([bone,region,c,size])=>({region,center:V(...c),size:V(...size).addScalar(.022),inv:target.rig.bones[bone].matrixWorld.clone().invert()}));
}
function hitAt(shapes,clip,u){
 const n=clip.blade.length-1,x=clamp(u,0,1)*n,i=Math.floor(x),j=Math.min(n,i+1),a=clip.blade[i].map((v,k)=>v+(clip.blade[j][k]-v)*(x-i));
 const start=V(...a.slice(0,3)),end=V(...a.slice(3)),delta=end.clone().sub(start);let hit=null;
 for(const shape of shapes){
  const A=start.clone().applyMatrix4(shape.inv).sub(shape.center).divide(shape.size),B=end.clone().applyMatrix4(shape.inv).sub(shape.center).divide(shape.size),d=B.sub(A);
  const aa=d.lengthSq(),bb=A.dot(d),cc=A.lengthSq()-1,disc=bb*bb-aa*cc;
  if(aa<=0||disc<0)continue;
  const k=cc<=0?0:(-bb-Math.sqrt(disc))/aa;
  if(k>=0&&k<=1&&(!hit||k<hit.k))hit={k,region:shape.region,point:start.clone().addScaledVector(delta,k).toArray()};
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
 target.plans.set(clip,plan);return plan;
}
function duration(plan,mode){return mode==="off"||plan.u===null?plan.clip.duration*1000:plan.stop*plan.clip.duration*1000+holdMs+returnMs}
function sample(rig,plan,phase,mode){
 const motion=plan.clip.duration*1000,time=clamp(phase,0,1)*duration(plan,mode);
 if(mode==="off"||plan.u===null)return {...S.sampleClip(rig,plan.clip,time/motion),mode,contact:false,holding:false,recoil:0,region:null};
 const stop=plan.stop*motion,age=Math.max(0,time-stop),holding=time>=stop&&age<holdMs;
 const back=clamp((age-holdMs)/returnMs,0,1),ease=back*back*(3-2*back);
 const u=time<stop?time/motion:plan.stop*(1-ease);
 const f=S.sampleClip(rig,plan.clip,u);
 return {...f,mode,u,phase:holding?"Impact hold":age>=holdMs?"Recover":f.phase,contact:holding,holding,recoil:age>0?Math.max(0,Math.sin(Math.min(Math.PI,age/1000*9))*Math.exp(-age/1000*3.5))*(mode==="cut"?1.5:1):0,region:time>=stop?plan.region:null};
}
function hide(target){target.rig.root.visible=false;target.rig.shadow.visible=false;target.marker.visible=false;}
function effects(target,plan,frame){
 if(frame.mode==="off"){hide(target);return;}
 target.rig.root.visible=true;target.rig.shadow.visible=true;
 place(target,plan.z,frame.recoil);
 target.marker.visible=frame.holding;if(frame.holding)target.marker.position.fromArray(plan.point);
}
return {create,proxies,hitAt,sweep,prepare,duration,sample,hide,effects};
});
