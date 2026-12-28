"""Phase-one combat: formation, unit-level exchanges and a replayable battle.
The caller owns the committed result. No wall clock or UI input during combat.
"""
from random import Random
from math import hypot

# hp, attack, defense, distance, movement
STATS = {"infantry": (15, 6, 2, 1.8, 1.15), "shield": (21, 4, 4, 1.6, 1.05),
         "archer": (10, 5, 1, 6.5, .85), "cavalry": (17, 7, 2, 2.0, 2.75)}
COLS, ROWS = 12, 4
COL_STEP, ROW_STEP = 1.80, 1.70
ARCHER_RECOVERY = 2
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

def simulate(formation, tier, forge, seed):
    rng=Random(seed)
    # Terrain positions in world coordinates; friendly front starts at z=4.
    count=len(formation); enemy_count=defender_count(count,tier)
    enemy_formation=default_formation(enemy_count)
    units=[]
    for side, squad in enumerate((formation,enemy_formation)):
        for role,col,row in squad:
            hp,attack,defense,reach,speed=STATS[role]
            units.append(dict(side=side, role=role,x=(col-5.5)*COL_STEP,
                              z=(4+row*ROW_STEP)*(1 if side==0 else -1),
                              hp=hp,maxhp=hp,attack=attack+(forge-1 if side==0 else (tier-1)//2),
                              defense=defense,reach=reach,speed=speed))
    for j,k in enumerate(wall_slots(enemy_count)):
        u=units[count+k];u.update(x=(-TOWER_X if j==0 else TOWER_X),z=-12.0,wall=True)
    previous={}
    last_shot={}
    def alive(side):return [i for i,u in enumerate(units) if u["side"]==side and u["hp"]>0]
    def frame(hits):
        return [ [[round(u["x"],2),round(u["z"],2),u["hp"]] for u in units], hits ]
    frames=[frame([])]
    outcome=None
    for turn in range(90):
        # All attacks in a round resolve together; no ordering advantage.
        living=[i for i,u in enumerate(units) if u["hp"]>0]
        if not alive(0) or not alive(1):break
        positions={i:(units[i]["x"],units[i]["z"]) for i in living}
        moves={};hits=[];damage={}
        # Persistent nearest-neighbor matching limits each ground melee defender
        # to one opposed ground fighter. Archers independently choose ranged targets.
        walls={i for i in living if units[i].get("wall")}
        # Tower defenders keep their elevated posts while ground defenders remain.
        # Once isolated, they descend the tower ladder in four replayable stages.
        descent_steps={i:units[i].get("descent") for i in walls}
        if not any(i not in walls for i in alive(1)):
            for i in walls:
                if descent_steps[i] is None: descent_steps[i]=0
        descending={i for i,stage in descent_steps.items() if stage is not None}
        for i in descending:
            stage=descent_steps[i]
            moves[i]=(units[i]["x"],TOWER_DESCENT[stage])
            if stage==len(TOWER_DESCENT)-1:
                units[i]["wall"]=False
            else:
                units[i]["descent"]=stage+1
        ground=[i for i in living if i not in walls]
        edges=[]
        for i in ground:
            if units[i]["side"]!=0:continue
            for j in ground:
                if units[j]["side"]!=1:continue
                if units[i]["role"]==units[j]["role"]=="archer":continue
                d=hypot(positions[i][0]-positions[j][0],positions[i][1]-positions[j][1])
                edges.append((d-(.85 if previous.get(i)==j else 0),i,j))
        pairs={}
        for _,i,j in sorted(edges):
            if i not in pairs and j not in pairs:pairs[i]=j;pairs[j]=i
        previous=pairs
        ranged_targets=set()
        for i in living:
            if i in descending:continue
            u=units[i]; x,z=positions[i]
            opponents=[j for j in alive(1-u["side"]) if j not in descending]
            if not opponents:continue
            if u["role"]=="archer":
                reach=15.5 if i in walls else u["reach"]
                j=min(opponents,key=lambda q:(hypot(x-positions[q][0],z-positions[q][1])>reach,q in ranged_targets,hypot(x-positions[q][0],z-positions[q][1]),q))
                ranged_targets.add(j)
            elif i in pairs:
                j=pairs[i];reach=u["reach"]
            else:
                # Unpaired troops hold a spaced position until an opponent is free.
                continue
            v=units[j];dx,dz=v["x"]-x,v["z"]-z;dist=hypot(dx,dz)
            if dist<=reach:
                if u["role"]=="archer":
                    if turn-last_shot.get(i,-ARCHER_RECOVERY)<ARCHER_RECOVERY:continue
                    if i not in last_shot and (turn+i)%ARCHER_RECOVERY:continue
                    last_shot[i]=turn
                # Nearby living shields protect archers and other allies.
                guard=any(k!=j and units[k]["role"]=="shield" and hypot(positions[k][0]-v["x"],positions[k][1]-v["z"])<2.5 for k in opponents)
                bonus=2 if u["role"]=="cavalry" and v["role"]=="archer" else 0
                hit=max(1,u["attack"]+bonus-v["defense"]-int(guard)+rng.randint(-2,2))
                hits.append([i,j,hit])
            elif i not in walls:
                step=min(u["speed"]*.68,max(.1,dist-u["reach"]*.86))
                # Small deterministic separation to prevent all sprites stacking.
                sx=sz=0
                for k in living:
                    if k==i or k in walls:continue
                    ax,az=positions[k];dd=hypot(x-ax,z-az)
                    if .001<dd<1.65:sx+=(x-ax)/dd*(1.65-dd)*.42;sz+=(z-az)/dd*(1.65-dd)*.42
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
                    gap=1.34 if "cavalry" not in roles else 1.53 if roles.count("cavalry")==1 else 1.83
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
        # A broken army retreats once it loses most of its original roster.
        a,b=len(alive(0)),len(alive(1))
        if a==0:outcome="defeat";break
        if b==0:outcome="victory";break
        if a*4<=count and b*4>enemy_count:outcome="defeat";break

    survivors=len(alive(0)); remaining=len(alive(1))
    if outcome is None:
        # At the round limit, defenders hold unless driven off.
        outcome="defeat"
    return dict(rules="siege_v3",seed=seed, units=[[u["side"],u["role"],u["maxhp"]] for u in units],
                frames=frames, outcome=outcome, survivors=survivors, enemies=remaining,
                deployed=count, enemy_count=enemy_count)
