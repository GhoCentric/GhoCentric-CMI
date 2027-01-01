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
const HOLD=.20,HOLD_AT=1.68,SWEEP_END=2.90,FINISH_DRIVE=1.55,SWEEP_CONTACT=.72;
const modes={rest:2.8,walkCapture:D.walk.duration,sweepFinish:SWEEP_END+HOLD+.50,swordThrow:6.50};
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
function arm(r,side,center,axis,pole,grip=true,weaponOrientation=null){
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
 const q=relaxed.slerp(held,weight),wrist=center.clone().sub(V(0,0,.055).applyQuaternion(q).multiplyScalar(weight));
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
 const c={group,rig,model,sword,target,marker,plans:{}};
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
// Authored stage poses, seconds, independent hips/chest and hilt path.
// The combination attack is an authored two-contact cinematic, not a damage resolver.
const sweep={
 body:[[0,0,.700,0],[.32,-.075,.685,-.07],[.58,-.06,.674,.06],[.82,.06,.663,.15],[1.12,.105,.670,.09],[1.36,.065,.68,.04],[1.52,.035,.67,.13],[1.68,.035,.615,.31],[1.81,.04,.62,.30],[2.10,.04,.682,.10],[2.90,0,.70,0]],
 hip:[[0,0,-.08,0],[.32,-.025,-.74,-.04],[.58,.06,-.42,.025],[.82,.11,.42,.065],[1.12,.06,.88,.035],[1.36,.03,.52,.02],[1.52,.04,.16,.02],[1.68,.14,.14,.01],[1.81,.12,.13,0],[2.10,.03,0,0],[2.90,0,-.08,0]],
 chest:[[0,.04,.02,0],[.32,-.04,-.42,.025],[.58,.02,-.26,.04],[.82,.06,.42,.045],[1.12,.025,.40,0],[1.36,.02,.19,0],[1.52,-.02,-.10,0],[1.68,.26,-.08,0],[1.81,.19,-.08,0],[2.10,.04,0,0],[2.90,.04,.02,0]],
 h:[[0,-.04,.82,.24],[.32,-.32,.88,.12],[.50,-.29,.98,.23],[.66,-.14,.99,.39],[.78,.05,.92,.405],[.94,.24,.94,.36],[1.12,.31,.94,.22],[1.36,.27,.94,.23],[1.52,.17,.89,.23],[1.68,.02,.90,.67],[1.81,.02,.90,.67],[2.08,.08,.86,.10],[2.22,.06,.86,.11],[2.42,-.04,.87,.30],[2.90,-.04,.82,.24]],
 // Carry the rigid sword across with both arm sockets. At the end of the
 // sweep the blade trails behind the hilt; only then does it turn into the drive.
 dir:[[0,-.36,.15,.35],[.32,-1.75,.10,-.10],[.50,-1.38,.04,-.03],[.66,-.55,.02,0],[.78,.13,.02,0],[.94,1.15,.03,.06],[1.12,2.66,.04,.16],[1.36,1.62,.04,.18],[1.52,.32,.02,.18],[1.68,0,0,.20],[1.81,0,0,.20],[2.08,.04,.05,.20],[2.22,.10,.30,.27],[2.42,-.10,.65,.35],[2.90,-.36,.15,.35]],
 feetL:[[0,-.155,.075,.12],[.44,-.155,.075,.12],[.59,-.18,.13,.21],[.76,-.19,.075,.32],[1.42,-.19,.075,.32],[1.56,-.18,.12,.41],[1.67,-.17,.075,.52],[2.02,-.17,.075,.52],[2.35,-.16,.125,.24],[2.58,-.155,.075,.12],[2.90,-.155,.075,.12]],
 feetR:[[0,.155,.075,-.12],[.85,.155,.075,-.12],[1.12,.155,.075,-.12],[1.52,.155,.075,-.12],[1.95,.155,.075,-.12],[2.90,.155,.075,-.12]]
};
function plan(c,key,z){
 if(c.plans[key])return c.plans[key];
 H.proxies(c.target,z);const bone=c.target.rig.bones.spine,local=V(0,-.045,.145);
 const point=bone.localToWorld(local.clone());
 return c.plans[key]={z,clip:{kind:"thrust"},bone:"spine",region:"torso",local:local.toArray(),point:point.toArray(),normal:[0,0,1],direction:[0,0,1]};
}
function targetAt(c,p,age,mode){H.effects(c.target,p,{age:Math.max(0,age),mode,outcome:age<0?null:mode==="fatal"?"Fatal":"Wounded"});}
// Match the exact torso proxy in HumanoidTarget.proxies to the frozen cut pose.
// The blade segment is the same rigid geometry sampled by the contact tests.
function sweepTorsoHit(c,t){
 const h=vec(sweep.h,t),q=weaponQ(...between(sweep.dir,t)),axis=V(0,1,0).applyQuaternion(q);
 const shape={bone:"spine",region:"torso",center:V(0,.012,0),size:V(.232,.222,.177),inv:c.target.rig.bones.spine.matrixWorld.clone().invert()};
 const blade=[...h.clone().addScaledVector(axis,.085).toArray(),...h.clone().addScaledVector(axis,.93).toArray()];
 return !!H.hitAt([shape],{blade:[blade,blade]},0);
}
function exitTime(c,p){
 if(p.exitTime!==undefined)return p.exitTime;
 targetAt(c,p,FINISH_DRIVE-SWEEP_CONTACT,"cut");
 let lo=1.81,hi=2.08;
 if(!sweepTorsoHit(c,lo)||sweepTorsoHit(c,hi))throw Error("Invalid sweep withdrawal interval");
 for(let i=0;i<32;i++){const mid=(lo+hi)/2;if(sweepTorsoHit(c,mid))lo=mid;else hi=mid;}
 return p.exitTime=hi;
}
function sweepFinish(c,t,clock){
 const layer={u:lerp(.14,.35,ease((t-.3)/1.38)),weight:.20*ease((t-.28)/.25)*(1-ease((t-1.78)/.55))};
 const r=c.rig,feet=actor(r,vec(sweep.body,t),between(sweep.hip,t),between(sweep.chest,t),[vec(sweep.feetL,t),vec(sweep.feetR,t)],[-.12,.25],[0,0],layer);
 const h=vec(sweep.h,t),q=weaponQ(...between(sweep.dir,t)),axis=V(0,1,0).applyQuaternion(q);
 setSword(c,h,q);
 const errL=arm(r,"L",h,axis,V(-.85,-.65,-.22),true,q);
 const errR=arm(r,"R",h.clone().addScaledVector(axis,.18),axis,V(.85,-.70,-.10),true,q);
 const p=plan(c,"sweep",1.19),exit=exitTime(c,p);
 const elapsed=t-exit;
 if(elapsed<=0)targetAt(c,p,Math.min(t,FINISH_DRIVE)-SWEEP_CONTACT,"cut");
 else{
  const defeat=plan(c,"sweepFatal",p.z+.19);
  targetAt(c,p,FINISH_DRIVE-SWEEP_CONTACT,"cut");
  const B=c.target.rig.bones,root=c.target.rig.root,oldPos=root.position.clone(),oldPelvis=B.pelvis.position.clone(),oldRot=S.names.map(n=>B[n].quaternion.clone());
  // Enter the target fall after its pre-fall stagger. Blend
  // from the held pose as soon as the actual blade segment clears.
  targetAt(c,defeat,.24+elapsed,"fatal");
  const blend=clamp(elapsed/.15,0,1);
  root.position.lerp(oldPos,1-blend);B.pelvis.position.lerp(oldPelvis,1-blend);
  S.names.forEach((n,i)=>B[n].quaternion.slerp(oldRot[i],1-blend));
  root.updateMatrixWorld(true);c.target.rig.skeleton.update();
  c.target.rig.shadow.position.z=B.pelvis.getWorldPosition(V()).z;
 }
 finish(r);
 const holding=clock>=HOLD_AT&&clock<HOLD_AT+HOLD;
 return {phase:t<.32?"Full-body load":t<.66?"Arms / hilt sweep":t<.94?"Sweeping contact":t<1.12?"Hilt-forward follow-through":t<1.52?"Rechamber":t<FINISH_DRIVE?"Finisher drive":holding?"Held contact":t<1.81?"Finisher contact":elapsed<=0?"Withdraw":"Collapse / return",owner:"hand",gripError:Math.max(errL,errR),footError:feet,region:t>=SWEEP_CONTACT?"torso":null,outcome:elapsed>0?"Fatal":t>=SWEEP_CONTACT?"Wounded":null,holding,contact:t>=SWEEP_CONTACT&&t<SWEEP_CONTACT+.065||t>=FINISH_DRIVE&&t<FINISH_DRIVE+.065||holding,exitClock:exit+HOLD};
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
 errL=arm(r,"L",off,V(0,1,0).applyQuaternion(q),V(-.85,-.6,-.05),effort,q);
 setSword(c,h,q);const captured=approachCapture(r,t);finish(r);
 return {captured,phase:t<.35?"Change grip":t<.65?"Wind-up":t<RELEASE?"Release drive":clock<TOUCH?"Sword airborne":clock<LAND?"Impact and collapse":t<3.15?"Approach":t<GRAB?"Brace and reach":t<EXTRACT?"Effort / extract":"Recover to rest",owner,gripError:Math.max(errL,errR),footError:feet,region:clock>=TOUCH?"torso":null,outcome:clock>=TOUCH?"Fatal":null,contact:clock>=TOUCH&&clock<TOUCH+.07};
}
function sample(c,mode,u,debug=false){
 if(!has(mode))throw Error("Unknown cinematic mode");
 c.group.visible=true;c.sword.visible=true;c.rig.root.visible=true;c.rig.shadow.visible=true;
 const clock=clamp(u,0,1)*modes[mode];
 const t=mode==="swordThrow"?clock<=1.38?clock:clock<2.03?1.38:clock-.65:mode==="sweepFinish"?Math.min(SWEEP_END,clock<=HOLD_AT?clock:Math.max(HOLD_AT,clock-HOLD)):clock;
 const f=mode==="rest"?rest(c,t):mode==="walkCapture"?captureWalk(c,t):mode==="sweepFinish"?sweepFinish(c,t,clock):swordThrow(c,t,clock);
 S.debug(c.rig,debug);S.debug(c.target.rig,debug&&mode!=="rest"&&mode!=="walkCapture");
 c.marker.visible=debug&&!!f.contact;if(c.marker.visible)c.marker.position.copy(c.target.rig.bones.spine.localToWorld(V(0,-.045,.145)));
 return f;
}
return {has,duration,create,hide,sample};
});
