"use strict";
(() => {
const $=id=>document.getElementById(id);
const canvas=$("world");
const dev=!!(window.RevolutionNative&&window.RevolutionNative.developerBuild());
let closeLab=()=>false,clearSelection=()=>{}, busy=false, snapshot=null, sequence=0, pending=null;
function fault(message){$("loading").hidden=true;$("fault").hidden=false;$("faultText").textContent=message}
$("retry").onclick=()=>location.reload();
window.androidBack=()=>{if(closeLab())return;if(!$("developer").hidden){$("developer").hidden=true;return}if(!$("selection").hidden)clearSelection()};
window.resolveWorld=(id,raw,error)=>{
 if(!pending||pending.id!==id)return;
 const callback=pending.callback;pending=null;busy=false;
 if(error){fault(error);return}
 try{const payload=JSON.parse(raw);if(!payload||!payload.state)throw Error("Invalid game response");callback(payload)}
 catch(err){fault(String(err.message||err))}
};
function rpc(action,fields,callback){
 if(busy)return false;
 if(!window.RevolutionNative||!window.RevolutionNative.submitWorld){fault("Open this world in the Android APK.");return false}
 busy=true;const id=String(++sequence);pending={id,callback};
 try{window.RevolutionNative.submitWorld(id,JSON.stringify({action,...fields}))}
 catch(err){pending=null;busy=false;fault(String(err.message||err))}
 return true;
}
try {
const T=window.THREE;
const Motion=window.Swordplay;
const Skeletal=window.SkeletalLab,CinematicLab=window.CinematicLab;
const Infantry=window.InfantryModel,Humanoid=window.HumanoidTarget;
const Diagonal=window.DiagonalLab,TwoHand=window.TwoHandLab,Overhead=window.OverheadLab,Thrust=window.ThrustLab,HalfThrust=window.HalfThrustLab,AssistedSweep=window.AssistedSweepLab;
const Siege=window.SiegeScene;
const Travel=window.BattleMotion;
const Policy=window.Presentation,frameGate=Policy.frameGate();
let profileIndex=1,profile=Policy.profiles[1],highlightsEnabled=true;
try{const saved=Number(localStorage.getItem("revolution.graphics"));if(localStorage.getItem("revolution.graphics")!==null&&Number.isInteger(saved)&&Policy.profiles[saved])profileIndex=saved;highlightsEnabled=localStorage.getItem("revolution.highlights")!=="off";}catch(_){}
profile=Policy.profiles[profileIndex];
if(!T)throw Error("Bundled renderer did not load.");
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:"low-power"});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,profile.ratio));renderer.shadowMap.enabled=profile.shadows;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.3;
const scene=new T.Scene();scene.background=new T.Color(0x34473b);scene.fog=new T.Fog(0x34473b,65,112);
const camera=new T.OrthographicCamera(-1,1,1,-1,.1,180);
const focus=new T.Vector3(0,0,0);let zoom=1,viewH=31,cinematic=false;
function updateCamera(){const w=canvas.clientWidth,h=canvas.clientHeight;viewH= w/h<1.1?34:27;const aspect=w/Math.max(1,h);camera.left=-viewH*aspect/2/zoom;camera.right=-camera.left;camera.top=viewH/2/zoom;camera.bottom=-camera.top;camera.position.set(focus.x+35,37,focus.z+40);camera.lookAt(focus);camera.updateProjectionMatrix()}
function resize(){renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);updateCamera()}
window.addEventListener("resize",resize);
function applyProfile(){
 profile=Policy.profiles[profileIndex];renderer.setPixelRatio(Math.min(devicePixelRatio||1,profile.ratio));
 renderer.shadowMap.enabled=profile.shadows;renderer.shadowMap.needsUpdate=true;resize();frameGate.reset();
 $("graphics").textContent="Graphics: "+profile.name;$("quality").textContent="Shadows: "+(renderer.shadowMap.enabled?"on":"off");
}
$("graphics").onclick=()=>{profileIndex=(profileIndex+1)%Policy.profiles.length;try{localStorage.setItem("revolution.graphics",String(profileIndex));}catch(_){}applyProfile();};
applyProfile();
const hemi=new T.HemisphereLight(0xffedc9,0x415a43,2.3);scene.add(hemi);
const sun=new T.DirectionalLight(0xffe3b5,3.3);sun.position.set(-22,35,-15);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-27,right:27,top:27,bottom:-27,near:1,far:85});sun.shadow.normalBias=.04;sun.shadow.bias=-.0002;scene.add(sun);
const fill=new T.DirectionalLight(0xb4d9ff,.65);fill.position.set(14,12,24);scene.add(fill);
let seed=39573;const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
const mats={};function mat(c){return mats[c]||(mats[c]=new T.MeshStandardMaterial({color:c,roughness:.92,flatShading:true}))}
const boxGeo=new T.BoxGeometry(1,1,1),cylGeo=new T.CylinderGeometry(1,1,1,10),coneGeo=new T.ConeGeometry(1,1,7),rockGeo=new T.DodecahedronGeometry(1,0),sphereGeo=new T.IcosahedronGeometry(1,1);
function mesh(g,geo,c,x,y,z,sx=1,sy=1,sz=1,shadow=true){const m=new T.Mesh(geo,mat(c));m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=shadow;m.receiveShadow=true;g.add(m);return m}
const box=(g,c,x,y,z,w,h,d,shadow=true)=>mesh(g,boxGeo,c,x,y,z,w,h,d,shadow);
const cone=(g,c,x,y,z,w,h,d)=>mesh(g,coneGeo,c,x,y,z,w,h,d);
const cylinder=(g,c,x,y,z,w,h,d)=>mesh(g,cylGeo,c,x,y,z,w,h,d);
const rock=(g,c,x,y,z,w,h,d)=>{let m=mesh(g,rockGeo,c,x,y,z,w,h,d);m.rotation.set(rng()*.3,rng()*6.28,rng()*.2);return m};
function group(x=0,z=0,parent=scene){const g=new T.Group();g.position.set(x,0,z);parent.add(g);return g}
const stone=0xacaa91,stoneDark=0x7f8376,wood=0x6c4932,beam=0x463829,roof=0x405d6c,roofLight=0x536f7c,teal=0x267c76,gold=0xd7aa5b;
const colliders=[],buildings=[],flags=[],smoke=[],actors=[];
const floor=new T.Group();scene.add(floor);
// Continuous countryside, not a floating island surrounded by a blank canvas.
box(floor,0x65794a,0,-.78,0,150,.8,150,false);
for(let i=0;i<90;i++){const x=-58+rng()*116,z=-58+rng()*116;if(Math.abs(x)<23&&Math.abs(z)<21)continue;const g=group(x,z,floor);cylinder(g,0x614b35,0,.4,0,.14,.9,.14);cone(g,0x385b3c,0,1.5,0,.8,2,.8);cone(g,0x527441,0,2.25,0,.6,1.55,.6)}

