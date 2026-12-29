"""Phase-one combat: formation, unit-level exchanges and a replayable battle.
The caller owns the committed result. No wall clock or UI input during combat.
"""
from random import Random
from math import hypot
from copy import deepcopy

# hp, attack, defense, distance, movement
STATS = {"infantry": (15, 6, 2, 1.8, 1.15), "shield": (21, 4, 4, 1.6, 1.05),
         "archer": (10, 5, 1, 6.5, .85), "cavalry": (17, 7, 2, 2.0, 2.75)}
COLS, ROWS = 13, 4
COL_STEP, ROW_STEP = 1.80, 1.70
ARCHER_RECOVERY = 3
TOWER_HEIGHT = 5.635
TOWER_COUNTER_RANGE = 10.5
TOWER_X = 4.8
# Encoded stages retain the three-value legacy position format.
TOWER_DESCENT = (-10.70, -10.69, -10.68, -9.70)

def default_formation(n):
    return [[("shield","infantry","infantry","archer","cavalry")[i%5], i%8+2, i//8] for i in range(n)]

def valid_formation(value, n):
    return (type(value) is list and len(value)==n and
            all(type(u) is list and len(u)==3 and type(u[0]) is str and u[0] in STATS and
                type(u[1]) is int and 0<=u[1]<COLS and
                type(u[2]) is int and 0<=u[2]<ROWS for u in value) and
            len({(u[1],u[2]) for u in value})==n)

def defender_count(n,tier):
    return min(30,5+2*tier+max(0,n-7)//2)

def wall_slots(count):
    """Use existing archer slots, not extra or uncounted defenders."""
    return [i for i in range(count) if i % 5 == 3][:2]

def shot_distance(p, q, elevated_a, elevated_b):
    """Use the actual vertical separation as well as the ground distance."""
    return hypot(p[0]-q[0], p[1]-q[1], TOWER_HEIGHT * (elevated_a != elevated_b))

def engagement_anchor(i, j, units, central):
    """Central troops meet near the road; flank pairs meet at staggered depths.
    Fixed formation-derived lanes avoid assigning everyone to disconnected duels.
    """
    a, b = units[i], units[j]
    x = (a["origin_x"] + b["origin_x"]) / 2
    if i in central and j in central:
        return central[i], (i % 3 - 1) * .7
    if abs(x) <= 3.6:
        return x, (i % 3 - 1) * .7
    # Distinct depths rather than a single line; stable across replays.
    return max(-9.3, min(9.3, x * 1.24)), (-6.6, -3.0, 3.4, 6.0)[(i+j//5)%4]

RAM_DISTANCE = 20
RAM_STRIKES = 3

def simulate(formation, tier, forge, seed, *, siege=False, previous=None, flow=False, join=False):
    """Legacy v4 remains callable; v5 adds a committed siege track and carryover.
    The second wave keeps every defender slot, including the dead.
    """
    if previous is not None and not siege:
        raise ValueError("carryover requires siege rules")
    if flow and not siege:raise ValueError("flow requires siege")
    if join and (not flow or previous is None):raise ValueError("combined assault requires a prior interactive siege")
    joined=[i for i,p in enumerate(previous["frames"][-1][0][:previous["deployed"]]) if p[2]>0] if join else []
    if join:
        roles=[u[0] for u in formation]+[previous["units"][i][1] for i in joined]
        formation=[[role,i%13,i//13] for i,role in enumerate(roles)]
    rng=Random(seed)
    # Terrain positions in world coordinates; friendly front starts at z=4.
    count=len(formation); enemy_count=previous["enemy_count"] if previous else defender_count(count,tier)
    enemy_formation=default_formation(enemy_count)
    units=[]
    for side, squad in enumerate((formation,enemy_formation)):
        for role,col,row in squad:
            hp,attack,defense,reach,speed=STATS[role]
            units.append(dict(side=side, role=role,x=(col-(6 if flow and side==0 else 5.5))*COL_STEP,
                              z=(4+row*ROW_STEP)*(1 if side==0 else -1),
                              hp=hp,maxhp=hp,attack=attack+(forge-1 if side==0 else (tier-1)//2),
                              defense=defense,reach=reach,speed=speed))
    for j,k in enumerate(wall_slots(enemy_count)):
        u=units[count+k];u.update(x=(-TOWER_X if j==0 else TOWER_X),z=-12.0,wall=True)
    if join:
        for i, prior_i in enumerate(joined, count-len(joined)):
            units[i]["hp"]=previous["frames"][-1][0][prior_i][2]
    if previous:
        last=previous["frames"][-1][0][previous["deployed"]:]
        for j,(x,z,hp) in enumerate(last):
            u=units[count+j]
            u.update(x=x,z=z,hp=hp)
            if j in wall_slots(enemy_count):
                if z in TOWER_DESCENT[:-1]:
                    u.update(wall=True,descent=TOWER_DESCENT.index(z)+1)
                elif z!=-12:
                    u["wall"]=False
    ram=list(previous["ram"][-1]) if previous else [0,0]
    ram_track=[ram[:]]
    guard_track=[[]]
    for u in units:
        u["origin_x"]=u["x"]
    # Form a compact core from the formation's nearest foot soldiers (not a
    # scripted roster). Smaller armies keep their natural local engagements.
    central={}
    if count>=12:
        for side in (0,1):
            foot=[i for i,u in enumerate(units) if u["side"]==side and u["role"] in ("infantry","shield")]
            selected=sorted(foot,key=lambda i:(abs(units[i]["x"]),abs(units[i]["z"]),i))[:4 if count<28 else 5]
            selected.sort(key=lambda i:(units[i]["x"],abs(units[i]["z"]),i))
            for rank,i in enumerate(selected):
                central[i]=(rank-(len(selected)-1)/2)*1.55
    previous_pairs={}
    anchors={}
    reached=set()
    # Up to one nearest starting archer per tower can advance toward it.
    # Other archers retain their normal ranged-support behavior.
    marked={}
    for j in range(count,count+enemy_count):
        if not units[j].get("wall") or not units[j]["hp"]:continue
        candidates=[i for i in range(count) if units[i]["role"]=="archer" and i not in marked]
        if candidates:
            i=min(candidates,key=lambda i:(abs(units[i]["x"]-units[j]["x"]),units[i]["z"],i))
            marked[i]=j
    isolated_at=None
    last_shot={}
    def alive(side):return [i for i,u in enumerate(units) if u["side"]==side and u["hp"]>0]
    def frame(hits):
        return [ [[round(u["x"],2),round(u["z"],2),u["hp"]] for u in units], hits ]
    frames=[frame([])]
    outcome=None; reason=None; retreat_at=None
    clash_turn=None
    for turn in range(90):
        # All attacks in a round resolve together; no ordering advantage.
        living=[i for i,u in enumerate(units) if u["hp"]>0]
        if not alive(0) or not alive(1):break
        sides=([i for i in living if units[i]["side"]==0],[i for i in living if units[i]["side"]==1])
        positions={i:(units[i]["x"],units[i]["z"]) for i in living}
        moves={};hits=[];damage={}
        # Stable primary pairs plus a bounded second attacker create an uneven
        # central melee and independent flank engagements.
        walls={i for i in living if units[i].get("wall")}
        # Tower defenders keep their elevated posts while ground defenders remain.
        # Once isolated, they descend the tower ladder in four replayable stages.
        descent_steps={i:units[i].get("descent") for i in walls}
        if not any(i not in walls for i in sides[1]):
            if isolated_at is None:isolated_at=turn
            for i in walls:
                archers=[j for j in sides[0] if units[j]["role"]=="archer"]
                in_range=any(shot_distance(positions[j],positions[i],False,True)<=TOWER_COUNTER_RANGE for j in archers)
                # Give counter-archers a chance to reach elevated defenders; fall
                # back to ladder combat for melee-only armies or a stalled siege.
                if descent_steps[i] is None and (not archers or (turn-isolated_at>=6 and not in_range)):
                    descent_steps[i]=0
        descending={i for i,stage in descent_steps.items() if stage is not None}
        if siege:
            marked={i:j for i,j in marked.items() if i in sides[0] and j in walls and j not in descending}
            for j in sorted(walls-descending-set(marked.values())):
                candidates=[i for i in sides[0] if units[i]["role"]=="archer" and i not in marked]
                if candidates:marked[min(candidates,key=lambda i:(hypot(positions[i][0]-positions[j][0],positions[i][1]-positions[j][1]),i))]=j
        for i in descending:
            stage=descent_steps[i]
            moves[i]=(units[i]["x"],TOWER_DESCENT[stage])
            if stage==len(TOWER_DESCENT)-1:
                units[i]["wall"]=False
            else:
                units[i]["descent"]=stage+1
        ground=[i for i in living if i not in walls]
        # Front ranks first advance along their own lanes. Contact releases the
        # formation into local engagements; rear ranks feed into the opening.
        if flow and clash_turn is None:
            foot0=[i for i in ground if i<count and units[i]["role"] in ("shield","infantry")]
            foot1=[i for i in ground if i>=count and units[i]["role"] in ("shield","infantry")]
            if not foot0 or not foot1 or turn>=7 or any(hypot(positions[i][0]-positions[j][0],positions[i][1]-positions[j][1])<=2.25 for i in foot0 for j in foot1):
                clash_turn=turn
        forming=flow and clash_turn is None
        compress=flow and (forming or turn-(clash_turn or 0)<5)
        edges=[]
        for i in ground:
            if units[i]["side"]!=0:continue
            for j in ground:
                if units[j]["side"]!=1:continue
                if units[i]["role"]==units[j]["role"]=="archer":continue
                d=hypot(positions[i][0]-positions[j][0],positions[i][1]-positions[j][1])
                # A central rank initially faces the opposite central rank;
                # once engaged or after losses, nearby targets take precedence.
                core_bias=(abs(central[i]-central[j])*.6-6.0 if i in central and j in central else
                           4.0 if (i in central)!=(j in central) else 0) if (not flow and turn<14) or (flow and compress) else 0
                edges.append((d+core_bias-((1.5 if flow else 3.0) if previous_pairs.get(i)==j else 0),i,j))
        pairs={}
        for _,i,j in sorted(edges):
            if i not in pairs and j not in pairs:pairs[i]=j;pairs[j]=i
        # Keep the primary paired approach. Extra melee can join a nearby fight
        # (at most two melee attackers per target), rather than stand idle forever.
        engagement=dict(pairs)
        loads={}
        for i,j in pairs.items():
            if units[i]["role"]!="archer":loads[j]=loads.get(j,0)+1
        for i in ground:
            if i in pairs or units[i]["role"]=="archer":continue
            choices=[j for j in ground if units[j]["side"]!=units[i]["side"] and loads.get(j,0)<2]
            if not choices:continue
            j=min(choices,key=lambda k:(hypot(positions[i][0]-positions[k][0],positions[i][1]-positions[k][1]),k))
            engagement[i]=j;loads[j]=loads.get(j,0)+1
        # New primary pairs receive a formation-derived meeting place; after the
        # first clash (or an interrupted approach), pursue the live opponent.
        for i,j in pairs.items():
            if i>j:continue
            pair=(i,j)
            if pair not in anchors:
                anchors[pair]=engagement_anchor(i,j,units,central) if not flow and turn<8 else None
        previous_pairs=pairs
        guards=set()
        if siege:
            # Free shield/foot troops escort the ram rather than piling onto a duel.
            free=[i for i in sides[0] if i not in engagement and units[i]["role"]!="archer"]
            free.sort(key=lambda i:(units[i]["role"]!="shield",i))
            rz=11-19.75*ram[0]/RAM_DISTANCE
            for rank,i in enumerate(free):
                u=units[i];x,z=positions[i]
                gx=(-1 if rank%2==0 else 1)*(2.0+1.50*((rank//2)%3))
                gz=max(-10,min(10,rz+((rank//6)%3-1)*2.1))
                if rank>=18:gz=max(-10,min(10,rz+4.2))
                dx,dz=gx-x,gz-z;dist=hypot(dx,dz)
                if dist>.3:
                    step=min(u["speed"]*.82,dist)
                    moves[i]=(x+dx/dist*step,z+dz/dist*step)
                if u["role"]=="shield":guards.add(i)
        ranged_targets=set()
        close_pairs={tuple(sorted((i,j))) for i,j in engagement.items()
                     if hypot(positions[i][0]-positions[j][0],positions[i][1]-positions[j][1])<=units[i]["reach"]}
        reached.update(close_pairs)
        for i in living:
            if i in descending:continue
            u=units[i]; x,z=positions[i]
            opponents=[j for j in sides[1-u["side"]] if j not in descending]
            if not opponents:continue
            if u["role"]=="archer":
                def shot_reach(q):
                    return 15.5 if i in walls else TOWER_COUNTER_RANGE if q in walls else u["reach"]
                def priority(q):
                    d=shot_distance((x,z),positions[q],i in walls,q in walls)
                    reach=shot_reach(q)
                    return (d>reach, q not in walls if i not in walls and d<=reach else False,
                            q not in guards if siege and i in walls else False,
                            q in ranged_targets,d,q)
                j=min(opponents,key=priority)
                designated=marked.get(i)
                if i not in walls and designated in walls and designated in opponents and (priority(j)[0] or
                        siege and j not in walls and hypot(x-positions[j][0],z-positions[j][1])>2.5):
                    j=designated
                ranged_targets.add(j)
                reach=shot_reach(j)
            elif i in engagement:
                j=engagement[i];reach=u["reach"]
            else:
                # Unpaired troops hold a spaced position until an opponent is free.
                continue
            v=units[j];dx,dz=v["x"]-x,v["z"]-z;dist=hypot(dx,dz)
            distance=shot_distance((x,z),positions[j],i in walls,j in walls) if u["role"]=="archer" else dist
            pair=tuple(sorted((i,j)))
            anchor=anchors.get(pair) if u["role"]!="archer" and v["role"]!="archer" else None
            if forming and u["role"] in ("shield","infantry") and distance>reach:
                # Hold lane and use a common foot pace, closing longitudinally
                # before splitting. Do not march past the opposing front.
                front=min((abs(positions[k][1]-z) for k in opponents if k not in walls and units[k]["role"]!="archer" and abs(positions[k][0]-x)<2.1),default=abs(dz))
                step=min(.93,max(0,front-1.32))
                moves[i]=(x,z+(-1 if u["side"]==0 else 1)*step)
                continue
            if distance<=reach:
                if u["role"]=="archer":
                    if turn-last_shot.get(i,-ARCHER_RECOVERY)<ARCHER_RECOVERY:continue
                    if i not in last_shot and (turn+i)%ARCHER_RECOVERY:continue
                    last_shot[i]=turn
                # Nearby living shields protect archers and other allies.
                guard=any(k!=j and units[k]["role"]=="shield" and hypot(positions[k][0]-v["x"],positions[k][1]-v["z"])<2.5 for k in opponents)
                bonus=2 if u["role"]=="cavalry" and v["role"]=="archer" else 0
                hit=max(1,u["attack"]+bonus-v["defense"]-int(guard)-(2 if siege and i in walls and j in guards else 0)+rng.randint(-2,2))
                hits.append([i,j,hit])
                if flow and u["role"] in ("shield","infantry") and j not in walls and dist>.001:
                    # Pressure steps are committed endpoints, not cosmetic slides.
                    push=min(.32,max(0,(dist-1.15)*.52))
                    flank=.12*(-1 if (i+turn//2)%2 else 1)
                    moves[i]=(x+dx/dist*push+dz/dist*flank,z+dz/dist*push-dx/dist*flank)

            elif i not in walls:
                travel=u["speed"]*(.68 if u["role"]=="archer" else .82)
                if anchor is not None and pair not in reached and turn<18 and pairs.get(i)==j:
                    # Each team approaches its own side of the meeting point.
                    ax,az=anchor;az+=.75 if u["side"]==0 else -.75
                    if hypot(ax-x,az-z)>.55:
                        dx,dz=ax-x,az-z;dist=hypot(dx,dz)
                        step=min(travel,dist)
                    else:
                        continue
                else:
                    # Height reduces the horizontal shooting radius of the tower.
                    desired=(max(.15,reach*reach-TOWER_HEIGHT*TOWER_HEIGHT)**.5
                             if j in walls and u["role"]=="archer" else reach)
                    step=min(travel,max(.1,dist-desired*.86))
                if dist<.001:continue
                # Small deterministic separation to prevent all sprites stacking.
                sx=sz=0
                for k in living:
                    if k==i or k in walls:continue
                    ax,az=positions[k];dd=hypot(x-ax,z-az)
                    radius=1.48 if flow else 1.95
                    if .001<dd<radius:sx+=(x-ax)/dd*(radius-dd)*.52;sz+=(z-az)/dd*(radius-dd)*.52
                moves[i]=(max(-11,min(11,x+dx/dist*step+sx)),max(-10,min(10,z+dz/dist*step+sz)))
        # Resolve crowd pressure on endpoints; stationary attackers retain their footing.
        for _ in range(5):
            for ii,i in enumerate(living):
                for k in living[ii+1:]:
                    if i in walls or k in walls:continue
                    if i not in moves and k not in moves:continue
                    x,z=moves.get(i,positions[i]);ax,az=moves.get(k,positions[k])
                    dx,dz=x-ax,z-az;d=hypot(dx,dz)
                    roles=(units[i]["role"],units[k]["role"])
                    gap=(1.47 if units[i]["side"]!=units[k]["side"] else 1.78) if "cavalry" not in roles else 1.57 if roles.count("cavalry")==1 else 1.88
                    if flow and "cavalry" not in roles:gap=(1.12 if units[i]["side"]!=units[k]["side"] else 1.45)
                    if d>=gap:continue
                    nx,nz=(dx/d,dz/d) if d>.0001 else (1,0)
                    shift=(gap-d)/(2 if i in moves and k in moves else 1)
                    if i in moves:moves[i]=(max(-11,min(11,x+nx*shift)),max(-10,min(10,z+nz*shift)))
                    if k in moves:moves[k]=(max(-11,min(11,ax-nx*shift)),max(-10,min(10,az-nz*shift)))
        for i,(x,z) in moves.items():units[i]["x"],units[i]["z"]=x,z
        # A mutual foot-sword exchange can resolve as a genuine zero-damage parry.
        attacks={h[0]:h for h in hits}
        for h in hits:
            i,j,_=h
            other=attacks.get(j)
            if i<j and other and other[1]==i and all(units[k]["role"] in ("infantry","shield") for k in (i,j)) and rng.randrange(4)==0:
                h[2]=other[2]=0
        # A shield bash has a committed knockback endpoint in addition to damage.
        for i,j,hit in hits:
            if hit>0 and units[i]["role"]=="shield" and (turn+i)%3==0 and j not in walls:
                v,u=units[j],units[i];dx,dz=v["x"]-u["x"],v["z"]-u["z"];d=hypot(dx,dz) or 1
                v["x"]=max(-11,min(11,v["x"]+.65*dx/d));v["z"]=max(-10,min(10,v["z"]+.65*dz/d))
            damage[j]=damage.get(j,0)+hit
        for j,hit in damage.items():units[j]["hp"]=max(0,units[j]["hp"]-hit)
        frames.append(frame(hits))
        if siege:
            advance_ram(ram,units,count,enemy_count)
            ram_track.append(ram[:])
            guard_track.append(sorted(guards))
        # A broken army retreats once it loses most of its original roster.
        a,b=len(alive(0)),len(alive(1))
        if a==0:outcome="defeat";reason="destroyed";break
        if b==0:outcome="victory";reason="victory";break
        if flow:
            # A deliberately narrow morale proxy, not the future individual
            # morale engine. A small losing remnant actually disengages.
            if a<=3 and b>=max(6,3*a) and count-a>=max(2,count//2):
                outcome="defeat";reason="rout";retreat_at=len(frames)-1;break
        elif a*4<=count and b*4>enemy_count:outcome="defeat";break

    survivors=len(alive(0)); remaining=len(alive(1))
    if outcome is None:
        outcome="victory" if siege and survivors>0 and remaining==0 else "defeat"
        reason="victory" if outcome=="victory" else "stalemate"
        if flow and outcome=="defeat" and survivors:retreat_at=len(frames)-1
    if siege and outcome=="victory":
        # A cleared field does not award a breach until the ram reaches and breaks
        # the gate. Extra rounds have no attacks and cannot create troops.
        while ram[1]<RAM_STRIKES or len(frames)==1:
            rz=11-19.75*ram[0]/RAM_DISTANCE
            survivors_idx=alive(0)
            for rank,i in enumerate(survivors_idx):
                u=units[i];gx=(-1 if rank%2==0 else 1)*(2+1.65*((rank//2)%3));gz=max(-10,min(10,rz+(rank//6-1)*1.8))
                dx,dz=gx-u["x"],gz-u["z"];dist=hypot(dx,dz)
                if dist>.3:
                    step=min(u["speed"]*.82,dist)
                    u["x"]+=dx/dist*step;u["z"]+=dz/dist*step
            advance_ram(ram,units,count,enemy_count)
            frames.append(frame([]));ram_track.append(ram[:]);guard_track.append([i for i in survivors_idx if units[i]["role"]=="shield"])
    result=dict(rules="siege_v7" if join else "siege_v6" if flow else "siege_v5" if siege else "siege_v4",seed=seed, units=[[u["side"],u["role"],u["maxhp"]] for u in units],
                frames=frames, outcome=outcome, survivors=survivors, enemies=remaining,
                deployed=count, enemy_count=enemy_count)
    if siege:result.update(ram=ram_track,guards=guard_track)
    if join:result["joined"]=joined
    if flow:
        result.update(reason=reason,withdraw_at=None)
        if retreat_at is not None:return withdraw_report(result,retreat_at,tier,reason)
    return result

def withdraw_report(report, at, tier, reason="ordered"):
    """Branch at a completed frame. Surviving defenders hold the field and
    may strike fleeing units within reach; ram progress freezes. No new units,
    healing, or replayed future damage. All retreat endpoints are persisted."""
    if report.get("rules") not in ("siege_v6","siege_v7") or type(at) is not int or not 0<=at<len(report["frames"]):
        raise ValueError("invalid withdrawal frame")
    n=report["deployed"]; units=report["units"]
    result=deepcopy(report)
    for key in ("frames","ram","guards"):result[key]=result[key][:at+1]
    p=result["frames"][-1][0]
    if not any(u[2] for u in p[:n]) or not any(u[2] for u in p[n:]):raise ValueError("resolved field")
    last_shot={i:k-1 for k,f in enumerate(result["frames"]) for i,j,d in f[1] if units[i][1]=="archer"}
    # Walk/run to the rear boundary in lanes. Hold-ground defenders do not
    # chase indefinitely; local strikes and arrows during the retreat still count.
    for k in range(22):
        p=result["frames"][-1][0]
        fleeing=[i for i in range(n) if p[i][2]>0 and p[i][1]<10]
        if not fleeing and k:break
        q=deepcopy(p);hits=[];turn=at+k
        for i in fleeing:
            speed=STATS[units[i][1]][4]*1.35
            q[i][1]=round(min(10,p[i][1]+speed),2)
        for j in range(n,len(units)):
            if not p[j][2] or not fleeing:continue
            role=units[j][1];hp,attack,_,reach,_=STATS[role]
            elevated=p[j][1]<=-10.70 and j-n in wall_slots(report["enemy_count"])
            if role=="archer":
                if turn-last_shot.get(j,-ARCHER_RECOVERY)<ARCHER_RECOVERY:continue
                if elevated:reach=15.5
            choices=[i for i in fleeing if shot_distance(p[i],p[j],False,elevated)<=reach]
            if not choices:continue
            i=min(choices,key=lambda i:(shot_distance(p[i],p[j],False,elevated),i))
            if role=="archer":last_shot[j]=turn
            damage=max(1,attack+(tier-1)//2-STATS[units[i][1]][2])
            hits.append([j,i,damage])
        for j,i,d in hits:q[i][2]=max(0,q[i][2]-d)
        result["frames"].append([q,hits]);result["ram"].append(result["ram"][-1][:]);result["guards"].append([])
    result.update(outcome="defeat",reason=reason,withdraw_at=at,
                  survivors=sum(u[2]>0 for u in result["frames"][-1][0][:n]),enemies=sum(u[2]>0 for u in result["frames"][-1][0][n:]))
    return result

def advance_ram(ram,units,count,enemy_count):
    if not any(u["hp"] for u in units[:count]):return
    active=[u for u in units[count:] if u["hp"]]
    rz=11-19.75*ram[0]/RAM_DISTANCE
    pressure=any(abs(u["x"])<1.65 and rz-3.8<u["z"]<rz+.5 for u in active)
    ceiling=RAM_DISTANCE if 2*len(active)<=enemy_count else RAM_DISTANCE-2
    if ram[0]<ceiling and not pressure:ram[0]+=1
    elif ram[0]==RAM_DISTANCE and 2*len(active)<=enemy_count and ram[1]<RAM_STRIKES:ram[1]+=1
