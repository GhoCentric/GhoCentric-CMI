# Ghost Revolution — Animation quality workflow

Adopted in Build 42 for original game animations. The approved diagonal,
two-handed diagonal, overhead, standard thrust, guard and walking are protected baselines (Build 42 device acceptance). A new pose
must not change those assets without explicit review.

## Reference and blocking — before baking

1. Set a specific visual intention: readable start, anticipation, action,
   contact, follow-through and recovery. Use reference for timing, silhouette,
   balance and weight, not to copy a proprietary game animation. Record
   reference links, the decisions taken and deviations. Only use a licensed
   motion asset if its actual license permits this project.
2. Block the key poses with the actual game skeleton, armor and weapon.
   Inspect front, side and rear views; add a three-quarter view on device. Define direction from the character’s own view (+Z forward; rear-screen right is -X). Verify blade-first contact and hilt follow-through separately. Check
   the whole body and weapon silhouette, not just the position of the hands.
   A pose that reads poorly must be reworked even if numeric constraints pass.
3. Inspect the joint/socket geometry, then interpolate. Solve both grip
   sockets against one rigid weapon. Preserve foot support while the weight
   shifts; allow the heel to lift rather than twisting about a fixed ankle.
   Use independent body and weapon curves; avoid repeating the same pose
   with only different wrist positions.
4. Polish the full sequence. Review at normal speed, quarter speed and
   frame-by-frame, including the loop boundary and solid-target withdrawal.
   Check that anticipation, acceleration, contact, recoil, recovery, and
   target response feel related. Rework from the relevant blocked poses if
   this fails rather than endlessly tuning a single elbow coefficient.
5. Verify the bake, render actual mesh poses, run the regression suite
   and compare the accepted clip hashes. Validate target contact from the
   actual trajectory, not from a selected damage label.
6. Device acceptance: record motion from front/side/three-quarter at 1x and
   0.25x, test solid/yield/cut and infantry outcomes, inspect FPS/p95 and
   heat. Offline math cannot certify visual quality or Android performance.
   Do not integrate unapproved clips into campaign or cinematic combat.

## Repeatable authoring commands (development computer with Node/Blender)

From android-revolution:
```sh
node tools/bake_basic_attacks.cjs --blocks=/tmp/ghost-blocks
node tools/preview_basic_attacks.cjs /tmp/ghost-block-review --blocks=/tmp/ghost-blocks
blender -b -P tools/render_attack_preview.py -- /tmp/ghost-block-review
# Review the sparse silhouettes before baking:
node tools/bake_basic_attacks.cjs
node tools/preview_basic_attacks.cjs /tmp/ghost-motion-review --timeline
blender -b -P tools/render_attack_preview.py -- /tmp/ghost-motion-review
node tools/bake_basic_attacks.cjs --check
node tests/test_basic_attacks.cjs
node tests/test_humanoid_target.cjs
```

Block mode is a development-only stepped review, never shipped as a playable
animation. The full timeline uses original baked quaternion tracks, with the
existing lightweight Android sampling. Rendered stills are not equivalent
to checking motion. Run the full CI gates and review motion on the phone.

## Research references

