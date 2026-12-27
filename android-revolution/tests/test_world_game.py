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
        r=self.ok("raid:start")
        self.assertFalse(self.call("day")["ok"])
        self.assertFalse(self.call("raid:battle",formation=[] )["ok"])
        form=r["formation"]; self.assertEqual(len(form),7)
        with patch("world_game.randbits",return_value=12345):
            r=self.ok("raid:battle",formation=form)
        report=r["state"]["raid"]["report"]
        self.assertEqual(report["outcome"],"victory")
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
        for _ in range(4):self.w.state["troops"]-=1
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
        original=self.w.state.copy();original["raid"]={"tier":1,"round":2,"enemy":8,"max_enemy":16,"last":"brace"};original["food"]=25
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
