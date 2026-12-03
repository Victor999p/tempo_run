# Temple Run CV — Application & Gameplay Protocol (`v2.4.0`)

## 1. Overview
**Temple Run CV** is a hands-free, webcam-controlled endless runner built in modular HTML5, CSS, and JavaScript using **MediaPipe Pose** (`@mediapipe/pose@0.5.1675469404`) and **MediaPipe Hands** (`@mediapipe/hands@0.4.1675469240`).

| Property | Specification |
| --- | --- |
| **Runtime** | Browser (`temple_run_cv.html` single-file or `server.py` modular) |
| **Gameplay Input** | Full-body pose (Pose Mode) or Keyboard/Dev Panel (`?dev=1` Dev Mode) |
| **Round Structure** | Levels `0–3` (`30.0s` countdown each) + `∞ Infinity Jog` (unlimited, best distance saved) |
| **Collision Rule** | Speed deduction (`speed * 0.35 - 1.5`) + `2.0s` invincibility shield (no instant death) |

---

## 2. Shared User Flow

| Step | Screen / State | Trigger to Advance |
| --- | --- | --- |
| **1. Level Select** | Main Menu (`IDLE`) | Click `Lv 0–3` / `∞` or show **0–4 fingers** (`0.65s` hold) |
| **2. Camera & Calibration** | Calibration Card (`calibStage 1–3`) | Tap **Start Camera** → 2.0s baseline → 2 steps → Raise Both Hands (`0.4s`) (or **Skip Calibration** for Dev Mode) |
| **3. Active Run** | Track (`RUNNING`) | `30.0s` timer expires (Lv 0–3) or **Finish Run** (Infinity); **T** / **Time-Out "T"** pauses |
| **4. Pause Menu** | Pause Overlay (`PAUSED`) | **👍 Thumbs Up / `Enter` / Click** Continue, **👎** Restart, or **🙅 Cross Arms** Main Menu |
| **5. End Screen** | Summary (`GAME_OVER`) | **👍** Continue Next Level, **👎** Play Again, or **🙅 Cross Arms** Main Menu |

---

## 3. Level & Difficulty Protocol

| Level | Duration | Lanes | `obstacleSpawnRate` | `obstacleAmount` | `wallChance` | `speedMultiplier` | Special Rules |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Lv 0: Tutorial** | `30.0s` | `1` (`0–15s`) → `3` (`15–30s`) | `0.65×` | `1` | `0%` (`0–15s`) → `3-lane` (`15–30s`) | `1.3×` | Guided 4-step banner: Run → Jump → Slide → Swap & Walls |
| **Lv 1: Basic** | `30.0s` | `3` | `0.9×` | `1` | `15%` | `1.5×` | Low wall ratio; 2 open lanes per wave |
| **Lv 2: Hard** | `30.0s` | `3` | `1.4×` | `2` | `25%` | `1.8×` | 2 lanes blocked; 1 open passable lane guaranteed |
| **Lv 3: Heavy Walls** | `30.0s` | `3` | `1.9×` | `3` | `55%` | `2.1×` | All 3 lanes can spawn obstacles; **at least 1 is Jump/Slide passable** |
| **∞ Infinity Jog** | Unlimited | `3` | `0.9× → 2.4×` | `1 → 2` (at `20s`) | `18% → 45%` | `1.6×` | Escalates with `elapsed`; records `bestInfinityDist` in `localStorage` |

---

## 4. Camera Setup & Play Zone Box Protocol

| Requirement | Threshold / Rule | Failure Behavior |
| --- | --- | --- |
| **Distance** | `6–8 feet` (`~1.8–2.4 m`) from camera | Full body cannot fit in box |
| **Play Zone Box** | `x ∈ [0.16, 0.84]`, `y ∈ [0.03, 0.97]` | Box turns red; all actions & speed blocked |
| **Required Landmarks** | `0, 11, 12, 23, 24, 25, 26, 27, 28` (`visibility >= 0.52`) | Status displays `STEP INSIDE BOX` or `NO BODY DETECTED` |
| **Anti-Chair Check** | `thigh >= 0.52 * torso` and `shin >= 0.45 * torso` | Clears step buffer; displays `STAND UP TO RUN` |

---

## 5. Obstacle, Coin & Scoring Protocol

| Entity | Behavior & Dimensions | Reward / Penalty |
| --- | --- | --- |
| **Hurdle (Red)** | Low barrier; cleared when `jumpCtrl.yOffset >= 0.72` | Hit → `speed * 0.35 - 1.5` + `2.0s` shield |
| **Barrier (Orange)** | Overhead bar; cleared when `squatCtrl.slideTimer > 0` | Hit → `speed * 0.35 - 1.5` + `2.0s` shield |
| **Wall (Gray/Red)** | Full-height impassable pillar labeled `WALL` | Must swap to another lane; hit → speed deduction + shield |
| **Coin Wave** | 5 coins per wave: 2 before (`z - 4.4, z - 2.2`), 1 at (`z`), 2 after (`z + 2.4, z + 4.6`) | `+50` points per coin + `+10 * dz` distance score |

---

## 6. Local Dev Server & Testing Protocol (`server.py` & `js/dev.js`)
* **Start Local Server:** `python3 server.py` (serves on `http://localhost:8000`).
* **Health Endpoint:** `GET /api/health` returns `{"status": "ok", "devUrl": "http://localhost:8000/?dev=1"}`.
* **Dev Mode (`?dev=1` or Skip Calibration button):** Bypasses camera/Play Box gates and enables `A/D` or `←/→` (swap lane), `W/↑` (jump), `S/↓` (slide), `Space` (step), `T` (pause/resume), `Auto-Run`, `God Mode`, and obstacle spawners.
