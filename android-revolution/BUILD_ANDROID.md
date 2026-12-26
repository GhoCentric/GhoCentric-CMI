# Ghost Revolution — Android Development Build 01 (Game Build 03)

**Status:** source implementation and native Python tests verified; APK compilation and Android-device testing pending. This development package is not itself an installable APK.

## What the application does
- Runs the existing animated game inside a dedicated Android Activity.
- Bundles CPython 3.13 using Chaquopy. Java calls the same original Python game engine in the app process. Local bundled canvas assets are used for rendering, not HTTP, a browser tab, Pyodide, or a Termux server.
- No external URL, analytics or INTERNET permission in the app manifest. Android SDK 35, minSdk 24, ARM64 and x86_64 development builds.
- Debug build has the separate application ID com.ghocentric.revolution.dev, visible developer tools and Python-side gating. The release variant disables developer commands. Neither version has been built or tested on an Android device yet.
- Developer mode is explicitly a sandbox. An in-progress normal campaign is parked in memory and can be resumed byte-for-byte in the same process. A new normal campaign clears the sandbox and any parked run. Process death still resets the game; persistent saves are not implemented.
- Presets: fresh/loaded, guard, camp, weak/minimum/prepared siege, honorable/brutal takeover, full-health/wounded king fight.
- Editable bounded resources, actions, heat, alert, crown control, location (rebellion only) and active-combat health/timer. The original engine is unchanged; edited data is intentionally sandbox-only.

## Cloud build: phone-only option
This source bundle includes a GitHub Actions workflow. It must be placed in a separate branch of GhoCentric-CMI (or a private repo if preferred) before GitHub can compile the APK. No commit or push has been performed. A branch in a public repository is public. The workflow runs on Linux, so no Android SDK is needed on your phone.

Place the entire android-revolution/ directory at the repository root, plus .github/workflows/ghost-revolution-android-dev.yml. Use a new branch named revolution-android-dev-build01 (or another branch matching revolution-android-dev-*). Push the branch normally, without touching main; GitHub Actions builds and verifies the debug APK. Then open the successful workflow run in GitHub, download its ghost-revolution-android-dev artifact, extract it, and open ghost-revolution-dev.apk in Android's file manager. Allow installation from your trusted file manager for this build if required. Do not install a build until it passes the build and signing steps. The artifact is debug-signed; different CI debug keys may require uninstalling a prior development APK before upgrading. Do not uninstall a build with data you need without backing up first.

## Local build alternative (on a compatible computer)
Install Android SDK 35, Android build tools, JDK 17, Gradle 8.9, and Python 3.13. In android-revolution/:

    python tests/test_developer.py
    gradle --no-daemon :app:assembleDebug

The APK is written to app/build/outputs/apk/debug/app-debug.apk.

No Termux server needed after APK installation. Build dependencies must be downloaded by the build machine; game runtime does not use them over the network.

## Optional phone-side branch staging helper
After extracting the ZIP, run stage_android_build.sh with the original CMI checkout path as its first argument. It verifies the exact origin, asks for the word PUBLISH, fetches main into an isolated new Git worktree, tests, commits and normally pushes only its new development branch. It leaves the original working tree and main untouched. It does not remove its worktree; if something fails it preserves the worktree for inspection. If you do not explicitly want the developer source visible on the original repo, do not run this helper.
