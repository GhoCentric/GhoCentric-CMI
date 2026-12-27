# Build 06 — reusable articulated swordplay asset

- Original stylized 3D armored fighter with fixed-length two-bone elbows and knees, rigid tapered sword, shield, bow and mounted variation.
- Three authored melee clips (diagonal, horizontal, thrust), step-in, distinct wind-up and follow-through, recovery, shield bracing, stagger and falls. Sword alignment targets actual posed torso or a facing shield. This is geometry-constrained presentation, not a physics-based combat engine or motion capture.
- Sword view tracks an existing melee exchange in the real replay; wide view remains selectable. No fabricated fights or new damage events. The existing Python simulation, save format, trained-roster rules, and reward logic are byte-identical.
- Tests: fixed bone lengths, rigid blades, three distinct clips, 1,212 sampled poses; ordinary and 32-unit replays with impact geometry checks and camera toggling. Device rendering and frame rate require Android playtesting.
- Stable development signing and package; versionCode 6. No main branch or network features.
