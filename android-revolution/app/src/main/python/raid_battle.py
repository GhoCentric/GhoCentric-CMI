"""Phase-one combat: formation, unit-level exchanges and a replayable battle.
The caller owns the committed result. No wall clock or UI input during combat.
"""
from random import Random
from math import hypot

# hp, attack, defense, distance, movement
STATS = {"infantry": (15, 6, 2, 1.8, 1.15), "shield": (21, 4, 4, 1.6, .85),
         "archer": (10, 5, 1, 6.5, .85), "cavalry": (17, 7, 2, 2.0, 1.75)}
COLS, ROWS = 8, 4

def default_formation(n):
    return [[("shield","infantry","infantry","archer","cavalry")[i%5], i%COLS, i//COLS] for i in range(n)]

def valid_formation(value, n):
    return (type(value) is list and len(value)==n and
            all(type(u) is list and len(u)==3 and type(u[0]) is str and u[0] in STATS and
                type(u[1]) is int and 0<=u[1]<COLS and
                type(u[2]) is int and 0<=u[2]<ROWS for u in value) and
            len({(u[1],u[2]) for u in value})==n)

def defender_count(n,tier):
    return min(30,5+2*tier+max(0,n-7)//2)

def simulate(formation, tier, forge, seed):
    rng=Random(seed)
    # Terrain positions in world coordinates; friendly front starts at z=4.
    count=len(formation); enemy_count=defender_count(count,tier)
    enemy_formation=default_formation(enemy_count)
    units=[]
    for side, squad in enumerate((formation,enemy_formation)):
        for role,col,row in squad:
            hp,attack,defense,reach,speed=STATS[role]
            units.append(dict(side=side, role=role,x=(col-3.5)*1.55,
                              z=(4+row*1.45)*(1 if side==0 else -1),
                              hp=hp,maxhp=hp,attack=attack+(forge-1 if side==0 else (tier-1)//2),
                              defense=defense,reach=reach,speed=speed))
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
        moves={};hits=[];damage={}; pressure={}
        for i in living:
            u=units[i]; x,z=positions[i]
            opponents=alive(1-u["side"])
            # Prefer reachable nearest foes, stable ID tie break.
            # Prefer reachable foes and distribute pressure instead of piling onto one target.
            j=min(opponents,key=lambda q:(hypot(x-positions[q][0],z-positions[q][1])>u["reach"],hypot(x-positions[q][0],z-positions[q][1])+.24*pressure.get(q,0),q))
            pressure[j]=pressure.get(j,0)+1
            v=units[j];dx,dz=v["x"]-x,v["z"]-z;dist=hypot(dx,dz)
            if dist<=u["reach"]:
                # Nearby living shields protect archers and other allies.
                guard=any(k!=j and units[k]["role"]=="shield" and hypot(positions[k][0]-v["x"],positions[k][1]-v["z"])<2.5 for k in opponents)
                bonus=2 if u["role"]=="cavalry" and v["role"]=="archer" else 0
                hit=max(1,u["attack"]+bonus-v["defense"]-int(guard)+rng.randint(-2,2))
                hits.append([i,j,hit])
            else:
                step=min(u["speed"]*.68,max(.1,dist-u["reach"]*.86))
                # Small deterministic separation to prevent all sprites stacking.
                sx=sz=0
                for k in living:
                    if k==i:continue
                    ax,az=positions[k];dd=hypot(x-ax,z-az)
                    if .001<dd<1.15:sx+=(x-ax)/dd*(1.15-dd)*.65;sz+=(z-az)/dd*(1.15-dd)*.65
                moves[i]=(max(-10,min(10,x+dx/dist*step+sx)),max(-10,min(10,z+dz/dist*step+sz)))
        # Resolve crowd pressure on endpoints; stationary attackers retain their footing.
        for _ in range(5):
            for ii,i in enumerate(living):
                for k in living[ii+1:]:
                    if i not in moves and k not in moves:continue
                    x,z=moves.get(i,positions[i]);ax,az=moves.get(k,positions[k])
                    dx,dz=x-ax,z-az;d=hypot(dx,dz)
                    gap=.82 if "cavalry" not in (units[i]["role"],units[k]["role"]) else 1.05
                    if d>=gap:continue
                    nx,nz=(dx/d,dz/d) if d>.0001 else (1,0)
                    shift=(gap-d)/(2 if i in moves and k in moves else 1)
                    if i in moves:moves[i]=(max(-10,min(10,x+nx*shift)),max(-10,min(10,z+nz*shift)))
                    if k in moves:moves[k]=(max(-10,min(10,ax-nx*shift)),max(-10,min(10,az-nz*shift)))
        for i,(x,z) in moves.items():units[i]["x"],units[i]["z"]=x,z
        # A mutual foot-sword exchange can resolve as a genuine zero-damage parry.
        attacks={h[0]:h for h in hits}
        for h in hits:
            i,j,_=h
            other=attacks.get(j)
            if i<j and other and other[1]==i and all(units[k]["role"] in ("infantry","shield") for k in (i,j)) and rng.randrange(4)==0:
                h[2]=other[2]=0
        for _,j,hit in hits:damage[j]=damage.get(j,0)+hit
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
    return dict(rules="siege_v1",seed=seed, units=[[u["side"],u["role"],u["maxhp"]] for u in units],
                frames=frames, outcome=outcome, survivors=survivors, enemies=remaining,
                deployed=count, enemy_count=enemy_count)
