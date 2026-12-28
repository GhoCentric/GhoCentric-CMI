/* Low-cost reserve/royal formation and ordered breach-entry presentation.
 * Roster counts come only from the campaign. These instances never fight. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory;else root.ArmyView=factory(root.THREE)})(globalThis,function(T){
"use strict";
const clamp=x=>Math.max(0,Math.min(1,x)),mix=(a,b,t)=>a+(b-a)*t;
function formation(reserve,royal,prior){
 const records=[];
 function add(roles,x,kind){roles.forEach((role,i)=>records.push({role,kind,x:x+(i%8-3.5)*1.48,z:15+Math.floor(i/8)*1.65,id:records.length}));}
 add(reserve,-7,"reserve");add(royal,7,"royal");
 records.push({role:"king",kind:"royal",x:7,z:13.2,id:records.length});
 if(prior){
   const living=[];
   prior.units.slice(0,prior.deployed).forEach((u,i)=>{
     const [x,z,hp]=prior.frames.at(-1)[0][i];
     if(hp>0)living.push(u[1]);else records.push({role:u[1],kind:"fallen",x,z,id:records.length});
   });
   add(living,-7,"retired");
 }
 return records;
}
function entry(x,z,rank,ms){
 const lane=rank%2? .69:-.69,side=lane>0?1:-1;
 const t=clamp((ms-Math.floor(rank/2)*420)/7500);
 const length=t*4;
 let X,Z;
 if(length<1){X=mix(x,side*2.25,length);Z=mix(z,-6.2,length);}
 else if(length<2){X=mix(side*2.25,side*2.05,length-1);Z=mix(-6.2,-10.1,length-1);}
 else if(length<3){X=mix(side*2.05,lane,length-2);Z=mix(-10.1,-12.8,length-2);}
 else{X=lane;Z=mix(-12.8,-17.4,length-3);}
 const heading=length<1?Math.atan2(side*2.25-x,-6.2-z):length<2?Math.atan2(-side*.20,-3.9):length<3?Math.atan2(lane-side*2.05,-2.7):Math.PI;
 return {x:X,z:Z,moving:t>0&&t<1,visible:t<1,phase:t,heading};
}
function create(parent){
 const colors={teal:0x286b66,royal:0x394b68,metal:0xa7aaa5,skin:0xc6a079,leather:0x5d4b39,gold:0xc9a24e,wood:0x805835};
 const batches={};
 const geo=new T.BoxGeometry(1,1,1),round=new T.CylinderGeometry(.5,.5,1,6),obj=new T.Object3D();
 for(const [key,c] of Object.entries(colors)){
   const mesh=new T.InstancedMesh(key==="skin"?round:geo,new T.MeshStandardMaterial({color:c,roughness:.9}),600);
   mesh.count=0;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;parent.add(mesh);batches[key]=mesh;
 }
 function part(key,r,dx,y,dz,w,h,d,tilt=0){
   const m=batches[key],i=m.count++;
   obj.position.set(r.x+dx,y,r.z+dz);obj.rotation.set(tilt,Math.PI,0);obj.scale.set(w,h,d);obj.updateMatrix();m.setMatrixAt(i,obj.matrix);
 }
 function draw(records,elapsed,rankOffset=0,entryMs=null){
   for(const m of Object.values(batches))m.count=0;
   let rank=rankOffset;
   for(const r of records){
     if(r.kind==="fallen"){part("teal",r,0,.12,0,.32,.24,.82);part("metal",r,0,.13,.52,.26,.26,.27);continue;}
     const q=entryMs===null?{...r,moving:false,visible:true}:entry(r.x,r.z,rank++,entryMs);
     if(!q.visible)continue;
     const bob=Math.sin(elapsed/(q.moving?105:510)+r.id*1.73)*(q.moving?.045:.016);
     const mount=r.role==="cavalry",h=mount?.54:0;
     if(mount){part("leather",q,0,.44,0,.44,.45,.98);part("leather",q,0,.70,-.5,.23,.36,.33);
       for(const dx of [-.15,.15])for(const dz of [-.34,.34])part("leather",q,dx,.19,dz,.10,.38,.12,q.moving?Math.sin(elapsed/105+r.id+dz)*.4:0);}
     const col=r.kind==="royal"?"royal":"teal",king=r.role==="king";
     part("leather",q,-.10,.22+h,.02,.13,.43,.14,q.moving?Math.sin(elapsed/105+r.id)*.30:0);
     part("leather",q,.10,.22+h,.02,.13,.43,.14,q.moving?-Math.sin(elapsed/105+r.id)*.30:0);
     part(col,q,0,.66+h+bob,0,.40,.47,.29);
     part("skin",q,0,1.00+h+bob,0,.25,.24,.24);
     part(king?"gold":"metal",q,0,1.13+h+bob,0,.30,.15,.29);
     part("metal",q,.28,.63+h+bob,-.12,.10,.56,.07,.3);
     if(r.role==="executioner")part("metal",q,.35,.96+h+bob,-.13,.24,.21,.10,.3);
     if(r.role==="warlord")part("gold",q,.22,.94+h+bob,-.16,.18,.18,.07);
     if(r.role==="shield"||r.role==="royal_guard")part("wood",q,-.28,.70+h+bob,-.18,.29,.46,.10);
     if(r.role==="archer")part("wood",q,-.26,.68+h+bob,-.11,.07,.68,.15,.25);
     if(r.kind==="royal")part("gold",q,0,.78+h+bob,-.16,.24,.07,.04);
   }
   for(const m of Object.values(batches)){m.instanceMatrix.needsUpdate=true;m.visible=m.count>0}
 }
 return {draw};
}
return {formation,entry,create};
});
