(() => {
  'use strict';
  const NS = window.TempleRunCV;

  class DevController {
    constructor() {
      this.enabled = false;
      this.keyInput = false;
      this.disableTimer = false;
      this.autoRun = false;
      this.godMode = false;
      this.testSpeed = 12.0;
      this.addSpeed = false;
      this.lane = 1;
      this.stepTimes = [];
    }

    enableAndSkipCalibration() {
      this.enabled = true;
      // NS.sfx.unlock();
      document.getElementById('devPanel').classList.remove('hidden');
      // document.getElementById('calibOverlay').classList.add('hidden');
      // document.getElementById('gameOverOverlay').classList.add('hidden');
      // document.getElementById('pipWrap').style.display = 'none';
      // NS.poseCtrl.statusCode = 'DEV KEYBOARD MODE';
      // NS.poseCtrl.statusColor = '#38bdf8';
      // NS.game.resetState();
      NS.game.state = 'RUNNING';
    }

    disable() {
      this.enabled = false;
      document.getElementById('devPanel').classList.add('hidden');
    }

    getTargetSpeed() {
      if (this.autoRun || this.keyInput) {
        return this.testSpeed;
      }



      // const now = performance.now() / 1000;
      // const win = NS.config.cadenceWindowSec;
      // this.stepTimes = this.stepTimes.filter((t) => now - t <= win);
      // NS.poseCtrl.cadence = this.stepTimes.length >= 2 ? this.stepTimes.length / win : 0;

      // const ratio = Math.min(1.4, NS.poseCtrl.cadence / NS.config.maxCadenceStepsPerSec);
      // return ratio * NS.CONST.BASE_MAX_SPEED * NS.config.speedMultiplier;
    }

    handleKeyDown(e) {
      if (!this.keyInput) return;
      const key = e.key.toLowerCase();

      if (NS.game.state === 'GAME_OVER' && (key === 'r' || key === ' ')) {
        e.preventDefault();
        NS.game.restart();
        return;
      }

      if (NS.game.state !== 'RUNNING') return;

      if (key === 'a' || e.key === 'ArrowLeft') {
        e.preventDefault();
        this.lane = Math.max(0, this.lane - 1);
      } else if (key === 'd' || e.key === 'ArrowRight') {
        e.preventDefault();
        this.lane = Math.min(2, this.lane + 1);
      } else if (key === 'w' || e.key === 'ArrowUp') {
        e.preventDefault();
        // NS.jumpCtrl.triggerImmediate();
        this.addSpeed = true;

      } else if (key === 's' || e.key === 'ArrowDown') {
        e.preventDefault(); 
        NS.squatCtrl.triggerImmediate();
      } else if (key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault(); 
        NS.jumpCtrl.triggerImmediate();
      } else if (e.key === ' ') {
        e.preventDefault();
        this.stepTimes.push(performance.now() / 1000);
        NS.poseCtrl.totalSteps++;
      }
    }
  }

  NS.dev = new DevController();
})();
