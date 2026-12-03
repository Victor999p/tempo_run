(() => {
  'use strict';
  const NS = window.TempleRunCV = window.TempleRunCV || {};

  class LegController {
    constructor() {
      this.cadence = 0;
      this.totalSteps = 0;
      this.stepTimes = [];
      this.lastFootSide = null;
      this.leftWasUp = false;
      this.rightWasUp = false;
    }

    reset() {
      this.cadence = 0;
      this.totalSteps = 0;
      this.stepTimes = [];
      this.lastFootSide = null;
      this.leftWasUp = false;
      this.rightWasUp = false;
    }

    // Anti-chair check: thighs & shins must be vertical relative to torso
    isStandingUpright(lms) {
      const shY = (lms[11].y + lms[12].y) * 0.5;
      const hipY = (lms[23].y + lms[24].y) * 0.5;
      const kneeY = (lms[25].y + lms[26].y) * 0.5;
      const ankleY = (lms[27].y + lms[28].y) * 0.5;
      const torso = Math.max(0.05, hipY - shY);
      return (kneeY - hipY) >= 0.52 * torso && (ankleY - kneeY) >= 0.45 * torso;
    }

    detectStep(lms, baseline, now) {
      const liftThresh = baseline.legLen * NS.config.footLiftPct;
      const lUp = (baseline.ankleY - lms[27].y) > liftThresh;
      const rUp = (baseline.ankleY - lms[28].y) > liftThresh;
      let stepped = false;

      if (lUp && !this.leftWasUp && this.lastFootSide !== 'L') {
        this.stepTimes.push(now);
        this.totalSteps++;
        this.lastFootSide = 'L';
        stepped = true;
      }
      if (rUp && !this.rightWasUp && this.lastFootSide !== 'R') {
        this.stepTimes.push(now);
        this.totalSteps++;
        this.lastFootSide = 'R';
        stepped = true;
      }
      this.leftWasUp = lUp;
      this.rightWasUp = rUp;
      return stepped;
    }

    prune(now) {
      const win = NS.config.cadenceWindowSec;
      this.stepTimes = this.stepTimes.filter((t) => now - t <= win);
      this.cadence = this.stepTimes.length >= 2 ? this.stepTimes.length / win : 0;
    }

    clearSteps() {
      this.stepTimes = [];
      this.cadence = 0;
    }
  }

  NS.legCtrl = new LegController();
})();
