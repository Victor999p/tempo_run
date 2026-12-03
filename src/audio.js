(() => {
  'use strict';
  window.TempleRunCV = window.TempleRunCV || {};

  class SoundFX {
    constructor() {
      this.ctx = null;
      this.enabled = true;
    }
    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }
    beep(freq, dur, type = 'sine', vol = 0.12, slideTo = null) {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur);
    }
    coin() { this.beep(880, 0.09, 'triangle', 0.13, 1320); }
    jump() { this.beep(240, 0.16, 'sine', 0.14, 540); }
    slide() { this.beep(360, 0.18, 'sawtooth', 0.07, 130); }
    crash() { this.beep(150, 0.35, 'sawtooth', 0.18, 45); }
    calibDone() {
      this.beep(523.25, 0.11, 'triangle', 0.12);
      setTimeout(() => this.beep(659.25, 0.11, 'triangle', 0.12), 110);
      setTimeout(() => this.beep(783.99, 0.18, 'triangle', 0.14), 220);
    }
  }

  window.TempleRunCV.sfx = new SoundFX();
})();
