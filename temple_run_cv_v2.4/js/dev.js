(() => {
  'use strict';
  const NS = window.TempleRunCV;

  class DevController {
    constructor() {
      this.enabled = false;
      this.autoRun = true;
      this.godMode = false;
      this.testSpeed = 12.0;
    }

    enableAndSkipCalibration() {
      this.enabled = true;
      NS.sfx.unlock();
      document.getElementById('devPanel').classList.remove('hidden');
      document.getElementById('calibOverlay').classList.add('hidden');
      document.getElementById('pauseOverlay').classList.add('hidden');
      document.getElementById('gameOverOverlay').classList.add('hidden');
      document.getElementById('pipWrap').style.display = 'none';
      NS.poseCtrl.statusCode = 'DEV KEYBOARD MODE';
      NS.poseCtrl.statusColor = '#38bdf8';
      NS.game.resetState();
      NS.game.state = 'RUNNING';
    }

    disable() {
      this.enabled = false;
      document.getElementById('devPanel').classList.add('hidden');
    }

    getTargetSpeed() {
      const now = performance.now() / 1000;
      NS.legCtrl.prune(now);
      if (this.autoRun) return this.testSpeed;
      const ratio = Math.min(1.4, NS.legCtrl.cadence / NS.config.maxCadenceStepsPerSec);
      return ratio * NS.CONST.BASE_MAX_SPEED * NS.config.speedMultiplier;
    }

    handleKeyDown(e) {
      const key = e.key.toLowerCase();
      if (key === 't') {
        if (NS.game.state === 'RUNNING') {
          e.preventDefault();
          NS.game.pause();
          return;
        } else if (NS.game.state === 'PAUSED') {
          e.preventDefault();
          NS.game.resume();
          return;
        }
      }
      if (NS.game.state === 'PAUSED' && key === 'enter') {
        e.preventDefault();
        NS.game.resume();
        return;
      }
      if (!this.enabled) return;

      if (NS.game.state === 'IDLE') {
        const curLvl = NS.config.level ?? 0;
        const maxLvl = (NS.LEVEL_PRESETS ? NS.LEVEL_PRESETS.length : 5) - 1;
        if ((key === 'a' || e.key === 'ArrowLeft') && NS.selectLevelByIndex) {
          e.preventDefault();
          NS.selectLevelByIndex(Math.max(0, curLvl - 1));
          return;
        }
        if ((key === 'd' || e.key === 'ArrowRight') && NS.selectLevelByIndex) {
          e.preventDefault();
          NS.selectLevelByIndex(Math.min(maxLvl, curLvl + 1));
          return;
        }
        if (key === 'enter' || key === 'w' || e.key === 'ArrowUp') {
          e.preventDefault();
          this.enableAndSkipCalibration();
          return;
        }
      }

      if (NS.game.state === 'GAME_OVER' && (key === 'r' || key === ' ')) {
        e.preventDefault();
        NS.game.restart();
        return;
      }
      if (NS.game.state !== 'RUNNING') return;

      if (key === 'a' || e.key === 'ArrowLeft') {
        e.preventDefault();
        NS.laneCtrl.swapLeft(NS.game.activeLanes);
      } else if (key === 'd' || e.key === 'ArrowRight') {
        e.preventDefault();
        NS.laneCtrl.swapRight(NS.game.activeLanes);
      } else if (key === 'w' || e.key === 'ArrowUp') {
        e.preventDefault();
        NS.jumpCtrl.triggerImmediate();
      } else if (key === 's' || e.key === 'ArrowDown') {
        e.preventDefault();
        NS.squatCtrl.triggerImmediate();
      } else if (e.key === ' ') {
        e.preventDefault();
        NS.legCtrl.stepTimes.push(performance.now() / 1000);
        NS.legCtrl.totalSteps++;
      }
    }
  }

  NS.dev = new DevController();
})();