box(floor,0x5a6645,0,-.33,0,39,.62,34,false);
box(floor,0x6c7751,0,-.07,0,38,.14,33,false);
const terrGeo=new T.PlaneGeometry(38,33,38,33);terrGeo.rotateX(-Math.PI/2);
const colors=[],p=terrGeo.attributes.position;const palette=[0x7d8950,0x74834a,0x87904f,0x657e47,0x8c955b].map(v=>new T.Color(v));
for(let i=0;i<p.count;i++){const color=palette[Math.floor(rng()*palette.length)];colors.push(color.r,color.g,color.b);}
terrGeo.setAttribute("color",new T.Float32BufferAttribute(colors,3));
const ground=new T.Mesh(terrGeo,new T.MeshStandardMaterial({vertexColors:true,roughness:1}));ground.position.y=.01;ground.receiveShadow=true;scene.add(ground);
function path(points,width,col){for(let i=1;i<points.length;i++){const [ax,az]=points[i-1],[bx,bz]=points[i],dx=bx-ax,dz=bz-az;let m=box(floor,col,(ax+bx)/2,.025,(az+bz)/2,width,.025,Math.hypot(dx,dz)+width*.6,false);m.rotation.y=Math.atan2(dx,dz)}}
const mainRoad=[[-13,2],[-8,2],[-4,4],[1,4],[5,2],[11,2],[15,6]];
path(mainRoad,2.5,0xbba174);path([[0,4],[0,-1],[0,-6],[0,-10]],2.3,0xbba174);path([[-7,2],[-7,-4],[-11,-7]],1.7,0xbb9e70);path([[8,2],[8,-5]],1.8,0xbca278);path([[0,4],[0,11]],2.1,0xbba174);path([[-5,4],[-5,10]],1.6,0xbba174);
for(let i=0;i<140;i++){let x=-14+rng()*29,z=2+(rng()-.5)*1.3;let m=box(floor,[0xb3a88d,0xd3bd94,0x958a71][i%3],x,.055,z,.17+rng()*.18,.025,.13+rng()*.2,false);m.rotation.y=rng()*3}
function border(g,w,d){box(g,stoneDark,0,.12,0,w+.25,.24,d+.25)}
function timber(g,w,d,h,color=0xc3a57d){border(g,w,d);box(g,color,0,.3+h/2,0,w,h,d);for(let x of [-w/2+.07,w/2-.07])for(let z of [-d/2+.07,d/2-.07])box(g,beam,x,.3+h/2,z,.15,h,.15);
for(let y of [.35,h+.22]){for(let z of [-d/2-.025,d/2+.025])box(g,wood,0,y,z,w+.12,.14,.12);for(let x of [-w/2-.025,w/2+.025])box(g,wood,x,y,0,.12,.14,d+.1)}
for(let x of [-w/3,w/3]){box(g,beam,x,.3+h/2,d/2+.03,.11,h,.11);box(g,0x463d2d,x,.3+h*.7,d/2+.1,.42,.54,.07);box(g,0xf2bd6f,x,.3+h*.7,d/2+.145,.29,.39,.035)}
for(let z of [-d*.27,d*.27]){box(g,beam,w/2+.03,.3+h/2,z,.1,h,.12);box(g,0xd9a75c,w/2+.09,.3+h*.68,z,.07,.4,.32)}
box(g,0x3a332b,0,.38+.55,d/2+.08,.73,1.1,.1);box(g,wood,0,.38+.55,d/2+.145,.58,1.0,.06);box(g,gold,.18,.85,d/2+.19,.045,.055,.04);
}
function gable(g,w,d,y,rise,color=roof){const shape=new T.Shape();shape.moveTo(-w/2,0);shape.lineTo(w/2,0);shape.lineTo(0,rise);shape.closePath();const geo=new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false});const m=new T.Mesh(geo,mat(color));m.position.set(0,y,-d/2);m.castShadow=true;m.receiveShadow=true;g.add(m);
for(let s of [-1,1]){const length=Math.hypot(w/2,rise),angle=Math.atan2(rise,w/2);for(let j=0;j<6;j++){const f=(j+.5)/6;const a=box(g,j%3===0?roofLight:color,s*(w/2*f),y+rise*(1-f)+.035,0,length/6+.025,.07,d+.055);a.rotation.z=-s*angle}}
box(g,roofLight,0,y+rise+.04,0,.12,.1,d+.17)}
function banner(g,x,y,z,col=teal){box(g,wood,x,y+.15,z,.055,1.4,.055);let cloth=box(g,col,x+.37,y+.62,z,.7,.37,.035);box(g,gold,x+.33,y+.62,z+.022,.075,.22,.018);flags.push(cloth)}
function windowBlock(g,x,y,z){box(g,0x393d38,x,y,z,.24,.45,.08);box(g,0xd5b370,x,y-.22,z+.03,.34,.07,.13)}
function house(id,name,description,x,z,w,d,h,kind){const g=group(x,z);timber(g,w,d,h);gable(g,w+.45,d+.45,h+.3,1.1,kind==="farm"?0x9b7140:roof);banner(g,-w*.37,h+.1,d/2+.16);
if(kind==="smith"){box(g,stoneDark,w*.32,h+1.15,-d*.16,.55,2.35,.55);box(g,stone,w*.32,h+2.29,-d*.16,.72,.2,.72);const forge=box(g,0x272d29,w*.9,.55,.3,.9,1.1,.85);box(g,0xdb6d28,w*.9,.68,.76,.48,.35,.04);for(let j=0;j<3;j++)box(g,wood,w*.85+j*.16,.15,1.1,.13,.28,.5);smoke.push({x:x+w*.32,y:h+2.45,z:z-d*.16})}
if(kind==="farm"){for(let j=0;j<8;j++)for(let k=0;k<5;k++){let tx=x+3.3+j*.37,tz=z-1+k*.48;let c=[0xcba74e,0xe2c065,0xd8ba59][(j+k)%3];box(floor,0x8e7444,tx,.035,tz,.34,.045,.43,false);cylinder(floor,c,tx,.31,tz,.04,.57,.04);cone(floor,c,tx,.58,tz,.13,.35,.13)}}
if(kind==="barracks"){for(let i=0;i<3;i++){let tx=x-1.3+i*1.3;box(floor,wood,tx,.67,z+d/2+1.6,.09,1.34,.09);box(floor,0x8c6b43,tx,1.15,z+d/2+1.6,.54,.12,.13);cylinder(floor,0x9e7751,tx,.94,z+d/2+1.66,.3,.1,.3).rotation.x=Math.PI/2;}}
register(id,name,description,g,w,d,z+d/2+1);
return g}
function register(id,name,description,g,w,d,doorZ){const item={id,name,description,g,x:g.position.x,z:g.position.z,w,d,door:new T.Vector3(g.position.x,0,doorZ)};buildings.push(item);colliders.push({x:item.x,z:item.z,w:w+.55,d:d+.55});g.traverse(o=>{if(o.isMesh)o.userData.building=id});return item}
function tower(g,x,z,w,h){box(g,stoneDark,x,.22,z,w+.24,.44,w+.24);box(g,stone,x,h/2,z,w,h,w);for(let i=0;i<4;i++){let yy=.55+i*h/4;box(g,stoneDark,x,yy,z+w/2+.018,w,.035,.035);box(g,stoneDark,x+w/2+.018,yy,z,.035,.035,w)}
box(g,stoneDark,x,h+.08,z,w+.25,.18,w+.25);for(let i of [-1,0,1]){box(g,stone,x+i*w/2.9,h+.35,z+w*.46,.37,.54,.33);box(g,stone,x+i*w/2.9,h+.35,z-w*.46,.37,.54,.33);if(i===0){box(g,stone,x+w*.46,h+.35,z,.33,.54,.37);box(g,stone,x-w*.46,h+.35,z,.33,.54,.37)}}
windowBlock(g,x,h*.72,z+w/2+.035)}
const keep=group(0,-7.3);border(keep,5.7,4.5);box(keep,stone,0,1.45,0,5.1,2.9,4.0);for(let j=0;j<5;j++){box(keep,stoneDark,0,.36+j*.54,2.01,5.08,.045,.045);box(keep,stoneDark,2.56,.36+j*.54,0,.045,.045,4)}
for(let x of [-2.1,2.1])for(let z of [-1.55,1.55])tower(keep,x,z,1.6,3.7);
box(keep,stone,0,2.9,-.45,2.5,4.2,2.2);gable(keep,2.9,2.7,5.05,1.4,roof);windowBlock(keep,0,4.2,.69);
box(keep,0x302e29,0,.8,2.06,1.02,1.6,.09);box(keep,wood,0,.8,2.12,.83,1.48,.06);
for(let i=0;i<3;i++)box(keep,stoneDark,0,.065+i*.11,2.92-i*.26,1.9,.13,.55);
banner(keep,0,5.65,0);banner(keep,-2.04,2.75,2.4);banner(keep,2.04,2.75,2.4);
register("keep","Rebel keep","Command the stronghold.",keep,5.9,4.8,-3.9);
house("barracks","Barracks","Your training grounds.",-7,-2.0,3.5,2.8,1.9,"barracks");
house("forge","Blacksmith","A place to forge weapons.",5,-3.3,3,2.5,1.7,"smith");
house("farm","Farm","Fields and future food production.",9.4,5.8,2.5,2.3,1.55,"farm");
house("store","Storehouse","Supplies for the rebellion.",-5.7,8.3,3,2.4,1.55,"store");
const mine=group(-12.7,-7);for(let j=0;j<16;j++){const a=j/15*Math.PI;rock(mine,j%3===0?stoneDark:0x929480,Math.cos(a)*2.15,.8+Math.sin(a)*.7,Math.sin(a)*-.9,1.2,.9,1.1)}
box(mine,0x32322b,0,.72,.2,1.2,1.5,.23);for(let x of [-.85,.85])box(mine,wood,x,.9,.4,.26,1.8,.28);box(mine,wood,0,1.85,.4,2.0,.32,.29);
for(let j=0;j<5;j++)rock(mine,gold,-.7+j*.27,.19,1.1+rng()*.35,.2,.23,.22);
register("mine","Gold mine","The mountain holds valuable ore.",mine,5,2.5,-4.8);
const camp=group(0,9.4);
for(let i=0;i<2;i++){const g=group(-1.2+i*2.4,0,camp);box(g,wood,0,.08,0,1.8,.12,2);gable(g,2.1,2.1,.18,1.45,i?0xb69965:teal);box(g,wood,0,.25,1.12,.1,1.55,.1)}
const fire=group(0,1.35,camp);for(let i=0;i<9;i++)rock(fire,stone,Math.cos(i/9*6.28)*.42,.09,Math.sin(i/9*6.28)*.42,.15,.11,.14);
const flame=cone(fire,0xfb9e42,0,.36,0,.27,.55,.27);cone(fire,0xffce58,0,.26,0,.16,.43,.16);smoke.push({x:0,y:.65,z:10.75});register("camp","Rebel camp","Gather under the rebel banner.",camp,4.5,2.8,11.5);
// Fortifications: partial wall, deliberately open passage for movement.
for(let x of [2.5,4.5,6.5,8.5,10.5,12.5]){let g=group(x,12.35);box(g,stoneDark,0,.16,0,2.06,.32,.65);box(g,stone,0,.7,0,2.02,1.1,.55);for(let j=0;j<3;j++)box(g,stone,(j-1)*.66,1.38,0,.4,.32,.62);colliders.push({x,z:12.35,w:2.05,d:.85})}
for(let x of [-11.5,-9.5,-7.5]){const g=group(x,12.35);for(let j=0;j<5;j++){let m=box(g,wood,(j-2)*.4,.77,0,.32,1.5,.32);cone(g,0xa27d4d,m.position.x,1.67,0,.23,.41,.23)}colliders.push({x,z:12.35,w:2.05,d:.6})}
function tree(x,z,s){const g=group(x,z);cylinder(g,0x614b35,0,.45*s,0,.15*s,.9*s,.15*s);for(let i=0;i<3;i++)cone(g,[0x34563c,0x476a43,0x56784b][i],0,(1.05+i*.65)*s,0,(.9-i*.17)*s,1.55*s,(.9-i*.17)*s);colliders.push({x,z,w:.65*s,d:.65*s})}
for(let i=0;i<74;i++){let x=-18+rng()*36,z=-15+rng()*30;if((Math.abs(x)>14.5||Math.abs(z)>13.4)&&!colliders.some(b=>Math.abs(x-b.x)<b.w/2+1&&Math.abs(z-b.z)<b.d/2+1))tree(x,z,.75+rng()*.75)}
for(let i=0;i<35;i++){let x=(rng()<.5?-1:1)*(14+rng()*3.5),z=-15+rng()*29;rock(floor, i%2?0x98998a:0x7d857b,x,.17,z,.25+rng()*.42,.25+rng()*.3,.25+rng()*.38)}
// Small river along the edge, rendered with a moving highlight.
box(floor,0x657e78,-17.8,.025,0,2.2,.04,31,false);box(floor,0x6f9ea0,-17.8,.055,0,1.65,.045,30.8,false);
const ripples=[];for(let i=0;i<17;i++){let m=box(floor,0x9ac1bd,-17.8+(rng()-.5)*1.1,.088,-14+i*1.75,.21,.022,1.0,false);ripples.push(m)}
const bridge=group(-17.8,2);for(let i=0;i<13;i++)box(bridge,0x9a794d,-1.2+i*.2,.2,0,.21,.23,1.7);for(let z of [-.82,.82])box(bridge,wood,0,.59,z,2.5,.1,.11);
// Batch the immutable environment by geometry/material to cut draw calls.
scene.updateMatrixWorld(true);
const movingMeshes=new Set([...flags,...ripples,flame]);
const batches=new Map();
scene.traverse(o=>{
 if(!o.isMesh||movingMeshes.has(o)||o.geometry===terrGeo||Array.isArray(o.material))return;
 const key=[o.geometry.uuid,o.material.uuid,o.castShadow,o.receiveShadow].join("|");
 if(!batches.has(key))batches.set(key,[]);batches.get(key).push(o);
});
for(const list of batches.values()){
 if(list.length<3)continue;
 const first=list[0],batch=new T.InstancedMesh(first.geometry,first.material,list.length);
 batch.castShadow=first.castShadow;batch.receiveShadow=first.receiveShadow;
 list.forEach((o,i)=>{batch.setMatrixAt(i,o.matrixWorld);o.visible=false});
 batch.instanceMatrix.needsUpdate=true;batch.computeBoundingSphere();scene.add(batch);
}
// Actor geometry and joint animation.
function actor(x,z,col,kind="worker"){const g=group(x,z);const body=new T.Group();g.add(body);const legL=new T.Group(),legR=new T.Group();body.add(legL,legR);legL.position.set(-.105,.31,0);legR.position.set(.105,.31,0);for(let l of [legL,legR]){box(l,0x4b4538,0,-.13,0,.125,.27,.13);box(l,0x372f27,0,-.27,.035,.14,.11,.21)}
box(body,col,0,.5,0,.38,.4,.23);box(body,wood,0,.39,.012,.41,.07,.25);
mesh(body,sphereGeo,0xd6a477,0,.85,0,.155,.18,.15);const helmet=kind==="soldier"||kind==="player";if(helmet){mesh(body,sphereGeo,0x85918b,0,.91,-.015,.17,.14,.16);box(body,gold,0,.91,.13,.21,.035,.025)}
const armL=new T.Group(),armR=new T.Group();armL.position.set(-.22,.66,0);armR.position.set(.22,.66,0);body.add(armL,armR);
for(let a of [armL,armR]){box(a,col,0,-.11,0,.11,.24,.13);mesh(a,sphereGeo,0xd6a477,0,-.25,0,.065,.075,.065)}
if(helmet){box(armR,0xb9c4b9,0,-.34,.11,.055,.56,.045).rotation.x=-.25;box(armR,wood,0,-.14,.1,.17,.05,.07);let shield=box(armL,teal,0,-.12,.17,.28,.37,.09);box(armL,gold,0,-.12,.23,.055,.29,.025)}
if(kind==="worker"){box(armR,wood,0,-.20,.09,.08,.43,.08)}
if(kind==="player"){body.scale.setScalar(1.25);box(body,gold,0,.56,-.15,.22,.1,.04)}
const item={g,body,legL,legR,armL,armR,kind,route:[],routeIndex:0,speed:kind==="player"?4.4:1.2,offset:rng()*6.28};actors.push(item);return item}
const player=actor(0,4.7,0x267c76,"player");
const workers=[actor(-5.8,1.5,0xb18b56),actor(3.4,3.1,0xb48d5b),actor(8.8,2.2,0xb69e6a),actor(-9,-4.9,0x8d7756),actor(-4.5,7,0xc39459)];
workers[0].route=[[-5.8,1.5],[-7,0.3],[-6.5,2.7],[-3,4]];
workers[1].route=[[3.4,3.1],[5,-.7],[5,2],[1.6,3.6]];
workers[2].route=[[8.8,2.2],[10.5,3.8],[8.1,3.6],[7.5,2.1]];
workers[3].route=[[-9,-4.9],[-11.6,-4.9],[-10,-2.3],[-8.5,0]];
workers[4].route=[[-4.5,7],[-5.7,10.8],[-3,10.2],[-3,5]];
function trainingUnit(i){const s=battleActor(0,"infantry",-10+(i%4)*1.2,5.5+Math.floor(i/4)*1.15);scene.add(s.g);s.g.rotation.y=.1;return s}
const army=[];
const marker=new T.Mesh(new T.RingGeometry(.32,.42,36),new T.MeshBasicMaterial({color:0xf9d66c,depthWrite:false,transparent:true,opacity:.95,side:T.DoubleSide}));marker.rotation.x=-Math.PI/2;marker.position.set(0,.10,4.7);scene.add(marker);
const selectionRing=new T.Mesh(new T.RingGeometry(.91,1,40),new T.MeshBasicMaterial({color:0xffd47c,depthWrite:false,transparent:true,opacity:.85,side:T.DoubleSide}));selectionRing.rotation.x=-Math.PI/2;selectionRing.visible=false;scene.add(selectionRing);
const smokePuffs=[];for(let i=0;i<smoke.length;i++)for(let j=0;j<5;j++){let m=mesh(scene,sphereGeo,0xa0a59a,0,0,0,.2,.2,.2,false);m.material=new T.MeshStandardMaterial({color:0xb6bab0,transparent:true,opacity:.25,roughness:1,depthWrite:false});smokePuffs.push({m,origin:smoke[i],index:j})}
function blocked(x,z){return x<-16.5||x>16.5||z<-14.5||z>14.5||colliders.some(b=>Math.abs(x-b.x)<b.w/2+.25&&Math.abs(z-b.z)<b.d/2+.25)}
// Deterministic grid A*: collision-free paths, door targets and no teleporting.
function plan(x,z,gx,gz){const step=.5, q=v=>Math.round(v/step), key=(a,b)=>a+","+b;let sx=q(x),sz=q(z),tx=q(gx),tz=q(gz);if(blocked(tx*step,tz*step))return null;
const start=key(sx,sz),end=key(tx,tz),open=[{a:sx,b:sz,g:0,f:0}],best=new Map([[start,0]]),prev=new Map();while(open.length){open.sort((a,b)=>a.f-b.f||a.g-b.g);const n=open.shift(),k=key(n.a,n.b);if(best.get(k)!==n.g)continue;if(k===end){const route=[];let k2=end;while(k2!==start){const [a,b]=k2.split(",").map(Number);route.push([a*step,b*step]);k2=prev.get(k2)}return route.reverse()}
for(let [da,db] of [[1,0],[-1,0],[0,1],[0,-1]]){let a=n.a+da,b=n.b+db,k2=key(a,b),g=n.g+1;if(blocked(a*step,b*step)||g>=(best.get(k2)??Infinity))continue;best.set(k2,g);prev.set(k2,k);open.push({a,b,g,f:g+Math.abs(a-tx)+Math.abs(b-tz)})}}return null}
function go(x,z){const route=plan(player.g.position.x,player.g.position.z,x,z);if(route===null){$("objective").textContent="Choose a clear path";return false}player.route=route;player.routeIndex=0;marker.position.set(Math.round(x*2)/2,.10,Math.round(z*2)/2);$("objective").textContent=route.length?"Moving":"Ready";return true}
let selected=null, raidActive=false;
clearSelection=()=>{selected=null;selectionRing.visible=false;$("selection").hidden=true;
 for(const id of ["armyTraining","training","royalTraining","raidStart"])$(id).hidden=true;
};
function select(b){if(raidActive||lab)return;selected=b;selectionRing.position.set(b.x,.10,b.door.z);selectionRing.visible=true;$("selection").hidden=false;$("name").textContent=b.name;$("symbol").textContent=({keep:"♜",barracks:"⚔",forge:"⚒",farm:"♧",mine:"◆",store:"▣",camp:"⚑"})[b.id];go(b.door.x,b.door.z);refreshPanel()}
let trainGroup="assault";
function refreshPanel(){
 if(!selected||!snapshot)return;
 const b=selected.id,s=snapshot.state,l=s.levels[b],p=snapshot.production;
 $("name").textContent=selected.name+" · "+l;
 $("description").textContent=({mine:"+"+p.gold+" gold / day",farm:"+"+p.food+" food / day",forge:"+"+p.arms+" arms / day",barracks:"Train troops",store:snapshot.capacity+" storage",camp:"Deploy your rebels",keep:"Unlock building upgrades"})[b];
 $("upgrade").textContent=l===5?"Max level":"Upgrade · "+snapshot.upgrade_costs[b]+" ◆";
 $("upgrade").hidden=b==="barracks"&&l===5;$("upgrade").disabled=l===5||(b!=="keep"&&l>=s.levels.keep)||s.gold<snapshot.upgrade_costs[b];
 const barracks=b==="barracks";
 $("armyTraining").hidden=!barracks;$("training").hidden=!barracks||trainGroup==="royal";$("royalTraining").hidden=!barracks||trainGroup!=="royal";
 const roster=trainGroup==="reserve"?s.reserve:s.roster;
 for(const [id,group,label,count,cap] of [["trainAssault","assault","Assault",s.troops,snapshot.troop_cap],["trainReserve","reserve","Reserve",s.reserve?.length??0,snapshot.troop_cap],["trainRoyal","royal","Royal",s.royal?.length??0,snapshot.royal_cap??12]]){
   $(id).className=trainGroup===group?"roleSelected":"";$(id).textContent=label+" "+count+"/"+cap;
 }
 $("armyCounts").textContent=trainGroup==="royal"?"◆ 15   ✿ 6   ⚒ 5":"✿ 3   ⚒ 2";
 for(const [id,role] of Object.entries({train:"infantry",trainShield:"shield",trainArcher:"archer",trainCavalry:"cavalry",trainKnight:"knight",trainWarlord:"warlord",trainExecutioner:"executioner",trainRoyalGuard:"royal_guard"})){
   const source=["trainKnight","trainWarlord","trainExecutioner","trainRoyalGuard"].includes(id)?s.royal:roster;
   $("count-"+id).textContent=String((source??[]).filter(r=>r===role).length);
 }
 for(const id of ["train","trainShield","trainArcher","trainCavalry"])$(id).disabled=(roster?.length??0)>=snapshot.troop_cap||s.food<3||s.arms<2;
 for(const id of ["trainKnight","trainWarlord","trainExecutioner","trainRoyalGuard"])$(id).disabled=(s.royal?.length??0)>=(snapshot.royal_cap??12)||s.food<6||s.arms<5||s.gold<15;
 const elite=trainGroup==="royal",activeRoster=elite?s.royal:roster,limit=elite?snapshot.royal_cap:snapshot.troop_cap;
 const missing=[];
 if(s.food<(elite?6:3))missing.push((elite?6:3)-s.food+" food");
 if(s.arms<(elite?5:2))missing.push((elite?5:2)-s.arms+" arms");
 if(elite&&s.gold<15)missing.push(15-s.gold+" gold");
 $("trainingStatus").textContent=activeRoster.length>=limit?"This formation is full.":missing.length?"Need "+missing.join(", ")+" · Collect supplies.":"";
 $("trainingStatus").hidden=!barracks||!$("trainingStatus").textContent;
 $("swapArmy").disabled=!(s.reserve?.length);

 $("raidStart").hidden=b!=="camp"&&b!=="keep";
}
$("close").onclick=clearSelection;
$("upgrade").onclick=()=>{if(selected)command("upgrade",{building:selected.id})};
for(const [id,role] of Object.entries({train:"infantry",trainShield:"shield",trainArcher:"archer",trainCavalry:"cavalry"}))$(id).onclick=()=>command("train",{role,group:trainGroup});
for(const [id,role] of Object.entries({trainKnight:"knight",trainWarlord:"warlord",trainExecutioner:"executioner",trainRoyalGuard:"royal_guard"}))$(id).onclick=()=>command("train",{role,group:"royal"});
for(const [id,g] of [["trainAssault","assault"],["trainReserve","reserve"],["trainRoyal","royal"]])$(id).onclick=()=>{trainGroup=g;refreshPanel()};
$("swapArmy").onclick=()=>command("army:swap");
$("collect").onclick=()=>command("day");
$("raidStart").onclick=$("raidQuick").onclick=()=>{
 if(snapshot.state.troops<3){select(buildings.find(b=>b.id==="barracks"));$("objective").textContent="Recruit "+(3-snapshot.state.troops)+" more rebel(s)";return}
 if(snapshot.state.food<5){$("objective").textContent="Need 5 food · collect supplies";return}
 command("raid:start");
};
$("retreat").onclick=()=>command("raid:retreat");
$("beginBattle").onclick=()=>{if(formation&&formation.every(u=>u[1]>=0)){enableBattleAudio();command("raid:battle",{formation,interactive:true})}};
$("reinforce").onclick=()=>{if(replayDone&&snapshot.can_reinforce){enableBattleAudio();command("raid:reinforce",{interactive:true})}};
$("returnBase").onclick=()=>{if(replayDone)command("raid:return")};
$("skipBattle").onclick=()=>{if(replay&&!busy)finishReplay(true)};
$("withdrawAssault").onclick=()=>{
 if(!replay||replayDone||busy||snapshot.state.raid.stage!=="active"||$("withdrawAssault").hidden)return;
 const at=displayedFrame;
 const oldLead=leadIn,used=highlightUsed;
 rpc("raid:withdraw",{frame:at},data=>{
   if(!data.ok){$("objective").textContent=data.note;return;}
   snapshot=data;
   // Rebuild the committed branch at the decision frame, not from the start.
   startReplay(data.state.raid.report,at);
   highlightUsed=used;highlightPlan=[];leadIn=oldLead;
   replayStart=performance.now()-at*ROUND_MS;
   $("objective").textContent="Withdrawal ordered";
 });
};

