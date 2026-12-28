/* Shared Swordplay rigs, with batched opaque meshes; presentation only. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory;else root.ArmyView=factory(root.THREE,root.Swordplay)})(globalThis,function(T,Motion){
"use strict";
const clamp=x=>Math.max(0,Math.min(1,x)),mix=(a,b,t)=>a+(b-a)*t,ease=t=>{t=clamp(t);return t*t*(3-2*t)};
const REINFORCE_MS=5600;
function formation(reserve,royal,prior){
 const records=[];
 function add(roles,x,kind){roles.forEach((role,i)=>records.push({role,kind,x:x+(i%8-3.5)*1.65,z:15+Math.floor(i/8)*1.95,id:records.length}));}
 add(reserve,-8,"reserve");add(royal,8,"royal");
 records.push({role:"king",kind:"royal",x:8,z:13.2,id:records.length});
 if(prior){
   const end=prior.frames.at(-1)[0];let living=0;
   prior.units.slice(0,prior.deployed).forEach((u,i)=>{
     const [x,z,hp]=end[i],r={role:u[1],kind:hp>0?"retired":"fallen",x,z,id:records.length,priorIndex:i};
     if(hp>0){r.from=[x,z];r.x=-8+(living%8-3.5)*1.65;r.z=15+Math.floor(living/8)*1.95;living++;}
     records.push(r);
   });
 }
 return records;
}
// Continuous, eased route through two lanes. Each soldier moves at bounded
// distance-dependent speed instead of crossing a fixed distance per segment.
function pathPose(points,t){
 const lengths=points.slice(1).map((p,i)=>Math.hypot(p[0]-points[i][0],p[1]-points[i][1]));
 const total=lengths.reduce((a,b)=>a+b,0);let d=clamp(t)*total,k=0;
 while(k<lengths.length-1&&d>lengths[k])d-=lengths[k++];
 const a=points[k],b=points[k+1],v=lengths[k]?clamp(d/lengths[k]):0;
 let heading=Math.atan2(b[0]-a[0],b[1]-a[1]);
 if(k>0&&v<.25){const prev=points[k-1],old=Math.atan2(a[0]-prev[0],a[1]-prev[1]);heading=old+Math.atan2(Math.sin(heading-old),Math.cos(heading-old))*ease(v/.25);}
 return {x:mix(a[0],b[0],v),z:mix(a[1],b[1],v),heading};
}
function entry(x,z,rank,ms){
 const lane=rank%2?.69:-.69,side=Math.sign(lane);
 const t=clamp((ms-Math.floor(rank/2)*420)/7500);
 const q=pathPose([[x,z],[side*2.25,-6.2],[side*2.05,-10.1],[lane,-11.45],[lane,-17.4]],ease(t));
 return {...q,moving:t>0&&t<1,visible:t<1,phase:t};
}
function march(start,end,index,elapsed){
 const delay=Math.floor(index/8)*180,t=clamp((elapsed-delay)/(REINFORCE_MS-delay));
 const q=pathPose([start,end],ease(t));
 return {...q,moving:t>0&&t<1,visible:true,phase:t};
}
function create(parent){
 const pool=[],batches=new Map(),identity=new T.Matrix4(),matrix=new T.Matrix4();
 let activeCount=0;
 function getRig(i,royal){
   let a=pool[i];if(a&&a.royal!==royal){parent.remove(a.g);a=null;}
   if(!a){a=Motion.create(parent,0,royal);a.royal=royal;pool[i]=a;}
   return a;
 }
 function draw(records,elapsed,rankOffset=0,entryMs=null,transition=null){
   activeCount=records.length;let rank=rankOffset;
   for(let i=0;i<records.length;i++){
     const r=records[i],a=getRig(i,r.kind==="royal"),role=r.role==="royal_guard"?"shield":r.kind==="royal"?"infantry":r.role;
     if(a.role!==role)Motion.setRole(a,role);
     if(a.crown)Motion.royalRole(a,r.role);
     const fallen=r.kind==="fallen";
     let q={x:r.x,z:r.z,heading:Math.PI,moving:false,visible:true};
     if(fallen&&r.pose){q={...q,x:r.pose.xyz[0],z:r.pose.xyz[2],heading:r.pose.heading};}
     if(!fallen&&r.kind==="retired"&&transition!==null&&r.from)q=march(r.from,[r.x,r.z],r.priorIndex,transition);
     if(!fallen&&entryMs!==null)q=entry(r.x,r.z,rank++,entryMs);
     a.g.visible=q.visible;a.g.position.set(q.x,fallen&&r.pose?r.pose.xyz[1]:0,q.z);a.g.rotation.set(0,q.heading,0);
     if(!q.visible)continue;
     // Idle limbs have a small, staggered update cadence; root travel remains per-frame.
     const tick=Math.floor((elapsed+i*19)/83),injured=fallen&&["sit","kneel","pain"].includes(r.pose?.params?.casualty);
     const key=fallen?("fallen:"+r.id+":"+r.effects+":"+(injured?tick:0)):q.moving?null:tick;
     if(key===null||a.poseKey!==key||a.record!==r){
       Motion.pose(a,fallen?{...(r.pose?.params??{fall:1,fallSide:i%2?1:-1}),contact:null,bind:null,step:0,hit:0,bash:false,casualty:r.effects===false?null:r.pose?.params?.casualty,idle:elapsed,crawlTime:(r.pose?.params?.crawlTime??0)+(injured?Math.max(0,elapsed):0)}:{
         step:q.moving?Math.sin(elapsed/105+i*1.7)*.85:0,idle:elapsed,identity:i,guard:role==="shield"?.35:0});
       a.poseKey=key;a.record=r;
     }
   }
   for(let i=activeCount;i<pool.length;i++)pool[i].g.visible=false;
 }
 // Opaque parts retain the exact original geometry and material. Only their
 // draw submission changes. Transparent shadows stay ordinary meshes.
 function sync(rigs=[]){
   for(const b of batches.values())b.rows.length=0;
   for(const a of [...rigs,...pool.slice(0,activeCount)]){
     if(!a.g.visible)continue;
     a.g.updateMatrixWorld(true);
     a.g.traverseVisible(m=>{
       if(!m.isMesh||m.material.transparent||Array.isArray(m.material))return;
       m.layers.disable(0);
       const key=m.geometry.uuid+":"+m.material.uuid;
       let b=batches.get(key);
       if(!b){b={geometry:m.geometry,material:m.material,rows:[],mesh:null,capacity:0};batches.set(key,b);}
       b.rows.push(m.matrixWorld);
     });
   }
   parent.updateWorldMatrix(true,false);identity.copy(parent.matrixWorld).invert();
   for(const b of batches.values()){
     const n=b.rows.length;
     if(n>b.capacity){if(b.mesh){parent.remove(b.mesh);b.mesh.dispose();}
       b.capacity=Math.max(64,2**Math.ceil(Math.log2(n)));b.mesh=new T.InstancedMesh(b.geometry,b.material,b.capacity);
       b.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);b.mesh.castShadow=false;b.mesh.receiveShadow=false;parent.add(b.mesh);}
     if(!b.mesh)continue;b.mesh.count=n;b.mesh.visible=n>0;
     for(let i=0;i<n;i++){matrix.multiplyMatrices(identity,b.rows[i]);b.mesh.setMatrixAt(i,matrix);}
     if(n){b.mesh.instanceMatrix.needsUpdate=true;b.mesh.computeBoundingSphere();}
   }
 }
 return {draw,sync,witness:()=>({rigs:pool.slice(0,activeCount).map(a=>({role:a.role,visible:a.g.visible,xyz:a.g.position.toArray(),heading:a.g.rotation.y})),batches:[...batches.values()].filter(b=>b.mesh?.visible).length,parts:[...batches.values()].reduce((n,b)=>n+b.rows.length,0)})};
}
return {formation,entry,march,create,REINFORCE_MS};
});
