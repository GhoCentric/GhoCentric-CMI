"use strict";
const devAllowed=!!window.RevolutionNative?.developerBuild();
const devPresets=[
 ["fresh","Fresh rebellion"],["loaded","Fully stocked"],["guard_duel","Guard duel"],
 ["camp","Camp phase"],["weak_siege","Weak siege"],["minimum_siege","Minimum siege"],
 ["prepared_siege","Prepared siege"],["instant_king_fight","King fight"],
 ["instant_wounded_king_fight","Wounded king fight"],["brutal_takeover","Brutal takeover"],["honorable_takeover","Honorable takeover"]
];
const limits={gold:["Gold",0,100000],food:["Food",0,100000],followers:["Followers",0,10000],weapons:["Weapon stock + issued",0,10000],armor:["Armor",0,100],actions:["Daily actions",0,999],heat:["Heat",0,10],royal_alert:["Royal alert",0,5],king_control:["King control",0,10],seeds:["Seeds",0,1000],cooking_kits:["Cooking kits",0,1000]};
function renderDeveloper(s){
  $("devTools").hidden=!devAllowed;
  $("devBanner").hidden=s.mode!=="developer";
  $("devResume").hidden=!s.campaign_parked;
  $("devResume").disabled=busy;
}
function field(container,key,label,min,max,value){
  const wrap=document.createElement("label"),span=document.createElement("span"),input=document.createElement("input");
  span.textContent=label;input.type="number";input.inputMode="numeric";input.min=min;input.max=max;input.step=1;input.value=value;input.dataset.key=key;input.dataset.original=String(value);wrap.append(span,input);container.append(wrap);
}
function openDev(){
  if(!devAllowed||busy||!state||state.mode!=="developer")return;
  const s=state;
  $("devStatus").textContent=s.note||"Sandbox only. Your campaign stays separate.";
  $("devFields").replaceChildren();
  Object.entries(limits).forEach(([k,[label,min,max]])=>field($("devFields"),k,label,min,max,s.dev_values[k]));
  $("devWarp").value=s.location;
  const fight=s.guard||s.king;
  const active=fight&&["combat","king_phase_one","king_phase_two","elite_knight"].includes(fight.stage);
  $("devWarpRow").hidden=!!fight||s.phase!=="rebellion";
  $("devCombat").hidden=!active;
  $("devCombatFields").replaceChildren();
  if(active){
    let pre=s.guard?"guard":fight.stage==="elite_knight"?"elite_knight":"king";
    field($("devCombatFields"),"player_health","Your HP",1,fight.player_max_health,fight.player_health);
    field($("devCombatFields"),"enemy_health","Opponent HP",1,fight[pre+"_max_health"],fight[pre+"_health"]);
    if(s.king)field($("devCombatFields"),"castle_timer","Castle exchanges left",1,100,fight.castle_timer);
  }
  $("devApply").disabled=!!s.complete;
  $("devReturn").hidden=!s.campaign_parked;
  $("devPresets").replaceChildren();
  for(const [key,label] of devPresets){let b=document.createElement("button");b.textContent=label;b.onclick=async()=>{$("devPanel").close();await execute("dev:preset",{preset:key});};$("devPresets").append(b)}
  $("devPanel").showModal();
}
async function beginDev(){
  if(!devAllowed||busy)return;
  if(state?.mode==="developer"){openDev();return}
  await execute("dev:open",{preset:"loaded"});
  if(state?.mode==="developer")openDev();
}
async function resumeCampaign(){if(busy)return;if($("devPanel").open)$("devPanel").close();await execute("dev:resume")}
$("devStart").hidden=!devAllowed;
$("devStart").onclick=beginDev;
$("devTools").onclick=beginDev;
$("devClose").onclick=()=>$("devPanel").close();
$("devResume").onclick=resumeCampaign;$("devReturn").onclick=resumeCampaign;
$("devApply").onclick=async()=>{
 const fields={};
 for(const input of $("devPanel").querySelectorAll("input[data-key]")){
   if(input.value===input.dataset.original)continue;
   if(input.value===""||!input.checkValidity()){$("devStatus").textContent="Enter a valid whole number for "+input.dataset.key;return}
   fields[input.dataset.key]=Number(input.value);
 }
 if(!$("devWarpRow").hidden&&$("devWarp").value!==state.location)fields.location=$("devWarp").value;
 if(!Object.keys(fields).length){$("devStatus").textContent="No changes to apply.";return}
 $("devPanel").close();await execute("dev:apply",{fields});if(state?.mode==="developer"&&!state.ok)openDev();
};
