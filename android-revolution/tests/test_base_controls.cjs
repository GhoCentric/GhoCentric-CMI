// Real Chromium layout regression; no network, WebGL, or npm dependency.
const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),cp=require("node:child_process");
const asset=process.argv[2]||path.join(__dirname,"../app/src/main/assets");
const css=fs.readFileSync(path.join(asset,"stronghold.css"),"utf8");
// The previous sibling selector matched descendants of even a hidden selection.
assert.doesNotMatch(css,/\.selection[^{}]*~\s*\.actions\s*\{[^}]*display\s*:\s*none/i,"selection state must not control the global actions");
console.log("BASE_CONTROLS_CSS=PASS no selection-dependent hiding");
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
 $("armyCounts").textContent="Assault 10/32 · Reserve 16/32 · Royal 12/12 · 3 food / 2 arms";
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
 $("baseActions").hidden=false;$("battle").hidden=true;actions("after raid");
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
