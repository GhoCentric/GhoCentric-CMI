"""Offline stronghold campaign. All progression and encounter results are saved locally."""
import json
import os
from copy import deepcopy
from pathlib import Path
from secrets import randbits
from raid_battle import valid_formation, default_formation, simulate, STATS, defender_count, RAM_DISTANCE, RAM_STRIKES, withdraw_report

BUILDINGS = ("keep", "barracks", "forge", "farm", "store", "mine", "camp")
MAX_LEVEL = 5
RESOURCES = ("gold", "food", "arms")
ROYALS = ("knight","warlord","executioner","royal_guard")
ROYAL_CAP = 12

def troop_cap(s):return 7+5*s["levels"]["barracks"]
def roster_valid(roster, roles, limit):
    return type(roster) is list and len(roster)<=limit and all(type(r) is str and r in roles for r in roster)
def legacy_initial():
    return dict(version=2, roster=roster_for(7), day=1, gold=90, food=30, arms=12, troops=7,
                victories=0, levels=dict.fromkeys(BUILDINGS, 1), raid=None)

def roster_for(n):
    return [u[0] for u in default_formation(n)]

def surviving_roster(report, start=0, stop=None):
    return [u[1] for u, pos in zip(report["units"][start:report["deployed"] if stop is None else stop], report["frames"][-1][0][start:report["deployed"] if stop is None else stop]) if pos[2]>0]

def initial():
    return dict(legacy_initial(),version=3,reserve=[],royal=[])

def cap(s):
    return 100 + s["levels"]["store"] * 100

def upgrade_cost(s, b):
    return 30 * s["levels"][b]


def valid_legacy(s):
    if type(s) is not dict or type(s.get("version")) is not int or s["version"] not in (1,2):
        return False
    old=s["version"]==1
    if set(s) != set(legacy_initial())-({"roster"} if old else set()):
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
    return valid_report(r["report"],r["tier"],s.get("roster",[""]*s["troops"]),old)

def valid_report(report,tier,roster,old=False,prior=None):
    if type(report) is not dict:return False
    legacy_fields={"seed","units","frames","outcome","survivors","enemies","deployed","enemy_count"}
    v7=report.get("rules")=="siege_v7"
    v6=v7 or report.get("rules")=="siege_v6"
    v5=v6 or report.get("rules")=="siege_v5"
    siege=v5 or report.get("rules") in ("siege_v1","siege_v2","siege_v3","siege_v4")
    if set(report)!=(legacy_fields|{"rules","ram","guards","reason","withdraw_at"}|({"joined"} if v7 else set()) if v6 else legacy_fields|{"rules","ram","guards"} if v5 else legacy_fields|{"rules"} if siege else legacy_fields) or (old and siege):return False
    if any(type(report[k]) is not int for k in ("seed","survivors","enemies","deployed","enemy_count")):return False
    n,m=report["deployed"],report["enemy_count"]
    if not 3<=n<=(64 if v7 else 32) or not 6<=m<=(30 if siege else 16) or not 0<=report["survivors"]<=n or not 0<=report["enemies"]<=m or report["survivors"]!=len(roster) or report["outcome"] not in ("victory","defeat"):return False
    if siege and (m!=(prior["enemy_count"] if prior else defender_count(n,tier)) or report["outcome"]=="victory" and (report["enemies"]!=0 or report["survivors"]==0)):return False
    units,frames=report["units"],report["frames"]
    if type(units) is not list or len(units)!=n+m or type(frames) is not list or not 2<=len(frames)<=(135 if v6 else 115 if v5 else 91 if siege else 37 if old else 61):return False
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
    if v5:
        ram,guards=report["ram"],report["guards"]
        if type(ram) is not list or type(guards) is not list or len(ram)!=len(frames) or len(guards)!=len(frames):return False
        for k,(track,g) in enumerate(zip(ram,guards)):
            if type(track) is not list or len(track)!=2 or any(type(x) is not int for x in track) or not 0<=track[0]<=RAM_DISTANCE or not 0<=track[1]<=RAM_STRIKES or track[1] and track[0]!=RAM_DISTANCE:return False
            if type(g) is not list or any(type(i) is not int or not 0<=i<n or units[i][1]!="shield" for i in g) or len(g)!=len(set(g)):return False
            if k:
                if any(not 0<=x-y<=1 for x,y in zip(track,ram[k-1])) or sum(track)-sum(ram[k-1])>1:return False
                a,b=frames[k-1],frames[k]
                if any(a[0][i][2]<=0 or a[0][j][2]<=0 for i,j,d in b[1]):return False
                if any(p[2]!=max(0,a[0][i][2]-sum(d for _,j,d in b[1] if j==i)) for i,p in enumerate(b[0])):return False
                if any(a[0][i][2]<=0 for i in g):return False
        if ram[0]!=(prior["ram"][-1] if prior else [0,0]) or guards[0] or frames[0][1]:return False
        if v7:
            if not prior:return False
            expected=[i for i,p in enumerate(prior["frames"][-1][0][:prior["deployed"]]) if p[2]>0]
            if report["joined"]!=expected or any(type(i) is not int for i in report["joined"]):return False
            split=n-len(expected)
            if not 3<=split<=32:return False
            if units[split:n]!=[prior["units"][i] for i in expected]:return False
            if [p[2] for p in frames[0][0][split:n]]!=[prior["frames"][-1][0][i][2] for i in expected]:return False
        else:split=n
        if any(p[2]!=units[i][2] for i,p in enumerate(frames[0][0][:split])):return False
        if prior:
            if units[n:]!=prior["units"][prior["deployed"]:] or frames[0][0][n:]!=prior["frames"][-1][0][prior["deployed"]:]:return False
        elif any(p[2]!=units[i][2] for i,p in enumerate(frames[0][0])):return False
        if report["outcome"]=="victory" and ram[-1]!=[RAM_DISTANCE,RAM_STRIKES]:return False
    if v6:
        reason,at=report["reason"],report["withdraw_at"]
        if reason not in ("victory","destroyed","rout","ordered","stalemate"):return False
        if (reason=="victory")!=(report["outcome"]=="victory"):return False
        if reason=="destroyed" and report["survivors"]:return False
        if at is None:
            if reason not in ("victory","destroyed"):return False
        else:
            if reason not in ("rout","ordered","stalemate") or type(at) is not int or not 0<=at<len(frames)-1:return False
            if not any(p[2] for p in frames[at][0][:n]) or not any(p[2] for p in frames[at][0][n:]):return False
            if any(track!=ram[at] for track in ram[at:]) or any(guards[at+1:]):return False
            for a,b in zip(frames[at:],frames[at+1:]):
                if any(i<n for i,j,d in b[1]) or b[0][n:]!=a[0][n:]:return False
                if any(q[1]<p[1] or q[0]!=p[0] for p,q in zip(a[0][:n],b[0][:n])):return False
            if any(p[2]>0 and p[1]<10 for p in frames[-1][0][:n]):return False
    return (old or surviving_roster(report)==roster) and sum(p[2]>0 for p in frames[-1][0][:n])==report["survivors"] and sum(p[2]>0 for p in frames[-1][0][n:])==report["enemies"]


