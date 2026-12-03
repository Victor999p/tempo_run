(() => {
  'use strict';
  const NS = window.TempleRunCV = window.TempleRunCV || {};

  class RewardController {
    constructor() {
      this.score = 0;
      this.coins = 0;
      this.coinItems = [];
    }

    reset() {
      this.score = 0;
      this.coins = 0;
      this.coinItems = [];
    }

    addDistanceScore(dz) {
      this.score += dz * 10;
    }

    // Spawn coins BEFORE, AT, and AFTER each obstacle wave
    spawnForWave(z, primaryType, primaryLane, freeLane) {
      const coinLane = primaryType === 'PILLAR' ? freeLane : primaryLane;

      // Before obstacle
      this.coinItems.push({ lane: coinLane, z: z - 4.4, y: 0.45, collected: false });
      this.coinItems.push({ lane: coinLane, z: z - 2.2, y: 0.45, collected: false });

      // At obstacle
      if (primaryType === 'HURDLE') {
        this.coinItems.push({ lane: primaryLane, z, y: 1.2, collected: false });
      } else if (primaryType === 'BARRIER') {
        this.coinItems.push({ lane: primaryLane, z, y: 0.35, collected: false });
      } else {
        this.coinItems.push({ lane: freeLane, z, y: 0.45, collected: false });
      }

      // After obstacle
      this.coinItems.push({ lane: coinLane, z: z + 2.4, y: 0.45, collected: false });
      this.coinItems.push({ lane: coinLane, z: z + 4.6, y: 0.45, collected: false });
    }

    update(dz, laneX, yOffset, isSliding) {
      const playerTop = isSliding ? 0.7 : yOffset + 1.5;
      for (const c of this.coinItems) {
        c.z -= dz;
        if (!c.collected && c.z <= 0.8 && c.z >= -0.6 && Math.round(laneX) === c.lane) {
          if (c.y >= yOffset - 0.3 && c.y <= playerTop) {
            c.collected = true;
            this.coins++;
            this.score += 50;
            NS.sfx.coin();
          }
        }
      }
      this.coinItems = this.coinItems.filter((c) => !c.collected && c.z > -2);
    }
  }

  NS.rewardCtrl = new RewardController();
})();
