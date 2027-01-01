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
const HOLD=.20,HOLD_AT=1.46,COLLAPSE=2.15;
const modes={rest:2.8,walkCapture:D.walk.duration,sweepFinish:2.65+HOLD+.50,swordThrow:6.50};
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
 body:[[0,0,.700,0],[.32,-.045,.685,-.06],[.58,-.025,.675,.10],[.84,.06,.661,.17],[1.08,.07,.660,.10],[1.22,.035,.665,.13],[1.46,.035,.615,.31],[1.65,.04,.62,.30],[1.98,.04,.682,.10],[2.65,0,.70,0]],
 hip:[[0,0,-.16,0],[.32,-.025,-.65,-.04],[.58,.06,-.18,.025],[.85,.11,.55,.065],[1.08,.06,.64,.035],[1.23,.04,.36,.02],[1.46,.14,.14,.01],[1.65,.12,.13,0],[1.98,.03,0,0],[2.65,0,-.16,0]],
 chest:[[0,.04,.02,0],[.32,-.04,-.37,.025],[.57,.02,-.18,.04],[.83,.06,.48,.045],[1.08,.025,.32,0],[1.23,-.02,-.10,0],[1.46,.26,-.08,0],[1.65,.19,-.08,0],[1.98,.04,.0,0],[2.65,.04,.02,0]],
 h:[[0,-.10,.91,.30],[.32,-.20,.88,.20],[.53,-.15,.88,.31],[.66,-.045,.88,.40],[.80,.07,.88,.40],[.91,.15,.875,.35],[1.10,.19,.87,.31],[1.23,.17,.89,.23],[1.46,.02,.90,.67],[1.59,.02,.90,.67],[1.89,.08,.86,.10],[2.02,.06,.86,.11],[2.19,-.04,.87,.30],[2.65,-.10,.91,.30]],
 // yaw, pitch, sword roll. Hilt advances before the trailing blade changes direction.
 dir:[[0,-.26,.44,.35],[.32,-.95,.025,-.10],[.53,-.90,.025,-.03],[.66,-.50,.02,0],[.80,.22,.02,0],[.91,1.05,.02,.06],[1.10,1.48,.04,.16],[1.23,.32,.02,.18],[1.46,0,0,.20],[1.59,0,0,.20],[1.89,.04,.05,.20],[2.02,.10,.30,.27],[2.19,-.10,.65,.35],[2.65,-.26,.44,.35]],
 feetL:[[0,-.155,.075,.12],[.44,-.155,.075,.12],[.59,-.18,.13,.21],[.76,-.19,.075,.32],[1.16,-.19,.075,.32],[1.34,-.18,.12,.41],[1.45,-.17,.075,.52],[1.83,-.17,.075,.52],[2.12,-.16,.125,.24],[2.35,-.155,.075,.12],[2.65,-.155,.075,.12]],
 feetR:[[0,.155,.075,-.12],[.85,.155,.075,-.12],[1.12,.155,.075,-.12],[1.37,.155,.075,-.12],[1.72,.155,.075,-.12],[2.65,.155,.075,-.12]]
};
function plan(c,key,z){
 if(c.plans[key])return c.plans[key];
 H.proxies(c.target,z);const bone=c.target.rig.bones.spine,local=V(0,-.045,.145);
 const point=bone.localToWorld(local.clone());
 return c.plans[key]={z,clip:{kind:"thrust"},bone:"spine",region:"torso",local:local.toArray(),point:point.toArray(),normal:[0,0,1],direction:[0,0,1]};
}
function targetAt(c,p,age,mode){H.effects(c.target,p,{age:Math.max(0,age),mode,outcome:age<0?null:mode==="fatal"?"Fatal":"Wounded"});}
function sweepFinish(c,t,clock){
 const layer={u:lerp(.14,.35,ease((t-.3)/1.16)),weight:.20*ease((t-.28)/.25)*(1-ease((t-1.60)/.55))};
 const r=c.rig,feet=actor(r,vec(sweep.body,t),between(sweep.hip,t),between(sweep.chest,t),[vec(sweep.feetL,t),vec(sweep.feetR,t)],[-.12,.25],[0,0],layer);
 const h=vec(sweep.h,t),q=weaponQ(...between(sweep.dir,t)),axis=V(0,1,0).applyQuaternion(q);
 setSword(c,h,q);
 const errL=arm(r,"L",h,axis,V(-.85,-.65,-.22),true,q);
 const errR=arm(r,"R",h.clone().addScaledVector(axis,.18),axis,V(.85,-.70,-.10),true,q);
 const p=plan(c,"sweep",1.19),first=.72,second=1.35;
 if(t<COLLAPSE)targetAt(c,p,Math.min(t,second)-first,"cut");
 else{
  const defeat=plan(c,"sweepFatal",p.z+.19);
  targetAt(c,p,second-first,"cut");
  const B=c.target.rig.bones,root=c.target.rig.root,oldPos=root.position.clone(),oldPelvis=B.pelvis.position.clone(),oldRot=S.names.map(n=>B[n].quaternion.clone());
  targetAt(c,defeat,clock-COLLAPSE-HOLD,"fatal");
  const blend=ease((clock-COLLAPSE-HOLD)/.16);
  root.position.lerp(oldPos,1-blend);B.pelvis.position.lerp(oldPelvis,1-blend);
  S.names.forEach((n,i)=>B[n].quaternion.slerp(oldRot[i],1-blend));
  root.updateMatrixWorld(true);c.target.rig.skeleton.update();
 }
 finish(r);
 const holding=clock>=HOLD_AT&&clock<HOLD_AT+HOLD;
 return {phase:t<.32?"Right-side load":t<.66?"Hilt-led travel":t<.91?"Sweeping contact":t<1.23?"Left-side transition":t<second?"Finisher drive":holding?"Held contact":t<1.60?"Finisher contact":t<COLLAPSE?"Withdraw":"Collapse / return",owner:"hand",gripError:Math.max(errL,errR),footError:feet,region:t>=first?"torso":null,outcome:t>=COLLAPSE?"Fatal":t>=first?"Wounded":null,holding,contact:t>=first&&t<first+.065||t>=second&&t<second+.065||holding};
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
  errR=arm(r,"R",h.clone().addScaledVector(axis,offset),axis,V(.9,-.3,-.25),true,q);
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
   errR=arm(r,"R",g,V(0,1,0).applyQuaternion(releaseQ),V(.85,-.55,-.15),1-ease((t-RELEASE)/.32),releaseQ);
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
 const t=mode==="swordThrow"?clock<=1.38?clock:clock<2.03?1.38:clock-.65:mode==="sweepFinish"?Math.min(2.65,clock<=HOLD_AT?clock:Math.max(HOLD_AT,clock-HOLD)):clock;
 const f=mode==="rest"?rest(c,t):mode==="walkCapture"?captureWalk(c,t):mode==="sweepFinish"?sweepFinish(c,t,clock):swordThrow(c,t,clock);
 S.debug(c.rig,debug);S.debug(c.target.rig,debug&&mode!=="rest"&&mode!=="walkCapture");
 c.marker.visible=debug&&!!f.contact;if(c.marker.visible)c.marker.position.copy(c.target.rig.bones.spine.localToWorld(V(0,-.045,.145)));
 return f;
}
return {has,duration,create,hide,sample};
});