def valid(s):
    if type(s) is not dict:return False
    if s.get("version") in (1,2):return valid_legacy(s)
    if s.get("version")!=3 or set(s)!=set(initial()):return False
    legacy={k:v for k,v in s.items() if k not in ("reserve","royal")}
    legacy["version"]=2;legacy["raid"]=None
    if not valid_legacy(legacy):return False
    if not roster_valid(s["reserve"],STATS,troop_cap(s)) or not roster_valid(s["royal"],ROYALS,ROYAL_CAP):return False
    r=s["raid"]
    if r is None:return True
    if type(r) is not dict or type(r.get("tier")) is not int or not 1<=r["tier"]<=5:return False
    if r.get("stage")=="deploy":return set(r)=={"tier","stage"} and s["troops"]>=3
    if r.get("stage")=="active":
        if set(r) not in ({"tier","stage","report"},{"tier","stage","report","first"}):return False
        report=r["report"];first=r.get("first")
        if type(report) is not dict or report.get("rules") not in ("siege_v6","siege_v7"):return False
        if "first" in r and (type(first) is not dict or first.get("rules") not in ("siege_v5","siege_v6") or first.get("outcome")!="defeat" or not valid_report(first,r["tier"],s["roster"])):return False
        if not valid_report(report,r["tier"],surviving_roster(report),prior=first):return False
        return [u[1] for u in report["units"][:report["deployed"]]]==((s["reserve"]+s["roster"] if report.get("rules")=="siege_v7" else s["reserve"]) if first else s["roster"])
    if r.get("stage")!="report":return False
    if set(r)=={"tier","stage","report"}:
        return valid_report(r["report"],r["tier"],s["roster"])
    if set(r)!={"tier","stage","report","first"}:return False
    first=r["first"]
    report=r["report"]
    if type(report) is dict and report.get("rules")=="siege_v7":
        if type(first) is not dict or first.get("rules") not in ("siege_v5","siege_v6") or first.get("outcome")!="defeat":return False
        if not valid_report(first,r["tier"],surviving_roster(first)):return False
        if not valid_report(report,r["tier"],surviving_roster(report),prior=first):return False
        split=report["deployed"]-len(report["joined"])
        return s["reserve"]==surviving_roster(report,0,split) and s["roster"]==surviving_roster(report,split)
    return (type(first) is dict and first.get("rules") in ("siege_v5","siege_v6") and first.get("outcome")=="defeat"
            and valid_report(first,r["tier"],s["roster"]) and type(r["report"]) is dict
            and r["report"].get("rules") in ("siege_v5","siege_v6") and valid_report(r["report"],r["tier"],s["reserve"],prior=first))

