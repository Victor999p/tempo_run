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
    coinDrop() {
      this.beep(620, 0.07, 'triangle', 0.11, 410);
      setTimeout(() => this.beep(480, 0.08, 'triangle', 0.10, 290), 75);
      setTimeout(() => this.beep(360, 0.10, 'triangle', 0.09, 210), 150);
    }
    praise(tier = 1) {
      const notes = [
        [523.25, 659.25],               // 1: GOOD
        [587.33, 739.99],               // 2: NICE
        [659.25, 880.00, 1046.50],      // 3: EXCELLENT
        [783.99, 987.77, 1174.66, 1568] // 4: EXTRAORDINARY
      ];
      const seq = notes[Math.min(notes.length - 1, Math.max(0, tier - 1))];
      seq.forEach((freq, idx) => {
        setTimeout(() => this.beep(freq, 0.10, 'triangle', 0.12), idx * 65);
      });
    }
    stageUp() {
      this.beep(523.25, 0.09, 'sine', 0.12);
      setTimeout(() => this.beep(659.25, 0.09, 'sine', 0.12), 90);
      setTimeout(() => this.beep(1046.5, 0.16, 'triangle', 0.14), 180);
    }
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
