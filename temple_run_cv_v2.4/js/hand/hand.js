(() => {
  'use strict';
  const NS = window.TempleRunCV = window.TempleRunCV || {};

  class HandController {
    constructor() {
      this.hands = null;
      this.busy = false;
      this.latestLandmarks = null;
      this.allHands = [];
      this.detectedGesture = 'NONE'; // NONE | FINGERS_0..4 | THUMBS_UP | THUMBS_DOWN
      this.holdGesture = 'NONE';
      this.holdStart = 0;
      this.cooldownUntil = 0;
      this.HOLD_DURATION = 0.65;
    }

    resetHold(graceSec = 0) {
      this.detectedGesture = 'NONE';
      this.holdGesture = 'NONE';
      this.holdStart = 0;
      this.cooldownUntil = graceSec > 0 ? (performance.now() / 1000) + graceSec : 0;
      this.updateUI(0);
    }

    init() {
      if (this.hands || typeof window.Hands !== 'function') return;
      this.hands = new window.Hands({
        locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/${file}`
      });
      this.hands.setOptions({
        maxNumHands: 2,
        modelComplexity: 0,
        minDetectionConfidence: 0.65,
        minTrackingConfidence: 0.6
      });
      this.hands.onResults((res) => this.onResults(res));
    }

    async processFrame(video) {
      if (!this.hands) this.init();
      if (!this.hands || this.busy || video.readyState < 2) return;
      this.busy = true;
      try {
        await this.hands.send({ image: video });
      } catch (_) {}
      this.busy = false;
    }

    dist(a, b) {
      return Math.hypot(a.x - b.x, a.y - b.y);
    }

    analyzeHand(rawLms) {
      const lms = rawLms.map((p) => ({ x: 1 - p.x, y: p.y, z: p.z }));
      const wrist = lms[0];

      // 4 fingers: tip vs PIP distance from wrist (rotation-invariant)
      const fingerPairs = [
        [8, 6],   // Index
        [12, 10], // Middle
        [16, 14], // Ring
        [20, 18]  // Pinky
      ];
      let extendedCount = 0;
      for (const [tipIdx, pipIdx] of fingerPairs) {
        if (this.dist(lms[tipIdx], wrist) > this.dist(lms[pipIdx], wrist) * 1.15) {
          extendedCount++;
        }
      }

      const thumbTip = lms[4];
      const thumbMcp = lms[2];
      const indexMcp = lms[5];
      const pinkyMcp = lms[17];

      // Thumbs Up / Down (all 4 fingers curled)
      if (extendedCount === 0) {
        const thumbExtended = this.dist(thumbTip, indexMcp) > this.dist(thumbMcp, indexMcp) * 1.35;
        if (thumbExtended) {
          if (thumbTip.y < thumbMcp.y - 0.05 && thumbTip.y < indexMcp.y - 0.04) {
            return { gesture: 'THUMBS_UP', lms };
          }
          if (thumbTip.y > thumbMcp.y + 0.05 && thumbTip.y > pinkyMcp.y + 0.04) {
            return { gesture: 'THUMBS_DOWN', lms };
          }
        }
        return { gesture: 'FINGERS_0', lms };
      }

      if (extendedCount === 1) return { gesture: 'FINGERS_1', lms };
      if (extendedCount === 2) return { gesture: 'FINGERS_2', lms };
      if (extendedCount === 3) return { gesture: 'FINGERS_3', lms };
      return { gesture: 'FINGERS_4', lms }; // 4 or 5 fingers -> Infinity
    }

    // Detect Time-Out "T" two-hand gesture: one horizontal flat hand on top + one vertical hand touching underneath
    checkTimeoutTPose(multi) {
      if (!multi || multi.length < 2) return false;
      const h0 = multi[0].map((p) => ({ x: 1 - p.x, y: p.y, z: p.z }));
      const h1 = multi[1].map((p) => ({ x: 1 - p.x, y: p.y, z: p.z }));

      const classifyOrient = (h) => {
        const dx = h[12].x - h[0].x;
        const dy = h[12].y - h[0].y;
        const len = Math.hypot(dx, dy);
        if (len < 0.08) return 'NONE';
        if (Math.abs(dx) > Math.abs(dy) * 1.35) return 'HORIZ';
        if (dy < 0 && Math.abs(dy) > Math.abs(dx) * 1.35) return 'VERT_UP';
        return 'NONE';
      };

      const o0 = classifyOrient(h0);
      const o1 = classifyOrient(h1);
      let topHand = null, botHand = null;
      if (o0 === 'HORIZ' && o1 === 'VERT_UP') { topHand = h0; botHand = h1; }
      else if (o1 === 'HORIZ' && o0 === 'VERT_UP') { topHand = h1; botHand = h0; }
      else return false;

      // Vertical hand tip (middle 12 / index 8) touches near horizontal hand's palm/middle (9 / 5)
      const tipDist = Math.min(
        this.dist(botHand[12], topHand[9]),
        this.dist(botHand[8], topHand[9]),
        this.dist(botHand[12], topHand[5])
      );
      return tipDist < 0.16 && topHand[9].y <= botHand[12].y + 0.06;
    }

    onResults(results) {
      if (NS.dev && NS.dev.enabled) return;
      const now = performance.now() / 1000;
      if (now < this.cooldownUntil) {
        this.detectedGesture = 'NONE';
        this.holdGesture = 'NONE';
        this.holdStart = 0;
        this.updateUI(0);
        return;
      }
      if (NS.game.state === 'IDLE' && (!NS.poseCtrl || NS.poseCtrl.calibStage !== 4)) {
        this.latestLandmarks = null;
        this.allHands = [];
        this.detectedGesture = 'NONE';
        this.holdGesture = 'NONE';
        this.holdStart = 0;
        this.updateUI(0);
        return;
      }
      const multi = results.multiHandLandmarks;
      if (!multi || multi.length === 0) {
        this.latestLandmarks = null;
        this.allHands = [];
        this.detectedGesture = 'NONE';
        this.holdGesture = 'NONE';
        this.holdStart = 0;
        this.updateUI(0);
        return;
      }

      this.allHands = multi.map((hand) => hand.map((p) => ({ x: 1 - p.x, y: p.y, z: p.z })));

      let gesture = 'NONE';
      let lms = this.allHands[0];
      if (this.checkTimeoutTPose(multi)) {
        gesture = 'TIMEOUT_T';
      } else {
        const res = this.analyzeHand(multi[0]);
        gesture = res.gesture;
        lms = res.lms;
      }

      this.latestLandmarks = lms;
      this.detectedGesture = gesture;

      if (gesture !== this.holdGesture) {
        this.holdGesture = gesture;
        this.holdStart = now;
      }

      const requiredHold = gesture === 'TIMEOUT_T' ? 0.35 : this.HOLD_DURATION;
      const held = now - this.holdStart;
      const pct = Math.min(100, (held / requiredHold) * 100);
      this.updateUI(pct);

      if (held >= requiredHold) {
        this.holdStart = now + 0.4;
        this.triggerAction(gesture);
      }
    }

    updateUI(pct) {
      const g = this.detectedGesture;

      // Post-Calibration Level Selection Feedback
      const menuHint = document.getElementById('handMenuHint');
      const menuProg = document.getElementById('handMenuProgress');
      const startBtn = document.getElementById('btnStartCamera');
      const readyForHandMenu = NS.game.state === 'IDLE' && NS.poseCtrl && NS.poseCtrl.calibStage === 4;

      if (readyForHandMenu) {
        const fingerMap = { FINGERS_0: 0, FINGERS_1: 1, FINGERS_2: 2, FINGERS_3: 3, FINGERS_4: 4 };
        const labels = {
          NONE: 'Show 0–4 fingers to pick a level, then 👍 Thumbs Up to start!',
          FINGERS_0: '✊ 0 Fingers → Lv 0: Tutorial',
          FINGERS_1: '☝️ 1 Finger → Lv 1: Basic',
          FINGERS_2: '✌️ 2 Fingers → Lv 2: Hard',
          FINGERS_3: '👌 3 Fingers → Lv 3: Walls',
          FINGERS_4: '🖐️ 4+ Fingers → ∞ Infinity',
          THUMBS_UP: '👍 Thumbs Up → Start Selected Level!',
          THUMBS_DOWN: '👎 Thumbs Down'
        };
        if (menuHint) menuHint.textContent = labels[g] || labels.NONE;
        const actionable = (g in fingerMap) || g === 'THUMBS_UP';
        if (menuProg) menuProg.style.width = actionable ? `${pct}%` : '0%';
        document.querySelectorAll('#menuLevelGrid .level-btn').forEach((btn) => {
          const lvl = parseInt(btn.dataset.lvl, 10);
          btn.classList.toggle('holding', (g in fingerMap) && fingerMap[g] === lvl);
        });
        if (startBtn) startBtn.classList.toggle('holding', g === 'THUMBS_UP');
      } else {
        if (menuProg) menuProg.style.width = '0%';
        document.querySelectorAll('#menuLevelGrid .level-btn.holding').forEach((btn) => btn.classList.remove('holding'));
        if (startBtn) startBtn.classList.remove('holding');
      }

      // Pause Overlay 3-Card Highlighting
      if (NS.game.state === 'PAUSED') {
        const cCont = document.getElementById('pauseCardContinue');
        const cRestart = document.getElementById('pauseCardRestart');
        if (cCont) cCont.classList.toggle('active', g === 'THUMBS_UP');
        if (cRestart) cRestart.classList.toggle('active', g === 'THUMBS_DOWN');

        const barCont = document.getElementById('pauseBarContinue');
        const barRestart = document.getElementById('pauseBarRestart');
        if (barCont) barCont.style.width = g === 'THUMBS_UP' ? `${pct}%` : '0%';
        if (barRestart) barRestart.style.width = g === 'THUMBS_DOWN' ? `${pct}%` : '0%';
      }

      // Game Over 3-Card Highlighting
      if (NS.game.state === 'GAME_OVER') {
        const cNext = document.getElementById('goCardNext');
        const cAgain = document.getElementById('goCardAgain');
        if (cNext) cNext.classList.toggle('active', g === 'THUMBS_UP');
        if (cAgain) cAgain.classList.toggle('active', g === 'THUMBS_DOWN');

        const barNext = document.getElementById('goBarNext');
        const barAgain = document.getElementById('goBarAgain');
        if (barNext) barNext.style.width = g === 'THUMBS_UP' ? `${pct}%` : '0%';
        if (barAgain) barAgain.style.width = g === 'THUMBS_DOWN' ? `${pct}%` : '0%';
      }
    }

    triggerAction(gesture) {
      if (gesture === 'TIMEOUT_T' && NS.game.state === 'RUNNING') {
        NS.game.pause();
        return;
      }
      if (NS.game.state === 'IDLE') {
        if (!NS.poseCtrl || NS.poseCtrl.calibStage !== 4) return;
        const map = { FINGERS_0: 0, FINGERS_1: 1, FINGERS_2: 2, FINGERS_3: 3, FINGERS_4: 4 };
        if (gesture in map && NS.selectLevelByIndex) {
          NS.selectLevelByIndex(map[gesture]);
          NS.sfx.beep(680, 0.08, 'sine', 0.1);
        } else if (gesture === 'THUMBS_UP') {
          NS.sfx.calibDone();
          NS.game.startFromCalibration();
        }
      } else if (NS.game.state === 'PAUSED') {
        if (gesture === 'THUMBS_UP') {
          NS.game.resume();
        } else if (gesture === 'THUMBS_DOWN') {
          NS.game.restart();
        }
      } else if (NS.game.state === 'GAME_OVER') {
        if (gesture === 'THUMBS_UP') {
          const btnNext = document.getElementById('btnNextLevel');
          if (btnNext && btnNext.style.display !== 'none') btnNext.click();
        } else if (gesture === 'THUMBS_DOWN') {
          NS.game.restart();
        }
      }
    }

    drawHandOverlay(ctx, w, h) {
      if (!this.allHands || this.allHands.length === 0) return;
      ctx.fillStyle = this.detectedGesture === 'TIMEOUT_T' ? '#38bdf8' : '#22c55e';
      for (const hand of this.allHands) {
        for (const p of hand) {
          ctx.beginPath();
          ctx.arc(p.x * w, p.y * h, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  NS.handCtrl = new HandController();
})();
