"use strict";
// Presentation only: animation never advances a turn or decides damage.
let travelMotion=null, duelMotion=null, siegeIntro=0, worldEffect=null, dayFade=0, lastBattle=null;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const ease=v=>v*v*(3-2*v);
function onVisualOutcome(action, previous, next){
  const now=performance.now();
  if(action==="start"){travelMotion=null;duelMotion=null;siegeIntro=0;worldEffect=null;dayFade=0;lastBattle=null;return}
  if(action==="rehearsal" || (action==="siege" && next.ok && next.king)){
    siegeIntro=reduced?0:now;travelMotion=null;duelMotion=null;lastBattle=next.king;return
  }
  if(!previous||!next.ok)return;
  if(action.startsWith("travel:") && previous.location!==next.location){
    const order=Object.keys(points), a=order.indexOf(previous.location), d=order.indexOf(next.location), route=[...pos];
    for(let i=a+Math.sign(d-a);i!==d+Math.sign(d-a);i+=Math.sign(d-a))route.push([...points[order[i]]]);
    const segments=[];let all=0;for(let i=1;i<route.length;i++){const len=Math.hypot(route[i][0]-route[i-1][0],route[i][1]-route[i-1][1]);segments.push({a:route[i-1],b:route[i],len});all+=len}
    travelMotion={segments,len:all,start:now,duration:Math.min(1800,Math.max(420,all*6))};
  }
  if(/^(guard:|king:|down:|fate:|retreat)/.test(action)){
    const old=previous.guard||previous.king,current=next.guard||next.king||old;
    if(old){
      let enemyKey=old.stage==="elite_knight"?"elite_knight_health":old.guard_health!=null?"guard_health":"king_health";
      const playerLoss=Math.max(0,(old.player_health||0)-(current?.player_health??old.player_health));
      const enemyLoss=Math.max(0,(old[enemyKey]||0)-(current?.[enemyKey]??old[enemyKey]));
      duelMotion={start:now,move:action.split(":")[1]||action,playerLoss,enemyLoss,old,current};
      lastBattle=current;
    }
  } else if(next.guard||next.king) lastBattle=next.guard||next.king;
  if(action==="day")dayFade=now;
  if(!next.guard&&!next.king&&!next.complete){
    lastBattle=null;
    const changes=[["gold","G"],["food","food"],["followers","rebel"],["weapons","arms"]].map(([k,label])=>({d:next[k]-previous[k],label})).filter(v=>v.d>0);
    if(changes.length)worldEffect={start:now,changes};
  }
}
function movingPosition(t){
  if(!travelMotion||reduced){pos=[...target];travelMotion=null;return false}
  let p=clamp((t-travelMotion.start)/travelMotion.duration,0,1), dist=ease(p)*travelMotion.len;
  for(const s of travelMotion.segments){if(dist<=s.len){const f=s.len?dist/s.len:1;pos=[s.a[0]+(s.b[0]-s.a[0])*f,s.a[1]+(s.b[1]-s.a[1])*f];break}dist-=s.len}
  if(p>=1){pos=[...target];travelMotion=null;return false}return true;
}
function walker(c,x,y,t,color,walking=true,dir=1,scale=1){
  const stride=walking?Math.floor(Math.sin(t/85)*2)*scale:0;
  rect(c,x-4*scale,y+4*scale,9*scale,2*scale,"#17271da0");
  rect(c,x-2*scale,y-8*scale,4*scale,4*scale,"#e7b783");
  rect(c,x-3*scale,y-9*scale,6*scale,2*scale,"#44372a");
  rect(c,x-3*scale,y-4*scale,6*scale,6*scale,color);
  rect(c,x+dir*3*scale,y-3*scale,scale,4*scale,"#dba981");
  rect(c,x-2*scale,y+scale,2*scale,3*scale+stride,"#322c29");
  rect(c,x+scale,y+scale,2*scale,3*scale-stride,"#322c29");
}
function ember(c,x,y,t,i,spread=12){
  const age=(t/18+i*21)%70;rect(c,x+Math.sin(i*8+age/11)*spread*(age/70),y-age,1+(i%2),2,["#ffcc71","#ff8c40","#df5936"][i%3]);
}
function drawFlame(c,x,y,t,size=1){
  let h=12+Math.sin(t/120+x)*3;
  poly(c,[[x-7*size,y],[x-5*size,y-7*size],[x-2*size,y-5*size],[x+1*size,y-h*size],[x+4*size,y-6*size],[x+7*size,y-9*size],[x+8*size,y]],"#d65e32");
  poly(c,[[x-4*size,y],[x-1*size,y-7*size],[x+2*size,y-3*size],[x+4*size,y-8*size],[x+5*size,y]],"#f6b857");
  rect(c,x-2*size,y-3*size,4*size,3*size,"#fff1a0");
}
function drawWorld(t){
  const clock=t; if(reduced)t=0;
  const c=$("map").getContext("2d");
  const active=state?.guard||state?.king;
  if(siegeIntro&&clock-siegeIntro<1900&&!reduced){drawBreach(c,t);return}
  if(active||(state?.complete&&lastBattle)){drawArena(c,t,active||lastBattle);return}
  c.drawImage(bg,0,0);
  // River highlights move downstream, confined to the existing river.
  for(let i=0;i<11;i++){
    let f=((t/16000+i/11)%1)*(river.length-1),j=Math.min(river.length-2,Math.floor(f)),a=river[j],b=river[j+1],k=f-j;
    rect(c,a[0]+(b[0]-a[0])*k-4,a[1]+(b[1]-a[1])*k,6,1,"#b0c7bc77");
  }
  // Slow moving bird silhouettes and clouds over the mountains.
  for(let i=0;i<5;i++){let x=(t/70+i*33)%520-20,y=34+i%3*8+Math.sin(t/850+i)*3;line(c,[[x-4,y-2],[x,y],[x+4,y-2]],"#26362c",1)}
  for(let i=0;i<3;i++){
    const x=(t/350+i*170)%560-40,y=19+i*7;
    rect(c,x,y,29,4,"#e5e1bd22");rect(c,x+7,y-4,15,4,"#e5e1bd22");
  }
  for(const [k,[x,y]] of Object.entries(points)){
    flag(c,x+22,y-18,t,k==="base"?"#d8be76":k==="castle"?"#a94b44":state?.towns[k]?.condition==="SUPPORTIVE"?"#a7c181":"#d5b46f");
    if(k==="base"){drawFlame(c,x-3,y+15,t,.52);for(let i=0;i<4;i++)ember(c,x-3,y+12,t,i,5);continue}
    if(k==="castle"){for(let i=0;i<2;i++)walker(c,x-12+i*20+Math.sin(t/1000+i)*4,y+19,t,"#bd6257");continue}
    for(let i=0;i<5;i++){const d=(t/100+i*8)%39;rect(c,x+9+Math.sin(d/8+i)*4,y-29-d,4+i,3+i,"rgba(221,220,195,"+(.22*(1-d/39))+")")}
    for(let i=0;i<3;i++){const a=t/1800+i*2+x;walker(c,x-4+Math.sin(a)*11,y+8+i*4,t,["#bdbb8a","#8b9b75","#d3b27f"][i],true,Math.cos(a)>0?1:-1,.8)}
    const guardCount=state?.towns[k]?.guards||0;
    for(let i=0;i<Math.min(3,guardCount);i++){const a=t/2600+i;walker(c,x+25+Math.sin(a)*7,y+4+i*4,t,"#bc5350",true,1,.9)}
    if(k==="millcross"){
      c.save();c.translate(x+27,y-24);c.rotate(t/1800);for(let j=0;j<4;j++){rect(c,-1,-13,2,13,"#c3ad7c");rect(c,1,-13,3,8,"#dbca9c");c.rotate(Math.PI/2)}c.restore();
    }
  }
  if(state){
    const walking=movingPosition(clock);
    if(walking){for(let i=1;i<=3;i++)rect(c,pos[0]-i*4,pos[1]+4+i%2,2,1,"#d3c4a5aa")}
    c.fillStyle="#f3d27e";c.beginPath();c.ellipse(pos[0],pos[1]+5,9,4,0,0,Math.PI*2);c.fill();
    walker(c,pos[0],pos[1],t,"#ecd18e",walking,1,1.25);rect(c,pos[0]-4,pos[1]-17,9,2,"#ffdf8b");
    if(worldEffect&&!reduced){let p=(clock-worldEffect.start)/1350;if(p<1){c.globalAlpha=1-p;c.fillStyle="#ffdf9b";c.font="bold 10px monospace";c.textAlign="center";worldEffect.changes.forEach((v,i)=>c.fillText("+"+v.d+" "+v.label,pos[0],pos[1]-22-p*23-i*10));c.globalAlpha=1}else worldEffect=null}
    if(dayFade&&!reduced){let p=(clock-dayFade)/1250;if(p<1){rect(c,0,0,480,275,"rgba(12,20,37,"+(Math.sin(p*Math.PI)*.75)+")");c.fillStyle="#ede2b4";c.textAlign="center";c.font="bold 18px Georgia";c.globalAlpha=Math.sin(p*Math.PI);c.fillText("Dawn · Day "+state.day,240,120);c.globalAlpha=1}else dayFade=0}
  }
}
function drawBreach(c,t){
  const p=clamp((t-siegeIntro)/1900,0,1), g=c.createLinearGradient(0,0,0,275);g.addColorStop(0,"#3b2835");g.addColorStop(.7,"#bb7952");g.addColorStop(1,"#281e1d");c.fillStyle=g;c.fillRect(0,0,480,275);
  poly(c,[[0,150],[60,86],[116,137],[192,62],[255,139],[330,80],[420,135],[480,100],[480,230],[0,230]],"#473a3b");
  castle(c,335,163,2.9);
  // Stone courses and a dark gate; the army moves toward this landmark.
  for(let row=0;row<6;row++){const yy=121+row*12;for(let col=0;col<8;col++){const xx=280+col*14+(row%2)*6;if(xx<389&&!(xx>318&&xx<352&&yy>171))rect(c,xx,yy,10,1,"#5f5b57a0")}}
  rect(c,322,176,26,27,"#2a2424");line(c,[[322,176],[335,164],[348,176]],"#54443c",3);rect(c,0,206,480,69,"#3e2b26");
  for(let i=0;i<24;i++)rect(c,(i*59)%480,217+(i*13)%50,7,1,"#6a4c3b");
  for(let i=0;i<10;i++){const x=18+i*18+p*116,y=204+(i%3)*13;walker(c,x,y,t,"#c89b55",true,1,1.9);rect(c,x+6,y-20,2,24,"#c0b28f");if(i%3===0)flag(c,x-8,y-23,t,"#c09551")}
  for(let i=0;i<6;i++){drawFlame(c,295+i*17,201,t,1.2);ember(c,300+i*17,198,t,i,11)}
  rect(c,0,0,480,49,"#181519da");c.fillStyle="#f8e0ad";c.font="bold 22px Georgia";c.textAlign="center";c.fillText("THE WALLS ARE BREACHED",240,37);
  if(p>.78)rect(c,0,0,480,275,"rgba(15,10,9,"+((p-.78)/.22*.9)+")");
}
function fighter(c,x,y,t,kind,dir,pose,hit,down=false){
  c.save();c.translate(Math.round(x),Math.round(y));c.scale(dir,1);
  const king=kind==="king",knight=kind==="knight",enemy=kind!=="player",metal=king?"#c49b48":enemy?"#9b9f9d":"#778f87",light=king?"#efd28b":"#c4d3c9",cloak=enemy?"#a1423e":"#345d55";
  c.fillStyle="#100c0b80";c.beginPath();c.ellipse(0,5,25,5,0,0,Math.PI*2);c.fill();
  if(down){c.translate(0,-8);c.rotate(-Math.PI/2.3)}
  const bob=Math.floor(Math.sin(t/350)*2);
  c.translate(0,bob);
  poly(c,[[-9,-63],[-22,-48],[-26,-12],[-8,-5],[5,-15],[3,-66]],cloak);
  rect(c,-10,-27,9,20,"#3c3b3b");rect(c,3,-27,9,20,"#4b4a45");rect(c,-13,-10,13,10,"#292827");rect(c,1,-10,15,10,"#292827");
  rect(c,-10,-53,22,27,metal);rect(c,-8,-52,3,23,light);rect(c,-13,-32,27,5,"#3c3129");rect(c,-1,-33,5,6,"#d5ad65");rect(c,-16,-52,8,12,light);rect(c,10,-52,8,12,metal);
  rect(c,-8,-74,19,22,enemy?"#8a7b6f":"#344b45");rect(c,-6,-72,14,14,king?"#be8b69":"#bc987b");rect(c,0,-67,8,3,"#292f2e");
  if(king){rect(c,-10,-76,24,5,"#d7ac52");for(let i=0;i<3;i++)rect(c,-10+i*9,-82,5,8,"#efcf76");rect(c,0,-76,3,3,"#ac4243")}else{poly(c,[[-11,-69],[-8,-77],[6,-77],[13,-68],[12,-59],[7,-61],[7,-70]],enemy?"#a5aca9":"#536d63");rect(c,-8,-73,12,3,light)}
  if(knight){rect(c,-20,-55,13,6,"#a6a4a3");rect(c,9,-56,14,6,"#a6a4a3")}
  // Arm and sword follow the selected pose, support real hit reactions.
  c.save();c.translate(13,-45);
  let angle=pose==="attack"?-1.15:pose==="parry"?-.75:pose==="heavy"?-1.7:pose==="dodge"?.55:.35;
  c.rotate(angle);rect(c,-2,-1,7,23,metal);rect(c,-2,17,7,6,"#c6aa80");rect(c,-7,23,17,4,"#bf9858");rect(c,-1,26,5,37,"#aebbb7");rect(c,-1,26,2,35,"#f4e6cf");poly(c,[[-1,63],[4,63],[1,69]],"#d9e0d6");c.restore();
  if(pose==="parry"){poly(c,[[-18,-35],[-6,-42],[4,-35],[2,-17],[-7,-10],[-16,-17]],"#c2b183");rect(c,-12,-32,11,15,metal)}
  if(hit>0){c.globalAlpha=hit*.7;rect(c,-14,-77,28,55,"#fff0c9");c.globalAlpha=1}
  c.restore();
}
function drawArena(c,t,d){
  const royal=!!(state?.king||d.king_health!=null),champion=d.stage==="elite_knight",down=d.stage==="down"||d.stage==="fate_choice";
  const sky=c.createLinearGradient(0,0,0,275);sky.addColorStop(0,royal?"#1a171a":"#333c38");sky.addColorStop(.7,royal?"#6a362b":"#74624b");sky.addColorStop(1,"#1e1c1b");c.fillStyle=sky;c.fillRect(0,0,480,275);
  if(royal){
    for(let i=0;i<7;i++){const x=i*80-12;rect(c,x,0,28,192,"#383236");rect(c,x+3,0,5,189,"#65514b");rect(c,x-5,183,38,9,"#806554");poly(c,[[x+27,49],[x+52,14],[x+80,49],[x+80,140],[x+28,140]],"#211b1d");rect(c,x+38,52,31,67,"#633f32");rect(c,x+49,50,4,70,"#312529")}
    poly(c,[[194,173],[205,108],[226,83],[254,83],[275,108],[286,173]],"#32242a");rect(c,208,108,64,67,"#8c3d3b");rect(c,217,102,46,65,"#b68b50");rect(c,223,111,34,48,"#96413a");
    for(let x of [70,410]){rect(c,x-7,38,14,76,"#6f332f");poly(c,[[x-7,113],[x,127],[x+7,113]],"#6f332f");rect(c,x-2,45,4,28,"#ae8b55")}
  }else{for(let x of [0,88,174,270,366]){house(c,x,115,4,"#80503d");rect(c,x,144,64,23,"#8a785b")}for(let x of [36,444])tree(c,x,192,2.5)}
  poly(c,[[0,198],[480,198],[480,275],[0,275]],royal?"#423435":"#655342");
  if(royal){
    // Engraved masonry and moving reflected firelight.
    for(let y=53;y<188;y+=14)for(let x=(Math.floor(y/14)%2)*15;x<480;x+=30)rect(c,x,y,20,1,"#e1a66e10");
    for(const x of [81,160,320,399]){const glow=c.createRadialGradient(x,111,1,x,111,36);glow.addColorStop(0,"#f6a74f47");glow.addColorStop(1,"#f6a74f00");c.fillStyle=glow;c.fillRect(x-36,75,72,72);rect(c,x-2,114,4,14,"#7d5440");drawFlame(c,x,115,t,.65)}
  }
  for(let j=0;j<6;j++)line(c,[[0,201+j*j*2],[480,201+j*j*2]],"#201c1c45",1);
  for(let x=-200;x<700;x+=55)line(c,[[240+(x-240)*.4,198],[x,275]],"#201c1c44",1);
  if(royal){for(let i=0;i<8;i++){let x=i*65+4;drawFlame(c,x,198,t,.75+(i%3)*.5);for(let j=0;j<3;j++){ember(c,x,194,t,i*3+j,17);const age=(t/90+j*16+i*7)%80;rect(c,x+Math.sin(age/9+i)*12,188-age,6+Math.floor(age/6),3+Math.floor(age/9),"rgba(75,63,61,"+(.17*(1-age/80))+")")}}}
  let p=duelMotion?clamp((t-duelMotion.start)/680,0,1):1;
  let beat=p<1&&!reduced?Math.sin(Math.PI*p):0;
  const m=duelMotion?.move||"",attack=/heavy|light/.test(m),defend=/parry|deflect/.test(m);
  let a=155,b=325,py=214,ey=214,pp="idle",ep="idle";
  if(beat){if(m==="dodge"){a-=34*beat;py+=10*beat}else if(attack){a+=48*beat;pp=m.includes("heavy")?"heavy":"attack"}else if(defend){a+=18*beat;pp="parry"}if(duelMotion.playerLoss){b-=47*beat;ep="attack"}else if(duelMotion.enemyLoss){b+=15*beat}else if(defend||m==="dodge"){b-=39*beat;ep="attack"}}
  fighter(c,a,py,t,"player",1,pp,beat*(duelMotion?.playerLoss>0?1:0));
  fighter(c,b,ey,t,royal?(champion?"knight":"king"):"guard",-1,ep,beat*(duelMotion?.enemyLoss>0?1:0),down);
  if(beat&&p>.25&&p<.8&&(duelMotion.playerLoss||duelMotion.enemyLoss||defend)){
    const sx=duelMotion.enemyLoss?b-17:duelMotion.playerLoss?a+17:240,sy=160;
    for(let i=0;i<12;i++){let r=5+30*p,angle=i*Math.PI/6;rect(c,sx+Math.cos(angle)*r,sy+Math.sin(angle)*r,3,2,i%2?"#ffe3a0":"#f4a467")}
  }
  if(beat){c.font="bold 17px Georgia";c.textAlign="center";if(duelMotion?.playerLoss){c.fillStyle="#ffac8e";c.fillText("-"+duelMotion.playerLoss,a,py-85-p*18)}if(duelMotion?.enemyLoss){c.fillStyle="#ffe3a0";c.fillText("-"+duelMotion.enemyLoss,b,ey-85-p*18)}}
  c.fillStyle="#efd9a9";c.font="bold 15px Georgia";c.textAlign="center";c.fillText(royal?(champion?"THE ROYAL CHAMPION":"THE BURNING THRONE HALL"):"THE TOWN SQUARE",240,29);
  if(state?.complete){rect(c,0,0,480,275,"#12100f80");c.fillStyle="#f9e4b2";c.font="bold 23px Georgia";c.fillText("THE REBELLION'S FATE",240,122)}
}
