# World Build 24 — Enclosed knight and sweeping cinematic cut

Exact predecessor: Build 23 commit `40cb4ed332b8bf9aeae94b726c1dee5a43dd3b18`.

## Owner feedback and scope
- Guard and forward step received positive feedback. The entire baked idle and step clips (including phase metadata) are locked to their Build 23 SHA-256 fingerprints. No stance, walking, paired combat, campaign battle replay, damage, save format, package, or signing changes.
- The previous slash looked like a forward punch with a sword. Retain the balanced feet and body weight shift; reauthor the wrist trajectory in stage space so the load is visibly high and back, the drive arcs across the target with the blade leading the silhouette, and the finish drops across the opposite side before returning to the identical guard. The wrist and grip remain fixed-length skeletal chains; no runtime IK, additional assets, artificial trail, or speed ramp.
- Enclosed original knight helmet: full steel face plate, separate raised brow and recessed slit, rear bridge, central ridges, hinge details and dark ventilation details. No human facial mesh. Charcoal-black arming coat, sleeves and panels; ivory cloth shin/knee and ankle wraps; brown boots and other armor unchanged. Retains one weighted mesh and five material groups (recess replaces skin).
- Only the slash camera is reframed at default zoom to include the high backswing; guard/step camera remains unchanged. All lab controls and same-pose Legacy/Infantry comparison remain available.

## Reference methodology
- GDQuest, [Juicing up your game attacks](https://www.gdquest.com/library/juicy_attack/): readable anticipation and acceleration/deceleration; use a distinct windup and committed follow-through rather than hiding the motion with smears.
- Autodesk, [Preview animation with Motion Trails](https://help.autodesk.com/cloudhelp/ENU/MayaCRE-Animation/files/GUID-2F2ADC71-0DC5-4F2F-96C8-0B2F061F0703.htm): inspect animation through the spatial path, not isolated joint angles. Here, sample the full baked trajectory and measure hilt and tip travel and contact direction offline.
- MoCap Online, [Sword & Melee Weapon Animation: Impactful Combat Guide](https://mocaponline.com/blogs/mocap-news/sword-melee-animation-guide): separate anticipation, active cut, follow-through and recovery. No downloaded motions, models or textures; no copied animation sequences.

## Verification and limits
- 2,163 skeletal samples across three clips. Cut active interval 0.32–0.66: 224.07 degrees accumulated blade-axis travel; tip travels 4.989 rig units vs hilt 1.421 (3.51×); maximum absolute axial component of hilt-motion unit vector at target contact 0.1264, so the blade is swept laterally. One short geometric contact window 0.4722–0.4875, nearest target distance 0.0043 rig units. Planted ankle drift 0.000078; fixed bone lengths, bounded joint velocities, grip clearance proxies, deterministic seek and identical start/end guard. These are geometric tests, not proof of cinematic quality, anatomical accuracy or full mesh collision avoidance.
- Model budget: 8,905 vertices / 15,058 triangles, five material groups; 699 deformation samples, 724 blended vertices, peak soft surface edge stretch 1.6902; rigid plate deformation error zero in local test.
- Offline pose inspection of actual weighted mesh, and default camera framing regression. Android WebView GPU, subjective motion quality, thermal performance and campaign device smoke remain unverified.
- Stop before promotion: test DEV → Animation Lab → Sword slash at 1× and 0.25× from default and side views, with panel hidden, inspect high load, continuous arc, contact, low finish and return; compare unchanged Guard and Forward step, inspect helmet/cloth, record FPS/p95 and exit/reopen campaign. Do not add finishers or replace production replay until owner approves the core slash.
