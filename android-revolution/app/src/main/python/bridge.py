"""Web presentation adapter; all game effects remain in GhostRevolutionRun."""
import json
from copy import deepcopy
from ghost.examples.ghost_revolution.demo import GhostRevolutionRun
from ghost.examples.ghost_revolution.config import LOCATIONS

game = None
mode = "campaign"
developer_enabled = False
parked_campaign = None

def configure_developer(enabled):
    global developer_enabled
    developer_enabled = enabled is True
    return developer_enabled

NAMES = dict(zip(LOCATIONS, ("Hidden Base", "Ashfield", "Millcross", "Crownmarket", "Royal Castle")))
def choices(g):
    out = []
    def add(key, label, detail="", disabled=False):
        out.append(dict(id=key, label=label, detail=detail, disabled=bool(disabled)))
    if g.complete:
        return out
    guard = g.guard_combat_status()
    king = g.king_fight_status()
    if guard:
        if guard["stage"] == "down":
            add("down:leave", "Spare the guard", "Take his pay pouch")
            add("down:execute", "Execute", "The town will remember")
        else:
            for move in (["heavy","light"] if guard["free_attack"] else ["heavy","light","feint_heavy","feint_light","parry","deflect","dodge"]):
                add("guard:"+move, move.replace("_"," ").title())
            add("retreat","Break away","Royal alert will rise")
        return out
    if king:
        stage = king["stage"]
        if stage == "fate_choice":
            add("fate:jail_king","Imprison the king")
            add("fate:execute_king","Execute the king")
        elif stage == "crown_loop":
            add("retire","Retire the crown")
        elif stage in ("king_phase_one","elite_knight","king_phase_two"):
            forced = king.get("forced_response")
            moves = (list(forced.get("allowed_moves",[])) if isinstance(forced,dict)
                     else ["heavy","light"] if isinstance(king.get("parry_opening"),dict)
                     else ["light","parry","pass"] if isinstance(king.get("bait_response"),dict)
                     else ["heavy","light","feint_heavy","feint_light","parry","deflect","dodge"])
            for move in moves: add("king:"+move,move.replace("_"," ").title())
        return out
    if g.phase == "camp":
        for role, amount in g.assignments.items():
            add("assign:"+role+":1", "Assign "+role, str(amount)+" assigned · +1", g.available_workers()<1)
            if amount: add("assign:"+role+":-1", "Release "+role, str(amount)+" assigned · −1")
        add("train","Train rebels","1 food · requires 3 followers", g.actions<1 or g.followers<3 or g.food<1)
        add("day","End camp day","Collect camp output")
        return out
    event = g.public_event_summary() if g.location in g.towns else {}
    if event.get("open"):
        for key,label in [("speech","Address the crowd"),("rally","Rally the people"),("recruit","Recruit openly")]:
            add("public:"+key,label,"1 action",g.actions<1 or key in event["used_actions"])
        add("event:leave","Leave gathering")
        return out
    if g.location in g.towns:
        for k,l,d in [("work","Earn gold","Honest work"),("recruit","Recruit quietly","Grow your rebellion"),("bribe","Bribe network","Buy local support"),("seize","Seize supplies","Risk royal attention"),("rumor","Hear tavern rumors","Listen to the town")]:
            add(k,l,d+" · 1 action",g.actions<1)
        add("event:open","Public gathering","Speak to the people",event.get("completed") or g.actions<1)
        for item,cost,gain in [("bread",6,1),("meat",14,3),("vegetables",10,2)]:
            add("food:"+item,item.title(),f"{cost} gold · +{gain} food · 1 action",g.gold<cost or g.actions<1)
        for item,cost in [("sword",12),("spear",14),("shield",10),("axe",15),("bow",16),("repair",6)]:
            add("smith:"+item,item.title(),f"{cost} gold · 1 action",g.gold<cost or g.actions<1)
        for item,cost in [("seeds",8),("cooking_kit",10)]:
            add("goods:"+item,item.replace("_"," ").title(),f"{cost} gold · 1 action",g.gold<cost or g.actions<1)
        if g.has_active_guard(g.location):
            for k,l,d in [("question","Question guard","Read the guard"),("bribe_guard","Bribe guard","6 gold"),("recruit_guard","Recruit guard","Attempt defection"),("fight_guard","Challenge guard","Enter combat")]:
                add(k,l,d+" · 1 action",g.actions<1)
    if g.location == "base":
        for role,amount in g.role_assignments.items():
            add("role:"+role+":1","Assign "+role,f"{amount} assigned · +1",g.available_workers()<1)
            if amount: add("role:"+role+":-1","Release "+role,f"{amount} assigned · −1")
    for destination in LOCATIONS:
        if destination == g.location: continue
        cost=g.travel_cost(destination)
        locked=bool(g.towns.get(destination,{}).get("locked"))
        add("travel:"+destination,NAMES[destination],f"{cost} action"+("s" if cost!=1 else "")+(" · Locked down" if locked else ""),g.actions<cost or locked)
    add("day","End day",f"Consume {g.daily_food_need()} food")
    if g.phase == "rebellion":
        w=g.siege_warning()
        add("siege","Prepare siege",f"Strength {w['strength']} / {w['minimum_required']} needed")
    return out

