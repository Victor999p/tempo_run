(() => {
  'use strict';
  const NS = window.TempleRunCV;

  class PoseController {
    constructor() {
      this.video = document.getElementById('webcamVideo');
      this.calibCanvas = document.getElementById('calibCanvas');
      this.pipCanvas = document.getElementById('pipCanvas');
      this.pose = null;
      this.cameraActive = false;
      this.busy = false;
      this.latestLandmarks = null;

      this.calibStage = 0; // 0=idle, 1=baseline, 2=steps, 3=handsUp, 4=done
      this.baselineSamples = [];
      this.baselineStart = 0;
      this.calibSteps = 0;
      this.handsUpStart = 0;
      this.crossArmsStart = 0;
      this.baseline = null;

      this.fullBodyInBox = false;
      this.standingUpright = false;
      this.statusCode = 'CAMERA OFF';
      this.statusColor = '#94a3b8';
      this.targetLane = 1;
      this.cadence = 0;
      this.totalSteps = 0;
      this.stepTimes = [];
      this.lastFootSide = null;
      this.leftWasUp = false;
      this.rightWasUp = false;
    }

    resetCalibration() {
      this.calibStage = 1;
      this.baselineSamples = [];
      this.baselineStart = 0;
      this.calibSteps = 0;
      this.handsUpStart = 0;
      this.crossArmsStart = 0;
      this.baseline = null;
      this.stepTimes = [];
      this.totalSteps = 0;
      this.lastFootSide = null;
      this.leftWasUp = false;
      this.rightWasUp = false;
      if (NS.jumpCtrl) NS.jumpCtrl.reset(true);
      if (NS.squatCtrl) NS.squatCtrl.reset();
    }

    async startCamera() {
      const errBox = document.getElementById('cameraError');
      errBox.style.display = 'none';
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false
        });
        this.video.srcObject = stream;
        await this.video.play();

        if (!this.pose) {
          if (typeof window.Pose !== 'function') {
            throw new Error('MediaPipe Pose library failed to load. Check internet connection.');
          }
          this.pose = new window.Pose({
            locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/pose@0.5.1675469404/${file}`
          });
          this.pose.setOptions({
            modelComplexity: 0,
            smoothLandmarks: true,
            enableSegmentation: false,
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5
          });
          this.pose.onResults((res) => this.onResults(res));
        }

        this.cameraActive = true;
        this.resetCalibration();
        this.pumpVideo();
      } catch (err) {
        errBox.textContent = `Camera error: ${err.message || err}`;
        errBox.style.display = 'block';
      }
    }

    async pumpVideo() {
      if (!this.cameraActive) return;
      if (this.video.readyState >= 2 && !this.busy && this.pose) {
        this.busy = true;
        try {
          await this.pose.send({ image: this.video });
        } catch (_) {}
        this.busy = false;
      }
      requestAnimationFrame(() => this.pumpVideo());
    }

    mirrorLm(lm) {
      return { x: 1 - lm.x, y: lm.y, z: lm.z, visibility: lm.visibility ?? 1 };
    }

    checkFullBodyInBox(lms) {
      const { PLAY_BOX, REQUIRED_LANDMARKS } = NS.CONST;
      for (const idx of REQUIRED_LANDMARKS) {
        const p = lms[idx];
        if (!p || p.visibility < 0.52) return false;
        if (p.x < PLAY_BOX.xMin || p.x > PLAY_BOX.xMax || p.y < PLAY_BOX.yMin || p.y > PLAY_BOX.yMax) {
          return false;
        }
      }
      return true;
    }

    checkStandingUpright(lms) {
      const shY = (lms[11].y + lms[12].y) * 0.5;
      const hipY = (lms[23].y + lms[24].y) * 0.5;
      const kneeY = (lms[25].y + lms[26].y) * 0.5;
      const ankleY = (lms[27].y + lms[28].y) * 0.5;
      const torso = Math.max(0.05, hipY - shY);
      const thigh = kneeY - hipY;
      const shin = ankleY - kneeY;
      return thigh >= 0.52 * torso && shin >= 0.45 * torso;
    }

    // Cross-arms X-pose across chest to restart after Game Over
    checkCrossedArms(lms) {
      const lSh = lms[11], rSh = lms[12];
      const lWr = lms[15], rWr = lms[16];
      const shY = (lSh.y + rSh.y) * 0.5;
      const hipY = (lms[23].y + lms[24].y) * 0.5;
      // In mirrored coords, lSh.x < rSh.x. Crossing arms puts lWr.x > rWr.x across chest
      const crossedX = (lWr.x - rWr.x) > 0.06;
      const atChestY =
        lWr.y >= shY - 0.05 && lWr.y <= hipY + 0.05 &&
        rWr.y >= shY - 0.05 && rWr.y <= hipY + 0.05;
      return crossedX && atChestY;
    }

    onResults(results) {
      if (NS.dev && NS.dev.enabled) return;

      const now = performance.now() / 1000;
      const raw = results.poseLandmarks;
      const lms = raw ? raw.map((p) => this.mirrorLm(p)) : null;
      this.latestLandmarks = lms;

      if (!lms) {
        this.fullBodyInBox = false;
        this.standingUpright = false;
        this.statusCode = 'NO BODY DETECTED';
        this.statusColor = '#ef4444';
        this.pruneSteps(now);
        this.drawCameraFeed();
        return;
      }

      this.fullBodyInBox = this.checkFullBodyInBox(lms);
      this.standingUpright = this.checkStandingUpright(lms);

      if (this.calibStage >= 1 && this.calibStage <= 3) {
        this.runCalibration(lms, now);
      } else if (this.calibStage === 4) {
        this.processGameplayPose(lms, now);
      }

      this.drawCameraFeed();
    }

    runCalibration(lms, now) {
      const titleEl = document.getElementById('calibStageTitle');
      const descEl = document.getElementById('calibStageDesc');
      const progEl = document.getElementById('calibProgress');

      if (!this.fullBodyInBox) {
        this.baselineStart = 0;
        this.baselineSamples = [];
        this.handsUpStart = 0;
        this.statusCode = 'STEP INSIDE BOX';
        this.statusColor = '#ef4444';
        titleEl.textContent = 'Show Full Body Inside Box';
        descEl.textContent = 'Step back until head, shoulders, hips, knees, and ankles are inside the dashed box.';
        progEl.style.width = '0%';
        return;
      }

      if (this.calibStage === 1) {
        if (!this.standingUpright) {
          this.baselineStart = 0;
          this.baselineSamples = [];
          this.statusCode = 'STAND UP TO CALIBRATE';
          this.statusColor = '#f59e0b';
          titleEl.textContent = 'Stage 1/3: Stand Upright';
          descEl.textContent = 'Stand tall with feet flat to capture your standing baseline (2.0s).';
          progEl.style.width = '0%';
          return;
        }
        if (!this.baselineStart) this.baselineStart = now;
        this.baselineSamples.push({
          noseY: lms[0].y,
          shY: (lms[11].y + lms[12].y) * 0.5,
          hipY: (lms[23].y + lms[24].y) * 0.5,
          kneeY: (lms[25].y + lms[26].y) * 0.5,
          ankleY: (lms[27].y + lms[28].y) * 0.5
        });
        const elapsed = now - this.baselineStart;
        const pct = Math.min(100, (elapsed / 2.0) * 100);
        this.statusCode = 'CALIBRATING BASELINE';
        this.statusColor = '#38bdf8';
        titleEl.textContent = 'Stage 1/3: Capturing Standing Baseline...';
        descEl.textContent = 'Hold still for 2 seconds.';
        progEl.style.width = `${pct}%`;

        if (elapsed >= 2.0 && this.baselineSamples.length >= 5) {
          const avg = (k) => this.baselineSamples.reduce((a, b) => a + b[k], 0) / this.baselineSamples.length;
          const shY = avg('shY');
          const hipY = avg('hipY');
          const ankleY = avg('ankleY');
          this.baseline = {
            noseY: avg('noseY'),
            shY,
            hipY,
            kneeY: avg('kneeY'),
            ankleY,
            torso: Math.max(0.08, hipY - shY),
            legLen: Math.max(0.12, ankleY - hipY),
            bodyScale: Math.max(0.25, ankleY - avg('noseY'))
          };
          this.calibStage = 2;
          this.calibSteps = 0;
          this.lastFootSide = null;
          progEl.style.width = '0%';
          NS.sfx.beep(600, 0.12, 'triangle', 0.12);
        }
      } else if (this.calibStage === 2) {
        const liftThresh = this.baseline.legLen * NS.config.footLiftPct;
        const lLift = this.baseline.ankleY - lms[27].y;
        const rLift = this.baseline.ankleY - lms[28].y;
        const lUp = lLift > liftThresh;
        const rUp = rLift > liftThresh;

        if (lUp && !this.leftWasUp && this.lastFootSide !== 'L') {
          this.calibSteps++;
          this.lastFootSide = 'L';
          NS.sfx.beep(700, 0.08, 'sine', 0.1);
        }
        if (rUp && !this.rightWasUp && this.lastFootSide !== 'R') {
          this.calibSteps++;
          this.lastFootSide = 'R';
          NS.sfx.beep(760, 0.08, 'sine', 0.1);
        }
        this.leftWasUp = lUp;
        this.rightWasUp = rUp;

        this.statusCode = 'LIFT FEET (2 STEPS)';
        this.statusColor = '#38bdf8';
        titleEl.textContent = `Stage 2/3: Lift Each Foot (${Math.min(2, this.calibSteps)}/2)`;
        descEl.textContent = 'Take 2 alternating steps in place to verify foot tracking.';
        progEl.style.width = `${Math.min(100, (this.calibSteps / 2) * 100)}%`;

        if (this.calibSteps >= 2) {
          this.calibStage = 3;
          this.handsUpStart = 0;
          progEl.style.width = '0%';
          NS.sfx.beep(820, 0.12, 'triangle', 0.12);
        }
      } else if (this.calibStage === 3) {
        const bothHandsUp = lms[15].y < lms[11].y - 0.04 && lms[16].y < lms[12].y - 0.04;
        this.statusCode = 'RAISE BOTH HANDS';
        this.statusColor = '#22c55e';
        titleEl.textContent = 'Stage 3/3: Raise Both Hands to Start!';
        descEl.textContent = 'Hold both wrists above your shoulders for 0.4s to launch the 30s run.';

        if (bothHandsUp) {
          if (!this.handsUpStart) this.handsUpStart = now;
          const held = now - this.handsUpStart;
          progEl.style.width = `${Math.min(100, (held / 0.4) * 100)}%`;
          if (held >= 0.4) {
            this.calibStage = 4;
            NS.sfx.calibDone();
            NS.game.startFromCalibration();
            // Disarm jump until hands come down after starting
            NS.jumpCtrl.reset(false);
          }
        } else {
          this.handsUpStart = 0;
          progEl.style.width = '0%';
        }
      }
    }

    pruneSteps(now) {
      const win = NS.config.cadenceWindowSec;
      this.stepTimes = this.stepTimes.filter((t) => now - t <= win);
      this.cadence = this.stepTimes.length >= 2 ? this.stepTimes.length / win : 0;
    }

    processGameplayPose(lms, now) {
      if (!this.baseline) return;

      if (!this.fullBodyInBox) {
        this.statusCode = 'STEP INSIDE BOX';
        this.statusColor = '#ef4444';
        this.stepTimes = [];
        this.cadence = 0;
        NS.squatCtrl.isSquatting = false;
        NS.jumpCtrl.triggered = false;
        NS.squatCtrl.triggered = false;
        return;
      }

      // Cross-arms X-pose to restart after round ends
      if (NS.game.state === 'GAME_OVER') {
        const crossed = this.checkCrossedArms(lms);
        const progEl = document.getElementById('goRestartProgress');
        if (crossed) {
          if (!this.crossArmsStart) this.crossArmsStart = now;
          const held = now - this.crossArmsStart;
          progEl.style.width = `${Math.min(100, (held / 0.5) * 100)}%`;
          if (held >= 0.5) {
            this.crossArmsStart = 0;
            NS.game.restart();
          }
        } else {
          this.crossArmsStart = 0;
          progEl.style.width = '0%';
        }
        return;
      }

      const b = this.baseline;

      // 1. Perpendicular Arm-Raise Lane Switching
      const lSh = lms[11], rSh = lms[12];
      const lEl = lms[13], rEl = lms[14];
      const lWr = lms[15], rWr = lms[16];
      const shoulderWidth = Math.max(0.08, Math.abs(rSh.x - lSh.x));
      const reachMin = shoulderWidth * (1 + NS.config.armReachFactor);
      const armYTol = b.torso * 0.55;

      const leftExtended =
        (lSh.x - lWr.x) > reachMin * 0.65 &&
        Math.abs(lEl.y - lSh.y) < armYTol &&
        Math.abs(lWr.y - lSh.y) < armYTol;
      const rightExtended =
        (rWr.x - rSh.x) > reachMin * 0.65 &&
        Math.abs(rEl.y - rSh.y) < armYTol &&
        Math.abs(rWr.y - rSh.y) < armYTol;

      if (leftExtended && !rightExtended) this.targetLane = 0;
      else if (rightExtended && !leftExtended) this.targetLane = 2;
      else this.targetLane = 1;

      // 2. Squat / Slide (delegated to js/squat/squat.js)
      const squattingNow = NS.squatCtrl.detectFromPose(lms, b);

      // 3. Jump by Raising Both Hands Up (delegated to js/jump/jump.js)
      NS.jumpCtrl.detectFromPose(lms, squattingNow);

      // 4. Anti-Chair Standing Check & Alternating Ankle-Lift Running
      if (!this.standingUpright && !squattingNow) {
        this.statusCode = 'STAND UP TO RUN';
        this.statusColor = '#ef4444';
        this.stepTimes = [];
        this.cadence = 0;
        return;
      }

      if (!squattingNow) {
        const liftThresh = b.legLen * NS.config.footLiftPct;
        const lLift = b.ankleY - lms[27].y;
        const rLift = b.ankleY - lms[28].y;
        const lUp = lLift > liftThresh;
        const rUp = rLift > liftThresh;

        if (lUp && !this.leftWasUp && this.lastFootSide !== 'L') {
          this.stepTimes.push(now);
          this.totalSteps++;
          this.lastFootSide = 'L';
        }
        if (rUp && !this.rightWasUp && this.lastFootSide !== 'R') {
          this.stepTimes.push(now);
          this.totalSteps++;
          this.lastFootSide = 'R';
        }
        this.leftWasUp = lUp;
        this.rightWasUp = rUp;
      }

      this.pruneSteps(now);

      if (NS.squatCtrl.needStandToReslide) {
        this.statusCode = 'STAND UP TO RE-SLIDE';
        this.statusColor = '#f59e0b';
      } else if (this.cadence > 0) {
        this.statusCode = 'RUNNING';
        this.statusColor = '#22c55e';
      } else {
        this.statusCode = 'LIFT FEET TO RUN';
        this.statusColor = '#f59e0b';
      }
    }

    drawCameraFeed() {
      const { PLAY_BOX, REQUIRED_LANDMARKS } = NS.CONST;
      const targetCanvas = this.calibStage === 4 ? this.pipCanvas : this.calibCanvas;
      const w = targetCanvas.clientWidth || 320;
      const h = targetCanvas.clientHeight || 240;
      if (targetCanvas.width !== w || targetCanvas.height !== h) {
        targetCanvas.width = w;
        targetCanvas.height = h;
      }
      const ctx = targetCanvas.getContext('2d');
      ctx.clearRect(0, 0, w, h);

      if (this.video.readyState >= 2) {
        const vw = this.video.videoWidth || w;
        const vh = this.video.videoHeight || h;
        if (vw > 0 && vh > 0) {
          const wrap = targetCanvas.parentElement;
          if (wrap) wrap.style.aspectRatio = `${vw} / ${vh}`;
        }
        ctx.save();
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(this.video, 0, 0, w, h);
        ctx.restore();
      }

      const bx = PLAY_BOX.xMin * w;
      const by = PLAY_BOX.yMin * h;
      const bw = (PLAY_BOX.xMax - PLAY_BOX.xMin) * w;
      const bh = (PLAY_BOX.yMax - PLAY_BOX.yMin) * h;

      ctx.save();
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = this.fullBodyInBox && this.standingUpright ? '#22c55e' : '#ef4444';
      ctx.strokeRect(bx, by, bw, bh);
      ctx.restore();

      const lms = this.latestLandmarks;
      if (lms) {
        const pairs = [
          [11, 12], [11, 23], [12, 24], [23, 24],
          [11, 13], [13, 15], [12, 14], [14, 16],
          [23, 25], [25, 27], [24, 26], [26, 28]
        ];
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.5;
        for (const [a, b] of pairs) {
          const pa = lms[a], pb = lms[b];
          if (pa && pb && pa.visibility > 0.4 && pb.visibility > 0.4) {
            ctx.beginPath();
            ctx.moveTo(pa.x * w, pa.y * h);
            ctx.lineTo(pb.x * w, pb.y * h);
            ctx.stroke();
          }
        }
        ctx.fillStyle = '#f59e0b';
        for (const idx of REQUIRED_LANDMARKS.concat([13, 14, 15, 16])) {
          const p = lms[idx];
          if (p && p.visibility > 0.4) {
            ctx.beginPath();
            ctx.arc(p.x * w, p.y * h, 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
  }

  NS.poseCtrl = new PoseController();
})();
