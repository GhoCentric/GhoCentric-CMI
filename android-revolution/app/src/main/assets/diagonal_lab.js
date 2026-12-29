/* Build 26: deterministic presentation clock and effects, separate from combat state. */
(function(root,factory){
 if(typeof module==="object"&&module.exports)module.exports=factory;
 else root.DiagonalLab=factory(root.THREE,root.SkeletalLab,root.DiagonalClip);
})(globalThis,function(T,S,clip){
"use strict";
const motionMs=clip.duration*1000,holdMs=50,hitMs=clip.contact[0]*motionMs,segments=8;
const clamp=T.MathUtils.clamp;
function duration(enabled){return motionMs+(enabled?holdMs:0)}
function timing(phase,enabled){
 const time=clamp(phase,0,1)*duration(enabled),holding=!!enabled&&time>=hitMs&&time<hitMs+holdMs;
 const motion=holding?hitMs:time-(enabled&&time>=hitMs+holdMs?holdMs:0);
 const u=clamp(motion/motionMs,0,1),after=enabled?Math.max(0,(time-hitMs-holdMs)/1000):0;
 return {u,holding,recoil:after>0?Math.sin(after*22)*Math.exp(-after*7)*.14:0,
  trail:enabled&&u>=.37&&u<=.60?Math.min(1,(u-.37)/.035,(.60-u)/.035):0};
}
function sample(rig,phase,enabled){
 const t=timing(phase,enabled),f=S.sampleClip(rig,clip,t.u);
 return {...t,phase:t.holding?"Impact hold":f.phase,contact:f.contact};
}
function create(stage){
 const dummy=new T.Group();dummy.name="Diagonal practice target";dummy.position.z=clip.target.z;stage.add(dummy);
 const material=color=>new T.MeshStandardMaterial({color,roughness:1});
 function mesh(geo,color,y){const m=new T.Mesh(geo,material(color));m.position.y=y;dummy.add(m);return m}
 mesh(new T.BoxGeometry(.48,.11,.49),0x684d32,.055);
 const h=clip.target.y+clip.target.height/2;
 mesh(new T.BoxGeometry(.11,h-.11,.11),0x84613c,(h+.11)/2);
 mesh(new T.CylinderGeometry(clip.target.radius,clip.target.radius,clip.target.height,16),0xa58b53,clip.target.y);
 for(const y of [clip.target.y-.17,clip.target.y+.17])mesh(new T.CylinderGeometry(.145,.145,.025,16),0x66523b,y);
 const geo=new T.BufferGeometry(),positions=new Float32Array((segments+1)*6),indices=[];
 for(let i=0;i<segments;i++){const k=i*2;indices.push(k,k+1,k+2,k+1,k+3,k+2)}
 geo.setAttribute("position",new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));geo.setIndex(indices);
 const trail=new T.Mesh(geo,new T.MeshBasicMaterial({color:0xe0d9c0,side:T.DoubleSide,transparent:true,opacity:0,depthWrite:false}));
 trail.name="Diagonal blade trail";trail.frustumCulled=false;stage.add(trail);
 const fx={dummy,trail,positions};hide(fx);return fx;
}
function hide(fx){fx.dummy.visible=false;fx.trail.visible=false;fx.dummy.rotation.set(0,0,0)}
function effects(fx,frame){
 fx.dummy.visible=true;fx.dummy.rotation.set(frame.recoil*.32,0,-frame.recoil);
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
