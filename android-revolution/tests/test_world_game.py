import json, sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"app/src/main/python"))
from world_game import World, MOVES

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
        for i in range(10):
            self.assertEqual(World(self.path).state,r["state"])
            r=self.ok("raid:move",move=MOVES[r["raid_tell"]])
            if not r["state"]["raid"]: break
        self.assertEqual(r["effect"],"victory")
        self.assertEqual(r["state"]["troops"],7)
        self.assertEqual(r["state"]["victories"],1)
        self.assertEqual(r["state"]["gold"],145)
        self.assertFalse(self.call("raid:move",move="strike")["ok"])
    def test_loss_retreat(self):
        r=self.ok("raid:start")
        while r["state"]["raid"]:
            wrong=next(m for m in MOVES.values() if m!=MOVES[r["raid_tell"]])
            r=self.ok("raid:move",move=wrong)
        self.assertEqual(r["effect"],"defeat")
        self.assertEqual(r["state"]["troops"],0)
        self.assertFalse(self.call("raid:start")["ok"])
        for _ in range(3):self.ok("train")
        self.ok("raid:start");self.assertEqual(self.ok("raid:retreat")["state"]["raid"],None)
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