const ray=new T.Raycaster(),mouse=new T.Vector2(),plane=new T.Plane(new T.Vector3(0,1,0),0),worldPoint=new T.Vector3();
function cast(x,y){const r=canvas.getBoundingClientRect();mouse.set((x-r.left)/r.width*2-1,-(y-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);return ray}
function tap(x,y){if(raidActive){tapFormation(x,y);return}cast(x,y);let hit=ray.intersectObjects(buildings.map(b=>b.g),true).find(h=>h.object.userData.building);if(hit){const b=buildings.find(b=>b.id===hit.object.userData.building);select(b);return}if(ray.ray.intersectPlane(plane,worldPoint)){clearSelection();go(worldPoint.x,worldPoint.z)}}
const pointers=new Map();let drag=false,previous=null;
function pinchData(){const [a,b]=[...pointers.values()];return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}}
function pan(dx,dy){if(replay&&!replayDone&&highlightsEnabled)manualCamera();let amount=viewH/Math.max(1,canvas.clientHeight)/zoom;const right=new T.Vector3(1,0,0).applyQuaternion(camera.quaternion);right.y=0;right.normalize();const up=new T.Vector3(right.z,0,-right.x);focus.addScaledVector(right,-dx*amount);focus.addScaledVector(up,dy*amount*1.35);focus.x=T.MathUtils.clamp(focus.x,-13,13);focus.z=T.MathUtils.clamp(focus.z,raidActive?-24:-11,raidActive?24:11);updateCamera()}
function setZoom(v){zoom=T.MathUtils.clamp(v,.75,cinematic?4.5:1.9);updateCamera()}
canvas.addEventListener("pointerdown",e=>{canvas.setPointerCapture(e.pointerId);if(!pointers.size)drag=false;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY});if(pointers.size===2){drag=true;previous=pinchData()}});
canvas.addEventListener("pointermove",e=>{let p=pointers.get(e.pointerId);if(!p)return;let dx=e.clientX-p.x,dy=e.clientY-p.y;if(lab){p.x=e.clientX;p.y=e.clientY;drag=true;labAngle-=dx*.009;labTilt=T.MathUtils.clamp(labTilt+dy*.006,.08,1.2);return;}if(Math.hypot(e.clientX-p.startX,e.clientY-p.startY)>7)drag=true;p.x=e.clientX;p.y=e.clientY;if(pointers.size===2){let now=pinchData();if(previous&&previous.d>0){pan(now.x-previous.x,now.y-previous.y);setZoom(zoom*now.d/previous.d)}previous=now}else if(drag&&pointers.size===1)pan(dx,dy)});
function end(e,cancel=false){if(!pointers.has(e.pointerId))return;const isTap=!cancel&&!drag&&pointers.size===1;pointers.delete(e.pointerId);previous=null;if(isTap&&!lab)tap(e.clientX,e.clientY)}
canvas.addEventListener("pointerup",e=>end(e));canvas.addEventListener("pointercancel",e=>end(e,true));canvas.addEventListener("wheel",e=>{e.preventDefault();if(lab){labZoom=T.MathUtils.clamp(labZoom*Math.exp(-e.deltaY*.002),.6,2.5);return;}if(replay&&!replayDone&&highlightsEnabled)manualCamera();setZoom(zoom*Math.exp(-e.deltaY*.002))},{passive:false});
$("zoomIn").onclick=()=>{if(lab){labZoom=Math.min(2.5,labZoom*1.2);return;}if(replay&&!replayDone&&highlightsEnabled)manualCamera();setZoom(zoom*1.2)};$("zoomOut").onclick=()=>{if(lab){labZoom=Math.max(.6,labZoom/1.2);return;}if(replay&&!replayDone&&highlightsEnabled)manualCamera();setZoom(zoom/1.2)};$("center").onclick=()=>{if(lab){labZoom=1;labAngle=lab.skeletal?.94:0;labTilt=lab.skeletal?.23:.47;return;}if(replay&&!replayDone&&highlightsEnabled)manualCamera();focus.set(0,0,0);setZoom(raidActive?1.65:1)};
$("dev").hidden=!dev;$("dev").onclick=()=>{if(dev)$("developer").hidden=!$("developer").hidden};$("closeDev").onclick=()=>{$("developer").hidden=true};
$("sandbox").onclick=()=>{if(dev&&snapshot)command(snapshot.sandbox?"dev:close":"dev:open")};
$("supplies").onclick=()=>{if(dev)command("dev:supplies")};
$("quality").onclick=()=>{if(dev){renderer.shadowMap.enabled=!renderer.shadowMap.enabled;renderer.shadowMap.needsUpdate=true;$("quality").textContent="Shadows: "+(renderer.shadowMap.enabled?"on":"off")}};
// A second fully rendered map, not a page or text battle. The base is retained.
const baseObjects=scene.children.filter(o=>!o.isLight);
const savedVisibility=new Map();
const raidTerrain=group();
box(raidTerrain,0x6c7850,0,-.2,0,150,.4,150,false);
box(raidTerrain,0xb8a179,0,.03,0,5,.04,32,false);
for(let x of [-15,-11,11,15])for(let z of [-10,-4,4,10]){
 const g=group(x,z,raidTerrain);cylinder(g,wood,0,.5,0,.2,1,.2);cone(g,0x3d6547,0,1.8,0,1,2.7,1);cone(g,0x59774a,0,2.65,0,.65,1.8,.65);
}
const siege=Siege.create(raidTerrain),formationsView=ArmyView.create(raidTerrain);
let inactiveRecords=[],reinforceOrigins=[],rallyLead=0,leadIn=0,priorPoses=new Map(),regroupAt=null,regroupRows=[];
const priorEffects=group(0,0,raidTerrain);
function updateInactive(){
 const s=snapshot.state,first=s.raid?.first;
 inactiveRecords=ArmyView.formation(first?[]:(s.reserve??[]),s.royal??[],first,first?replay?.deployed??snapshot.troop_cap:undefined);
 if(first&&replay?.joined)inactiveRecords=inactiveRecords.filter(r=>r.kind!=="retired");
 if(first){const oldCasualties=casualtyPlan(first),end=(first.frames.length-1)*ROUND_MS;for(const r of inactiveRecords){
   if(r.priorIndex===undefined)continue;
   const old=priorPoses.get(r.priorIndex);r.effects=effects;
   if(r.kind==="fallen"){
     r.effects=effects;const c=oldCasualties[r.priorIndex],age=c?end-c.time:0;
     let x=r.x,z=r.z,heading=Math.PI;
     if(c?.kind==="crawl"&&age>480){const d=Math.min(2.1,(age-480)*(.00028+(c.key%5)*.000075));heading=(c.key%7-3)*.22;x+=Math.sin(heading)*d;z+=Math.cos(heading)*d;}
     r.pose=old??{xyz:[x,0,z],heading,params:{fall:1,fallSide:r.priorIndex%2?1:-1,casualty:c?.kind,disarmed:c?.disarm,crawlTime:age,idle:end,identity:r.priorIndex}};
   }
   else if(old){r.from=[old.xyz[0],old.xyz[2]];r.blade=old.blade;}
 }}
}

// Each visible fighter has its own articulated limbs and role-specific equipment.
const friends=[],enemies=[],battleUnits=[],slots=[];
const roles=["infantry","shield","archer","cavalry"];
const roleStats={infantry:[15,6,2],shield:[21,4,4],archer:[10,5,1],cavalry:[17,7,2]};
const board=group(0,0,raidTerrain);let selectedTile=null;
for(let row=0;row<4;row++)for(let col=0;col<13;col++){
 const tile=box(board,0x8e9d67,(col-6)*1.80,.025,4+row*1.70,1.64,.05,1.54,false);
 tile.material=new T.MeshStandardMaterial({color:0x769b83,transparent:true,opacity:.88,roughness:1,emissive:0x000000});tile.userData.slot=[col,row];slots.push(tile);
}
const selectUnitRing=new T.Mesh(new T.RingGeometry(.46,.6,24),new T.MeshBasicMaterial({color:0x9dffed,side:T.DoubleSide}));selectUnitRing.rotation.x=-Math.PI/2;selectUnitRing.position.y=.13;raidTerrain.add(selectUnitRing);selectUnitRing.visible=false;
let deployRole=null,formation=null,picked=-1,replay=null,replayStart=0,replayDone=false,travelTrack=null;
let ROUND_MS=1100;
let soundCtx=null,lastSoundRound=-1,lastRamSound=-1;
function enableBattleAudio(){try{const C=window.AudioContext||window.webkitAudioContext;if(C){soundCtx=soundCtx||new C();soundCtx.resume().catch(()=>{})}}catch(_){}}
function effectSound(kind){if(!soundCtx||soundCtx.state!=="running")return;try{const t=soundCtx.currentTime,g=soundCtx.createGain();g.connect(soundCtx.destination);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(kind==="ram"?.09:.035,t+.007);g.gain.exponentialRampToValueAtTime(.0001,t+(kind==="ram"?.32:.20));for(const [f,end] of kind==="ram"?[[100,35],[190,60]]:[[730,380],[1540,830],[2450,1300]]){const o=soundCtx.createOscillator();o.type="triangle";o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(end,t+.17);o.connect(g);o.start(t);o.stop(t+.33)}}catch(_){}}

let bladeRows=[],victoryLast=null,displayedFrame=0;
let highlightPlan=[],highlightUsed=0,highlightSeen=new Set(),manualUntil=0,highlightBase=null,entrySchedule=null,victoryCameraStage="gate",contactWitness=[],siegePlan=null,siegeState=null,casualties=[],effects=true,aftermath=false;
$("effects").onclick=()=>{frameGate.reset();effects=!effects;$("effects").textContent=effects?"Effects on":"Effects off";for(const r of inactiveRecords)r.effects=effects;priorEffects.visible=effects;};
const pools=[],pieces=[],blood=[],dropped=[];
const stainGeometries=Array.from({length:6},(_,k)=>{
 const shape=new T.Shape();for(let j=0;j<16;j++){const a=j*Math.PI/8,r=.76+.14*Math.sin(a*3+k*1.7)+.085*Math.cos(a*5+k)+.035*Math.sin(a*7+k*2.1);const x=Math.cos(a)*r,y=Math.sin(a)*r;j?shape.lineTo(x,y):shape.moveTo(x,y);}
 shape.closePath();return new T.ShapeGeometry(shape);
});
function placeStain(pool,c,age,y){
 const stain=Policy.stain(c.key,age,c.kind);pool.visible=true;pool.position.set(c.x,y+.052,c.z);pool.geometry=stainGeometries[stain.shape];pool.material=mat(stain.color);pool.scale.set(stain.spread,stain.spread*stain.aspect,1);pool.rotation.z=stain.angle;
}
const focusRings=[0x72dfc4,0xf2a592].map(c=>{
 const m=mesh(raidTerrain,new T.RingGeometry(.51,.57,24),c,0,.075,0,1,1,1,false);m.rotation.x=-Math.PI/2;m.visible=false;return m;
});
function ensureEffects(n){while(pools.length<n){const pool=mesh(raidTerrain,stainGeometries[0],0x7e2726,0,.045,0,.25,.25,.25,false);pool.rotation.x=-Math.PI/2;pool.visible=false;pools.push(pool);
 const piece=group(0,0,raidTerrain);box(piece,0x444847,0,.09,0,.15,.15,.38,false);box(piece,0x60352d,0,.095,.20,.14,.14,.12,false);box(piece,0x3c2d25,0,.085,-.19,.17,.15,.18,false);piece.visible=false;pieces.push(piece);const sword=Motion.makeSword(raidTerrain);sword.visible=false;dropped.push(sword)}}
function resetEffects(){for(const m of [...pools,...pieces,...sparks,...blood,...bolts,...dropped])m.visible=false}
function casualtyPlan(report){return report.units.map((u,i)=>{
 const frame=report.frames.findIndex(f=>f[0][i][2]===0);if(frame<1)return null;
 const p=report.frames[frame][0][i],hits=report.frames[frame][1],before=report.frames[frame-1][0][i][2];
 const killer=hits.find(h=>h[1]===i&&h[2]>=before&&["infantry","shield"].includes(report.units[h[0]][1])&&!(report.units[h[0]][1]==="shield"&&(frame-1+h[0])%3===0));
 const key=((report.seed>>>0)+i*73+frame*29)>>>0,newRules=["siege_v4","siege_v5","siege_v6","siege_v7"].includes(report.rules);
 const variety=u[1]==="cavalry"||p[1]<-10.67?null:newRules?(killer&&key%9===0?"execution":killer&&key%7===0?"arm":["crawl","sit","kneel","pain",null,null][key%6]):key%3===0?"crawl":null;
 return {time:(frame-1+Motion.IMPACT)*ROUND_MS,x:p[0],z:p[1],disarm:u[1]!=="archer"&&hits.some(h=>h[1]===i&&h[2]>0&&report.units[h[0]][1]!=="archer"),kind:variety,killer:variety==="execution"?killer[0]:null,finisher:killer?.[0]??null,key};
 });}

