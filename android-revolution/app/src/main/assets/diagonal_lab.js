/* Deterministic solid-stop and direction-dependent breakaway-target presentation.
   Collision envelope and withdrawal are authored offline; campaign untouched. */
(function(root,factory){
 if(typeof module==="object"&&module.exports)module.exports=factory;
 else {root.DiagonalLab=factory(root.THREE,root.SkeletalLab,root.DiagonalClip,root.CutTarget);root.TwoHandLab=factory(root.THREE,root.SkeletalLab,root.TwoHandClip,root.CutTarget);root.OverheadLab=factory(root.THREE,root.SkeletalLab,root.OverheadClip,root.CutTarget);root.ThrustLab=factory(root.THREE,root.SkeletalLab,root.ThrustClip,root.CutTarget);root.HalfThrustLab=factory(root.THREE,root.SkeletalLab,root.HalfThrustClip,root.CutTarget);root.AssistedSweepLab=factory(root.THREE,root.SkeletalLab,root.AssistedSweepClip,root.CutTarget);}
})(globalThis,function(T,S,clip,Cut){
"use strict";
Cut??=require("./cut_target.js")(T);
const motionMs=clip.duration*1000,cutHold=50,solidHold=65,cutMs=clip.contact[0]*motionMs,solidMs=clip.blocked.stop*motionMs,withdrawMs=clip.blocked.withdrawal.duration*1000,segments=8;
const clamp=T.MathUtils.clamp,thrust=clip.kind==="thrust";
function duration(mode){
 if(mode==="solid")return solidMs+solidHold+withdrawMs;
 if(mode==="cut")return motionMs+cutHold;
 if(mode==="off")return motionMs;
 throw Error("Unknown diagonal impact mode");
}
function timing(phase,mode){
 const time=clamp(phase,0,1)*duration(mode);
 if(mode==="solid"){
  const after=Math.max(0,time-solidMs),holding=time>=solidMs&&time<solidMs+solidHold;
  const withdraw=time>=solidMs+solidHold?clamp((time-solidMs-solidHold)/withdrawMs,0,1):null;
  const u=Math.min(time,solidMs)/motionMs;
  return {mode,u,holding,withdraw,recoil:after>0?Math.sin(after/1000*22)*Math.exp(-after/1000*7)*.14:0,breakAge:0,
   trail:time<solidMs&&u>=.37?Math.min(1,(u-.37)/.035,(solidMs-time)/25):0};
 }
 const holding=mode==="cut"&&time>=cutMs&&time<cutMs+cutHold;
 const motion=holding?cutMs:time-(mode==="cut"&&time>=cutMs+cutHold?cutHold:0);
 const u=clamp(motion/motionMs,0,1);
 return {mode,u,holding,withdraw:null,recoil:0,breakAge:mode==="cut"?Math.max(0,(time-(clip.contact[1]*motionMs+cutHold))/1000):0,
  trail:mode==="cut"&&!holding&&u>=.37&&u<=.60?Math.min(1,(u-.37)/.035,(.60-u)/.035):0};
}
function sample(rig,phase,mode){
 const t=timing(phase,mode),f=t.withdraw===null?S.sampleClip(rig,clip,t.u):S.sampleClip(rig,clip.blocked.withdrawal,t.withdraw);
 return {...t,phase:t.holding?"Impact hold":f.phase,contact:mode==="solid"?t.holding:mode==="cut"&&f.contact};
}
function create(stage){
 const dummy=new T.Group();dummy.name="Diagonal solid practice target";dummy.position.z=clip.target.z;stage.add(dummy);
 const material=color=>new T.MeshStandardMaterial({color,roughness:1});
 function mesh(parent,geo,color,y,z=0){const m=new T.Mesh(geo,material(color));m.position.set(0,y,z);parent.add(m);return m}
 mesh(dummy,new T.BoxGeometry(.48,.11,.49),0x684d32,.055);
 const h=clip.target.y+clip.target.height/2;
 mesh(dummy,new T.BoxGeometry(.11,h-.11,.11),0x84613c,(h+.11)/2);
 mesh(dummy,new T.CylinderGeometry(clip.target.radius,clip.target.radius,clip.target.height,16),0xa58b53,clip.target.y);
 for(const y of [clip.target.y-.17,clip.target.y+.17])mesh(dummy,new T.CylinderGeometry(.145,.145,.025,16),0x66523b,y);
 // Yielding comparison target: two straw sections on a rear support,
 // visibly separate after impact rather than passing through a rigid post.
 const soft=new T.Group();soft.name="Diagonal breakaway practice target";soft.position.z=clip.target.z;stage.add(soft);
 mesh(soft,new T.BoxGeometry(.48,.11,.56),0x684d32,.055,.14);
 const supportY=clip.target.y-clip.target.height/2;
 mesh(soft,new T.BoxGeometry(.09,supportY-.11,.09),0x84613c,(supportY+.11)/2,.24);
 mesh(soft,new T.BoxGeometry(.09,.045,.28),0x84613c,supportY-.023,.14);
 const cutPlane=thrust?null:Cut.plane(clip),fragments=thrust?[]:Cut.split(clip.target.radius,clip.target.height,cutPlane);
 const intact=mesh(soft,new T.CylinderGeometry(clip.target.radius,clip.target.radius,clip.target.height,24),0xbaa368,clip.target.y);
 const straw=[material(0xbaa368),material(0xd5bd87)];straw.forEach(m=>m.side=T.DoubleSide);
 const halves=fragments.map(f=>{const group=new T.Group();soft.add(group);group.add(new T.Mesh(f.geometry,straw));group.position.copy(f.pivot).add(new T.Vector3(0,clip.target.y,0));return group;});
 // A thrust uses a yielding pad, not a slicing fracture. The visible mark
 // stays with the pad and never appears in rigid/off modes.
 let puncture=null,punctureZ=0;
 if(thrust){
  const tip=clip.blade[Math.round(clip.contact[0]*(clip.blade.length-1))].slice(3);
  const x=clamp(tip[0],-clip.target.radius*.75,clip.target.radius*.75);
  punctureZ=-Math.sqrt(clip.target.radius**2-x*x)-.003;
  puncture=new T.Mesh(new T.CircleGeometry(.024,18),material(0x55452d));
  puncture.rotation.y=Math.atan2(x,punctureZ);puncture.position.set(x,clamp(tip[1],clip.target.y-clip.target.height/2+.03,clip.target.y+clip.target.height/2-.03),punctureZ);soft.add(puncture);
 }
 const geo=new T.BufferGeometry(),positions=new Float32Array((segments+1)*6),indices=[];
 for(let i=0;i<segments;i++){const k=i*2;indices.push(k,k+1,k+2,k+1,k+3,k+2)}
 geo.setAttribute("position",new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));geo.setIndex(indices);
 const trail=new T.Mesh(geo,new T.MeshBasicMaterial({color:0xe0d9c0,side:T.DoubleSide,transparent:true,opacity:0,depthWrite:false}));
 trail.name="Diagonal blade trail";trail.frustumCulled=false;stage.add(trail);
 const fx={dummy,soft,halves,intact,fragments,cutPlane,trail,positions,puncture,punctureZ};hide(fx);return fx;
}
function hide(fx){fx.dummy.visible=false;fx.soft.visible=false;fx.trail.visible=false;fx.dummy.rotation.set(0,0,0)}
function effects(fx,frame){
 fx.dummy.visible=frame.mode==="solid";fx.soft.visible=frame.mode==="cut";
 if(clip.kind==="sweep")fx.dummy.rotation.set(Math.abs(frame.recoil)*.25,0,-Math.abs(frame.recoil));
 else fx.dummy.rotation.set(thrust?Math.max(0,frame.recoil)*.45:frame.recoil*.32,0,thrust?0:(clip.gripSpacing?1:-1)*frame.recoil);
 if(thrust){
  const hit=frame.mode==="cut"&&frame.u>=clip.contact[0];
  const k=clamp(frame.u*(clip.blade.length-1),0,clip.blade.length-1),i=Math.floor(k),j=Math.min(i+1,clip.blade.length-1);
  const tip=clip.blade[i][5]+(clip.blade[j][5]-clip.blade[i][5])*(k-i);
  const yieldDist=hit?clamp((tip-clip.target.z+clip.target.radius)*.35,0,.045):0;
  fx.intact.visible=true;fx.intact.position.z=yieldDist;
  fx.puncture.visible=hit;fx.puncture.position.z=fx.punctureZ+yieldDist;
  fx.trail.visible=false;return;
 }
 const age=frame.breakAge,travel=Math.min(1,age/.28),fall=Math.min(1,age/.48),broken=age>0;
 fx.intact.visible=!broken;
 for(let i=0;i<2;i++){
  const f=fx.fragments[i],half=fx.halves[i];half.visible=broken;
  half.position.copy(f.pivot).add(new T.Vector3(0,clip.target.y-fall*fall*.45,travel*.10));
  half.position.addScaledVector(fx.cutPlane.normal,f.sign*travel*.18);
  half.rotation.set(travel*.32,0,-f.sign*travel*.65);
  // Keep the separated straw above the practice floor even during settling.
  if(broken){const q=half.quaternion,p=f.geometry.attributes.position,v=new T.Vector3();let bottom=Infinity;
   for(let j=0;j<p.count;j++)bottom=Math.min(bottom,v.fromBufferAttribute(p,j).applyQuaternion(q).y);
   half.position.y=Math.max(half.position.y,.02-bottom);
  }
 }
 fx.trail.visible=frame.trail>0;if(!fx.trail.visible)return;
 const n=clip.blade.length-1,head=frame.u*n;
 for(let i=0;i<=segments;i++){
  const cursor=clamp(head-(segments-i)*.9,0,n),j=Math.floor(cursor),k=Math.min(j+1,n),w=cursor-j;
  for(let a=0;a<6;a++)fx.positions[6*i+a]=clip.blade[j][a]+(clip.blade[k][a]-clip.blade[j][a])*w;
 }
 fx.trail.geometry.attributes.position.needsUpdate=true;fx.trail.material.opacity=.14*frame.trail;
}
return {duration,timing,sample,create,hide,effects,clip};
});
