# Motion-capture data provenance

The data used in this project was obtained from mocap.cs.cmu.edu.
The database was created with funding from NSF EIA-0196217.

Source: Carnegie Mellon University Motion Capture Database, https://mocap.cs.cmu.edu/.
CMU's data usage terms allow use in commercial products, but prohibit selling the recordings themselves; see the database usage terms. The recordings are included here solely as reproducible animation-authoring inputs, not separately sold assets.

BVH conversion: Bruce Hahne, MotionBuilder-friendly BVH conversion (2010 release),
https://sites.google.com/a/cgspeed.com/cgspeed/motion-capture/the-motionbuilder-friendly-bvh-conversion-release-of-cmus-motion-capture-database/readme-motionbuilder-2010-release.
Source mirror: https://github.com/una-dinosauria/cmu-mocap

| Recording | Original SHA-256 | Normalized LF/trailing-whitespace SHA-256 |
|---|---|---|
| 35_01, walk | 91d947f840845d00054dd331cb7e5c6a0195ee56406dc43273dbdc26467bc066 | ec220816d0d3fe1d36be252c03f7a1ce5cd8331eb516b7cb43ab225ff639af44 |
| 26_10, bend/lift | 1a5d4600e442b3fa481cbdf39e1421f80773e02de20dbadcac58dbaaa1c7f3b8 | be7335a6eeb35a69845aa16286aa8601521b60d15685c60183a5bd8725908620 |

The original source clips are authoring-only, outside APK assets. The generated tracks in captured_motion.js are retargeted to the game's original skeleton. The cinematic weapon, grip, contact, target and retrieval choreography is independently authored; these are not recordings of weapon performances.