function restoreWide(){
 if(highlightBase){focus.copy(highlightBase.focus);zoom=highlightBase.zoom;highlightBase=null;}
 cinematic=false;for(const ring of focusRings)ring.visible=false;updateCamera();
}
function setCombatCamera(on){
 highlightsEnabled=on;if(!on)restoreWide();
 $("combatCamera").textContent=on?"Highlights on":"Highlights off";
}
$("combatCamera").onclick=()=>{if(replay&&!replayDone){setCombatCamera(!highlightsEnabled);try{localStorage.setItem("revolution.highlights",highlightsEnabled?"on":"off");}catch(_){}}};
function manualCamera(){
 const elapsed=Math.max(0,performance.now()-replayStart);
 const event=highlightPlan.find(e=>elapsed>=e.start&&elapsed<=e.end);
 manualUntil=Math.max(manualUntil,elapsed+2400,event?.end??0);restoreWide();
}
function highlightEvent(elapsed){
 return highlightsEnabled&&elapsed>=manualUntil?highlightPlan.find(e=>elapsed>=e.start&&elapsed<=e.end&&(!e.execution||effects)&&(highlightUsed<3||highlightSeen.has(e.k))):null;
}
function drawHighlight(elapsed){
 const event=highlightEvent(elapsed);
 if(!event){if(highlightBase)restoreWide();return;}
 if(!highlightBase)highlightBase={focus:focus.clone(),zoom};
 const a=battleUnits[event.a],b=battleUnits[event.b];if(!a||!b)return;
 const w=Policy.cameraWeight(event,elapsed);
 if(w>.30&&!highlightSeen.has(event.k)){highlightSeen.add(event.k);highlightUsed++;}
 for(const [j,u] of [a,b].entries()){const ring=focusRings[j];ring.material=mat(u.side===0?0x72dfc4:0xf2a592);ring.visible=w>.25&&u.g.visible;ring.position.set(u.g.position.x,u.g.position.y+.075,u.g.position.z);}
 const at=Math.max(0,Math.min(replay.frames.length-1,elapsed/ROUND_MS)),lo=Math.floor(at),hi=Math.min(lo+1,replay.frames.length-1),u=at-lo,weight=u*u*(3-2*u);
 const point=k=>{const p=replay.frames[k][0];return new T.Vector3((p[event.a][0]+p[event.b][0])/2,.78,(p[event.a][1]+p[event.b][1])/2);};
 const middle=point(lo).lerp(point(hi),weight);
 cinematic=true;focus.copy(highlightBase.focus).lerp(middle,w);zoom=highlightBase.zoom+(3.30-highlightBase.zoom)*w;updateCamera();
}
const bolts=[],sparks=[];
for(let i=0;i<12;i++){const drop=mesh(raidTerrain,rockGeo,0x8c2928,0,0,0,.035,.035,.035,false);drop.visible=false;blood.push(drop);const bolt=box(raidTerrain,0xf4d38c,0,0,0,.045,.045,.85,false);bolt.visible=false;bolts.push(bolt);const spark=mesh(raidTerrain,rockGeo,0xffd988,0,0,0,.09,.09,.09,false);spark.visible=false;sparks.push(spark)}
function ensureBolts(n){while(bolts.length<n){const bolt=box(raidTerrain,0xf4d38c,0,0,0,.045,.045,.85,false);bolt.visible=false;bolts.push(bolt)}}
function battleActor(side,role,x,z){
 const a=actor(x,z,side===0?teal:0xa0443b,"soldier");raidTerrain.add(a.g);
 a.g.rotation.y=side===0?Math.PI:0;a.side=side;
 // Different equipment silhouettes. Unit actors share material and geometry pools.
 a.gear={};
 for(const key of roles){const g=new T.Group();a.body.add(g);a.gear[key]=g;g.visible=false;
   if(key==="shield"){a.armL.add(g);box(g,0x394f5d,0,-.15,.22,.46,.58,.09);box(g,gold,0,-.15,.28,.08,.24,.035)}
   if(key==="archer"){a.armL.add(g);const bow=group(0,.12,g);bow.position.y=-.24;box(bow,wood,0,0,.09,.045,.46,.06);for(let dir of [-1,1]){const limb=box(bow,wood,0,dir*.29,.035,.045,.22,.055);limb.rotation.x=dir*-.55;}box(bow,0xd8c6a0,0,0,-.04,.012,.65,.012)}
   if(key==="cavalry"){a.g.add(g);mesh(g,sphereGeo,0x806041,0,.57,-.10,.31,.34,.63);box(g,0x604232,0,.85,-.12,.38,.12,.41);const neck=box(g,0x806041,0,.79,.31,.25,.56,.27);neck.rotation.x=.45;mesh(g,sphereGeo,0x9b7752,0,1.08,.46,.16,.22,.30);box(g,0x4b3525,0,1.06,.66,.22,.15,.19);for(let x of [-.09,.09])box(g,0x604232,x,1.29,.40,.07,.19,.07);a.horseLegs=[];for(let x of [-.19,.19])for(let z of [-.43,.26]){const leg=group(x,z,g);leg.position.y=.44;box(leg,0x806041,0,-.18,0,.105,.36,.12);box(leg,0x4b3525,0,-.40,.025,.13,.12,.18);a.horseLegs.push(leg)}box(g,0x4b3525,0,.45,-.72,.09,.42,.12).rotation.x=.5}
   if(key==="infantry"){box(g,0x89928a,0,.59,.13,.32,.19,.06)}
 }
 a.g.traverse(m=>{if(m.isMesh)m.castShadow=false});
 a.g.visible=false;return a;
}
function unitRole(a,role){if(a.field){Motion.setRole(a,role);Motion.pose(a,{});return}a.role=role;for(const r of roles)a.gear[r].visible=r===role;for(const m of a.armR.children.slice(2,4))m.visible=role!=="archer";for(const m of a.armL.children.slice(2,4))m.visible=role==="infantry"||role==="cavalry";a.body.scale.setScalar(1);a.body.position.y=role==="cavalry"?.66:0;for(const l of [a.legL,a.legR])l.rotation.x=role==="cavalry"?-.65:0}
function fieldActor(side){const a=Motion.create(raidTerrain,side);a.field=true;return a}
function ensureUnits(n,m){
 while(friends.length<n){const a=fieldActor(0);friends.push(a)}
 while(enemies.length<m){const a=fieldActor(1);enemies.push(a)}
 battleUnits.splice(0,battleUnits.length,...friends.slice(0,n),...enemies.slice(0,m));
 for(const a of [...friends,...enemies]){a.g.visible=battleUnits.includes(a);a.g.rotation.set(0,a.side?0:Math.PI,0);a.body.rotation.set(0,0,0);a.body.position.y=0}
}
// Manual placement is a local preview until Begin battle commits a complete roster.
function autoFormation(){
 if(!formation||busy)return;
 const n=formation.length,rows=Math.ceil(n/13);let i=0;
 for(let row=0;row<rows;row++){
   const count=Math.ceil((n-i)/(rows-row));
   for(let col=0;col<count;col++,i++)formation[i]=[formation[i][0],Math.round((col+.5)*13/count-.5),row];
 }
 picked=-1;deployRole=null;selectedTile=null;refreshFormation();
}
$("autoDeploy").onclick=autoFormation;
$("clearDeploy").onclick=()=>{if(!formation||busy)return;formation=formation.map(u=>[u[0],-1,-1]);picked=-1;deployRole=null;selectedTile=null;refreshFormation()};
for(const role of roles)$("deploy-"+role).onclick=()=>{
 if(!formation||busy)return;deployRole=role;
 picked=formation.findIndex(u=>u[0]===role&&u[1]<0);
 refreshFormation();
};
function wallIndex(i){return i===3||i===8}
function refreshFormation(){
 if(!formation)return;
 const n=formation.length,m=snapshot.enemy_count;updateInactive();ensureUnits(n,m);siege.update({phase:"ready",route:0,stroke:0,opening:0,rush:0},0);resetEffects();
 for(let i=0;i<n;i++){const [role,col,row]=formation[i],a=friends[i];unitRole(a,role);a.g.visible=col>=0;if(col>=0)a.g.position.set((col-6)*1.80,0,4+row*1.70)}
 for(let i=0;i<m;i++){const a=enemies[i];unitRole(a,["shield","infantry","infantry","archer","cavalry"][i%5]);a.g.position.set(wallIndex(i)?(i===3?-4.8:4.8):(i%8-3.5)*1.80,wallIndex(i)?Travel.TOWER_Y:0,wallIndex(i)?-12:-4-Math.floor(i/8)*1.70)}
 for(const tile of slots){const [x,z]=tile.userData.slot;const chosen=selectedTile&&x===selectedTile[0]&&z===selectedTile[1];
   tile.material.color.set(chosen?0x8ffff0:formation.some(u=>u[1]===x&&u[2]===z)?0x527969:0x769b83);
   tile.material.emissive.set(chosen?0x338e80:0x000000);tile.material.opacity=chosen?1:.88}
 selectUnitRing.visible=picked>=0&&formation[picked][1]>=0;if(selectUnitRing.visible){const a=friends[picked];selectUnitRing.position.set(a.g.position.x,.13,a.g.position.z)}
 const left=formation.filter(u=>u[1]<0).length;
 for(const role of roles){const count=formation.filter(u=>u[0]===role&&u[1]<0).length;$("reserve-"+role).textContent=String(count);$("deploy-"+role).disabled=count===0;$("deploy-"+role).className="troop-card"+(role===deployRole?" roleSelected":"");}
 $("beginBattle").disabled=left>0;
 $("deployHint").textContent=left?left+" remaining · tap tile":"Tap troop to move";
 const r=picked>=0?formation[picked][0]:null;
 $("unitInfo").textContent=r?("Rebel "+(picked+1)+" · "+r+" · HP "+roleStats[r][0]+" / ATK "+(roleStats[r][1]+snapshot.state.levels.forge-1)+" / DEF "+roleStats[r][2]):(left?"Deployment":"Ready");
 $("tell").textContent=n+" vs "+m+" · "+(snapshot.state.reserve?.length??0)+" reserve · "+(snapshot.state.royal?.length??0)+" royal";
}
function tapFormation(x,y){
 if(!formation||busy)return;
 cast(x,y);const hit=ray.intersectObjects(slots,false)[0];if(!hit)return;
 const [col,row]=hit.object.userData.slot;selectedTile=[col,row];let index=formation.findIndex(u=>u[1]===col&&u[2]===row);
 if(index>=0){
   deployRole=null;
   if(picked>=0&&picked!==index&&formation[picked][1]>=0){
     const a=formation[picked],b=formation[index],old=a.slice(1);a[1]=col;a[2]=row;b[1]=old[0];b[2]=old[1];picked=-1;
   }else picked=index;
 } else {
   const next=formation.findIndex(u=>u[1]<0&&(!deployRole||u[0]===deployRole)),who=picked>=0?picked:next;
   if(who>=0){formation[who][1]=col;formation[who][2]=row;picked=formation.findIndex(u=>u[1]<0&&(!deployRole||u[0]===deployRole))}
 }
 refreshFormation();
}
function startReplay(report,branchAt=null){
 frameGate.reset();
 regroupAt=null;regroupRows=[];
 const first=snapshot.state.raid.first,isReinforcement=!!first;
 // Capture the rendered first wave before reusing its combat rig pool.
 if(branchAt===null&&isReinforcement&&replay&&replay.seed===first.seed&&replay.deployed===first.deployed){
   priorEffects.clear();
   for(let i=0;i<first.deployed;i++)if(first.frames.at(-1)[0][i][2]===0)for(const obj of [pieces[i],dropped[i]])if(obj?.visible)priorEffects.add(obj.clone(true));
   priorPoses=new Map(battleUnits.map((a,i)=>[i,{xyz:a.g.position.toArray(),heading:a.g.rotation.y,blade:bladeRows.at(-1)?.[i]??0,params:{...a.lastPose,contact:null,bind:null,featured:false,featureKind:null,step:0,hit:0,bash:false}}]));
 }
 reinforceOrigins=isReinforcement?ArmyView.formation(report.units.slice(0,report.deployed-(report.joined?.length??0)).map(u=>u[1]),[],null).filter(r=>r.kind==="reserve"):[];
 rallyLead=0;
 if(report.joined){const reserveCount=reinforceOrigins.length;for(const [rank,i] of report.joined.entries()){
   const goal=ArmyView.rallySlot(reserveCount,rank),old=priorPoses.get(i),from=old?[old.xyz[0],old.xyz[2]]:goal;
   const distance=Math.hypot(from[0]-goal[0],from[1]-goal[1]);
   if(distance>.05)rallyLead=Math.max(rallyLead,Math.ceil(distance/2.3*1000+400));
   reinforceOrigins.push({x:goal[0],z:goal[1],from,heading:old?.heading??Math.PI});
 }}
 leadIn=isReinforcement?ArmyView.REINFORCE_MS+rallyLead:0;
 ROUND_MS=["siege_v4","siege_v5","siege_v6","siege_v7"].includes(report.rules)?850:1100;
 formation=null;picked=-1;board.visible=false;selectUnitRing.visible=false;replay=report;travelTrack=Travel.make(report,Motion.IMPACT);replayStart=performance.now()+leadIn;replayDone=false;
 updateInactive();inactiveRecords.sort((a,b)=>({fallen:0,retired:1,reserve:2,royal:3}[a.kind]-({fallen:0,retired:1,reserve:2,royal:3}[b.kind])));lastSoundRound=-1;lastRamSound=-1;
 const entries=report.frames.at(-1)[0].slice(0,report.deployed).filter(u=>u[2]>0).map(u=>({x:u[0],z:u[1],kind:"assault"})).concat(inactiveRecords.filter(r=>r.kind!=="fallen"));
 entrySchedule=ArmyView.entryPlan(entries);entrySchedule.entries=entries;
 siegePlan=Siege.timeline(report,ROUND_MS,Motion.IMPACT,entries.length,entrySchedule.duration);victoryLast=null;victoryCameraStage="gate";siegeState=Siege.sample(siegePlan,0);aftermath=false;casualties=casualtyPlan(report);
 if(first){const old=casualtyPlan(first),offset=(first.frames.length-1)*ROUND_MS;
   for(let j=0;j<report.enemy_count;j++){const c=old[first.deployed+j];if(c&&report.frames[0][0][report.deployed+j][2]===0)casualties[report.deployed+j]={...c,time:c.time-offset,killer:null};}
 }
 const oldBlades=first?Policy.bladeHistory(first).at(-1):[];
 if(first){
   const oldCasualties=casualtyPlan(first),oldEnd=(first.frames.length-1)*ROUND_MS;
   for(const r of inactiveRecords){
     if(r.priorIndex===undefined)continue;
     r.blade=oldBlades[r.priorIndex]??0;
     if(r.kind!=="fallen")continue;
     const c=oldCasualties[r.priorIndex];if(!c)continue;
     const stain=mesh(priorEffects,stainGeometries[0],0x7e2726,0,.05,0,1,1,1,false);stain.rotation.x=-Math.PI/2;placeStain(stain,c,oldEnd-c.time,0);
   }
   priorEffects.visible=effects;
 }
 bladeRows=Policy.bladeHistory(report,report.units.map((_,i)=>first&&i>=report.deployed?oldBlades[first.deployed+i-report.deployed]??0:report.joined&&i>=report.deployed-report.joined.length?oldBlades[report.joined[i-(report.deployed-report.joined.length)]]??0:0));
 if(!isReinforcement&&branchAt===null)highlightUsed=0;
 highlightSeen=new Set();manualUntil=0;
 highlightPlan=branchAt===null?Policy.highlights(report,casualties,ROUND_MS,Math.max(0,3-highlightUsed),isReinforcement&&highlightUsed?3000:1650):[];
 highlightBase=null;cinematic=false;
 ensureEffects(report.units.length);ensureBolts(report.units.filter(u=>u[1]==="archer").length);resetEffects();$("effects").hidden=false;
 ensureUnits(report.deployed,report.enemy_count);report.units.forEach((u,i)=>{unitRole(battleUnits[i],u[1]);Motion.tintSword(battleUnits[i],0)});
 $("formationTools").hidden=true;$("beginBattle").hidden=true;$("retreat").hidden=true;$("skipBattle").hidden=false;$("returnBase").hidden=true;$("reinforce").hidden=true;
 $("objective").textContent=snapshot.state.raid.first?"Reserve advancing":"Battle underway";$("gold").textContent="—";$("day").textContent="FIELD BATTLE";$("enemyName").textContent=snapshot.state.raid.first?"Reserve assault":"Royal defenders";
 focus.set(0,0,["siege_v5","siege_v6","siege_v7"].includes(report.rules)?4:-2.4);setZoom(["siege_v5","siege_v6","siege_v7"].includes(report.rules)?.83:1.35);$("combatCamera").hidden=false;setCombatCamera(highlightsEnabled);drawReplay((branchAt??0)*ROUND_MS);drawSiege((branchAt??0)*ROUND_MS);if(leadIn&&branchAt===null){$("withdrawAssault").hidden=true;drawReinforcement(-leadIn);}formationsView.draw(inactiveRecords,0,0,null,leadIn?(branchAt===null?0:leadIn):null);formationsView.sync(battleUnits);
}
function drawReinforcement(elapsed){
 const t=Math.max(0,leadIn+elapsed);
 for(let i=0;i<replay.deployed;i++){
   const a=battleUnits[i],origin=reinforceOrigins[i];if(!origin)continue;
   const endpoint=[a.g.position.x,a.g.position.z];
   if(t<rallyLead){
     const q=origin.from?ArmyView.rallyPose(origin.from,[origin.x,origin.z],t,origin.heading):{x:origin.x,z:origin.z,heading:Math.PI,moving:false,distance:0,speed:0};
     a.g.position.set(q.x,0,q.z);a.g.rotation.set(0,q.heading,0);
     Motion.pose(a,{step:q.moving?Math.sin(q.distance*9.2+i*1.7)*Math.min(1,q.speed/1.8):0,idle:t,identity:i});continue;
   }
   const q=ArmyView.march([origin.x,origin.z],endpoint,i,t-rallyLead);
   a.g.position.set(q.x,0,q.z);
   const h=q.phase<.12?Travel.turn(Math.PI,q.heading,q.phase/.12):q.phase>.85?Travel.turn(q.heading,a.g.rotation.y,(q.phase-.85)/.15):q.heading;
   a.g.rotation.set(0,h,0);Motion.pose(a,{step:q.moving?Math.sin(Math.hypot(q.x-origin.x,q.z-origin.z)*9.2+i*1.7)*.85:0,idle:t,identity:i});
 }
 for(let i=replay.deployed;i<battleUnits.length;i++){const a=battleUnits[i];if(replay.frames[0][0][i][2]>0)Motion.pose(a,{idle:t,identity:i,guard:a.role==="shield"?.65:0});}
 $("objective").textContent=t<rallyLead?"Survivors joining reserve":"Reserve advancing · combined assault";
}
function poseSettled(a,o){
 const stable=o.fall===1&&!o.contact&&(!o.casualty||["execution","arm"].includes(o.casualty)&&(o.crawlTime??0)>700);
 const key=stable?[o.casualty,o.fallSide,o.disarmed].join(":"):null;
 if(key&&a.settledKey===key&&a.settledRevision===a.poseRevision)return;
 Motion.pose(a,o);a.settledKey=key;a.settledRevision=a.poseRevision;
}
function drawReplay(elapsed){
 if(!replay)return;
 const lifeTime=elapsed;elapsed=Math.max(0,Math.min(elapsed,siegePlan.fieldEnd));
 const f=replay.frames,idx=Math.min(f.length-2,Math.floor(elapsed/ROUND_MS)),v=Math.min(1,(elapsed-idx*ROUND_MS)/ROUND_MS),p=f[idx][0],q=f[idx+1][0],hits=f[idx+1][1];
 const impact=v>=Motion.IMPACT, ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)},attackBy=new Map(hits.map(h=>[h[0],h]));
 const activeHighlight=highlightEvent(elapsed),pair=activeHighlight?.rounds.includes(idx)?activeHighlight:null;
 const selected=pair?.k===idx?pair:null;
 const featuredPhase=v;
 const withdrawing=["siege_v6","siege_v7"].includes(replay.rules)&&replay.withdraw_at!==null&&idx>=replay.withdraw_at;
 const incoming=new Set(hits.map(h=>h[1])),injured=new Set(hits.filter(h=>h[2]>0).map(h=>h[1])),shooters=[],poses=[];
 const newRules=["siege_v4","siege_v5","siege_v6","siege_v7"].includes(replay.rules),modern=newRules||replay.rules==="siege_v3",ramState=Siege.sample(siegePlan,elapsed),rz=Siege.RAM_START+(Siege.RAM_END-Siege.RAM_START)*ramState.route;
 // Resolve world positions before solving blades. A unit under active contact holds its ground until impact.
 for(let i=0;i<battleUnits.length;i++){
   const a=battleUnits[i],before=p[i],after=q[i],attack=attackBy.get(i),dead=before[2]===0,mounted=a.role==="cavalry";
   const travel=incoming.has(i)?ease((v-.66)/.34):ease(v);
   const smooth=modern?travelTrack.sample(i,idx,v):null;
   const x=smooth?smooth.x:T.MathUtils.lerp(before[0],after[0],travel),z=smooth?smooth.z:T.MathUtils.lerp(before[1],after[1],travel);
   a.g.visible=true;a.g.position.set(x,smooth?.y??0,z);

   if(!dead&&a.g.position.y<.1&&Math.abs(z-rz)<2.45&&Math.abs(x)<1.65){
     const edge=ease((2.45-Math.abs(z-rz))/.8),side=modern?(replay.frames[0][0][i][0]<0?-1:1):(x<0?-1:1);
     // More clearance for non-engaged bodies and mounted units. Attacks still
     // use the committed contacts; this is not an authoritative ram collider.
     const clearance=newRules?(mounted?1.78:1.55):1.24;
     a.g.position.x+=side*(clearance-Math.min(clearance,Math.abs(x)))*edge;
   }a.g.rotation.set(0,a.g.rotation.y,0);
   const dx=after[0]-before[0],dz=after[1]-before[1],moving=Math.hypot(dx,dz)>.06;
   if(smooth)a.g.rotation.y=smooth.heading;
   if(["siege_v5","siege_v6","siege_v7"].includes(replay.rules)&&replay.guards[idx+1].includes(i)&&!moving&&!incoming.has(i))a.g.rotation.y=Travel.turn(a.g.rotation.y,Math.PI,Math.sin(Math.PI*v));
   else if(!smooth&&moving&&!dead)a.g.rotation.y=Math.atan2(dx,dz);

   if(!modern&&attack&&!dead){const target=p[attack[1]];a.g.rotation.y=Math.atan2(target[0]-x,target[1]-z)}
   else if(!modern&&!dead&&incoming.has(i)){const source=p[hits.find(h=>h[1]===i)[0]];a.g.rotation.y=Math.atan2(source[0]-x,source[1]-z)}
   const wall=replay.rules==="siege_v2"&&i>=replay.deployed&&wallIndex(i-replay.deployed);
   if(wall){
     const on=before[1]<=-11.9,off=after[1]>-11.9;
     if(on&&off){const u=Math.min(1,v*1.15);a.g.position.y=4.05*(1-ease((u-.19)/.65));a.g.position.z=u<.19?T.MathUtils.lerp(-12,-11.37,u/.19):u<.84?-11.37:T.MathUtils.lerp(-11.37,after[1],(u-.84)/.16);}
     else a.g.position.y=on?4.05:0;
   }
   const bash=["siege_v2","siege_v3","siege_v4","siege_v5","siege_v6","siege_v7"].includes(replay.rules)&&hits.some(h=>h[1]===i&&h[2]>0&&replay.units[h[0]][1]==="shield"&&(idx+h[0])%3===0);
   const knocked=bash&&impact&&!dead&&after[2]>0?Math.sin(Math.PI*(v-Motion.IMPACT)/(1-Motion.IMPACT)):0;
   const fall=dead?1:after[2]===0&&impact?ease((v-Motion.IMPACT)/(1-Motion.IMPACT)):knocked*.68;
   const hit=injured.has(i)&&impact&&!dead?Math.sin(Math.PI*Math.min(1,(v-Motion.IMPACT)/(1-Motion.IMPACT))):0;
   const casualty=casualties[i],age=casualty?elapsed-casualty.time:-1,kind=effects&&age>=0?casualty?.kind:null,crawl=kind==="crawl"&&age>480;
   if(crawl){const distance=Math.min(2.1,(age-480)*(.00028+(casualty.key%5)*.000075)),angle=(a.side?Math.PI:0)+(casualty.key%7-3)*.22;a.g.rotation.y=angle;a.g.position.z+=Math.cos(angle)*distance;a.g.position.x+=Math.sin(angle)*distance;}
   if(casualty&&effects&&age>=0){placeStain(pools[i],casualty,age,a.g.position.y);
     if(crawl){pieces[i].visible=true;pieces[i].position.set(casualty.x+.22,.0,casualty.z-.16);pieces[i].rotation.y=i*2.3;}
   }else{pools[i].visible=false;pieces[i].visible=false;}
   if(!crawl)pieces[i].visible=false;
   const drop=dropped[i];drop.visible=!!casualty?.disarm&&age>=0;
   if(drop.visible){const t=Math.min(1,age/650),side=i%2?1:-1;drop.position.set(casualty.x+side*(.28+t*.9),.08+(.99+(mounted?.60:0))*(1-t)+Math.sin(Math.PI*t)*.44,casualty.z+.25+t*.38);drop.rotation.set(t*Math.PI/2,side*t*2.3,side*t*1.6);}
   poses.push({attack,dead,mounted,fall,hit,moving,baseX:x,baseZ:z,smooth,crawl,kind,age,disarmed:drop.visible,bash:["siege_v2","siege_v3","siege_v4","siege_v5","siege_v6","siege_v7"].includes(replay.rules)&&a.role==="shield"&&attack?.[2]>0&&(idx+i)%3===0});
 }
 // A short step into striking range is cosmetic; it returns to the saved position by the next round.
 // Use the displayed positions after ram avoidance, in a common snapshot.
 // Small deterministic spacing correction for idle, unengaged living troops.
 // Fade at committed frame boundaries; leave active attack pairs to the contact solver.
 const padding=Math.sin(Math.PI*v)**2;
 for(let i=0;i<battleUnits.length;i++){const a=battleUnits[i],o=poses[i];
   if(o.dead||o.attack||incoming.has(i)||a.g.position.y>.1)continue;
   let dx=0,dz=0;
   for(let j=0;j<battleUnits.length;j++){if(i===j||poses[j].dead||battleUnits[j].g.position.y>.1)continue;
     const b=battleUnits[j],x=a.g.position.x-b.g.position.x,z=a.g.position.z-b.g.position.z,d=Math.hypot(x,z);
     if(d>.001&&d<1.38){const force=(1.38-d)*.20;dx+=x/d*force;dz+=z/d*force;}
   }
   const len=Math.hypot(dx,dz),scale=padding*Math.min(1,.27/Math.max(.001,len));
   a.g.position.x+=dx*scale;a.g.position.z+=dz*scale;
 }
 const displayPositions=battleUnits.map(a=>a.g.position.clone());
 for(let i=0;i<battleUnits.length;i++){const a=battleUnits[i],o=poses[i];if(!o.attack||o.dead||a.role==="archer")continue;
   const target=displayPositions[o.attack[1]],source=displayPositions[i];
   const dx=newRules?target.x-source.x:p[o.attack[1]][0]-o.baseX,dz=newRules?target.z-source.z:p[o.attack[1]][1]-o.baseZ,d=Math.hypot(dx,dz)||1;
   const reciprocal=attackBy.get(o.attack[1])?.[1]===i&&battleUnits[o.attack[1]].role!=="archer";
   const advance=Math.min(newRules?(o.mounted?.80:.74):o.mounted?.68:.49,Math.max(0,d-(modern?1.30:1.12))/(newRules&&reciprocal?2:1));
   const step=ease(v/Motion.IMPACT)*(1-ease((v-Motion.IMPACT)/(1-Motion.IMPACT)));
    if(selected&&(selected.a===i||selected.b===i)){const close=Math.min(.24,Math.max(0,d-1.48)/(reciprocal?2:1));a.g.position.x+=dx/d*close*step;a.g.position.z+=dz/d*close*step;continue;}
   a.g.position.x+=dx/d*advance*step;a.g.position.z+=dz/d*advance*step;
   // A bounded lateral footwork arc, back at its committed endpoint by impact.
   if(newRules&&!o.mounted&&!o.bash){
     const arc=.12*Math.sin(Math.PI*Math.min(1,v/Motion.IMPACT))*(i%2?1:-1);
     a.g.position.x+=dz/d*arc;a.g.position.z-=dx/d*arc;
   }
 }
 contactWitness=[];
 for(let i=0;i<battleUnits.length;i++){
   const a=battleUnits[i],o=poses[i];let point=null;
   if(o.attack&&!o.dead){
     const target=battleUnits[o.attack[1]],targetPose=poses[o.attack[1]],dx=target.g.position.x-a.g.position.x,dz=target.g.position.z-a.g.position.z,d=Math.hypot(dx,dz)||1;
     // Aim for the near surface of the opponent's torso, at mounted or standing height.
     const world=new T.Vector3(target.g.position.x-dx/d*.13,target.g.position.y+.99+(targetPose.mounted?.76:0),target.g.position.z-dz/d*.13);
     a.g.rotation.y=modern?Travel.turn(o.smooth.heading,Math.atan2(dx,dz),Math.min(1,v/Motion.BIND,(1-v)/(1-Motion.IMPACT))):Math.atan2(dx,dz);a.g.updateMatrixWorld(true);
     point=a.g.worldToLocal(world.clone());point.y-=o.mounted?.64:0;
     if(a.role==="archer")shooters.push([a,world]);
   }
   const featured=!!pair&&(pair.a===i||pair.b===i);
   const defensive=incoming.has(i)&&!o.attack&&!o.dead&&!withdrawing&&a.g.position.y<.1;
   const targetReaction=(selected&&selected.b===i&&!o.dead||defensive)?ease((v-.18)/.38)*(1-ease((v-.72)/.28)):0;
   if(targetReaction&&!o.attack){const source=battleUnits[selected?.b===i?selected.a:hits.find(h=>h[1]===i)[0]];a.g.rotation.y=Travel.turn(a.g.rotation.y,Math.atan2(source.g.position.x-a.g.position.x,source.g.position.z-a.g.position.z),targetReaction);}
   const step=o.dead||o.smooth?.knockback?0:o.smooth?Math.sin(elapsed/(o.mounted?85:125)+i*1.7)*Math.min(1,o.smooth.speed*(o.mounted?.55:1.05)):o.moving?Math.sin(elapsed/(o.mounted?65:107)+i*1.7)*Math.min(1,Math.hypot(q[i][0]-p[i][0],q[i][1]-p[i][1])*1.6):0;
   o.params={t:featured?featuredPhase:v,featured,featureKind:selected?.a===i?selected.kind:selected?.b===i?(selected.kind==="parry"&&o.attack?.[2]===0?"parry":"receive"):null,flow:["siege_v6","siege_v7"].includes(replay.rules),routed:withdrawing&&i<replay.deployed,step:featured?step*.28:step,idle:lifeTime,identity:i,gallop:modern&&o.mounted?{phase:elapsed/94+i*1.7,weight:Math.min(1,(o.smooth?.speed??0)*.55)}:null,archerDraw:o.smooth?.draw,contact:point,bash:o.bash,style:selected?.a===i&&selected.kind==="finish"?(casualties[selected.b]?.kind==="crawl"?"diagonal":"horizontal"):o.attack?.[2]===0?"parry":effects&&o.attack&&casualties[o.attack[1]]?.killer===i&&q[o.attack[1]][2]===0&&p[o.attack[1]][2]>0?"horizontal":Motion.styles[(i+idx)%(["siege_v5","siege_v6","siege_v7"].includes(replay.rules)?Motion.styles.length:3)],
    variant:featured?0:newRules?((i*13+idx*7)%5-2)/2:0,reaction:targetReaction,casualty:o.crawl?"crawl":o.kind==="crawl"?null:o.kind,crawlTime:o.age,disarmed:o.disarmed,fall:o.fall,fallSide:i%2?1:-1,hit:o.hit,guard:["siege_v5","siege_v6","siege_v7"].includes(replay.rules)&&replay.guards[idx+1].includes(i)?1:incoming.has(i)?ease(v/.40):0};
   const saved=snapshot.state.raid.first&&p[i][2]===0&&f[0][0][i][2]===0&&i>=replay.deployed?priorPoses.get(snapshot.state.raid.first.deployed+i-replay.deployed):null;
   if(saved){a.g.position.fromArray(saved.xyz);a.g.rotation.y=saved.heading;o.params={...saved.params,casualty:effects?saved.params.casualty:null};}
   const stains=bladeRows[idx+Number(impact)]?.[i]??0;
   Motion.tintSword(a,effects?(stains>=3?2:stains>0?1:0):0);
   if(dropped[i].visible){const blade=a.sword.children[3];Object.assign(dropped[i].children[3],{material:blade.material,geometry:blade.geometry});}
   const quiet=!o.attack&&!incoming.has(i)&&!o.moving&&!o.dead&&!o.fall&&!o.params.archerDraw;
   const idleKey=quiet?Math.floor((lifeTime+i*23)/(Math.hypot(a.g.position.x-focus.x,a.g.position.z-focus.z)>9?profile.idlePose:Math.min(profile.idlePose,83)))+":"+o.params.guard:null;
   if(idleKey===null||a.idleKey!==idleKey||a.idleRevision!==a.poseRevision){poseSettled(a,o.params);a.idleKey=idleKey;a.idleRevision=a.poseRevision;}
   a.lastPose=o.params;
 }
 // Snapshot both featured actors before the final contact pass; no sequential feedback.
 const featuredTargets=new Map();
 if(selected)for(const i of [selected.a,selected.b]){
   const a=battleUnits[i];a.g.updateMatrixWorld(true);
   featuredTargets.set(i,{head:a.head.localToWorld(new T.Vector3(0,-.08,0)),arm:a.arms[0].upper.localToWorld(new T.Vector3()),leg:a.legs[1].upper.localToWorld(new T.Vector3()),torso:a.torso.localToWorld(new T.Vector3(0,.10,0)),shield:a.shield.localToWorld(new T.Vector3(0,.035,.09))});
 }
 // Use the posed opponent's geometry for the final sword contact.
 for(let i=0;i<battleUnits.length;i++){
   const a=battleUnits[i],o=poses[i];if(!o.params.contact||a.role==="archer"||o.bash)continue;
   const target=battleUnits[o.attack[1]];
   target.g.updateMatrixWorld(true);a.g.updateMatrixWorld(true);
   const toward=a.g.position.clone().sub(target.g.position);toward.y=0;toward.normalize();
   const forward=new T.Vector3(Math.sin(target.g.rotation.y),0,Math.cos(target.g.rotation.y));
   const guarded=target.role==="shield"&&toward.dot(forward)>.72;
   const parry=o.attack[2]===0;
   const execution=newRules&&effects&&casualties[o.attack[1]]?.killer===i&&p[o.attack[1]][2]>0&&q[o.attack[1]][2]===0;
   const limbFinish=effects&&selected?.a===i&&selected.b===o.attack[1]&&selected.kind==="finish"&&casualties[o.attack[1]]?.finisher===i;
   const limb=limbFinish?casualties[o.attack[1]].kind:null;
   const fixed=featuredTargets.get(o.attack[1]);
    const world=limb==="execution"||execution&&limb!=="arm"&&limb!=="crawl"?(fixed?.head??target.head.localToWorld(new T.Vector3(0,-.08,0))):limb==="arm"?(fixed?.arm??target.arms[0].upper.localToWorld(new T.Vector3())):limb==="crawl"?(fixed?.leg??target.legs[1].upper.localToWorld(new T.Vector3())):parry?new T.Vector3((a.g.position.x+target.g.position.x)/2,1.23,(a.g.position.z+target.g.position.z)/2):guarded?(fixed?.shield??target.shield.localToWorld(new T.Vector3(0,.035,.09))):
        (fixed?.torso??target.torso.localToWorld(new T.Vector3(0,.10,0))).clone().addScaledVector(toward,.13);
   const local=a.body.worldToLocal(world.clone());
   const reciprocal=attackBy.get(o.attack[1])?.[1]===i&&!poses[o.attack[1]].bash&&["infantry","shield"].includes(a.role)&&["infantry","shield"].includes(target.role);
   const bindWorld=new T.Vector3((a.g.position.x+target.g.position.x)/2,1.23,(a.g.position.z+target.g.position.z)/2);
   const choreographed=!!selected&&(selected.a===i||selected.b===i);
    if(choreographed&&reciprocal){const dx=target.g.position.x-a.g.position.x,dz=target.g.position.z-a.g.position.z,len=Math.hypot(dx,dz)||1,side=i<o.attack[1]?1:-1;
      const slide=Policy.bindSlide(v);bindWorld.x+=dz/len*slide*side;bindWorld.z-=dx/len*slide*side;bindWorld.y+=slide*.6;
    }
    const bind=reciprocal?a.body.worldToLocal(bindWorld.clone()):null;
   // Body lean/recoil is already included by worldToLocal. The renderer does not alter damage.
   const witness=Motion.pose(a,{...o.params,contact:local,bind,sustainBind:choreographed&&reciprocal});
   contactWitness.push({i,target:o.attack[1],error:witness.contactError,phase:v,guarded,parry,bind:reciprocal,bindError:witness.bindError,bindWorld:bindWorld.toArray(),world:world.toArray()});

 }
 for(let i=0;i<bolts.length;i++){
   const bolt=bolts[i],s=shooters[i];bolt.visible=!!s&&v>(modern?.22:.35)&&v<Motion.IMPACT;
   if(bolt.visible){const [a,target]=s,release=modern?.22:.35,phase=(v-release)/(Motion.IMPACT-release);bolt.position.set(T.MathUtils.lerp(a.g.position.x,target.x,phase),T.MathUtils.lerp(a.g.position.y+(a.role==="cavalry"?1.7:1.1),target.y,phase)+Math.sin(phase*Math.PI)*(modern?1.05:.55),T.MathUtils.lerp(a.g.position.z,target.z,phase));const direction=new T.Vector3(target.x-a.g.position.x,target.y-a.g.position.y-1.1+Math.cos(phase*Math.PI)*Math.PI*(modern?1.05:.55),target.z-a.g.position.z).normalize();bolt.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),direction)}
 }
 const current=impact?q:p;displayedFrame=idx+Number(impact);
 const bloodContacts=contactWitness.filter(c=>!c.parry&&!c.guarded).map(c=>({...c,severe:p[c.target][2]>0&&q[c.target][2]===0&&["execution","arm","crawl"].includes(casualties[c.target]?.kind)})).sort((a,b)=>Number(b.severe)-Number(a.severe));
 // Same twelve-object pool as Build 15, allocate additional droplets to rare finishes.
 const sprays=[];for(const c of bloodContacts){for(let j=0;j<(c.severe?6:2)&&sprays.length<blood.length;j++)sprays.push(c);if(sprays.length===blood.length)break;}
 for(let i=0;i<blood.length;i++){const b=blood[i],c=sprays[i];b.visible=effects&&!!c&&v>=Motion.IMPACT&&v<.98;
   if(b.visible){const age=(v-Motion.IMPACT)/.36,spread=c.severe?.65:.29;b.position.fromArray(c.world);b.position.x+=Math.sin(i*3.8)*age*spread;b.position.z+=Math.cos(i*3.8)*age*spread;b.position.y+=.24*Math.sin(Math.PI*age)-.48*age*age;b.scale.setScalar((c.severe?.052:.035)*(1-age)+.012)}}
 const early=v>=Motion.BIND&&v<Motion.BIND+.10;const metals=early?contactWitness.filter(c=>c.bind).map(c=>({...c,world:c.bindWorld})):contactWitness.filter(c=>c.parry||c.guarded);if(metals.length&&(early||v>=Motion.IMPACT&&v<.83)&&idx*2+Number(!early)!==lastSoundRound){lastSoundRound=idx*2+Number(!early);effectSound("clang")}
 for(let i=0;i<sparks.length;i++){const spark=sparks[i],clash=metals[i];spark.visible=!!clash&&(early||v>=Motion.IMPACT&&v<.78);
    if(spark.visible){const age=early?(v-Motion.BIND)/.10:(v-Motion.IMPACT)/.16; spark.position.fromArray(clash.world);spark.position.x+=Math.sin(i*3.1)*age*.30;spark.position.y+=Math.sin(age*Math.PI)*.25;spark.position.z+=Math.cos(i*3.1)*age*.30;spark.scale.setScalar(.09*(1-age)+.02)}}

 const surviving=current.slice(0,replay.deployed).filter(u=>u[2]>0).length;$("troops").textContent=String(surviving);$("tell").textContent=surviving+" vs "+current.slice(replay.deployed).filter(u=>u[2]>0).length;
 $("withdrawAssault").hidden=!(snapshot.state.raid.stage==="active"&&lifeTime>=0&&!withdrawing&&surviving>0&&current.slice(replay.deployed).some(u=>u[2]>0)&&displayedFrame<replay.frames.length-1&&(replay.withdraw_at===null||displayedFrame<replay.withdraw_at));
 drawHighlight(elapsed);
}
function drawSiege(elapsed){
 const prevPhase=siegeState?.phase;siegeState=Siege.sample(siegePlan,elapsed);siege.update(siegeState,elapsed);if(prevPhase!==siegeState.phase)renderer.shadowMap.needsUpdate=true;
 const stage=siegeState.phase;
 if(stage==="strike"&&siegeState.stroke>.88){const cycle=Math.floor((elapsed-siegePlan.hit)/1250);if(cycle!==lastRamSound){lastRamSound=cycle;effectSound("ram")}}
 if(stage==="ready")$("objective").textContent=siegeState.speed>0.001?"Ram advancing":"Hold the field · ram waiting";
 else if(stage==="approach")$("objective").textContent=siegeState.speed>0.001?"Ram advancing":"Ram halted · waiting for a clear path";
 else if(stage==="strike")$("objective").textContent="Ram at the gate";
 else if(stage==="opening")$("objective").textContent="Gate breached";
 else if(stage==="breached")$("objective").textContent="Gate breached · clear remaining defenders";
 else if(stage==="rush")$("objective").textContent="Through the gate!";
 if(["siege_v6","siege_v7"].includes(replay.rules)&&replay.withdraw_at!==null&&elapsed>=replay.withdraw_at*ROUND_MS)
   $("objective").textContent=replay.reason==="rout"?"Formation breaking · troops falling back":replay.reason==="ordered"?"Withdrawal · troops falling back":"Stalemate · troops falling back";
 if(["siege_v5","siege_v6","siege_v7"].includes(replay.rules)&&siegePlan.cleared&&elapsed>=siegePlan.rushStart){
    for(const m of [...bolts,...sparks,...blood])m.visible=false;
    if(!aftermath){aftermath=true;restoreWide();cinematic=false;$("combatCamera").hidden=true;}
    const end=replay.frames.at(-1)[0];let rank=0;
    for(let i=0;i<replay.deployed;i++){
      if(end[i][2]<=0)continue;
      const a=battleUnits[i],q=ArmyView.entry(end[i][0],end[i][1],rank,elapsed-siegePlan.rushStart,entrySchedule.routes[rank]);rank++;
      a.g.visible=q.visible;a.g.position.set(q.x,0,q.z);a.g.rotation.y=q.heading;
      if(q.visible)Motion.pose(a,{...ArmyView.gait(q,a.role,i),idle:elapsed,identity:i});
    }
    for(let i=0;i<battleUnits.length;i++)if(end[i][2]===0){
      const a=battleUnits[i],o=a.lastPose;
      if(o&&o.fall>0)poseSettled(a,{...o,contact:null,bind:null,featured:false,featureKind:null,bash:false,hit:0,step:0,idle:elapsed,crawlTime:o.crawlTime+elapsed-siegePlan.rushStart});
    }
    formationsView.draw(inactiveRecords,elapsed,rank,elapsed-siegePlan.rushStart,null,entrySchedule,profile.idlePose);
    const time=elapsed-siegePlan.rushStart;
    const gateAt=i=>entrySchedule.routes[i].delay+entrySchedule.routes[i].gateTime;
    const assaultEnd=Math.max(2500,...entrySchedule.entries.map((e,i)=>e.kind==="assault"?gateAt(i)+500:0));
    const reserveEnd=Math.max(assaultEnd,...entrySchedule.entries.map((e,i)=>e.kind==="reserve"||e.kind==="retired"?gateAt(i)+400:0));
    let target={x:0,z:Siege.GATE_Z-1.3};
    victoryCameraStage=time<assaultEnd?"gate":time<reserveEnd?"reserve":"royal";
    if(victoryCameraStage==="reserve")target=formationsView.focusFor("reserve")??formationsView.focusFor("retired")??target;
    if(victoryCameraStage==="royal")target=formationsView.focusFor("king")??formationsView.focusFor("royal")??{x:0,z:-16.5};
    const alpha=Policy.cameraAlpha(victoryLast===null?33:time-victoryLast);victoryLast=time;
    focus.lerp(new T.Vector3(target.x,.65,target.z),alpha);zoom+=((victoryCameraStage==="gate"?1.7:1.55)-zoom)*alpha;updateCamera();
 }else if(elapsed>=siegePlan.fieldEnd&&siegePlan.cleared&&!["siege_v5","siege_v6","siege_v7"].includes(replay.rules)){
    for(const m of [...bolts,...sparks,...blood])m.visible=false;
    if(!aftermath){aftermath=true;restoreWide();cinematic=false;$("combatCamera").hidden=true;}
    const end=replay.frames.at(-1)[0],rush=siegeState.rush,gate=Siege.GATE_Z;
    let rank=0;
    for(let i=0;i<replay.deployed;i++){const a=battleUnits[i];if(end[i][2]<=0)continue;
       const j=rank++,delay=Math.min(.24,j*.009),t=Math.max(0,Math.min(1,(rush-delay)/(1-delay)));
       const lane=(j%5-2)*.26,side=j%2?1:-1,entry=.58,go=t<entry?t/entry:1;
       if(rush===0){
         const rz=siege.ram.position.z,dx=end[i][0],dz=end[i][1],near=Math.min(1,Math.max(0,(2.8-Math.abs(dz-rz))/.8)),clear=Math.max(0,1.60-Math.abs(dx))*near;
         a.g.position.set(dx+(dx<0?-1:1)*clear,0,dz);a.g.rotation.y=Math.PI;Motion.pose(a,{step:clear>0?Math.sin(elapsed/115+i)*.45:0});continue;
       }
       const approach=side*1.65;
       const x=t<entry?T.MathUtils.lerp(end[i][0],approach,go):T.MathUtils.lerp(approach,lane,Math.min(1,(t-entry)/.14));
       const z=t<entry?T.MathUtils.lerp(end[i][1],gate+1.45,go):T.MathUtils.lerp(gate+1.45,gate-5.5-(j%3)*.35,(t-entry)/(1-entry));
       a.g.position.set(x,0,z);a.g.rotation.y=t<entry?Math.atan2(lane-end[i][0],gate+1.45-end[i][1]):Math.PI;
       Motion.pose(a,{step:t>0&&t<1?Math.sin(elapsed/85+i)*1.1:0});
    }
    focus.lerp(new T.Vector3(0,.65,gate-1.6),.09);zoom+=(2.25-zoom)*.09;updateCamera();
 }
}
function finishReplay(skipped=false){
 if(!replay||replayDone||busy)return;
 if(snapshot.state.raid.stage==="active"){
   rpc("raid:complete",{},data=>{if(!data.ok){fault(data.note);return;}snapshot=data;finishReplay(skipped);});
   return;
 }
 drawReplay(siegePlan.fieldEnd);drawSiege(siegePlan.duration);replayDone=true;
 if(replay.outcome==="defeat")for(const crew of siege.crew)crew.g.visible=false;
 regroupAt=null;regroupRows=[];
 if(snapshot.can_reinforce&&replay.outcome==="defeat"&&replay.survivors>0){
   regroupAt=performance.now();const end=replay.frames.at(-1)[0];let rank=0;
   for(let i=0;i<replay.deployed;i++)if(end[i][2]>0){
     const a=battleUnits[i],goal=ArmyView.rallySlot(snapshot.state.reserve.length,rank++);
     regroupRows.push({i,start:[a.g.position.x,a.g.position.z],goal,heading:a.g.rotation.y});
   }
 }
 const r=replay;
 formationsView.sync(battleUnits);
 restoreWide();$("combatCamera").hidden=true;$("effects").hidden=true;if(siegePlan.cleared&&(skipped||!["siege_v5","siege_v6","siege_v7"].includes(r.rules))){focus.set(0,.65,-16.5);setZoom(1.6)}
 for(const bolt of [...bolts,...sparks,...blood])bolt.visible=false;
 $("skipBattle").hidden=true;$("withdrawAssault").hidden=true;$("reinforce").hidden=!snapshot.can_reinforce;$("returnBase").hidden=false;$("returnBase").textContent=r.outcome==="defeat"?(snapshot.can_reinforce?"Retreat":"Return · retreat"):"Return to base";$("gold").textContent=String(snapshot.state.gold);$("troops").textContent=String(snapshot.state.troops);$("day").textContent="DAY "+snapshot.state.day+" · "+snapshot.state.victories+" WINS";
 $("enemyName").textContent=siegePlan.cleared?"Gate breached":r.outcome==="victory"?"Field won":r.reason==="ordered"?"Assault withdrawn":r.reason==="rout"?"Formation routed":r.reason==="stalemate"?"Field contested":"Army defeated";
 const first=snapshot.state.raid.first;
 const combinedSurvivors=r.survivors+(r.joined?0:first?.survivors??0),combinedLosses=r.deployed-r.survivors+(first?first.deployed-first.survivors:0);
 $("tell").textContent=combinedSurvivors+" survived · "+combinedLosses+" lost"+(snapshot.can_reinforce?" · "+snapshot.state.reserve.length+" reserve ready":"");
 $("objective").textContent=siegePlan.cleared?"Victory · through the gate":r.outcome==="victory"?"Victory · field secured":snapshot.state.raid.first?"Second assault lost · forced retreat":snapshot.can_reinforce?"Send reserve or retreat":"Withdraw to stronghold";
}
raidTerrain.visible=false;
function drawRegroup(t){
 if(regroupAt===null)return;
 for(const r of regroupRows){
   const a=battleUnits[r.i],q=ArmyView.rallyPose(r.start,r.goal,t-regroupAt,r.heading);
   a.g.position.set(q.x,0,q.z);a.g.rotation.y=q.heading;
   const tick=q.moving?null:Math.floor((t+r.i*19)/profile.idlePose);
   if(tick===null||r.tick!==tick){Motion.pose(a,{...ArmyView.gait(q,a.role,r.i),idle:t,identity:r.i,guard:a.role==="shield"?.45:0});r.tick=tick;}
 }
}
function setRaid(active){
 if(active===raidActive)return;
 raidActive=active;regroupAt=null;regroupRows=[];selectedTile=null;for(const ring of focusRings)ring.visible=false;renderer.shadowMap.needsUpdate=true;frameGate.reset();cinematic=false;highlightBase=null;$("combatCamera").hidden=true;$("effects").hidden=true;clearSelection();player.route=[];player.routeIndex=0;
 for(const o of baseObjects){if(active){savedVisibility.set(o,o.visible);o.visible=false}else{o.visible=savedVisibility.get(o)??true}}
 if(!active)savedVisibility.clear();
 raidTerrain.visible=active;$("dev").disabled=active;if(active)$("developer").hidden=true;if(!active){formation=null;replay=null;replayDone=false;picked=-1;inactiveRecords=[];priorPoses.clear();priorEffects.clear();reinforceOrigins=[];leadIn=0;formationsView.draw([],0);formationsView.sync([]);$("reinforce").hidden=true;for(const bolt of [...bolts,...sparks,...blood,...dropped])bolt.visible=false;}
 $("baseActions").hidden=active;$("battle").hidden=!active;
 focus.set(0,0,active?6.0:0);setZoom(active?.78:1);
}
const upgrades=new Map();
function syncWorld(data){
 snapshot=data;const s=data.state;
 $("baseActions").hidden=!!s.raid;$("battle").hidden=!s.raid;
 for(const k of ["gold","food","arms","troops"])$(k).textContent=String(s[k]);
 $("day").textContent=(data.sandbox?"SANDBOX · ":"DAY ")+(data.sandbox?s.day:s.day)+" · "+s.victories+" WINS";
 $("sandbox").textContent=data.sandbox?"Exit sandbox":"Open sandbox";$("supplies").disabled=!data.sandbox;
 for(const id of ["raidQuick","raidStart"]){$(id).disabled=false;$(id).textContent=s.troops<3?"⚔ Raid · recruit "+(3-s.troops):s.food<5?"⚔ Raid · need 5 food":"⚔ Raid";}
 const count=Math.min(s.troops,20);
 while(army.length<count){const unit=trainingUnit(army.length);army.push(unit);baseObjects.push(unit.g);unit.g.visible=!raidActive}
 for(let i=0;i<army.length;i++){army[i].g.visible=!raidActive&&i<count;if(i<count)unitRole(army[i],s.roster[i]);}
 for(const b of buildings){
   // Level-dependent banners beside the actual structure (immutable meshes stay batched).
   if(!upgrades.has(b.id)){const g=group(b.x+b.w/2+.65,b.z);baseObjects.push(g);upgrades.set(b.id,g);for(let i=0;i<4;i++){const tier=group(0,0,g);box(tier,stoneDark,0,.11+i*.33,0,.47-i*.05,.24,.43-i*.04);box(tier,gold,0,.25+i*.33,0,.38-i*.04,.1,.37-i*.04)}}
   const g=upgrades.get(b.id);g.visible=!raidActive&&s.levels[b.id]>1;g.children.forEach((m,i)=>m.visible=i<s.levels[b.id]-1);
 }
 if(s.raid){
   setRaid(true);
   if(s.raid.stage==="deploy"){
      if(!formation){formation=data.formation.map(u=>[u[0],-1,-1]);picked=-1;deployRole=null}
      replay=null;replayDone=false;selectedTile=null;board.visible=true;refreshFormation();
      $("enemyName").textContent="Outpost "+s.raid.tier;
      $("withdrawAssault").hidden=true;$("formationTools").hidden=false;$("beginBattle").hidden=false;$("retreat").hidden=false;$("skipBattle").hidden=true;$("returnBase").hidden=true;
   }else if(!replay||data.ok&&data.effect==="battle"){startReplay(s.raid.report)}
 }else{setRaid(false);for(let i=0;i<army.length;i++)army[i].g.visible=i<count;for(const b of buildings)upgrades.get(b.id).visible=s.levels[b.id]>1}
 refreshPanel();
 if(data.note&&data.effect!=="battle")$("objective").textContent=data.note;
 else $("objective").textContent=s.raid?(s.raid.stage==="report"?"Battle underway":"Organize your army"):"Tap a building";
}
function command(action,fields={}){if(lab)return;
 if(!snapshot||busy)return;
 if(replay&&!replayDone&&action!=="state")return;
 rpc(action,fields,data=>syncWorld(data));
}
canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();$("faultText").textContent="The graphics context was interrupted. Reopen the app to restore the scene.";$("fault").hidden=false});
let last=0,frames=0,windowTime=performance.now(),fps=0,frameTimes=[],perfInfo=null,lastShadow=0,pausedAt=null;
document.addEventListener?.("visibilitychange",()=>{
 const now=performance.now();
 if(document.hidden){pausedAt=now;}
 else {if(pausedAt!==null&&replay&&!replayDone)replayStart+=now-pausedAt;pausedAt=null;last=0;windowTime=now;frames=0;frameTimes=[];frameGate.reset();}
});
$("perfToggle").onclick=()=>{if(dev){$("perfHud").hidden=!$("perfHud").hidden;$("perfToggle").textContent=$("perfHud").hidden?"Performance overlay: off":"Performance overlay: on"}};
$("perfHud").hidden=true;
// Combat Lab is isolated from the committed campaign replay.
let lab=null,labCache=null,skeletalCache=null,labMode="parry",labRate=1,labAngle=0,labTilt=.47,labZoom=1,labPhase=0,labPaused=false,labLast=null,labLoop=false,labDebug=false,labImpact="solid",labTarget="straw";
function labSetup(){
 const stage=new T.Scene();stage.background=new T.Color(0x495747);
 stage.add(new T.HemisphereLight(0xffedcf,0x415a43,2.5));
 const light=new T.DirectionalLight(0xffe7c4,3);light.position.set(-4,7,4);stage.add(light);
 box(stage,0x8d9875,0,-.13,0,12,.25,12,false);
 box(stage,0xb4ac89,0,.005,0,6,.025,6,false);
 for(const z of [-3,3])for(let x=-3;x<=3;x+=.75)box(stage,0x67553b,x,.12,z,.12,.25,.12,false);
 const pair=[Motion.create(stage,0),Motion.create(stage,1)];
 const cam=new T.OrthographicCamera(-1,1,1,-1,.1,40);
 const marker=new T.Mesh(new T.SphereGeometry(.065,12,8),new T.MeshBasicMaterial({color:0xffda55,depthTest:false}));marker.visible=false;stage.add(marker);
 const joints=[];for(let i=0;i<8;i++){const m=new T.Mesh(marker.geometry,new T.MeshBasicMaterial({color:i<4?0x68e2bd:0xf9a47e,depthTest:false}));m.scale.setScalar(.55);m.visible=false;stage.add(m);joints.push(m)}
 const dropped=Motion.makeSword(stage);dropped.visible=false;return {stage,pair,cam,marker,joints,dropped,errors:[],hold:0};
}
function skeletalSetup(){
 const stage=new T.Scene();stage.background=new T.Color(0x495747);
 stage.add(new T.HemisphereLight(0xffedcf,0x415a43,2.5));
 const light=new T.DirectionalLight(0xffe7c4,3);light.position.set(-4,7,4);stage.add(light);
 box(stage,0x8d9875,0,-.13,0,8,.25,8,false);
 box(stage,0xb4ac89,0,-.0125,0,5,.025,5,false);
 // Floor reference strips for visually detecting sliding feet. No collision.
 for(let z=-1;z<1.6;z+=.25)box(stage,0xa59b76,0,.0015,z,2.4,.003,.012,false);
 const soldier=Skeletal.create(stage),infantry=Infantry.create(soldier),dummy=new T.Group();stage.add(dummy);dummy.position.z=1.12;
 box(dummy,0x684d32,0,.055,0,.53,.11,.49,false);
 box(dummy,0x84613c,0,.55,0,.11,1.02,.11,false);
 const pad=new T.Mesh(new T.CylinderGeometry(.13,.15,.42,12),new T.MeshStandardMaterial({color:0xa58b53,roughness:1,flatShading:true}));
 pad.position.y=1.10;dummy.add(pad);
 for(const y of [.93,1.25]){const band=new T.Mesh(new T.CylinderGeometry(.145,.145,.036,12),new T.MeshStandardMaterial({color:0x66523b}));band.position.y=y;dummy.add(band)}
 const cam=new T.OrthographicCamera(-1,1,1,-1,.1,40);
 return {stage,soldier,infantry,single:{soldier,infantry},two:null,dummy,fx:Diagonal.create(stage),fxTwo:null,fxOverhead:null,fxThrust:null,fxHalfThrust:null,fxAssistedSweep:null,cam,hold:0,errors:[],skeletal:true,frameTimes:[],lastHud:-Infinity,stats:null};
}
function swingLab(mode){return mode==="diagonal"?Diagonal:mode==="twohand"?TwoHand:mode==="overhead"?Overhead:mode==="thrust"?Thrust:mode==="halfthrust"?HalfThrust:mode==="assistedsweep"?AssistedSweep:null}
function labFX(mode){
 if(mode==="diagonal")return lab.fx;
 if(mode==="twohand")return lab.fxTwo;
 if(mode==="overhead")return lab.fxOverhead??(lab.fxOverhead=Overhead.create(lab.stage));
 if(mode==="thrust")return lab.fxThrust??(lab.fxThrust=Thrust.create(lab.stage));
 if(mode==="halfthrust")return lab.fxHalfThrust??(lab.fxHalfThrust=HalfThrust.create(lab.stage));
 if(mode==="assistedsweep")return lab.fxAssistedSweep??(lab.fxAssistedSweep=AssistedSweep.create(lab.stage));
 throw Error("Unknown weapon lab mode");
}
function labImpactLabel(){if(labTarget==="human")return "Impact: "+({solid:"armor",cut:"body hit",severe:"severe",fatal:"fatal",off:"off"}[labImpact]);return "Impact: "+(swingLab(labMode)?.clip.kind==="thrust"&&labImpact==="cut"?"yield":labImpact)}
function selectLabRig(two){
 if(lab.cinematicLab)CinematicLab.hide(lab.cinematicLab);
 if(two&&!lab.two){const soldier=Skeletal.create(lab.stage),infantry=Infantry.create(soldier,true);Skeletal.extendGrip(soldier);lab.two={soldier,infantry};lab.fxTwo=TwoHand.create(lab.stage);}
 const chosen=two?lab.two:lab.single;
 for(const entry of [lab.single,lab.two])if(entry){entry.soldier.root.visible=entry===chosen;entry.soldier.shadow.visible=entry===chosen;Skeletal.debug(entry.soldier,false);}
 lab.soldier=chosen.soldier;lab.infantry=chosen.infantry;
 if(two)Skeletal.extendGrip(lab.soldier,swingLab(labMode)?.clip.compactGrip||false);
 if(lab.human)Humanoid.hide(lab.human);lab.plan=null;
 Diagonal.hide(lab.fx);if(lab.fxTwo)TwoHand.hide(lab.fxTwo);if(lab.fxOverhead)Overhead.hide(lab.fxOverhead);if(lab.fxThrust)Thrust.hide(lab.fxThrust);if(lab.fxHalfThrust)HalfThrust.hide(lab.fxHalfThrust);if(lab.fxAssistedSweep)AssistedSweep.hide(lab.fxAssistedSweep);
}
function prepareHuman(){
 if(!swingLab(labMode)||labTarget!=="human"){lab.plan=null;if(lab.human)Humanoid.hide(lab.human);return;}
 lab.human??=Humanoid.create(lab.stage);lab.plan=Humanoid.prepare(lab.human,swingLab(labMode).clip);
}
function labDuration(mode){if(lab?.skeletal&&CinematicLab.has(mode))return CinematicLab.duration(mode);if(lab?.skeletal&&lab.plan&&swingLab(mode))return Humanoid.duration(lab.plan,labImpact);return lab?.skeletal?(swingLab(mode)?.duration(labImpact)??Skeletal.duration(mode)):Motion.labDuration(mode)}
function activateCinematic(){
 lab.cinematicLab??=CinematicLab.create(lab.stage);
 for(const entry of [lab.single,lab.two])if(entry){entry.soldier.root.visible=false;entry.soldier.shadow.visible=false;Skeletal.debug(entry.soldier,false);}
 lab.cinematicLab.group.visible=true;
}
function labPlayLabel(){ $("labPause").textContent=labPaused?"Play":"Pause"; }
function renderLab(t){
 if(!lab)return;
 const elapsed=labLast===null?0:Math.max(0,t-labLast),dt=lab?.skeletal?elapsed:Math.min(100,elapsed);labLast=t;
 if(!labPaused){
   if(lab.skeletal&&(labMode==="idle"||labMode==="rest")&&labLoop)labPhase=(labPhase+dt*labRate/labDuration(labMode))%1;
   else if(labPhase<1)labPhase=Math.min(1,labPhase+dt*labRate/labDuration(labMode));
   else if(labLoop){lab.hold+=dt;if(lab.hold>=(lab.skeletal&&labMode==="idle"?0:650)){labPhase=0;lab.hold=0}}
   else {labPaused=true;labPlayLabel()}
 }
 if(lab.skeletal){
   const special=CinematicLab.has(labMode),swing=swingLab(labMode),diagonal=!!swing,frame=special?CinematicLab.sample(lab.cinematicLab,labMode,labPhase,labDebug):swing?(lab.plan?Humanoid.sample(lab.soldier,lab.plan,labPhase,labImpact):swing.sample(lab.soldier,labPhase,labImpact)):Skeletal.sample(lab.soldier,labMode,labPhase);
   lab.dummy.visible=labMode==="slash";Skeletal.debug(lab.soldier,!special&&labDebug);
   if(swing){if(lab.plan){swing.hide(labFX(labMode));Humanoid.effects(lab.human,lab.plan,frame);}else swing.effects(labFX(labMode),frame);}
   lab.region=frame.region??null;lab.outcome=frame.outcome??null;lab.weaponOwner=frame.owner??null;
   lab.event=frame.holding?"impact hold":frame.contact?"target window":null;
   // Retain the full practice-target framing and the approved guard/step camera.
   const cut=labMode==="slash",centerY=special?.77:labMode==="overhead"?1.25:diagonal?1.10:cut?.85:.35,centerZ=special?(labMode==="walkCapture"?1.47:labMode==="swordThrow"?1.54:labMode==="sweepFinish"?.82:.18):diagonal?(lab.plan?.z??.5)*.45:.46;
   const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight),cam=lab.cam,half=(special?(labMode==="walkCapture"?Math.max(1.23,1.80/aspect):labMode==="swordThrow"?Math.max(1.42,2.25/aspect):labMode==="sweepFinish"?Math.max(1.33,1.90/aspect):1.13):diagonal?Math.max(lab.plan?1.80:labMode==="overhead"?1.57:1.43,1.50/aspect):cut?1.57:1.50)/labZoom;
   cam.left=-half*aspect;cam.right=-cam.left;cam.top=half;cam.bottom=-half;
   cam.position.set(5*Math.cos(labAngle)*Math.cos(labTilt),centerY+5*Math.sin(labTilt),centerZ+5*Math.sin(labAngle)*Math.cos(labTilt));cam.lookAt(0,centerY,centerZ);cam.updateProjectionMatrix();
   if(elapsed>0){lab.frameTimes.push(elapsed);if(lab.frameTimes.length>90)lab.frameTimes.shift()}
   if(t-lab.lastHud>=160||lab.hudMode!==labMode||lab.hudPhase!==labPhase&&labPaused){
     const list=lab.frameTimes.slice().sort((a,b)=>a-b);
     lab.stats=list.length?{fps:Math.round(1000*list.length/list.reduce((a,b)=>a+b,0)),p95:Math.round(list[Math.ceil(.95*list.length)-1])}:null;
     const perf=lab.stats?" · "+lab.stats.fps+" FPS / "+lab.stats.p95+"ms p95":"";
     $("labStatus").textContent=frame.phase+(frame.outcome?" · "+frame.outcome:"")+(frame.region?" · "+frame.region:"")+" · "+(labPhase*labDuration(labMode)/1000).toFixed(2)+"s · "+labRate+"×"+perf;
     lab.lastHud=t;lab.hudMode=labMode;lab.hudPhase=labPhase;
   }
   $("labSeek").value=Math.round(labPhase*1000);
   renderer.render(lab.stage,cam);return;
 }
 const frame=Motion.labFrame(lab.pair,labMode,labPhase);lab.errors=frame.errors;lab.event=frame.event;
 lab.dropped.visible=!!frame.drop;if(frame.drop){lab.dropped.position.copy(frame.drop.pos);lab.dropped.quaternion.copy(frame.drop.rotation)}
 lab.marker.visible=labDebug&&!!frame.point;if(frame.point)lab.marker.position.copy(frame.point);
 for(let i=0;i<8;i++){const r=lab.pair[i<4?0:1],joint=i%4,mesh=lab.joints[i];mesh.visible=labDebug;mesh.position.copy((joint<2?r.arms[joint].joint:r.legs[joint-2].knee).getWorldPosition(new T.Vector3()))}
 const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight),cam=lab.cam,half=1.82/labZoom;
 cam.left=-half*aspect;cam.right=-cam.left;cam.top=half;cam.bottom=-half;
 cam.position.set(5*Math.cos(labAngle)*Math.cos(labTilt),.80+5*Math.sin(labTilt),5*Math.sin(labAngle)*Math.cos(labTilt));cam.lookAt(0,.63,0);cam.updateProjectionMatrix();
 $("labStatus").textContent=frame.phase+" · "+(labPhase*Motion.labDuration(labMode)/1000).toFixed(2)+"s · "+labRate+"×";
 $("labSeek").value=Math.round(labPhase*1000);
 renderer.render(lab.stage,cam);
}
function labReset(){labPhase=0;lab.hold=0;labLast=null}
function openLab(skeletal=false){if(!dev||raidActive||busy||lab)return;clearSelection();lab=skeletal?(skeletalCache??(skeletalCache=skeletalSetup())):(labCache??(labCache=labSetup()));if(skeletal){lab.frameTimes.length=0;lab.lastHud=-Infinity;lab.stats=null;}labReset();labPaused=false;labRate=1;labAngle=0;labTilt=.47;labZoom=1;labMode=skeletal?"rest":"parry";labLoop=skeletal;labDebug=false;$("labLoop").disabled=false;if(skeletal){labAngle=.94;labTilt=.23;labImpact="solid";labTarget="straw";selectLabRig(false);activateCinematic();$("labTarget").hidden=true;$("labTarget").textContent="Target: Straw";Skeletal.setHand(lab.soldier,"R");Infantry.setHand(lab.infantry,"R");Diagonal.hide(lab.fx);$("labImpact").hidden=true;$("labImpact").textContent="Impact: solid";$("labModel").disabled=true;Infantry.select(lab.infantry,"infantry");$("labModel").textContent="Model: Infantry";
 lab.headerHidden=$("worldHeader").hidden;lab.objectiveHidden=$("objective").hidden;lab.perfHidden=$("perfHud").hidden;
 $("worldHeader").hidden=true;$("objective").hidden=true;$("perfHud").hidden=true;}$("labLegacyModes").hidden=skeletal;$("labSkeletalModes").hidden=!skeletal;$("labComparison").hidden=true;$("labCompare").setAttribute("aria-expanded","false");labPlayLabel();$("labLoop").textContent="Loop: "+(labLoop?"on":"off");$("labDebug").textContent="Joints: off";$("labBody").hidden=false;$("labPanel").hidden=false;$("labRestore").hidden=true;$("developer").hidden=true;$("dev").disabled=true;$("baseActions").hidden=true;pointers.clear();frameGate.reset();}
