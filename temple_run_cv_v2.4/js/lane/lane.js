(() => {
  'use strict';
  const NS = window.TempleRunCV = window.TempleRunCV || {};

  class LaneController {
    constructor() {
      this.targetLane = 1; // 0=Left, 1=Center, 2=Right
      this.laneX = 1;
      this._leftArmed = true;
      this._rightArmed = true;
    }

    reset() {
      this.targetLane = 1;
      this.laneX = 1;
      this._leftArmed = true;
      this._rightArmed = true;
    }

    swapLeft(maxLanes = 3) {
      if (maxLanes <= 1) return;
      this.targetLane = Math.max(0, this.targetLane - 1);
    }

    swapRight(maxLanes = 3) {
      if (maxLanes <= 1) return;
      this.targetLane = Math.min(2, this.targetLane + 1);
    }

    // Edge-triggered lane swapping: extend arm once to swap 1 lane and stay there
    detectFromPose(lms, baseline, maxLanes = 3) {
      if (maxLanes <= 1) {
        this.targetLane = 1;
        return;
      }

      const lSh = lms[11], rSh = lms[12];
      const lEl = lms[13], rEl = lms[14];
      const lWr = lms[15], rWr = lms[16];
      const shoulderWidth = Math.max(0.08, Math.abs(rSh.x - lSh.x));
      const reachMin = shoulderWidth * (1 + NS.config.armReachFactor);
      const armYTol = baseline.torso * 0.55;

      const leftExtended =
        (lSh.x - lWr.x) > reachMin * 0.65 &&
        Math.abs(lEl.y - lSh.y) < armYTol &&
        Math.abs(lWr.y - lSh.y) < armYTol;
      const rightExtended =
        (rWr.x - rSh.x) > reachMin * 0.65 &&
        Math.abs(rEl.y - rSh.y) < armYTol &&
        Math.abs(rWr.y - rSh.y) < armYTol;

      this.bothArmsExtended = leftExtended && rightExtended;

      if (leftExtended && !rightExtended) {
        if (this._leftArmed) {
          this.swapLeft(maxLanes);
          this._leftArmed = false;
        }
      } else {
        this._leftArmed = true;
      }

      if (rightExtended && !leftExtended) {
        if (this._rightArmed) {
          this.swapRight(maxLanes);
          this._rightArmed = false;
        }
      } else {
        this._rightArmed = true;
      }
    }

    update(dt) {
      this.laneX += (this.targetLane - this.laneX) * Math.min(1, dt * 12);
    }
  }

  NS.laneCtrl = new LaneController();
})();
