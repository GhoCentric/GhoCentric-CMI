// Real Three.js scene, camera projection and raycasting. Mock only renderer and DOM.
// This is not a GPU, browser, or Android test.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const root=path.join(__dirname,"../app/src/main/assets");
const THREE=require(path.join(root,"vendor/three.min.js"));
let renderCount=0;
const os=require("node:os"),cp=require("node:child_process");
class Element {constructor(id){this.id=id;this.hidden=true;this.clientWidth=960;this.clientHeight=540;this.textContent="";this.events={}}addEventListener(n,fn){this.events[n]=fn}setPointerCapture(){}setAttribute(n,v){this[n]=v}getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight}}}
function harness(dev,initialTroops,reportPath,reinforcements=false,starved=false){
 const elements=new Map();const get=id=>{if(!elements.has(id))elements.set(id,new Element(id));return elements.get(id)};
 const frames=[];let nav=[];let clock=1000,lastRender=null;
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"revscene-")), save=path.join(dir,"world.json");
 const python=path.join(__dirname,"../app/src/main/python");
 if(initialTroops!==undefined){const initial=cp.spawnSync("python",["-c","import sys;from world_game import World;w=World(sys.argv[1]);w.state['troops']=int(sys.argv[2]);from world_game import roster_for;w.state['roster']=roster_for(w.state['troops']);w.state['levels'].update(keep=5,barracks=5,forge=5) if w.state['troops']>12 else None;w.state['victories']=4 if w.state['troops']>12 else 0;w.save(w.state)",save,String(initialTroops)],{encoding:"utf8",env:{...process.env,PYTHONPATH:python,PYTHONDONTWRITEBYTECODE:"1"}});assert.equal(initial.status,0,initial.stderr)}
 if(reinforcements){
 const initial=cp.spawnSync("python",["-c","import sys;from world_game import World,roster_for;w=World(sys.argv[1]);w.state.update(reserve=roster_for(32),royal=['knight','royal_guard'],food=100);w.state['levels'].update(keep=5,barracks=5);w.save(w.state)",save],{encoding:"utf8",env:{...process.env,PYTHONPATH:python,PYTHONDONTWRITEBYTECODE:"1"}});assert.equal(initial.status,0,initial.stderr);
 }
 if(starved){
 const initial=cp.spawnSync("python",["-c","import sys;from world_game import World,roster_for;w=World(sys.argv[1]);w.state.update(troops=10,roster=roster_for(10),reserve=roster_for(16),royal=['knight','warlord','executioner','royal_guard']*3,food=0,gold=20,arms=58,day=211,victories=18);w.state['levels'].update(keep=5,barracks=5);w.save(w.state)",save],{encoding:"utf8",env:{...process.env,PYTHONPATH:python,PYTHONDONTWRITEBYTECODE:"1"}});assert.equal(initial.status,0,initial.stderr);
 }
 if(reportPath){
 const initial=cp.spawnSync("python",["-c","import sys,json;from world_game import World,surviving_roster;w=World(sys.argv[1]);r=json.load(open(sys.argv[2]));w.state.update(troops=r['survivors'],roster=surviving_roster(r),raid={'tier':3 if r.get('rules')=='siege_v4' else 1,'stage':'report','report':r});w.state['levels'].update(keep=5,barracks=5) if w.state['troops']>12 else None;w.save(w.state)",save,reportPath],{encoding:"utf8",env:{...process.env,PYTHONPATH:python,PYTHONDONTWRITEBYTECODE:"1"}});assert.equal(initial.status,0,initial.stderr);
 }
 global.performance={now:()=>clock};
 global.window=global;global.document={getElementById:get};global.devicePixelRatio=1;global.addEventListener=()=>{};
 global.RevolutionNative={developerBuild:()=>dev,openCampaign:v=>nav.push(v),submitWorld:(id,request)=>{
 const result=cp.spawnSync("python",["-c","import sys,json,world_game; world_game.randbits=lambda n:12345; print(json.dumps(world_game.World(sys.argv[1],sys.argv[2]=='1').dispatch(json.loads(sys.argv[3]))))",save,dev?"1":"0",request],{encoding:"utf8",env:{...process.env,PYTHONPATH:python,PYTHONDONTWRITEBYTECODE:"1"}});
 assert.equal(result.status,0,result.stderr);global.resolveWorld(id,result.stdout,null);
 }};
 global.requestAnimationFrame=fn=>frames.push(fn);
 global.THREE={...THREE,WebGLRenderer:class{
  constructor(){this.shadowMap={};this.capabilities={isWebGL2:true};this.info={render:{calls:1}}}
  setPixelRatio(){}setSize(){}render(scene,camera){scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);lastRender={scene,camera};renderCount++}
 }};
 delete global.StrongholdWitness;global.Swordplay=require(path.join(root,"swordplay.js"))(THREE);global.SiegeScene=require(path.join(root,"siege_scene.js"))(THREE,global.Swordplay);global.BattleMotion=require(path.join(root,"battle_motion.js"));global.ArmyView=require(path.join(root,"army_view.js"))(THREE,global.Swordplay);global.Presentation=require(path.join(root,"presentation.js"));global.SkeletalLab=require(path.join(root,"skeletal_lab.js"))(THREE,global.Swordplay,require(path.join(root,"skeletal_clips.js")));global.InfantryModel=require(path.join(root,"infantry_model.js"))(THREE);global.HumanoidTarget=require(path.join(root,"humanoid_target.js"))(THREE,global.SkeletalLab,global.InfantryModel);global.DiagonalLab=require(path.join(root,"diagonal_lab.js"))(THREE,global.SkeletalLab,require(path.join(root,"diagonal_clip.js")));global.TwoHandLab=require(path.join(root,"diagonal_lab.js"))(THREE,global.SkeletalLab,require(path.join(root,"twohand_clip.js")));global.OverheadLab=require(path.join(root,"diagonal_lab.js"))(THREE,global.SkeletalLab,require(path.join(root,"overhead_clip.js")));global.ThrustLab=require(path.join(root,"diagonal_lab.js"))(THREE,global.SkeletalLab,require(path.join(root,"thrust_clip.js")));global.AssistedSweepLab=require(path.join(root,"diagonal_lab.js"))(THREE,global.SkeletalLab,require(path.join(root,"assistedsweep_clip.js")));global.HalfThrustLab=require(path.join(root,"diagonal_lab.js"))(THREE,global.SkeletalLab,require(path.join(root,"halfthrust_clip.js")));
 global.CinematicLab=require(path.join(root,"cinematic_lab.js"))(THREE,global.Swordplay,global.SkeletalLab,global.InfantryModel,global.HumanoidTarget);
 require("node:vm").runInThisContext(fs.readFileSync(path.join(root,"stronghold.js"),"utf8"),{filename:"stronghold.js"});
 assert.equal(get("fault").hidden,true,get("faultText").textContent);
 assert.equal(typeof global.StrongholdWitness,"function");
 const w=()=>global.StrongholdWitness();
 const tap=(x,y)=>{const c=get("world");c.events.pointerdown({pointerId:1,clientX:x,clientY:y});c.events.pointerup({pointerId:1,clientX:x,clientY:y})};
 let now=1000;function advance(n){for(let i=0;i<n;i++){const f=frames.shift();assert.ok(f);clock=now;f(now);now+=16}}
 return {get,w,tap,advance,lastRender:()=>lastRender,time:()=>clock,sampleAt:(t)=>{clock=t;frames.shift()(t);now=t+16},nav,cleanup:()=>fs.rmSync(dir,{recursive:true,force:true})};
}
const dev=harness(true);
assert.equal(dev.w().buildings.length,7);assert.equal(dev.w().graphics,"Balanced");assert.equal(dev.w().frameTarget,30);dev.get("graphics").onclick();assert.equal(dev.w().frameTarget,60);dev.get("graphics").onclick();assert.equal(dev.w().graphics,"Battery saver");dev.get("graphics").onclick();assert.equal(dev.w().graphics,"Balanced");
assert.equal(dev.get("loading").hidden,true);
assert.equal(dev.get("dev").hidden,false);assert.equal(dev.get("baseActions").hidden,false);
const beforeIdle=renderCount;dev.advance(120);assert.ok(renderCount-beforeIdle<65,"idle render cap");
const barracks=dev.w().buildings.find(b=>b.id==="barracks");
dev.tap(...barracks.screen);
assert.equal(dev.w().selected,"barracks","picking must work after static batching");
assert.ok(dev.w().route>0);
assert.equal(dev.get("baseActions").hidden,false);
const counts=(h,roster,ids)=>{for(const [id,role] of Object.entries(ids))assert.equal(h.get("count-"+id).textContent,String(roster.filter(r=>r===role).length));};
const regular={train:"infantry",trainShield:"shield",trainArcher:"archer",trainCavalry:"cavalry"};
counts(dev,dev.w().state.roster,regular);
dev.get("trainReserve").onclick();counts(dev,dev.w().state.reserve,regular);
dev.get("trainRoyal").onclick();assert.equal(dev.get("royalTraining").hidden,false);
counts(dev,dev.w().state.royal,{trainKnight:"knight",trainWarlord:"warlord",trainExecutioner:"executioner",trainRoyalGuard:"royal_guard"});
dev.get("close").onclick();assert.equal(dev.get("baseActions").hidden,false);assert.equal(dev.get("armyTraining").hidden,true);assert.equal(dev.get("royalTraining").hidden,true);
dev.tap(...barracks.screen);dev.get("trainAssault").onclick();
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
dev.get("quality").onclick();assert.equal(dev.get("quality").textContent,"Shadows: off");
dev.get("perfToggle").onclick();assert.equal(dev.get("perfHud").hidden,false);assert.ok(dev.w().performance.p95>0);
dev.tap(...keep.screen);
dev.get("upgrade").onclick();assert.equal(dev.w().state.levels.keep,2);
dev.tap(...barracks.screen);dev.get("trainArcher").onclick();assert.equal(dev.w().state.troops,8);assert.equal(dev.w().state.roster.at(-1),"archer");
dev.get("collect").onclick();assert.equal(dev.w().state.day,2);
dev.get("raidQuick").onclick();assert.equal(dev.w().raidActive,true);assert.equal(dev.get("baseActions").hidden,true);
assert.equal(dev.get("battle").hidden,false);
const original=dev.w().formation;
assert.equal(dev.w().slots.length,52);assert.equal(dev.get("beginBattle").disabled,true);
dev.get("beginBattle").onclick();assert.equal(dev.w().state.raid.stage,"deploy");
const slot=dev.w().slots.find(s=>s.slot[0]===5&&s.slot[1]===0);
dev.get("deploy-archer").onclick();const archerIndex=original.findIndex(u=>u[0]==="archer");dev.tap(...slot.screen);assert.deepEqual(dev.w().formation[archerIndex].slice(1),[5,0]);assert.equal(dev.w().reserveCounts.archer,original.filter(u=>u[0]==="archer").length-1);assert.equal(dev.w().wallArchers,1);assert.deepEqual(dev.w().unitPositions.filter(u=>u.role==="archer"&&u.xyz[1]>5).map(u=>u.xyz),[[-4.8,BattleMotion.TOWER_Y,-12]]);
assert.equal(dev.w().slots.filter(q=>q.selected).length,1);assert.equal(dev.w().slots.find(q=>q.selected).color,0x8ffff0);assert.equal(dev.w().slots.find(q=>q.selected).opacity,1);
assert.equal(dev.w().formation[0][0],original[0][0]);assert.equal(dev.get("archer").onclick,undefined);
dev.get("autoDeploy").onclick();assert.equal(dev.get("beginBattle").disabled,false);
const full=dev.w().formation;assert.equal(new Set(full.map(u=>u.slice(1).join(","))).size,full.length);
const occupied=dev.w().slots.find(s=>s.slot.join(",")===full[0].slice(1).join(","));
const empty=dev.w().slots.find(s=>s.slot[0]===5&&s.slot[1]===2);
dev.tap(...occupied.screen);dev.tap(...empty.screen);assert.deepEqual(dev.w().formation[0].slice(1),[5,2]);
dev.get("clearDeploy").onclick();assert(dev.w().formation.every(u=>u[1]===-1));assert.equal(dev.w().slots.filter(q=>q.selected).length,0);
dev.get("autoDeploy").onclick();
const replayEpoch=dev.time();dev.get("beginBattle").onclick();assert.equal(dev.w().state.raid.stage,"active");
assert.equal(dev.get("skipBattle").hidden,false);assert.equal(dev.w().highlightsEnabled,true);dev.get("combatCamera").onclick();assert.equal(dev.w().highlightsEnabled,false);dev.get("combatCamera").onclick();assert.equal(dev.w().highlightsEnabled,true);
const report=dev.w().state.raid.report;assert.equal(dev.w().roundMs,850);
dev.advance(160);assert.equal(dev.w().replayDone,false);
let samples=0,maxError=0,shieldContacts=0,parries=0;
for(let i=0;i<report.frames.length-1;i++){
 dev.sampleAt(replayEpoch+(i+.62)*850);
 for(const h of dev.w().contactWitness){samples++;shieldContacts+=Number(h.guarded);parries+=Number(h.parry);maxError=Math.max(maxError,h.error)}
}
console.log("BLADE_CONTACT",samples,maxError,"SHIELD_CONTACTS",shieldContacts,"PARRIES",parries);
assert.ok(samples>0);assert.ok(shieldContacts>0);assert.ok(maxError<.10,"contact error "+maxError);
dev.sampleAt(replayEpoch+dev.w().siegeDuration+1);assert.equal(dev.w().replayDone,true);
assert.equal(dev.get("fault").hidden,true);
dev.get("returnBase").onclick();assert.equal(dev.w().raidActive,false);
assert.equal(dev.w().state.victories,report.outcome==="victory"?1:0);
assert.equal(dev.w().state.levels.keep,2);assert.equal(dev.w().state.troops,report.survivors);
if(report.survivors>=3){dev.get("raidQuick").onclick();assert.equal(dev.w().state.raid.stage,"deploy");dev.get("retreat").onclick();assert.equal(dev.w().raidActive,false)}
assert.deepEqual(dev.nav,[]);
const hungry=harness(true,undefined,undefined,false,true);
hungry.tap(...hungry.w().buildings.find(b=>b.id==="barracks").screen);
assert.equal(hungry.get("train").disabled,true);assert.match(hungry.get("trainingStatus").textContent,/Need 3 food/);
hungry.get("trainReserve").onclick();assert.equal(hungry.get("train").disabled,true);
hungry.get("trainRoyal").onclick();assert.match(hungry.get("trainingStatus").textContent,/formation is full/);
hungry.get("close").onclick();assert.equal(hungry.get("baseActions").hidden,false);
assert.match(hungry.get("raidQuick").textContent,/Raid.*need 5 food/);
hungry.get("raidQuick").onclick();assert.equal(hungry.w().raidActive,false);
hungry.get("collect").onclick();assert.equal(hungry.w().state.food,8);
hungry.tap(...hungry.w().buildings.find(b=>b.id==="barracks").screen);
hungry.get("trainReserve").onclick();assert.equal(hungry.get("train").disabled,false);
hungry.get("train").onclick();counts(hungry,hungry.w().state.reserve,regular);assert.equal(hungry.w().state.reserve.length,17);assert.equal(hungry.w().state.troops,10);
hungry.get("raidQuick").onclick();assert.equal(hungry.w().raidActive,true);assert.equal(hungry.get("baseActions").hidden,true);
hungry.get("retreat").onclick();assert.equal(hungry.get("baseActions").hidden,false);assert.equal(hungry.w().state.food,5);
hungry.cleanup();console.log("ZERO_FOOD_UI_RECOVERY=PASS collect, reserve recruit, raid, cancel and restore controls");
const rest=harness(false,2);assert.equal(rest.get("dev").hidden,true);
assert.equal(rest.get("raidQuick").textContent,"⚔ Raid · recruit 1");rest.get("raidQuick").onclick();assert.equal(rest.w().selected,"barracks");rest.get("train").onclick();assert.equal(rest.w().state.troops,3);rest.get("raidQuick").onclick();assert.equal(rest.w().raidActive,true);rest.get("retreat").onclick();assert.equal(rest.w().raidActive,false);
const large=harness(true,32,undefined,true);large.get("raidQuick").onclick();large.get("autoDeploy").onclick();assert.equal(new Set(large.w().formation.map(u=>u.slice(1).join(","))).size,32);const epoch=large.time();large.get("beginBattle").onclick();const largeReport=large.w().state.raid.report;assert.equal(large.w().roundMs,850);
const hl=large.w().highlights;
assert.ok(hl.length>0&&hl.length<=3);
for(const event of hl){assert.ok(largeReport.frames[event.k+1][1].some(h=>h[0]===event.a&&h[1]===event.b));assert.ok(["parry","bash","finish"].includes(event.kind));}
for(let i=1;i<hl.length;i++)assert.ok(hl[i].start>=hl[i-1].end+8000);
large.sampleAt(epoch+hl[0].center);assert.equal(large.w().cinematic,true);assert.ok(large.w().zoom>2);assert.equal(large.w().focusRings,2);assert.equal(large.w().highlightUsed,1);
large.get("zoomOut").onclick();assert.equal(large.w().cinematic,false);assert.equal(large.w().highlightsEnabled,true);
if(hl[1]){large.sampleAt(epoch+hl[1].center);assert.equal(large.w().cinematic,true);assert.equal(large.w().highlightUsed,2);}
large.sampleAt(epoch+hl[0].end+100);assert.equal(large.w().cinematic,false);assert.equal(large.w().focusRings,0);
assert.equal(large.w().wallArchers,2);
assert.deepEqual(large.w().unitPositions.filter(u=>u.role==="archer"&&u.xyz[1]>5).map(u=>u.xyz),[[-4.8,BattleMotion.TOWER_Y,-12],[4.8,BattleMotion.TOWER_Y,-12]]);
let largeSamples=0,largeMax=0,bindCount=0,bindMax=0;
for(let i=0;i<largeReport.frames.length-1;i++){large.sampleAt(epoch+(i+.27)*850);for(const h of large.w().contactWitness.filter(h=>h.bind)){bindCount++;bindMax=Math.max(bindMax,h.bindError)}
 large.sampleAt(epoch+(i+.62)*850);for(const h of large.w().contactWitness){largeSamples++;largeMax=Math.max(largeMax,h.error)}}