closeLab=()=>{if(!lab)return false;if(lab.skeletal){$("worldHeader").hidden=lab.headerHidden;$("objective").hidden=lab.objectiveHidden;$("perfHud").hidden=lab.perfHidden;}lab=null;pointers.clear();$("dev").disabled=false;$("labPanel").hidden=true;$("labRestore").hidden=true;$("baseActions").hidden=false;frameGate.reset();return true;};
$("openLab").onclick=()=>openLab(false);$("openSkeletal").onclick=()=>openLab(true);$("labClose").onclick=()=>closeLab();
for(const mode of Motion.labModes)$("lab-"+mode).onclick=()=>{if(!lab||lab.skeletal)return;labMode=mode;labReset();labPaused=false;labPlayLabel();};
for(const [id,mode] of [["lab-rest","rest"],["lab-walkCapture","walkCapture"],["lab-sweepFinish","sweepFinish"],["lab-swordThrow","swordThrow"],["lab-idle","idle"],["lab-step","step"],["lab-skeletalSlash","slash"],["lab-diagonal","diagonal"],["lab-twohand","twohand"],["lab-skeletalOverhead","overhead"],["lab-skeletalThrust","thrust"],["lab-halfthrust","halfthrust"],["lab-assistedsweep","assistedsweep"]])$(id).onclick=()=>{if(!lab?.skeletal)return;
 const special=CinematicLab.has(mode),diagonal=!!swingLab(mode),wasDiagonal=!!swingLab(labMode)||CinematicLab.has(labMode);labMode=mode;selectLabRig(diagonal&&mode!=="diagonal");
 if(special)activateCinematic();
 Skeletal.setHand(lab.soldier,mode==="diagonal"?"L":"R");Infantry.setHand(lab.infantry,mode==="diagonal"?"L":"R");
 $("labModel").disabled=diagonal||special;$("labImpact").hidden=!diagonal;$("labTarget").hidden=!diagonal;$("labImpact").textContent=labImpactLabel();prepareHuman();
 if(special){$("labModel").textContent="Model: Infantry";labAngle=mode==="rest"?.94:.18;labTilt=.17;labZoom=1;}
 else if(diagonal){Infantry.select(lab.infantry,"infantry");$("labModel").textContent="Model: Infantry";labAngle=swingLab(mode).clip.kind==="thrust"?.55:Math.PI/2;labTilt=.14;labZoom=1}
 else if(wasDiagonal){labAngle=.94;labTilt=.23;labZoom=1;Diagonal.hide(lab.fx)}
 labLoop=mode==="idle"||mode==="rest";$("labLoop").disabled=mode==="step";$("labLoop").textContent="Loop: "+(labLoop?"on":"off");labReset();labPaused=false;labPlayLabel();};
