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
const SWEEP_END=3.75,HELD=1.60,WITHDRAW=2.16,RELEASED=2.64;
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
const driveRolls={"L":[[0,4.1887902047863905],[0.25833333333333336,4.1887902047863905],[0.26666666666666666,4.101523742186674],[0.275,4.101523742186674],[0.2833333333333333,4.014257279586958],[0.6416666666666667,4.014257279586958],[0.65,4.101523742186674],[0.7083333333333334,4.101523742186674],[0.7166666666666667,4.1887902047863905],[0.75,4.1887902047863905],[0.7583333333333333,4.276056667386107],[0.8916666666666667,4.276056667386107],[0.9,4.363323129985823],[0.95,4.363323129985823],[0.9583333333333334,4.4505895925855405],[1.15,4.4505895925855405],[1.1583333333333334,4.537856055185257],[1.1666666666666667,4.625122517784973],[1.175,4.71238898038469],[1.1833333333333333,4.799655442984406],[1.1916666666666667,4.886921905584122],[1.2,4.974188368183839],[1.2083333333333333,5.061454830783555],[1.2166666666666666,5.148721293383272],[1.225,5.235987755982989],[1.2333333333333334,5.323254218582705],[1.2416666666666667,5.410520681182422],[1.25,5.497787143782138],[1.2583333333333333,5.585053606381854],[1.2666666666666666,5.672320068981571],[1.275,5.759586531581287],[1.2833333333333334,5.8468529941810035],[1.2916666666666667,5.93411945678072],[1.3,6.021385919380437],[1.3083333333333333,6.1086523819801535],[1.3166666666666667,6.19591884457987],[1.325,6.283185307179586],[1.3333333333333333,6.370451769779303],[1.3416666666666666,6.457718232379019],[1.35,6.544984694978735],[1.3583333333333334,6.632251157578452],[1.3666666666666667,6.719517620178168],[1.375,6.806784082777885],[1.3833333333333333,6.894050545377602],[1.3916666666666666,6.894050545377602],[1.4,6.981317007977318],[1.4083333333333334,7.0685834705770345],[1.4166666666666667,7.155849933176751],[1.425,7.155849933176751],[1.4333333333333333,7.243116395776467],[1.4583333333333333,7.243116395776467],[1.4666666666666666,7.330382858376184],[2.16,7.330382858376184]],"R":[[0,5.93411945678072],[0.24166666666666667,5.93411945678072],[0.25,5.8468529941810035],[0.25833333333333336,5.759586531581287],[0.26666666666666666,5.672320068981571],[0.275,5.585053606381854],[0.2833333333333333,5.497787143782138],[0.2916666666666667,5.410520681182422],[0.3,5.323254218582705],[0.30833333333333335,5.235987755982989],[0.31666666666666665,5.148721293383272],[0.325,5.061454830783555],[0.3333333333333333,4.974188368183839],[0.3416666666666667,4.886921905584122],[0.35,4.799655442984406],[0.35833333333333334,4.71238898038469],[0.36666666666666664,4.625122517784973],[0.375,4.537856055185257],[0.38333333333333336,4.4505895925855405],[0.39166666666666666,4.363323129985823],[0.4,4.276056667386107],[0.7416666666666667,4.276056667386107],[0.75,4.363323129985823],[1.15,4.363323129985823],[1.1583333333333334,4.276056667386107],[1.1666666666666667,4.1887902047863905],[1.175,4.101523742186674],[1.1833333333333333,4.014257279586958],[1.1916666666666667,3.9269908169872414],[1.2,3.839724354387525],[1.2083333333333333,3.752457891787808],[1.2166666666666666,3.665191429188092],[2.16,3.665191429188092]]};
const drivePreview={
 body:[[0,.015,.716,-.025],[.18,.015,.716,-.025],[.34,.025,.704,-.005],[.48,.015,.697,.04],[.62,-.015,.69,.095],[.76,-.055,.695,.15],[.92,-.11,.695,.19],[1.01,-.12,.695,.20],[1.11,-.12,.69,.20],[1.24,-.035,.665,.29],[1.40,.045,.625,.46],[1.54,.065,.625,.49],[2.16,.065,.625,.49]],
 hip:[[0,0,.22,-.02],[.18,0,.22,-.02],[.34,.01,.17,-.02],[.48,.02,.085,0],[.62,.015,-.15,.01],[.76,.02,-.34,.015],[.92,.03,-.47,.015],[1.01,.03,-.48,.015],[1.11,.03,-.46,.01],[1.24,.07,-.32,.015],[1.40,.12,-.17,.005],[1.54,.10,-.13,0],[2.16,.10,-.13,0]],
 chest:[[0,.02,.44,.025],[.18,.02,.44,.025],[.34,.025,.31,.02],[.48,.02,.04,.01],[.62,-.01,-.42,.015],[.76,-.015,-.76,.015],[.92,.09,-.86,.09],[1.01,.11,-.86,.10],[1.11,.105,-.83,.09],[1.24,.07,-.62,.01],[1.40,.14,-.43,0],[1.54,.13,-.40,0],[2.16,.13,-.40,0]],
 // Side carry: the sword guard sits near the right hip, pointing aft
 // down the side with the pommel pointing toward the partner. Draw out
 // only as the paired hands actually sweep across the body.
 h:[[0,.105,-.205,.22],[.18,.105,-.205,.22],[.34,.04,-.09,.30],[.48,-.07,-.005,.405],[.62,-.035,-.055,.42],[.76,.02,-.09,.40],[.92,-.11,-.14,.40],[1.01,-.12,-.155,.40],[1.11,-.12,-.155,.40],[1.24,-.11,-.015,.30],[1.40,-.10,.205,.24],[1.54,-.10,.215,.24],[2.16,-.10,.215,.24]],
 // Change the blade's chest-relative direction as it leaves the side.
 // The blade's subsequent passing arc tracks the shoulders.
 dir:[[0,2.35,-.35,.55],[.18,2.35,-.35,.55],[.34,1.88,-.16,.55],[.48,1.41,.005,.55],[.62,1.38,.025,.55],[.76,1.40,.045,.55],[.92,1.40,.02,.55],[1.01,1.40,.025,.55],[1.11,1.40,.03,.55],[1.24,1.17,.48,.55],[1.40,.88,.64,.55],[1.54,.83,.58,.55],[2.16,.83,.58,.55]],
 socket:[[0,.155],[.18,.155],[.34,.28],[.48,.42],[2.16,.42]],
 feetL:[[0,-.15,.075,.12],[.48,-.15,.075,.12],[.67,-.20,.12,.19],[.81,-.27,.075,.31],[1.11,-.27,.075,.31],[1.23,-.21,.12,.46],[1.39,-.17,.075,.65],[2.16,-.17,.075,.65]],
 feetR:[[0,.15,.075,-.08],[.64,.15,.075,-.08],[.77,.18,.105,-.02],[.90,.18,.075,.055],[2.16,.18,.075,.055]],
 yaws:[[0,-.04,.42],[.34,-.04,.42],[.48,-.08,.32],[.76,-.43,-.03],[.92,-.48,-.10],[1.11,-.48,-.10],[1.40,-.10,.12],[2.16,-.10,.12]]
};

