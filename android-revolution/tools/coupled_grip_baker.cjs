// Shared offline two-socket solver. Runtime remains baked quaternion sampling.
module.exports=function({T,S,r,data,sampleBody,weapon,options={}}){
const B=r.bones,V=(...x)=>new T.Vector3(...x),Q=()=>new T.Quaternion(),clamp=T.MathUtils.clamp;
const n=options.frames??210,duration=data.duration,spacing=data.gripSpacing,leftOffset=data.secondarySocket??-spacing;
const stats={reach:0,wrist:0,roll:0,elbow:180,grip:0};
function armCandidate(side,h,blade,angle,palmRef,jointGuide){
 const origin=B["arm"+side].getWorldPosition(V()),chest=B.spine.getWorldQuaternion(Q());
 const authored=options.elbowGuide?.(side);
 const guide=V(side==="R"?1:-1,-1,-.30).applyQuaternion(chest),l1=S.lengths.upperArm,l2=S.lengths.forearm;
 // A hand socket has a direction and orientation. Use the reflected approved
 // palm as the reference and select only a bounded roll about the hilt.
 const palm=palmRef.clone().applyAxisAngle(blade,angle);
 const wrist=h.clone().addScaledVector(palm,-.055),axis=wrist.clone().sub(origin),d=axis.length();
 if(d>l1+l2-.006||d<.105)return null;
 axis.normalize();const a=(l1*l1-l2*l2+d*d)/(2*d),height=Math.sqrt(l1*l1-a*a);
 // Nearest elbow on the reach circle to a forearm aligned with the socket.
 // Bias toward a low, outward elbow; use a smooth vector projection.
 const ideal=wrist.clone().addScaledVector(palm,-l2).sub(origin);
 const bend=ideal.clone().addScaledVector(axis,-ideal.dot(axis));
 const down=guide.clone().addScaledVector(axis,-guide.dot(axis));
 if(bend.length()<.005||down.length()<.005)return null;
 bend.normalize().addScaledVector(down.normalize(),.21).normalize();
 if(authored&&(!options.optimizeElbowPlane||(options.planeBlend??1)<.999)){
  const desired=B.spine.localToWorld(authored.clone()).sub(origin);desired.addScaledVector(axis,-desired.dot(axis));
  if(desired.lengthSq()<1e-8)return null;
  const weight=(side==="R"?options.rightElbowWeight:undefined)??options.elbowWeight??.85;
  desired.normalize();
  if(options.authoredPlane&&(side==="L"||options.bothAuthoredPlanes)){
   // The authored plane controls the elbow on the two-link reach circle.
   // Soft wrist feedback continuously limits how far it can deviate from
   // the mechanically natural plane, without clipping its time derivative.
   const turn=Math.atan2(axis.dot(bend.clone().cross(desired)),bend.dot(desired));
   const proposed=turn*weight;
   const candidate=bend.clone().applyAxisAngle(axis,proposed);
   const tilt=Math.acos(clamp(((d-a)*axis.dot(palm)-height*candidate.dot(palm))/l2,-1,1));
   const resistance=1/(1+Math.pow(tilt/(.65),6));
   bend.applyAxisAngle(axis,proposed*(.35+.65*resistance));
  }else bend.lerp(desired,weight).normalize();
 }
 if(jointGuide&&authored&&!options.optimizeElbowPlane&&options.smoothAuthoredElbow&&(side==="L"||options.smoothAuthoredRight)){
  const desired=B.spine.localToWorld(jointGuide.clone()).sub(origin);
  desired.addScaledVector(axis,-desired.dot(axis));
  if(desired.lengthSq()>1e-8){
   const turn=Math.atan2(axis.dot(bend.clone().cross(desired.normalize())),bend.dot(desired));
   bend.applyAxisAngle(axis,turn*(side==="R"?(options.rightElbowFilterMix??.82):(options.leftElbowFilterMix??.82))*options.elbowFilterWeight);
  }
 }
 if(jointGuide&&!authored){
  const desired=jointGuide.clone().sub(origin);desired.addScaledVector(axis,-desired.dot(axis));
  if(desired.lengthSq()>1e-8)bend.lerp(desired.normalize(),.65).normalize();
 }
 if(options.optimizeElbowPlane){
  // Offline solve the redundant elbow circle for each candidate wrist roll.
  // Evaluate actual shoulder-local posture and forearm-to-palm angle together;
  // this avoids selecting an inadmissible pole solely from a hand-roll heuristic.
  const inverse=B.spine.matrixWorld.clone().invert(),desired=authored??V(side==="R"?.33:-.33,-.10,.20);
  const sign=side==="R"?1:-1,center=origin.clone().addScaledVector(axis,a);
  const radial=bend.clone(),tangent=axis.clone().cross(radial).normalize();
  function planeCost(theta){
   const radialPose=radial.clone().multiplyScalar(Math.cos(theta)).addScaledVector(tangent,Math.sin(theta));
   const point=center.clone().addScaledVector(radialPose,height),local=point.clone().applyMatrix4(inverse);
   const tilt=palm.angleTo(wrist.clone().sub(point)),high=Math.max(0,local.y-.135),out=Math.max(0,Math.abs(local.x)-.435);
   const inside=Math.max(0,.16-sign*local.x)*Math.max(0,1-Math.abs(local.z)/.23);
   const rightGuide=options.stableElbowFilter&&side==="R";
   return (options.wristCost??120)*tilt*tilt+(rightGuide?600:160)*local.distanceToSquared(desired)+(rightGuide?18000:6500)*high*high+9500*out*out+(rightGuide?22000:10000)*inside*inside+
    (jointGuide?1600*local.distanceToSquared(jointGuide):0);
  }
  let best=0,bestCost=Infinity;
  for(let k=-12;k<12;k++){const t=k*Math.PI/12,c=planeCost(t);if(c<bestCost){best=t;bestCost=c;}}
  for(const step of [Math.PI/36,Math.PI/108,Math.PI/324,Math.PI/972,Math.PI/2916,Math.PI/8748]){const mid=best;for(let k=-2;k<=2;k++){const t=mid+k*step,c=planeCost(t);if(c<bestCost){best=t;bestCost=c;}}}
  bend.copy(radial).applyAxisAngle(axis,best*(options.planeBlend??1));
  if(jointGuide){
   const desired=B.spine.localToWorld(jointGuide.clone()).sub(origin);
   desired.addScaledVector(axis,-desired.dot(axis));
   if(desired.lengthSq()>1e-8){
    const turn=Math.atan2(axis.dot(bend.clone().cross(desired.normalize())),bend.dot(desired));
    if(options.stableElbowFilter){const mix=options.stableElbowMix??1;if(mix===1)bend.copy(desired);else bend.lerp(desired,mix).normalize();}
    else bend.applyAxisAngle(axis,turn*.88*(options.elbowFilterWeight??1));
   }
  }
 }
 const joint=origin.clone().addScaledVector(axis,a).addScaledVector(bend,height),u=joint.clone().sub(origin).normalize(),f=wrist.clone().sub(joint).normalize();
 const handQ=Q().setFromRotationMatrix(new T.Matrix4().makeBasis(blade.clone().cross(palm).normalize(),blade,palm));
 const normal=u.clone().cross(f).normalize(),uy=u.clone().negate(),ly=f.clone().negate();
 const upperQ=Q().setFromRotationMatrix(new T.Matrix4().makeBasis(normal,uy,normal.clone().cross(uy).normalize()));
 const wanted=V(1,0,0).applyQuaternion(handQ);wanted.addScaledVector(ly,-wanted.dot(ly)).normalize();
 const raw=Math.atan2(ly.dot(normal.clone().cross(wanted)),normal.dot(wanted)),roll=1.40*Math.tanh(raw/1.40);
 const x=normal.clone().applyAxisAngle(ly,roll),lowerQ=Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,ly,x.clone().cross(ly).normalize()));
 const tilt=palm.angleTo(f),localElbow=B.spine.worldToLocal(joint.clone()),sign=side==="R"?1:-1;
 const intrusion=Math.max(0,.17-sign*localElbow.x)*Math.max(0,1-Math.abs(localElbow.z)/.30);
 const behind=Math.max(0,-.10-localElbow.z),high=Math.max(0,localElbow.y-.12);
 const knuckle=V(sign,0,0).applyQuaternion(handQ).applyQuaternion(chest.clone().invert());
 const wrong=Math.max(0,.20-sign*knuckle.x);
 const flat=V(0,0,1).applyAxisAngle(V(0,1,0),Math.PI*.23+65*Math.PI/180).applyQuaternion(handQ);
 const edgeCost=side==="R"&&options.edgeNormal?(options.edgeWeight??0)*(1-flat.dot(options.edgeNormal)**2):0;
 const posture=authored?localElbow.distanceToSquared(authored)*(options.postureCost??180):0;
 const highCost=options.limitElbowHeight?(options.elbowHeightCost??3500)*Math.max(0,localElbow.y-(options.elbowCeiling??.22))**2:0;
 const outwardCost=options.elbowOutwardLimit?(options.elbowOutwardCost??2600)*Math.max(0,Math.abs(localElbow.x)-options.elbowOutwardLimit)**2:0;
 const cost=outwardCost+highCost+posture+edgeCost+(options.wristCost??38)*tilt**2+1.8*(raw-roll)**2+(side==="R"?4:.8)*angle**2+(options.stableElbowFilter&&side==="R"?1400:250)*intrusion**2+100*behind**2+60*high**2+120*wrong**2;
 return {angles:[angle],qs:[chest.clone().invert().multiply(upperQ),upperQ.clone().invert().multiply(lowerQ),lowerQ.clone().invert().multiply(handQ)],cost,tilt,roll,elbow:u.clone().negate().angleTo(f),d,h,wrist,joint,localElbow};
}
const capture=()=>[...B.pelvis.position.toArray(),...S.names.flatMap(name=>B[name].quaternion.toArray())].map(x=>Math.round(x*1e7)/1e7);
// Blocking mode: solve only the named authored silhouettes, without interpolation,
// smoothing, contact or timing polish. This stream is never shipped as a playable clip.
if(options.blockPhases){
 let previous={};
 for(const phase of options.blockPhases){
  const {h,blade,palm}=weapon(phase);
  for(const side of ["R","L"]){
   const center=h.clone().addScaledVector(blade,side==="L"?leftOffset:0),choices=[];
   if(options.guardRolls&&(phase===0||phase===1)){const c=armCandidate(side,center,blade,options.guardRolls[side],palm);if(c)choices.push(c);}
   else for(let k=-60;k<60;k++){const c=armCandidate(side,center,blade,k*Math.PI/60,palm);if(c)choices.push(c);}
   if(!choices.length)throw Error("Unreachable blocked pose "+side+" at "+phase);
   const score=c=>c.cost+(previous[side]?40*previous[side].qs.reduce((sum,q,i)=>sum+q.angleTo(c.qs[i])**2,0):0);
   const c=choices.reduce((a,b)=>score(a)<score(b)?a:b);
   ["arm","elbow","hand"].forEach((prefix,k)=>B[prefix+side].quaternion.copy(c.qs[k]));
   r.root.updateMatrixWorld(true);previous[side]=c;
  }
  data.frames.push(capture());
 }
 data.blockPhases=options.blockPhases.slice();
 console.log("BLOCKED_POSES",data.blockPhases);
 return data;
}
const sides=["R","L"],poses=Array.from({length:n+1},(_,i)=>weapon(i/n)),layers={R:[],L:[]};
// Offline full-timeline selection. Sample bounded hand roll about the shared
// hilt; elbow circle solution follows the chosen socket. Continuity costs cover all arm joints.
for(let i=0;i<=n;i++){
 sampleBody(i/n);const h=poses[i].h,blade=poses[i].blade;
 for(const side of sides){
  const center=h.clone().addScaledVector(blade,side==="L"?leftOffset:0),opts=[];
  for(let k=options.fullRoll?-60:side==="R"?-30:0;k<(options.fullRoll?60:side==="R"?1:51);k++){const c=armCandidate(side,center,blade,k*Math.PI/60,poses[i].palm);if(c)opts.push(c);}
  if(options.guardRolls&&(i===0||i===n)){
   const c=armCandidate(side,center,blade,options.guardRolls[side],poses[i].palm);
   opts.splice(0,opts.length,...(c?[c]:[]));
  }
  if(!opts.length)throw Error("Unreachable grip "+side+" "+i);layers[side].push(opts);
 }
}
const tracks={};
for(const side of sides){
 const list=layers[side];for(const c of list[0])c.total=c.cost;
 for(let i=1;i<list.length;i++)for(const c of list[i]){
  let best=Infinity,prev=null;
  for(const p of list[i-1]){
   const score=p.total+c.cost+(side==="R"?120:60)*p.qs[0].angleTo(c.qs[0])**2+(side==="R"?160:80)*p.qs[1].angleTo(c.qs[1])**2+70*p.qs[2].angleTo(c.qs[2])**2;
   if(score<best){best=score;prev=p}
  }c.total=best;c.prev=prev;
 }
 let end=list.at(-1).reduce((a,b)=>a.total<b.total?a:b),angles=[];
 for(let c=end;c;c=c.prev)angles.unshift(c.angles[0]);
 for(let i=1;i<angles.length;i++){while(angles[i]-angles[i-1]>Math.PI)angles[i]-=2*Math.PI;while(angles[i]-angles[i-1]<-Math.PI)angles[i]+=2*Math.PI}
 // Smooth the bounded socket roll, then solve exact wrist/hilt
 // positions again instead of filtering bones independently.
 const radius=side==="R"?(options.smoothRadius??22):(options.leftSmoothRadius??16),sigma=side==="R"?(options.smoothSigma??7.5):(options.leftSmoothSigma??5.5);
 if(Math.abs(angles[0]-angles[n])>.45)throw Error("Guard socket solution changed "+side);
 // Circular filtering avoids a wrist/elbow snap across the loop boundary.
 tracks[side]=angles.map((a,i)=>{
  let sum=0,w=0;for(let j=-radius;j<=radius;j++){const k=(i+j+n)%n,weight=Math.exp(-.5*(j/sigma)**2);sum+=angles[k]*weight;w+=weight}return sum/w;
 });
 if(options.guardRolls){
  tracks[side]=tracks[side].map((a,i)=>{
   const easeFrames=options.guardEase??12,t=Math.min(1,i/easeFrames,(n-i)/easeFrames),w=t*t*(3-2*t);
   return options.guardRolls[side]+(a-options.guardRolls[side])*w;
  });
 }
}
// Filter the redundant elbow location rather than the driven wrist/socket.
const rightElbows=poses.map((pose,i)=>{
 sampleBody(i/n);
 const c=armCandidate("R",pose.h,pose.blade,tracks.R[i],pose.palm);
 if(!c)throw Error("Smoothed grip unreachable R "+i+" "+JSON.stringify({h:pose.h.toArray(),blade:pose.blade.toArray(),palm:pose.palm.toArray(),angle:tracks.R[i],shoulder:B.armR.getWorldPosition(V()).toArray()}));
 return (options.smoothAuthoredRight||options.optimizeElbowPlane)?c.localElbow:c.joint;
});
const elbowGuides=rightElbows.map((p,i)=>{
 const v=V(0,0,0);let w=0;
 const radius=options.stableElbowFilter?(options.stableRadius??42):options.smoothAuthoredRight?22:12,sigma=options.stableElbowFilter?(options.stableSigma??14):options.smoothAuthoredRight?8:4;
 for(let j=-radius;j<=radius;j++){const weight=Math.exp(-.5*(j/sigma)**2);v.addScaledVector(rightElbows[(i+j+n)%n],weight);w+=weight;}
 return v.divideScalar(w);
});
const leftElbowGuides=(options.smoothAuthoredElbow||options.optimizeElbowPlane)?poses.map((pose,i)=>{
 sampleBody(i/n);
 const c=armCandidate("L",pose.h.clone().addScaledVector(pose.blade,leftOffset),pose.blade,tracks.L[i],pose.palm);
 if(!c)throw Error("Unreachable authored left elbow "+i);
 return c.localElbow;
}):null;
const leftFiltered=leftElbowGuides?.map((p,i)=>{
 const v=V(0,0,0);let total=0;
 const radius=options.leftElbowRadius??20,sigma=options.leftElbowSigma??7;
 for(let j=-radius;j<=radius;j++){const weight=Math.exp(-.5*(j/sigma)**2);v.addScaledVector(leftElbowGuides[(i+j+n)%n],weight);total+=weight;}
 return v.divideScalar(total);
});
let maxJump=0,peak=null;
for(let i=0;i<=n;i++){
 sampleBody(i/n);const h=poses[i].h,blade=poses[i].blade,err=[];
 for(const side of sides){
  const center=h.clone().addScaledVector(blade,side==="L"?leftOffset:0),c=armCandidate(side,center,blade,tracks[side][i],poses[i].palm,side==="R"?elbowGuides[i]:leftFiltered?.[i]);if(!c)throw Error("Smoothed grip unreachable "+side+" "+i);
  ["arm","elbow","hand"].forEach((prefix,k)=>B[prefix+side].quaternion.copy(c.qs[k]));r.root.updateMatrixWorld(true);
  const tilt=c.tilt*180/Math.PI;err.push([tilt,tracks[side][i]*180/Math.PI]);stats.wrist=Math.max(stats.wrist,tilt);stats.roll=Math.max(stats.roll,Math.abs(c.roll)*180/Math.PI);stats.elbow=Math.min(stats.elbow,c.elbow*180/Math.PI);stats.reach=Math.max(stats.reach,c.d);stats.grip=Math.max(stats.grip,B["hand"+side].localToWorld(V(0,0,.055)).distanceTo(center));
 }
 if(process.env.DIAG&&i%12===0)console.log(i/n,err.map(a=>a.map(x=>x.toFixed(1))));
 const row=capture();if(i)for(let k=3;k<row.length;k+=4){const prev=data.frames[i-1];if(row.slice(k,k+4).reduce((s,v,j)=>s+v*prev[k+j],0)<0)for(let j=0;j<4;j++)row[k+j]*=-1;const jump=Q().fromArray(row,k).normalize().angleTo(Q().fromArray(prev,k).normalize())*180/Math.PI;if(jump>maxJump){maxJump=jump;peak=[i/n,S.names[(k-3)/4]];}}
 data.frames.push(row);
}
console.log("POSE",stats,"MAX_JUMP",maxJump,peak);
data.frames[n]=data.frames[0].slice();
S.extendGrip(r,options.compactGrip||false);S.setHand(r,"R");
const swordPoints=()=>[...r.sword.localToWorld(V(0,.085,0)).toArray(),...r.sword.localToWorld(V(0,.93,0)).toArray()].map(x=>Math.round(x*1e6)/1e6);
data.blade=data.frames.map((row,i)=>{S.sampleClip(r,data,i/n);return swordPoints()});
const segmentHits=(a,b,p,pad=0)=>{
 const d=b.clone().sub(a),hh=p.height/2+pad;let lo=0,hi=1;
 if(Math.abs(d.y)<1e-9){if(Math.abs(a.y-p.y)>hh)return false}else{const l=(p.y-hh-a.y)/d.y,h=(p.y+hh-a.y)/d.y;lo=Math.max(lo,Math.min(l,h));hi=Math.min(hi,Math.max(l,h));if(lo>hi)return false}
 const u=clamp((-a.x*d.x+(p.z-a.z)*d.z)/(d.x*d.x+d.z*d.z||1),lo,hi);
 return Math.hypot(a.x+u*d.x,a.z+u*d.z-p.z)<=p.radius+pad;
};
const hits=data.blade.map((row,i)=>segmentHits(V(...row.slice(0,3)),V(...row.slice(3)),data.target)?i:-1).filter(i=>i>=0);
if(process.env.DIAG)for(const u of [.29,.38,.40,.45,.49,.53,.56,.60,.68])console.log("BLADE",u,data.blade[Math.round(u*n)]);
console.log("CONTACT",hits.map(i=>i/n));
if(!hits.length||hits[0]/n<(options.contactMin??.40)||hits.at(-1)/n>(options.contactMax??.59)||hits.some((i,j)=>j&&i!==hits[j-1]+1))throw Error("Unexpected pad intersection");
data.contact=[hits[0]/n,hits.at(-1)/n];
const parts=[{...data.target,radius:Math.max(.145,data.target.radius)},{y:(data.target.y+data.target.height/2+.11)/2,z:data.target.z,radius:Math.hypot(.055,.055),height:data.target.y+data.target.height/2-.11},{y:.055,z:data.target.z,radius:Math.hypot(.24,.245),height:.11}];
const segments=[[[0,.085,0],[0,.93,0],.044],[[-.115,.068,0],[.115,.068,0],.029],[[0,options.compactGrip==="blade"?-.08:options.compactGrip?-.190:-.255,0],[0,.068,0],.037],[[0,options.compactGrip==="blade"?-.105:options.compactGrip?-.215:-.28,0],[0,options.compactGrip==="blade"?-.105:options.compactGrip?-.215:-.28,0],.047]];
function solidHit(){return segments.some(([a,b,pad])=>{const A=r.sword.localToWorld(V(...a)),B=r.sword.localToWorld(V(...b));return parts.some(p=>segmentHits(A,B,p,pad))})}
const scan=1920,at=u=>{S.sampleClip(r,data,u);return solidHit()};
let first=-1;for(let i=0;i<=scan;i++)if(at(i/scan)){first=i;break}
if(first<(options.contactMin??.38)*scan-.02*scan||first>(options.contactMax??.59)*scan)throw Error("Unexpected solid contact "+first);
let safe=(first-1)/scan,hit=first/scan;for(let i=0;i<24;i++){const mid=(safe+hit)/2;if(at(mid))hit=mid;else safe=mid}
const stop=safe-(options.solidStopLead??.0015)/duration;
if(at(stop))throw Error("Unsafe solid stop");
const smooth=x=>x*x*(3-2*x),withdrawal={duration:1.0,beats:[[0,"Absorb and withdraw"],[.36,"Return to guard"],[.98,"Guard"]],frames:[]};
// Reverse the known clear approach using a smooth, time-scaled withdrawal.
// The coupled hilt sockets stay locked throughout, including the return.
for(let i=0;i<=120;i++){
 const u=i/120,progress=smooth(u);S.sampleClip(r,data,stop*(1-progress));
 if(solidHit())throw Error("Withdrawal intersects target "+u);withdrawal.frames.push(capture());
}
withdrawal.frames[120]=data.frames[0].slice();data.blocked={stop,withdrawal};
console.log("WITHDRAWAL",stop,stats);
return data;
};
