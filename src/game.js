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
      this.lane = 1;
      this.laneX = 1;
      this.speed = 0;
      this.distance = 0;
      this.score = 0;
      this.coins = 0;
      this.timeLeft = NS.CONST.ROUND_DURATION;
      this.invincibleTimer = 0;
      this.hitFlashTimer = 0;
      this.stoppedSeconds = 0;
      this.obstacles = [];
      this.coinItems = [];
      this.nextSpawnZ = 18;
      this.trackOffset = 0;
      this.lastTime = 0;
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
      this.lane = 1;
      this.laneX = 1;
      this.speed = 0;
      this.distance = 0;
      this.score = 0;
      this.coins = 0;
      this.timeLeft = NS.CONST.ROUND_DURATION;
      this.invincibleTimer = 0;
      this.hitFlashTimer = 0;
      this.stoppedSeconds = 0;
      this.obstacles = [];
      this.coinItems = [];
      this.nextSpawnZ = 18;
      this.trackOffset = 0;
      NS.poseCtrl.totalSteps = 0;
      NS.poseCtrl.stepTimes = [];
      NS.jumpCtrl.reset(true);
      NS.squatCtrl.reset();
      document.getElementById('stopBanner').style.display = 'none';
    }

    startFromCalibration() {
      document.getElementById('calibOverlay').classList.add('hidden');
      document.getElementById('pipWrap').style.display = NS.dev && NS.dev.enabled ? 'none' : 'block';
      this.resetState();
      this.state = 'RUNNING';
    }

    restart() {
      document.getElementById('gameOverOverlay').classList.add('hidden');
      this.resetState();
      this.state = 'RUNNING';
    }

    triggerGameOver(reason) {
      this.state = 'GAME_OVER';
      NS.sfx.calibDone();
      document.getElementById('stopBanner').style.display = 'none';
      document.getElementById('gameOverReason').textContent = reason;
      document.getElementById('goScore').textContent = Math.floor(this.score);
      document.getElementById('goDist').textContent = `${Math.floor(this.distance)} m`;
      document.getElementById('goSteps').textContent = NS.poseCtrl.totalSteps;
      document.getElementById('goRestartProgress').style.width = '0%';
      document.getElementById('gameOverOverlay').classList.remove('hidden');
    }

    spawnTestObstacle(type, zDist = 18) {
      this.obstacles.push({ lane: this.lane, z: zDist, type, hit: false });
    }

    spawnEntities() {
      const rate = Math.max(0.4, NS.config.obstacleSpawnRate || 1.0);
      const amount = Math.min(2, Math.max(1, Math.round(NS.config.obstacleAmount || 1)));

      while (this.nextSpawnZ < 58) {
        const z = this.nextSpawnZ;
        const lanes = [0, 1, 2];
        for (let i = lanes.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
        }

        const blocked = lanes.slice(0, amount);
        const freeLane = lanes[amount] !== undefined ? lanes[amount] : (blocked[0] + 1) % 3;

        for (const lane of blocked) {
          const roll = Math.random();
          let type = 'HURDLE';
          if (roll < 0.34) type = 'HURDLE';
          else if (roll < 0.68) type = 'BARRIER';
          else type = 'PILLAR';
          this.obstacles.push({ lane, z, type, hit: false });
        }

        const primaryType = this.obstacles[this.obstacles.length - 1].type;
        const primaryLane = blocked[0];
        const coinLane = primaryType === 'PILLAR' ? freeLane : primaryLane;

        // Coins BEFORE the obstacle
        this.coinItems.push({ lane: coinLane, z: z - 4.4, y: 0.45, collected: false });
        this.coinItems.push({ lane: coinLane, z: z - 2.2, y: 0.45, collected: false });

        // Coin AT the obstacle (over hurdle, under barrier, or in free lane)
        if (primaryType === 'HURDLE') {
          this.coinItems.push({ lane: primaryLane, z, y: 1.2, collected: false });
        } else if (primaryType === 'BARRIER') {
          this.coinItems.push({ lane: primaryLane, z, y: 0.35, collected: false });
        } else {
          this.coinItems.push({ lane: freeLane, z, y: 0.45, collected: false });
        }

        // Coins AFTER the obstacle
        this.coinItems.push({ lane: coinLane, z: z + 2.4, y: 0.45, collected: false });
        this.coinItems.push({ lane: coinLane, z: z + 4.6, y: 0.45, collected: false });

        const gap = Math.max(6.5, (13 + Math.random() * 7) / rate);
        this.nextSpawnZ += gap;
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

      // 30-second countdown timer
      this.timeLeft = Math.max(0, this.timeLeft - dt * !NS.dev.disableTimer);
      if (this.timeLeft <= 0) {
        this.triggerGameOver("Time's Up! 30-second run complete.");
        return;
      }

      if (this.invincibleTimer > 0) this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
      if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);

      const { BASE_MAX_SPEED } = NS.CONST;
      const poseCtrl = NS.poseCtrl;
      const dev = NS.dev;
      const iskeyInput = dev.keyInput;

      this.lane = iskeyInput ? dev.lane : poseCtrl.targetLane;
      this.laneX += (this.lane - this.laneX) * Math.min(1, dt * 12);

      // Delegate Jump & Squat physics to dedicated modules
      const canAct = iskeyInput || poseCtrl.fullBodyInBox;
      NS.jumpCtrl.updatePhysics(dt, canAct, NS.squatCtrl.slideTimer > 0);
      NS.squatCtrl.updateSlide(dt, canAct, NS.jumpCtrl.isJumping, iskeyInput);

      let targetSpeed = 0;
      if (NS.squatCtrl.slideTimer > 0) {
        targetSpeed = this.speed; // NS.config.slideSpeed;
      } else if (dev.autoRun) {
        targetSpeed = dev.getTargetSpeed();
      } else if (iskeyInput && dev.addSpeed) {
        targetSpeed = this.speed + dev.getTargetSpeed();
        dev.addSpeed = false;
      } else if (poseCtrl.fullBodyInBox && poseCtrl.standingUpright) {
        const ratio = Math.min(1.4, poseCtrl.cadence / NS.config.maxCadenceStepsPerSec);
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
      this.score += dz * 10;
      this.trackOffset = (this.trackOffset + dz) % 4;
      this.nextSpawnZ -= dz;

      this.spawnEntities();

      // Obstacles & Collisions (Speed deduction + Invincibility shield)
      const isInvincible = this.invincibleTimer > 0 || ( dev.godMode );
      for (const ob of this.obstacles) {
        ob.z -= dz;
        if (!ob.hit && ob.z <= 0.65 && ob.z >= -0.65 && Math.round(this.laneX) === ob.lane) {
          if (isInvincible) {
            ob.hit = true;
            continue;
          }
          if (ob.type === 'HURDLE' && NS.jumpCtrl.yOffset < 0.72) {
            this.handleObstacleHit(ob);
          } else if (ob.type === 'BARRIER' && NS.squatCtrl.slideTimer <= 0) {
            this.handleObstacleHit(ob);
          } else if (ob.type === 'PILLAR') {
            this.handleObstacleHit(ob);
          }
        }
      }
      this.obstacles = this.obstacles.filter((o) => o.z > -2);

      // Coins
      for (const c of this.coinItems) {
        c.z -= dz;
        if (!c.collected && c.z <= 0.8 && c.z >= -0.6 && Math.round(this.laneX) === c.lane) {
          const playerTop = NS.squatCtrl.slideTimer > 0 ? 0.7 : NS.jumpCtrl.yOffset + 1.5;
          if (c.y >= NS.jumpCtrl.yOffset - 0.3 && c.y <= playerTop) {
            c.collected = true;
            this.coins++;
            this.score += 50;
            NS.sfx.coin();
          }
        }
      }
      this.coinItems = this.coinItems.filter((c) => !c.collected && c.z > -2);

      // Stop-reason banner (pose mode)
      if (!iskeyInput && this.speed < 0.15) {
        this.stoppedSeconds += dt;
      } else {
        this.stoppedSeconds = 0;
      }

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

      const topLeft = this.project(-0.65, 58, 0);
      const topRight = this.project(2.65, 58, 0);
      const botLeft = this.project(-0.65, 0, 0);
      const botRight = this.project(2.65, 0, 0);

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
        const pTop = this.project(div, 58, 0);
        const pBot = this.project(div, 0, 0);
        ctx.beginPath();
        ctx.moveTo(pTop.x, horizonY);
        ctx.lineTo(pBot.x, h);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.lineWidth = 2;
      for (let z = 4 - this.trackOffset; z < 56; z += 4) {
        if (z < 0) continue;
        const pL = this.project(-0.6, z, 0);
        const pR = this.project(2.6, z, 0);
        ctx.beginPath();
        ctx.moveTo(pL.x, pL.y);
        ctx.lineTo(pR.x, pR.y);
        ctx.stroke();
      }

      const drawables = [];
      for (const c of this.coinItems) drawables.push({ kind: 'COIN', z: c.z, item: c });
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
            const ph = h * 0.36 * p.scale;
            ctx.fillStyle = '#64748b';
            ctx.fillRect(p.x - ow * 0.42, p.y - ph, ow * 0.84, ph);
            ctx.strokeStyle = '#94a3b8';
            ctx.lineWidth = Math.max(1, 2 * p.scale);
            ctx.strokeRect(p.x - ow * 0.42, p.y - ph, ow * 0.84, ph);
          }
        }
      }

      const pp = this.project(this.laneX, 0, NS.jumpCtrl.yOffset);
      const isSliding = NS.squatCtrl.slideTimer > 0;
      const sizeFactor = Math.min(1.15, Math.max(0.65, Math.min(w, h) / 680));
      const pw = 46 * sizeFactor * pp.scale;
      const ph = (isSliding ? 44 : 96) * sizeFactor * pp.scale;

      const sp = this.project(this.laneX, 0, 0);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y + 4, pw * 0.65, 10 * sp.scale, 0, 0, Math.PI * 2);
      ctx.fill();

      // Invincibility visual blink + glowing shield ring
      const inv = this.invincibleTimer > 0;
      ctx.save();
      if (inv) {
        const pulse = 0.45 + 0.45 * Math.sin(performance.now() * 0.025);
        ctx.globalAlpha = pulse;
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
