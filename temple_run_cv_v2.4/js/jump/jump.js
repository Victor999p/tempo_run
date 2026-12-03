(() => {
  'use strict';
  const NS = window.TempleRunCV = window.TempleRunCV || {};

  class JumpController {
    constructor() {
      this.armed = true;
      this.triggered = false;
      this.isJumping = false;
      this.yOffset = 0;
      this.vy = 0;
    }

    reset(startArmed = true) {
      this.armed = startArmed;
      this.triggered = false;
      this.isJumping = false;
      this.yOffset = 0;
      this.vy = 0;
    }

    // Pose detection: Jump by raising BOTH hands (wrists) above shoulders
    detectFromPose(lms, isSquatting) {
      const lWrist = lms[15], rWrist = lms[16];
      const lSh = lms[11], rSh = lms[12];
      const margin = NS.config.handsJumpMargin || 0.04;
      const bothHandsUp = (lWrist.y < lSh.y - margin) && (rWrist.y < rSh.y - margin);

      if (bothHandsUp && this.armed && !isSquatting) {
        this.triggered = true;
        this.armed = false;
      } else if (!bothHandsUp) {
        this.armed = true;
      }
    }

    triggerImmediate() {
      this.triggered = true;
    }

    updatePhysics(dt, canJump, isSliding) {
      const { JUMP_DURATION, GRAVITY } = NS.CONST;

      if (this.triggered) {
        this.triggered = false;
        if (!this.isJumping && !isSliding && canJump) {
          this.isJumping = true;
          this.vy = (GRAVITY * JUMP_DURATION) * 0.5;
          NS.sfx.jump();
        }
      }

      if (this.isJumping) {
        this.yOffset += this.vy * dt;
        this.vy -= GRAVITY * dt;
        if (this.yOffset <= 0) {
          this.yOffset = 0;
          this.vy = 0;
          this.isJumping = false;
        }
      }
    }
  }

  NS.jumpCtrl = new JumpController();
})();
