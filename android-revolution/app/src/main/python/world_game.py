"""Offline stronghold campaign. All progression and encounter results are saved locally."""
import json
import os
from copy import deepcopy
from pathlib import Path
from secrets import randbits
from raid_battle import valid_formation, default_formation, simulate, STATS, defender_count

BUILDINGS = ("keep", "barracks", "forge", "farm", "store", "mine", "camp")
MAX_LEVEL = 5
RESOURCES = ("gold", "food", "arms")

def roster_for(n):
    return [u[0] for u in default_formation(n)]

def surviving_roster(report):
    return [u[1] for u, pos in zip(report["units"][:report["deployed"]], report["frames"][-1][0]) if pos[2]>0]

def initial():
    return dict(version=2, roster=roster_for(7), day=1, gold=90, food=30, arms=12, troops=7,
                victories=0, levels=dict.fromkeys(BUILDINGS, 1), raid=None)

def cap(s):
    return 100 + s["levels"]["store"] * 100

def upgrade_cost(s, b):
    return 30 * s["levels"][b]


def valid(s):
    if type(s) is not dict or type(s.get("version")) is not int or s["version"] not in (1,2):
        return False
    old=s["version"]==1
    if set(s) != set(initial())-({"roster"} if old else set()):
        return False
    if any(type(s[k]) is not int or not 0 <= s[k] <= 1000000
           for k in ("day", *RESOURCES, "troops", "victories")):
        return False
    if type(s["levels"]) is not dict or set(s["levels"]) != set(BUILDINGS) or any(type(v) is not int or not 1 <= v <= MAX_LEVEL for v in s["levels"].values()):
        return False
    if s["day"] < 1 or s["troops"] > 7 + 5*s["levels"]["barracks"] or any(s[k] > cap(s) for k in RESOURCES):
        return False
    if not old and (type(s["roster"]) is not list or len(s["roster"])!=s["troops"] or any(type(r) is not str or r not in STATS for r in s["roster"])):
        return False
    r = s["raid"]
    if r is None:
        return True
    if type(r) is not dict or type(r.get("tier")) is not int or not 1<=r["tier"]<=5:
        return False
    if set(r)=={"tier","round","enemy","max_enemy","last"}: # Build 03, migration only
        return old and all(type(r[k]) is int for k in ("round","enemy","max_enemy")) and 0<=r["round"]<=100 and 1<=r["enemy"]<=r["max_enemy"]==12+r["tier"]*4 and r["last"] in ("","brace","flank","strike") and s["troops"]>0
    if r.get("stage")=="deploy":
        return set(r)=={"tier","stage"} and s["troops"]>=3
    if r.get("stage")!="report" or set(r)!={"tier","stage","report"}:return False
    report=r["report"]
    if type(report) is not dict:return False
    legacy_fields={"seed","units","frames","outcome","survivors","enemies","deployed","enemy_count"}
    siege=report.get("rules") in ("siege_v1","siege_v2","siege_v3","siege_v4")
    if set(report)!=(legacy_fields|{"rules"} if siege else legacy_fields) or (old and siege):return False
    if any(type(report[k]) is not int for k in ("seed","survivors","enemies","deployed","enemy_count")):return False
    n,m=report["deployed"],report["enemy_count"]
    if not 3<=n<=32 or not 6<=m<=(30 if siege else 16) or not 0<=report["survivors"]<=n or not 0<=report["enemies"]<=m or report["survivors"]!=s["troops"] or report["outcome"] not in ("victory","defeat"):return False
    if siege and (m!=defender_count(n,r["tier"]) or report["outcome"]=="victory" and (report["enemies"]!=0 or report["survivors"]==0)):return False
    units,frames=report["units"],report["frames"]
    if type(units) is not list or len(units)!=n+m or type(frames) is not list or not 2<=len(frames)<=(91 if siege else 37 if old else 61):return False
    if any(type(u) is not list or len(u)!=3 or u[0]!=(0 if i<n else 1) or not isinstance(u[1],str) or u[1] not in STATS or u[2]!=STATS[u[1]][0] for i,u in enumerate(units)):return False
    for frame in frames:
        if type(frame) is not list or len(frame)!=2:return False
        positions,hits=frame
        if type(positions) is not list or len(positions)!=n+m or type(hits) is not list or len(hits)>n+m:return False
        if any(type(p) is not list or len(p)!=3 or any(type(v) not in (int,float) or not -12<=v<=12 for v in p[:2]) or type(p[2]) is not int or not 0<=p[2]<=units[i][2] for i,p in enumerate(positions)):return False
        if any(type(h) is not list or len(h)!=3 or any(type(v) is not int for v in h) or not 0<=h[0]<n+m or not 0<=h[1]<n+m or not (0 if siege else 1)<=h[2]<=30 or units[h[0]][0]==units[h[1]][0] for h in hits):return False
        if siege:
            for a,b,d in hits:
                if d==0 and (units[a][1] not in ("infantry","shield") or units[b][1] not in ("infantry","shield") or [b,a,0] not in hits):return False
    return (old or surviving_roster(report)==s["roster"]) and sum(p[2]>0 for p in frames[-1][0][:n])==report["survivors"] and sum(p[2]>0 for p in frames[-1][0][n:])==report["enemies"]

