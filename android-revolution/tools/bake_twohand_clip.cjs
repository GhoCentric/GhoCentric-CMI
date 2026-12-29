// Original two-handed cinematic cut. One authored hilt path, two fixed grip sockets,
// closed-chain arm solve offline; only ordinary skeletal samples at runtime.
const fs=require("node:fs"),path=require("node:path"),root=path.join(__dirname,"../app/src/main/assets/");
const T=require(root+"vendor/three.min.js"),S=require(root+"skeletal_lab.js")(T,require(root+"swordplay.js")(T),require(root+"skeletal_clips.js")),base=require(root+"diagonal_clip.js");
const r=S.create(new T.Scene()),B=r.bones,V=(...x)=>new T.Vector3(...x),Q=()=>new T.Quaternion(),clamp=T.MathUtils.clamp;
const n=240,duration=2,spacing=.145;
const data={frames:[],duration,beats:[[0,"Guard"],[.10,"Load"],[.32,"Drive"],[.50,"Through target"],[.59,"Follow-through"],[.72,"Recover"],[.98,"Guard"]],target:{y:.70,z:1.16,radius:.14,height:.42},gripSpacing:spacing};
// Whole-body rotation/planting is the accepted diagonal body reflected to right-handed
// coordinates. Both arms are solved afresh. Position and blade direction.
const keys=[
 [0,.12,.78,.37, .22,.58,.79],
 [.12,.25,.98,.34, .43,.85,-.22],
 [.25,.33,1.22,.22, .40,.87,-.30],
 [.32,.34,1.25,.24, .42,.90,-.16],
 [.40,.30,1.16,.40, .65,.64,.42],
 [.46,.16,.94,.49, .39,.27,.88],
 [.50,.03,.80,.52, -.12,-.16,.98],
 [.57,-.25,.70,.42, -.78,-.28,.56],
 [.65,-.32,.69,.27, -.89,-.10,.44],
 [.72,-.22,.77,.31, -.76,.50,.18],
 [.80,-.09,.81,.35, -.46,.84,.28],
 [.88,.05,.81,.36, .04,.88,.47],
 [.94,.08,.80,.30, .18,.76,.62],
 [1,.12,.78,.37, .22,.58,.79]
];
function track(keys,t){
 let i=0;while(i<keys.length-2&&t>keys[i+1][0])i++;
 const a=keys[i],b=keys[i+1],h=b[0]-a[0],u=clamp((t-a[0])/h,0,1);
 const slope=(k,j)=>{if(k===0||k===keys.length-1)return 0;const l=keys[k-1],m=keys[k],r=keys[k+1],d1=(m[j]-l[j])/(m[0]-l[0]),d2=(r[j]-m[j])/(r[0]-m[0]);return d1*d2<=0?0:2*d1*d2/(d1+d2)};
 return a.slice(1).map((v,k)=>{let j=k+1;return (2*u**3-3*u*u+1)*v+(u**3-2*u*u+u)*h*slope(i,j)+(-2*u**3+3*u*u)*b[j]+(u**3-u*u)*h*slope(i+1,j)});
}
const reflected={...base,frames:base.frames.map(row=>{
 const res=[-row[0],row[1],row[2]];
 for(const name of S.names){const other=/[LR]$/.test(name)?name.slice(0,-1)+(name.endsWith("R")?"L":"R"):name,o=3+4*S.names.indexOf(other),[x,y,z,w]=row.slice(o,o+4);res.push(x,-y,-z,w)}
 return res;
})};
function weapon(t){const row=track(keys,t);return {h:V(...row.slice(0,3)),blade:V(...row.slice(3,6)).normalize()};}
const stats={reach:0,wrist:0,roll:0,elbow:180,grip:0};
function armCandidate(side,h,blade,angle){
 const origin=B["arm"+side].getWorldPosition(V()),chest=B.spine.getWorldQuaternion(Q());
 const guide=V(side==="R"?1:-1,-1,-.30).applyQuaternion(chest),l1=S.lengths.upperArm,l2=S.lengths.forearm;
 let palm=h.clone().sub(origin);palm.addScaledVector(blade,-palm.dot(blade)).normalize();
 let wrist,joint,axis,d,u,f,bend;
 for(let iteration=0;iteration<14;iteration++){
  wrist=h.clone().addScaledVector(palm,-.055);axis=wrist.clone().sub(origin);d=axis.length();
  if(d>l1+l2-.006||d<.105)return null;
  axis.normalize();const a=(l1*l1-l2*l2+d*d)/(2*d),height=Math.sqrt(l1*l1-a*a);
  bend=guide.clone().addScaledVector(axis,-guide.dot(axis));
  if(bend.length()<.015)return null;
  bend.normalize().applyAxisAngle(axis,angle);
  joint=origin.clone().addScaledVector(axis,a).addScaledVector(bend,height);u=joint.clone().sub(origin).normalize();f=wrist.clone().sub(joint).normalize();
  const next=f.clone().addScaledVector(blade,-f.dot(blade));if(next.length()<.1)return null;
  next.normalize();if(iteration===13)break;palm.lerp(next,.75).normalize();
 }
 const handQ=Q().setFromRotationMatrix(new T.Matrix4().makeBasis(blade.clone().cross(palm).normalize(),blade,palm));
 const normal=u.clone().cross(f).normalize(),uy=u.clone().negate(),ly=f.clone().negate();
 const upperQ=Q().setFromRotationMatrix(new T.Matrix4().makeBasis(normal,uy,normal.clone().cross(uy).normalize()));
 const wanted=V(1,0,0).applyQuaternion(handQ);wanted.addScaledVector(ly,-wanted.dot(ly)).normalize();
 const raw=Math.atan2(ly.dot(normal.clone().cross(wanted)),normal.dot(wanted)),roll=1.40*Math.tanh(raw/1.40);
 const x=normal.clone().applyAxisAngle(ly,roll),lowerQ=Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,ly,x.clone().cross(ly).normalize()));
 const tilt=palm.angleTo(f),localElbow=B.spine.worldToLocal(joint.clone()),localW=B.spine.worldToLocal(wrist.clone()),sign=side==="R"?1:-1;
 const intrusion=Math.max(0,.155-sign*localElbow.x)*Math.max(0,1-Math.abs(localElbow.z)/.30);
 const behind=Math.max(0,-.13-localElbow.z);
 const cost=24*tilt**2+1.6*(raw-roll)**2+.45*(1-Math.cos(angle))+220*intrusion**2+70*behind**2;
 return {angles:[angle],qs:[chest.clone().invert().multiply(upperQ),upperQ.clone().invert().multiply(lowerQ),lowerQ.clone().invert().multiply(handQ)],cost,tilt,roll,elbow:u.clone().negate().angleTo(f),d,h,wrist,joint,localElbow,localW};
}
const capture=()=>[...B.pelvis.position.toArray(),...S.names.flatMap(name=>B[name].quaternion.toArray())].map(x=>Math.round(x*1e7)/1e7);
const sides=["R","L"],poses=Array.from({length:n+1},(_,i)=>weapon(i/n)),layers={R:[],L:[]};
// Offline full-timeline selection. Elbow-circle angles are sampled for each
// arm, with a strong continuity cost on all three local rotations.
for(let i=0;i<=n;i++){
 S.sampleClip(r,reflected,i/n);const h=poses[i].h,blade=poses[i].blade;
 for(const side of sides){
  const center=h.clone().addScaledVector(blade,side==="L"?-spacing:0),opts=[];
  for(let k=-30;k<30;k++){const c=armCandidate(side,center,blade,k*Math.PI/30);if(c)opts.push(c);}
  if(!opts.length)throw Error("Unreachable grip "+side+" "+i);layers[side].push(opts);
 }
}
const tracks={};
for(const side of sides){
 const list=layers[side];for(const c of list[0])c.total=c.cost;
 for(let i=1;i<list.length;i++)for(const c of list[i]){
  let best=Infinity,prev=null;
  for(const p of list[i-1]){
   const score=p.total+c.cost+60*p.qs[0].angleTo(c.qs[0])**2+80*p.qs[1].angleTo(c.qs[1])**2+70*p.qs[2].angleTo(c.qs[2])**2;
   if(score<best){best=score;prev=p}
  }c.total=best;c.prev=prev;
 }
 let end=list.at(-1).reduce((a,b)=>a.total<b.total?a:b),angles=[];
 for(let c=end;c;c=c.prev)angles.unshift(c.angles[0]);
 for(let i=1;i<angles.length;i++){while(angles[i]-angles[i-1]>Math.PI)angles[i]-=2*Math.PI;while(angles[i]-angles[i-1]<-Math.PI)angles[i]+=2*Math.PI}
 // Smooth the redundant degree of freedom, then solve exact wrist/hilt
 // positions again instead of filtering bones independently.
 const radius=16,sigma=5.5;
 tracks[side]=angles.map((a,i)=>{
  let sum=0,w=0;for(let j=-radius;j<=radius;j++){const k=clamp(i+j,0,n),weight=Math.exp(-.5*(j/sigma)**2);sum+=angles[k]*weight;w+=weight}return sum/w;
 });
 const track=tracks[side],diff=track[0]-track[n];
 if(Math.abs(diff)>.45)throw Error("Guard elbow solution changed "+side+" "+diff);
 for(let i=n-24;i<=n;i++){const x=(i-(n-24))/24;track[i]+=diff*x*x*(3-2*x)}
}
let maxJump=0;
for(let i=0;i<=n;i++){
 S.sampleClip(r,reflected,i/n);const h=poses[i].h,blade=poses[i].blade,err=[];
 for(const side of sides){
  const center=h.clone().addScaledVector(blade,side==="L"?-spacing:0),c=armCandidate(side,center,blade,tracks[side][i]);if(!c)throw Error("Smoothed grip unreachable "+side+" "+i);
  ["arm","elbow","hand"].forEach((prefix,k)=>B[prefix+side].quaternion.copy(c.qs[k]));r.root.updateMatrixWorld(true);
  const tilt=c.tilt*180/Math.PI;err.push(tilt);stats.wrist=Math.max(stats.wrist,tilt);stats.roll=Math.max(stats.roll,Math.abs(c.roll)*180/Math.PI);stats.elbow=Math.min(stats.elbow,c.elbow*180/Math.PI);stats.reach=Math.max(stats.reach,c.d);stats.grip=Math.max(stats.grip,B["hand"+side].localToWorld(V(0,0,.055)).distanceTo(center));
 }
 if(process.env.DIAG&&i%12===0)console.log(i/n,err.map(x=>x.toFixed(1)));
 const row=capture();if(i)for(let k=3;k<row.length;k+=4){const prev=data.frames[i-1];if(row.slice(k,k+4).reduce((s,v,j)=>s+v*prev[k+j],0)<0)for(let j=0;j<4;j++)row[k+j]*=-1;maxJump=Math.max(maxJump,Q().fromArray(row,k).normalize().angleTo(Q().fromArray(prev,k).normalize())*180/Math.PI)}
 data.frames.push(row);
}
console.log("POSE",stats,"MAX_JUMP",maxJump);
data.frames[n]=data.frames[0].slice();
S.setHand(r,"R");
const swordPoints=()=>[...r.sword.localToWorld(V(0,.085,0)).toArray(),...r.sword.localToWorld(V(0,.93,0)).toArray()].map(x=>Math.round(x*1e6)/1e6);
data.blade=data.frames.map((row,i)=>{S.sampleClip(r,data,i/n);return swordPoints()});
const segmentHits=(a,b,p,pad=0)=>{
 const d=b.clone().sub(a),hh=p.height/2+pad;let lo=0,hi=1;
 if(Math.abs(d.y)<1e-9){if(Math.abs(a.y-p.y)>hh)return false}else{const l=(p.y-hh-a.y)/d.y,h=(p.y+hh-a.y)/d.y;lo=Math.max(lo,Math.min(l,h));hi=Math.min(hi,Math.max(l,h));if(lo>hi)return false}
 const u=clamp((-a.x*d.x+(p.z-a.z)*d.z)/(d.x*d.x+d.z*d.z||1),lo,hi);
 return Math.hypot(a.x+u*d.x,a.z+u*d.z-p.z)<=p.radius+pad;
};
const hits=data.blade.map((row,i)=>segmentHits(V(...row.slice(0,3)),V(...row.slice(3)),data.target)?i:-1).filter(i=>i>=0);
console.log("CONTACT",hits.map(i=>i/n));
if(!hits.length||hits[0]/n<.40||hits.at(-1)/n>.59||hits.some((i,j)=>j&&i!==hits[j-1]+1))throw Error("Unexpected pad intersection");
data.contact=[hits[0]/n,hits.at(-1)/n];
const parts=[{...data.target,radius:.145},{y:(data.target.y+data.target.height/2+.11)/2,z:data.target.z,radius:Math.hypot(.055,.055),height:data.target.y+data.target.height/2-.11},{y:.055,z:data.target.z,radius:Math.hypot(.24,.245),height:.11}];
const segments=[[[0,.085,0],[0,.93,0],.044],[[-.115,.068,0],[.115,.068,0],.029],[[0,-.255,0],[0,.068,0],.037],[[0,-.28,0],[0,-.28,0],.047]];
function solidHit(){return segments.some(([a,b,pad])=>{const A=r.sword.localToWorld(V(...a)),B=r.sword.localToWorld(V(...b));return parts.some(p=>segmentHits(A,B,p,pad))})}
const scan=1920,at=u=>{S.sampleClip(r,data,u);return solidHit()};
let first=-1;for(let i=0;i<=scan;i++)if(at(i/scan)){first=i;break}
if(first<.38*scan||first>.58*scan)throw Error("Unexpected solid contact "+first);
let safe=(first-1)/scan,hit=first/scan;for(let i=0;i<24;i++){const mid=(safe+hit)/2;if(at(mid))hit=mid;else safe=mid}
const stop=safe-.0015/duration;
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
const out='/* Original baked two-handed cut; generated by bake_twohand_clip.cjs. */\n(function(r,d){if(typeof module==="object"&&module.exports)module.exports=d;else r.TwoHandClip=d})(globalThis,'+JSON.stringify(data)+');\n',file=path.join(root,"twohand_clip.js");
if(process.argv.includes("--check")){if(fs.readFileSync(file,"utf8")!==out)throw Error("Two-hand bake differs");console.log("TWOHAND_BAKE=PASS")}else fs.writeFileSync(file,out);
