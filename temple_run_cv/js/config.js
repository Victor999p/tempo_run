(() => {
  'use strict';
  window.TempleRunCV = window.TempleRunCV || {};

  const LEVEL_PRESETS = [
    { level: 0, name: 'Level 0 (Warmup)', rate: 0.5, amount: 1, speedMult: 1.2 },
    { level: 1, name: 'Level 1 (Normal)', rate: 1.0, amount: 1, speedMult: 1.6 },
    { level: 2, name: 'Level 2 (Hard)', rate: 1.4, amount: 2, speedMult: 1.9 },
    { level: 3, name: 'Level 3 (Expert)', rate: 2.0, amount: 2, speedMult: 2.3 }
  ];

  const DEFAULT_CONFIG = {
    level: 1,
    speedMultiplier: 1.6,
    maxCadenceStepsPerSec: 2.6,
    footLiftPct: 0.08,
    cadenceWindowSec: 1.6,
    decelRate: 2.6,
    armReachFactor: 0.45,
    handsJumpMargin: 0.04,
    squatPct: 0.16,
    slideSpeed: 7.0,
    obstacleSpawnRate: 1.0,
    obstacleAmount: 1
  };

  const SLIDER_DEFS = [
    { key: 'speedMultiplier', label: 'Speed Multiplier', min: 0.5, max: 3.0, step: 0.1, unit: '×', hint: 'Scales forward speed from your cadence' },
    { key: 'maxCadenceStepsPerSec', label: 'Steps/s for Max Speed', min: 1.5, max: 4.5, step: 0.1, unit: '/s', hint: 'Cadence needed to reach top running speed' },
    { key: 'footLiftPct', label: 'Foot Lift Height', min: 0.04, max: 0.18, step: 0.01, unit: '', hint: 'Fraction of leg length to count a step' },
    { key: 'cadenceWindowSec', label: 'Cadence Window', min: 0.8, max: 2.5, step: 0.1, unit: 's', hint: 'Rolling window for smoothing step rate' },
    { key: 'decelRate', label: 'Deceleration Rate', min: 0.8, max: 6.0, step: 0.1, unit: '', hint: 'Higher = stops faster when you stop stepping' },
    { key: 'armReachFactor', label: 'Arm Lane Reach', min: 0.25, max: 0.75, step: 0.02, unit: '', hint: 'Horizontal wrist/elbow reach for Left/Right lanes' },
    { key: 'handsJumpMargin', label: 'Hands-Up Jump Margin', min: 0.01, max: 0.14, step: 0.01, unit: '', hint: 'How high both wrists must rise above shoulders to jump' },
    { key: 'squatPct', label: 'Squat Drop Needed', min: 0.10, max: 0.32, step: 0.01, unit: '', hint: 'Downward drop to trigger single-shot slide' },
    { key: 'slideSpeed', label: 'Slide Forward Speed', min: 3.0, max: 12.0, step: 0.5, unit: ' m/s', hint: 'Forward glide speed while sliding under barriers' },
    { key: 'obstacleSpawnRate', label: 'Obstacle Spawn Rate', min: 0.4, max: 2.5, step: 0.1, unit: '×', hint: 'Higher = obstacles spawn closer together (more frequent)' },
    { key: 'obstacleAmount', label: 'Obstacles per Wave', min: 1, max: 2, step: 1, unit: '', hint: 'Number of lanes blocked per obstacle wave (1 or 2)' }
  ];

  let config = { ...DEFAULT_CONFIG };
  try {
    const saved = localStorage.getItem('temple_run_cv_cfg_v2');
    if (saved) config = { ...DEFAULT_CONFIG, ...JSON.parse(saved) };
  } catch (_) {}

  window.TempleRunCV.LEVEL_PRESETS = LEVEL_PRESETS;
  window.TempleRunCV.DEFAULT_CONFIG = DEFAULT_CONFIG;
  window.TempleRunCV.SLIDER_DEFS = SLIDER_DEFS;
  window.TempleRunCV.config = config;
  window.TempleRunCV.CONST = {
    PLAY_BOX: { xMin: 0.16, xMax: 0.84, yMin: 0.03, yMax: 0.97 },
    REQUIRED_LANDMARKS: [0, 11, 12, 23, 24, 25, 26, 27, 28],
    PLAYER_Z: 2.4,
    BASE_MAX_SPEED: 11.5,
    SLIDE_DURATION: 0.85,
    JUMP_DURATION: 0.72,
    GRAVITY: 22.0,
    ROUND_DURATION: 30.0,
    INVINCIBLE_DURATION: 2.0
  };
})();
