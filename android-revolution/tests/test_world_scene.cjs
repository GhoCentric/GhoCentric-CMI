// Real Three.js scene, camera projection and raycasting. Mock only renderer and DOM.
// This is not a GPU, browser, or Android test.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const root=path.join(__dirname,"../app/src/main/assets");
const THREE=require(path.join(root,"vendor/three.min.js"));
let renderCount=0;
class Element {constructor(id){this.id=id;this.hidden=true;this.clientWidth=960;this.clientHeight=540;this.textContent="";this.events={}}addEventListener(n,fn){this.events[n]=fn}setPointerCapture(){}getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight}}}
function harness(dev){
 const elements=new Map();const get=id=>{if(!elements.has(id))elements.set(id,new Element(id));return elements.get(id)};
 const frames=[];let nav=[];
 global.window=global;global.document={getElementById:get};global.devicePixelRatio=1;global.addEventListener=()=>{};
 global.RevolutionNative={developerBuild:()=>dev,openCampaign:v=>nav.push(v)};
 global.requestAnimationFrame=fn=>frames.push(fn);
 global.THREE={...THREE,WebGLRenderer:class{
  constructor(){this.shadowMap={};this.capabilities={isWebGL2:true};this.info={render:{calls:1}}}
  setPixelRatio(){}setSize(){}render(scene,camera){scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);renderCount++}
 }};
 delete global.StrongholdWitness;
 require("node:vm").runInThisContext(fs.readFileSync(path.join(root,"stronghold.js"),"utf8"),{filename:"stronghold.js"});
 assert.equal(get("fault").hidden,true,get("faultText").textContent);
 assert.equal(typeof global.StrongholdWitness,"function");
 const w=()=>global.StrongholdWitness();
 const tap=(x,y)=>{const c=get("world");c.events.pointerdown({pointerId:1,clientX:x,clientY:y});c.events.pointerup({pointerId:1,clientX:x,clientY:y})};
 let now=1000;function advance(n){for(let i=0;i<n;i++){const f=frames.shift();assert.ok(f);f(now);now+=16}}
 return {get,w,tap,advance,nav};
}
const dev=harness(true);
assert.equal(dev.w().buildings.length,7);
assert.equal(dev.get("loading").hidden,true);
assert.equal(dev.get("dev").hidden,false);
const barracks=dev.w().buildings.find(b=>b.id==="barracks");
dev.tap(...barracks.screen);
assert.equal(dev.w().selected,"barracks","picking must work after static batching");
assert.ok(dev.w().route>0);
dev.advance(420);
assert.ok(Math.hypot(dev.w().player[0]-barracks.door[0],dev.w().player[1]-barracks.door[1])<.3,"player reaches building");
const keep=dev.w().buildings.find(b=>b.id==="keep");dev.tap(...keep.screen);
assert.equal(dev.w().selected,"keep");
assert.ok(dev.w().route>0);
dev.advance(420);
assert.ok(Math.hypot(dev.w().player[0]-keep.door[0],dev.w().player[1]-keep.door[1])<.3);
for(const item of dev.w().buildings.filter(b=>!["keep","barracks"].includes(b.id))){
 dev.tap(...item.screen);assert.equal(dev.w().selected,item.id);
 assert.ok(dev.w().route>0,item.id);dev.advance(700);
 assert.ok(Math.hypot(dev.w().player[0]-item.door[0],dev.w().player[1]-item.door[1])<.3,item.id);
}
const c=dev.get("world");
c.events.pointerdown({pointerId:1,clientX:430,clientY:230});
c.events.pointermove({pointerId:1,clientX:470,clientY:230});
c.events.pointerup({pointerId:1,clientX:470,clientY:230});
assert.ok(Math.abs(dev.w().focus[0])>.1);
dev.get("zoomIn").onclick();assert.ok(dev.w().zoom>1);dev.get("center").onclick();assert.equal(dev.w().zoom,1);
const before=dev.w().actors;dev.get("reinforce").onclick();assert.equal(dev.w().actors,before+6);
dev.get("quality").onclick();assert.equal(dev.get("quality").textContent,"Shadows: off");
dev.get("campaign").onclick();assert.deepEqual(dev.nav,[false]);dev.get("legacyDev").onclick();assert.deepEqual(dev.nav,[false,true]);
const rest=harness(false);assert.equal(rest.get("dev").hidden,true);let n=rest.w().actors;rest.get("reinforce").onclick();assert.equal(rest.w().actors,n);
assert.ok(renderCount>800);console.log("WORLD_SCENE_LOGIC=PASS (real scene graph, projection, picking and movement; mocked renderer)");