- Animation Mentor, Natasha Krinsky, [How to Animate Sword Fights and Battle Sequences](https://www.animationmentor.com/blog/tutorial-animate-sword-fights-battle-sequences/): use reference and strong key poses, make action legible and give strikes weight through preparation and follow-through.
- Animation Mentor, [5 Key Steps for Effective Blocking](https://www.animationmentor.com/blog/5-key-steps-for-effective-blocking/): establish key poses and timing before interpolation and polish.
- [V Rising's Animation Layering in Unity](https://80.lv/articles/v-rising-s-animation-layering-in-unity): useful example of separating animation layers; not a requirement to change engines or copy their assets.

These are qualitative animation references. Rig-specific values are original
authoring parameters, not measured biomechanics or universal angle limits.

- For Honor, [2024 Warden follow-up showcase](https://www.reddit.com/r/forhonor/comments/1c78lq1/), and [Ubisoft release notes 2.51.0](https://www.ubisoft.com/fr-fr/game/for-honor/news-updates/1OPoKzj6XD6FuzNQAFPWOu/patch-notes-2510-for-honor): visual reference for whole-body commitment, distinct grips and readability only; no proprietary poses, tracks, meshes or timing are imported.

## Performance over exact visual symmetry (Build 44)

Mathematical tests establish feasibility and protect approved animations; they
do not score artistic quality. Use distinct load, weight transfer, contact and
settle poses, unequal phase spacing, asymmetric hip/chest timing, and variation
in the arc. Do not randomize socket positions or force textbook angles; reserve
hard constraints for contact, joint continuity, armor clearances and ground
support. Compare normal-speed skinned motion against device-accepted attacks
before promotion. References: [Animation Mentor body mechanics](https://www.animationmentor.com/blog/animation-tips-tricks-what-makes-or-breaks-a-good-body-mechanics-shot/),
[shot workflow](https://www.animationmentor.com/blog/whats-the-best-workflow-for-animating-a-shot-/),
and [animation principles](https://www.animationmentor.com/blog/tutorial-12-principles-of-animation/).

## Build 45 — paired cinematic blocking and attachment states

- Separate the approved combat guard from a calm non-combat resting stance.
  Rest is the Animation Lab default. The model and existing four accepted
  combat clips, guard and walk are not modified.
- For the new sweep-and-thrust, define side from the knight's own perspective:
  +Z forward, physical right is -X. The original Build 44 opposite-side,
  blade-first sweep is archived. Block right-side load, hilt-led travel,
  sweeping contact, opposite-side transition, second contact, and recovery
  as an original two-act cinematic sequence. Do not mirror by camera.
- New sword throw and retrieval is a stylized, fixed-opponent cinematic
  fixture, not a physical ballistics or combat outcome simulation. Define
  held, flight, embedded and reclaimed states by seek time. Maintain one
  rigid sword mesh, with continuous transform at each state boundary.
  Attach the embedded transform to the target's torso coordinate system.
  Stage the collapse, approach, brace, resistance, release and recovery.
- The hosted runtime uses named pose blocks with bounded easing, fixed-length
  limb constraints and explicit sole support. The actual skinned geometry
  can be exported for animated playblast; review the whole interaction, not
  only the initial contact. At minimum inspect the front/side/rear poses,
  60 Hz joint continuity, both contact windows, embedded local tip and
  withdrawal, continuous seek and clean mode transitions. Rework pose blocks
  if the silhouettes fail; numeric tolerances cannot establish artistic quality.
- The fixture is isolated from campaign and Paired Combat Lab. No army
  promotion until on-device visual acceptance. Target/outcome selectors
  remain for normal attacks; special cinematics intentionally use a fixed
  scripted infantry opponent and outcome for inspection.

Original game-mesh playblast (development machine):
```sh
node tools/preview_cinematic_lab.cjs /tmp/ghost-throw swordThrow 18
blender -b -P tools/render_cinematic_preview.py -- /tmp/ghost-throw
ffmpeg -framerate 18 -i /tmp/ghost-throw/frame_%04d.png -c:v libx264 -pix_fmt yuv420p /tmp/ghost-throw.mp4
node tests/test_cinematic_lab.cjs
```

Research: Animation Mentor's [stepped/spline blocking](https://www.animationmentor.com/blog/stepped-vs-spline-blocking-in-animation/),
[Natasha Krinsky combat animation](https://www.animationmentor.com/blog/tutorial-animate-sword-fights-battle-sequences/),
[Blender animated Child Of attachment](https://docs.blender.org/manual/en/latest/animation/constraints/relationship/child_of.html),
and [Unreal animation event markers](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-notifies-in-unreal-engine).
These inform the original staging and attachment-state design, not copied assets,
motion capture, historical sword-throwing technique, or measured biomechanics.

## Build 46: capture-assisted authoring
Use retargeted human motion as a performance source, not as permission to ignore authored weapon/target constraints. Keep original legal source and hashes in tools/mocap/NOTICE.md; regenerate tracks with bake_mocap.cjs. Preserve the source root displacement, use local quaternion interpolation, and blend into/out of shot-specific poses. The accepted walk is frozen independently of the authored sequences; validate capture ground clearance using skinned vertices rather than treating a procedural solver residual as proof of captured foot contact. Keep device acceptance separate from offline continuity and framing checks.
