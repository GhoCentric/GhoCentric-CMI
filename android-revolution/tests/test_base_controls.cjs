// Real Chromium layout regression; no network, WebGL, or npm dependency.
const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),cp=require("node:child_process");
const asset=process.argv[2]||path.join(__dirname,"../app/src/main/assets");
const css=fs.readFileSync(path.join(asset,"stronghold.css"),"utf8");
// The previous sibling selector matched descendants of even a hidden selection.
assert.doesNotMatch(css,/\.selection[^{}]*~\s*\.actions\s*\{[^}]*display\s*:\s*none/i,"selection state must not control the global actions");
console.log("BASE_CONTROLS_CSS=PASS no selection-dependent hiding");
const markup=fs.readFileSync(path.join(asset,"stronghold.html"),"utf8");
for(const id of ["train","trainShield","trainArcher","trainCavalry","trainKnight","trainWarlord","trainExecutioner","trainRoyalGuard"]){
 const card=markup.match(new RegExp('<button id="'+id+'"[^>]*>(.*?)</button>'))?.[1];
 assert.ok(card&&card.includes('id="count-'+id+'"'),id+" count badge");
 const src=card.match(/<img src="([^"]+)"/)?.[1];assert.ok(src&&fs.existsSync(path.join(asset,src)),id+" portrait");
}
console.log("BUILD18_TRAINING_PORTRAITS=PASS eight buttons with local images and live count targets");
const browsers=["chromium","chromium-browser","google-chrome","google-chrome-stable"];
const browser=browsers.find(b=>cp.spawnSync(b,["--version"],{encoding:"utf8"}).status===0);
if(!browser){
 console.log("BASE_CONTROLS_LAYOUT=DEFERRED_NO_CHROMIUM");process.exit(0);
}
const html=fs.readFileSync(path.join(asset,"stronghold.html"),"utf8").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"").replace(/<link[^>]*stronghold\.css[^>]*>/,'<style>'+css+'</style>');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"rev-layout-"));
try{
 const script=`
<script>
const $=id=>document.getElementById(id);
function check(ok,msg){if(!ok)throw Error(msg)}
try{
 for(const id of ["loading","fault","developer","perfHud"])$(id).hidden=true;
 $("armyCounts").textContent="✿ 3   ⚒ 2";
 $("trainAssault").textContent="Assault 10/32";$("trainReserve").textContent="Reserve 16/32";$("trainRoyal").textContent="Royal 12/12";
 if($("trainingStatus"))$("trainingStatus").textContent="Need 3 food · Collect supplies.";
 $("raidQuick").textContent="⚔ Raid · need 5 food";
 function actions(label){
   for(const id of ["collect","raidQuick"]){
     const el=$(id),r=el.getBoundingClientRect();
     check(r.width>0&&r.height>0,label+" missing "+id);
     check(r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,label+" clipped "+id);
     check(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el,label+" blocked "+id);
   }
   if(!$("selection").hidden){
     const a=$("baseActions").getBoundingClientRect(),s=$("selection").getBoundingClientRect();
     check(a.top>=s.bottom-1||a.left>=s.right-1,label+" panel overlaps actions");
   }
 }
 // Stale training descendants are the exact Build12 failure after closing.
 $("selection").hidden=true;$("armyTraining").hidden=false;$("training").hidden=false;actions("closed stale regular");
 $("selection").hidden=false;actions("assault");
 $("training").hidden=true;$("royalTraining").hidden=false;actions("royal");
 $("selection").hidden=true;actions("closed stale royal");
 $("selection").hidden=false;$("armyTraining").hidden=true;actions("keep");
 $("selection").hidden=true;$("baseActions").hidden=true;$("battle").hidden=false;
 check($("baseActions").getBoundingClientRect().height===0,"actions visible in raid");
 const panel=$("battle").getBoundingClientRect();
 check(panel.left>=0&&panel.right<=innerWidth&&panel.top>=0,"deployment clipping");
 check(panel.height<innerHeight*.35,"deployment panel too large");
 for(const id of ["deploy-infantry","deploy-archer","deploy-shield","deploy-cavalry","beginBattle","retreat"]){
   const r=$(id).getBoundingClientRect();check(r.width>0&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,"deployment action clipped "+id);
 }
 $("formationTools").hidden=true;$("beginBattle").hidden=true;$("retreat").hidden=true;
 for(const id of ["effects","combatCamera","withdrawAssault","skipBattle"])$(id).hidden=false;
 check($("battle").getBoundingClientRect().height<innerHeight*.25,"combat toolbar too large");

 $("baseActions").hidden=false;$("battle").hidden=true;actions("after raid");
 $("baseActions").hidden=true;$("labPanel").hidden=false;
 const lab=$("labPanel").getBoundingClientRect();check(lab.left>=0&&lab.right<=innerWidth&&lab.top>=0&&lab.bottom<=innerHeight,"lab panel clipped");
 for(const id of ["lab-parry","lab-shield","lab-bash","lab-finish","lab-slash","lab-overhead","lab-thrust","labSeek","labPrev","labNext","labLoop","labDebug","labHide","labQuarter","labHalf","labFull","labPause","labReplay","labAngle","labClose"]){
   const el=$(id),r=el.getBoundingClientRect();check(r.width>0&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,"lab control clipped "+id);
   check(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el,"lab control blocked "+id);
 }
 $("labLegacyModes").hidden=true;$("labSkeletalModes").hidden=false;$("labImpact").hidden=false;$("labTarget").hidden=false;
 for(const id of ["lab-rest","lab-idle","lab-walkCapture","lab-step","lab-diagonal","lab-twohand","lab-skeletalOverhead","lab-skeletalThrust","lab-sweepFinish","lab-swordThrow","labImpact","labTarget","labModel","labCompare","labSeek","labPrev","labNext","labPause","labClose","labHide"]){
   const el=$(id),r=el.getBoundingClientRect();check(r.width>0&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,"skeletal control clipped "+id);
   check(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el,"skeletal control blocked "+id);
 }
 check($("labLegacyModes").getBoundingClientRect().height===0,"legacy controls visible in Animation Lab");
 check($("labComparison").getBoundingClientRect().height===0,"previous cut must be collapsed by default");
 $("labComparison").hidden=false;
 const old=$("lab-skeletalSlash").getBoundingClientRect(),expanded=$("labPanel").getBoundingClientRect();
 check(old.width>0&&old.left>=0&&old.right<=innerWidth&&old.top>=0&&old.bottom<=innerHeight,"comparison clipped");
 check(document.elementFromPoint(old.x+old.width/2,old.y+old.height/2)===$("lab-skeletalSlash"),"comparison blocked");
 check(expanded.top>=0&&expanded.bottom<=innerHeight,"expanded lab panel clipped");
 document.body.dataset.test="PASS";
}catch(e){document.body.dataset.test="FAIL: "+e.message;}
</script>`;
 const file=path.join(dir,"layout.html");fs.writeFileSync(file,html.replace("</body>",script+"</body>"));
 for(const [w,h] of [[864,480],[760,430],[640,380]]){
   const r=cp.spawnSync(browser,["--headless","--no-sandbox","--disable-gpu","--disable-dev-shm-usage","--disable-background-networking","--window-size="+w+","+h,"--dump-dom","file://"+file],{encoding:"utf8",timeout:30000,maxBuffer:1024*1024});
   assert.equal(r.status,0,r.stderr.slice(-1500));
   const result=r.stdout.match(/data-test="([^"]*)"/)?.[1];
   assert.equal(result,"PASS",w+"x"+h+" "+result);
 }
 console.log("BASE_CONTROLS_LAYOUT=PASS real Chromium, 3 screen sizes, stale descendants, selections and raid return");
}finally{fs.rmSync(dir,{recursive:true,force:true});}