console.log("LARGE_BLADE_CONTACT",largeSamples,largeMax);
console.log("EARLY_BIND",bindCount,bindMax);assert.ok(bindCount>0);assert.ok(bindMax<.10);assert.ok(largeSamples>0);assert.ok(largeMax<.10,"large battle contact error "+largeMax);
const tl=SiegeScene.timeline(largeReport,850,.62);assert(tl.hit<=tl.fieldEnd);assert(tl.open<=tl.fieldEnd);large.sampleAt(epoch+tl.open+1350);assert.equal(large.w().siegeState.opening,1);assert.equal(large.w().replayDone,false);
assert.ok(new Set(large.w().casualtyKinds.filter(Boolean)).size>=2);
 const headCount=large.w().visibleDetachedHeads;assert.equal(headCount,large.w().casualtyKinds.filter(k=>k==="execution").length);
 large.get("effects").onclick();large.sampleAt(epoch+tl.fieldEnd-1);assert.equal(large.w().visibleDetachedHeads,0);assert.equal(large.w().stainCount,0);assert.ok(large.w().bladeLevels.every(n=>n===0));
 large.get("effects").onclick();large.sampleAt(epoch+tl.fieldEnd-1);assert.equal(large.w().visibleDetachedHeads,headCount);assert.ok(large.w().stainCount>0);assert.ok(large.w().bladeLevels.some(n=>n>0));
 console.log("CASUALTY_VARIANTS",new Set(large.w().casualtyKinds.filter(Boolean)).size,"DETACHED_HEADS",headCount);
 assert.equal(largeReport.outcome,"victory");assert.equal(largeReport.enemies,0);
