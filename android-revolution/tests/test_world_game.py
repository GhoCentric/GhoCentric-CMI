import json, sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"app/src/main/python"))
from world_game import World
from raid_battle import default_formation, simulate, valid_formation
from unittest.mock import patch

class WorldTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.path=Path(self.tmp.name)/"save.json"
        self.w=World(self.path,True)
    def tearDown(self): self.tmp.cleanup()
    def call(self,action,**kwargs): return self.w.dispatch(dict(action=action,**kwargs))
    def ok(self,action,**kwargs):
        result=self.call(action,**kwargs); self.assertTrue(result["ok"],result);return result
    def test_progress_and_reload(self):
        self.assertFalse(self.call("upgrade",building="mine")["ok"])
        self.ok("upgrade",building="keep")
        self.ok("upgrade",building="mine")
        self.ok("train"); state=self.ok("day")["state"]
        self.assertEqual((state["gold"],state["troops"],state["day"]),(66,8,2))
        self.assertEqual(World(self.path).state,state)
    def test_raid_and_rewards(self):
        self.ok("train")
        r=self.ok("raid:start")
        self.assertFalse(self.call("day")["ok"])
        self.assertFalse(self.call("raid:battle",formation=[] )["ok"])
        form=r["formation"]; self.assertEqual(len(form),8)
        with patch("world_game.randbits",return_value=12345):
            r=self.ok("raid:battle",formation=form)
        report=r["state"]["raid"]["report"]
        self.assertEqual(report["outcome"],"victory");self.assertEqual(report["enemies"],0)
        self.assertEqual(r["state"]["troops"],report["survivors"])
        self.assertEqual(r["state"]["victories"],1)
        self.assertEqual(r["state"]["gold"],145)
        self.assertEqual(World(self.path).state,r["state"])
        original=self.path.read_bytes()
        self.assertFalse(self.call("raid:battle",formation=form)["ok"])
        self.assertEqual(self.path.read_bytes(),original)
        self.ok("raid:return")
        while self.w.state["troops"]<3:self.ok("train")
        self.ok("raid:start"); self.ok("raid:retreat")
    def test_loss_retreat(self):
        self.w.state["troops"]=3;self.w.state["roster"]=self.w.state["roster"][:3]
        r=self.ok("raid:start")
        with patch("world_game.randbits",return_value=1):
            r=self.ok("raid:battle",formation=r["formation"])
        self.assertEqual(r["state"]["raid"]["report"]["outcome"],"defeat")
        self.assertEqual(r["state"]["victories"],0)
        self.ok("raid:return")
        while self.w.state["troops"]<3:self.ok("train")
        before=self.w.state["food"];self.ok("raid:start");self.ok("raid:retreat")
        self.assertEqual(self.w.state["food"],before)
    def test_old_active_migration(self):
        original=self.w.state.copy();original.pop("roster");original.pop("reserve");original.pop("royal");original["version"]=1;original["raid"]={"tier":1,"round":2,"enemy":8,"max_enemy":16,"last":"brace"};original["food"]=25
        self.w.save(original);reloaded=World(self.path)
        self.assertIsNone(reloaded.state["raid"]);self.assertEqual(reloaded.state["food"],30)
        self.assertEqual(reloaded.state["troops"],original["troops"])
    def test_formation_and_seed(self):
        f=default_formation(7)
        self.assertTrue(valid_formation(f,7))
        self.assertFalse(valid_formation(f[:-1]+[f[0]],7))
        self.assertFalse(valid_formation([["shield",True,0]]+f[1:],7))
        r=simulate(f,1,1,6)
        self.assertEqual(r,simulate(f,1,1,6))
        self.assertNotEqual(r,simulate(f,1,1,7))
        self.assertNotEqual(r,simulate(f,1,4,6))
        changed=[u[:] for u in f];changed[0][0]="archer"
        self.assertNotEqual(r["frames"],simulate(changed,1,1,6)["frames"])
        self.assertGreater(len(r["frames"]),2)
        self.assertTrue(any(frame[1] for frame in r["frames"]))
    def test_sandbox(self):
        self.ok("day"); original=self.path.read_bytes()
        self.ok("dev:open"); self.ok("dev:supplies"); self.ok("upgrade",building="keep")
        self.ok("raid:start"); self.ok("raid:retreat")
        self.assertEqual(self.path.read_bytes(),original)
        self.assertEqual(self.ok("dev:close")["state"],json.loads(original))
        other=World(self.path)
        self.assertFalse(other.dispatch({"action":"dev:open"})["ok"])
    def test_roster_training_and_immutable_deployment(self):
        for role in ("archer","shield","cavalry","infantry"):
            self.ok("train",role=role)
        self.assertEqual(self.w.state["roster"][-4:],["archer","shield","cavalry","infantry"])
        before=self.path.read_bytes()
        self.assertFalse(self.call("train",role="wizard")["ok"])
        self.assertEqual(self.path.read_bytes(),before)
        f=self.ok("raid:start")["formation"]
        self.assertEqual([u[0] for u in f],self.w.state["roster"])
        before=self.path.read_bytes()
        changed=[u[:] for u in f];changed[0][0]="archer"
        self.assertFalse(self.call("raid:battle",formation=changed)["ok"])
        self.assertFalse(self.call("train",role="shield")["ok"])
        self.assertEqual(self.path.read_bytes(),before)
        f[0][1:]=[7,3]
        with patch("world_game.randbits",return_value=3):
            result=self.ok("raid:battle",formation=f)["state"]
        from world_game import surviving_roster
        self.assertEqual(result["roster"],surviving_roster(result["raid"]["report"]))
        self.assertEqual(World(self.path).state,result)
        self.ok("raid:return")
        self.assertEqual(self.w.state["roster"],result["roster"])
    def test_old_report_migration(self):
        from world_game import surviving_roster
        r=json.loads((Path(__file__).parent/"legacy_battle_report.json").read_text())
        self.assertLessEqual(len(r["frames"]),37)
        s=self.w.state.copy();s.pop("roster");s.pop("reserve");s.pop("royal");s["version"]=1
        s["troops"]=r["survivors"];s["raid"]={"tier":1,"stage":"report","report":r}
        self.w.save(s)
        migrated=World(self.path).state
        self.assertEqual(migrated["roster"],surviving_roster(r))
        self.assertEqual(migrated["raid"]["report"],r)
        self.assertEqual(migrated["gold"],s["gold"])
        self.assertEqual(World(self.path).state,migrated)
    def test_siege_rules_and_legacy_report(self):
        from raid_battle import defender_count
        from world_game import valid
        self.assertEqual(defender_count(32,4),25)
        r=simulate(default_formation(32),4,5,12345)
        self.assertEqual(r["outcome"],"victory");self.assertEqual(r["enemies"],0)
        self.assertTrue(any(h[2]==0 for f in r["frames"] for h in f[1]))
        for a,b in zip(r["frames"],r["frames"][1:]):
            for i,p in enumerate(b[0]):
                self.assertEqual(p[2],max(0,a[0][i][2]-sum(h[2] for h in b[1] if h[1]==i)))
        legacy=json.loads((Path(__file__).parent/"legacy_battle_report.json").read_text())
        from world_game import surviving_roster
        s=self.w.state.copy();s["roster"]=surviving_roster(legacy);s["troops"]=legacy["survivors"];s["raid"]={"tier":1,"stage":"report","report":legacy}
        self.assertTrue(valid(s));self.w.save(s);self.assertEqual(World(self.path).state,s)
    def test_build09_report_preserved(self):
        from world_game import surviving_roster,valid
        r=json.loads((Path(__file__).parent/"build09_battle_report.json").read_text())
        self.assertEqual(r["rules"],"siege_v2")
        state=self.w.state.copy()
        state.update(troops=r["survivors"],roster=surviving_roster(r),raid={"tier":1,"stage":"report","report":r})
        self.assertTrue(valid(state));self.w.save(state)
        previous=self.path.read_bytes()
        reloaded=World(self.path)
        self.assertEqual(reloaded.state,state)
        self.assertEqual(self.path.read_bytes(),previous)
        self.assertTrue(reloaded.dispatch({"action":"raid:return"})["ok"])
        self.assertEqual(reloaded.state["roster"],state["roster"])
    def test_extended_deployment(self):
        f=default_formation(32)
        self.assertTrue(valid_formation(f,32))
        f[0][1:]=[11,3]
        self.assertTrue(valid_formation(f,32))
        invalid=[u[:] for u in f];invalid[0][1]=13
        self.assertFalse(valid_formation(invalid,32))
        invalid[0][1]=-1
        self.assertFalse(valid_formation(invalid,32))
        report=simulate(f,4,5,12345)
        self.assertAlmostEqual(report["frames"][0][0][0][0],9.9,places=2)
        self.assertEqual([u[1] for u in report["units"][:32]],[u[0] for u in f])
    def test_mixed_melee_and_wall_archers(self):
        from collections import Counter
        from raid_battle import wall_slots, STATS
        n=32
        r=simulate(default_formation(n),4,5,12345)
        self.assertEqual(r["rules"],"siege_v4")
        self.assertEqual(r["outcome"],"victory")
        self.assertGreater(STATS["cavalry"][4],2*STATS["infantry"][4])
        wall=[n+i for i in wall_slots(r["enemy_count"])]
        self.assertEqual(len(wall),2)
        self.assertTrue(all(r["frames"][0][0][i][1]==-12 for i in wall))
        self.assertEqual([r["frames"][0][0][i][0] for i in wall],[-4.8,4.8])
        wall_shots=0; bashes=0; last_arrow={}
        from raid_battle import ARCHER_RECOVERY, TOWER_DESCENT
        for turn,(a,b) in enumerate(zip(r["frames"],r["frames"][1:])):
            melee=Counter(j for i,j,d in b[1] if r["units"][i][1]!="archer")
            self.assertLessEqual(max(melee.values(),default=0),2)
            for i,j,d in b[1]:
                if r["units"][i][1]=="archer":
                    self.assertGreaterEqual(turn-last_arrow.get(i,-ARCHER_RECOVERY),ARCHER_RECOVERY)
                    last_arrow[i]=turn
                if i in wall and a[0][i][1]==-12 and d>0:wall_shots+=1
                if r["units"][i][1]=="shield" and d>0 and (turn+i)%3==0:bashes+=1
            for i in wall:
                if a[0][i][1]==-12:
                    if a[0][i][2]>0 and b[0][i][1]!=-12:
                        self.assertEqual(b[0][i][1],TOWER_DESCENT[0])
                        self.assertFalse(any(p[2]>0 for j,p in enumerate(a[0]) if j>=n and j not in wall))
                    self.assertTrue(all(r["units"][h[0]][1]=="archer" for h in b[1] if h[1]==i))
        for i in wall:
            stages=list(dict.fromkeys(f[0][i][1] for f in r["frames"]))
            if len(stages)>1:self.assertEqual(stages[:5],[-12,*TOWER_DESCENT])
            else:self.assertEqual(r["frames"][-1][0][i][2],0)
            for before,after in zip(r["frames"],r["frames"][1:]):
                if before[0][i][1] in TOWER_DESCENT[:-1]:
                    self.assertFalse(any(h[0]==i or h[1]==i for h in after[1]))
        self.assertGreater(wall_shots,0)
        self.assertGreater(bashes,0)
        self.assertTrue(all(r["frames"][-1][0][i][2]==0 for i in wall))
        print("MIXED_MELEE_WALL_SHOTS",wall_shots,"SHIELD_BASHES",bashes)
    def test_build10_report_preserved(self):
        from world_game import surviving_roster,valid
        r=json.loads((Path(__file__).parent/"build10_battle_report.json").read_text())
        self.assertEqual(r["rules"],"siege_v3")
        state=self.w.state.copy()
        state.update(troops=r["survivors"],roster=surviving_roster(r),raid={"tier":1,"stage":"report","report":r})
        self.assertTrue(valid(state));self.w.save(state)
        raw=self.path.read_bytes()
        self.assertEqual(World(self.path).state,state)
        self.assertEqual(self.path.read_bytes(),raw)
    def test_mixed_battlefield_counterfire_and_fallback(self):
        from collections import Counter
        from raid_battle import shot_distance,TOWER_HEIGHT,TOWER_COUNTER_RANGE,TOWER_DESCENT,wall_slots
        self.assertAlmostEqual(shot_distance((0,0),(0,0),False,True),TOWER_HEIGHT)
        self.assertGreater(shot_distance((0,0),(TOWER_COUNTER_RANGE,0),False,True),TOWER_COUNTER_RANGE)
        r=simulate(default_formation(32),4,5,12345)
        mixed=double=deep=False
        for a,b in zip(r["frames"],r["frames"][1:]):
            melee=[(i,j) for i,j,d in b[1] if r["units"][i][1]!="archer"]
            mid=[((a[0][i][0]+a[0][j][0])/2,(a[0][i][1]+a[0][j][1])/2) for i,j in melee]
            if not mid:continue
            core={u for (i,j),(x,z) in zip(melee,mid) if abs(x)<3.8 for u in (i,j)}
            mixed |= sum(i<32 for i in core)>=3 and sum(i>=32 for i in core)>=3 and any(abs(x)>4 for x,z in mid)
            deep |= max(z for x,z in mid)-min(z for x,z in mid)>6
            double |= max(Counter(j for i,j in melee).values())==2
        self.assertTrue(mixed);self.assertTrue(deep);self.assertTrue(double)
        # Arrows hit a genuine elevated target, with vertical range accounted for.
        small=simulate(default_formation(8),1,1,12345)
        tower=[8+i for i in wall_slots(small["enemy_count"])]
        shots=[(a,i,j) for a,b in zip(small["frames"],small["frames"][1:]) for i,j,d in b[1]
               if j in tower and a[0][j][1]==-12 and d>0]
        self.assertTrue(shots)
        for a,i,j in shots:
            self.assertEqual(small["units"][i][1],"archer")
            self.assertLessEqual(shot_distance(a[0][i],a[0][j],False,True),TOWER_COUNTER_RANGE+.02)
        melee_only=simulate([["infantry" if i%2 else "shield",i%12,i//12] for i in range(32)],4,5,12345)
        self.assertEqual(melee_only["outcome"],"victory")
        for j in [32+i for i in wall_slots(melee_only["enemy_count"])]:
            self.assertEqual(list(dict.fromkeys(f[0][j][1] for f in melee_only["frames"]))[:5],[-12,*TOWER_DESCENT])
        print("MIXED_ENGAGEMENTS=PASS central+flanks, depth span >6, 2v1; ELEVATED_COUNTER_SHOTS",len(shots))
    def test_v4_replay_matrix(self):
        from collections import Counter
        from raid_battle import ARCHER_RECOVERY
        for n,tier,forge in [(3,1,1),(8,1,1),(16,3,2),(32,4,5),(32,5,2)]:
            for seed in (1,5,12345):
                r=simulate(default_formation(n),tier,forge,seed)
                self.assertEqual(r,simulate(default_formation(n),tier,forge,seed))
                shots={}
                for k,(a,b) in enumerate(zip(r["frames"],r["frames"][1:])):
                    self.assertEqual(len({i for i,j,d in b[1]}),len(b[1]))
                    self.assertLessEqual(max(Counter(j for i,j,d in b[1] if r["units"][i][1]!="archer").values(),default=0),2)
                    for i,j,d in b[1]:
                        self.assertGreater(a[0][i][2],0);self.assertGreater(a[0][j][2],0)
                        if r["units"][i][1]=="archer":
                            self.assertGreaterEqual(k-shots.get(i,-ARCHER_RECOVERY),ARCHER_RECOVERY);shots[i]=k
                    for i,p in enumerate(b[0]):
                        self.assertEqual(p[2],max(0,a[0][i][2]-sum(d for a0,j,d in b[1] if j==i)))
                        self.assertTrue(-12<=p[0]<=12 and -12<=p[1]<=12)
        print("V4_REPLAY_MATRIX=PASS 15 deterministic battle pairs, damage accounting and ranged cooldown")
    def test_v2_migration_preserves_roster_resources_and_report(self):
        from world_game import legacy_initial
        s=legacy_initial();s.update(day=211,gold=155,food=125,arms=150,victories=17)
        s["levels"].update(keep=5,barracks=5,forge=5)
        s["roster"]=["shield","archer"]*16;s["troops"]=32
        self.w.save(s);w=World(self.path)
        self.assertEqual(w.state,dict(s,version=3,reserve=[],royal=[]))
        self.assertEqual(World(self.path).state,w.state)

    def test_build11_active_report_migration(self):
        from world_game import legacy_initial,surviving_roster
        r=json.loads((Path(__file__).parent/"build11_battle_report.json").read_text())
        s=legacy_initial();s["levels"].update(keep=5,barracks=5);s.update(troops=r["survivors"],roster=surviving_roster(r),raid={"tier":3,"stage":"report","report":r})
        self.w.save(s);w=World(self.path)
        self.assertEqual(w.state,dict(s,version=3,reserve=[],royal=[]))
        self.assertFalse(w.view()["can_reinforce"]);self.assertTrue(w.dispatch({"action":"raid:return"})["ok"])

    def test_reported_zero_food_recovery_full_independent_armies(self):
        from world_game import roster_for, ROYALS, valid
        s=self.w.state
        s.update(troops=10,roster=roster_for(10),reserve=roster_for(16),royal=list(ROYALS)*3,
                 gold=20,food=0,arms=58,day=211,victories=18)
        s["levels"].update(keep=5,barracks=5)
        self.w.save(s);self.w=World(self.path,True)
        original=self.path.read_bytes()
        for group in ("assault","reserve"):
            self.assertFalse(self.call("train",group=group,role="infantry")["ok"])
        self.assertFalse(self.call("raid:start")["ok"])
        self.assertEqual(self.path.read_bytes(),original)
        # Collect actual production, no grants or modifications to the economy.
        for _ in range(16):self.ok("day")
        for i in range(22):self.ok("train",group="assault",role="infantry")
        for i in range(16):self.ok("train",group="reserve",role="shield")
        state=self.w.state
        self.assertEqual((state["troops"],len(state["roster"]),len(state["reserve"]),len(state["royal"])),(32,32,32,12))
        self.assertEqual(state["food"],14)
        self.assertTrue(valid(state));self.assertEqual(World(self.path).state,state)
        raw=self.path.read_bytes()
        for group in ("assault","reserve","royal"):
            role="knight" if group=="royal" else "infantry"
            self.assertFalse(self.call("train",group=group,role=role)["ok"])
        self.assertEqual(self.path.read_bytes(),raw)
        form=self.ok("raid:start")["formation"]
        self.assertEqual(len(form),32);self.assertEqual(len(self.w.state["reserve"]),32)
        self.ok("raid:retreat");self.assertEqual(self.w.state["food"],14)

    def test_independent_training_and_swap(self):
        self.ok("train",role="archer",group="reserve")
        self.ok("train",role="knight",group="royal")
        s=self.w.state
        self.assertEqual((s["troops"],s["reserve"],s["royal"]),(7,["archer"],["knight"]))
        self.assertEqual((s["gold"],s["food"],s["arms"]),(75,21,5))
        raw=self.path.read_bytes()
        for req in (dict(role="knight",group="reserve"),dict(role="archer",group="royal"),dict(role="archer",group="unknown")):
            self.assertFalse(self.call("train",**req)["ok"]);self.assertEqual(self.path.read_bytes(),raw)
        self.ok("army:swap")
        self.assertEqual(self.w.state["roster"],["archer"]);self.assertEqual(len(self.w.state["reserve"]),7)
        self.assertEqual(World(self.path).state,self.w.state)

    def test_v5_second_assault_retains_wounds_positions_deaths_and_ram(self):
        from world_game import roster_for,valid
        from copy import deepcopy
        s=self.w.state;s.update(troops=5,roster=roster_for(5),reserve=roster_for(32),royal=["knight","royal_guard"],food=100)
        s["levels"].update(keep=5,barracks=5)
        f=self.ok("raid:start")["formation"]
        with patch("world_game.randbits",return_value=12345):
            a=self.ok("raid:battle",formation=f)
        first=a["state"]["raid"]["report"];self.assertEqual(first["outcome"],"defeat");self.assertTrue(a["can_reinforce"])
        self.assertLess(first["enemies"],first["enemy_count"]);self.assertGreater(first["ram"][-1][0],0)
        self.assertEqual(a["state"]["victories"],0);self.assertEqual(a["state"]["reserve"],roster_for(32))
        self.w=World(self.path,True)
        with patch("world_game.randbits",return_value=12345):
            b=self.ok("raid:reinforce")
        second=b["state"]["raid"]["report"]
        self.assertEqual(second["outcome"],"victory")
        self.assertEqual(second["frames"][0][0][32:],first["frames"][-1][0][5:])
        self.assertEqual(second["ram"][0],first["ram"][-1]);self.assertEqual(second["ram"][-1],[20,3])
        self.assertEqual(b["state"]["roster"],a["state"]["roster"]);self.assertEqual(b["state"]["royal"],s["royal"])
        self.assertEqual(b["state"]["victories"],1);self.assertEqual(b["state"]["gold"],145)
        self.assertEqual(b["state"]["food"],90);self.assertFalse(b["can_reinforce"])
        self.assertEqual(World(self.path).state,b["state"])
        raw=self.path.read_bytes();self.assertFalse(self.call("raid:reinforce")["ok"]);self.assertEqual(self.path.read_bytes(),raw)
        forged=deepcopy(b["state"]);forged["raid"]["report"]["ram"][0]=[0,0];self.assertFalse(valid(forged))
        forged=deepcopy(b["state"]);forged["raid"]["report"]["frames"][0][0][32][2]=15;self.assertFalse(valid(forged))
        self.ok("raid:return");self.assertIsNone(self.w.state["raid"])

    def test_v5_second_defeat_forces_retreat_royals_safe(self):
        from world_game import roster_for
        s=self.w.state;s.update(troops=3,roster=roster_for(3),reserve=roster_for(3),royal=["executioner"],victories=8)
        f=self.ok("raid:start")["formation"]
        with patch("world_game.randbits",return_value=1):
            a=self.ok("raid:battle",formation=f);b=self.ok("raid:reinforce")
        self.assertTrue(a["can_reinforce"]);self.assertFalse(b["can_reinforce"])
        self.assertEqual(b["state"]["raid"]["report"]["outcome"],"defeat")
        self.assertEqual(b["state"]["royal"],["executioner"]);self.assertEqual(b["state"]["victories"],8)
        self.assertFalse(self.call("raid:reinforce")["ok"]);self.ok("raid:return")

    def test_v5_guard_counterfire_and_trace_matrix(self):
        from world_game import valid_report,surviving_roster
        from raid_battle import shot_distance,TOWER_COUNTER_RANGE
        guarded=counter=0
        for n,tier,forge in ((8,1,1),(32,4,5),(32,5,1),(3,5,1)):
            for seed in (1,12345):
                r=simulate(default_formation(n),tier,forge,seed,siege=True)
                self.assertEqual(r,simulate(default_formation(n),tier,forge,seed,siege=True))
                self.assertTrue(valid_report(r,tier,surviving_roster(r)))
                guarded+=sum(len(g) for g in r["guards"])
                for a,b in zip(r["frames"],r["frames"][1:]):
                    for i,j,d in b[1]:
                        if i<n<=j and a[0][j][1]==-12:
                            self.assertEqual(r["units"][i][1],"archer")
                            self.assertLessEqual(shot_distance(a[0][i],a[0][j],False,True),TOWER_COUNTER_RANGE+.02)
                            counter+=1
        self.assertGreater(guarded,0);self.assertGreater(counter,0)
        print("V5_GUARD_FRAMES",guarded,"TOWER_COUNTER_SHOTS",counter)

    def test_v6_actual_clash_routes_and_deterministic_trace(self):
        from raid_battle import simulate, default_formation
        from world_game import valid_report, surviving_roster
        for seed in (0,1,4,12345):
            for forge in (1,3,5):
                r=simulate(default_formation(32),5,forge,seed,siege=True,flow=True)
                self.assertEqual(r,simulate(default_formation(32),5,forge,seed,siege=True,flow=True))
                self.assertTrue(valid_report(r,5,surviving_roster(r)))
                first=next(k for k,f in enumerate(r["frames"]) if any(r["units"][i][1] in ("infantry","shield") and r["units"][j][1] in ("infantry","shield") for i,j,d in f[1]))
                self.assertLessEqual(first,5)
                if forge==1:
                    self.assertEqual(r["reason"],"rout")
                    at=r["withdraw_at"]
                    a,b=(sum(p[2]>0 for p in r["frames"][at][0][sl]) for sl in (slice(32),slice(32,None)))
                    self.assertTrue(1<=a<=3 and b>=max(6,3*a))
                    self.assertTrue(any(4<=sum(p[2]>0 for p in f[0][:32])<=8 for f in r["frames"][:at]))
                    self.assertTrue(any(q[1]>p[1] for f,g in zip(r["frames"][at:],r["frames"][at+1:]) for p,q in zip(f[0][:32],g[0][:32])))
                    self.assertTrue(all(p[1]>=10 for p in r["frames"][-1][0][:32] if p[2]>0))
        print("V6_CLASH_ROUT=PASS 12 deterministic matches, actual contact, fight past old cutoff and rearward retreat")

    def test_v6_pending_withdrawal_commit_and_reload(self):
        from world_game import roster_for,valid
        s=self.w.state;s.update(troops=32,roster=roster_for(32),reserve=roster_for(32),royal=["knight"],food=100)
        s["levels"].update(keep=5,barracks=5,forge=5)
        f=self.ok("raid:start")["formation"]
        with patch("world_game.randbits",return_value=12345):
            a=self.ok("raid:battle",formation=f,interactive=True)
        r=a["state"]["raid"]["report"]
        self.assertEqual(a["state"]["raid"]["stage"],"active")
        self.assertEqual(a["state"]["roster"],roster_for(32));self.assertEqual(a["state"]["victories"],0)
        self.assertEqual(a["state"]["gold"],90)
        self.w=World(self.path,True);self.assertEqual(self.w.state,a["state"])
        raw=self.path.read_bytes()
        for action,data in [("raid:return",{}),("raid:reinforce",{}),("raid:withdraw",{"frame":-1}),("raid:withdraw",{"frame":True}),("raid:withdraw",{"frame":len(r["frames"])-1})]:
            self.assertFalse(self.call(action,**data)["ok"]);self.assertEqual(self.path.read_bytes(),raw)
        b=self.ok("raid:withdraw",frame=5);first=b["state"]["raid"]["report"]
        self.assertEqual(first["reason"],"ordered");self.assertEqual(first["frames"][:6],r["frames"][:6]);self.assertEqual(first["ram"][:6],r["ram"][:6])
        self.assertEqual(b["state"]["victories"],0);self.assertEqual(b["state"]["gold"],90);self.assertTrue(b["can_reinforce"])
        self.assertEqual(b["state"]["raid"]["stage"],"report")
        self.assertEqual(b["state"]["troops"],first["survivors"])
        self.assertEqual(b["state"]["reserve"],roster_for(32));self.assertEqual(b["state"]["royal"],["knight"])
        self.assertTrue(valid(b["state"]));self.w=World(self.path,True)
        raw=self.path.read_bytes();self.assertFalse(self.call("raid:complete")["ok"]);self.assertEqual(self.path.read_bytes(),raw)
        with patch("world_game.randbits",return_value=12345):
            c=self.ok("raid:reinforce",interactive=True)
        second=c["state"]["raid"]["report"]
        self.assertEqual(second["deployed"],32+first["survivors"])
        self.assertEqual(second["frames"][0][0][second["deployed"]:],first["frames"][-1][0][32:]);self.assertEqual(second["ram"][0],first["ram"][-1])
        self.assertEqual([p[2] for p in second["frames"][0][0][32:second["deployed"]]],[first["frames"][-1][0][i][2] for i in second["joined"]])
        self.assertEqual(second["joined"],[i for i,p in enumerate(first["frames"][-1][0][:32]) if p[2]>0])
        self.assertEqual([u[1] for u in second["units"][32:second["deployed"]]],b["state"]["roster"])
        from copy import deepcopy
        corrupt=deepcopy(c["state"]);corrupt["raid"]["report"]["joined"][0]=-1;self.assertFalse(valid(corrupt))
        self.assertEqual(World(self.path).state,c["state"])
        self.assertEqual(c["state"]["reserve"],roster_for(32));self.assertEqual(c["state"]["victories"],0)
        d=self.ok("raid:complete");self.assertEqual(d["state"]["raid"]["stage"],"report")
        self.assertEqual(d["state"]["victories"],int(second["outcome"]=="victory"))
        self.assertEqual(d["state"]["roster"],[u[1] for i,u in enumerate(second["units"]) if 32<=i<second["deployed"] and second["frames"][-1][0][i][2]>0]);self.assertEqual(d["state"]["royal"],["knight"])
        self.assertEqual(d["state"]["troops"]+len(d["state"]["reserve"]),second["survivors"])
        self.assertFalse(d["can_reinforce"]);self.assertFalse(self.call("raid:complete")["ok"])
        self.assertEqual(World(self.path).state,d["state"])
        print("V6_WITHDRAWAL=PASS saved pending plan, invalid requests atomic, carried wounds/deaths/ram, single reward")

    def test_build19_center_and_full_combined_roster(self):
        from world_game import valid, roster_for
        f=default_formation(32);f[0][1:]=[6,3]
        # ensure unique center tile
        for u in f[1:]:
            if u[1:]==[6,3]:u[1:]=[12,3]
        self.assertTrue(valid_formation(f,32))
        r=simulate(f,5,5,12345,siege=True,flow=True)
        self.assertEqual(r["frames"][0][0][0][0],0)
        s=self.w.state;s.update(troops=32,roster=roster_for(32),reserve=roster_for(32),royal=["knight"],food=100)
        s["levels"].update(keep=5,barracks=5,forge=5)
        f=self.ok("raid:start")["formation"]
        with patch("world_game.randbits",return_value=12345):
            self.ok("raid:battle",formation=f,interactive=True)
            a=self.ok("raid:withdraw",frame=0)
            b=self.ok("raid:reinforce",interactive=True)
        first=a["state"]["raid"]["report"];r=b["state"]["raid"]["report"]
        self.assertEqual(first["survivors"],32)
        self.assertEqual(r["deployed"],64)
        self.assertEqual(len(r["joined"]),32)
        self.assertTrue(any(i>=32 and i<64 for frame in r["frames"] for i,j,d in frame[1]),"joined soldiers must actually fight")
        self.assertTrue(valid(b["state"]))
        c=self.ok("raid:complete")
        self.assertEqual(c["state"]["troops"]+len(c["state"]["reserve"]),r["survivors"])
        self.assertEqual(c["state"]["royal"],["knight"])
        self.assertTrue(valid(c["state"]))
        self.assertFalse(c["can_reinforce"])

    def test_v6_withdraw_during_reserve_forces_return(self):
        from world_game import roster_for
        s=self.w.state;s.update(troops=12,roster=roster_for(12),reserve=roster_for(12),royal=["knight"],food=100)
        f=self.ok("raid:start")["formation"]
        self.ok("raid:battle",formation=f,interactive=True)
        self.ok("raid:withdraw",frame=0)
        self.ok("raid:reinforce",interactive=True)
        r=self.ok("raid:withdraw",frame=0)
        self.assertFalse(r["can_reinforce"]);self.assertEqual(r["state"]["royal"],["knight"])
        self.assertFalse(self.call("raid:reinforce")["ok"]);self.ok("raid:return")

    def test_bad_save_preserved(self):
        self.path.write_text('{"version":1}')
        with self.assertRaises(ValueError): World(self.path)
        self.assertEqual(self.path.read_text(),'{"version":1}')
    def test_declines_without_writes(self):
        self.ok("day"); original=self.path.read_bytes()
        for r in ({"action":"upgrade","building":[]},{"action":"garbage"},{"action":"raid:move","move":"brace"}):
            self.assertFalse(self.w.dispatch(r)["ok"])
            self.assertEqual(self.path.read_bytes(),original)
if __name__=="__main__": unittest.main(verbosity=2)
