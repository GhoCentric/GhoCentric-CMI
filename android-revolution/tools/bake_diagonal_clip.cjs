// Build 30: bounded-grip diagonal cut with offline temporal smoothing; no runtime IK.
const fs=require("node:fs"),path=require("node:path");
const root=path.join(__dirname,"../app/src/main/assets/"),T=require(root+"vendor/three.min.js"),M=require(root+"swordplay.js")(T),D=require(root+"skeletal_clips.js"),S=require(root+"skeletal_lab.js")(T,M,D);
const r=S.create(new T.Scene()),B=r.bones,V=(a=[])=>new T.Vector3(...a),Q=(x,y,z)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,"YXZ")),quat=()=>new T.Quaternion();
const data={frames:[],duration:1.75,beats:[[0,"Guard"],[.1,"Load"],[.33,"Drive"],[.50,"Through target"],[.57,"Follow-through"],[.72,"Recover"],[.98,"Guard"]]};
const track=(keys,t)=>{
 let i=0;while(i<keys.length-2&&t>keys[i+1][0])i++;
 const a=keys[i],b=keys[i+1],h=b[0]-a[0],u=T.MathUtils.clamp((t-a[0])/h,0,1);
 const slope=(k,j)=>{if(k===0||k===keys.length-1)return 0;const l=keys[k-1],m=keys[k],r=keys[k+1],d1=(m[j]-l[j])/(m[0]-l[0]),d2=(r[j]-m[j])/(r[0]-m[0]);return d1*d2<=0?0:2*d1*d2/(d1+d2)};
 return a.slice(1).map((v,k)=>{let j=k+1;return (2*u**3-3*u*u+1)*v+(u**3-2*u*u+u)*h*slope(i,j)+(-2*u**3+3*u*u)*b[j]+(u**3-u*u)*h*slope(i+1,j)});
};
// Original full-body acting keys. Author right-side coordinates, then reflect
// all skeletal channels, weighted geometry and weapon so the grip is opposite.
const body=[
 [0, .00,.665,.00,  .04,-.05,.00, .01,.05,.00, .00,0,0],
 [.11,.025,.662,-.04, .02,.18,-.04, -.04,.22,-.05, .02,-.25,0],
 [.24,.055,.647,-.06, -.02,.40,-.07, -.08,.32,-.10, .03,-.42,.05],
 [.33,.06,.65,-.045, .01,.43,-.08, -.06,.35,-.09, .03,-.48,.04],
 [.43,.025,.65,.015, .07,.20,-.02, .08,.12,-.02, -.02,-.20,0],
 [.50,-.036,.632,.08, .14,-.30,.06, .11,-.38,.03, -.08,.48,-.02],
 [.58,-.087,.614,.105, .15,-.55,.11, .18,-.52,.12, -.12,.72,-.04],
 [.69,-.087,.616,.105, .12,-.55,.09, .12,-.50,.10, -.08,.67,-.04],
 [.84,-.045,.645,.06, .07,-.26,.03, .05,-.14,.03, -.02,.28,0],
 [1,.00,.665,.00, .04,-.05,.00, .01,.05,.00,.00,0,0]
];
const arms=[
 [0, .34,.61,.23, .31,.81,-.01, .15,.44,.88],
 [.12,.45,.98,.06, .40,.88,-.10, .52,.81,-.25],
 [.25,.59,1.33,-.19, .46,1.18,-.21, .30,.93,-.22],
 [.33,.62,1.36,-.18, .47,1.22,-.20, .28,.94,-.17],
 [.40,.58,1.30,.22, .42,1.17,.04, .55,.80,.20],
 [.46,.39,.95,.56, .37,1.04,.36, .75,.25,.61],
 [.50,.12,.70,.62, .25,.95,.42, -.12,-.04,.99],
 [.57,-.25,.69,.59, .01,.92,.43, -.76,-.32,.55],
 [.65,-.36,.70,.37, -.12,.78,.27, -.83,-.33,.44],
 [.69,-.32,.70,.35, -.12,.76,.25, -.90,-.25,.28],
 [.81,-.17,.68,.13, -.02,.79,.04, -.70,.70,-.10],
 [.87,.00,.66,.15, .11,.80,.01, .00,1.0,-.10],
 [.93,.25,.61,.17, .20,.80,-.02, .48,.74,.40],
 [1,.34,.61,.23, .31,.81,-.01, .15,.44,.88]
];
// Free hand follows the chest, rather than a world-space point that
// drags the elbow across the torso or up into an akimbo pose.
const off=[
 [0,-.300,-.385,.055], [.24,-.315,-.325,.155], [.33,-.320,-.310,.155],
 [.46,-.330,-.350,.120], [.58,-.320,-.380,-.025], [.69,-.310,-.390,-.025],
 [.84,-.300,-.385,.035], [1,-.300,-.385,.055]
];
const left=V([-.185,.075,.185]),right=V([.203,.075,-.14]);
let footClamp=0,offClamp=0;
function solve(origin,goal,guide,l1,l2){
 const axis=goal.clone().sub(origin),raw=axis.length();let d=T.MathUtils.clamp(raw,Math.abs(l1-l2)+.002,l1+l2-.006);
 axis.normalize();const w=origin.clone().addScaledVector(axis,d),a=(l1*l1-l2*l2+d*d)/(2*d),h=Math.sqrt(l1*l1-a*a),bend=guide.clone().addScaledVector(axis,-guide.dot(axis));if(bend.length()<.005)throw Error("singular bend");bend.normalize();return {axis,w,a,h,bend,clamped:Math.abs(raw-d)>1e-6};
}
function posePair(upper,lower,end,goal,guide,l1,l2,endQ){
 r.root.updateMatrixWorld(true);const origin=upper.getWorldPosition(V()),s=solve(origin,goal,guide,l1,l2);
 const joint=origin.clone().addScaledVector(s.axis,s.a).addScaledVector(s.bend,s.h),normal=s.axis.clone().cross(s.bend).normalize();
 const ori=(d)=>{const y=d.normalize().negate(),z=normal.clone().cross(y).normalize();return quat().setFromRotationMatrix(new T.Matrix4().makeBasis(normal,y,z));};
 const u=ori(joint.clone().sub(origin)),l=ori(s.w.clone().sub(joint));upper.quaternion.copy(upper.parent.getWorldQuaternion(quat()).invert().multiply(u));lower.quaternion.copy(u.clone().invert().multiply(l));end.quaternion.copy(endQ?l.clone().invert().multiply(endQ):Q(.08,0,0));r.root.updateMatrixWorld(true);return s.clamped;
}
function poseBody(t){
 const smooth=(a,b,x)=>{const u=T.MathUtils.clamp((x-a)/(b-a),0,1);return u*u*(3-2*u)};
 const lead=.019*smooth(.28,.39,t)*(1-smooth(.58,.70,t));
 const [x,y,z,px,py,pz]=track(body,Math.min(1,t+lead));
 const [,,,,,,sx,sy,sz,hx,hy,hz]=track(body,t);
 B.pelvis.position.set(x,y,z);B.pelvis.quaternion.copy(Q(px,py,pz));B.spine.quaternion.copy(Q(sx,sy,sz));B.head.quaternion.copy(Q(hx,hy,hz));r.root.updateMatrixWorld(true);
 footClamp+=posePair(B.thighL,B.kneeL,B.footL,left,V([-.10,0,1]),S.lengths.thigh,S.lengths.shin,Q(0,-.10,0))?1:0;
 footClamp+=posePair(B.thighR,B.kneeR,B.footR,right,V([.20,0,1]),S.lengths.thigh,S.lengths.shin,Q(0,.36,0))?1:0;
 const goal=B.spine.localToWorld(V(track(off,t)));
 offClamp+=posePair(B.armL,B.elbowL,B.handL,goal,V([-.09,-1,-.67]).applyQuaternion(B.spine.getWorldQuaternion(quat())),S.lengths.upperArm,S.lengths.forearm,null)?1:0;
}
const n=210,layers=[],anchorIndices=[],baseFrames=[],armNames=["armR","elbowR","handR"];
function capture(){return [...B.pelvis.position.toArray(),...S.names.flatMap(x=>B[x].quaternion.toArray())]}
const offsets=[0,-.08,.08,-.16,.16],twistLimit=1.40,angleLimit=.37;
// Exact accepted Build 28 diagonal guard, in the authoring right-side
// coordinate convention. Retain it at both ends of the new swing.
const guardArm=[-.0261825,-.0086335,.1033814,.9942596,-.3885499,.1287523,-.0549301,.9107329,.8249578,0,0,.5651943];
for(let i=0;i<=n;i++){
 const t=i/n;S.sample(r,"slash",0);poseBody(t);
 const spineInv=B.spine.getWorldQuaternion(quat()).invert(),origin=B.armR.getWorldPosition(V()),row=track(arms,t),goal=V(row.slice(0,3)),elbowGuide=V(row.slice(3,6)),blade=V(row.slice(6,9)).normalize();
 baseFrames.push(capture());if(i%5!==0&&i!==n)continue;anchorIndices.push(i);const candidates=[];
 const clearance=[["kneeL",.19],["kneeR",.19],["head",.26],["spine",.26],["pelvis",.26]].map(([name,min])=>[B[name].getWorldPosition(V()),min]);
 if(i===0||i===n){
  layers.push([{qs:[0,4,8].map(k=>quat().fromArray(guardArm,k).normalize()),cost:0}]);continue;
 }
 // Search a small wrist neighborhood and both reasonable elbow planes. The
 // blade no longer determines an unrestricted forearm roll.
 for(const dx of offsets)for(const dy of offsets)for(const dz of offsets){
  const target=goal.clone().add(V([dx,dy,dz]));
  const distance=target.distanceTo(origin);
  if(distance>S.lengths.upperArm+S.lengths.forearm-.006||distance<.16)continue;
  if(t>=.45&&t<=.66&&distance<.415)continue;
  const s=solve(origin,target,V([0,-1,0]),S.lengths.upperArm,S.lengths.forearm);
  for(let k=-24;k<24;k++){
   const bend=s.bend.clone().applyAxisAngle(s.axis,k*Math.PI/24),joint=origin.clone().addScaledVector(s.axis,s.a).addScaledVector(bend,s.h),upperDir=joint.clone().sub(origin).normalize(),fore=s.w.clone().sub(joint).normalize();
   const normal=s.axis.clone().cross(bend).normalize(),uy=upperDir.clone().negate(),uz=normal.clone().cross(uy).normalize();
   const upperQ=quat().setFromRotationMatrix(new T.Matrix4().makeBasis(normal,uy,uz));
   const y=fore.clone().negate(),side=blade.clone().addScaledVector(fore,-blade.dot(fore));if(side.lengthSq()<.0001)continue;side.normalize();
   const desiredX=y.clone().cross(side).normalize();
   const roll=Math.atan2(y.dot(normal.clone().cross(desiredX)),normal.dot(desiredX));
   for(const bounded of [...new Set([T.MathUtils.clamp(roll,-twistLimit,twistLimit),-twistLimit,0,twistLimit])]){
   const x=normal.clone().applyAxisAngle(y,bounded),z=x.clone().cross(y).normalize();
   const lowerQ=quat().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
   const requestedTilt=Math.atan2(fore.dot(blade),z.dot(blade)),limited=T.MathUtils.clamp(requestedTilt,-angleLimit,angleLimit);
   const actualBlade=z.clone().multiplyScalar(Math.cos(limited)).addScaledVector(fore,Math.sin(limited));
   const palm=fore.clone().addScaledVector(actualBlade,-fore.dot(actualBlade)).normalize(),gx=actualBlade.clone().cross(palm).normalize(),handQ=quat().setFromRotationMatrix(new T.Matrix4().makeBasis(gx,actualBlade,palm));
   const qs=[spineInv.clone().multiply(upperQ),upperQ.clone().invert().multiply(lowerQ),lowerQ.clone().invert().multiply(handQ)],tilt=palm.angleTo(fore);
   const localElbow=B.spine.worldToLocal(joint.clone()),localW=B.spine.worldToLocal(s.w.clone());
   const intrusion=Math.max(0,.20-localElbow.x)*Math.max(0,1-Math.abs(localElbow.z)/.28);
   if(localElbow.x<.14&&Math.abs(localElbow.z)<.23||Math.abs(localW.x)<.18&&Math.abs(localW.z)<.23)continue;
   const tip=s.w.clone().addScaledVector(palm,.055).addScaledVector(actualBlade,.93);
   if(tip.y<.10)continue;
   const error=actualBlade.angleTo(blade),tipGoal=goal.clone().addScaledVector(blade,.93);
   const start=s.w.clone().addScaledVector(palm,.055).addScaledVector(actualBlade,.085);
   const pad=V([0,.70,1.16]),seg=tip.clone().sub(start);
   const near=start.clone().addScaledVector(seg,T.MathUtils.clamp(pad.clone().sub(start).dot(seg)/seg.lengthSq(),0,1));
   const selfCost=clearance.reduce((cost,[center,min])=>{
    const near=start.clone().addScaledVector(seg,T.MathUtils.clamp(center.clone().sub(start).dot(seg)/seg.lengthSq(),0,1));
    return cost+400*Math.max(0,min-near.distanceTo(center))**2;
   },0);
   const contactDist=near.distanceTo(pad),late=t>.72&&t<.97?Math.max(0,.38-contactDist)**2*1400:0;
   // Exact through-target beat must actually reach the pad; drive may change
   // direction slightly to accommodate the new anatomy.
   const contactCost=t>=.49&&t<=.51?150*contactDist**2:0;
   const cost=20*s.w.distanceToSquared(goal)+15*joint.distanceToSquared(elbowGuide)+20*intrusion**2+6*tip.distanceToSquared(tipGoal)+4*error**2+.35*tilt**2+.22*bounded**2+late+contactCost+selfCost;
   candidates.push({qs,cost,bucket:[dx,dy,dz,Math.sign(bounded),Math.floor(k/8)].join()});
   }
  }
 }
 if(!candidates.length)throw Error("No anatomical grip candidate at "+t);
 candidates.sort((a,b)=>a.cost-b.cost);
 // Keep alternatives across the elbow/hand neighborhood to avoid a local
 // cost optimum producing a sudden flip when the sword changes direction.
 const buckets=new Map(),diverse=[];
 for(const c of candidates){const count=buckets.get(c.bucket)||0;if(count>=1)continue;buckets.set(c.bucket,count+1);diverse.push(c);if(diverse.length>=350)break}
 layers.push(diverse);
}
const first=layers[0][0];
for(const c of layers[0])c.total=c===first?c.cost:Infinity;
for(let i=1;i<layers.length;i++)for(const c of layers[i]){
 let best=Infinity,pick=null;for(const p of layers[i-1]){
  const v=p.total+c.cost+24*p.qs[0].angleTo(c.qs[0])**2+32*p.qs[1].angleTo(c.qs[1])**2+12*p.qs[2].angleTo(c.qs[2])**2;if(v<best){best=v;pick=p}
 }c.total=best;c.prev=pick;
}
const anchors=[];let c=layers.at(-1)[0];for(;c;c=c.prev)anchors.unshift(c);
if(anchors.length!==anchorIndices.length)throw Error("Incomplete grip track");
// Keep every local quaternion on a continuous hemisphere. Normalized
// cubic interpolation across authored keys removes velocity steps at the
// 5-sample key boundaries; the runtime still plays ordinary baked samples.
for(let i=1;i<anchors.length;i++)for(let k=0;k<3;k++){
 const q=anchors[i].qs[k];if(q.dot(anchors[i-1].qs[k])<0)q.set(-q.x,-q.y,-q.z,-q.w);
}
function smoothArm(k,j,w){
 const a=anchors[k].qs[j].toArray(),b=anchors[k+1].qs[j].toArray(),
  prev=anchors[Math.max(0,k-1)].qs[j].toArray(),next=anchors[Math.min(anchors.length-1,k+2)].qs[j].toArray();
 const z=w*w,z3=z*w;
 return quat().fromArray(a.map((v,i)=>{
  const m=k===0?0:(b[i]-prev[i])*.5,n=k+1===anchors.length-1?0:(next[i]-a[i])*.5;
  return (2*z3-3*z+1)*v+(z3-2*z+w)*m+(-2*z3+3*z)*b[i]+(z3-z)*n;
 })).normalize();
}
const chosen=[];
for(let i=0;i<=n;i++){
 const k=Math.min(anchors.length-2,Math.floor(i/5)),w=(i-anchorIndices[k])/(anchorIndices[k+1]-anchorIndices[k]);
 chosen.push(anchors[k].qs.map((q,j)=>smoothArm(k,j,w)));
}
let maxJump=[0,0,0];for(let i=0;i<=n;i++){
 const row=baseFrames[i];for(let k=0;k<3;k++){let o=3+4*S.names.indexOf(armNames[k]);row.splice(o,4,...chosen[i][k].toArray());if(i)maxJump[k]=Math.max(maxJump[k],chosen[i-1][k].angleTo(chosen[i][k])*180/Math.PI)}
 const newRow=[-row[0],row[1],row[2]];
 for(const name of S.names){const source=name.endsWith("L")?name.slice(0,-1)+"R":name.endsWith("R")?name.slice(0,-1)+"L":name;const o=3+4*S.names.indexOf(source),[x,y,z,w]=row.slice(o,o+4);newRow.push(x,-y,-z,w)}
 if(i)for(let k=3;k<newRow.length;k+=4)if(newRow.slice(k,k+4).reduce((s,v,j)=>s+v*data.frames[i-1][k+j],0)<0)for(let j=0;j<4;j++)newRow[k+j]*=-1;
 data.frames.push(newRow);
}
if(offClamp||footClamp||Math.max(...maxJump)>9)throw Error(JSON.stringify({offClamp,footClamp,maxJump}));
data.frames=data.frames.map(row=>row.map(x=>Math.round(x*1e7)/1e7));
for(const i of [0,n])for(let j=0;j<12;j++){const sign=j%4===1||j%4===2?-1:1;const k=15+j;data.frames[i][k]=guardArm[j]*sign;}
// Choose the same representation at the final arm keys as the preceding sample.
for(let k=15;k<27;k+=4)if(data.frames[n].slice(k,k+4).reduce((s,v,j)=>s+v*data.frames[n-1][k+j],0)<0)for(let j=0;j<4;j++)data.frames[n][k+j]*=-1;
// Symmetric offline low-pass of only the mirrored weapon-arm rotations.
// Hemisphere-aligned quaternion averages with reflected edges and exact guard correction.
// Apply after rounding and pinning the Build 29 endpoints; no runtime work.
function polishGrip(frames, sigma=3.5){
 const source=frames.map(row=>row.slice()),radius=Math.ceil(3*sigma),last=frames.length-1;
 const correctionSpan=2*radius;
 for(const name of ["armL","elbowL","handL"]){
  const o=3+4*S.names.indexOf(name);
  const filtered=source.map((row,i)=>{
   const center=quat().fromArray(row,o).normalize(),sum=[0,0,0,0];
   for(let j=-radius;j<=radius;j++){
    // Reflect the track at the endpoints to obtain zero endpoint velocity.
    const index=i+j<0?-(i+j):i+j>last?2*last-i-j:i+j;
    const q=quat().fromArray(source[index],o).normalize();
    const weight=Math.exp(-.5*(j/sigma)**2)*(center.dot(q)<0?-1:1);
    q.toArray().forEach((x,k)=>sum[k]+=weight*x);
   }
   return quat().fromArray(sum).normalize();
  });
  const correction=[0,last].map(i=>quat().fromArray(source[i],o).normalize().multiply(filtered[i].clone().invert()));
  for(let i=1;i<last;i++){
   const dist=Math.min(i,last-i),x=Math.min(1,dist/correctionSpan),w=1-x*x*(3-2*x);
   const adjust=quat().slerp(correction[i<last/2?0:1],w);
   const posed=adjust.multiply(filtered[i]).normalize();
   if(posed.angleTo(quat().fromArray(source[i],o).normalize())>8.5*Math.PI/180)throw Error("Polish exceeds accepted pose envelope");
   frames[i].splice(o,4,...posed.toArray().map(x=>Math.round(x*1e7)/1e7));
  }
 }
}
polishGrip(data.frames);
S.setHand(r,"L");
data.blade=data.frames.map((row,i)=>{S.sampleClip(r,data,i/n);return [...r.sword.localToWorld(V([0,.085,0])).toArray(),...r.sword.localToWorld(V([0,.93,0])).toArray()].map(x=>Math.round(x*1e6)/1e6)});
// A fixed cylindrical practice pad. Test the actual blade segment against
// the cylindrical volume; use the first intersecting baked sample.
data.target={y:.70,z:1.16,radius:.14,height:.42};
function intersects(row){
 const [ax,ay,az,bx,by,bz]=row,{y,z,radius,height}=data.target,dx=bx-ax,dy=by-ay,dz=bz-az;
 let lo=0,hi=1;
 if(Math.abs(dy)<1e-9){if(Math.abs(ay-y)>height/2)return false}
 else{const a=(y-height/2-ay)/dy,b=(y+height/2-ay)/dy;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));if(lo>hi)return false}
 const u=T.MathUtils.clamp((-ax*dx+(z-az)*dz)/(dx*dx+dz*dz||1),lo,hi);
 return Math.hypot(ax+u*dx,az+u*dz-z)<=radius;
}
const hits=data.blade.map((row,i)=>intersects(row)?i:-1).filter(i=>i>=0);
if(!hits.length||hits[0]/n<.44||hits.at(-1)/n>.57||hits.some((i,j)=>j&&i!==hits[j-1]+1))throw Error("Unexpected pad intersection "+JSON.stringify(hits));
data.contact=[hits[0]/n,hits.at(-1)/n];
// Solid practice target: conservative collision envelope for the entire
// sword (blade, guard, grip and pommel), including pad bands, stand and base.
// Sample the real interpolated pose rather than linearized blade telemetry.
const solidParts=[
 {y:data.target.y,z:data.target.z,radius:.145,height:data.target.height},
 {y:(data.target.y+data.target.height/2+.11)/2,z:data.target.z,radius:Math.hypot(.055,.055),height:data.target.y+data.target.height/2-.11},
 {y:.055,z:data.target.z,radius:Math.hypot(.24,.245),height:.11}
];
const swordSegments=[
 [[0,.085,0],[0,.93,0],.044],
 [[-.115,.068,0],[.115,.068,0],.029],
 [[0,-.13,0],[0,.068,0],.037],
 [[0,-.15,0],[0,-.15,0],.047]
];
function segmentHits(a,b,part,padding){
 const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,hh=part.height/2+padding;
 let lo=0,hi=1;
 if(Math.abs(dy)<1e-9){if(Math.abs(a.y-part.y)>hh)return false}
 else{const l=(part.y-hh-a.y)/dy,h=(part.y+hh-a.y)/dy;lo=Math.max(lo,Math.min(l,h));hi=Math.min(hi,Math.max(l,h));if(lo>hi)return false}
 const u=T.MathUtils.clamp((-a.x*dx+(part.z-a.z)*dz)/(dx*dx+dz*dz||1),lo,hi);
 return Math.hypot(a.x+u*dx,a.z+u*dz-part.z)<=part.radius+padding;
}
function solidHit(){
 return swordSegments.some(([a,b,radius])=>{const v=r.sword.localToWorld(V(a)),w=r.sword.localToWorld(V(b));return solidParts.some(part=>segmentHits(v,w,part,radius));});
}
const scan=1680,at=u=>{S.sampleClip(r,data,u);return solidHit()};
let firstHit=-1;
for(let i=0;i<=scan;i++)if(at(i/scan)){firstHit=i;break}
if(firstHit<.40*scan||firstHit>.56*scan)throw Error("Unexpected solid target approach "+firstHit);
let safe=(firstHit-1)/scan,hit=firstHit/scan;
for(let i=0;i<22;i++){const mid=(safe+hit)/2;if(at(mid))hit=mid;else safe=mid}
// A 1.5 ms allowance protects against the sampled envelope and roundoff.
const stop=Math.max(0,safe-.0015/data.duration),withdrawAt=stop-.065;
if(at(stop))throw Error("Solid stop intersects target");
const snap=()=>capture().map(x=>Math.round(x*1e7)/1e7),eased=x=>x*x*(3-2*x);
S.sampleClip(r,data,withdrawAt);const pulled=snap(),guard=data.frames[0];
const withdrawal={duration:.86,beats:[[0,"Absorb and withdraw"],[.32,"Return to guard"],[.98,"Guard"]],frames:[]};
for(let i=0;i<=104;i++){
 const u=i/104;
 if(u<=.32)S.sampleClip(r,data,stop+(withdrawAt-stop)*eased(u/.32));
 else{
  const w=eased((u-.32)/.68);
  // Return body/feet along the already planted track, but bring the
  // weapon arm directly to its relaxed guard instead of replaying the load.
  S.sampleClip(r,data,withdrawAt*(1-w));
  for(const name of ["armL","elbowL","handL"]){
   const o=3+4*S.names.indexOf(name);
   B[name].quaternion.copy(quat().fromArray(pulled,o).slerp(quat().fromArray(guard,o),w).normalize());
  }
  r.root.updateMatrixWorld(true);r.skeleton.update();
 }
 if(solidHit())throw Error("Withdrawal re-enters solid target at "+u);
 if(r.sword.localToWorld(V([0,.93,0])).y<.08)throw Error("Withdrawal hits floor");
 withdrawal.frames.push(snap());
}
data.blocked={stop,withdrawal};
// Validate the actual interpolated rig, not the intended authoring roll.
let maxTwist=0,maxTilt=0,maxInward=-Infinity;
function checkGrip(drive){
 const world=(name,v)=>V(v).applyQuaternion(B[name].getWorldQuaternion(quat()));
 const fore=B.handL.getWorldPosition(V()).sub(B.elbowL.getWorldPosition(V()));
 const twist=world("armL",[1,0,0]).angleTo(world("elbowL",[1,0,0]))*180/Math.PI;
 const tilt=world("handL",[0,0,1]).angleTo(fore)*180/Math.PI;
 maxTwist=Math.max(maxTwist,twist);maxTilt=Math.max(maxTilt,tilt);
 if(drive){
  const knuckles=world("handL",[-1,0,0]).applyQuaternion(B.spine.getWorldQuaternion(quat()).invert());
  maxInward=Math.max(maxInward,knuckles.x);
  if(knuckles.x>-.5)throw Error("Inward-facing drive grip");
 }
 if(twist>85||tilt>24||r.sword.localToWorld(V([0,.93,0])).y<.10)throw Error("Unacceptable interpolated grip");
}
for(let i=0;i<=840;i++){const u=i/840;S.sampleClip(r,data,u);checkGrip(u>=.40&&u<=.65)}
for(let i=0;i<=832;i++){S.sampleClip(r,withdrawal,i/832);if(solidHit())throw Error("Interpolated withdrawal intersects target "+i);checkGrip(false);}
console.log({maxTwist,maxTilt,maxInward,offClamp,footClamp,maxJump,contact:data.contact,solidStop:stop,withdrawalFrames:withdrawal.frames.length});
const baked='/* Original baked diagonal cut; generated by bake_diagonal_clip.cjs. */\n(function(r,d){if(typeof module==="object"&&module.exports)module.exports=d;else r.DiagonalClip=d})(globalThis,'+JSON.stringify(data)+');\n';
const output=path.join(root,"diagonal_clip.js");
if(process.argv.includes("--check")){if(fs.readFileSync(output,"utf8")!==baked)throw Error("Baked diagonal differs");console.log("DIAGONAL_BAKE=PASS")}else fs.writeFileSync(process.argv[2]||output,baked);
