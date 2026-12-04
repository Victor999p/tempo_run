(() => {
  'use strict';
  const NS = window.TempleRunCV;

  function buildConsoleSliders() {
    const grid = document.getElementById('sliderGrid');
    grid.innerHTML = '';
    for (const def of NS.SLIDER_DEFS) {
      const item = document.createElement('div');
      item.className = 'slider-item';
      const val = NS.config[def.key];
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
        NS.config[def.key] = v;
        document.getElementById(`val_${def.key}`).textContent = `${v}${def.unit}`;
      });
    }
  }

  function updateHUD() {
    const tEl = document.getElementById('hudTime');
    if (NS.game.isInfinity) {
      tEl.textContent = `∞ ${NS.game.elapsed.toFixed(1)}s`;
      tEl.style.color = '#38bdf8';
    } else if (NS.game.isTutorial) {
      tEl.textContent = `TUT ${NS.game.elapsed.toFixed(1)}s`;
      tEl.style.color = '#22c55e';
    } else {
      tEl.textContent = `${NS.game.timeLeft.toFixed(1)}s`;
      tEl.style.color = NS.game.timeLeft <= 5 ? '#ef4444' : '';
    }
    const lvl = NS.config.level ?? 0;
    document.getElementById('hudLevel').textContent = lvl === 4 ? '∞' : lvl;
    document.getElementById('hudScore').textContent = Math.floor(NS.rewardCtrl.score);
    const scoreSub = document.getElementById('hudScoreSub');
    if (scoreSub) {
      scoreSub.textContent = NS.rewardCtrl.clearStreak >= 2
        ? `🔥 ×${NS.rewardCtrl.clearStreak} · +10/m · +50/💰`
        : '+10/m · +50/💰 · +bonus';
    }
    document.getElementById('hudDist').textContent = `${Math.floor(NS.game.distance)} m`;
    document.getElementById('hudSpeed').textContent = `${NS.game.speed.toFixed(1)} m/s`;
    document.getElementById('hudCadence').textContent = `${NS.legCtrl.cadence.toFixed(1)} /s`;
    document.getElementById('hudSteps').textContent = NS.legCtrl.totalSteps;
    document.getElementById('hudCoins').textContent = `💰 ${NS.rewardCtrl.coins}`;
    const bagPill = document.getElementById('hudCoinBagPill');
    if (bagPill) {
      bagPill.classList.toggle('bag-bounce', NS.game.coinBagBounce > 0);
      bagPill.classList.toggle('bag-shake', NS.game.coinBagShake > 0);
    }
    document.getElementById('poseText').textContent = NS.poseCtrl.statusCode;
    document.getElementById('poseDot').style.background = NS.poseCtrl.statusColor;
  }

  function loop(ts) {
    if (!NS.game.lastTime) NS.game.lastTime = ts;
    const dt = Math.min(0.05, (ts - NS.game.lastTime) / 1000);
    NS.game.lastTime = ts;

    NS.game.update(dt);
    NS.game.render();
    updateHUD();

    requestAnimationFrame(loop);
  }

  function wireUI() {
    document.getElementById('btnStartCamera').addEventListener('click', () => {
      NS.dev.disable();
      NS.sfx.unlock();
      if (NS.poseCtrl.calibStage === 4 && NS.poseCtrl.cameraActive) {
        NS.game.startFromCalibration();
      } else if (NS.poseCtrl.cameraActive) {
        NS.poseCtrl.resetCalibration();
      } else {
        NS.poseCtrl.startCamera();
      }
    });

    document.getElementById('btnMenuRecalib').addEventListener('click', () => {
      triggerRecalibrate();
    });

    document.getElementById('btnSkipCalibDev').addEventListener('click', () => {
      NS.dev.enableAndSkipCalibration();
    });

    document.getElementById('btnOpenDev').addEventListener('click', () => {
      document.getElementById('settingsItems').classList.remove('open');
      NS.dev.enableAndSkipCalibration();
    });

    document.getElementById('btnCloseDev').addEventListener('click', () => {
      document.getElementById('devPanel').classList.add('hidden');
    });

    document.getElementById('chkDevAutoRun').addEventListener('change', (e) => {
      NS.dev.autoRun = e.target.checked;
    });

    document.getElementById('chkDevGodMode').addEventListener('change', (e) => {
      NS.dev.godMode = e.target.checked;
    });

    document.getElementById('rngDevSpeed').addEventListener('input', (e) => {
      NS.dev.testSpeed = parseFloat(e.target.value);
      document.getElementById('devSpeedVal').textContent = NS.dev.testSpeed.toFixed(1);
    });

    document.getElementById('btnSpawnHurdle').addEventListener('click', () => NS.game.spawnTestObstacle('HURDLE'));
    document.getElementById('btnSpawnBarrier').addEventListener('click', () => NS.game.spawnTestObstacle('BARRIER'));
    document.getElementById('btnSpawnPillar').addEventListener('click', () => NS.game.spawnTestObstacle('PILLAR'));
    document.getElementById('btnForceCrash').addEventListener('click', () => {
      NS.game.triggerGameOver('Triggered from Dev Test Panel.');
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
        localStorage.setItem('temple_run_cv_cfg_v3', JSON.stringify(NS.config));
      } catch (_) {}
      document.getElementById('consoleOverlay').classList.add('hidden');
    });

    let levelIdx = NS.config.level ?? 0;

    function updateMainMenuStartButtons() {
      const startBtn = document.getElementById('btnStartCamera');
      const devBtn = document.getElementById('btnSkipCalibDev');
      const recalibBtn = document.getElementById('btnMenuRecalib');
      const levelSection = document.getElementById('levelSelectSection');
      const statusBox = document.getElementById('calibStatusBox');
      const previewWrap = document.getElementById('calibPreviewWrap');
      const subtitle = document.getElementById('calibSubtitle');
      const readyBadge = document.getElementById('calibReadyBadge');
      const handHint = document.getElementById('handMenuHint');
      const handTrack = document.getElementById('handHoldTrack');

      const preset = NS.LEVEL_PRESETS[NS.config.level ?? 0] || NS.LEVEL_PRESETS[0];
      const isDev = !!(NS.dev && NS.dev.enabled);
      const isCalibrated = !isDev && NS.poseCtrl.calibStage === 4 && NS.poseCtrl.cameraActive;

      if (isCalibrated) {
        if (subtitle) subtitle.innerHTML = 'Calibration complete! Extend <strong>Left / Right arm</strong> (lane swap) to switch levels, then raise <strong>both hands</strong> (jump) to start.';
        if (previewWrap) previewWrap.classList.remove('hidden');
        if (statusBox) statusBox.classList.add('hidden');
        if (levelSection) levelSection.classList.remove('hidden');
        if (readyBadge) readyBadge.textContent = '✅ Calibration Complete — Choose a Level';
        if (handHint) handHint.classList.remove('hidden');
        if (handTrack) handTrack.classList.remove('hidden');
        startBtn.textContent = `▶ Start ${preset.name}`;
        startBtn.classList.add('btn-primary');
        if (recalibBtn) recalibBtn.classList.remove('hidden');
        if (devBtn) {
          devBtn.textContent = '🛠️ Dev Keyboard Mode';
          devBtn.classList.remove('btn-primary');
          devBtn.classList.add('btn-dev');
        }
      } else if (isDev) {
        if (subtitle) subtitle.innerHTML = 'Dev Keyboard Mode active. Use <strong>A/D</strong> or <strong>←/→</strong> to switch levels, and <strong>W/↑</strong> (or <strong>Enter</strong>) to start.';
        if (previewWrap) previewWrap.classList.add('hidden');
        if (statusBox) statusBox.classList.add('hidden');
        if (levelSection) levelSection.classList.remove('hidden');
        if (readyBadge) readyBadge.textContent = '🛠️ Dev Mode — Choose a Level';
        if (handHint) handHint.classList.add('hidden');
        if (handTrack) handTrack.classList.add('hidden');
        startBtn.textContent = '📷 Switch to Camera Mode';
        startBtn.classList.remove('btn-primary');
        if (recalibBtn) recalibBtn.classList.add('hidden');
        if (devBtn) {
          devBtn.textContent = `▶ Start ${preset.name} (Dev Mode)`;
          devBtn.classList.add('btn-primary');
          devBtn.classList.remove('btn-dev');
        }
      } else {
        if (subtitle) subtitle.innerHTML = 'Calibrate your camera first, then extend <strong>Left / Right arm</strong> (lane swap) to switch levels and raise <strong>both hands</strong> (jump) to start.';
        if (previewWrap) previewWrap.classList.remove('hidden');
        if (statusBox) statusBox.classList.remove('hidden');
        if (levelSection) levelSection.classList.add('hidden');
        startBtn.textContent = NS.poseCtrl.cameraActive
          ? '🔄 Restart Calibration'
          : '📷 Start Camera (Auto-Calibrate)';
        startBtn.classList.add('btn-primary');
        if (recalibBtn) recalibBtn.classList.add('hidden');
        if (devBtn) {
          devBtn.textContent = '🛠️ Skip Calibration (Dev Keyboard Mode)';
          devBtn.classList.remove('btn-primary');
          devBtn.classList.add('btn-dev');
        }
      }
    }
    NS.updateMainMenuStartButtons = updateMainMenuStartButtons;

    function applyLevel(preset) {
      levelIdx = preset.level;
      NS.config.level = preset.level;
      NS.config.obstacleSpawnRate = preset.rate;
      NS.config.obstacleAmount = preset.amount;
      NS.config.wallChance = preset.wallChance;
      NS.config.speedMultiplier = preset.speedMult;
      document.getElementById('btnCycleDiff').textContent = `🏆 ${preset.name}`;
      document.querySelectorAll('#menuLevelGrid .level-btn').forEach((btn) => {
        btn.classList.toggle('active', parseInt(btn.dataset.lvl, 10) === preset.level);
      });
      try {
        localStorage.setItem('temple_run_cv_cfg_v3', JSON.stringify(NS.config));
      } catch (_) {}
      buildConsoleSliders();
      updateMainMenuStartButtons();
    }

    document.querySelectorAll('#menuLevelGrid .level-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.lvl, 10);
        if (NS.LEVEL_PRESETS[idx]) applyLevel(NS.LEVEL_PRESETS[idx]);
      });
    });

    document.getElementById('btnCycleDiff').addEventListener('click', () => {
      levelIdx = (levelIdx + 1) % NS.LEVEL_PRESETS.length;
      applyLevel(NS.LEVEL_PRESETS[levelIdx]);
    });

    document.getElementById('btnLvl0').addEventListener('click', () => applyLevel(NS.LEVEL_PRESETS[0]));
    document.getElementById('btnLvl1').addEventListener('click', () => applyLevel(NS.LEVEL_PRESETS[1]));
    document.getElementById('btnLvl2').addEventListener('click', () => applyLevel(NS.LEVEL_PRESETS[2]));
    document.getElementById('btnLvl3').addEventListener('click', () => applyLevel(NS.LEVEL_PRESETS[3]));
    document.getElementById('btnLvl4').addEventListener('click', () => applyLevel(NS.LEVEL_PRESETS[4]));

    document.getElementById('btnConsoleReset').addEventListener('click', () => {
      NS.config = { ...NS.DEFAULT_CONFIG };
      applyLevel(NS.LEVEL_PRESETS[0]);
    });

    NS.selectLevelByIndex = (idx) => { if (NS.LEVEL_PRESETS[idx]) applyLevel(NS.LEVEL_PRESETS[idx]); };
    applyLevel(NS.LEVEL_PRESETS[levelIdx] || NS.LEVEL_PRESETS[0]);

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
      NS.dev.disable();
      document.getElementById('settingsItems').classList.remove('open');
      document.getElementById('gameOverOverlay').classList.add('hidden');
      document.getElementById('pauseOverlay').classList.add('hidden');
      document.getElementById('pipWrap').style.display = 'none';
      document.getElementById('calibOverlay').classList.remove('hidden');
      NS.game.state = 'IDLE';
      if (NS.poseCtrl.cameraActive) {
        NS.poseCtrl.resetCalibration();
      } else {
        NS.poseCtrl.calibStage = 0;
        updateMainMenuStartButtons();
        NS.poseCtrl.startCamera();
      }
    }

    document.getElementById('btnPauseGame').addEventListener('click', () => {
      document.getElementById('settingsItems').classList.remove('open');
      NS.game.pause();
    });
    document.getElementById('btnPauseContinue').addEventListener('click', () => NS.game.resume());
    document.getElementById('btnPauseRestart').addEventListener('click', () => NS.game.restart());
    document.getElementById('btnPauseMenu').addEventListener('click', () => NS.game.returnToMainMenu());

    document.getElementById('btnEndRun').addEventListener('click', () => {
      document.getElementById('settingsItems').classList.remove('open');
      if (NS.game.state === 'RUNNING') {
        NS.game.triggerGameOver('Run ended early.');
      }
    });
    document.getElementById('btnRecalibrate').addEventListener('click', triggerRecalibrate);
    document.getElementById('btnNextLevel').addEventListener('click', () => {
      const nextIdx = Math.min(NS.LEVEL_PRESETS.length - 1, (NS.config.level ?? 0) + 1);
      applyLevel(NS.LEVEL_PRESETS[nextIdx]);
      NS.game.restart();
    });
    document.getElementById('btnMainMenu').addEventListener('click', () => NS.game.returnToMainMenu());
    document.getElementById('btnRestartNow').addEventListener('click', () => NS.game.restart());

    document.getElementById('btnToggleSound').addEventListener('click', () => {
      NS.sfx.unlock();
      NS.sfx.enabled = !NS.sfx.enabled;
      document.getElementById('btnToggleSound').textContent = NS.sfx.enabled ? '🔊 Sound: ON' : '🔇 Sound: OFF';
    });

    const DEVICE_MODES = ['auto', 'phone-portrait', 'phone-landscape', 'tablet', 'desktop'];
    const DEVICE_LABELS = {
      'auto': 'Auto',
      'phone-portrait': 'Phone Portrait',
      'phone-landscape': 'Phone Landscape',
      'tablet': 'Tablet',
      'desktop': 'Desktop'
    };
    let deviceModeIdx = 0;

    function detectDeviceProfile(w, h) {
      const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
      if (h <= 520 && w > h) return 'Phone Landscape';
      if (w <= 640 && h >= w) return 'Phone Portrait';
      if (w <= 1024 || (isTouch && w <= 1280)) return 'Tablet';
      return 'Desktop';
    }

    function applyDeviceMode() {
      const mode = DEVICE_MODES[deviceModeIdx];
      const appEl = document.getElementById('app');
      appEl.classList.remove('device-phone-portrait', 'device-phone-landscape', 'device-tablet', 'is-compact', 'is-short-landscape');
      document.body.classList.remove('device-framed');

      if (mode === 'phone-portrait' || mode === 'phone-landscape' || mode === 'tablet') {
        document.body.classList.add('device-framed');
        appEl.classList.add(`device-${mode}`);
      }

      NS.game.resize();
      const w = NS.game.viewW;
      const h = NS.game.viewH;

      if (w <= 640) appEl.classList.add('is-compact');
      if (h <= 520 && w > h) appEl.classList.add('is-short-landscape');

      const labelText = mode === 'auto'
        ? `📱 Device: Auto (${detectDeviceProfile(w, h)})`
        : `📱 Device: ${DEVICE_LABELS[mode]}`;
      document.getElementById('btnDeviceMode').textContent = labelText;
      document.getElementById('btnCalibDevice').textContent = labelText;
    }

    function cycleDeviceMode() {
      deviceModeIdx = (deviceModeIdx + 1) % DEVICE_MODES.length;
      applyDeviceMode();
    }

    document.getElementById('btnDeviceMode').addEventListener('click', cycleDeviceMode);
    document.getElementById('btnCalibDevice').addEventListener('click', cycleDeviceMode);
    NS.applyDeviceMode = applyDeviceMode;

    window.addEventListener('keydown', (e) => NS.dev.handleKeyDown(e));
    window.addEventListener('resize', applyDeviceMode);
    window.addEventListener('orientationchange', () => setTimeout(applyDeviceMode, 120));
  }

  window.onload = () => {
    wireUI();
    if (NS.applyDeviceMode) NS.applyDeviceMode();
    else NS.game.resize();
    buildConsoleSliders();

    const params = new URLSearchParams(window.location.search);
    if (params.get('dev') === '1') {
      NS.dev.enableAndSkipCalibration();
    }

    requestAnimationFrame(loop);
  };
})();
