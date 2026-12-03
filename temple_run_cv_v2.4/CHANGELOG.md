# Temple Run CV — Version History & Rollback Guide

Current Version: **v2.4.0**

Each version below lists what changed and which exact files/functions to revert if you want to go back to an earlier behavior.

## v2.4.0 — Time-Out "T" Hand Sign & `T` Key Pause Menu

* **Added:**

  * `index.html`: Added `#pauseOverlay` with 3 options (**▶ Continue (Default)**, **↻ Restart Level**, **🏠 Choose Another Level**) and **⏸ Pause (T)** in Settings.

  * `js/game.js`: Added `PAUSED` state, `pause()`, and `resume()`.

  * `js/dev.js`: Added `T` key to toggle Pause/Resume and `Enter` to Continue.

  * `js/hand/hand.js`: Upgraded to `maxNumHands: 2` and added `checkTimeoutTPose(multi)` (one horizontal hand on top + one vertical hand pointing up underneath, held `0.35s`) to pause during gameplay, plus `PAUSED` gesture actions (`THUMBS_UP` = Continue, `THUMBS_DOWN` = Restart).

  * `js/pose.js`: Throttled `handCtrl.processFrame()` (`~100ms`) during `RUNNING`; added `Cross Arms` on `PAUSED` to return to Main Menu.

* **How to revert to v2.3.0:** Remove `#pauseOverlay` from `index.html`, remove `pause()`/`resume()` from `js/game.js`, set `maxNumHands: 1` and remove `checkTimeoutTPose()` in `js/hand/hand.js`.

## v2.3.0 — Finger Level Select & End-Screen Gesture Cards

* **Added:**

  * `js/hand/hand.js`: Added MediaPipe Hands (`@mediapipe/hands`) for **0–4 finger** level selection on the Main Menu (`✊ 0` = Lv 0, `☝️ 1` = Lv 1, `✌️ 2` = Lv 2, `👌 3` = Lv 3, `🖐️ 4+` = ∞ Infinity) and **👍 Thumbs Up** (Continue) / **👎 Thumbs Down** (Play Again) on Game Over.

  * `index.html` & `style.css`: Added `#goCamCanvas` live preview and 3 visual gesture cards (`#goCardNext`, `#goCardMenu`, `#goCardAgain`) with hold progress bars.

* **How to revert to v2.2.0:** Remove the `@mediapipe/hands` `<script>` tag and `js/hand/hand.js` from `index.html`, and remove `NS.handCtrl` calls in `js/pose.js`.

## v2.2.0 — Game Loop Redesign (`Lv 0–3`, `∞ Infinity`, Lane Swapping)

* **Changed:**

  * `js/lane/lane.js`: Changed from hold-to-stay to **edge-triggered lane swapping** (`_leftArmed` / `_rightArmed`, `swapLeft()`, `swapRight()`) so you remain in the new lane when arms lower.

  * `js/config.js` & `js/game.js`: Added **Lv 0 Tutorial** (`0–15s` 1-lane Run/Jump/Slide -> `15–30s` 3-lane Swap & `WALL` tutorial), **Lv 1–3** progressive walls/obstacles (Lv 3 allows 3-obstacle waves with at least 1 Jump/Slide passable lane), **∞ Infinity Jog** (count-up timer, escalating difficulty, saved `bestInfinityDist`), and **Continue Next Level / Main Menu** navigation.

* **How to revert to v2.1.0:** Restore hold-to-stay in `js/lane/lane.js` (`if (leftExtended) targetLane = 0; else if (rightExtended) targetLane = 2; else targetLane = 1;`) and set `activeLanes = 3` in `js/game.js`.

## v2.1.0 — Full Folder Modularization (`leg/`, `lane/`, `jump/`, `squat/`, `reward/`)

* **Changed:** Extracted `js/leg/leg.js` (`LegController`), `js/lane/lane.js` (`LaneController`), and `js/reward/reward.js` (`RewardController`) out of `pose.js` and `game.js`.

* **How to revert to v2.0.0:** Inline those 3 classes back into `js/pose.js` and `js/game.js`.

## v2.0.0 — `jump/` & `squat/` Folders, Hands-Up Jump, 30s Timer & Shield

* **Changed:**

  * Created `js/jump/jump.js` (changed Jump from hip-rise to **Both Hands Raised Above Shoulders**) and `js/squat/squat.js`.

  * Changed Game Over restart from Raise Both Hands to **Cross Arms (X-Pose)**.

  * Replaced instant-death collisions with a **30s countdown**, **speed deduction** (`speed * 0.35 - 1.5`), and **2.0s invincibility shield** (`invincibleTimer`).

* **How to revert to v1.4.0:** Change `handleObstacleHit()` in `js/game.js` back to `this.triggerGameOver(...)` and remove `timeLeft` countdown.

## v1.4.0 — Multi-Device Responsive Layout & Device Toggle Button

* **Added:** HiDPI/Retina `devicePixelRatio` scaling in `js/game.js`, `100dvh` + `safe-area-inset` CSS, webcam aspect ratio preservation in `js/pose.js`, and **📱 Device** auto-detect + preview toggle (`Phone Portrait`, `Phone Landscape`, `Tablet`, `Desktop`) in `js/main.js`.

## v1.3.0 — Obstacle Difficulty & Coin Trails

* **Added:** `obstacleSpawnRate` (`0.4×–2.5×`), `obstacleAmount`, and **5-coin trails** placed before, at, and after each obstacle wave.

## v1.2.0 — Developer Test Mode & Local Server (`server.py`)

* **Added:** `js/dev.js` (`enableAndSkipCalibration()`, `WASD`/Arrows/`Space` keyboard controls, Auto-Run, God Mode, obstacle spawners), `?dev=1` URL flag, and `server.py`.

## v1.0.0 – v1.1.0 — Initial HTML5/JS Build & CSS/HTML/JS Split

* **Core:** MediaPipe Pose 3-stage auto-calibration, Play Zone Box gate, anti-chair standing check, Web Audio SFX, Speed & Sensitivity Console, and separate `index.html` / `style.css` / `app.js` packaging.