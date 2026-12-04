(() => {
  'use strict';
  window.TempleRunCV = window.TempleRunCV || {};

  const LEVEL_PRESETS = [
    { level: 0, key: '0', name: 'Lv 0: Tutorial', rate: 0.65, amount: 1, wallChance: 0.0, speedMult: 1.3, isInfinity: false },
    { level: 1, key: '1', name: 'Lv 1: Basic', rate: 0.9, amount: 1, wallChance: 0.15, speedMult: 1.5, isInfinity: false },
    { level: 2, key: '2', name: 'Lv 2: More Obstacles', rate: 1.4, amount: 2, wallChance: 0.25, speedMult: 1.8, isInfinity: false },
    { level: 3, key: '3', name: 'Lv 3: Heavy Walls', rate: 1.9, amount: 3, wallChance: 0.55, speedMult: 2.1, isInfinity: false },
    { level: 4, key: 'infinity', name: '∞ Infinity Jog', rate: 0.9, amount: 1, wallChance: 0.20, speedMult: 1.6, isInfinity: true }
  ];

  const DEFAULT_CONFIG = {
    level: 0,
    speedMultiplier: 1.3,
    maxCadenceStepsPerSec: 2.6,
    footLiftPct: 0.08,
    cadenceWindowSec: 1.6,
    decelRate: 2.6,
    armReachFactor: 0.45,
    handsJumpMargin: 0.04,
    squatPct: 0.16,
    slideSpeed: 7.0,
    obstacleSpawnRate: 0.65,
    obstacleAmount: 1,
    wallChance: 0.0
  };

  const SLIDER_DEFS = [
    { key: 'speedMultiplier', label: 'Speed Multiplier', min: 0.5, max: 3.0, step: 0.1, unit: '×', hint: 'Scales forward speed from your cadence' },
    { key: 'maxCadenceStepsPerSec', label: 'Steps/s for Max Speed', min: 1.5, max: 4.5, step: 0.1, unit: '/s', hint: 'Cadence needed to reach top running speed' },
    { key: 'footLiftPct', label: 'Foot Lift Height', min: 0.04, max: 0.18, step: 0.01, unit: '', hint: 'Fraction of leg length to count a step' },
    { key: 'cadenceWindowSec', label: 'Cadence Window', min: 0.8, max: 2.5, step: 0.1, unit: 's', hint: 'Rolling window for smoothing step rate' },
    { key: 'decelRate', label: 'Deceleration Rate', min: 0.8, max: 6.0, step: 0.1, unit: '', hint: 'Higher = stops faster when you stop stepping' },
    { key: 'armReachFactor', label: 'Arm Lane Reach', min: 0.25, max: 0.75, step: 0.02, unit: '', hint: 'Horizontal wrist/elbow reach for Left/Right swap' },
    { key: 'handsJumpMargin', label: 'Hands-Up Jump Margin', min: 0.01, max: 0.14, step: 0.01, unit: '', hint: 'How high both wrists must rise above shoulders to jump' },
    { key: 'squatPct', label: 'Squat Drop Needed', min: 0.10, max: 0.32, step: 0.01, unit: '', hint: 'Downward drop to trigger single-shot slide' },
    { key: 'slideSpeed', label: 'Slide Forward Speed', min: 3.0, max: 12.0, step: 0.5, unit: ' m/s', hint: 'Forward glide speed while sliding under barriers' },
    { key: 'obstacleSpawnRate', label: 'Obstacle Spawn Rate', min: 0.4, max: 2.5, step: 0.1, unit: '×', hint: 'Higher = obstacles spawn closer together (more frequent)' },
    { key: 'obstacleAmount', label: 'Obstacles per Wave', min: 1, max: 3, step: 1, unit: '', hint: 'Lanes blocked per wave (1–3; if 3, at least 1 is jump/slide passable)' }
  ];

  let config = { ...DEFAULT_CONFIG };
  try {
    const saved = localStorage.getItem('temple_run_cv_cfg_v3');
    if (saved) config = { ...DEFAULT_CONFIG, ...JSON.parse(saved) };
  } catch (_) {}

  window.TempleRunCV.LEVEL_PRESETS = LEVEL_PRESETS;
  window.TempleRunCV.DEFAULT_CONFIG = DEFAULT_CONFIG;
  window.TempleRunCV.SLIDER_DEFS = SLIDER_DEFS;
  window.TempleRunCV.config = config;
  window.TempleRunCV.APP_VERSION = 'v2.5.0';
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
