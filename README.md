# Temple Run CV (Modular HTML / CSS / JS + Dev Backend)

## Structure
- `index.html` — Page layout, HUD (30s countdown & Level 0–3), overlays, and Dev Test Panel
- `src/style.css` — Responsive styles & device frame modes
- `src/config.js` — Level 0–3 presets, 30s round & invincibility constants, tunable sliders
- `src/audio.js` — Web Audio API sound synthesizer
- `src/gestures/jump.js` — Hands-up jump detection & jump physics
- `src/gestures/squat.js` — Squat detection & single-shot slide logic
- `src/pose.js` — MediaPipe Pose, Play Zone Box, anti-chair check, 3-stage auto-calibration, Cross-Arms (X-Pose) restart
- `src/game.js` — Pseudo-3D endless runner, 30s countdown, speed deduction on hit + 2.0s invincibility shield
- `src/dev.js` — Developer Test Mode (skip calibration, keyboard controls, auto-run, god mode, obstacle spawners)
- `src/main.js` — UI wiring, Level 0–3 & Device Auto-Detect toggles, HUD updates
- `scripts/` - Helper scripts for automation
- `public/models/` - Container for Local Models to be used, no longer rely on internet

# ! Pre-Requisites !
## Model(s)
Get **Pose** Landmarker Model from [Mediapipe - Pose](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker#:~:text=Model%20bundle,-Input)

Get **Hand** Landmarker Model from [Mediapipe - Hand](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker#:~:text=Model%20name)

**Store** models in `public/models/`

# Installation
```bash
git clone https://github.com/Victor999p/tempo_run
cd tempo_run
git checkout origin/vitecoded
```

# Execution
## One-time Setup
You need to install node-modules!
```bash
npm ci
npm install
```

You also **need** a model. For ease of use depending on your setup a couple automation script has been made:

MacOS or POSIX systems:
```bash
chmod +x ./scripts/pre-req.sh
./scripts/pre-req.sh
```

Windows (Batch)
```bat
scripts\pre-req.bat
```

Windows (Powershell)
```powershell
scripts\pre-req.ps1
``` 

## Run
```bash
npx vite
```

- runs at *http://localhost:5173*
