import { NS } from "./namespace.js";
import { JumpController } from "./gestures/jump";
import { SquatController } from "./gestures/squat";
import { PoseController } from "./pose.js";


NS.jumpCtrl = new JumpController();
NS.squatCtrl = new SquatController();
NS.poseCtrl = new PoseController();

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
  tEl.textContent = `${NS.game.timeLeft.toFixed(1)}s`;
  tEl.style.color = NS.game.timeLeft <= 5 ? '#ef4444' : '';
  document.getElementById('hudLevel').textContent = NS.config.level ?? 1;
  document.getElementById('hudScore').textContent = Math.floor(NS.game.score);
  document.getElementById('hudDist').textContent = `${Math.floor(NS.game.distance)} m`;
  document.getElementById('hudSpeed').textContent = `${NS.game.speed.toFixed(1)} m/s`;
  document.getElementById('hudCadence').textContent = `${NS.poseCtrl.cadence.toFixed(1)} /s`;
  document.getElementById('hudSteps').textContent = NS.poseCtrl.totalSteps;
  document.getElementById('hudCoins').textContent = NS.game.coins;
  document.getElementById('poseText').textContent = NS.poseCtrl.statusCode;
  document.getElementById('poseDot').style.background = NS.poseCtrl.statusColor;
  document.getElementById('lLegRat').textContent = NS.poseCtrl.lLegRat;
  document.getElementById('rLegRat').textContent = NS.poseCtrl.rLegRat;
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
    NS.poseCtrl.startCamera();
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

  document.getElementById('chkDevKeyInp').addEventListener('change', (e) => {
    NS.dev.keyInput = e.target.checked;
  });
  document.getElementById('chkDevTimer').addEventListener('change', (e) => {
    NS.dev.disableTimer = e.target.checked;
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
      localStorage.setItem('temple_run_cv_cfg_v2', JSON.stringify(NS.config));
    } catch (_) {}
    document.getElementById('consoleOverlay').classList.add('hidden');
  });

  let levelIdx = NS.config.level ?? 1;

  function applyLevel(preset) {
    levelIdx = preset.level;
    NS.config.level = preset.level;
    NS.config.obstacleSpawnRate = preset.rate;
    NS.config.obstacleAmount = preset.amount;
    NS.config.speedMultiplier = preset.speedMult;
    document.getElementById('btnCycleDiff').textContent = `🏆 ${preset.name}`;
    try {
      localStorage.setItem('temple_run_cv_cfg_v2', JSON.stringify(NS.config));
    } catch (_) {}
    buildConsoleSliders();
  }

  document.getElementById('btnCycleDiff').addEventListener('click', () => {
    levelIdx = (levelIdx + 1) % NS.LEVEL_PRESETS.length;
    applyLevel(NS.LEVEL_PRESETS[levelIdx]);
  });

  document.getElementById('btnLvl0').addEventListener('click', () => applyLevel(NS.LEVEL_PRESETS[0]));
  document.getElementById('btnLvl1').addEventListener('click', () => applyLevel(NS.LEVEL_PRESETS[1]));
  document.getElementById('btnLvl2').addEventListener('click', () => applyLevel(NS.LEVEL_PRESETS[2]));
  document.getElementById('btnLvl3').addEventListener('click', () => applyLevel(NS.LEVEL_PRESETS[3]));

  document.getElementById('btnConsoleReset').addEventListener('click', () => {
    NS.config = { ...NS.DEFAULT_CONFIG };
    applyLevel(NS.LEVEL_PRESETS[1]);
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
    NS.dev.disable();
    document.getElementById('settingsItems').classList.remove('open');
    document.getElementById('gameOverOverlay').classList.add('hidden');
    document.getElementById('pipWrap').style.display = 'none';
    document.getElementById('calibOverlay').classList.remove('hidden');
    NS.game.state = 'IDLE';
    NS.poseCtrl.resetCalibration();
  }

  document.getElementById('btnRecalibrate').addEventListener('click', triggerRecalibrate);
  document.getElementById('btnGoRecalib').addEventListener('click', triggerRecalibrate);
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