class World:
    def __init__(self, path, developer=False):
        self.path = Path(path)
        self.developer = developer is True
        self.sandbox = None
        self.state = initial()
        if self.path.exists():
            try:
                state = json.loads(self.path.read_text())
                if not valid(state):
                    raise ValueError("Invalid world save")
                migrated=state["version"]==1
                if migrated:
                    state["version"]=2
                    r=state["raid"]
                    state["roster"]=surviving_roster(r["report"]) if r and r.get("stage")=="report" else roster_for(state["troops"])
                if state["raid"] and "stage" not in state["raid"]:
                    state["raid"]=None
                    state["food"]=min(cap(state),state["food"]+5)
                if migrated:
                    if not valid(state):raise ValueError("Migration failed")
                    self.save(state)
                self.state = state
            except (ValueError, TypeError, KeyError, OSError) as exc:
                raise ValueError("World save unreadable; original preserved") from exc

    def save(self, state):
        tmp = self.path.with_suffix(".tmp")
        with tmp.open("w") as f:
            json.dump(state, f, sort_keys=True, separators=(",", ":"))
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, self.path)

    def view(self, ok=True, note="", effect=None):
        s = deepcopy(self.sandbox if self.sandbox is not None else self.state)
        return dict(ok=ok, note=note, effect=effect, state=s, sandbox=self.sandbox is not None,
                    production=dict(gold=18*s["levels"]["mine"], food=8*s["levels"]["farm"], arms=3*s["levels"]["forge"]),
                    enemy_count=defender_count(s["troops"],s["raid"]["tier"]) if s["raid"] and s["raid"].get("stage")=="deploy" else None,
                    capacity=cap(s), troop_cap=7+5*s["levels"]["barracks"],
                    upgrade_costs={b:upgrade_cost(s,b) for b in BUILDINGS},
                    formation=[[role,i%8+2,i//8] for i,role in enumerate(s["roster"])] if s["raid"] and s["raid"].get("stage")=="deploy" else None)

    def dispatch(self, req):
        if type(req) is not dict:
            return self.view(False,"Invalid command")
        action=req.get("action")
        if action=="state":
            return self.view()
        if action in ("dev:open","dev:close","dev:supplies"):
            if not self.developer:
                return self.view(False,"Developer tools disabled")
            if action=="dev:open":
                if self.sandbox is None: self.sandbox=deepcopy(self.state)
            elif action=="dev:close":
                self.sandbox=None
            elif self.sandbox is not None and self.sandbox["raid"] is None:
                self.sandbox.update(gold=cap(self.sandbox),food=cap(self.sandbox),arms=cap(self.sandbox),
                                    troops=7+5*self.sandbox["levels"]["barracks"])
                self.sandbox["roster"] += roster_for(self.sandbox["troops"]-len(self.sandbox["roster"]))
            else:
                return self.view(False,"Open sandbox first")
            return self.view()
        s=deepcopy(self.sandbox if self.sandbox is not None else self.state)
        note, effect = "", None
        if s["raid"] and action not in ("raid:battle","raid:retreat","raid:return"):
            return self.view(False,"Finish or retreat from the raid")
        if action=="day":
            s["day"]+=1
            for k,n in zip(RESOURCES, (18*s["levels"]["mine"],8*s["levels"]["farm"],3*s["levels"]["forge"])):
                s[k]=min(cap(s),s[k]+n)
            note="Supplies collected"; effect="collect"
        elif action=="upgrade":
            b=req.get("building")
            if not isinstance(b,str) or b not in BUILDINGS: return self.view(False,"Unknown building")
            lvl=s["levels"][b]; cost=upgrade_cost(s,b)
            if lvl>=MAX_LEVEL: return self.view(False,"Maximum level")
            if b!="keep" and lvl>=s["levels"]["keep"]: return self.view(False,"Upgrade the keep first")
            if s["gold"]<cost: return self.view(False,"Not enough gold")
            s["gold"]-=cost; s["levels"][b]+=1
            note="Upgraded"; effect="upgrade"
        elif action=="train":
            role=req.get("role","infantry")
            if type(role) is not str or role not in STATS:return self.view(False,"Unknown troop type")
            if s["troops"]>=7+5*s["levels"]["barracks"]: return self.view(False,"Barracks full")
            if s["food"]<3 or s["arms"]<2: return self.view(False,"Requires 3 food and 2 arms")
            s["food"]-=3; s["arms"]-=2; s["troops"]+=1
            s["roster"].append(role)
            note=role.capitalize()+" trained"; effect="train"
        elif action=="raid:start":
            if s["troops"]<3 or s["food"]<5: return self.view(False,"Requires 3 rebels and 5 food")
            tier=min(5,1+s["victories"]//2)
            s["food"]-=5
            s["raid"]=dict(tier=tier,stage="deploy")
            note="Organize your army"; effect="deploy"
        elif action=="raid:retreat":
            if not s["raid"] or s["raid"]["stage"]!="deploy":return self.view(False,"No deployment to cancel")
            s["food"]=min(cap(s),s["food"]+5)
            s["raid"]=None;note="Deployment cancelled";effect="retreat"
        elif action=="raid:battle":
            if not s["raid"] or s["raid"]["stage"]!="deploy":return self.view(False,"Battle already resolved or not deployed")
            formation=req.get("formation")
            if not valid_formation(formation,s["troops"]) or [u[0] for u in formation]!=s["roster"]:return self.view(False,"Use your trained roster; only positions may change")
            report=simulate(formation,s["raid"]["tier"],s["levels"]["forge"],randbits(32))
            s["troops"]=report["survivors"];s["roster"]=surviving_roster(report)
            if report["outcome"]=="victory":
                s["victories"]+=1
                s["gold"]=min(cap(s),s["gold"]+45+10*s["raid"]["tier"])
            s["raid"]={"tier":s["raid"]["tier"],"stage":"report","report":report}
            note="Battle resolved";effect="battle"
        elif action=="raid:return":
            if not s["raid"] or s["raid"]["stage"]!="report":return self.view(False,"No completed battle")
            s["raid"]=None;note="Returned to stronghold";effect="return"
        else:
            return self.view(False,"Unknown command")
        if not valid(s): return self.view(False,"World limit reached")
        if self.sandbox is not None: self.sandbox=s
        else:
            self.save(s); self.state=s
        return self.view(True,note,effect)

_world = None

def configure(path, developer):
    global _world
    _world=World(path,developer)

def dispatch_json(raw):
    return json.dumps(_world.dispatch(json.loads(raw)), separators=(",",":"))
