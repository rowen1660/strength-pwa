# Strength

An offline-first strength training PWA that adapts your program to the equipment you have.
Plain HTML/CSS/JS, no build step, no backend. All data stays on the device in IndexedDB.

**Live:** https://rowen1660.github.io/strength-pwa/

## Install on iPhone
1. Open the link above in **Safari**.
2. Tap the **Share** button, then **Add to Home Screen**, then **Add**.
3. Launch it from the home screen icon. It runs full-screen and works offline from then on.

## Features
- Equipment profiles (home / gym / travel) with one-tap switching, even mid-workout.
- ~120 exercises tagged by equipment and movement pattern; automatic substitution with override.
- Upper/Lower (default), Full Body and Push/Pull/Legs programs built from movement patterns.
- Double progression that respects your actual dumbbells, plates, kettlebells and machine steps;
  bodyweight progression via reps, tempo, pauses and harder variations.
- History and PRs tracked per exercise variation. Planned deload every 5–6 weeks.
- Rest timer, RPE, notes, charts (e1RM, top set, volume), bodyweight trend, weekly summary.
- JSON export / import backups.

## Development
Serve the folder with any static server, e.g. `python3 -m http.server`.
After changing files run `node tools/build-sw.mjs` to refresh the service worker precache list.

## Credits
- Exercise images and instructions: [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (Unlicense)
- [Dexie.js](https://dexie.org) (Apache-2.0), [Chart.js](https://www.chartjs.org) (MIT), [Lucide](https://lucide.dev) icons (ISC)
