(() => {
  'use strict';
  const NS = window.TempleRunCV = window.TempleRunCV || {};

  class SquatController {
    constructor() {
      this.armed = true;
      this.triggered = false;
      this.isSquatting = false;
      this.needStandToReslide = false;
      this.slideTimer = 0;
    }

    reset() {
      this.armed = true;
      this.triggered = false;
      this.isSquatting = false;
      this.needStandToReslide = false;
      this.slideTimer = 0;
    }

    // Pose detection: Edge-triggered single-shot squat slide
    detectFromPose(lms, baseline) {
      const shY = (lms[11].y + lms[12].y) * 0.5;
      const hipY = (lms[23].y + lms[24].y) * 0.5;
      const noseY = lms[0].y;

      const shDrop = (shY - baseline.shY) / baseline.torso;
      const hipDrop = (hipY - baseline.hipY) / baseline.torso;
      const noseDrop = (noseY - baseline.noseY) / baseline.torso;
      const squatMetric = Math.max(shDrop, hipDrop, noseDrop * 0.9);
      const squattingNow = squatMetric >= NS.config.squatPct;

      if (squattingNow) {
        this.isSquatting = true;
        if (this.armed) {
          this.triggered = true;
          this.armed = false;
        }
      } else {
        this.isSquatting = false;
        if (squatMetric < NS.config.squatPct * 0.55) {
          this.armed = true;
          this.needStandToReslide = false;
        }
      }
      return squattingNow;
    }

    triggerImmediate() {
      this.triggered = true;
    }

    updateSlide(dt, canSlide, isJumping, isDev) {
      const { SLIDE_DURATION } = NS.CONST;

      if (this.triggered) {
        this.triggered = false;
        if (this.slideTimer <= 0 && !isJumping && canSlide) {
          this.slideTimer = SLIDE_DURATION;
          NS.sfx.slide();
        }
      }

      if (!isDev && !canSlide && this.slideTimer > 0) {
        this.slideTimer = 0;
      }

      if (this.slideTimer > 0) {
        this.slideTimer -= dt;
        if (this.slideTimer <= 0) {
          this.slideTimer = 0;
          if (!isDev && this.isSquatting) {
            this.needStandToReslide = true;
          }
        }
      }
    }
  }

  NS.squatCtrl = new SquatController();
})();