// Recovery begins after the exact approved hold. Separate keys avoid
// changing the approved interpolation endpoint tangents.
const sweepRecovery={
 body:[[2.16,.065,.625,.49],[2.48,.04,.665,.22],[2.70,.025,.69,.045],[3.05,.015,.71,-.025],[3.36,.015,.716,-.025],[3.75,.015,.716,-.025]],
 hip:[[2.16,.10,-.13,0],[2.48,.06,-.10,0],[2.70,.015,.04,0],[3.05,0,.17,-.02],[3.36,0,.22,-.02],[3.75,0,.22,-.02]],
 chest:[[2.16,.13,-.40,0],[2.48,.065,-.28,0],[2.70,.025,.08,.015],[3.05,.02,.38,.02],[3.36,.02,.44,.025],[3.75,.02,.44,.025]],
 h:[[2.16,-.10,.215,.24],[2.48,-.08,.14,.20],[2.70,-.06,.02,.30],[3.05,.08,-.15,.24],[3.36,.105,-.205,.22],[3.75,.105,-.205,.22]],
 dir:[[2.16,.83,.58,.55],[2.48,.76,.48,.55],[2.70,1.31,.10,.55],[3.05,2.10,-.27,.55],[3.36,2.35,-.35,.55],[3.75,2.35,-.35,.55]],
 socket:[[2.16,.42],[2.70,.42],[3.10,.22],[3.36,.155],[3.75,.155]],
 feetL:[[2.16,-.17,.075,.65],[2.37,-.17,.075,.65],[2.58,-.18,.13,.40],[2.81,-.15,.075,.12],[3.75,-.15,.075,.12]],
 feetR:[[2.16,.18,.075,.055],[2.70,.18,.075,.055],[2.86,.16,.12,-.03],[3.09,.15,.075,-.08],[3.75,.15,.075,-.08]],
 yaws:[[2.16,-.10,.12],[2.48,-.10,.12],[2.81,-.04,.32],[3.36,-.04,.42],[3.75,-.04,.42]]
};
const recoveryRolls={"L":[[2.16,7.330382858376184],[2.2333333333333334,7.330382858376184],[2.2416666666666667,7.4176493209759],[2.308333333333333,7.4176493209759],[2.316666666666667,7.504915783575616],[2.375,7.504915783575616],[2.3833333333333333,7.592182246175334],[2.466666666666667,7.592182246175334],[2.475,7.67944870877505],[2.4833333333333334,7.766715171374766],[2.5166666666666666,7.766715171374766],[2.525,7.853981633974483],[2.533333333333333,7.941248096574199],[2.5416666666666665,8.028514559173916],[2.55,8.115781021773632],[2.558333333333333,8.203047484373348],[2.566666666666667,8.290313946973065],[2.575,8.377580409572781],[2.5833333333333335,8.464846872172497],[2.591666666666667,8.552113334772214],[2.6,8.63937979737193],[2.6083333333333334,8.726646259971647],[2.6166666666666667,8.813912722571365],[2.625,8.901179185171081],[2.6333333333333333,8.988445647770797],[2.6416666666666666,9.075712110370514],[2.65,9.16297857297023],[2.658333333333333,9.250245035569947],[2.6666666666666665,9.337511498169663],[2.675,9.42477796076938],[2.683333333333333,9.512044423369096],[2.691666666666667,9.599310885968812],[2.7,9.686577348568528],[2.7083333333333335,9.773843811168245],[2.716666666666667,9.861110273767961],[2.7416666666666667,9.861110273767961],[2.75,9.948376736367678],[2.775,9.948376736367678],[2.783333333333333,10.035643198967394],[2.825,10.035643198967394],[2.8333333333333335,10.12290966156711],[2.8833333333333333,10.12290966156711],[2.8916666666666666,10.210176124166827],[2.941666666666667,10.210176124166827],[2.95,10.297442586766543],[3.0083333333333333,10.297442586766543],[3.0166666666666666,10.384709049366261],[3.125,10.384709049366261],[3.1333333333333333,10.471975511965978],[3.75,10.471975511965978]],"R":[[2.16,3.665191429188092],[2.5416666666666665,3.665191429188092],[2.55,3.752457891787808],[2.6333333333333333,3.752457891787808],[2.6416666666666666,3.839724354387525],[2.675,3.839724354387525],[2.683333333333333,3.9269908169872414],[2.7416666666666667,3.9269908169872414],[2.75,4.014257279586958],[2.7666666666666666,4.014257279586958],[2.775,4.101523742186674],[2.783333333333333,4.101523742186674],[2.7916666666666665,4.1887902047863905],[2.8,4.1887902047863905],[2.808333333333333,4.276056667386107],[2.816666666666667,4.276056667386107],[2.825,4.363323129985823],[2.8333333333333335,4.4505895925855405],[2.841666666666667,4.4505895925855405],[2.85,4.537856055185257],[2.8583333333333334,4.625122517784973],[2.8666666666666667,4.71238898038469],[2.875,4.71238898038469],[2.8833333333333333,4.799655442984406],[2.8916666666666666,4.886921905584122],[2.9,4.974188368183839],[2.908333333333333,4.974188368183839],[2.9166666666666665,5.061454830783555],[2.925,5.148721293383272],[2.933333333333333,5.148721293383272],[2.941666666666667,5.235987755982989],[2.95,5.235987755982989],[2.9583333333333335,5.323254218582705],[2.966666666666667,5.323254218582705],[2.975,5.410520681182422],[2.9833333333333334,5.410520681182422],[2.9916666666666667,5.497787143782138],[3.0083333333333333,5.497787143782138],[3.0166666666666666,5.585053606381854],[3.058333333333333,5.585053606381854],[3.066666666666667,5.672320068981571],[3.091666666666667,5.672320068981571],[3.1,5.759586531581287],[3.1333333333333333,5.759586531581287],[3.1416666666666666,5.8468529941810035],[3.183333333333333,5.8468529941810035],[3.191666666666667,5.93411945678072],[3.75,5.93411945678072]]};

