(() => {
  'use strict';
  const NS = window.TempleRunCV;

  const TUT_STAGE_GOALS = [
    { target: 15, unit: 'm' },     // Stage 0: Run 15m
    { target: 2, unit: 'hurdles' }, // Stage 1: Jump 2 hurdles
    { target: 2, unit: 'barriers' },// Stage 2: Slide 2 barriers
    { target: 2, unit: 'walls' },   // Stage 3: Switch lanes around 2 walls
    { target: 2, unit: 'waves' }    // Stage 4: Combined mastery & scoring
  ];

  class GameEngine {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.viewW = window.innerWidth;
      this.viewH = window.innerHeight;
      this.state = 'IDLE'; // IDLE | RUNNING | PAUSED | GAME_OVER
      this.speed = 0;
      this.distance = 0;
      this.elapsed = 0;
      this.timeLeft = NS.CONST.ROUND_DURATION;
      this.isInfinity = false;
      this.isTutorial = false;
      this.tutStage = 0;
      this.tutProgress = 0;
      this.tutCompleted = false;
      this.activeLanes = 3;
      this.invincibleTimer = 0;
      this.hitFlashTimer = 0;
      this.coinBagBounce = 0;
      this.coinBagShake = 0;
      this.stoppedSeconds = 0;
      this.obstacles = [];
      this.nextWaveId = 1;
      this.waveHitMap = {};
      this.waveClearedSet = new Set();
      this.floatingTexts = [];
      this.particles = [];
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
      this.isTutorial = (lvl === 0);
      this.isInfinity = (lvl === 4);
      this.tutStage = 0;
      this.tutProgress = 0;
      this.tutCompleted = false;
      this.activeLanes = this.isTutorial ? 1 : 3;
      this.speed = 0;
      this.distance = 0;
      this.elapsed = 0;
      this.timeLeft = NS.CONST.ROUND_DURATION;
      this.invincibleTimer = 0;
      this.hitFlashTimer = 0;
      this.coinBagBounce = 0;
      this.coinBagShake = 0;
      this.stoppedSeconds = 0;
      this.obstacles = [];
      this.nextWaveId = 1;
      this.waveHitMap = {};
      this.waveClearedSet = new Set();
      this.floatingTexts = [];
      this.particles = [];
      this.nextSpawnZ = this.isTutorial ? 10 : 18;
      this.trackOffset = 0;
      NS.legCtrl.reset();
      NS.laneCtrl.reset();
      NS.jumpCtrl.reset(true);
      NS.squatCtrl.reset();
      NS.rewardCtrl.reset();
      document.getElementById('stopBanner').style.display = 'none';
      const tut = document.getElementById('tutBanner');
      if (tut) tut.style.display = this.isTutorial ? 'block' : 'none';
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
      if (NS.poseCtrl && NS.poseCtrl.prepareLevelSelectMenu) NS.poseCtrl.prepareLevelSelectMenu();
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
      const r = NS.rewardCtrl;
      document.getElementById('goTitle').textContent = this.isInfinity
        ? 'Infinity Jog Summary'
        : (this.isTutorial && this.tutCompleted ? '🎉 Tutorial Mastered!' : `${preset.name} Complete!`);
      document.getElementById('gameOverReason').textContent = this.isInfinity
        ? `${reason} Best Infinity Jog: ${Math.floor(this.bestInfinityDist)} m`
        : reason;
      document.getElementById('goScore').textContent = Math.floor(r.score);
      document.getElementById('goDist').textContent = `${Math.floor(this.distance)} m`;
      document.getElementById('goSteps').textContent = NS.legCtrl.totalSteps;

      const breakdownEl = document.getElementById('goScoreBreakdown');
      if (breakdownEl) {
        const droppedPart = r.droppedCoins > 0 ? ` · 💸 Dropped -${r.droppedCoins} coins` : '';
        const streakPart = r.bestStreak > 0 ? ` · 🔥 Best Streak ×${r.bestStreak}` : '';
        breakdownEl.textContent =
          `Score = Distance (+${Math.floor(r.distanceScore)}) + Coin Bag (+${Math.floor(r.coinScore)}, ${r.coins} 💰) + Pass Bonus (+${Math.floor(r.bonusScore)})${droppedPart}${streakPart}`;
      }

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
      const waveId = this.nextWaveId++;
      this.obstacles.push({ lane: NS.laneCtrl.targetLane, z: zDist, type, hit: false, waveId });
    }

    spawnFloatingText(title, subtitle, color, scale = 1.0) {
      const pp = this.project(NS.laneCtrl.laneX, 0, NS.jumpCtrl.yOffset);
      this.floatingTexts.push({
        x: pp.x,
        y: Math.max(120, pp.y - 135),
        title,
        subtitle: subtitle || '',
        color,
        scale,
        age: 0,
        life: 1.15
      });
    }

    spawnPraiseSparkles(color, count = 14) {
      const pp = this.project(NS.laneCtrl.laneX, 0, NS.jumpCtrl.yOffset);
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const spd = 90 + Math.random() * 170;
        this.particles.push({
          kind: 'SPARKLE',
          x: pp.x + (Math.random() - 0.5) * 24,
          y: pp.y - 60 + (Math.random() - 0.5) * 30,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 65,
          size: 3.5 + Math.random() * 4,
          color,
          age: 0,
          life: 0.65 + Math.random() * 0.3
        });
      }
    }

    spawnCoinSpill(dropCount) {
      const pp = this.project(NS.laneCtrl.laneX, 0, NS.jumpCtrl.yOffset);
      const count = Math.max(3, Math.min(10, dropCount * 2));
      for (let i = 0; i < count; i++) {
        const dir = (i % 2 === 0 ? 1 : -1) * (0.55 + Math.random() * 0.85);
        this.particles.push({
          kind: 'COIN_DROP',
          x: pp.x + (Math.random() - 0.5) * 18,
          y: pp.y - 52,
          vx: dir * (110 + Math.random() * 120),
          vy: -(180 + Math.random() * 140),
          size: 8 + Math.random() * 3,
          color: '#fbbf24',
          groundY: pp.y + 8,
          age: 0,
          life: 1.05 + Math.random() * 0.25
        });
      }
    }

    advanceTutorialStage() {
      this.tutStage++;
      this.tutProgress = 0;
      this.activeLanes = this.tutStage >= 3 ? 3 : 1;

      // Clear distant obstacles from the previous lesson so the next lesson appears right away
      this.obstacles = this.obstacles.filter((o) => o.z < 10);
      this.nextSpawnZ = Math.min(this.nextSpawnZ, 17);

      if (NS.sfx && NS.sfx.stageUp) NS.sfx.stageUp();
      this.spawnFloatingText('✓ LESSON CLEAR!', `Step ${Math.min(5, this.tutStage + 1)}/5 Unlocked`, '#22c55e', 1.15);
      this.spawnPraiseSparkles('#22c55e', 18);
    }

    handleTutorialWaveCleared(clearedType) {
      if (!this.isTutorial || this.tutCompleted) return;
      const goal = TUT_STAGE_GOALS[this.tutStage];
      if (!goal) return;

      if (this.tutStage === 1 && clearedType === 'HURDLE') {
        this.tutProgress++;
      } else if (this.tutStage === 2 && clearedType === 'BARRIER') {
        this.tutProgress++;
      } else if (this.tutStage === 3 && clearedType === 'PILLAR') {
        this.tutProgress++;
      } else if (this.tutStage === 4) {
        this.tutProgress++;
      } else {
        return;
      }

      if (this.tutProgress >= goal.target) {
        if (this.tutStage < TUT_STAGE_GOALS.length - 1) {
          this.advanceTutorialStage();
        } else {
          this.tutCompleted = true;
          this.triggerGameOver('Tutorial Mastered! You learned Run, Jump, Slide, Lane Swap, Coin Bag & Scoring!');
        }
      }
    }

    spawnEntities() {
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

        // Lv 0 Tutorial: Mastery-based spawning (Infinity framework — never times out!)
        if (this.isTutorial) {
          if (this.tutStage === 0) {
            // Stage 0: Run in Place — coin trails only so players learn stepping & coin scoring first
            NS.rewardCtrl.spawnCoinLine(z, 4, 1, 2.2);
            this.nextSpawnZ += 12.5;
            continue;
          }
          if (this.tutStage === 1) {
            // Stage 1: Jump Hurdles (1 lane)
            const waveId = this.nextWaveId++;
            this.obstacles.push({ lane: 1, z, type: 'HURDLE', hit: false, waveId });
            NS.rewardCtrl.spawnForWave(z, 'HURDLE', 1, 1);
            this.nextSpawnZ += 18;
            continue;
          }
          if (this.tutStage === 2) {
            // Stage 2: Squat to Slide (1 lane)
            const waveId = this.nextWaveId++;
            this.obstacles.push({ lane: 1, z, type: 'BARRIER', hit: false, waveId });
            NS.rewardCtrl.spawnForWave(z, 'BARRIER', 1, 1);
            this.nextSpawnZ += 18;
            continue;
          }
          if (this.tutStage === 3) {
            // Stage 3: Switch Lanes & Dodge Impassable Walls (3 lanes)
            const waveId = this.nextWaveId++;
            const wallLane = NS.laneCtrl.targetLane;
            const openChoices = [0, 1, 2].filter((l) => l !== wallLane);
            const guideLane = openChoices[Math.floor(Math.random() * openChoices.length)];
            this.obstacles.push({ lane: wallLane, z, type: 'PILLAR', hit: false, waveId });
            NS.rewardCtrl.spawnForWave(z, 'PILLAR', wallLane, guideLane);
            this.nextSpawnZ += 18;
            continue;
          }
          // Stage 4: Final mixed 3-lane wave (never blocks all 3 lanes)
          const waveId = this.nextWaveId++;
          const mixTypes = ['HURDLE', 'BARRIER', 'PILLAR'];
          const primaryType = mixTypes[this.tutProgress % mixTypes.length];
          const primaryLane = NS.laneCtrl.targetLane;
          const freeChoices = [0, 1, 2].filter((l) => l !== primaryLane);
          const freeLane = freeChoices[0];
          this.obstacles.push({ lane: primaryLane, z, type: primaryType, hit: false, waveId });
          NS.rewardCtrl.spawnForWave(z, primaryType, primaryLane, freeLane);
          this.nextSpawnZ += 17;
          continue;
        }

        // 3-Lane Spawning (Lv 1–3 & ∞ Infinity): ALWAYS leave at least 1 lane passable
        const lanes = [0, 1, 2];
        for (let i = lanes.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
        }

        const waveId = this.nextWaveId++;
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
          this.obstacles.push({ lane, z, type, hit: false, waveId });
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
      if (!this.isTutorial || this.state !== 'RUNNING') {
        tut.style.display = 'none';
        return;
      }
      tut.style.display = 'block';
      const tTitle = document.getElementById('tutBannerTitle');
      const tSub = document.getElementById('tutBannerSub');
      const tFormula = document.getElementById('tutScoreFormula');
      const tProg = document.getElementById('tutStageProgress');

      const goal = TUT_STAGE_GOALS[this.tutStage] || TUT_STAGE_GOALS[0];
      let pct = 0;

      if (this.tutStage === 0) {
        this.activeLanes = 1;
        const distDone = Math.min(goal.target, Math.floor(this.distance));
        pct = Math.min(100, (this.distance / goal.target) * 100);
        tTitle.textContent = `Lv 0 Tutorial (1/5): Run in Place — ${distDone}/${goal.target} m`;
        tSub.textContent = 'Lift your left & right feet alternately (or hold Space / Auto-Run) to jog forward and fill your Coin Bag!';
      } else if (this.tutStage === 1) {
        this.activeLanes = 1;
        pct = Math.min(100, (this.tutProgress / goal.target) * 100);
        tTitle.textContent = `Lv 0 Tutorial (2/5): Jump Hurdles — ${this.tutProgress}/${goal.target}`;
        tSub.textContent = 'Raise BOTH hands above your shoulders (or W / ↑) to jump cleanly over red hurdles!';
      } else if (this.tutStage === 2) {
        this.activeLanes = 1;
        pct = Math.min(100, (this.tutProgress / goal.target) * 100);
        tTitle.textContent = `Lv 0 Tutorial (3/5): Squat to Slide — ${this.tutProgress}/${goal.target}`;
        tSub.textContent = 'Squat down (or S / ↓) to slide under orange barriers. Stand back up to re-arm!';
      } else if (this.tutStage === 3) {
        this.activeLanes = 3;
        pct = Math.min(100, (this.tutProgress / goal.target) * 100);
        tTitle.textContent = `Lv 0 Tutorial (4/5): Switch Lanes & Dodge Walls — ${this.tutProgress}/${goal.target}`;
        tSub.textContent = 'Extend Left or Right arm once (or A/D, ←/→) to SWAP lanes around gray WALLS!';
      } else {
        this.activeLanes = 3;
        pct = Math.min(100, (this.tutProgress / goal.target) * 100);
        tTitle.textContent = `Lv 0 Tutorial (5/5): Final Mastery — ${this.tutProgress}/${goal.target}`;
        tSub.textContent = 'Clear 2 more obstacles cleanly to build a streak (GOOD → NICE → EXCELLENT → EXTRAORDINARY) and graduate!';
      }

      if (tProg) tProg.style.width = `${pct}%`;
      if (tFormula) {
        tFormula.textContent = 'Score = Distance (×10/m) + 💰 Coin Bag (×50) + Pass Streak (+25..+150) · Hit = Drop Coins!';
      }
    }

    handleObstacleHit(ob) {
      ob.hit = true;
      if (ob.waveId) this.waveHitMap[ob.waveId] = true;
      NS.sfx.crash();

      const dropped = NS.rewardCtrl.dropCoinsOnHit();
      if (dropped > 0) {
        this.coinBagShake = 0.55;
        this.spawnCoinSpill(dropped);
        this.spawnFloatingText(`💰 -${dropped} COINS!`, `-${dropped * 50} pts from Coin Bag`, '#ef4444', 1.15);
      } else {
        this.coinBagShake = 0.35;
        this.spawnFloatingText('OUCH!', 'Coin Bag Empty · Shield Active', '#f97316', 0.95);
      }

      this.speed = Math.max(0, this.speed * 0.35 - 1.5);
      this.invincibleTimer = NS.CONST.INVINCIBLE_DURATION;
      this.hitFlashTimer = 0.45;
    }

    updateEffects(dt) {
      if (this.coinBagBounce > 0) this.coinBagBounce = Math.max(0, this.coinBagBounce - dt);
      if (this.coinBagShake > 0) this.coinBagShake = Math.max(0, this.coinBagShake - dt);

      for (const ft of this.floatingTexts) {
        ft.age += dt;
        ft.y -= 42 * dt;
      }
      this.floatingTexts = this.floatingTexts.filter((ft) => ft.age < ft.life);

      for (const p of this.particles) {
        p.age += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'COIN_DROP') {
          p.vy += 680 * dt;
          if (p.y > p.groundY) {
            p.y = p.groundY;
            p.vy = -Math.abs(p.vy) * 0.45;
            p.vx *= 0.78;
          }
        } else {
          p.vy += 260 * dt;
        }
      }
      this.particles = this.particles.filter((p) => p.age < p.life);
    }

    update(dt) {
      if (this.state !== 'RUNNING') return;

      this.elapsed += dt;
      // Only Lv 1–3 use the 30s countdown; Lv 0 (Tutorial) and ∞ Infinity use count-up!
      if (!this.isInfinity && !this.isTutorial) {
        this.timeLeft = Math.max(0, this.timeLeft - dt);
        if (this.timeLeft <= 0) {
          this.triggerGameOver("Time's Up! 30-second level complete.");
          return;
        }
      }

      if (this.invincibleTimer > 0) this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
      if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      this.updateEffects(dt);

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

      // Lv 0 Stage 0 advancement (Run 15m)
      if (this.isTutorial && this.tutStage === 0 && this.distance >= TUT_STAGE_GOALS[0].target) {
        this.advanceTutorialStage();
      }

      this.updateTutorialBanner();
      this.spawnEntities();

      const isInvincible = this.invincibleTimer > 0 || (isDev && dev.godMode);
      for (const ob of this.obstacles) {
        ob.z -= dz;
        if (!ob.hit && ob.z <= 0.65 && ob.z >= -0.65 && Math.round(NS.laneCtrl.laneX) === ob.lane) {
          if (isInvincible) {
            ob.hit = true;
            if (ob.waveId) this.waveHitMap[ob.waveId] = true;
            continue;
          }
          if (ob.type === 'HURDLE' && NS.jumpCtrl.yOffset < 0.72) this.handleObstacleHit(ob);
          else if (ob.type === 'BARRIER' && NS.squatCtrl.slideTimer <= 0) this.handleObstacleHit(ob);
          else if (ob.type === 'PILLAR') this.handleObstacleHit(ob);
        }

        // Clean obstacle wave pass detection (once wave passes behind player at z < -0.65)
        if (!ob.hit && ob.z < -0.65 && ob.waveId && !this.waveClearedSet.has(ob.waveId) && !this.waveHitMap[ob.waveId]) {
          this.waveClearedSet.add(ob.waveId);
          const praise = NS.rewardCtrl.recordObstaclePass();
          const subText = praise.streak >= 2
            ? `+${praise.bonus} pts · 🔥 ×${praise.streak}`
            : `+${praise.bonus} pts`;
          this.spawnFloatingText(praise.label, subText, praise.color, 1.0 + praise.tier * 0.1);
          this.spawnPraiseSparkles(praise.color, 10 + praise.tier * 4);
          if (this.isTutorial) {
            this.handleTutorialWaveCleared(ob.type);
            if (this.state !== 'RUNNING') return;
          }
        }
      }
      this.obstacles = this.obstacles.filter((o) => o.z > -2);

      const collectedNow = NS.rewardCtrl.update(dz, NS.laneCtrl.laneX, NS.jumpCtrl.yOffset, NS.squatCtrl.slideTimer > 0);
      if (collectedNow > 0) {
        this.coinBagBounce = 0.25;
      }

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

      // Draw 1-lane road during Lv 0 Stages 0–2, or full 3-lane road otherwise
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

      // Visual Coin Bag pouch on the runner's hip (grows slightly fuller as you collect coins)
      const bagCoins = NS.rewardCtrl.coins;
      const bagScale = (1 + Math.min(0.4, bagCoins * 0.018)) * (1 + this.coinBagBounce * 0.6);
      const bagShakeX = this.coinBagShake > 0 ? Math.sin(performance.now() * 0.06) * 5 : 0;
      const bagR = 11 * sizeFactor * pp.scale * bagScale;
      const bagX = pp.x + pw * 0.55 + bagShakeX;
      const bagY = pp.y - ph * 0.42;
      ctx.fillStyle = bagCoins > 0 ? '#b45309' : '#475569';
      ctx.beginPath();
      ctx.arc(bagX, bagY, bagR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = bagCoins > 0 ? '#fbbf24' : '#94a3b8';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = bagCoins > 0 ? '#fef08a' : '#cbd5e1';
      ctx.font = `800 ${Math.max(9, Math.floor(bagR * 1.15))}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', bagX, bagY + 1);
      ctx.textBaseline = 'alphabetic';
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

      // Render Sparkles & Spilled Coin Bag Coins
      for (const p of this.particles) {
        const alpha = Math.max(0, 1 - p.age / p.life);
        ctx.save();
        ctx.globalAlpha = alpha;
        if (p.kind === 'COIN_DROP') {
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#92400e';
          ctx.font = `800 ${Math.max(8, Math.floor(p.size * 1.1))}px Inter, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('$', p.x, p.y + 0.5);
        } else {
          ctx.fillStyle = p.color;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.age * 6);
          ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size);
        }
        ctx.restore();
      }

      // Render Floating Positive Callouts (GOOD / NICE / EXCELLENT / EXTRAORDINARY) & Coin Drops
      for (const ft of this.floatingTexts) {
        const t = ft.age / ft.life;
        const pop = t < 0.15 ? 0.65 + (t / 0.15) * 0.45 : 1.0;
        const alpha = t > 0.72 ? Math.max(0, 1 - (t - 0.72) / 0.28) : 1;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(ft.x, ft.y);
        ctx.scale(ft.scale * pop, ft.scale * pop);
        ctx.textAlign = 'center';
        ctx.font = '800 24px Inter, sans-serif';
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(2, 6, 23, 0.85)';
        ctx.strokeText(ft.title, 0, 0);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.title, 0, 0);
        if (ft.subtitle) {
          ctx.font = '700 13px Inter, sans-serif';
          ctx.lineWidth = 3.5;
          ctx.strokeText(ft.subtitle, 0, 20);
          ctx.fillStyle = '#f8fafc';
          ctx.fillText(ft.subtitle, 0, 20);
        }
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
