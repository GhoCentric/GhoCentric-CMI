"""Offline stronghold campaign. All progression and encounter results are saved locally."""
import json
import os
from copy import deepcopy
from pathlib import Path

BUILDINGS = ("keep", "barracks", "forge", "farm", "store", "mine", "camp")
MAX_LEVEL = 5
TELLS = ("charge", "shield", "exposed")
MOVES = {"charge": "brace", "shield": "flank", "exposed": "strike"}
RESOURCES = ("gold", "food", "arms")

def initial():
    return dict(version=1, day=1, gold=90, food=30, arms=12, troops=7,
                victories=0, levels=dict.fromkeys(BUILDINGS, 1), raid=None)

def cap(s):
    return 100 + s["levels"]["store"] * 100

def upgrade_cost(s, b):
    return 30 * s["levels"][b]

def tell(raid):
    return TELLS[(raid["round"] + raid["tier"] - 1) % 3]

def valid(s):
    if type(s) is not dict or set(s) != set(initial()) or s["version"] != 1:
        return False
    if any(type(s[k]) is not int or not 0 <= s[k] <= 1000000
           for k in ("day", *RESOURCES, "troops", "victories")):
        return False
    if type(s["levels"]) is not dict or set(s["levels"]) != set(BUILDINGS) or any(type(v) is not int or not 1 <= v <= MAX_LEVEL for v in s["levels"].values()):
        return False
    if s["day"] < 1 or s["troops"] > 7 + 5*s["levels"]["barracks"] or any(s[k] > cap(s) for k in RESOURCES):
        return False
    r = s["raid"]
    if r is None:
        return True
    if type(r) is not dict or set(r) != {"tier","round","enemy","max_enemy","last"}:
        return False
    if any(type(r[k]) is not int for k in ("tier","round","enemy","max_enemy")):
        return False
    return 1 <= r["tier"] <= 5 and 0 <= r["round"] <= 100 and 1 <= r["enemy"] <= r["max_enemy"] == 12 + r["tier"]*4 and r["last"] in ("", "brace", "flank", "strike") and s["troops"] > 0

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
                    capacity=cap(s), troop_cap=7+5*s["levels"]["barracks"],
                    upgrade_costs={b:upgrade_cost(s,b) for b in BUILDINGS},
                    raid_tell=tell(s["raid"]) if s["raid"] else None)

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
            elif self.sandbox is not None:
                self.sandbox.update(gold=cap(self.sandbox),food=cap(self.sandbox),arms=cap(self.sandbox),
                                    troops=7+5*self.sandbox["levels"]["barracks"])
            else:
                return self.view(False,"Open sandbox first")
            return self.view()
        s=deepcopy(self.sandbox if self.sandbox is not None else self.state)
        note, effect = "", None
        if s["raid"] and action not in ("raid:move","raid:retreat"):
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
            if s["troops"]>=7+5*s["levels"]["barracks"]: return self.view(False,"Barracks full")
            if s["food"]<3 or s["arms"]<2: return self.view(False,"Requires 3 food and 2 arms")
            s["food"]-=3; s["arms"]-=2; s["troops"]+=1
            note="Rebel recruited"; effect="train"
        elif action=="raid:start":
            if s["troops"]<3 or s["food"]<5: return self.view(False,"Requires 3 rebels and 5 food")
            tier=min(5,1+s["victories"]//2)
            enemy=12+4*tier
            s["food"]-=5
            s["raid"]=dict(tier=tier,round=0,enemy=enemy,max_enemy=enemy,last="")
            note="Royal outpost"; effect="deploy"
        elif action=="raid:retreat":
            if s["raid"] is None: return self.view(False,"No active raid")
            s["raid"]=None; note="Retreated"; effect="retreat"
        elif action=="raid:move":
            r=s["raid"]; move=req.get("move")
            if not r or move not in ("brace","flank","strike"): return self.view(False,"Invalid raid action")
            good=move==MOVES[tell(r)]
            damage=(4+s["levels"]["forge"]+s["troops"]//5) if good else 1
            r["enemy"]=max(0,r["enemy"]-damage)
            r["last"]=move; r["round"]+=1
            if not good: s["troops"]=max(0,s["troops"]-1)
            note="Counter successful" if good else "One rebel lost"; effect=move
            if r["enemy"]==0:
                s["gold"]=min(cap(s),s["gold"]+45+10*r["tier"]); s["victories"]+=1;s["raid"]=None
                note="Outpost captured! Gold recovered"; effect="victory"
            elif s["troops"]==0:
                s["raid"]=None;note="Raid defeated";effect="defeat"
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