large.sampleAt(epoch+tl.rushStart+2400);assert.equal(large.w().siegeState.phase,"rush");assert.ok(large.w().droppedWeapons>0);assert.equal(large.w().ramPosition[0],0);assert.equal(large.w().replayDone,false);
const ew=large.w().entryWitness;
const assaultEnd=Math.max(2500,...ew.filter(e=>e.kind==="assault").map(e=>e.gateAt+500));
const reserveEnd=Math.max(assaultEnd,...ew.filter(e=>e.kind==="reserve"||e.kind==="retired").map(e=>e.gateAt+400));
assert.ok(reserveEnd>assaultEnd);
large.sampleAt(epoch+tl.rushStart+(assaultEnd+reserveEnd)/2);assert.equal(large.w().victoryCameraStage,"reserve");
large.sampleAt(epoch+tl.rushStart+reserveEnd+100);assert.equal(large.w().victoryCameraStage,"royal");
large.get("skipBattle").onclick();assert.equal(large.w().siegeState.opening,1);assert.equal(large.w().siegeState.rush,1);large.get("returnBase").onclick();assert.equal(large.w().raidActive,false);
large.cleanup();
const waves=harness(true,5,undefined,true);
waves.get("raidQuick").onclick();assert.equal(waves.w().inactiveCounts.reserve,32);assert.equal(waves.w().inactiveCounts.royal,3);
// Explicit formation coordinates from Python fixture, through the actual tile-picking UI.
const waveStart=waves.w().formation;
for(let i=0;i<waveStart.length;i++){waves.get("deploy-"+waveStart[i][0]).onclick();const tile=waves.w().slots.find(q=>q.slot[0]===i+2&&q.slot[1]===0);waves.tap(...tile.screen);}
assert.equal(waves.get("beginBattle").disabled,false);waves.get("beginBattle").onclick();
const wave1=waves.w().state.raid.report;assert.equal(wave1.outcome,"defeat");
waves.get("skipBattle").onclick();assert.equal(waves.get("reinforce").hidden,false);
const wave2epoch=waves.time();waves.get("reinforce").onclick();
const wave2=waves.w().state.raid.report;
assert.equal(wave2.outcome,"victory");assert.deepEqual(wave2.ram[0],wave1.ram.at(-1));
assert.deepEqual(wave2.frames[0][0].slice(wave2.deployed),wave1.frames.at(-1)[0].slice(5));
assert.equal(waves.get("reinforce").hidden,true);
assert.equal(waves.w().inactiveCounts.fallen,5-wave1.survivors);assert.equal(waves.w().priorStainCount,5-wave1.survivors);assert.equal(waves.w().inactiveCounts.retired,0);
assert.equal(waves.w().inactiveCounts.reserve,0);
assert.ok(waves.w().reinforceLeadIn>=5600);assert.ok(waves.w().highlightUsed<=3);
const staged=waves.w().unitPositions.slice(0,32);
assert.ok(staged.every(u=>u.xyz[2]>=15));
waves.sampleAt(wave2epoch+waves.w().reinforceLeadIn-2800);
assert.ok(waves.w().unitPositions.slice(0,32).some((u,i)=>u.xyz[2]<staged[i].xyz[2]-1));
assert.match(waves.get("objective").textContent,/Reserve advancing/);
assert.equal(waves.w().state.raid.report.frames[0][0].slice(wave2.deployed).length,wave1.enemy_count);
assert.ok(waves.w().armyPresentation.batches>0);
assert.ok(waves.w().armyPresentation.parts>waves.w().armyPresentation.batches*4);
assert.ok(waves.w().armyPresentation.rigs.filter(r=>r.visible).length>=3);
waves.get("skipBattle").onclick();assert.equal(waves.w().siegeState.rush,1);assert.equal(waves.get("reinforce").hidden,true);
assert.equal(waves.w().visibleCombatActors,wave2.units.length-wave2.survivors);
assert.match(waves.get("tell").textContent,new RegExp(wave2.survivors+" survived"));
waves.get("returnBase").onclick();assert.equal(waves.w().raidActive,false);
assert.equal(waves.w().state.royal.length,2);assert.equal(waves.w().state.victories,1);
waves.cleanup();
console.log("RESERVE_SCENE=PASS actual tile setup, loss choice, carried state, full entry and reward");
const order=harness(true,32,undefined,true);
order.get("raidQuick").onclick();order.get("autoDeploy").onclick();const orderEpoch=order.time();
order.get("beginBattle").onclick();const predicted=order.w().state.raid.report;
assert.equal(order.w().state.troops,32);assert.equal(order.w().state.raid.stage,"active");
order.sampleAt(orderEpoch+5*850);assert.equal(order.get("withdrawAssault").hidden,false);
order.get("withdrawAssault").onclick();const ordered=order.w().state.raid.report;
assert.equal(ordered.reason,"ordered");assert.equal(ordered.withdraw_at,5);
assert.deepEqual(ordered.frames.slice(0,6),predicted.frames.slice(0,6));
assert.equal(order.get("withdrawAssault").hidden,true);assert.equal(order.w().replayDone,false);
const retreatEpoch=order.time()-5*850;
order.sampleAt(retreatEpoch+6*850+400);assert.match(order.get("objective").textContent,/Withdrawal/);
order.get("skipBattle").onclick();assert.equal(order.get("reinforce").hidden,false);
const rallyStart=order.time(),rallyEnd=ordered.frames.at(-1)[0],living=rallyEnd.slice(0,ordered.deployed).map((u,i)=>[u,i]).filter(([u])=>u[2]>0);
assert(living.length>0);
order.sampleAt(rallyStart+15000);
for(let rank=0;rank<living.length;rank++){const i=living[rank][1],goal=ArmyView.rallySlot(32,rank),pos=order.w().unitPositions[i].xyz;assert(Math.hypot(pos[0]-goal[0],pos[2]-goal[1])<.001,"survivor must rally before reserve choice");}
assert.deepEqual(order.w().state.raid.report,ordered);
order.get("reinforce").onclick();const reserveOrder=order.w().state.raid.report;
assert.deepEqual(reserveOrder.frames[0][0].slice(reserveOrder.deployed),ordered.frames.at(-1)[0].slice(32));
assert.deepEqual(reserveOrder.ram[0],ordered.ram.at(-1));
assert.equal(reserveOrder.deployed,32+ordered.survivors);
assert.equal(order.w().inactiveCounts.retired,0);
assert.deepEqual(reserveOrder.frames[0][0].slice(32,reserveOrder.deployed).map(u=>u[2]),living.map(([u])=>u[2]));
assert.equal(order.get("withdrawAssault").hidden,true);
order.sampleAt(order.time()+order.w().reinforceLeadIn+850);assert.equal(order.get("withdrawAssault").hidden,false);
order.get("withdrawAssault").onclick();order.get("skipBattle").onclick();assert.equal(order.get("reinforce").hidden,true);
order.get("returnBase").onclick();assert.equal(order.w().raidActive,false);order.cleanup();
console.log("BUILD17_WITHDRAWAL_UI=PASS live decision, exact prefix, retreat animation, reserve continuity and second retreat");
const v4=harness(true,undefined,path.join(__dirname,"build11_battle_report.json"));
const v4epoch=v4.time(),v4report=v4.w().state.raid.report;v4.sampleAt(v4epoch+(v4report.frames.length-1)*850-1);
assert.ok(v4.w().visibleDetachedHeads>0);
v4.get("effects").onclick();v4.sampleAt(v4.time()+1);assert.equal(v4.w().visibleDetachedHeads,0);
v4.get("skipBattle").onclick();v4.get("returnBase").onclick();v4.cleanup();
const legacy=harness(true,undefined,path.join(__dirname,"build10_battle_report.json"));
assert.equal(legacy.w().roundMs,1100);assert.equal(legacy.w().state.raid.report.rules,"siege_v3");
legacy.get("skipBattle").onclick();assert.equal(legacy.w().replayDone,true);
legacy.get("returnBase").onclick();assert.equal(legacy.w().state.raid,null);
legacy.cleanup();
assert.ok(renderCount>800);
dev.cleanup();rest.cleanup();
console.log("WORLD_SCENE_LOGIC=PASS (real scene graph, picking, movement, Python-backed progression and raid; mocked renderer)");