// The weapon is attached to the chest-space choreography, not to either
// hand. The two independent IK hands constrain to the same rigid transform.
function sweepRig(c,t,solve=true){
 const r=c.rig,spine=r.bones.spine,keys=t<=WITHDRAW?drivePreview:sweepRecovery,rolls=t<=WITHDRAW?driveRolls:recoveryRolls;
 const hip=arc(keys.hip,t),chest=arc(keys.chest,t);
 const feet=actor(r,curveV(keys.body,t),hip,chest,[vec(keys.feetL,t),vec(keys.feetR,t)],arc(keys.yaws,t));
 const chestQ=spine.getWorldQuaternion(Q()),chestP=spine.getWorldPosition(V()),localH=curveV(keys.h,t),localDir=arc(keys.dir,t);
 const h=localH.clone().applyQuaternion(chestQ).add(chestP),q=chestQ.clone().multiply(weaponQ(...localDir)),axis=V(0,1,0).applyQuaternion(q);
 if(!solve)return {h,q,axis};
 setSword(c,h,q);
 const socket=arc(keys.socket,t)[0],blade=h.clone().addScaledVector(axis,socket),handle=h.clone().addScaledVector(axis,-.055);
 const rollQ=side=>q.clone().multiply(Q().setFromAxisAngle(V(0,1,0),arc(rolls[side],t)[0]));
 const poleR=V(.90,-.65,-.12).applyQuaternion(chestQ),poleL=V(-.85,-.65,-.22).applyQuaternion(chestQ);
 const errR=arm(r,"R",blade,axis,poleR,true,rollQ("R")),errL=arm(r,"L",handle,axis,poleL,true,rollQ("L"));
 r.bones.head.quaternion.copy(rot(-chest[0]*.45,-(hip[1]+chest[1])*.85,0));
 finish(r);
 return {gripError:Math.max(errL,errR),footError:feet,bladeGrip:socket,hiltGrip:-.055,torsoYaw:hip[1]+chest[1],hipYaw:hip[1],localYaw:localDir[0],poles:[poleL.toArray(),poleR.toArray()]};
}
function plan(c,key,z){
 if(c.plans[key])return c.plans[key];
 H.proxies(c.target,z);const bone=c.target.rig.bones.spine,local=V(0,-.045,.145);
 const point=bone.localToWorld(local.clone());
 return c.plans[key]={z,clip:{kind:"thrust"},bone:"spine",region:"torso",local:local.toArray(),point:point.toArray(),normal:[0,0,1],direction:[0,0,1]};
}
function targetAt(c,p,age,mode){H.effects(c.target,p,{age:Math.max(0,age),mode,outcome:age<0?null:mode==="fatal"?"Fatal":"Wounded"});}

