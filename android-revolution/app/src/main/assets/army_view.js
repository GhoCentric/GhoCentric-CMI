/* Shared Swordplay rigs, with batched opaque meshes; presentation only. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory;else root.ArmyView=factory(root.THREE,root.Swordplay)})(globalThis,function(T,Motion){
"use strict";
const clamp=x=>Math.max(0,Math.min(1,x)),mix=(a,b,t)=>a+(b-a)*t,ease=t=>{t=clamp(t);return t*t*(3-2*t)};
const REINFORCE_MS=5600;
function rallySlot(reserveCount,rank){
 const occupied=Math.ceil(reserveCount/8)*8,slot=occupied+rank;
 return [-8+(slot%8-3.5)*1.65,15+Math.floor(slot/8)*1.95];
}
function rallyPose(start,end,elapsed,heading=Math.PI){
 const distance=Math.hypot(end[0]-start[0],end[1]-start[1]),duration=Math.max(600,distance/2.3*1000+400);
 const t=clamp(elapsed/duration),p=ease(t),q=pathPose([start,end],p);
 const turn=(a,b,u)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*ease(u);
 const speed=distance*6*t*(1-t)/(duration/1000);
 return {...q,heading:t<.15?turn(heading,q.heading,t/.15):t>.85?turn(q.heading,Math.PI,(t-.85)/.15):q.heading,distance:p*distance,speed,moving:speed>.001,phase:t};
}
function formation(reserve,royal,prior,priorReserveCount=reserve.length){
 const records=[];
 function add(roles,x,kind){roles.forEach((role,i)=>records.push({role,kind,x:x+(i%8-3.5)*1.65,z:15+Math.floor(i/8)*1.95,id:records.length}));}
 add(reserve,-8,"reserve");add(royal,8,"royal");
 records.push({role:"king",kind:"royal",x:8,z:13.2,id:records.length});
 if(prior){
   const end=prior.frames.at(-1)[0];let living=0;
   prior.units.slice(0,prior.deployed).forEach((u,i)=>{
     const [x,z,hp]=end[i],r={role:u[1],kind:hp>0?"retired":"fallen",x,z,id:records.length,priorIndex:i};
     if(hp>0){r.from=[x,z];[r.x,r.z]=rallySlot(priorReserveCount,living++);}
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
const ENTRY_SPEED=2.7,ENTRY_GAP=700,RAMP=.35;
function entryRoute(x,z,rank){
 const lane=rank%2?.69:-.69,side=Math.sign(lane);
 const points=[[x,z]];if(z>-6.2)points.push([side*2.25,-6.2]);
 if(z>-10.1)points.push([side*2.05,-10.1]);
 if(z>-10.85)points.push([side*1.95,-10.85]);
 points.push([lane,-11.45],[lane,-17.4]);
 const lengths=points.slice(1).map((p,i)=>Math.hypot(p[0]-points[i][0],p[1]-points[i][1]));
 const length=lengths.reduce((a,b)=>a+b,0),gateDistance=length-lengths.at(-1);
 // Constant travel speed through the gate, with acceleration and deceleration.
 return {points,length,gateTime:(gateDistance<ENTRY_SPEED*RAMP/2?Math.sqrt(2*RAMP*gateDistance/ENTRY_SPEED):gateDistance/ENTRY_SPEED+RAMP/2)*1000,duration:(length/ENTRY_SPEED+RAMP)*1000,delay:0};
}
function entryPlan(records){
 const arrival=[-Infinity,-Infinity],routes=records.map((r,i)=>{
   const route=entryRoute(r.x,r.z,i),lane=i%2;
   route.delay=Math.max(0,arrival[lane]+ENTRY_GAP-route.gateTime);
   arrival[lane]=route.delay+route.gateTime;return route;
 });
 return {routes,duration:Math.max(0,...routes.map(r=>r.delay+r.duration))+100};
}
function entry(x,z,rank,ms,route=null){
 if(!route){route=entryRoute(x,z,rank);route.delay=Math.floor(rank/2)*ENTRY_GAP;}
 const t=Math.max(0,Math.min(route.duration/1000,(ms-route.delay)/1000)),end=route.duration/1000;
 const speed=ENTRY_SPEED*Math.min(1,t/RAMP,(end-t)/RAMP);
 const distance=t<RAMP?ENTRY_SPEED*t*t/(2*RAMP):t>end-RAMP?route.length-ENTRY_SPEED*(end-t)**2/(2*RAMP):ENTRY_SPEED*(t-RAMP/2);
 const q=pathPose(route.points,clamp(distance/route.length));
 return {...q,distance,speed,moving:speed>.001,visible:t<end,phase:t/end};
}
function gait(q,role,identity){return {step:q.moving?Math.sin(q.distance*(role==="cavalry"?6.2:9.2)+identity*1.7)*Math.min(1,q.speed/1.8):0,
 gallop:role==="cavalry"?{phase:q.distance*6.2+identity*1.7,weight:Math.min(1,q.speed/ENTRY_SPEED)}:null};}
function march(start,end,index,elapsed){
 const delay=Math.floor(index/8)*180,t=clamp((elapsed-delay)/(REINFORCE_MS-delay));
 const q=pathPose([start,end],ease(t));
 return {...q,moving:t>0&&t<1,visible:true,phase:t};
}
function create(parent){
 const pool=[],batches=new Map(),identity=new T.Matrix4(),matrix=new T.Matrix4();
 let activeCount=0;const cache=new WeakMap();let rebuilds=0,reused=0,uploads=0;
 function getRig(i,royal){
   let a=pool[i];if(a&&a.royal!==royal){parent.remove(a.g);a=null;}
   if(!a){a=Motion.create(parent,0,royal);a.royal=royal;pool[i]=a;}
   return a;
 }
 function draw(records,elapsed,rankOffset=0,entryMs=null,transition=null,plan=null,idlePose=125){
   activeCount=records.length;let rank=rankOffset;
   for(let i=0;i<records.length;i++){
     const r=records[i],a=getRig(i,r.kind==="royal"),role=r.role==="royal_guard"?"shield":r.kind==="royal"?"infantry":r.role;
     if(a.role!==role)Motion.setRole(a,role);
     const blade=r.pose?.blade??r.blade??0;Motion.tintSword(a,r.effects===false?0:blade>=3?2:blade>0?1:0);
     if(a.crown)Motion.royalRole(a,r.role);
     const fallen=r.kind==="fallen";
     let q={x:r.x,z:r.z,heading:Math.PI,moving:false,visible:true};
     if(fallen&&r.pose){q={...q,x:r.pose.xyz[0],z:r.pose.xyz[2],heading:r.pose.heading};}
     if(!fallen&&r.kind==="retired"&&transition!==null&&r.from)q=march(r.from,[r.x,r.z],r.priorIndex,transition);
     if(!fallen&&entryMs!==null){q=entry(r.x,r.z,rank,entryMs,plan?.routes[rank]);rank++;}
     a.g.visible=q.visible;a.g.position.set(q.x,fallen&&r.pose?r.pose.xyz[1]:0,q.z);a.g.rotation.set(0,q.heading,0);
     if(!q.visible)continue;
     // Idle limbs have a small, staggered update cadence; root travel remains per-frame.
     const tick=Math.floor((elapsed+i*19)/idlePose),injured=fallen&&["sit","kneel","pain"].includes(r.pose?.params?.casualty);
     const key=fallen?("fallen:"+r.id+":"+r.effects+":"+(injured?tick:0)):q.moving?null:tick;
     if(key===null||a.poseKey!==key||a.record!==r){
       Motion.pose(a,fallen?{...(r.pose?.params??{fall:1,fallSide:i%2?1:-1}),contact:null,bind:null,step:0,hit:0,bash:false,casualty:r.effects===false?null:r.pose?.params?.casualty,idle:elapsed,crawlTime:(r.pose?.params?.crawlTime??0)+(injured?Math.max(0,elapsed):0)}:{
         ...(entryMs!==null&&!fallen?gait(q,role,i):{step:q.moving?Math.sin(elapsed/105+i*1.7)*.85:0}),idle:elapsed,identity:i,guard:role==="shield"?.35:0});
       a.poseKey=key;a.record=r;
     }
   }
   for(let i=activeCount;i<pool.length;i++)pool[i].g.visible=false;
 }
 // Opaque parts retain the exact original geometry and material. Only their
 // draw submission changes. Transparent shadows stay ordinary meshes.
 function sync(rigs=[]){
   rebuilds=0;reused=0;uploads=0;
   for(const b of batches.values())b.rows.length=0;
   parent.updateWorldMatrix(true,false);identity.copy(parent.matrixWorld).invert();
   for(const a of [...rigs,...pool.slice(0,activeCount)]){
     if(!a.g.visible)continue;
     const p=a.g.position,r=a.g.quaternion,sc=a.g.scale;
     const state=[a.poseRevision??0,p.x,p.y,p.z,r.x,r.y,r.z,r.w,sc.x,sc.y,sc.z];
     let saved=cache.get(a);
     if(!saved||state.some((v,i)=>v!==saved.state[i])||!saved.parent.equals(identity)){
       a.g.updateMatrixWorld(true);const rows=[];
       a.g.traverseVisible(m=>{
         if(!m.isMesh||m.material.transparent||Array.isArray(m.material))return;
         m.layers.disable(0);
         const key=m.geometry.uuid+":"+m.material.uuid;
         let b=batches.get(key);
         if(!b){b={geometry:m.geometry,material:m.material,rows:[],previous:[],mesh:null,capacity:0};batches.set(key,b);}
         rows.push({b,matrix:new T.Matrix4().multiplyMatrices(identity,m.matrixWorld)});
       });
       saved={state,rows,parent:identity.clone()};cache.set(a,saved);rebuilds++;
     }else reused++;
     for(const row of saved.rows)row.b.rows.push(row.matrix);
   }
   for(const b of batches.values()){
     const n=b.rows.length;
     if(n>b.capacity){if(b.mesh){parent.remove(b.mesh);b.mesh.dispose();}
       b.capacity=Math.max(64,2**Math.ceil(Math.log2(n)));b.mesh=new T.InstancedMesh(b.geometry,b.material,b.capacity);
       b.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);b.mesh.castShadow=false;b.mesh.receiveShadow=false;parent.add(b.mesh);b.previous=[];}
     if(!b.mesh)continue;
     let dirty=n!==b.previous.length;
     b.mesh.count=n;b.mesh.visible=n>0;
     for(let i=0;i<n;i++)if(b.previous[i]!==b.rows[i]&&!b.previous[i]?.equals(b.rows[i])){b.mesh.setMatrixAt(i,b.rows[i]);dirty=true;uploads++;}
     if(dirty&&n){b.mesh.instanceMatrix.needsUpdate=true;b.mesh.computeBoundingSphere();}
     b.previous=b.rows.slice();
   }
 }
 function focusFor(kind){
   let x=0,z=0,n=0;
   for(let i=0;i<activeCount;i++){const a=pool[i];if(a.g.visible&&(kind==="king"?a.record?.role==="king":a.record?.kind===kind)){x+=a.g.position.x;z+=a.g.position.z;n++;}}
   return n?{x:x/n,z:z/n,n}:null;
 }
 return {draw,sync,focusFor,witness:()=>({rebuilds,reused,uploads,rigs:pool.slice(0,activeCount).map(a=>({role:a.role,visible:a.g.visible,xyz:a.g.position.toArray(),heading:a.g.rotation.y})),batches:[...batches.values()].filter(b=>b.mesh?.visible).length,parts:[...batches.values()].reduce((n,b)=>n+b.rows.length,0)})};
}
return {rallySlot,rallyPose,formation,entry,entryPlan,gait,march,create,REINFORCE_MS,ENTRY_SPEED,ENTRY_GAP};
});
