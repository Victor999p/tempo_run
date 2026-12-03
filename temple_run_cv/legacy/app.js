(() => {
      'use strict';

      // =========================================================================
      // 1. CONFIGURATION & TUNABLE CONSOLE PARAMETERS
      // =========================================================================
      const DEFAULT_CONFIG = {
        speedMultiplier: 1.6,
        maxCadenceStepsPerSec: 2.6,
        footLiftPct: 0.08,
        cadenceWindowSec: 1.6,
        decelRate: 2.6,
        armReachFactor: 0.45,
        jumpPct: 0.10,
        squatPct: 0.16,
        slideSpeed: 7.0
      };

      const SLIDER_DEFS = [
        { key: 'speedMultiplier', label: 'Speed Multiplier', min: 0.5, max: 3.0, step: 0.1, unit: '×', hint: 'Scales forward speed from your cadence' },
        { key: 'maxCadenceStepsPerSec', label: 'Steps/s for Max Speed', min: 1.5, max: 4.5, step: 0.1, unit: '/s', hint: 'Cadence needed to reach top running speed' },
        { key: 'footLiftPct', label: 'Foot Lift Height', min: 0.04, max: 0.18, step: 0.01, unit: '', hint: 'Fraction of leg length to count a step' },
        { key: 'cadenceWindowSec', label: 'Cadence Window', min: 0.8, max: 2.5, step: 0.1, unit: 's', hint: 'Rolling window for smoothing step rate' },
        { key: 'decelRate', label: 'Deceleration Rate', min: 0.8, max: 6.0, step: 0.1, unit: '', hint: 'Higher = stops faster when you stop stepping' },
        { key: 'armReachFactor', label: 'Arm Lane Reach', min: 0.25, max: 0.75, step: 0.02, unit: '', hint: 'Horizontal wrist/elbow reach for Left/Right lanes' },
        { key: 'jumpPct', label: 'Jump Rise Needed', min: 0.05, max: 0.20, step: 0.01, unit: '', hint: 'Upward hip/shoulder rise to trigger jump' },
        { key: 'squatPct', label: 'Squat Drop Needed', min: 0.10, max: 0.32, step: 0.01, unit: '', hint: 'Downward drop to trigger single-shot slide' },
        { key: 'slideSpeed', label: 'Slide Forward Speed', min: 3.0, max: 12.0, step: 0.5, unit: ' m/s', hint: 'Forward glide speed while sliding under barriers' }
      ];

      let config = { ...DEFAULT_CONFIG };
      try {
        const saved = localStorage.getItem('temple_run_cv_cfg_v1');
        if (saved) config = { ...DEFAULT_CONFIG, ...JSON.parse(saved) };
      } catch (_) {}

      const PLAY_BOX = { xMin: 0.16, xMax: 0.84, yMin: 0.03, yMax: 0.97 };
      const REQUIRED_LANDMARKS = [0, 11, 12, 23, 24, 25, 26, 27, 28];
      const PLAYER_Z = 2.4;
      const BASE_MAX_SPEED = 11.5;
      const SLIDE_DURATION = 0.85;
      const JUMP_DURATION = 0.72;
      const GRAVITY = 22.0;

      // =========================================================================
      // 2. WEB AUDIO SYNTHESIZER (NO EXTERNAL AUDIO FILES)
      // =========================================================================
      class SoundFX {
        constructor() {
          this.ctx = null;
          this.enabled = true;
        }
        unlock() {
          if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) this.ctx = new AudioCtx();
          }
          if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
          }
        }
        beep(freq, dur, type = 'sine', vol = 0.12, slideTo = null) {
          if (!this.enabled || !this.ctx) return;
          const now = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = type;
          osc.frequency.setValueAtTime(freq, now);
          if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
          gain.gain.setValueAtTime(vol, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(now);
          osc.stop(now + dur);
        }
        coin() { this.beep(880, 0.09, 'triangle', 0.13, 1320); }
        jump() { this.beep(240, 0.16, 'sine', 0.14, 540); }
        slide() { this.beep(360, 0.18, 'sawtooth', 0.07, 130); }
        crash() { this.beep(150, 0.35, 'sawtooth', 0.18, 45); }
        calibDone() {
          this.beep(523.25, 0.11, 'triangle', 0.12);
          setTimeout(() => this.beep(659.25, 0.11, 'triangle', 0.12), 110);
          setTimeout(() => this.beep(783.99, 0.18, 'triangle', 0.14), 220);
        }
      }
      const sfx = new SoundFX();

      // =========================================================================
      // 3. POSE CONTROLLER (MEDIAPIPE POSE + ANTI-CHEAT + 3-STAGE CALIBRATION)
      // =========================================================================
      class PoseController {
        constructor() {
          this.video = document.getElementById('webcamVideo');
          this.calibCanvas = document.getElementById('calibCanvas');
          this.pipCanvas = document.getElementById('pipCanvas');
          this.pose = null;
          this.cameraActive = false;
          this.busy = false;
          this.latestLandmarks = null;

          this.calibStage = 0;
          this.baselineSamples = [];
          this.baselineStart = 0;
          this.calibSteps = 0;
          this.handsUpStart = 0;
          this.restartHandsStart = 0;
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
          this.jumpTriggered = false;
          this.squatTriggered = false;
          this.isSquatting = false;
          this.needStandToReslide = false;

          this._jumpArmed = true;
          this._duckArmed = true;
        }

        resetCalibration() {
          this.calibStage = 1;
          this.baselineSamples = [];
          this.baselineStart = 0;
          this.calibSteps = 0;
          this.handsUpStart = 0;
          this.baseline = null;
          this.stepTimes = [];
          this.totalSteps = 0;
          this.lastFootSide = null;
          this.leftWasUp = false;
          this.rightWasUp = false;
          this._jumpArmed = true;
          this._duckArmed = true;
          this.needStandToReslide = false;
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

        onResults(results) {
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
              sfx.beep(600, 0.12, 'triangle', 0.12);
            }
          } else if (this.calibStage === 2) {
            const liftThresh = this.baseline.legLen * config.footLiftPct;
            const lLift = this.baseline.ankleY - lms[27].y;
            const rLift = this.baseline.ankleY - lms[28].y;
            const lUp = lLift > liftThresh;
            const rUp = rLift > liftThresh;

            if (lUp && !this.leftWasUp && this.lastFootSide !== 'L') {
              this.calibSteps++;
              this.lastFootSide = 'L';
              sfx.beep(700, 0.08, 'sine', 0.1);
            }
            if (rUp && !this.rightWasUp && this.lastFootSide !== 'R') {
              this.calibSteps++;
              this.lastFootSide = 'R';
              sfx.beep(760, 0.08, 'sine', 0.1);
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
              sfx.beep(820, 0.12, 'triangle', 0.12);
            }
          } else if (this.calibStage === 3) {
            const bothHandsUp = lms[15].y < lms[11].y - 0.04 && lms[16].y < lms[12].y - 0.04;
            this.statusCode = 'RAISE BOTH HANDS';
            this.statusColor = '#22c55e';
            titleEl.textContent = 'Stage 3/3: Raise Both Hands to Start!';
            descEl.textContent = 'Hold both wrists above your shoulders for 0.4s to launch the run.';

            if (bothHandsUp) {
              if (!this.handsUpStart) this.handsUpStart = now;
              const held = now - this.handsUpStart;
              progEl.style.width = `${Math.min(100, (held / 0.4) * 100)}%`;
              if (held >= 0.4) {
                this.calibStage = 4;
                sfx.calibDone();
                startRunFromCalibration();
              }
            } else {
              this.handsUpStart = 0;
              progEl.style.width = '0%';
            }
          }
        }

        pruneSteps(now) {
          const win = config.cadenceWindowSec;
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
            this.isSquatting = false;
            this.jumpTriggered = false;
            this.squatTriggered = false;
            return;
          }

          if (game.state === 'GAME_OVER') {
            const bothHandsUp = lms[15].y < lms[11].y - 0.04 && lms[16].y < lms[12].y - 0.04;
            const progEl = document.getElementById('goRestartProgress');
            if (bothHandsUp) {
              if (!this.restartHandsStart) this.restartHandsStart = now;
              const held = now - this.restartHandsStart;
              progEl.style.width = `${Math.min(100, (held / 0.4) * 100)}%`;
              if (held >= 0.4) {
                this.restartHandsStart = 0;
                restartRun();
              }
            } else {
              this.restartHandsStart = 0;
              progEl.style.width = '0%';
            }
            return;
          }

          const b = this.baseline;
          const shY = (lms[11].y + lms[12].y) * 0.5;
          const hipY = (lms[23].y + lms[24].y) * 0.5;
          const noseY = lms[0].y;

          // 1. Perpendicular Arm-Raise Lane Switching
          const lSh = lms[11], rSh = lms[12];
          const lEl = lms[13], rEl = lms[14];
          const lWr = lms[15], rWr = lms[16];
          const shoulderWidth = Math.max(0.08, Math.abs(rSh.x - lSh.x));
          const reachMin = shoulderWidth * (1 + config.armReachFactor);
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

          // 2. Squat / Single-Shot Slide Detection
          const shDrop = (shY - b.shY) / b.torso;
          const hipDrop = (hipY - b.hipY) / b.torso;
          const noseDrop = (noseY - b.noseY) / b.torso;
          const squatMetric = Math.max(shDrop, hipDrop, noseDrop * 0.9);
          const squattingNow = squatMetric >= config.squatPct;

          if (squattingNow) {
            this.isSquatting = true;
            if (this._duckArmed) {
              this.squatTriggered = true;
              this._duckArmed = false;
            }
          } else {
            this.isSquatting = false;
            if (squatMetric < config.squatPct * 0.55) {
              this._duckArmed = true;
              this.needStandToReslide = false;
            }
          }

          // 3. Jump Detection
          const hipRise = (b.hipY - hipY) / b.bodyScale;
          const shRise = (b.shY - shY) / b.bodyScale;
          const jumpMetric = Math.max(hipRise, shRise);

          if (jumpMetric >= config.jumpPct && this._jumpArmed && !squattingNow) {
            this.jumpTriggered = true;
            this._jumpArmed = false;
          } else if (jumpMetric < config.jumpPct * 0.45) {
            this._jumpArmed = true;
          }

          // 4. Anti-Chair Standing Check & Alternating Ankle-Lift Running
          if (!this.standingUpright && !squattingNow) {
            this.statusCode = 'STAND UP TO RUN';
            this.statusColor = '#ef4444';
            this.stepTimes = [];
            this.cadence = 0;
            return;
          }

          if (!squattingNow) {
            const liftThresh = b.legLen * config.footLiftPct;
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

          if (this.needStandToReslide) {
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

      const poseCtrl = new PoseController();

      // =========================================================================
      // 4. PSEUDO-3D ENDLESS RUNNER ENGINE
      // =========================================================================
      const canvas = document.getElementById('gameCanvas');
      const ctx = canvas.getContext('2d');

      const game = {
        state: 'IDLE',
        lane: 1,
        laneX: 1,
        yOffset: 0,
        vy: 0,
        isJumping: false,
        slideTimer: 0,
        speed: 0,
        distance: 0,
        score: 0,
        coins: 0,
        stoppedSeconds: 0,
        obstacles: [],
        coinItems: [],
        nextSpawnZ: 18,
        trackOffset: 0,
        lastTime: 0
      };

      function resizeCanvas() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
      }
      window.addEventListener('resize', resizeCanvas);

      function resetGameState() {
        game.lane = 1;
        game.laneX = 1;
        game.yOffset = 0;
        game.vy = 0;
        game.isJumping = false;
        game.slideTimer = 0;
        game.speed = 0;
        game.distance = 0;
        game.score = 0;
        game.coins = 0;
        game.stoppedSeconds = 0;
        game.obstacles = [];
        game.coinItems = [];
        game.nextSpawnZ = 18;
        game.trackOffset = 0;
        poseCtrl.totalSteps = 0;
        poseCtrl.stepTimes = [];
        poseCtrl.needStandToReslide = false;
        document.getElementById('stopBanner').style.display = 'none';
      }

      function startRunFromCalibration() {
        document.getElementById('calibOverlay').classList.add('hidden');
        document.getElementById('pipWrap').style.display = 'block';
        resetGameState();
        game.state = 'RUNNING';
      }

      function restartRun() {
        document.getElementById('gameOverOverlay').classList.add('hidden');
        resetGameState();
        game.state = 'RUNNING';
      }

      function triggerGameOver(reason) {
        game.state = 'GAME_OVER';
        sfx.crash();
        document.getElementById('stopBanner').style.display = 'none';
        document.getElementById('gameOverReason').textContent = reason;
        document.getElementById('goScore').textContent = Math.floor(game.score);
        document.getElementById('goDist').textContent = `${Math.floor(game.distance)} m`;
        document.getElementById('goSteps').textContent = poseCtrl.totalSteps;
        document.getElementById('goRestartProgress').style.width = '0%';
        document.getElementById('gameOverOverlay').classList.remove('hidden');
      }

      function spawnEntities() {
        while (game.nextSpawnZ < 58) {
          const z = game.nextSpawnZ;
          const lane = Math.floor(Math.random() * 3);
          const roll = Math.random();
          let type = 'HURDLE';
          if (roll < 0.34) type = 'HURDLE';
          else if (roll < 0.68) type = 'BARRIER';
          else type = 'PILLAR';

          game.obstacles.push({ lane, z, type, hit: false });

          const coinLane = type === 'PILLAR' ? (lane + 1) % 3 : lane;
          const coinY = type === 'HURDLE' && coinLane === lane ? 1.15 : 0.45;
          for (let i = 0; i < 3; i++) {
            game.coinItems.push({ lane: coinLane, z: z + i * 2.2, y: coinY, collected: false });
          }

          game.nextSpawnZ += 13 + Math.random() * 7;
        }
      }

      function updateGame(dt) {
        if (game.state !== 'RUNNING') return;

        game.lane = poseCtrl.targetLane;
        game.laneX += (game.lane - game.laneX) * Math.min(1, dt * 12);

        if (poseCtrl.jumpTriggered) {
          poseCtrl.jumpTriggered = false;
          if (!game.isJumping && game.slideTimer <= 0 && poseCtrl.fullBodyInBox) {
            game.isJumping = true;
            game.vy = (GRAVITY * JUMP_DURATION) * 0.5;
            sfx.jump();
          }
        }

        if (poseCtrl.squatTriggered) {
          poseCtrl.squatTriggered = false;
          if (game.slideTimer <= 0 && !game.isJumping && poseCtrl.fullBodyInBox) {
            game.slideTimer = SLIDE_DURATION;
            sfx.slide();
          }
        }

        if (!poseCtrl.fullBodyInBox && game.slideTimer > 0) {
          game.slideTimer = 0;
        }

        if (game.isJumping) {
          game.yOffset += game.vy * dt;
          game.vy -= GRAVITY * dt;
          if (game.yOffset <= 0) {
            game.yOffset = 0;
            game.vy = 0;
            game.isJumping = false;
          }
        }

        let targetSpeed = 0;
        if (game.slideTimer > 0) {
          game.slideTimer -= dt;
          targetSpeed = config.slideSpeed;
          if (game.slideTimer <= 0) {
            game.slideTimer = 0;
            if (poseCtrl.isSquatting) {
              poseCtrl.needStandToReslide = true;
            }
          }
        } else if (poseCtrl.fullBodyInBox && poseCtrl.standingUpright) {
          const ratio = Math.min(1.4, poseCtrl.cadence / config.maxCadenceStepsPerSec);
          targetSpeed = ratio * BASE_MAX_SPEED * config.speedMultiplier;
        }

        if (targetSpeed > game.speed) {
          game.speed += (targetSpeed - game.speed) * Math.min(1, dt * 6.5);
        } else {
          game.speed = Math.max(0, game.speed - config.decelRate * dt * 2.4);
          if (game.speed < 0.05) game.speed = 0;
        }

        const dz = game.speed * dt;
        game.distance += dz;
        game.score += dz * 10;
        game.trackOffset = (game.trackOffset + dz) % 4;
        game.nextSpawnZ -= dz;

        spawnEntities();

        for (const ob of game.obstacles) {
          ob.z -= dz;
          if (!ob.hit && ob.z <= 0.65 && ob.z >= -0.65 && Math.round(game.laneX) === ob.lane) {
            if (ob.type === 'HURDLE' && game.yOffset < 0.72) {
              ob.hit = true;
              triggerGameOver('Tripped over a low stone hurdle! Jump to clear it.');
              return;
            } else if (ob.type === 'BARRIER' && game.slideTimer <= 0) {
              ob.hit = true;
              triggerGameOver('Hit an overhead barrier! Squat to slide underneath.');
              return;
            } else if (ob.type === 'PILLAR') {
              ob.hit = true;
              triggerGameOver('Crashed into a temple pillar! Extend an arm to switch lanes.');
              return;
            }
          }
        }
        game.obstacles = game.obstacles.filter((o) => o.z > -2);

        for (const c of game.coinItems) {
          c.z -= dz;
          if (!c.collected && c.z <= 0.8 && c.z >= -0.6 && Math.round(game.laneX) === c.lane) {
            const playerTop = game.slideTimer > 0 ? 0.7 : game.yOffset + 1.5;
            if (c.y >= game.yOffset - 0.3 && c.y <= playerTop) {
              c.collected = true;
              game.coins++;
              game.score += 50;
              sfx.coin();
            }
          }
        }
        game.coinItems = game.coinItems.filter((c) => !c.collected && c.z > -2);

        if (game.speed < 0.15) {
          game.stoppedSeconds += dt;
        } else {
          game.stoppedSeconds = 0;
        }

        const banner = document.getElementById('stopBanner');
        if (game.stoppedSeconds >= 2.0) {
          banner.style.display = 'block';
          const bTitle = document.getElementById('stopBannerTitle');
          const bSub = document.getElementById('stopBannerSub');
          if (poseCtrl.statusCode === 'NO BODY DETECTED') {
            bTitle.textContent = 'NO BODY DETECTED';
            bSub.textContent = 'Step into the camera view so your full body is visible.';
          } else if (poseCtrl.statusCode === 'STEP INSIDE BOX') {
            bTitle.textContent = 'STEP INSIDE PLAY BOX';
            bSub.textContent = 'Move back until head to ankles fit inside the dashed box.';
          } else if (poseCtrl.statusCode === 'STAND UP TO RUN') {
            bTitle.textContent = 'STAND UP TO RUN';
            bSub.textContent = 'Sitting is blocked. Stand upright and run in place.';
          } else if (poseCtrl.statusCode === 'STAND UP TO RE-SLIDE') {
            bTitle.textContent = 'STAND UP TO RE-SLIDE';
            bSub.textContent = 'Stand back up to your baseline before squatting again.';
          } else {
            bTitle.textContent = 'LIFT FEET TO RUN';
            bSub.textContent = 'Alternate lifting your left and right feet in place to move!';
          }
        } else {
          banner.style.display = 'none';
        }
      }

      // =========================================================================
      // 5. PERSPECTIVE PROJECTION & RENDERING
      // =========================================================================
      function project(laneFloat, z, yWorld) {
        const w = canvas.width;
        const h = canvas.height;
        const horizonY = h * 0.36;
        const groundY = h * 0.90;
        const safeZ = Math.max(-1.6, z);
        const scale = PLAYER_Z / (safeZ + PLAYER_Z);
        const laneOffset = (laneFloat - 1) * (w * 0.24) * scale;
        const screenX = w * 0.5 + laneOffset;
        const baseY = horizonY + (groundY - horizonY) * scale;
        const screenY = baseY - yWorld * (h * 0.22) * scale;
        return { x: screenX, y: screenY, scale };
      }

      function renderScene() {
        const w = canvas.width;
        const h = canvas.height;
        const horizonY = h * 0.36;

        const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
        sky.addColorStop(0, '#0f172a');
        sky.addColorStop(1, '#1e293b');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, horizonY);

        ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
        ctx.beginPath();
        ctx.arc(w * 0.5, horizonY, Math.min(w, h) * 0.22, Math.PI, 0);
        ctx.fill();

        const ground = ctx.createLinearGradient(0, horizonY, 0, h);
        ground.addColorStop(0, '#14532d');
        ground.addColorStop(1, '#052e16');
        ctx.fillStyle = ground;
        ctx.fillRect(0, horizonY, w, h - horizonY);

        const topLeft = project(-0.65, 58, 0);
        const topRight = project(2.65, 58, 0);
        const botLeft = project(-0.65, 0, 0);
        const botRight = project(2.65, 0, 0);

        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.moveTo(topLeft.x, horizonY);
        ctx.lineTo(topRight.x, horizonY);
        ctx.lineTo(botRight.x, h);
        ctx.lineTo(botLeft.x, h);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(248, 250, 252, 0.22)';
        ctx.lineWidth = 2;
        for (const div of [0.5, 1.5]) {
          const pTop = project(div, 58, 0);
          const pBot = project(div, 0, 0);
          ctx.beginPath();
          ctx.moveTo(pTop.x, horizonY);
          ctx.lineTo(pBot.x, h);
          ctx.stroke();
        }

        ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
        ctx.lineWidth = 2;
        for (let z = 4 - game.trackOffset; z < 56; z += 4) {
          if (z < 0) continue;
          const pL = project(-0.6, z, 0);
          const pR = project(2.6, z, 0);
          ctx.beginPath();
          ctx.moveTo(pL.x, pL.y);
          ctx.lineTo(pR.x, pR.y);
          ctx.stroke();
        }

        const drawables = [];
        for (const c of game.coinItems) {
          drawables.push({ kind: 'COIN', z: c.z, item: c });
        }
        for (const o of game.obstacles) {
          drawables.push({ kind: 'OBS', z: o.z, item: o });
        }
        drawables.sort((a, b) => b.z - a.z);

        for (const d of drawables) {
          if (d.z < -0.8) continue;
          if (d.kind === 'COIN') {
            const c = d.item;
            const p = project(c.lane, c.z, c.y);
            const r = Math.max(4, 18 * p.scale);
            ctx.fillStyle = '#fbbf24';
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = Math.max(1, 2.5 * p.scale);
            ctx.stroke();
          } else {
            const o = d.item;
            const p = project(o.lane, o.z, 0);
            const ow = w * 0.19 * p.scale;
            if (o.type === 'HURDLE') {
              const oh = h * 0.13 * p.scale;
              ctx.fillStyle = '#dc2626';
              ctx.fillRect(p.x - ow * 0.5, p.y - oh, ow, oh);
              ctx.fillStyle = '#fca5a5';
              ctx.fillRect(p.x - ow * 0.5, p.y - oh, ow, oh * 0.22);
            } else if (o.type === 'BARRIER') {
              const postH = h * 0.28 * p.scale;
              const barY = p.y - postH;
              const barH = h * 0.12 * p.scale;
              ctx.fillStyle = '#475569';
              ctx.fillRect(p.x - ow * 0.5, p.y - postH, ow * 0.12, postH);
              ctx.fillRect(p.x + ow * 0.38, p.y - postH, ow * 0.12, postH);
              ctx.fillStyle = '#f97316';
              ctx.fillRect(p.x - ow * 0.52, barY, ow * 1.04, barH);
            } else {
              const ph = h * 0.36 * p.scale;
              ctx.fillStyle = '#64748b';
              ctx.fillRect(p.x - ow * 0.42, p.y - ph, ow * 0.84, ph);
              ctx.strokeStyle = '#94a3b8';
              ctx.lineWidth = Math.max(1, 2 * p.scale);
              ctx.strokeRect(p.x - ow * 0.42, p.y - ph, ow * 0.84, ph);
            }
          }
        }

        const pp = project(game.laneX, 0, game.yOffset);
        const isSliding = game.slideTimer > 0;
        const pw = 46 * pp.scale;
        const ph = (isSliding ? 44 : 96) * pp.scale;

        const sp = project(game.laneX, 0, 0);
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y + 4, pw * 0.65, 10 * sp.scale, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isSliding ? '#38bdf8' : '#f59e0b';
        ctx.beginPath();
        ctx.roundRect(pp.x - pw * 0.5, pp.y - ph, pw, ph, 12);
        ctx.fill();

        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(pp.x, pp.y - ph - 14 * pp.scale, 15 * pp.scale, 0, Math.PI * 2);
        ctx.fill();
      }

      function updateHUD() {
        document.getElementById('hudScore').textContent = Math.floor(game.score);
        document.getElementById('hudDist').textContent = `${Math.floor(game.distance)} m`;
        document.getElementById('hudSpeed').textContent = `${game.speed.toFixed(1)} m/s`;
        document.getElementById('hudCadence').textContent = `${poseCtrl.cadence.toFixed(1)} /s`;
        document.getElementById('hudSteps').textContent = poseCtrl.totalSteps;
        document.getElementById('hudCoins').textContent = game.coins;
        document.getElementById('poseText').textContent = poseCtrl.statusCode;
        document.getElementById('poseDot').style.background = poseCtrl.statusColor;
      }

      function gameLoop(ts) {
        if (!game.lastTime) game.lastTime = ts;
        const dt = Math.min(0.05, (ts - game.lastTime) / 1000);
        game.lastTime = ts;

        updateGame(dt);
        renderScene();
        updateHUD();

        requestAnimationFrame(gameLoop);
      }

      // =========================================================================
      // 6. UI WIRING (SETTINGS DOCK, CONSOLE SLIDERS, TUTORIAL)
      // =========================================================================
      function buildConsoleSliders() {
        const grid = document.getElementById('sliderGrid');
        grid.innerHTML = '';
        for (const def of SLIDER_DEFS) {
          const item = document.createElement('div');
          item.className = 'slider-item';
          const val = config[def.key];
          item.innerHTML = `
            <div class="slider-top">
              <span>${def.label}</span>
              <span class="slider-val" id="val_${def.key}">${val}${def.unit}</span>
            </div>
            <input type="range" id="rng_${def.key}" min="${def.min}" max="${def.max}" step="${def.step}" value="${val}" />
            <div class="slider-hint">${def.hint}</div>
          `;
          grid.appendChild(item);

          const input = item.querySelector('input');
          input.addEventListener('input', () => {
            const v = parseFloat(input.value);
            config[def.key] = v;
            document.getElementById(`val_${def.key}`).textContent = `${v}${def.unit}`;
          });
        }
      }

      document.getElementById('btnStartCamera').addEventListener('click', () => {
        sfx.unlock();
        poseCtrl.startCamera();
      });

      document.getElementById('btnSettingsToggle').addEventListener('click', () => {
        document.getElementById('settingsItems').classList.toggle('open');
      });

      document.getElementById('btnOpenConsole').addEventListener('click', () => {
        buildConsoleSliders();
        document.getElementById('consoleOverlay').classList.remove('hidden');
        document.getElementById('settingsItems').classList.remove('open');
      });

      document.getElementById('btnConsoleSaveClose').addEventListener('click', () => {
        try {
          localStorage.setItem('temple_run_cv_cfg_v1', JSON.stringify(config));
        } catch (_) {}
        document.getElementById('consoleOverlay').classList.add('hidden');
      });

      document.getElementById('btnConsoleReset').addEventListener('click', () => {
        config = { ...DEFAULT_CONFIG };
        buildConsoleSliders();
      });

      function openTutorial() {
        document.getElementById('tutorialOverlay').classList.remove('hidden');
        document.getElementById('settingsItems').classList.remove('open');
      }
      document.getElementById('btnOpenTutorial').addEventListener('click', openTutorial);
      document.getElementById('btnCalibTutorial').addEventListener('click', openTutorial);
      document.getElementById('btnCloseTutorial').addEventListener('click', () => {
        document.getElementById('tutorialOverlay').classList.add('hidden');
      });
      document.getElementById('btnTutDone').addEventListener('click', () => {
        document.getElementById('tutorialOverlay').classList.add('hidden');
      });

      function triggerRecalibrate() {
        document.getElementById('settingsItems').classList.remove('open');
        document.getElementById('gameOverOverlay').classList.add('hidden');
        document.getElementById('pipWrap').style.display = 'none';
        document.getElementById('calibOverlay').classList.remove('hidden');
        game.state = 'IDLE';
        poseCtrl.resetCalibration();
      }

      document.getElementById('btnRecalibrate').addEventListener('click', triggerRecalibrate);
      document.getElementById('btnGoRecalib').addEventListener('click', triggerRecalibrate);
      document.getElementById('btnRestartNow').addEventListener('click', restartRun);

      document.getElementById('btnToggleSound').addEventListener('click', () => {
        sfx.unlock();
        sfx.enabled = !sfx.enabled;
        document.getElementById('btnToggleSound').textContent = sfx.enabled ? '🔊 Sound: ON' : '🔇 Sound: OFF';
      });

      window.onload = () => {
        resizeCanvas();
        buildConsoleSliders();
        requestAnimationFrame(gameLoop);
      };
    })();
