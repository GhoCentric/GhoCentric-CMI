/* Original reusable swordplay asset. Presentation only; no changes to combat outcomes.
   Two-bone IK, three hand-authored attack clips and contact-constrained blade orientation. */
(function(root,factory){
 if(typeof module==="object"&&module.exports)module.exports=factory;
 else root.Swordplay=factory(root.THREE);
})(typeof globalThis!=="undefined"?globalThis:this,function(T){
"use strict";
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const UP=V(0,1,0), clamp=T.MathUtils.clamp, smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const BLADE=.93, ARM1=.285, ARM2=.29, IMPACT=.62, BIND=.27;
const styles=["diagonal","horizontal","thrust"];
const geo={box:new T.BoxGeometry(1,1,1),sphere:new T.IcosahedronGeometry(1,1),cyl:new T.CylinderGeometry(1,1,1,8)};
const materials=new Map();
function material(color,metal=0){const key=color+":"+metal;if(!materials.has(key))materials.set(key,new T.MeshStandardMaterial({color,metalness:metal,roughness:metal?.4:.87,flatShading:true}));return materials.get(key)}
function part(parent,geometry,color,x,y,z,w,h,d,metal=0){const m=new T.Mesh(geo[geometry],material(color,metal));m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);return m}
function group(parent){const g=new T.Group();parent.add(g);return g}
function segment(parent,color,r,metal=0){return part(parent,"cyl",color,0,0,0,r,1,r,metal)}
function link(mesh,a,b){const delta=b.clone().sub(a);mesh.position.copy(a).lerp(b,.5);mesh.scale.y=delta.length();mesh.quaternion.setFromUnitVectors(UP,delta.normalize())}
// Solve a fixed-length upper and lower limb with an explicit bend pole.
function solve(origin,goal,pole,l1,l2){
 const axis=goal.clone().sub(origin), distance=clamp(axis.length(),.025,l1+l2-.001);
 if(axis.lengthSq()<1e-8)axis.set(0,-1,0);else axis.normalize();
 const end=origin.clone().addScaledVector(axis,distance);
 const along=(l1*l1-l2*l2+distance*distance)/(2*distance);
 let bend=pole.clone().addScaledVector(axis,-pole.dot(axis));
 if(bend.lengthSq()<1e-6)bend=V(1,0,0).addScaledVector(axis,-axis.x);
 if(bend.lengthSq()<1e-6)bend=V(0,0,1);
 bend.normalize();
 const joint=origin.clone().addScaledVector(axis,along).addScaledVector(bend,Math.sqrt(Math.max(0,l1*l1-along*along)));
 return {origin:origin.clone(),joint,end};
}
function bladeDistance(point,hilt,axis){
 const along=clamp(point.clone().sub(hilt).dot(axis),.09,BLADE);
 return point.distanceTo(hilt.clone().addScaledVector(axis,along));
}
function curve(keys,t){let j=1;while(j<keys.length-1&&t>keys[j][0])j++;const a=keys[j-1],b=keys[j];return a[1].clone().lerp(b[1],smooth((t-a[0])/(b[0]-a[0])))}
function melee(style,t,shoulder,contact,bind=null){
 // A contact pose moves the hilt toward the target while retaining rigid blade length.
 const to=contact.clone().sub(shoulder),d=to.length(),forward=to.clone().normalize();
 if(d<.001)forward.set(0,0,1);
 // For close passes choose an oblique blade angle, rather than retracting the sword into the body.
 const reach=clamp(d-.80,.12,ARM1+ARM2-.018);
 let hand=shoulder.clone().addScaledVector(forward,reach);
 if(d<.62){hand.add(V(.24,-.08,-.10));}
 hand=solve(shoulder,hand,V(.8,-.6,0),ARM1,ARM2).end;
 const axis=contact.clone().sub(hand).normalize();
 const rest=shoulder.clone().add(V(.07,-.25,.24));
 let wind,windAxis,follow,followAxis;
 if(style==="diagonal"){wind=shoulder.clone().add(V(.12,.28,-.14));windAxis=V(.38,.92,-.18);follow=shoulder.clone().add(V(-.24,-.30,.24));followAxis=V(-.86,-.46,.30)}
 else if(style==="parry"){wind=shoulder.clone().add(V(.22,.05,-.08));windAxis=V(.64,.74,.06);follow=shoulder.clone().add(V(-.04,-.10,.26));followAxis=V(-.35,.85,.37)}
 else if(style==="horizontal"){wind=shoulder.clone().add(V(.30,-.10,-.20));windAxis=V(.98,.05,-.18);follow=shoulder.clone().add(V(-.29,-.17,.24));followAxis=V(-.98,.07,.16)}
 else {wind=shoulder.clone().add(V(.10,-.28,-.23));windAxis=V(0,.10,1);follow=shoulder.clone().add(V(.04,-.10,.36));followAxis=V(.02,.03,1)}
 let handKeys=[[0,rest],[.19,wind],[IMPACT,hand],[.77,follow],[1,rest]],axisKeys=[[0,V(-.13,.66,.75)],[.19,windAxis],[IMPACT,axis],[.77,followAxis],[1,V(-.13,.66,.75)]];
 if(bind){const dir=bind.clone().sub(shoulder).normalize(),bh=solve(shoulder,shoulder.clone().addScaledVector(dir,.22).add(V(.09,-.03,0)),V(.8,-.6,0),ARM1,ARM2).end,ba=bind.clone().sub(bh).normalize();
   handKeys=[[0,rest],[.10,wind],[BIND,bh],[.41,wind.clone().lerp(rest,.35)],[IMPACT,hand],[.78,follow],[1,rest]];
   axisKeys=[[0,V(-.13,.66,.75)],[.10,windAxis],[BIND,ba],[.41,windAxis.clone().lerp(V(-.5,.7,.5),.4)],[IMPACT,axis],[.78,followAxis],[1,V(-.13,.66,.75)]];
 }
 const handGoal=curve(handKeys,t),swordAxis=curve(axisKeys,t).normalize();
 return {hand:handGoal,axis:swordAxis};
}
function makeSword(parent){
 const grip=group(parent);
 part(grip,"cyl",0x4b3121,0,-.045,0,.035,.17,.035);
 part(grip,"sphere",0xb7a069,0,-.15,0,.047,.045,.047,.55);
 part(grip,"box",0xb7a069,0,.068,0,.23,.027,.055,.55);
 // Diamond-cross-section forged blade, tapered point; local +Y is blade axis.
 const verts=[-.044,.085,0,0,.085,.018,.044,.085,0,0,.085,-.018,-.029,.78,0,0,.78,.012,.029,.78,0,0,.78,-.012,0,BLADE,0];
 const indices=[0,4,5,0,5,1,1,5,6,1,6,2,2,6,7,2,7,3,3,7,4,3,4,0,4,8,5,5,8,6,6,8,7,7,8,4,0,1,2,0,2,3];
 const geometry=new T.BufferGeometry();geometry.setAttribute("position",new T.Float32BufferAttribute(verts,3));geometry.setIndex(indices);geometry.computeVertexNormals();
 const m=new T.Mesh(geometry,material(0xd7e0e2,.7));grip.add(m);
 return grip;
}
function create(parent,side){
 const g=group(parent),body=group(g),torso=group(body),head=group(torso);
 const cloth=side?0x9b4139:0x23766c,steel=0x87969a,dark=0x343b39,leather=0x5b4637,skin=0xc69770;
 part(torso,"sphere",cloth,0,.02,0,.245,.28,.15);
 part(torso,"sphere",steel,0,.12,.055,.209,.22,.12,.38);
 part(torso,"box",leather,0,-.16,0,.37,.075,.23);
 part(torso,"box",0xb7a069,0,-.16,.125,.075,.055,.023,.55);
 part(torso,"box",cloth,0,-.25,-.015,.29,.19,.22);
 head.position.y=.34;
 part(head,"sphere",skin,0,.015,.025,.118,.135,.115);
 part(head,"sphere",steel,0,.075,-.01,.135,.13,.13,.42);
 part(head,"box",dark,0,.065,.112,.18,.035,.035);
 part(head,"box",steel,0,.025,.137,.035,.115,.035,.42);
 part(head,"box",steel,0,-.045,-.035,.175,.115,.14,.32);
 const arms=[-1,1].map(sign=>({
  upper:segment(body,cloth,.069),lower:segment(body,steel,.058,.28),joint:part(body,"sphere",dark,0,0,0,.071,.071,.071),
  hand:part(body,"sphere",leather,0,0,0,.054,.067,.055),
  shoulder:part(torso,"sphere",steel,sign*.245,.15,0,.110,.105,.13,.35)
 }));
 const legs=[-1,1].map(()=>({upper:segment(body,dark,.080),lower:segment(body,steel,.061,.25),knee:part(body,"sphere",dark,0,0,0,.074,.077,.070),boot:part(body,"box",leather,0,0,0,.13,.105,.245)}));
 const sword=makeSword(body);
 const shield=group(body);
 // Curved heater shield silhouette.
 const shape=new T.Shape();shape.moveTo(-.22,.26);shape.lineTo(.22,.26);shape.lineTo(.19,-.07);shape.quadraticCurveTo(.10,-.22,0,-.31);shape.quadraticCurveTo(-.10,-.22,-.19,-.07);shape.closePath();
 const shieldMesh=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:.045,bevelEnabled:true,bevelThickness:.018,bevelSize:.015,bevelSegments:1}),material(cloth));shield.add(shieldMesh);
 part(shield,"box",0xb7a069,0,.035,.065,.055,.34,.022,.4);
 part(shield,"sphere",steel,0,.035,.085,.080,.080,.039,.5);
 const bow=group(body);for(let sign of [-1,1]){const limb=part(bow,"box",0x9a7047,0,sign*.17,.025,.04,.34,.052);limb.rotation.x=sign*-.35;const tip=part(bow,"box",0x9a7047,0,sign*.36,-.045,.035,.13,.045);tip.rotation.x=sign*-.6}part(bow,"box",0xd3c5a5,0,0,-.079,.012,.79,.012);
 const horse=group(g);
 part(horse,"sphere",0x75523c,0,.61,-.11,.32,.35,.61);part(horse,"sphere",0x936a48,0,.86,.32,.19,.33,.25);
 part(horse,"sphere",0x936a48,0,1.13,.46,.15,.18,.27);part(horse,"box",0x3c2e24,0,1.09,.64,.22,.13,.17);
 part(horse,"box",cloth,0,.85,-.12,.40,.11,.46);
 const horseLegs=[];for(let x of [-.19,.19])for(let z of [-.43,.27]){const l=group(horse);l.position.set(x,.46,z);part(l,"box",0x75523c,0,-.18,0,.10,.36,.10);part(l,"box",0x382b21,0,-.40,.025,.12,.12,.17);horseLegs.push(l)}
 const tail=part(horse,"box",0x3c2e24,0,.49,-.72,.08,.42,.10);tail.rotation.x=.45;
 for(let x of [-.08,.08])part(horse,"box",0x75523c,x,1.28,.41,.06,.18,.06);
 const shadow=new T.Mesh(new T.CircleGeometry(.38,16),new T.MeshBasicMaterial({color:0x302b22,transparent:true,opacity:.25,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.022;g.add(shadow);
 const rig={g,body,torso,head,arms,legs,sword,shield,bow,horse,horseLegs,side,role:"infantry",lastContact:null};
 setRole(rig,"infantry");pose(rig,{});return rig;
}
function setRole(r,role){r.role=role;r.sword.visible=role!=="archer";r.shield.visible=role==="shield";r.bow.visible=role==="archer";r.horse.visible=role==="cavalry"}
function pose(r,o){
 const {role}=r,mounted=role==="cavalry",t=o.t??0,step=o.step??0,fall=o.fall??0,hit=o.hit??0,attacking=!!o.contact,style=o.style??"diagonal";
 const strike=attacking?smooth(t/.38)*(1-smooth((t-.62)/.38)):0;
 const recoil=hit*.14, pelvis=.745+(mounted?.055:0)-strike*.055;
 const bend=attacking?strike*.09:0;
 const chest=V(0,pelvis+.27-recoil*.14,bend-recoil*.24);
 r.body.position.set(0,(mounted?.64:0)*(1-fall)+fall*.10,0);
 r.body.rotation.set(-.10*hit,0,(o.fallSide??1)*1.51*fall);
 r.horse.rotation.z=mounted?fall*1.43:0;r.horse.position.y=mounted?fall*.12:0;
 r.horseLegs.forEach((l,i)=>{
  l.rotation.x=o.gallop?Math.sin(o.gallop.phase+[0,1.9,.7,2.6][i])*.68*o.gallop.weight:step*(i===0||i===3?1:-1)*.65;
 });
 if(mounted&&o.gallop&&fall===0){
  const lift=(.5+.5*Math.sin(o.gallop.phase*2-.4))*.065*o.gallop.weight;
  r.horse.position.y=lift;r.body.position.y+=lift;
 }
 r.torso.position.copy(chest);r.torso.rotation.set(-.12*strike+.18*hit,attacking?(style==="horizontal"?-.42:.22)*Math.sin(t*Math.PI*2):0,.08*hit);
 r.head.rotation.y=0;
 const shoulder=(sign)=>V(sign*.239,.15,0).applyEuler(r.torso.rotation).add(chest);
 const hipY=pelvis-.035;
 for(let i=0;i<2;i++){const sign=i?1:-1,hip=V(sign*.11,hipY,0);
  const foot=mounted?V(sign*.27,.30,-.08):V(sign*.15,.085+Math.max(0,sign*step)*.12,sign*step*.23-sign*.075-sign*strike*.20);
  const leg=solve(hip,foot,V(0,0,1),.337,.337);
  const l=r.legs[i];link(l.upper,leg.origin,leg.joint);link(l.lower,leg.joint,leg.end);l.knee.position.copy(leg.joint);l.boot.position.copy(leg.end).add(V(0,-.035,.055));
 }
 const ls=shoulder(-1),rs=shoulder(1);
 let left=ls.clone().add(V(-.06,-.32,.20+step*.08)),right=rs.clone().add(V(.07,-.25,.24-step*.08)),axis=V(-.13,.66,.75).normalize();
 if(role==="archer"&&(attacking||o.archerDraw>0)){
   const draw=o.archerDraw??Math.sin(Math.PI*t),ready=attacking?1:draw;
   left=ls.clone().add(V(.02,-.32+.24*ready,.20+.32*ready));
   right=rs.clone().add(V(.07-.26*ready,-.25+.16*ready,.24-.28*draw));
   axis=V(0,0,1);
 }
 else if(attacking){const m=melee(style,t,rs,o.contact,o.bind);right=m.hand;axis=m.axis;left=ls.clone().add(V(-.10,-.19,.27+strike*.08))}
 if(o.carry){r.sword.visible=false;left=ls.clone().add(V(.03,-.13,.30+(o.work??0)*.13));right=rs.clone().add(V(-.03,-.13,.30+(o.work??0)*.13));}
 if(role==="shield")left=ls.clone().add(V(-.025,-.13,.35+(o.guard??0)*.10));
 if(o.bash&&role==="shield"){
   const punch=smooth(t/.53)*(1-smooth((t-.65)/.35));left=ls.clone().add(V(-.015,-.12,.14+.43*punch));right=rs.clone().add(V(.16,-.24,-.17));axis=V(.24,.75,-.33).normalize();
 }
 else if(o.guard&&!attacking&&role!=="archer"){right=rs.clone().add(V(-.09,-.13,.36));axis=V(-.80,.53,.16).normalize()}
 const goals=[left,right];
 let actualRight;
 for(let i=0;i<2;i++){const arm=solve(i?rs:ls,goals[i],V(i?.8:-.8,-.65,.02),ARM1,ARM2);const a=r.arms[i];link(a.upper,arm.origin,arm.joint);link(a.lower,arm.joint,arm.end);a.joint.position.copy(arm.joint);a.hand.position.copy(arm.end);if(i)actualRight=arm.end}
 // At the contact keyframe aim the rigid blade along the actual target vector, not an arbitrary rotation.
 if(attacking&&role!=="archer"&&Math.abs(t-IMPACT)<.00001)axis=o.contact.clone().sub(actualRight).normalize();
 if(o.bind&&Math.abs(t-BIND)<.00001)axis=o.bind.clone().sub(actualRight).normalize();
 r.sword.position.copy(actualRight);r.sword.quaternion.setFromUnitVectors(UP,axis);
 r.shield.position.copy(r.arms[0].hand.position).add(V(0,0,.04));r.shield.rotation.set(-.12,0,0);
 r.bow.position.copy(r.arms[0].hand.position);
 // Wounded units are cosmetic casualties; no additional body can enter the combat simulation.
 const severed=o.casualty==="crawl"&&fall>.78&&!mounted;
 for(const [i,l] of r.legs.entries())for(const part of [l.upper,l.lower,l.knee,l.boot])part.visible=!(severed&&i===1);
 if(severed){r.body.rotation.set(Math.PI/2,0,0);r.body.position.set(0,.17,0);
   const cycle=Math.sin((o.crawlTime??0)*.009);
   for(let i=0;i<2;i++){const shoulderPos=i?rs:ls,a=r.arms[i],arm=solve(shoulderPos,shoulderPos.clone().add(V(i?.08:-.08,.23+(i?cycle:-cycle)*.12,.16)),V(i?1:-1,-.5,0),ARM1,ARM2);link(a.upper,arm.origin,arm.joint);link(a.lower,arm.joint,arm.end);a.joint.position.copy(arm.joint);a.hand.position.copy(arm.end);}
   r.sword.visible=false;r.shield.visible=false;r.bow.visible=false;
 }else if(!o.carry){r.sword.visible=role!=="archer";r.shield.visible=role==="shield";r.bow.visible=role==="archer"}
 if(o.casualty==="pain"&&fall>.98&&!mounted){
   const pulse=Math.sin((o.crawlTime??0)*.008)*Math.exp(-Math.max(0,(o.crawlTime??0)-400)/18000);
   r.body.rotation.z=(o.fallSide??1)*(1.49+.06*pulse);
   r.head.rotation.y=.18*pulse;
 }
 if(o.disarmed)r.sword.visible=false;
 r.lastContact=attacking&&role!=="archer"?bladeDistance(o.contact,actualRight,axis):null;
 return {hilt:actualRight,axis,contactError:r.lastContact,bindError:o.bind?bladeDistance(o.bind,actualRight,axis):null,shoulder:rs};
}
return {create,setRole,pose,solve,melee,bladeDistance,styles,IMPACT,BIND,BLADE,makeSword};
});
