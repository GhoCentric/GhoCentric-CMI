/* Original, isolated cinematic pose player. All events are a pure function of
   the seek time; the weapon is one rigid mesh, independent of both actors.
   +Z forward, physical right = -X (the legacy rig calls that bone L). */
(function(root,factory){
 if(typeof module==="object"&&module.exports)module.exports=(...args)=>factory(...args,require("./captured_motion.js"));
 else root.CinematicLab=factory(root.THREE,root.Swordplay,root.SkeletalLab,root.InfantryModel,root.HumanoidTarget,root.CapturedMotion);
})(globalThis,function(T,M,S,I,H,D){
"use strict";
const V=(...a)=>new T.Vector3(...a),Q=()=>new T.Quaternion(),clamp=T.MathUtils.clamp;
const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const rot=(x=0,y=0,z=0)=>Q().setFromEuler(new T.Euler(x,y,z,"YXZ"));
const lerp=(a,b,t)=>a+(b-a)*t;
const SWEEP_END=3.75,DRIVE=1.30,HELD=1.60,WITHDRAW=2.16,RELEASED=2.46;
const modes={rest:2.8,walkCapture:D.walk.duration,sweepFinish:SWEEP_END,swordThrow:6.50};
const walkClip={...D.walk,beats:[[0,"Captured walk"]]};
function captureAt(clip,u){
 const x=clamp(u,0,1)*(clip.frames.length-1),i=Math.floor(x),j=Math.min(i+1,clip.frames.length-1),w=x-i;
 const a=clip.frames[i],b=clip.frames[j];
 return {p:V(...a.slice(0,3)).lerp(V(...b.slice(0,3)),w),q:S.names.map((_,k)=>Q().fromArray(a,3+k*4).normalize().slerp(Q().fromArray(b,3+k*4).normalize(),w))};
}
const liftNeutral=captureAt(D.lift,0);
function liftedBody(r,layer){
 if(!layer||!layer.weight)return;
 const pose=captureAt(D.lift,layer.u);
 for(let i=0;i<2;i++){
  const b=r.bones[S.names[i]],delta=liftNeutral.q[i].clone().invert().multiply(pose.q[i]);
  b.quaternion.multiply(Q().slerp(delta,layer.weight)).normalize();
 }
}
function captureWalk(c,t){
 const r=c.rig;r.root.position.set(0,0,0);r.root.quaternion.identity();
 S.sampleClip(r,walkClip,t/modes.walkCapture);finish(r);H.hide(c.target);c.sword.visible=false;c.sword.position.set(0,0,0);c.sword.quaternion.identity();
 return {phase:"Captured walk",owner:null,gripError:0,footError:0,captured:true};
}
function approachCapture(r,t){
 const start=1.38,end=3.15;
 if(t<=start||t>=end)return 0;
 const w=ease((t-start)/.30)*(1-ease((t-(end-.35))/.35));
 const u=(t-start)/(end-start),span=42/(D.walk.frames.length-1),pose=captureAt(D.walk,u*span);
 const final=captureAt(D.walk,span).p,base=captureAt(D.walk,0).p;
 const path=V(.54-.02,0,1.96-.20),yaw=Math.atan2(path.x,path.z)-Math.atan2(final.x-base.x,final.z-base.z);
 const turn=rot(0,yaw,0),scale=path.length()/Math.hypot(final.x-base.x,final.z-base.z);
 const p=pose.p.clone().sub(base);p.x*=scale;p.z*=scale;p.applyQuaternion(turn).add(V(.02,base.y,.20));
 r.bones.pelvis.position.lerp(p,w);
 pose.q[0].premultiply(turn);
 S.names.forEach((n,i)=>r.bones[n].quaternion.slerp(pose.q[i],w));
 return w;
}
function has(mode){return Object.hasOwn(modes,mode)}
function duration(mode){return modes[mode]*1000}
function between(keys,t){
 let n=1;while(n<keys.length-1&&t>keys[n][0])n++;
 const a=keys[n-1],b=keys[n],u=ease((t-a[0])/(b[0]-a[0]));
 return a.slice(1).map((x,i)=>lerp(x,b[i+1],u));
}
function vec(keys,t){return V(...between(keys,t))}
function basis(y,z){
 y=y.clone().normalize();z=z.clone().addScaledVector(y,-z.dot(y));
 if(z.lengthSq()<1e-6)z=V(1,0,0).addScaledVector(y,-y.x);
 if(z.lengthSq()<1e-6)z=V(0,0,1).addScaledVector(y,-y.z);
 z.normalize();return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(y.clone().cross(z).normalize(),y,z));
}
function weaponQ(yaw,pitch,roll=0){
 const y=V(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
 return basis(y,V(0,1,0)).multiply(Q().setFromAxisAngle(V(0,1,0),roll));
}
function worldQ(b,q){b.quaternion.copy(b.parent.getWorldQuaternion(Q()).invert().multiply(q));b.updateWorldMatrix(false,true)}
function limb(r,upper,lower,end,goal,pole,endQ,L1,L2){
 const u=r.bones[upper],l=r.bones[lower],e=r.bones[end],origin=u.getWorldPosition(V());
 const p=M.solve(origin,goal,pole,L1,L2),a=p.joint.clone().sub(origin).normalize(),b=p.end.clone().sub(p.joint).normalize();
 const normal=a.clone().cross(b).normalize();
 // Use the continuous bend plane to orient armor; preserve hand/boot world orientation.
 const orient=d=>{const y=d.clone().negate(),z=normal.clone().cross(y).normalize();return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(normal,y,z))};
 worldQ(u,orient(a));worldQ(l,orient(b));worldQ(e,endQ);
 return p.end.distanceTo(goal);
}
function leg(r,side,foot,yaw=0,roll=0){
 const q=rot(roll,yaw,0),pole=V(side==="L"?-.10:.10,0,1).applyQuaternion(rot(0,yaw,0));
 return limb(r,"thigh"+side,"knee"+side,"foot"+side,foot,pole,q,S.lengths.thigh,S.lengths.shin);
}
// Each grip socket is solved against the same weapon transform.  A hand's
// palm direction can roll around the blade independently from the blade edge.
function arm(r,side,center,axis,pole,grip=true,weaponOrientation=null,freeAligned=false){
 const shoulder=r.bones["arm"+side].getWorldPosition(V());
 let palm=center.clone().sub(shoulder);palm.addScaledVector(axis,-palm.dot(axis));
 const hint=V(side==="L"?-.20:.20,-.65,.65);
 if(palm.lengthSq()<.012)palm.add(hint.addScaledVector(axis,-hint.dot(axis)));
 // Align the gauntlet to a stable reference carried by the weapon. Avoid
 // a 180-degree roll when the forearm and blade become parallel.
 if(weaponOrientation){
  const ref=V(0,0,-1).applyQuaternion(weaponOrientation);
  palm.copy(ref);
 }else palm.normalize();
 const weight=Number(grip),held=basis(axis,palm),relaxed=rot(.18,side==="R"?.14:-.14,side==="R"?.10:-.10);
 // Grip gloves extend along local +Z, not local -Y. When empty,
 // orient that extension along the solved forearm, with palm inward.
 let restQ=relaxed;
 if(freeAligned&&weight<1){
  const solved=M.solve(shoulder,center,pole,S.lengths.upperArm,S.lengths.forearm);
  const forward=solved.end.clone().sub(solved.joint).normalize();
  const inward=V(side==="L"?1:-1,0,0).applyQuaternion(r.bones.spine.getWorldQuaternion(Q()));
  restQ.slerp(basis(inward.clone().cross(forward),forward),freeAligned);
 }
 const q=restQ.slerp(held,weight),wrist=center.clone().sub(V(0,0,.055).applyQuaternion(q).multiplyScalar(weight));
 return limb(r,"arm"+side,"elbow"+side,"hand"+side,wrist,pole,q,S.lengths.upperArm,S.lengths.forearm);
}
// Independently authored palm roll: the captured wrist stays on the blade
// socket through the wind-up, without a shoulder-projection singularity.
const throwRoll=[[0,0],[.24,-1.15],[.38,-1.32],[.60,-2.75],[.72,-2.75],[.86,-1.97]];
function throwingGrip(r,center,axis,orientation,t,weight=1){
 const palm=V(0,0,-1).applyQuaternion(orientation).applyAxisAngle(axis,between(throwRoll,t)[0]);
 const held=basis(axis,palm),q=rot(.18,.14,.10).slerp(held,weight);
 const wrist=center.clone().sub(V(0,0,.055).applyQuaternion(q).multiplyScalar(weight));
 return limb(r,"armR","elbowR","handR",wrist,V(.9,-.3,-.25),q,S.lengths.upperArm,S.lengths.forearm);
}
function free(r,side,relative){
 const goal=r.bones.pelvis.position.clone().add(V(...relative));
 return arm(r,side,goal,V(0,1,0),V(side==="L"?-.9:.9,-.35,-.2),false);
}
function actor(r,pos,hip,chest,feet,yaws=[0,0],rolls=[0,0],layer=null){
 const B=r.bones;r.root.position.set(0,0,0);r.root.quaternion.identity();
 B.pelvis.position.copy(pos);B.pelvis.quaternion.copy(rot(...hip));B.spine.quaternion.copy(rot(...chest));B.head.quaternion.copy(rot(-chest[0]*.45,-chest[1]*.55,0));liftedBody(r,layer);
 r.root.updateMatrixWorld(true);
 // Let the pelvis settle a few millimeters when a planted foot would
 // otherwise demand an overextended knee. The authored sole goals remain fixed.
 let lower=0;
 for(const [i,side] of ["L","R"].entries()){
  const v=B["thigh"+side].getWorldPosition(V()).sub(feet[i]),reach=S.lengths.thigh+S.lengths.shin-.009;
  lower=Math.max(lower,v.y-Math.sqrt(Math.max(0,reach*reach-v.x*v.x-v.z*v.z)));
 }
 if(lower>0){B.pelvis.position.y-=lower;r.root.updateMatrixWorld(true);}
 let error=0;
 for(const [i,side] of ["L","R"].entries())error=Math.max(error,leg(r,side,feet[i],yaws[i],rolls[i]));
 return error;
}
function finish(r){r.root.updateMatrixWorld(true);r.skeleton.update();r.shadow.position.set(r.bones.pelvis.position.x,.024,r.bones.pelvis.position.z)}
function create(stage){
 const group=new T.Group();group.name="Cinematic animation lab";stage.add(group);
 const rig=S.create(group),model=I.create(rig,true);rig.root.name="Cinematic knight";rig.sword.visible=false;
 const sword=M.makeSword(group);sword.name="Cinematic sword";const target=H.create(group);target.rig.root.name="Cinematic opponent";
 const marker=new T.Mesh(new T.SphereGeometry(.027,8,8),new T.MeshBasicMaterial({color:0xffda80,depthTest:false}));marker.visible=false;group.add(marker);
 const c={group,rig,model,sword,target,marker,plans:{}};rigidSupport(target);
 hide(c);return c;
}
function hide(c){c.group.visible=false;S.debug(c.rig,false);S.debug(c.target.rig,false)}
function sweepHandle(c,on){
 if(c.longHandle===on)return;
 c.longHandle=on;
 const [handle,pommel]=c.sword.children;
 handle.scale.y=on?.31:.17;handle.position.y=on?-.115:-.045;
 pommel.position.y=on?-.285:-.15;
}
function setSword(c,h,q){c.sword.position.copy(h);c.sword.quaternion.copy(q);c.sword.updateMatrixWorld(true)}
const restingH=V(.23,.82,.23),restingQ=weaponQ(1.37,-.31,.57);
const idleFeet=[V(-.145,.075,.11),V(.145,.075,-.09)];
function rest(c,t){
 const r=c.rig,w=Math.sin(t*Math.PI*2/modes.rest),b=.009*w;
 const p=V(.025,.718+b*.4,-.008);
 const feet=actor(r,p,[0,.10,-.033],[.025,-.12,.025],idleFeet,[-.12,.23]);
 setSword(c,restingH.clone().add(V(0,b,0)),restingQ.clone().multiply(rot(0,0,b)));
 const hand=arm(r,"R",c.sword.position,V(0,1,0).applyQuaternion(c.sword.quaternion),V(.9,-.8,-.05),true,c.sword.quaternion);
 free(r,"L",[-.315,-.105,.065]);finish(r);H.hide(c.target);
 return {phase:"Resting stance",owner:"hand",gripError:hand,footError:feet};
}
// Monotone cubic Hermite interpolation: preserve continuous motion through
// intermediate authored keys, without the stop at every smoothstep key.
function arc(keys,t){
 let n=1;while(n<keys.length-1&&t>keys[n][0])n++;
 const a=keys[n-1],b=keys[n],dt=b[0]-a[0],u=clamp((t-a[0])/dt,0,1);
 const tangent=(i,k)=>{
  if(i===0||i===keys.length-1)return 0;
  const l=keys[i-1],m=keys[i],r=keys[i+1],x=(m[k]-l[k])/(m[0]-l[0]),y=(r[k]-m[k])/(r[0]-m[0]);
  return x*y<=0?0:2*x*y/(x+y);
 };
 return a.slice(1).map((x,j)=>{
  const y=b[j+1],m=tangent(n-1,j+1)*dt,k=tangent(n,j+1)*dt;
  return (2*u*u*u-3*u*u+1)*x+(u*u*u-2*u*u+u)*m+(-2*u*u*u+3*u*u)*y+(u*u*u-u*u)*k;
 });
}
const curveV=(keys,t)=>V(...arc(keys,t));
// Whole weapon path in scene coordinates: the grip travels out and across,
// with a broad continuous arc, a trailing blade, a fast reset, and a second drive.
const sweep={
 body:[[0,0,.70,0],[.32,-.08,.69,-.04],[.51,-.06,.68,.03],[.72,-.015,.67,.09],[.86,.085,.67,.18],[.96,.12,.67,.19],[1.08,.13,.68,.17],[1.30,.035,.67,.13],[1.60,.02,.61,.37],[2.16,.02,.61,.37],[2.46,.04,.67,.20],[3.15,0,.70,0]],
 hip:[[0,0,-.08,0],[.32,-.035,-.64,-.055],[.51,.045,-.40,.045],[.72,.06,.24,.045],[.96,.03,.76,.035],[1.08,.025,.70,.01],[1.30,.0,.13,.01],[1.60,.15,.09,0],[2.16,.12,.09,0],[2.46,.045,.03,0],[3.15,0,-.08,0]],
 chest:[[0,.04,.02,0],[.32,-.08,-.35,.035],[.51,-.04,-.25,.025],[.72,.06,.28,.025],[.96,.04,.38,.01],[1.08,.03,.35,.01],[1.30,-.035,-.12,0],[1.60,.25,-.08,0],[2.16,.20,-.08,0],[2.46,.04,.0,0],[3.15,.04,.02,0]],
 h:[[0,-.08,.79,.24],[.32,-.36,.88,.19],[.48,-.32,.98,.38],[.62,-.17,1.015,.60],[.76,.09,1.015,.64],[.91,.35,1.00,.48],[1.04,.43,.96,.32],[1.12,.37,.93,.33],[1.30,.13,.90,.24],[1.60,.015,.91,.82],[1.77,.018,.90,.84],[2.16,.025,.89,.82],[2.46,.09,.86,.20],[2.66,.07,.86,.17],[3.15,-.08,.79,.24]],
 dir:[[0,-.38,.16,.35],[.32,-1.80,.16,.22],[.48,-1.46,.10,.18],[.62,-.55,.01,.17],[.76,.57,.015,.14],[.91,1.9,.02,.12],[1.04,2.85,.04,.12],[1.12,2.72,.10,.16],[1.30,.08,.06,.24],[1.60,0,0,.23],[2.16,0,.025,.23],[2.46,.08,.10,.25],[2.66,.1,.30,.32],[3.15,-.38,.16,.35]],
 feetL:[[0,-.155,.075,.12],[.38,-.155,.075,.12],[.54,-.20,.13,.25],[.72,-.21,.075,.36],[1.27,-.21,.075,.36],[1.43,-.20,.135,.50],[1.58,-.20,.075,.63],[2.40,-.20,.075,.63],[2.65,-.17,.13,.35],[2.88,-.155,.075,.12],[3.15,-.155,.075,.12]],
 feetR:[[0,.155,.075,-.12],[.50,.155,.075,-.12],[.70,.19,.115,.01],[.85,.21,.075,.04],[2.46,.21,.075,.04],[2.80,.155,.13,-.12],[3.15,.155,.075,-.12]]
};
function swordAt(t){
 const h=curveV(sweep.h,t),q=weaponQ(...arc(sweep.dir,t)),axis=V(0,1,0).applyQuaternion(q);
 return {h,q,axis};
}
function plan(c,key,z){
 if(c.plans[key])return c.plans[key];
 H.proxies(c.target,z);const bone=c.target.rig.bones.spine,local=V(0,-.045,.145);
 const point=bone.localToWorld(local.clone());
 return c.plans[key]={z,clip:{kind:"thrust"},bone:"spine",region:"torso",local:local.toArray(),point:point.toArray(),normal:[0,0,1],direction:[0,0,1]};
}
function targetAt(c,p,age,mode){H.effects(c.target,p,{age:Math.max(0,age),mode,outcome:age<0?null:mode==="fatal"?"Fatal":"Wounded"});}

function sweepTorsoHit(c,t){
 const {h,axis}=swordAt(t),shape={bone:"spine",region:"torso",center:V(0,.012,0),size:V(.232,.222,.177),inv:c.target.rig.bones.spine.matrixWorld.clone().invert()};
 const blade=[...h.clone().addScaledVector(axis,.085).toArray(),...h.clone().addScaledVector(axis,.93).toArray()];
 return H.hitAt([shape],{blade:[blade,blade]},0);
}
// Find actual transitions using the moving target pose, with pure seek evaluation.
function transition(lo,hi,fn,want){
 let a=lo;
 for(let i=1;i<=100;i++){
  const b=lerp(lo,hi,i/100);
  if(!!fn(b)===want){let x=a,y=b;for(let j=0;j<28;j++){const m=(x+y)/2;if(!!fn(m)===want)y=m;else x=m;}return y;}
  a=b;
 }
 throw Error("Missing cinematic contact transition "+lo+" "+hi);
}
// Use the target's resting leg roll as the continuous IK reference,
// matching the original target gait convention instead of the attacker rig.
function targetLeg(target,side,goal,reference=null){
 const B=target.rig.bones,upper=B["thigh"+side],lower=B["knee"+side],foot=B["foot"+side],ref=reference??target.feet[side];
 const p=M.solve(upper.getWorldPosition(V()),goal,ref.pole,S.lengths.thigh,S.lengths.shin);
 const orient=(v,q)=>Q().setFromUnitVectors(V(0,-1,0).applyQuaternion(q),v.normalize()).multiply(q);
 worldQ(upper,orient(p.joint.clone().sub(p.origin),ref.upper));
 worldQ(lower,orient(p.end.clone().sub(p.joint),ref.lower));worldQ(foot,ref.q);
}
function targetFinish(c,p,t,first,entry){
 const target=c.target,B=target.rig.bones;
 targetAt(c,p,Math.min(t,entry)-first,"cut");
 if(t<=entry)return;
 const a=t-entry,flinch=ease(a/.09)*(1-ease((a-.12)/.30)),hurt=ease(a/.20),strain=hurt*(.7+.3*Math.sin(a*13));
 const feet=["L","R"].map(side=>B["foot"+side].getWorldPosition(V()));
 B.pelvis.position.y-=.065*hurt+.025*flinch;
 B.pelvis.position.z-=.025*flinch+.035*hurt;
 B.pelvis.quaternion.multiply(rot(-.12*flinch+.07*hurt,0,.09*strain));
 B.spine.quaternion.multiply(rot(-.32*flinch+.32*strain,.07*strain,-.12*strain));
 B.head.quaternion.multiply(rot(-.30*flinch+.18*strain,0,.13*strain));
 for(const side of ["L","R"]){
  const sign=side==="L"?-1:1;
  B["arm"+side].quaternion.multiply(rot(-.40*flinch-.35*strain,0,sign*(.34*flinch+.13*strain)));
  B["elbow"+side].quaternion.multiply(rot(-.46*hurt-.28*flinch,0,0));
 }
 target.rig.root.updateMatrixWorld(true);
 // Feet stay underneath the stagger rather than translating the mannequin.
 for(let i=0;i<2;i++){
  const side=["L","R"][i],names=["thigh"+side,"knee"+side,"foot"+side],before=names.map(n=>B[n].quaternion.clone());
  targetLeg(target,side,feet[i]);
  names.forEach((n,j)=>B[n].quaternion.slerp(before[j],1-ease(a/.10)));
 }
 target.rig.root.updateMatrixWorld(true);target.rig.skeleton.update();
}
function sweepEvents(c,p){
 if(p.events)return p.events;
 const first=transition(.30,.83,t=>{targetAt(c,p,-1,"cut");return sweepTorsoHit(c,t)},true);
 const entry=transition(DRIVE,HELD,t=>{targetAt(c,p,t-first,"cut");return sweepTorsoHit(c,t)},true);
 const exit=transition(WITHDRAW,RELEASED,t=>{targetFinish(c,p,t,first,entry);return sweepTorsoHit(c,t)},false);
 return p.events={first,entry,exit};
}
function syncWound(target,p){
 const B=target.rig.bones,b=B[p.bone],n=V(...p.normal).applyQuaternion(b.getWorldQuaternion(Q()));
 if(target.wound.visible){target.wound.position.copy(b.localToWorld(V(...p.local))).addScaledVector(n,.003);target.wound.quaternion.setFromUnitVectors(V(0,0,1),n);}
 target.rig.shadow.position.z=B.pelvis.getWorldPosition(V()).z;
}
// Rigid armor/boot extrema, selected once in bind space. Runtime checks
// only the small support set against the floor, never skins the full mesh.
function rigidSupport(target){
 if(target.support)return target.support;
 const {position:p,skinIndex:si,skinWeight:sw}=target.model.original.attributes,dirs=[];
 for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++)if(x||y||z)dirs.push(V(x,y,z));
 const best=S.names.map(()=>dirs.map(()=>({score:Infinity,point:null}))),point=V();
 for(let i=0;i<p.count;i++){
  if(sw.getX(i)<.999999)continue;
  const k=si.getX(i);
  point.fromBufferAttribute(p,i).applyMatrix4(target.rig.skeleton.boneInverses[k]);
  dirs.forEach((d,j)=>{const score=d.dot(point);if(score<best[k][j].score)best[k][j]={score,point:point.clone()};});
 }
 return target.support=best.map(entries=>[...new Set(entries.filter(e=>e.point).map(e=>e.point))]);
}
function groundTarget(target,weight){
 const r=target.rig;
 let low=Infinity;
 rigidSupport(target).forEach((points,i)=>{
  const m=r.ordered[i].matrixWorld.elements;
  for(const p of points)low=Math.min(low,m[1]*p.x+m[5]*p.y+m[9]*p.z+m[13]);
 });
 r.root.position.y+=(.005-low)*weight;r.root.updateMatrixWorld(true);r.skeleton.update();
}
// Original articulated descent: collapse starts on clearance, weight lowers
// onto planted feet, then hips and upper body rotate with distinct timing.
function sweepFall(c,p,t,e){
 const target=c.target,r=target.rig,B=r.bones,a=t-e.exit;
 targetFinish(c,p,e.exit,e.first,e.entry);
 const start=B.pelvis.position.clone(),startQ=B.pelvis.quaternion.clone();
 const feet=["L","R"].map(side=>B["foot"+side].getWorldPosition(V()));
 const q0=S.names.map(n=>B[n].quaternion.clone());
 const sink=ease(a/.30),tip=ease((a-.25)/.65),settle=ease((a-.52)/.48);
 // First buckle over the planted soles. For the later fall retain this
 // exact knee-bent pose as the starting point, rather than re-solving
 // a leg whose IK pole would cross the singularity under a tilted hip.
 const refs=["L","R"].map(side=>({
  upper:B["thigh"+side].getWorldQuaternion(Q()),lower:B["knee"+side].getWorldQuaternion(Q()),q:B["foot"+side].getWorldQuaternion(Q()),
  pole:B["knee"+side].getWorldPosition(V()).sub(B["thigh"+side].getWorldPosition(V()))
 }));
 // Solve only the crouch endpoint and interpolate from the held pose.
 B.pelvis.position.copy(start).add(V(.035,-.24,-.045));
 B.pelvis.quaternion.copy(startQ).multiply(rot(.10,0,.04));
 r.root.updateMatrixWorld(true);
 for(let i=0;i<2;i++){
  const side=["L","R"][i],names=["thigh"+side,"knee"+side,"foot"+side],before=names.map(n=>B[n].quaternion.clone());
  targetLeg(target,side,feet[i],refs[i]);
  names.forEach((n,j)=>B[n].quaternion.slerp(before[j],1-sink));
 }
 const folded=start.clone().add(V(.035*sink,-.24*sink,-.045*sink));
 B.pelvis.position.set(folded.x+.025*tip,lerp(folded.y,.16,tip),folded.z-.21*tip);
 B.pelvis.quaternion.copy(startQ).multiply(rot(.10*sink,0,.04*sink));
 B.pelvis.quaternion.slerp(rot(-Math.PI/2,0,.06),tip);
 B.spine.quaternion.copy(q0[1]).multiply(rot(.24*sink,0,.18*sink)).slerp(rot(.06,0,.04),settle);
 B.head.quaternion.copy(q0[2]).multiply(rot(.23*sink,0,-.12*sink)).slerp(rot(.08,.15,0),settle);
 for(const side of ["L","R"]){
  const sign=side==="L"?-1:1;
  B["arm"+side].quaternion.multiply(rot(-.24*sink,0,sign*.32*sink)).slerp(rot(.045,0,sign*.65),settle);
  B["elbow"+side].quaternion.multiply(rot(-.32*sink,0,0)).slerp(rot(-.12,0,0),settle);
  B["hand"+side].quaternion.slerp(Q(),settle);
  const unfold=ease((a-.50)/.48);
  B["thigh"+side].quaternion.slerp(rot(.03,0,sign*.13),unfold);
  B["knee"+side].quaternion.slerp(rot(-.12,0,0),unfold);
  B["foot"+side].quaternion.slerp(rot(.12,0,0),unfold);
 }
 r.root.updateMatrixWorld(true);
 // Maintain ground support through the descent, with a gentle entry.
 groundTarget(target,ease(a/.09));
 target.stain.visible=a>.38;target.stain.scale.setScalar(.15+.85*ease((a-.38)/.65));target.stain.position.set(B.pelvis.getWorldPosition(V()).x,.013,B.pelvis.getWorldPosition(V()).z);
 syncWound(target,p);
}
function sweepFinish(c,t,clock){
 const r=c.rig,feet=actor(r,curveV(sweep.body,t),arc(sweep.hip,t),arc(sweep.chest,t),[vec(sweep.feetL,t),vec(sweep.feetR,t)],[-.12,.25]);
 const {h,q,axis}=swordAt(t);setSword(c,h,q);
 const errL=arm(r,"L",h,axis,V(-.85,-.65,-.22),true,q);
 const errR=arm(r,"R",h.clone().addScaledVector(axis,-.17),axis,V(.85,-.70,-.10),true,q);
 const p=plan(c,"sweep",1.24),e=sweepEvents(c,p);
 if(t<=e.exit){targetFinish(c,p,t,e.first,e.entry);syncWound(c.target,p);}
 else sweepFall(c,p,t,e);
 finish(r);
 const holding=t>=HELD&&t<WITHDRAW;
 return {phase:t<.32?"Full-body load":t<e.first?"Outward sword arc":t<.94?"Sweeping contact":t<1.12?"Pommel-forward follow-through":t<DRIVE?"Snap back":t<e.entry?"Finisher drive":t<HELD?"Impact recoil":holding?"Held contact":t<e.exit?"Withdraw":"Collapse / return",owner:"hand",gripError:Math.max(errL,errR),footError:feet,region:t>=e.first?"torso":null,outcome:t>e.exit?"Fatal":t>=e.first?"Wounded":null,holding,contact:t>=e.first&&t<e.first+.065||t>=e.entry&&t<e.entry+.065||holding,entryClock:e.entry,firstClock:e.first,exitClock:e.exit};
}
// A staged, fictional throw; the three attachment states are derived from
// time rather than accumulated physics, so reverse seeking cannot strand it.
const RELEASE=.86,TOUCH=1.055,IMPACT=1.13,LAND=2.32,GRAB=3.79,EXTRACT=4.45,END=5.85;
const throwPose={
 body:[[0,.025,.718,-.008],[.36,.035,.70,-.10],[.58,.04,.687,-.12],[.86,0,.655,.18],[1.10,0,.678,.25],[1.38,.02,.70,.20],[1.70,.18,.70,.43],[2.02,.40,.69,.81],[2.37,.52,.70,1.19],[2.75,.56,.69,1.57],[3.10,.52,.655,1.90],[3.40,.41,.65,2.20],[3.79,.33,.63,2.45],[4.08,.33,.62,2.45],[4.45,.32,.69,2.46],[4.88,.42,.70,2.31],[5.32,.54,.71,2.19],[5.85,.54,.718,2.19]],
 hip:[[0,0,.10,-.03],[.36,-.10,.23,-.02],[.58,-.16,.34,-.05],[.86,.17,-.10,.06],[1.15,.08,-.05,0],[1.4,0,0,0],[2.7,.02,-.13,0],[3.4,.06,-.75,.025],[3.79,.08,-1.12,.07],[4.08,.12,-1.12,.10],[4.45,-.06,-1.08,-.045],[4.90,0,-.40,0],[5.85,0,-.16,-.03]],
 chest:[[0,.025,-.12,.025],[.36,-.16,.30,.03],[.58,-.20,.30,.05],[.86,.27,-.18,-.04],[1.15,.18,-.10,0],[1.5,.015,0,0],[2.7,.025,0,0],[3.4,.20,-.22,0],[3.79,.28,-.14,.02],[4.08,.32,-.1,.02],[4.45,-.13,.05,-.05],[4.9,.0,.15,0],[5.85,.025,.05,.025]],
 h:[[0,.23,.82,.23],[.24,.22,.98,.16],[.45,.22,1.08,-.32],[.58,.22,1.15,-.39],[.72,.19,1.21,-.02],[.86,.08,1.06,.43]],
 dir:[[0,1.37,-.31,.57],[.24,.80,.54,.35],[.45,.15,.27,.27],[.58,.10,.045,.22],[.72,.045,.01,.22],[.86,-.02,-.08,.22]],
 offset:[[0,0],[.24,.18],[.45,.423],[.86,.423]],
 feetL:[[0,-.145,.075,.11],[.50,-.145,.075,.11],[.66,-.16,.15,.22],[.82,-.17,.075,.40],[1.45,-.17,.075,.40],[1.63,.06,.16,.56],[1.82,.24,.075,.81],[2.02,.24,.075,.81],[2.17,.32,.16,1.02],[2.37,.39,.075,1.28],[2.59,.39,.075,1.28],[2.78,.40,.16,1.48],[2.96,.42,.075,1.76],[3.15,.42,.075,1.76],[3.37,.21,.24,2.15],[3.62,.09,.33,2.43],[4.50,.09,.33,2.43],[4.76,.22,.22,2.45],[5.06,.40,.075,2.28],[5.85,.40,.075,2.28]],
 feetR:[[0,.145,.075,-.09],[.82,.145,.075,-.09],[1.14,.145,.075,-.09],[1.42,.20,.15,.18],[1.62,.31,.075,.44],[1.82,.31,.075,.44],[2.00,.46,.15,.71],[2.18,.57,.075,.99],[2.37,.57,.075,.99],[2.55,.67,.15,1.29],[2.77,.71,.075,1.53],[2.96,.71,.075,1.53],[3.13,.72,.16,1.78],[3.34,.58,.075,2.27],[4.65,.58,.075,2.27],[4.90,.68,.13,2.17],[5.15,.69,.075,2.10],[5.85,.69,.075,2.10]]
};
function throwAttachment(c,p){
 if(p.attachment)return p.attachment;
 H.proxies(c.target,p.z);
 const bone=c.target.rig.bones.spine,entry=bone.localToWorld(V(0,-.045,.145));
 const q=weaponQ(0,-.035,.22),axis=V(0,1,0).applyQuaternion(q);
 const h=entry.clone().addScaledVector(axis,-.93+.18);
 return p.attachment={local:bone.worldToLocal(h.clone()),localQ:bone.getWorldQuaternion(Q()).invert().multiply(q),h,q};
}
function swordThrow(c,t,clock){
 const r=c.rig,p=plan(c,"throw",2.12),embed=throwAttachment(c,p);
 targetAt(c,p,clock-TOUCH,"fatal");
 if(clock>TOUCH+.20){groundTarget(c.target,ease((clock-TOUCH-.20)/.18));syncWound(c.target,p);}
 const bone=c.target.rig.bones.spine,anchor=bone.localToWorld(embed.local.clone()),anchorQ=bone.getWorldQuaternion(Q()).multiply(embed.localQ);
 const anchorAxis=V(0,1,0).applyQuaternion(anchorQ);
 const body=vec(throwPose.body,t),feetL=vec(throwPose.feetL,t),feetR=vec(throwPose.feetR,t);
 // Brace the sole to the actual settled chest in the choreography, not a magic world height.
 const chest=bone.localToWorld(V(0,.055,.155));
 const bracing=ease((t-3.15)/.47)*(1-ease((t-4.50)/.56));
 const brace=V(chest.x+.045,chest.y+.075,chest.z-.04);feetL.lerp(brace,bracing);
 const lift={u:t<1.38?lerp(.36,.12,ease(t/1.1)):lerp(.36,.63,ease((t-3.79)/.85)),weight:t<1.38?.12*ease(t/.30)*(1-ease((t-.9)/.48)):.29*ease((t-3.15)/.55)*(1-ease((t-4.52)/.55))};
 const feet=actor(r,body,between(throwPose.hip,t),between(throwPose.chest,t),[feetL,feetR],[-.22,.17],[0,0],lift);
 let h,q,owner,errR=0,errL=0;
 if(t<=RELEASE){
  h=vec(throwPose.h,t);q=weaponQ(...between(throwPose.dir,t));owner="hand";
  const axis=V(0,1,0).applyQuaternion(q),offset=between(throwPose.offset,t)[0];
  errR=throwingGrip(r,h.clone().addScaledVector(axis,offset),axis,q,t);
 }else if(t<IMPACT){
  const u=(t-RELEASE)/(IMPACT-RELEASE),start=vec(throwPose.h,RELEASE),startQ=weaponQ(...between(throwPose.dir,RELEASE));
  h=start.lerp(anchor,u).add(V(0,.045*4*u*(1-u),0));q=startQ.slerp(anchorQ,u);owner="flight";
 }else if(t<GRAB){h=anchor;q=anchorQ;owner="opponent";}
 else {
  const pull=ease((t-GRAB-.22)/(EXTRACT-GRAB-.22));
  // The same transform is continuous at release, contact and retrieval.
  const pulled=anchor.clone().addScaledVector(anchorAxis,-.32*pull);
  const clear=ease((t-EXTRACT)/.43),lower=ease((t-EXTRACT-.36)/(END-EXTRACT-.36));
  h=pulled.lerp(body.clone().add(V(.11,.34,.17)),clear).lerp(body.clone().add(V(.205,.102,.25)),lower);
  q=anchorQ.clone().slerp(restingQ,lower);owner="hand";
  errR=arm(r,"R",h,V(0,1,0).applyQuaternion(q),V(.75,-.6,-.05),true,q);
 }
 if(t>RELEASE&&t<GRAB){
  const releaseQ=weaponQ(...between(throwPose.dir,RELEASE)),releaseGrip=vec(throwPose.h,RELEASE).addScaledVector(V(0,1,0).applyQuaternion(releaseQ),.423);
  if(t<1.45){
   const g=releaseGrip.lerp(body.clone().add(V(.30,-.10,.20)),ease((t-RELEASE)/.59));
   errR=throwingGrip(r,g,V(0,1,0).applyQuaternion(releaseQ),releaseQ,RELEASE,1-ease((t-RELEASE)/.32));
  }else{
   const walk=Math.sin(t*8.9)*.10*ease((t-1.45)/.25)*(1-ease((t-3.07)/.43)),g=body.clone().add(V(.30,-.10,.20*(1-ease((t-1.45)/.25))+.07*ease((t-1.45)/.25)+walk));
   const reach=ease((t-3.15)/(GRAB-3.15));g.lerp(anchor,reach);
   errR=arm(r,"R",g,anchorAxis,V(.75,-.6,-.05),reach,anchorQ);
  }
 }
 const freeSwing=Math.sin(t*8.9+Math.PI)*.13*ease((t-1.38)/.25)*(1-ease((t-2.91)/.23));
 let off=body.clone().add(V(-.30,-.10,.11+freeSwing));
 if(t>.18&&t<1.20)off.add(V(-.06,.19,.12).multiplyScalar(Math.sin(Math.PI*clamp((t-.18)/1.02,0,1))));
 const effort=.55*ease((t-3.46)/.33)*(1-ease((t-4.52)/.40));
 if(effort>0)off.lerp(h.clone().addScaledVector(V(0,1,0).applyQuaternion(q),.08),effort);
 errL=arm(r,"L",off,V(0,1,0).applyQuaternion(q),V(-.85,-.6,-.05),effort,q,ease((t-4.95)/.52));
 setSword(c,h,q);const captured=approachCapture(r,t);finish(r);
 return {captured,phase:t<.35?"Change grip":t<.65?"Wind-up":t<RELEASE?"Release drive":clock<TOUCH?"Sword airborne":clock<LAND?"Impact and collapse":t<3.15?"Approach":t<GRAB?"Brace and reach":t<EXTRACT?"Effort / extract":"Recover to rest",owner,gripError:Math.max(errL,errR),footError:feet,region:clock>=TOUCH?"torso":null,outcome:clock>=TOUCH?"Fatal":null,contact:clock>=TOUCH&&clock<TOUCH+.07};
}
function sample(c,mode,u,debug=false){
 if(!has(mode))throw Error("Unknown cinematic mode");
 c.group.visible=true;c.sword.visible=true;sweepHandle(c,mode==="sweepFinish");c.rig.root.visible=true;c.rig.shadow.visible=true;
 const clock=clamp(u,0,1)*modes[mode];
 const t=mode==="swordThrow"?clock<=1.38?clock:clock<2.03?1.38:clock-.65:clock;
 const f=mode==="rest"?rest(c,t):mode==="walkCapture"?captureWalk(c,t):mode==="sweepFinish"?sweepFinish(c,t,clock):swordThrow(c,t,clock);
 S.debug(c.rig,debug);S.debug(c.target.rig,debug&&mode!=="rest"&&mode!=="walkCapture");
 c.marker.visible=debug&&!!f.contact;if(c.marker.visible)c.marker.position.copy(c.target.rig.bones.spine.localToWorld(V(0,-.045,.145)));
 return f;
}
return {has,duration,create,hide,sample};
});
