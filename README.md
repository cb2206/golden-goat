# 🐐 Golden Goat

> 🎨 **Game designed by Leonidas (10 years old).**

A 3D goat simulator for the browser. There are two versions, and you can play both.

## ▶ Play

**[Pick a version and play →](https://cb2206.github.io/golden-goat/)**

- **[Version 2: Remastered](https://cb2206.github.io/golden-goat/v2/)**: rebuilt from scratch. Boats, cannons,
  four islands, a UFO, ten lost kid goats, day and night, rain, snow and thunderstorms, rooftop landings
  with a jetpack, and Farmer Grimm.
- **[Version 1: The original](https://cb2206.github.io/golden-goat/v1/)**: 120 seconds of chaos, or a giant boss.

No install needed. English and German, picked from the browser language. Keyboard, gamepad and touch.

## What is where

| Folder | Contents |
|---|---|
| [`index.html`](index.html), [`versions.js`](versions.js) | the version picker and its "built by" credits |
| [`v1/`](v1) | version 1, a single HTML file with Three.js from a CDN, plus its [design document](v1/GAME_DESIGN.md) |
| [`v2/`](v2) | version 2, built into a single HTML file |
| [`v2-src/`](v2-src) | version 2 source code and [README](v2-src/README.md) |

## Run locally

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

To change version 2:

```bash
cd v2-src
npm install
npm run dev                      # http://localhost:8725
npm run build && cp dist/index.html ../v2/index.html
```

---
🤖 Built with [Claude Code](https://claude.com/claude-code)
