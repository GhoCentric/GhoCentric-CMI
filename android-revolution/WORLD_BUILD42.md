# Build 42 — pose-first animation quality pass

- Permanent development workflow: named sparse blocking poses authored before
  interpolation; offline export of actual skinned geometry, front/side
  review, full-timeline export, exact bake and device acceptance. See
  ANIMATION_WORKFLOW.md; a new test exercises isolated sparse export and
  verifies weapon sockets without rewriting any shipped clip.
- Overhead: higher raised hilt (.445 nominal chest-local lift versus .31
  previously), held preparation, torso-led oblique descending drive and
  lowered follow-through. The left elbow is permitted to rise during the
  genuinely high preparation and must descend below the shoulder during the
  drive. The sampled peak wrist angle is 36.94 degrees (Build 41: 40.60).
- Standard thrust: retain the chamber, 24 cm step, timing and withdrawal;
  increase upper-body lean through extension. No campaign changes.
- Assisted thrust: independent compact ready pose, farther support socket
  (.25 versus .16 rig units), 14 cm step versus 24 cm for the standard
  thrust, shorter reach and distinct side-chamber/return. The actual
  rendered hilt/guard clearance and coupled grip are checked.
- Assisted sweep: reblocked left-to-right trajectory, wider body and weapon
  travel, toe-anchored foot pivots with heel release, blade finishes sideways
  and slightly rearward, then returns. Retains the .23 support socket. The
  straw splits along the measured cut plane. The present passive infantry
  fixture first contacts its right upper arm; it is not artificially assigned
  a stomach wound. Edge alignment improves but remains oblique; this is a
  lab candidate, not a final cinematic animation.
- Nominal overhead/sweep length 1.30 s; thrust/assisted thrust 1.10 s.
  Existing impact timing, outcomes, replay/seek and solid withdrawal remain
  deterministic. The accepted diagonals, guard/walk, model, paired Combat
  Lab, campaign and save semantics are unchanged byte-for-byte.
- Verification: actual skinned front/side blocked poses and 24 fps baked frame
  sequences reviewed offline. Exact bakes, 34 Python tests, 13 Node test
  suites (including the new block test), joint/foot/socket/clearance and
  target regression checks. Real-time Android motion, appearance and thermal
  performance still require device acceptance before promotion.
