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
        original=self.w.state.copy();original.pop("roster");original["version"]=1;original["raid"]={"tier":1,"round":2,"enemy":8,"max_enemy":16,"last":"brace"};original["food"]=25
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
        s=self.w.state.copy();s.pop("roster");s["version"]=1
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
        invalid=[u[:] for u in f];invalid[0][1]=12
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
