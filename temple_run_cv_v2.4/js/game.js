(() => {
  'use strict';
  const NS = window.TempleRunCV;

  class GameEngine {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.viewW = window.innerWidth;
      this.viewH = window.innerHeight;
      this.state = 'IDLE'; // IDLE | RUNNING | GAME_OVER
      this.speed = 0;
      this.distance = 0;
      this.elapsed = 0;
      this.timeLeft = NS.CONST.ROUND_DURATION;
      this.isInfinity = false;
      this.activeLanes = 3;
      this.invincibleTimer = 0;
      this.hitFlashTimer = 0;
      this.stoppedSeconds = 0;
      this.obstacles = [];
      this.nextSpawnZ = 18;
      this.trackOffset = 0;
      this.lastTime = 0;
      this.bestInfinityDist = 0;
      try {
        this.bestInfinityDist = parseFloat(localStorage.getItem('temple_run_cv_best_inf_v1') || '0') || 0;
      } catch (_) {}
    }

    resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const appEl = document.getElementById('app');
      this.viewW = (appEl && appEl.clientWidth) || window.innerWidth;
      this.viewH = (appEl && appEl.clientHeight) || window.innerHeight;
      this.canvas.width = Math.floor(this.viewW * dpr);
      this.canvas.height = Math.floor(this.viewH * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resetState() {
      const lvl = NS.config.level ?? 0;
      this.isInfinity = (lvl === 4);
      this.activeLanes = (lvl === 0) ? 1 : 3;
      this.speed = 0;
      this.distance = 0;
      this.elapsed = 0;
      this.timeLeft = NS.CONST.ROUND_DURATION;
      this.invincibleTimer = 0;
      this.hitFlashTimer = 0;
      this.stoppedSeconds = 0;
      this.obstacles = [];
      this.nextSpawnZ = 18;
      this.trackOffset = 0;
      NS.legCtrl.reset();
      NS.laneCtrl.reset();
      NS.jumpCtrl.reset(true);
      NS.squatCtrl.reset();
      NS.rewardCtrl.reset();
      document.getElementById('stopBanner').style.display = 'none';
      const tut = document.getElementById('tutBanner');
      if (tut) tut.style.display = (lvl === 0) ? 'block' : 'none';
    }

    startFromCalibration() {
      document.getElementById('calibOverlay').classList.add('hidden');
      document.getElementById('pipWrap').style.display = NS.dev && NS.dev.enabled ? 'none' : 'block';
      this.resetState();
      this.state = 'RUNNING';
    }

    pause() {
      if (this.state !== 'RUNNING') return;
      this.state = 'PAUSED';
      document.getElementById('stopBanner').style.display = 'none';
      const tut = document.getElementById('tutBanner');
      if (tut) tut.style.display = 'none';
      const isDev = !!(NS.dev && NS.dev.enabled);
      const pauseCamWrap = document.getElementById('pauseCamWrap');
      const pauseGestureCards = document.getElementById('pauseGestureCards');
      if (pauseCamWrap) pauseCamWrap.classList.toggle('hidden', isDev);
      if (pauseGestureCards) pauseGestureCards.classList.toggle('hidden', isDev);
      if (NS.poseCtrl) {
        NS.poseCtrl.crossArmsStart = 0;
        NS.poseCtrl.pauseGraceUntil = (performance.now() / 1000) + 0.45;
      }
      if (NS.handCtrl && NS.handCtrl.resetHold) NS.handCtrl.resetHold(0.45);
      document.getElementById('pauseOverlay').classList.remove('hidden');
      document.getElementById('btnPauseContinue').focus();
    }

    resume() {
      if (this.state !== 'PAUSED') return;
      document.getElementById('pauseOverlay').classList.add('hidden');
      this.lastTime = performance.now();
      this.state = 'RUNNING';
    }

    restart() {
      document.getElementById('gameOverOverlay').classList.add('hidden');
      document.getElementById('pauseOverlay').classList.add('hidden');
      this.resetState();
      this.state = 'RUNNING';
    }

    returnToMainMenu() {
      this.state = 'IDLE';
      document.getElementById('gameOverOverlay').classList.add('hidden');
      document.getElementById('pauseOverlay').classList.add('hidden');
      document.getElementById('stopBanner').style.display = 'none';
      const tut = document.getElementById('tutBanner');
      if (tut) tut.style.display = 'none';
      document.getElementById('pipWrap').style.display = 'none';
      document.getElementById('calibOverlay').classList.remove('hidden');
      if (NS.handCtrl && NS.handCtrl.resetHold) NS.handCtrl.resetHold(0.45);
      if (NS.updateMainMenuStartButtons) NS.updateMainMenuStartButtons();
    }

    triggerGameOver(reason) {
      this.state = 'GAME_OVER';
      NS.sfx.calibDone();
      document.getElementById('stopBanner').style.display = 'none';
      const tut = document.getElementById('tutBanner');
      if (tut) tut.style.display = 'none';

      if (this.isInfinity && this.distance > this.bestInfinityDist) {
        this.bestInfinityDist = this.distance;
        try {
          localStorage.setItem('temple_run_cv_best_inf_v1', String(Math.floor(this.bestInfinityDist)));
        } catch (_) {}
      }

      const lvl = NS.config.level ?? 0;
      const preset = NS.LEVEL_PRESETS[lvl] || NS.LEVEL_PRESETS[0];
      document.getElementById('goTitle').textContent = this.isInfinity ? 'Infinity Jog Summary' : `${preset.name} Complete!`;
      document.getElementById('gameOverReason').textContent = this.isInfinity
        ? `${reason} Best Infinity Jog: ${Math.floor(this.bestInfinityDist)} m`
        : reason;
      document.getElementById('goScore').textContent = Math.floor(NS.rewardCtrl.score);
      document.getElementById('goDist').textContent = `${Math.floor(this.distance)} m`;
      document.getElementById('goSteps').textContent = NS.legCtrl.totalSteps;
      

      const nextBtn = document.getElementById('btnNextLevel');
      if (lvl < 4) {
        const nextPreset = NS.LEVEL_PRESETS[lvl + 1];
        nextBtn.textContent = `▶ Continue to ${nextPreset.name}`;
        nextBtn.style.display = 'inline-flex';
      } else {
        nextBtn.style.display = 'none';
      }

      document.getElementById('gameOverOverlay').classList.remove('hidden');
    }

    spawnTestObstacle(type, zDist = 18) {
      this.obstacles.push({ lane: NS.laneCtrl.targetLane, z: zDist, type, hit: false });
    }

    spawnEntities() {
      const lvl = NS.config.level ?? 0;
      let rate = Math.max(0.4, NS.config.obstacleSpawnRate || 1.0);
      let amount = Math.min(3, Math.max(1, Math.round(NS.config.obstacleAmount || 1)));
      let wallChance = NS.config.wallChance ?? 0.15;

      // Infinity mode scales difficulty over time while keeping at least 1 lane passable
      if (this.isInfinity) {
        rate = Math.min(2.4, 0.9 + this.elapsed / 45);
        amount = this.elapsed >= 20 ? 2 : 1;
        wallChance = Math.min(0.45, 0.18 + this.elapsed / 120);
      }

      while (this.nextSpawnZ < 58) {
        const z = this.nextSpawnZ;

        // Lv 0 Phase 1 (0-15s): 1-Lane Tutorial (no walls, only Hurdle & Barrier in Center Lane 1)
        if (lvl === 0 && this.elapsed < 15) {
          const type = (Math.floor(this.elapsed / 5) % 2 === 1) ? 'HURDLE' : 'BARRIER';
          this.obstacles.push({ lane: 1, z, type, hit: false });
          NS.rewardCtrl.spawnForWave(z, type, 1, 1);
          this.nextSpawnZ += 16;
          continue;
        }

        // 3-Lane Spawning: ALWAYS leave at least 1 lane completely open & passable
        const lanes = [0, 1, 2];
        for (let i = lanes.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
        }

        const blockedCount = Math.min(3, amount);
        const blocked = lanes.slice(0, blockedCount);
        const passableLane = blockedCount === 3 ? blocked[0] : lanes[blockedCount];
        let passableType = 'HURDLE';

        blocked.forEach((lane, idx) => {
          let type = 'HURDLE';
          if (blockedCount === 3 && idx === 0) {
            // Guarantee at least one lane is passable via Jump (HURDLE) or Slide (BARRIER)
            type = Math.random() < 0.5 ? 'HURDLE' : 'BARRIER';
            passableType = type;
          } else {
            const roll = Math.random();
            if (roll < wallChance) type = 'PILLAR';
            else if (roll < wallChance + (1 - wallChance) * 0.5) type = 'HURDLE';
            else type = 'BARRIER';
          }
          this.obstacles.push({ lane, z, type, hit: false });
        });

        if (blockedCount === 3) {
          NS.rewardCtrl.spawnForWave(z, passableType, passableLane, passableLane);
        } else {
          const primaryType = this.obstacles[this.obstacles.length - 1].type;
          NS.rewardCtrl.spawnForWave(z, primaryType, blocked[0], passableLane);
        }

        this.nextSpawnZ += Math.max(6.5, (13 + Math.random() * 7) / rate);
      }
    }

    updateTutorialBanner() {
      const tut = document.getElementById('tutBanner');
      if (!tut) return;
      if ((NS.config.level ?? 0) !== 0 || this.state !== 'RUNNING') {
        tut.style.display = 'none';
        return;
      }
      tut.style.display = 'block';
      const tTitle = document.getElementById('tutBannerTitle');
      const tSub = document.getElementById('tutBannerSub');
      if (this.elapsed < 5) {
        this.activeLanes = 1;
        tTitle.textContent = 'Lv 0 Tutorial (1/4): Run in Place';
        tSub.textContent = 'Alternate lifting your left & right feet to jog forward on the single lane.';
      } else if (this.elapsed < 10) {
        this.activeLanes = 1;
        tTitle.textContent = 'Lv 0 Tutorial (2/4): Jump Hurdles';
        tSub.textContent = 'Raise BOTH hands above your shoulders (or W / ↑ in Dev Mode) to jump!';
      } else if (this.elapsed < 15) {
        this.activeLanes = 1;
        tTitle.textContent = 'Lv 0 Tutorial (3/4): Squat to Slide';
        tSub.textContent = 'Squat down (or S / ↓ in Dev Mode) to slide under orange barriers.';
      } else {
        this.activeLanes = 3;
        tTitle.textContent = 'Lv 0 Tutorial (4/4): 3 Lanes & Impassable Walls!';
        tSub.textContent = 'Extend Left or Right arm once to SWAP lanes (stays in lane). Gray WALLS cannot be jumped or slid—swap to an open lane!';
      }
    }

    handleObstacleHit(ob) {
      ob.hit = true;
      NS.sfx.crash();
      this.speed = Math.max(0, this.speed * 0.35 - 1.5);
      this.invincibleTimer = NS.CONST.INVINCIBLE_DURATION;
      this.hitFlashTimer = 0.45;
    }

    update(dt) {
      if (this.state !== 'RUNNING') return;

      this.elapsed += dt;
      if (!this.isInfinity) {
        this.timeLeft = Math.max(0, this.timeLeft - dt);
        if (this.timeLeft <= 0) {
          this.triggerGameOver("Time's Up! 30-second level complete.");
          return;
        }
      }

      this.updateTutorialBanner();

      if (this.invincibleTimer > 0) this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
      if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);

      const { BASE_MAX_SPEED } = NS.CONST;
      const poseCtrl = NS.poseCtrl;
      const dev = NS.dev;
      const isDev = dev && dev.enabled;

      NS.laneCtrl.update(dt);
      const canAct = isDev || poseCtrl.fullBodyInBox;
      NS.jumpCtrl.updatePhysics(dt, canAct, NS.squatCtrl.slideTimer > 0);
      NS.squatCtrl.updateSlide(dt, canAct, NS.jumpCtrl.isJumping, isDev);

      let targetSpeed = 0;
      if (NS.squatCtrl.slideTimer > 0) {
        targetSpeed = NS.config.slideSpeed;
      } else if (isDev) {
        targetSpeed = dev.getTargetSpeed();
      } else if (poseCtrl.fullBodyInBox && poseCtrl.standingUpright) {
        const ratio = Math.min(1.4, NS.legCtrl.cadence / NS.config.maxCadenceStepsPerSec);
        targetSpeed = ratio * BASE_MAX_SPEED * NS.config.speedMultiplier;
      }

      if (targetSpeed > this.speed) {
        this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 6.5);
      } else {
        this.speed = Math.max(0, this.speed - NS.config.decelRate * dt * 2.4);
        if (this.speed < 0.05) this.speed = 0;
      }

      const dz = this.speed * dt;
      this.distance += dz;
      NS.rewardCtrl.addDistanceScore(dz);
      this.trackOffset = (this.trackOffset + dz) % 4;
      this.nextSpawnZ -= dz;

      this.spawnEntities();

      const isInvincible = this.invincibleTimer > 0 || (isDev && dev.godMode);
      for (const ob of this.obstacles) {
        ob.z -= dz;
        if (!ob.hit && ob.z <= 0.65 && ob.z >= -0.65 && Math.round(NS.laneCtrl.laneX) === ob.lane) {
          if (isInvincible) { ob.hit = true; continue; }
          if (ob.type === 'HURDLE' && NS.jumpCtrl.yOffset < 0.72) this.handleObstacleHit(ob);
          else if (ob.type === 'BARRIER' && NS.squatCtrl.slideTimer <= 0) this.handleObstacleHit(ob);
          else if (ob.type === 'PILLAR') this.handleObstacleHit(ob);
        }
      }
      this.obstacles = this.obstacles.filter((o) => o.z > -2);

      NS.rewardCtrl.update(dz, NS.laneCtrl.laneX, NS.jumpCtrl.yOffset, NS.squatCtrl.slideTimer > 0);

      this.stoppedSeconds = (!isDev && this.speed < 0.15) ? this.stoppedSeconds + dt : 0;
      const banner = document.getElementById('stopBanner');
      if (this.stoppedSeconds >= 2.0) {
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

    project(laneFloat, z, yWorld) {
      const w = this.viewW || window.innerWidth;
      const h = this.viewH || window.innerHeight;
      const isPortrait = h > w;
      const horizonY = h * (isPortrait ? 0.34 : 0.36);
      const groundY = h * 0.90;
      const safeZ = Math.max(-1.6, z);
      const scale = NS.CONST.PLAYER_Z / (safeZ + NS.CONST.PLAYER_Z);
      const laneSpread = isPortrait ? w * 0.27 : Math.min(w * 0.24, h * 0.36);
      const laneOffset = (laneFloat - 1) * laneSpread * scale;
      const screenX = w * 0.5 + laneOffset;
      const baseY = horizonY + (groundY - horizonY) * scale;
      const screenY = baseY - yWorld * (h * 0.22) * scale;
      return { x: screenX, y: screenY, scale };
    }

    render() {
      const ctx = this.ctx;
      const w = this.viewW || window.innerWidth;
      const h = this.viewH || window.innerHeight;
      const horizonY = h * (h > w ? 0.34 : 0.36);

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

      // Draw 1-lane road during Lv 0 Phase 1, or full 3-lane road otherwise
      const leftEdge = this.activeLanes === 1 ? 0.45 : -0.65;
      const rightEdge = this.activeLanes === 1 ? 1.55 : 2.65;

      const topLeft = this.project(leftEdge, 58, 0);
      const topRight = this.project(rightEdge, 58, 0);
      const botLeft = this.project(leftEdge, 0, 0);
      const botRight = this.project(rightEdge, 0, 0);

      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(topLeft.x, horizonY);
      ctx.lineTo(topRight.x, horizonY);
      ctx.lineTo(botRight.x, h);
      ctx.lineTo(botLeft.x, h);
      ctx.closePath();
      ctx.fill();

      if (this.activeLanes === 3) {
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.22)';
        ctx.lineWidth = 2;
        for (const div of [0.5, 1.5]) {
          const pTop = this.project(div, 58, 0);
          const pBot = this.project(div, 0, 0);
          ctx.beginPath();
          ctx.moveTo(pTop.x, horizonY);
          ctx.lineTo(pBot.x, h);
          ctx.stroke();
        }
      }

      ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.lineWidth = 2;
      for (let z = 4 - this.trackOffset; z < 56; z += 4) {
        if (z < 0) continue;
        const pL = this.project(leftEdge + 0.05, z, 0);
        const pR = this.project(rightEdge - 0.05, z, 0);
        ctx.beginPath();
        ctx.moveTo(pL.x, pL.y);
        ctx.lineTo(pR.x, pR.y);
        ctx.stroke();
      }

      const drawables = [];
      for (const c of NS.rewardCtrl.coinItems) drawables.push({ kind: 'COIN', z: c.z, item: c });
      for (const o of this.obstacles) drawables.push({ kind: 'OBS', z: o.z, item: o });
      drawables.sort((a, b) => b.z - a.z);

      for (const d of drawables) {
        if (d.z < -0.8) continue;
        if (d.kind === 'COIN') {
          const c = d.item;
          const p = this.project(c.lane, c.z, c.y);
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
          const p = this.project(o.lane, o.z, 0);
          const ow = (h > w ? w * 0.22 : Math.min(w * 0.19, h * 0.28)) * p.scale;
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
            // Impassable WALL (PILLAR)
            const ph = h * 0.38 * p.scale;
            ctx.fillStyle = '#475569';
            ctx.fillRect(p.x - ow * 0.44, p.y - ph, ow * 0.88, ph);
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = Math.max(1.5, 2.5 * p.scale);
            ctx.strokeRect(p.x - ow * 0.44, p.y - ph, ow * 0.88, ph);
            if (p.scale > 0.22) {
              ctx.fillStyle = '#fca5a5';
              ctx.font = `800 ${Math.max(9, Math.floor(15 * p.scale))}px Inter, sans-serif`;
              ctx.textAlign = 'center';
              ctx.fillText('WALL', p.x, p.y - ph * 0.5);
            }
          }
        }
      }

      const pp = this.project(NS.laneCtrl.laneX, 0, NS.jumpCtrl.yOffset);
      const isSliding = NS.squatCtrl.slideTimer > 0;
      const sizeFactor = Math.min(1.15, Math.max(0.65, Math.min(w, h) / 680));
      const pw = 46 * sizeFactor * pp.scale;
      const ph = (isSliding ? 44 : 96) * sizeFactor * pp.scale;

      const sp = this.project(NS.laneCtrl.laneX, 0, 0);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y + 4, pw * 0.65, 10 * sp.scale, 0, 0, Math.PI * 2);
      ctx.fill();

      const inv = this.invincibleTimer > 0;
      ctx.save();
      if (inv) {
        ctx.globalAlpha = 0.45 + 0.45 * Math.sin(performance.now() * 0.025);
      }

      ctx.fillStyle = isSliding ? '#38bdf8' : '#f59e0b';
      ctx.beginPath();
      ctx.roundRect(pp.x - pw * 0.5, pp.y - ph, pw, ph, 12);
      ctx.fill();

      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(pp.x, pp.y - ph - 14 * pp.scale, 15 * sizeFactor * pp.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (inv) {
        const shieldR = Math.max(pw, ph * 0.68);
        ctx.save();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
        ctx.beginPath();
        ctx.arc(pp.x, pp.y - ph * 0.55, shieldR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      if (this.hitFlashTimer > 0) {
        ctx.save();
        ctx.fillStyle = `rgba(239, 68, 68, ${this.hitFlashTimer * 0.55})`;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }
  }

  NS.game = new GameEngine();
})();