def state(g, note="", accepted=True):
    guard=g.guard_combat_status()
    king=g.king_fight_status()
    return dict(ok=accepted, note=note, mode=mode, developer_enabled=developer_enabled, campaign_parked=parked_campaign is not None, dev_values={k:getattr(g,k) for k in ("gold","food","followers","weapons","armor","actions","heat","royal_alert","king_control","seeds","cooking_kits")} if mode=="developer" else {}, readiness=g.siege_warning(), phase=g.phase, round=g.phase_number, day=g.phase_day,
        actions=g.actions, location=g.location, location_name=NAMES[g.location], followers=g.followers,
        gold=g.gold, food=g.food, weapons=g.weapons, heat=g.heat, alert=g.royal_alert,
        food_need=g.daily_food_need(), ending=g.ending, complete=g.complete, guard=guard, king=king,
        towns={k:dict(name=v["name"],condition=g.town_condition(k),fear=v["fear"],trust=round(g.town_trust(k),3),guards=g.guard_count(k),memory=g.town_memory_label(k),locked=v["locked"]) for k,v in g.towns.items()},
        choices=choices(g))

def dispatch(request):
    global game, mode, parked_campaign
    action=request.get("action")
    if isinstance(action,str) and action.startswith("dev:"):
        if not developer_enabled:
            return state(game,"Developer mode is unavailable in this build.",False) if game else {"ok":False,"note":"Developer mode is unavailable in this build."}
        from dev_console import preset, apply
        if action=="dev:resume":
            if parked_campaign is None:return state(game,"No paused campaign.",False) if game else {"ok":False,"note":"No paused campaign."}
            game=parked_campaign;parked_campaign=None;mode="campaign"
            return state(game,"Your original campaign has resumed.")
        if action=="dev:open" or action=="dev:preset":
            try:new_game=preset(request.get("preset","fresh"))
            except (ValueError,TypeError) as exc:return state(game,str(exc),False) if game else {"ok":False,"note":str(exc)}
            if mode=="campaign" and game is not None:parked_campaign=game
            game=new_game;mode="developer"
            return state(game,"Developer sandbox loaded. Campaign progress is isolated.")
        if mode!="developer" or game is None:
            return state(game,"Open a developer sandbox first.",False) if game else {"ok":False,"note":"Open a developer sandbox first."}
        if action=="dev:apply":
            try:note=apply(game,request.get("fields"))
            except (ValueError,TypeError) as exc:return state(game,str(exc),False)
            return state(game,note)
        return state(game,"Unknown developer operation.",False)
    if action in ("start","rehearsal"):
        seed=request.get("seed",7)
        if type(seed) is not int or not 0<=seed<2**31: raise ValueError("Invalid seed")
        parked_campaign=None
        game=GhostRevolutionRun(seed=seed)
        mode="rehearsal" if action=="rehearsal" else "campaign"
        if mode=="rehearsal":
            # Separate, explicitly prepared battle scenario. Never a campaign reward.
            game.followers=40
            game.weapon_stock["sword"]=15
            game._sync_weapon_total()
            game.siege_castle()
            return state(game,"Siege rehearsal. Your prepared army has breached the castle. Read the king and survive the duel.")
        return state(game,"The rebellion begins. Travel to Ashfield, gather supporters and keep your people fed.")
    if game is None: return {"ready":True}
    g=game
    if action=="state": return state(g)
    allowed={x["id"]:x for x in choices(g)}
    if action not in allowed or allowed[action]["disabled"]:return state(g,"That action is not available right now.",False)
    g.clear_action_note()
    parts=action.split(":")
    key=parts[0]
    methods={"work":"earn_honest_gold","recruit":"recruit_quietly","bribe":"bribe_network","seize":"seize_royal_supplies","rumor":"bar_rumor","question":"question_guard","bribe_guard":"bribe_guard","recruit_guard":"recruit_guard","fight_guard":"fight_guard","retreat":"retreat_guard_combat","train":"train_rebels","siege":"siege_castle","retire":"retire_crown"}
    before_combat=deepcopy((g.guard_combat,g.king_fight)) if key in ("fight_guard","guard","retreat","down","king","fate") else None
    before=(g.gold,g.food,g.followers,g.actions,g.location,g.phase,g.phase_day)
    if key in methods: result=getattr(g,methods[key])()
    elif key=="travel": result=g.travel(parts[1])
    elif key=="food": result=g.buy_food(parts[1])
    elif key=="smith": result=g.blacksmith_buy(parts[1])
    elif key=="goods": result=g.buy_common_goods(parts[1])
    elif key=="guard": result=g.resolve_guard_combat_move(parts[1])
    elif key=="down": result=g.resolve_guard_down(parts[1])
    elif key=="king": result=g.resolve_king_fight_move(parts[1])
    elif key=="fate": result=g.choose_king_fate(parts[1])
    elif key=="public": result=getattr(g,{"speech":"speak_publicly","rally":"rally_people","recruit":"recruit_openly"}[parts[1]])()
    elif action=="event:open": result=g.begin_public_event()
    elif action=="event:leave": g.leave_public_event(); result=True
    elif key=="assign": result=g.set_assignment(parts[1],g.assignments[parts[1]]+int(parts[2]))
    elif key=="role": result=g.set_combat_role(parts[1],g.role_assignments[parts[1]]+int(parts[2]))
    elif key=="day": result=g.end_day()
    else: raise ValueError("Unknown action")
    accepted=(result is not None and result is not False) or (before_combat is not None and before_combat!=(g.guard_combat,g.king_fight))
    note=g.ending or g.last_action_note
    if key=="day" and not g.ending:
        note=("Camp day ended." if before[5]=="camp" else "Night falls. Your followers consume "+str(before[1]-g.food)+" food.")
        if g.phase!=before[5]:note+=" "+("Camp preparation begins." if g.phase=="camp" else "A new rebellion cycle begins.")
        if isinstance(result,dict) and result.get("king_response"):note+=" "+" ".join(map(str,result["king_response"]))
    if key=="travel" and accepted and not g.ending:note="You have reached "+NAMES[g.location]+"."
    if not note:note=allowed[action]["label"]+(" completed." if accepted else " is not available.")
    return state(g,note,accepted)

def dispatch_json(raw):
    return json.dumps(dispatch(json.loads(raw)),ensure_ascii=False,allow_nan=False)