$("labCompare").onclick=()=>{if(!lab?.skeletal)return;const opening=$("labComparison").hidden;$("labComparison").hidden=!opening;$("labCompare").setAttribute("aria-expanded",String(opening));if(!opening&&["slash","halfthrust","assistedsweep"].includes(labMode))$("lab-diagonal").onclick();};
$("labImpact").onclick=()=>{if(!lab?.skeletal||!swingLab(labMode))return;const modes=labTarget==="human"?["solid","cut","severe","fatal","off"]:["solid","cut","off"];labImpact=modes[(modes.indexOf(labImpact)+1)%modes.length];$("labImpact").textContent=labImpactLabel();labReset();labPaused=false;labPlayLabel();};
$("labTarget").onclick=()=>{if(!lab?.skeletal||!swingLab(labMode))return;labTarget=labTarget==="straw"?"human":"straw";if(labTarget==="straw"&&["severe","fatal"].includes(labImpact))labImpact="solid";$("labTarget").textContent="Target: "+(labTarget==="human"?"Infantry":"Straw");$("labImpact").textContent=labImpactLabel();prepareHuman();labReset();labPaused=false;labPlayLabel();};
$("labModel").onclick=()=>{if(!lab?.skeletal||swingLab(labMode)||CinematicLab.has(labMode))return;const variant=lab.infantry.variant==="infantry"?"legacy":"infantry";
 Infantry.select(lab.infantry,variant);$("labModel").textContent=variant==="infantry"?"Model: Infantry":"Model: Legacy";};
