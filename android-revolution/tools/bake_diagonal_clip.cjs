// Original approved diagonal preview: bake offline only, no runtime IK.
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
 [.46,.38,1.09,.63, .34,.87,.34, .67,.30,.68],
 [.51,.06,.88,.76, .18,.81,.46, -.08,-.46,.88],
 [.57,-.28,.77,.68, .01,.80,.44, -.65,-.54,.53],
 [.65,-.39,.74,.32, -.12,.76,.25, -.78,-.44,.45],
 [.69,-.37,.74,.28, -.13,.76,.22, -.82,-.48,.32],
 [.82,-.13,.72,.30, -.02,.78,.13, -.75,-.43,.50],
 [.91,.18,.64,.26, .25,.80,.04, .51,-.25,.75],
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
let footClamp=0,armClamp=0,offClamp=0;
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
const n=210,layers=[],baseFrames=[],armNames=["armR","elbowR","handR"];
function capture(){return [...B.pelvis.position.toArray(),...S.names.flatMap(x=>B[x].quaternion.toArray())]}
for(let i=0;i<=n;i++){
 const t=i/n;S.sample(r,"slash",0);poseBody(t);
 const spineInv=B.spine.getWorldQuaternion(quat()).invert(),origin=B.armR.getWorldPosition(V()),row=track(arms,t),goal=V(row.slice(0,3)),elbowGuide=V(row.slice(3,6)),blade=V(row.slice(6,9)).normalize(),s=solve(origin,goal,V([0,-1,0]),S.lengths.upperArm,S.lengths.forearm);
 armClamp+=s.clamped?1:0;baseFrames.push(capture());
 const candidates=[];
 for(let k=-32;k<32;k++){
  const angle=k*Math.PI/32,bend=s.bend.clone().applyAxisAngle(s.axis,angle),joint=origin.clone().addScaledVector(s.axis,s.a).addScaledVector(bend,s.h),upperDir=joint.clone().sub(origin).normalize(),fore=s.w.clone().sub(joint).normalize();
  // Upper-arm roll follows the elbow hinge, not the previous cut's arbitrary rotation.
  const normal=s.axis.clone().cross(bend).normalize(),uy=upperDir.clone().negate(),uz=normal.clone().cross(uy).normalize();
  const upperQ=quat().setFromRotationMatrix(new T.Matrix4().makeBasis(normal,uy,uz));
  const z=blade.clone().addScaledVector(fore,-blade.dot(fore)),y=fore.clone().negate();if(z.length()<.01)continue;z.normalize();const x=y.clone().cross(z).normalize(),lowerQ=quat().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
  const requestedTilt=Math.asin(T.MathUtils.clamp(fore.dot(blade),-1,1)),limited=T.MathUtils.clamp(requestedTilt,-.44,.44);
  const actualBlade=z.clone().multiplyScalar(Math.cos(limited)).addScaledVector(fore,Math.sin(limited));
  const palm=fore.clone().addScaledVector(actualBlade,-fore.dot(actualBlade)).normalize(),gx=actualBlade.clone().cross(palm).normalize(),handQ=quat().setFromRotationMatrix(new T.Matrix4().makeBasis(gx,actualBlade,palm));
  const qs=[spineInv.clone().multiply(upperQ),upperQ.clone().invert().multiply(lowerQ),lowerQ.clone().invert().multiply(handQ)],tilt=palm.angleTo(fore);
  const localElbow=B.spine.worldToLocal(joint.clone()),intrusion=Math.max(0,.20-localElbow.x)*Math.max(0,1-Math.abs(localElbow.z)/.25);
  const twist=x.angleTo(normal),error=actualBlade.angleTo(blade);
  const tipY=s.w.y+.055*palm.y+.93*actualBlade.y;
  // Keep the visual sword tip out of the floor throughout drive and recovery.
  if(tipY<.10)continue;
  let cost=20*joint.distanceToSquared(elbowGuide)+12*intrusion**2+7*error**2+.40*tilt**2+.08*twist**2;
  candidates.push({qs,cost,tilt});
 }layers.push(candidates);
}
const first=layers[0].reduce((a,b)=>a.cost<b.cost?a:b);
for(const c of layers[0])c.total=c===first?c.cost:Infinity;
for(let i=1;i<layers.length;i++)for(const c of layers[i]){
 let best=Infinity,pick=null;for(const p of layers[i-1]){
  const v=p.total+c.cost+45*p.qs[0].angleTo(c.qs[0])**2+45*p.qs[1].angleTo(c.qs[1])**2+15*p.qs[2].angleTo(c.qs[2])**2;if(v<best){best=v;pick=p}
 }c.total=best;c.prev=pick;
}
const chosen=[];let c=layers.at(-1).reduce((a,b)=>a.qs[0].angleTo(first.qs[0])<b.qs[0].angleTo(first.qs[0])?a:b);for(;c;c=c.prev)chosen.unshift(c);
let maxTilt=0,maxJump=[0,0,0];for(let i=0;i<=n;i++){
 const row=baseFrames[i];for(let k=0;k<3;k++){let o=3+4*S.names.indexOf(armNames[k]);row.splice(o,4,...chosen[i].qs[k].toArray());if(i)maxJump[k]=Math.max(maxJump[k],chosen[i-1].qs[k].angleTo(chosen[i].qs[k])*180/Math.PI)}maxTilt=Math.max(maxTilt,chosen[i].tilt*180/Math.PI);
 const newRow=[-row[0],row[1],row[2]];
 for(const name of S.names){const source=name.endsWith("L")?name.slice(0,-1)+"R":name.endsWith("R")?name.slice(0,-1)+"L":name;const o=3+4*S.names.indexOf(source),[x,y,z,w]=row.slice(o,o+4);newRow.push(x,-y,-z,w)}
 if(i)for(let k=3;k<newRow.length;k+=4)if(newRow.slice(k,k+4).reduce((s,v,j)=>s+v*data.frames[i-1][k+j],0)<0)for(let j=0;j<4;j++)newRow[k+j]*=-1;
 data.frames.push(newRow);
}
if(armClamp||offClamp||footClamp||maxTilt>26||Math.max(...maxJump)>18)throw Error(JSON.stringify({armClamp,offClamp,footClamp,maxTilt,maxJump}));
data.frames=data.frames.map(row=>row.map(x=>Math.round(x*1e7)/1e7));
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
// Check interpolation between every recovery pose, not just the authored
// samples; the wall-clock player can seek to arbitrary fractions.
for(let i=0;i<=832;i++){S.sampleClip(r,withdrawal,i/832);if(solidHit())throw Error("Interpolated withdrawal intersects target "+i);}
console.log({armClamp,offClamp,footClamp,maxTilt,maxJump,contact:data.contact,solidStop:stop,withdrawalFrames:withdrawal.frames.length});
const baked='/* Original baked diagonal cut; generated by bake_diagonal_clip.cjs. */\n(function(r,d){if(typeof module==="object"&&module.exports)module.exports=d;else r.DiagonalClip=d})(globalThis,'+JSON.stringify(data)+');\n';
const output=path.join(root,"diagonal_clip.js");
if(process.argv.includes("--check")){if(fs.readFileSync(output,"utf8")!==baked)throw Error("Baked diagonal differs");console.log("DIAGONAL_BAKE=PASS")}else fs.writeFileSync(process.argv[2]||output,baked);