function sweepHit(c,t,high=false){
 const {h,axis}=sweepRig(c,t,false),bone=high?"head":"spine",shape={bone,region:high?"lower helmet":"torso",center:high?V(0,-.07,0):V(0,.012,0),size:high?V(.13,.10,.15):V(.232,.222,.177),inv:c.target.rig.bones[bone].matrixWorld.clone().invert()};
 const blade=[...h.clone().addScaledVector(axis,.085).toArray(),...h.clone().addScaledVector(axis,.93).toArray()];
 return H.hitAt([shape],{blade:[blade,blade]},0);
}
function impactPlan(c,p,hit,direction){
 const b=c.target.rig.bones[hit.bone],local=b.worldToLocal(V(...hit.point));
 return {...p,bone:hit.bone,region:hit.region,local:local.toArray(),point:hit.point,normal:local.clone().sub(hit.bone==="head"?V(0,-.07,0):V(0,.012,0)).normalize().toArray(),direction};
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
// Scale the existing cut reaction so it remains a distinct flinch without
// sending the practice opponent out of range of the exact approved motion.
function sweepCut(c,p,t,first){
 const target=c.target,B=target.rig.bones,a=t-first;
 targetAt(c,p,a,"cut");
 if(a<=0)return;
 const feet=["L","R"].map(side=>target.feet[side].p.clone().add(V(0,0,p.z)).lerp(B["foot"+side].getWorldPosition(V()),.40));
 B.pelvis.position.lerp(target.pelvis,.60);
 for(const n of S.names)B[n].quaternion.slerp(target.rest[n],.60);
 target.rig.root.updateMatrixWorld(true);
 for(let i=0;i<2;i++)targetLeg(target,["L","R"][i],feet[i]);
 target.rig.root.updateMatrixWorld(true);target.rig.skeleton.update();
}
function targetFinish(c,p,t,first,entry){
 const target=c.target,B=target.rig.bones;
 sweepCut(c,p,Math.min(t,entry),first);
 if(t<=entry)return;
 const a=t-entry,flinch=ease(a/.085)*(1-ease((a-.11)/.23)),hurt=ease(a/.18),strain=hurt*(.7+.3*Math.sin(a*13));
 const feet=["L","R"].map(side=>B["foot"+side].getWorldPosition(V()));
 B.pelvis.position.y-=.040*hurt+.016*flinch;
 B.pelvis.position.z-=.015*flinch+.020*hurt;
 B.pelvis.quaternion.multiply(rot(-.06*flinch+.04*hurt,0,.045*strain));
 B.spine.quaternion.multiply(rot(-.16*flinch+.12*strain,.03*strain,-.06*strain));
 B.head.quaternion.multiply(rot(-.26*flinch+.12*strain,0,.07*strain));
 for(const side of ["L","R"]){
  const sign=side==="L"?-1:1;
  B["arm"+side].quaternion.multiply(rot(-.33*flinch-.25*strain,0,sign*(.23*flinch+.10*strain)));
  B["elbow"+side].quaternion.multiply(rot(-.32*hurt-.18*flinch,0,0));
 }
 target.rig.root.updateMatrixWorld(true);
 for(let i=0;i<2;i++){
  const side=["L","R"][i],names=["thigh"+side,"knee"+side,"foot"+side],before=names.map(n=>B[n].quaternion.clone());
  targetLeg(target,side,feet[i]);
  names.forEach((n,j)=>B[n].quaternion.slerp(before[j],1-ease(a/.10)));
 }
 target.rig.root.updateMatrixWorld(true);target.rig.skeleton.update();
 // Second impact gets its own short-lived visual cue at the measured contact.
 if(p.finish)for(let i=0;i<target.particles.length;i++){
  const part=target.particles[i];part.visible=a<.24;
  if(part.visible){
   const ang=i*2.39996;
   part.position.copy(V(...p.finish.point)).addScaledVector(V(Math.cos(ang)*.37,.20+i*.03,Math.sin(ang)*.37+.15),a).add(V(0,-1.8*a*a,0));
   part.material.color.setHex(0x9f2225);part.scale.setScalar((1-a/.24)*.85+.08);
  }
 }
}
function sweepEvents(c,p){
 if(p.events)return p.events;
 const cut=t=>{targetAt(c,p,-1,"cut");return sweepHit(c,t)};
 const first=transition(.48,.92,cut,true);
 Object.assign(p,impactPlan(c,p,cut(first),[-1,0,0]));
 const high=t=>{sweepCut(c,p,t,first);return sweepHit(c,t,true)};
 const entry=transition(1.11,HELD,high,true);
 p.finish=impactPlan(c,{z:p.z,clip:{kind:"thrust"}},high(entry),[0,.30,1]);
 const held=t=>{targetFinish(c,p,t,first,entry);return sweepHit(c,t,true)};
 const exit=transition(WITHDRAW,RELEASED,held,false);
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
 const p=plan(c,"sweep",1.28),e=sweepEvents(c,p),pose=sweepRig(c,t);
 if(t<=e.exit){targetFinish(c,p,t,e.first,e.entry);syncWound(c.target,p);}
 else sweepFall(c,p,t,e);
 const holding=t>=HELD&&t<WITHDRAW;
 const contact=t>=e.first&&t<e.first+.065||t>=e.entry&&t<e.entry+.065||holding;
 const hit=t>=e.entry?p.finish:p;
 return {...pose,phase:t<.18?"Tucked right-side start":t<.48?"Draw across / hilt leads":t<e.first?"Torso-driven sweep":t<.92?"Sweeping contact":t<1.11?"Low left-side finish":t<e.entry?"Rising forward lunge":t<HELD?"Impact recoil":holding?"Held contact":t<e.exit?"Withdraw":"Collapse / return",owner:"hand",region:t>=e.entry?"lower helmet":t>=e.first?"torso":null,outcome:t>e.exit?"Fatal":t>=e.first?"Wounded":null,holding,contact,contactPoint:contact?c.target.rig.bones[hit.bone].localToWorld(V(...hit.local)).toArray():null,entryClock:e.entry,firstClock:e.first,exitClock:e.exit};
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
 c.group.visible=true;c.sword.visible=true;c.rig.root.visible=true;c.rig.shadow.visible=true;
 const clock=clamp(u,0,1)*modes[mode];
 const t=mode==="swordThrow"?clock<=1.38?clock:clock<2.03?1.38:clock-.65:clock;
 const f=mode==="rest"?rest(c,t):mode==="walkCapture"?captureWalk(c,t):mode==="sweepFinish"?sweepFinish(c,t,clock):swordThrow(c,t,clock);
 S.debug(c.rig,debug);S.debug(c.target.rig,debug&&mode!=="rest"&&mode!=="walkCapture");
 c.marker.visible=debug&&!!f.contact;if(c.marker.visible)c.marker.position.copy(f.contactPoint?V(...f.contactPoint):c.target.rig.bones.spine.localToWorld(V(0,-.045,.145)));
 return f;
}
return {has,duration,create,hide,sample};
});
