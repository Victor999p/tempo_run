# MediaPipe Factor & Landmark Control Reference (`v2.4.0`)

This document explains how every body movement and hand gesture is computed from **MediaPipe Pose** (33 landmarks) and **MediaPipe Hands** (21 landmarks per hand) normalized coordinates `(x, y, z, visibility)`.

---

## 1. Coordinate Normalization & Mirroring
* **Raw MediaPipe Output:** Normalized `[0.0, 1.0]` where `(0, 0)` is top-left of the raw webcam frame and `y` increases **downward**.
* **Horizontal Mirroring (`x' = 1 - x`):** Both `PoseController.mirrorLm()` and `HandController.analyzeHand()` flip `x` so raising your physical left arm moves left on screen (`lSh.x < rSh.x`).
* **Scale-Invariant Body Factors (Captured in Calibration Stage 1 over `2.0s`):**
  * `torso = max(0.08, baseline.hipY - baseline.shY)`
  * `legLen = max(0.12, baseline.ankleY - baseline.hipY)`
  * `bodyScale = max(0.25, baseline.ankleY - baseline.noseY)`
  * `shoulderWidth = max(0.08, |rSh.x - lSh.x|)`

---

## 2. MediaPipe Pose Landmarks & Movement Factors

### Play Zone Box & Anti-Chair Gate (`js/pose.js`, `js/leg/leg.js`)

| Check | Landmarks Used | Formula / Factor |
| --- | --- | --- |
| **Full-Body Box** | `0` (Nose), `11/12` (Shoulders), `23/24` (Hips), `25/26` (Knees), `27/28` (Ankles) | All 9 must have `visibility >= 0.52`, `x ∈ [0.16, 0.84]`, `y ∈ [0.03, 0.97]` |
| **Standing Upright** | `11/12`, `23/24`, `25/26`, `27/28` | `thigh = kneeY - hipY >= 0.52 * torso` **AND** `shin = ankleY - kneeY >= 0.45 * torso` |

### Gameplay Actions (Body Pose)

| Action | Landmarks Used | Exact Detection Formula | Arming / Anti-Cheat Rule |
| --- | --- | --- | --- |
| **Run in Place** (`js/leg/leg.js`) | `27` (L Ankle), `28` (R Ankle) | `lift = baseline.ankleY - ankle.y > baseline.legLen * footLiftPct` (`0.08`) | Must alternate `L ↔ R`; requires `>= 2` steps inside `cadenceWindowSec` (`1.6s`) |
| **Swap Lane** (`js/lane/lane.js`) | `11/12` (Shoulders), `13/14` (Elbows), `15/16` (Wrists) | Horizontal reach `> shoulderWidth * (1 + armReachFactor) * 0.65` with `\|elbow.y - sh.y\| < 0.55 * torso` and `\|wrist.y - sh.y\| < 0.55 * torso` | Edge-triggered (`_leftArmed` / `_rightArmed`): swaps 1 lane and stays when arm lowers |
| **Jump** (`js/jump/jump.js`) | `11/12` (Shoulders), `15/16` (Wrists) | `(lWrist.y < lSh.y - handsJumpMargin) && (rWrist.y < rSh.y - handsJumpMargin)` (`0.04`) | Edge-triggered (`armed`); blocked while squatting |
| **Squat Slide** (`js/squat/squat.js`) | `0` (Nose), `11/12` (Shoulders), `23/24` (Hips) | `max((shY - b.shY)/torso, (hipY - b.hipY)/torso, 0.9*(noseY - b.noseY)/torso) >= squatPct` (`0.16`) | Single-shot (`0.85s` slide); must stand (`< 0.55 * squatPct`) to re-arm |
| **Cross-Arms (X-Pose)** (`js/pose.js`) | `11/12` (Shoulders), `15/16` (Wrists), `23/24` (Hips) | `(lWr.x - rWr.x) > 0.06` with both wrists vertically between `shY - 0.05` and `hipY + 0.05` | Held `0.5s` on Pause or End Screen → Return to Main Menu |

---

## 3. MediaPipe Hands Landmarks & Gesture Factors (`js/hand/hand.js`)

MediaPipe Hands tracks **21 landmarks per hand** (`0` = Wrist, `1–4` = Thumb, `5–8` = Index, `9–12` = Middle, `13–16` = Ring, `17–20` = Pinky).

### Finger Extension Factor (Rotation-Invariant)
For each of the 4 fingers `[(8,6), (12,10), (16,14), (20,18)]`:
$$\text{extended} \iff \text{dist}(\text{tip}, \text{wrist}) > 1.15 \times \text{dist}(\text{PIP}, \text{wrist})$$
Because it compares Euclidean distance from the wrist (`0`), **any 3 extended fingers** (both HK-style `👌` middle+ring+pinky and index+middle+ring) count as `extendedCount === 3` (`Lv 3`).

### Hand Gesture Classification Table

| Gesture | Landmark Condition | Hold Time | Action |
| --- | --- | --- | --- |
| **0–4 Fingers (`FINGERS_0..4`)** | `extendedCount` = `0, 1, 2, 3, or >= 4` (with thumb not in Thumbs Up/Down) | `0.65s` | Selects `Lv 0` (`✊`), `Lv 1` (`☝️`), `Lv 2` (`✌️`), `Lv 3` (`👌`), or `∞` (`🖐️`) on Main Menu |
| **👍 Thumbs Up (`THUMBS_UP`)** | `extendedCount === 0`, `dist(4, 5) > 1.35 * dist(2, 5)`, `lm[4].y < lm[2].y - 0.05` | `0.65s` | Start level (Menu), Continue (Pause), or Next Level (End Screen) |
| **👎 Thumbs Down (`THUMBS_DOWN`)** | `extendedCount === 0`, `dist(4, 5) > 1.35 * dist(2, 5)`, `lm[4].y > lm[2].y + 0.05` | `0.65s` | Restart Level (Pause) or Play Again (End Screen) |
| **Time-Out "T" (`TIMEOUT_T`)** | `2` hands: one horizontal (`\|dx\| > 1.35 * \|dy\|`), one vertical up (`dy < 0`, `\|dy\| > 1.35 * \|dx\|`), tip-to-top-palm `dist < 0.16` | `0.35s` | Pauses the game during `RUNNING` |