const lab=harness(true);const saved=lab.w().state;lab.get("openLab").onclick();assert.ok(lab.w().lab);lab.sampleAt(lab.time()+100);lab.get("labHalf").onclick();lab.get("lab-bash").onclick();lab.sampleAt(lab.time()+100);assert.equal(lab.w().lab.mode,"bash");assert.equal(lab.w().lab.rate,.5);lab.get("labPause").onclick();const phase=lab.w().lab.phase;lab.sampleAt(lab.time()+100);assert.equal(lab.w().lab.phase,phase);lab.get("labAngle").onclick();assert.ok(lab.w().lab.angle>0);lab.get("labNext").onclick();assert.ok(lab.w().lab.phase>phase);assert.equal(lab.w().lab.paused,true);lab.get("labPrev").onclick();assert.ok(Math.abs(lab.w().lab.phase-phase)<1e-8);lab.get("labSeek").value="620";lab.get("labSeek").oninput();assert.equal(lab.w().lab.phase,.62);lab.get("labDebug").onclick();assert.equal(lab.w().lab.debug,true);lab.get("labLoop").onclick();assert.equal(lab.w().lab.loop,true);lab.get("labHide").onclick();assert.equal(lab.get("labPanel").hidden,true);assert.equal(lab.get("labRestore").hidden,false);lab.get("labRestore").onclick();assert.equal(lab.get("labPanel").hidden,false);lab.get("zoomIn").onclick();assert.ok(lab.w().lab.zoom>1);const beforeOrbit=lab.w().lab.angle,worldFocus=lab.w().focus;lab.get("world").events.pointerdown({pointerId:5,clientX:200,clientY:200});lab.get("world").events.pointermove({pointerId:5,clientX:230,clientY:215});lab.get("world").events.pointerup({pointerId:5,clientX:230,clientY:215});assert.notEqual(lab.w().lab.angle,beforeOrbit);assert.deepEqual(lab.w().focus,worldFocus);for(const mode of ["parry","shield","bash","finish","slash","overhead","thrust"]){lab.get("lab-"+mode).onclick();assert.equal(lab.w().lab.mode,mode);assert.equal(lab.w().lab.phase,0)}lab.get("labLoop").onclick();lab.get("labSeek").value="1000";lab.get("labSeek").oninput();lab.sampleAt(lab.time()+200);assert.equal(lab.w().lab.phase,1);lab.get("labReplay").onclick();assert.equal(lab.w().lab.phase,0);assert.equal(lab.w().lab.paused,false);lab.get("labClose").onclick();assert.equal(lab.w().lab,null);assert.deepEqual(lab.w().state,saved);lab.cleanup();console.log("COMBAT_LAB=PASS isolated state, mode, pause, speed, camera and exit");