def can_reinforce(s):
    r=s["raid"]
    return bool(r and r.get("stage")=="report" and "first" not in r and r["report"].get("rules") in ("siege_v5","siege_v6")
                and r["report"]["outcome"]=="defeat" and len(s["reserve"])>=3 and s["food"]>=5)

def settle(s):
    r=s["raid"];report=r["report"]
    if report.get("rules")=="siege_v7":
        split=report["deployed"]-len(report["joined"])
        s["reserve"]=surviving_roster(report,0,split)
        s["roster"]=surviving_roster(report,split);s["troops"]=len(s["roster"])
    elif "first" in r:s["reserve"]=surviving_roster(report)
    else:s["troops"]=report["survivors"];s["roster"]=surviving_roster(report)
    if report["outcome"]=="victory":
        s["victories"]+=1;s["gold"]=min(cap(s),s["gold"]+45+10*r["tier"])
    r["stage"]="report"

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
                migrated=state["version"]!=3
                if state["version"]==1:
                    state["version"]=2
                    r=state["raid"]
                    state["roster"]=surviving_roster(r["report"]) if r and r.get("stage")=="report" else roster_for(state["troops"])
                if state["raid"] and "stage" not in state["raid"]:
                    state["raid"]=None
                    state["food"]=min(cap(state),state["food"]+5)
                if migrated:
                    state.update(version=3,reserve=[],royal=[])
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
                    capacity=cap(s), troop_cap=troop_cap(s), royal_cap=ROYAL_CAP, can_reinforce=can_reinforce(s),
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
                self.sandbox["reserve"] += roster_for(troop_cap(self.sandbox)-len(self.sandbox["reserve"]))
                self.sandbox["royal"] += [ROYALS[i%4] for i in range(ROYAL_CAP-len(self.sandbox["royal"]))]
            else:
                return self.view(False,"Open sandbox first")
            return self.view()
        s=deepcopy(self.sandbox if self.sandbox is not None else self.state)
        note, effect = "", None
        if s["raid"] and action not in ("raid:battle","raid:retreat","raid:return","raid:reinforce","raid:withdraw","raid:complete"):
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
            role=req.get("role","infantry");unit_group=req.get("group","assault")
            if unit_group not in ("assault","reserve","royal"):return self.view(False,"Unknown formation")
            roster=s["roster"] if unit_group=="assault" else s[unit_group]
            elite=unit_group=="royal"
            if type(role) is not str or role not in (ROYALS if elite else STATS):return self.view(False,"Unknown troop type")
            if len(roster)>=(ROYAL_CAP if elite else troop_cap(s)):return self.view(False,"Formation full")
            food,arms,gold=(6,5,15) if elite else (3,2,0)
            if s["food"]<food or s["arms"]<arms or s["gold"]<gold:return self.view(False,"Not enough training supplies")
            s["food"]-=food;s["arms"]-=arms;s["gold"]-=gold;roster.append(role)
            s["troops"]=len(s["roster"])
            note=role.replace("_"," ").capitalize()+" trained";effect="train"
        elif action=="army:swap":
            s["roster"],s["reserve"]=s["reserve"],s["roster"]
            s["troops"]=len(s["roster"])
            note="Assault and reserve swapped";effect="train"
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
            interactive=req.get("interactive") is True
            report=simulate(formation,s["raid"]["tier"],s["levels"]["forge"],randbits(32),siege=True,flow=interactive)
            s["raid"]={"tier":s["raid"]["tier"],"stage":"active" if interactive else "report","report":report}
            if not interactive:settle(s)
            note="Battle underway" if interactive else "Battle resolved";effect="battle"
        elif action=="raid:reinforce":
            if not can_reinforce(s):return self.view(False,"No reserve assault available")
            first=s["raid"]["report"];tier=s["raid"]["tier"]
            formation=[[role,i%8+2,i//8] for i,role in enumerate(s["reserve"])]
            s["food"]-=5
            interactive=req.get("interactive") is True or first.get("rules")=="siege_v6"
            report=simulate(formation,tier,s["levels"]["forge"],randbits(32),siege=True,previous=first,flow=interactive,join=interactive)
            s["raid"]={"tier":tier,"stage":"active" if interactive else "report","report":report,"first":first}
            if not interactive:settle(s)
            note="Reserve assault underway" if interactive else "Reserve assault resolved";effect="battle"
        elif action in ("raid:withdraw","raid:complete"):
            if not s["raid"] or s["raid"]["stage"]!="active":return self.view(False,"No active assault")
            if action=="raid:withdraw":
                r=s["raid"]["report"];at=req.get("frame")
                if type(at) is not int or not 0<=at<len(r["frames"])-1 or r["withdraw_at"] is not None and at>=r["withdraw_at"]:
                    return self.view(False,"Withdrawal unavailable")
                try:s["raid"]["report"]=withdraw_report(r,at,s["raid"]["tier"])
                except ValueError:return self.view(False,"Field already resolved")
            settle(s)
            note="Withdrawal ordered" if action=="raid:withdraw" else "Battle resolved";effect="withdraw" if action=="raid:withdraw" else "settled"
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