for(const [id,rate] of [["labQuarter",.25],["labHalf",.5],["labFull",1]])$(id).onclick=()=>{labRate=rate;};
$("labPause").onclick=()=>{if(!lab)return;if(labPaused&&labPhase>=1)labReset();labPaused=!labPaused;labPlayLabel();};
$("labReplay").onclick=()=>{if(!lab)return;labReset();labPaused=false;labPlayLabel();};
$("labAngle").onclick=()=>{labAngle+=Math.PI/4;};
$("labLoop").onclick=()=>{if(lab?.skeletal&&labMode==="step")return;labLoop=!labLoop;$("labLoop").textContent="Loop: "+(labLoop?"on":"off");};
$("labDebug").onclick=()=>{labDebug=!labDebug;$("labDebug").textContent="Joints: "+(labDebug?"on":"off");};
function labSeek(x){if(!lab)return;labPhase=T.MathUtils.clamp(x,0,1);labPaused=true;lab.hold=0;labPlayLabel();}
$("labSeek").oninput=()=>labSeek(Number($("labSeek").value)/1000);
$("labPrev").onclick=()=>labSeek(labPhase-1000/(60*labDuration(labMode)));
$("labNext").onclick=()=>labSeek(labPhase+1000/(60*labDuration(labMode)));
$("labHide").onclick=()=>{$("labPanel").hidden=true;$("labRestore").hidden=false;};
$("labRestore").onclick=()=>{$("labPanel").hidden=false;$("labRestore").hidden=true;};
function animate(t){
 if(lab){if(document.hidden){labLast=null;}else if(frameGate.accept(t,lab.skeletal?60:profile.fps))renderLab(t);requestAnimationFrame(animate);return;}
 const active=raidActive&&(!replayDone||regroupAt!==null&&t-regroupAt<12000)||pointers.size>0||!raidActive&&player.route.length>0;
 if(document.hidden||!frameGate.accept(t,active?profile.fps:profile.idle)){requestAnimationFrame(animate);return;}
 const raw=last?Math.max(0,t-last):0,dt=Math.min(.085,raw/1000);last=t;if(raw>0&&dev)frameTimes.push(raw);
for(let a of actors){if(raidActive||friends.includes(a)||enemies.includes(a))continue;let moving=false;if(a.route.length&&a.routeIndex<a.route.length){let [x,z]=a.route[a.routeIndex],dx=x-a.g.position.x,dz=z-a.g.position.z,dist=Math.hypot(dx,dz);if(dist<Math.max(.05,a.speed*dt)){a.g.position.set(x,0,z);a.routeIndex++;if(a.routeIndex===a.route.length&&a.kind!=="player")a.routeIndex=0;else if(a.routeIndex===a.route.length){a.route=[];a.routeIndex=0}}else{a.g.rotation.y=Math.atan2(dx,dz);a.g.position.x+=dx/dist*a.speed*dt;a.g.position.z+=dz/dist*a.speed*dt;moving=true}}
const swing=moving?Math.sin(t/100+a.offset)*.57:(a.kind==="soldier"?Math.sin(t/420+a.offset)*.12:0);a.legL.rotation.x=a.role==="cavalry"?-.65:swing;a.legR.rotation.x=a.role==="cavalry"?-.65:-swing;a.armL.rotation.x=-swing*.8;a.armR.rotation.x=swing*.8;a.body.position.y=(a.role==="cavalry"?.66:0)+(moving?Math.abs(Math.sin(t/100+a.offset))*.045:Math.sin(t/500+a.offset)*.018)}
if(raidActive&&(!replay||!["siege_v5","siege_v6","siege_v7"].includes(replay.rules)||!siegePlan.cleared||!replayDone&&performance.now()-replayStart<siegePlan.rushStart))formationsView.draw(inactiveRecords,t,0,null,leadIn?Math.min(leadIn,Math.max(0,performance.now()-replayStart+leadIn)):null,null,profile.idlePose);
if(raidActive&&formation&&!replay)for(let i=0;i<formation.length;i++){if(formation[i][1]>=0)Motion.pose(friends[i],{idle:t,identity:i})}
if(raidActive&&replayDone&&["siege_v5","siege_v6","siege_v7"].includes(replay.rules))for(let i=0;i<battleUnits.length;i++){
 const a=battleUnits[i],o=a.lastPose;if(a.g.visible&&o&&!regroupRows.some(r=>r.i===i))poseSettled(a,{...o,contact:null,bind:null,featured:false,featureKind:null,step:0,hit:0,bash:false,idle:t,crawlTime:o.crawlTime+Math.max(0,performance.now()-replayStart-siegePlan.duration)});
}
if(raidActive&&replayDone)drawRegroup(t);
if(raidActive&&replay&&!replayDone){
 const elapsed=performance.now()-replayStart;
 if(busy){}else if(elapsed>=siegePlan.duration)finishReplay();else {if(!aftermath||elapsed<=siegePlan.fieldEnd)drawReplay(elapsed);drawSiege(elapsed);if(elapsed<0&&leadIn){$("withdrawAssault").hidden=true;drawReinforcement(elapsed)}}
}
if(!raidActive){for(let f of flags)f.rotation.y=Math.sin(t/400+f.position.x)*.13;
for(let [i,m] of ripples.entries())m.position.z=-14+((i*1.75+t*.001)%28);
for(let {m,origin,index} of smokePuffs){let v=(t/3400+index/5)%1;m.position.set(origin.x+v*.6,origin.y+v*1.9,origin.z+v*.25);m.scale.setScalar(.16+v*.33);m.material.opacity=Math.sin(v*Math.PI)*.23}
flame.scale.y=.8+Math.sin(t/95)*.16;flame.rotation.y=t*.001;}
if(raidActive)formationsView.sync(battleUnits);
if(renderer.shadowMap.enabled&&(!raidActive&&t-lastShadow>500||raidActive&&t-lastShadow>1500)){renderer.shadowMap.needsUpdate=true;lastShadow=t;}
 renderer.render(scene,camera);frames++;if(t-windowTime>1000){fps=Math.round(frames*1000/(t-windowTime));frames=0;windowTime=t;if(dev){const times=frameTimes.sort((a,b)=>a-b);perfInfo={fps,p95:Math.round(times[Math.max(0,Math.ceil(times.length*.95)-1)]??0),max:Math.round(times.at(-1)??0),calls:renderer.info.render.calls,units:raidActive?battleUnits.length+inactiveRecords.filter(r=>r.kind!=="fallen").length:actors.length};frameTimes=[];const line=perfInfo.fps+" FPS · p95 "+perfInfo.p95+" ms · max "+perfInfo.max+" ms · "+perfInfo.calls+" draws · "+perfInfo.units+" actors";$("metrics").textContent=line;$("perfHud").textContent=line}}
requestAnimationFrame(animate)}
resize();renderer.render(scene,camera);requestAnimationFrame(animate);rpc("state",{},data=>{syncWorld(data);$("loading").hidden=true});
// Read-only test witness; no game state mutation and no external API.
window.StrongholdWitness=()=>({lab:lab?{model:lab.infantry?.variant??null,skeletal:!!lab.skeletal,stats:lab.stats??null,mode:labMode,impact:swingLab(labMode)?labImpact:null,target:swingLab(labMode)?labTarget:null,region:lab.region??null,outcome:lab.outcome??null,weaponOwner:lab.weaponOwner??null,phase:labPhase,rate:labRate,paused:labPaused,angle:labAngle,tilt:labTilt,zoom:labZoom,loop:labLoop,debug:labDebug,event:lab.event,errors:lab.errors}:null,buildings:buildings.map(b=>({id:b.id,door:[b.door.x,b.door.z],screen:(()=>{const v=b.g.position.clone().add(new T.Vector3(0,1.3,0)).project(camera);return [(v.x+1)*canvas.clientWidth/2,(1-v.y)*canvas.clientHeight/2]})()})),player:[player.g.position.x,player.g.position.z],actors:actors.length,selected:selected?.id??null,zoom,route:player.route.length,focus:[focus.x,focus.z],fps,raidActive,replayDone,cinematic,highlightsEnabled,highlights:highlightPlan.map(e=>({...e})),highlightUsed,victoryCameraStage,entryWitness:entrySchedule?entrySchedule.entries.map((e,i)=>({kind:e.kind,gateAt:entrySchedule.routes[i].delay+entrySchedule.routes[i].gateTime})):[],graphics:profile.name,frameTarget:profile.fps,siegeState:siegeState?{...siegeState}:null,siegeDuration:siegePlan?siegePlan.duration+leadIn:null,reinforceLeadIn:leadIn,armyPresentation:formationsView.witness(),performance:perfInfo,unitPositions:battleUnits.map(a=>({role:a.role,xyz:a.g.position.toArray(),heading:a.g.rotation.y})),contactWitness:JSON.parse(JSON.stringify(contactWitness)),roundMs:ROUND_MS,casualtyKinds:casualties.map(c=>c?.kind??null),visibleDetachedHeads:battleUnits.filter(a=>a.lostHead?.visible).length,focusRings:focusRings.filter(r=>r.visible).length,bladeLevels:battleUnits.map(a=>a.bladeLevel??0),stainCount:pools.filter(p=>p.visible).length,priorStainCount:priorEffects.visible?priorEffects.children.filter(p=>p.isMesh&&stainGeometries.includes(p.geometry)).length:0,reserveCounts:formation?Object.fromEntries(roles.map(r=>[r,formation.filter(u=>u[0]===r&&u[1]<0).length])):null,wallArchers:battleUnits.filter(a=>a.role==="archer"&&a.g.position.y>3).length,droppedWeapons:dropped.filter(x=>x.visible).length,ramPosition:siege.ram.position.toArray(),formation:formation?JSON.parse(JSON.stringify(formation)):null,slots:slots.map(tile=>{const v=tile.position.clone().project(camera);return {slot:tile.userData.slot,selected:!!selectedTile&&tile.userData.slot[0]===selectedTile[0]&&tile.userData.slot[1]===selectedTile[1],opacity:tile.material.opacity,color:tile.material.color.getHex(),screen:[(v.x+1)*canvas.clientWidth/2,(1-v.y)*canvas.clientHeight/2]}}),visibleCombatActors:battleUnits.filter(a=>a.g.visible).length,inactiveCounts:Object.fromEntries(["reserve","royal","retired","fallen"].map(k=>[k,inactiveRecords.filter(r=>r.kind===k).length])),state:snapshot?JSON.parse(JSON.stringify(snapshot.state)):null,renderer:renderer.capabilities.isWebGL2?"WebGL2":"WebGL1"});
} catch (err) {$("loading").hidden=true;$("fault").hidden=false;$("faultText").textContent="This device could not start the 3D scene. "+String(err.message||err).slice(0,160);console.error(err)}
})();
