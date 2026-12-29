# World Build 20 — Combat Lab paired motion
- Exact predecessor: Build 19 commit 20bb78171d273d52d8d4284a8bc944b3812136f6.
- Seven lab-only tracks: parry + counter-thrust, block, bash, finish, slash, overhead and thrust. Separate attacker and receiver poses, common timeline, explicit contacts, grounded foot goals, fixed IK segment lengths, distinct follow-through and staged collapse. Finish detachment begins at the actual head pose.
- Play once by default; optional loop with end hold, replay, pause, quarter/half/full speed, frame-step, scrub, orbit by drag, zoom, reset view, hide controls and show joint/contact markers.
- Lab does not modify raid results, resources, saves, roster or existing replay animation. Actual raid visuals remain Build 19; this is an experimental animation foundation.
- Tests sample real Three.js scene graph and exact contact keyframes, deterministic seeks, fixed-length limbs, reaction ordering and isolation. Geometry tests are not visual validation or full collision detection. No claim of Android visual quality before device review.
- Adjustable start distance, arbitration and integration into actual raids are deferred until the authored tracks pass visual review.