const skeletal=harness(true),savedSkeletal=skeletal.w().state;
skeletal.get("worldHeader").hidden=false;skeletal.get("objective").hidden=false;
skeletal.get("openSkeletal").onclick();assert.equal(skeletal.w().lab.skeletal,true);
assert.equal(skeletal.w().lab.mode,"rest");assert.equal(skeletal.w().lab.model,"infantry");assert.equal(skeletal.get("worldHeader").hidden,true);assert.equal(skeletal.get("objective").hidden,true);assert.equal(skeletal.w().lab.loop,true);
skeletal.sampleAt(skeletal.time()+16);skeletal.sampleAt(skeletal.time()+34);assert.ok(skeletal.w().lab.phase>0);
skeletal.get("lab-step").onclick();assert.equal(skeletal.w().lab.mode,"step");assert.equal(skeletal.w().lab.loop,false);assert.equal(skeletal.get("labLoop").disabled,true);skeletal.get("labLoop").onclick();assert.equal(skeletal.w().lab.loop,false);
skeletal.get("labSeek").value="500";skeletal.get("labSeek").oninput();assert.equal(skeletal.w().lab.phase,.5);
skeletal.get("labNext").onclick();assert.ok(skeletal.w().lab.phase>.5);skeletal.get("labPrev").onclick();assert.ok(Math.abs(skeletal.w().lab.phase-.5)<1e-8);
assert.equal(skeletal.get("labComparison").hidden,true);assert.equal(skeletal.get("labCompare")["aria-expanded"],"false");skeletal.get("labCompare").onclick();assert.equal(skeletal.get("labComparison").hidden,false);assert.equal(skeletal.get("labCompare")["aria-expanded"],"true");
skeletal.get("lab-skeletalSlash").onclick();assert.equal(skeletal.w().lab.mode,"slash");
skeletal.get("labSeek").value="500";skeletal.get("labSeek").oninput();skeletal.sampleAt(skeletal.time()+34);assert.equal(skeletal.w().lab.event,"target window");
// Check the actual scene camera at normal zoom, default orbit and all baked slash phases.
for(let i=0;i<=40;i++){
 skeletal.get("labSeek").value=String(Math.round(1000*i/40));skeletal.get("labSeek").oninput();skeletal.sampleAt(skeletal.time()+16);
 const {scene,camera}=skeletal.lastRender();
 const sword=scene.getObjectByName("handR").children.find(x=>x.isGroup);
 const tip=sword.localToWorld(new THREE.Vector3(0,.93,0)).project(camera);
 assert.ok(Math.abs(tip.x)<1&&Math.abs(tip.y)<1,"default slash framing: sword tip in view");
}
skeletal.get("labSeek").value="500";skeletal.get("labSeek").oninput();skeletal.sampleAt(skeletal.time()+16);
const before=skeletal.w().lab;skeletal.get("labModel").onclick();assert.equal(skeletal.w().lab.model,"legacy");assert.equal(skeletal.w().lab.phase,before.phase);assert.equal(skeletal.w().lab.paused,before.paused);
skeletal.get("labModel").onclick();assert.equal(skeletal.w().lab.model,"infantry");assert.equal(skeletal.w().lab.phase,before.phase);
skeletal.get("labCompare").onclick();assert.equal(skeletal.get("labComparison").hidden,true);assert.equal(skeletal.get("labCompare")["aria-expanded"],"false");assert.equal(skeletal.w().lab.mode,"diagonal");assert.equal(skeletal.w().lab.impact,"solid");assert.equal(skeletal.get("labModel").disabled,true);
const d=global.DiagonalLab,holdPhase=(d.clip.blocked.stop*d.clip.duration*1000+25)/d.duration("solid");
skeletal.get("labSeek").value=String(Math.round(holdPhase*1000));skeletal.get("labSeek").oninput();skeletal.sampleAt(skeletal.time()+34);assert.equal(skeletal.w().lab.event,"impact hold");
skeletal.get("labImpact").onclick();assert.equal(skeletal.w().lab.impact,"cut");assert.equal(skeletal.w().lab.phase,0);
const cutPhase=(d.clip.contact[0]*d.clip.duration*1000+25)/d.duration("cut");
skeletal.get("labSeek").value=String(Math.round(cutPhase*1000));skeletal.get("labSeek").oninput();skeletal.sampleAt(skeletal.time()+34);assert.equal(skeletal.w().lab.event,"impact hold");
skeletal.get("labImpact").onclick();assert.equal(skeletal.w().lab.impact,"off");
skeletal.get("labImpact").onclick();assert.equal(skeletal.w().lab.impact,"solid");
for(const [id,mode] of [["lab-twohand","twohand"],["lab-skeletalOverhead","overhead"],["lab-skeletalThrust","thrust"],["lab-halfthrust","halfthrust"],["lab-assistedsweep","assistedsweep"]]){
skeletal.get(id).onclick();assert.equal(skeletal.w().lab.mode,mode);assert.equal(skeletal.get("labModel").disabled,true);
for(const impact of ["solid","cut","off"]){
 assert.equal(skeletal.w().lab.impact,impact);assert.equal(skeletal.get("labImpact").textContent,"Impact: "+(["thrust","halfthrust"].includes(mode)&&impact==="cut"?"yield":impact));
 for(let i=0;i<=40;i++){
  skeletal.get("labSeek").value=String(Math.round(i*25));skeletal.get("labSeek").oninput();skeletal.sampleAt(skeletal.time()+16);
  const {scene,camera}=skeletal.lastRender(),visible=[];
  scene.traverse(o=>{if(o.name==="handR"&&o.children.some(c=>c.isGroup)){let a=o;while(a&&a.visible)a=a.parent;if(!a)visible.push(o);}});
  assert.equal(visible.length,1,"one active sword rig");
  const targets=scene.children.filter(o=>o.visible&&["Diagonal solid practice target","Diagonal breakaway practice target"].includes(o.name));
  assert.equal(targets.length,impact==="off"?0:1,mode+" only one active target");
  const sword=visible[0].children.find(c=>c.isGroup),tip=sword.localToWorld(new THREE.Vector3(0,.93,0)).project(camera);
  assert.ok(Math.abs(tip.x)<1&&Math.abs(tip.y)<1,mode+" tip framed");
 }
 skeletal.get("labImpact").onclick();
}
}
skeletal.get("lab-diagonal").onclick();assert.equal(skeletal.w().lab.mode,"diagonal");
skeletal.get("labTarget").onclick();assert.equal(skeletal.w().lab.target,"human");assert.equal(skeletal.get("labImpact").textContent,"Impact: armor");
for(const [id,mode] of [["lab-diagonal","diagonal"],["lab-twohand","twohand"],["lab-skeletalOverhead","overhead"],["lab-skeletalThrust","thrust"],["lab-halfthrust","halfthrust"],["lab-assistedsweep","assistedsweep"]]){
 skeletal.get(id).onclick();let hit=false;
 for(let i=0;i<=50;i++){skeletal.get("labSeek").value=String(i*20);skeletal.get("labSeek").oninput();skeletal.sampleAt(skeletal.time()+16);
  const {scene}=skeletal.lastRender(),target=scene.getObjectByName("Armored practice opponent");
  assert.ok(target.visible);assert.ok(!scene.children.some(o=>o.visible&&o.name.startsWith("Diagonal ")&&o.name.includes("target")));
  if(skeletal.w().lab.event==="impact hold"){assert.ok(skeletal.w().lab.region);hit=true;}
 }
 assert.ok(hit,mode+" humanoid hit");
}
for(const [label,outcome] of [["body hit","Wounded"],["severe","Incapacitated"],["fatal","Fatal"]]){
 skeletal.get("labImpact").onclick();assert.equal(skeletal.get("labImpact").textContent,"Impact: "+label);
 skeletal.get("labSeek").value="1000";skeletal.get("labSeek").oninput();skeletal.sampleAt(skeletal.time()+16);
 assert.equal(skeletal.w().lab.outcome,outcome);assert.ok(skeletal.lastRender().scene.getObjectByName("Armored practice opponent").visible);
}
skeletal.get("labImpact").onclick();skeletal.sampleAt(skeletal.time()+34);assert.equal(skeletal.lastRender().scene.getObjectByName("Armored practice opponent").visible,false);
skeletal.get("labImpact").onclick();skeletal.get("labTarget").onclick();assert.equal(skeletal.w().lab.target,"straw");
// New cinematic fixtures: fixed outcome with a separate visible sword, all normal modes isolated.
for(const [id,mode] of [["lab-rest","rest"],["lab-walkCapture","walkCapture"],["lab-sweepFinish","sweepFinish"],["lab-swordThrow","swordThrow"]]){
 skeletal.get(id).onclick();assert.equal(skeletal.w().lab.mode,mode);assert.equal(skeletal.get("labImpact").hidden,true);assert.equal(skeletal.get("labTarget").hidden,true);
 let owners=new Set();
 for(let i=0;i<=80;i++){
  skeletal.get("labSeek").value=String(Math.round(i*1000/80));skeletal.get("labSeek").oninput();skeletal.sampleAt(skeletal.time()+34);
  const {scene,camera}=skeletal.lastRender(),group=scene.getObjectByName("Cinematic animation lab"),sword=scene.getObjectByName("Cinematic sword");
  assert.ok(group.visible);assert.equal(sword.visible,mode!=="walkCapture");assert.equal(skeletal.w().lab.target,null);
  const point=mode==="walkCapture"?scene.getObjectByName("Cinematic knight").getWorldPosition(new THREE.Vector3()):sword.localToWorld(new THREE.Vector3(0,.93,0));const tip=point.project(camera);assert.ok(Math.abs(tip.x)<1&&Math.abs(tip.y)<1,"cinematic framed");
  owners.add(skeletal.w().lab.weaponOwner);
 }
 if(mode==="swordThrow"){assert.deepEqual([...owners],["hand","flight","opponent"]);assert.equal(skeletal.w().lab.outcome,"Fatal");}
 if(mode==="sweepFinish")assert.equal(skeletal.w().lab.outcome,"Fatal");
 assert.deepEqual(skeletal.w().state,savedSkeletal);
}
skeletal.get("lab-idle").onclick();assert.equal(skeletal.get("labModel").disabled,false);assert.equal(skeletal.get("labImpact").hidden,true);
skeletal.get("labDebug").onclick();assert.equal(skeletal.w().lab.debug,true);
skeletal.get("labClose").onclick();assert.equal(skeletal.w().lab,null);assert.equal(skeletal.get("worldHeader").hidden,false);assert.equal(skeletal.get("objective").hidden,false);assert.deepEqual(skeletal.w().state,savedSkeletal);
skeletal.get("openLab").onclick();assert.equal(skeletal.get("labComparison").hidden,true);assert.equal(skeletal.w().lab.skeletal,false);assert.equal(skeletal.w().lab.mode,"parry");
skeletal.get("labClose").onclick();assert.deepEqual(skeletal.w().state,savedSkeletal);skeletal.cleanup();
const notDev=harness(false);notDev.get("openSkeletal").onclick();assert.equal(notDev.w().lab,null);notDev.cleanup();
console.log("SKELETAL_LAB_ISOLATION=PASS controls, seek, debug, legacy reopen, retail denial and campaign state");
