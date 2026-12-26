import sys, json, unittest, hashlib
from pathlib import Path
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/"app/src/main/python"))
import bridge
from dev_console import PRESETS
class DeveloperTests(unittest.TestCase):
    def setUp(self):
        bridge.configure_developer(False)
        bridge.dispatch({"action":"start"})
    def call(self,a,**kwargs):
        return bridge.dispatch(dict(action=a,**kwargs))
    def assert_ok(self,s):
        self.assertTrue(s["ok"],s.get("note"))
        return s
    def test_retail_denial(self):
        before=bridge.game.snapshot()
        for action,kwargs in [("dev:open",{"preset":"loaded"}),("dev:apply",{"fields":{"gold":999}}),("dev:preset",{"preset":"instant_king_fight"}),("dev:resume",{})]:
            self.assertFalse(self.call(action,**kwargs)["ok"])
            self.assertEqual(bridge.game.snapshot(),before)
    def test_campaign_isolation(self):
        self.assert_ok(self.call("travel:ashfield"))
        self.assert_ok(self.call("work"))
        before=bridge.game.snapshot()
        bridge.configure_developer(True)
        s=self.assert_ok(self.call("dev:open",preset="loaded"))
        self.assertEqual(s["mode"],"developer")
        self.assertTrue(s["campaign_parked"])
        self.assertEqual((s["gold"],s["food"],s["actions"]),(1000,100,99))
        s=self.assert_ok(self.call("dev:apply",fields={"gold":100,"food":55,"followers":73,"weapons":500,"actions":200,"location":"crownmarket","heat":2,"royal_alert":1,"king_control":3}))
        self.assertEqual((s["gold"],s["food"],s["followers"],s["weapons"],s["actions"],s["location"]),(100,55,73,500,200,"crownmarket"))
        self.assertEqual(bridge.game.weapon_stock_total(),500)
        self.assert_ok(self.call("dev:preset",preset="instant_king_fight"))
        s=self.assert_ok(self.call("dev:apply",fields={"player_health":3,"enemy_health":4,"castle_timer":55}))
        self.assertEqual((s["king"]["player_health"],s["king"]["king_health"],s["king"]["castle_timer"]),(3,4,55))
        self.assert_ok(self.call("dev:resume"))
        self.assertEqual(bridge.game.snapshot(),before)
        self.assertFalse(self.call("dev:apply",fields={"gold":100000})["ok"])
    def test_validation_atomic(self):
        bridge.configure_developer(True)
        self.assert_ok(self.call("dev:open",preset="loaded"))
        before=bridge.game.snapshot()
        for fields in [{"gold":100,"food":-1},{"actions":True},{"location":"elsewhere"},{"badge":3},{"player_health":1},{"gold":1.5},{}]:
            self.assertFalse(self.call("dev:apply",fields=fields)["ok"])
            self.assertEqual(bridge.game.snapshot(),before)
    def test_presets(self):
        bridge.configure_developer(True)
        for name in PRESETS:
            with self.subTest(name=name):
                s=self.assert_ok(self.call("dev:preset",preset=name))
                self.assertEqual(s["mode"],"developer")
                self.assertEqual(bridge.game.weapons,bridge.game.weapon_stock_total()+bridge.game.army_weapons_issued())
                if name=="instant_king_fight":self.assertEqual(s["king"]["player_health"],10)
                if name=="instant_wounded_king_fight":self.assertEqual(s["king"]["player_health"],5)
                if name=="guard_duel":self.assertIsNotNone(s["guard"])
                if name=="camp":self.assertEqual(s["phase"],"camp")
        s=self.assert_ok(self.call("start"))
        self.assertEqual((s["mode"],s["gold"],s["followers"],s["actions"]),("campaign",20,0,6))
        self.assertFalse(s["campaign_parked"])
    def test_pins(self):
        manifest=json.loads((root/"SOURCE_MANIFEST.json").read_text())
        for record in manifest["files"]:
            p=root/("ENGINE_LICENSE" if record["path"]=="LICENSE" else "app/src/main/python/"+record["path"])
            data=p.read_bytes()
            self.assertEqual(len(data),record["size"])
            self.assertEqual(hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest(),record["sha"])
    def test_normal_play(self):
        for action in ["travel:ashfield","work","recruit","food:bread","day"]:
            self.assert_ok(self.call(action))
        self.assertEqual(self.call("state")["day"],2)
if __name__=="__main__":unittest.main(verbosity=2)
