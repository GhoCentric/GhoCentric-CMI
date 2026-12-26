"""Explicit development scenarios, never used by normal campaign actions."""
from ghost.examples.ghost_revolution.demo import GhostRevolutionRun
from ghost.examples.ghost_revolution.config import LOCATIONS
from ghost.examples.ghost_revolution.dev_shortcuts import create_developer_preset_run

LIMITS = {"gold":(0,100000),"food":(0,100000),"followers":(0,10000),
          "weapons":(0,10000),"armor":(0,100),"actions":(0,999),
          "heat":(0,10),"royal_alert":(0,5),"king_control":(0,10),
          "seeds":(0,1000),"cooking_kits":(0,1000)}
PRESETS = ("fresh", "loaded", "weak_siege", "minimum_siege", "prepared_siege",
           "brutal_takeover", "honorable_takeover", "instant_king_fight",
           "instant_wounded_king_fight", "guard_duel", "camp")

def preset(name, seed=7):
    if name not in PRESETS: raise ValueError("Unknown developer scenario.")
    if name in ("fresh","loaded","guard_duel","camp"):
        g=GhostRevolutionRun(seed=seed)
        if name!="fresh":
            apply(g,{"gold":1000,"food":100,"followers":50,"weapons":40,
                     "armor":5,"actions":99,"seeds":10,"cooking_kits":10})
        if name=="guard_duel":
            # Select the original guard encounter, not a fabricated fight state.
            g.location="millcross"
            g.fight_guard()
            if g.guard_combat is None:raise ValueError("Could not create guard encounter.")
        elif name=="camp":
            g.phase="camp";g.phase_day=1;g.actions=99
        return g
    g,_=create_developer_preset_run(name,seed=seed)
    # Legacy terminal shortcuts set the total directly. Normalize its stock
    # without changing the intended strength or wound gate.
    arms=g.weapons
    for key in g.weapon_stock:g.weapon_stock[key]=0
    g.weapon_stock["sword"]=arms
    g._sync_weapon_total()
    if g.king_fight is None:g.actions=99
    return g

def apply(g, fields):
    if not isinstance(fields,dict) or not fields:raise ValueError("Choose at least one value.")
    if g.complete:raise ValueError("Load a new scenario after the ending.")
    allowed=set(LIMITS)|{"location","player_health","enemy_health","castle_timer"}
    if set(fields)-allowed:raise ValueError("Unknown developer field.")
    combat=g.guard_combat or g.king_fight
    stage=combat.get("stage") if combat else None
    active=stage in ("combat","king_phase_one","king_phase_two","elite_knight")
    values={}
    for name,value in fields.items():
        if name=="location":
            if value not in LOCATIONS or combat or g.phase!="rebellion":raise ValueError("Location jumps are available during rebellion only.")
            values[name]=value
        elif name in ("player_health","enemy_health","castle_timer"):
            if not active:raise ValueError("Combat controls require an active fight.")
            if name=="castle_timer" and not g.king_fight:raise ValueError("No castle timer in a guard fight.")
            if name=="player_health":lo,hi=1,combat["player_max_health"]
            elif name=="enemy_health":
                prefix="guard" if g.guard_combat else "elite_knight" if stage=="elite_knight" else "king"
                lo,hi=1,combat[prefix+"_max_health"]
            else:lo,hi=1,100
            if type(value) is not int or not lo<=value<=hi:raise ValueError(f"{name}: choose {lo}–{hi}.")
            values[name]=value
        else:
            lo,hi=LIMITS[name]
            if type(value) is not int or not lo<=value<=hi:raise ValueError(f"{name}: choose {lo}–{hi}.")
            values[name]=value
    if "followers" in values and values["followers"]<sum(g.role_assignments.values())+g.assignment_total():
        raise ValueError("Release assigned followers before reducing the total.")
    if "weapons" in values and values["weapons"]<g.army_weapons_issued():
        raise ValueError("Weapons cannot be reduced below those already issued.")
    # Validation above is complete before any mutation.
    for name,value in values.items():
        if name=="weapons":
            for key in g.weapon_stock:g.weapon_stock[key]=0
            g.weapon_stock["sword"]=value-g.army_weapons_issued()
            g._sync_weapon_total()
        elif name=="player_health":combat["player_health"]=value
        elif name=="enemy_health":
            prefix="guard" if g.guard_combat else "elite_knight" if stage=="elite_knight" else "king"
            combat[prefix+"_health"]=value
        elif name=="castle_timer":combat["castle_timer"]=value
        else:setattr(g,name,value)
    return "Developer changes applied. This scenario is separate from the campaign."
