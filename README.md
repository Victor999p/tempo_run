# Temple Run CV (Modular HTML / CSS / JS + Dev Backend)

## Structure
- `index.html` — Page layout, HUD (30s countdown & Level 0–3), overlays, and Dev Test Panel
- `style.css` — Responsive styles & device frame modes
- `js/config.js` — Level 0–3 presets, 30s round & invincibility constants, tunable sliders
- `js/audio.js` — Web Audio API sound synthesizer
- `js/jump/jump.js` — Hands-up jump detection & jump physics
- `js/squat/squat.js` — Squat detection & single-shot slide logic
- `js/pose.js` — MediaPipe Pose, Play Zone Box, anti-chair check, 3-stage auto-calibration, Cross-Arms (X-Pose) restart
- `js/game.js` — Pseudo-3D endless runner, 30s countdown, speed deduction on hit + 2.0s invincibility shield
- `js/dev.js` — Developer Test Mode (skip calibration, keyboard controls, auto-run, god mode, obstacle spawners)
- `js/main.js` — UI wiring, Level 0–3 & Device Auto-Detect toggles, HUD updates
- `server.py` — Zero-dependency Python local dev server

# Pre-Requisites
## Model
Get Landmarker Model from [Mediapipe](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker#:~:text=Model%20bundle,-Input)

**Store** in `public/models/`

# Execution
## One-time Setup
```bash
npm ci
npm install
```

## Run
```bash
npx vite
```

- runs at *http://localhost:5173*
