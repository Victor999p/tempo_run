(() => {
  'use strict';
  const NS = window.TempleRunCV = window.TempleRunCV || {};

  class RewardController {
    constructor() {
      this.score = 0;
      this.distanceScore = 0;
      this.coinScore = 0;
      this.bonusScore = 0;
      this.coins = 0;
      this.totalCollected = 0;
      this.droppedCoins = 0;
      this.clearStreak = 0;
      this.bestStreak = 0;
      this.coinItems = [];
    }

    reset() {
      this.score = 0;
      this.distanceScore = 0;
      this.coinScore = 0;
      this.bonusScore = 0;
      this.coins = 0;
      this.totalCollected = 0;
      this.droppedCoins = 0;
      this.clearStreak = 0;
      this.bestStreak = 0;
      this.coinItems = [];
    }

    syncScore() {
      this.score = Math.max(0, this.distanceScore + this.coinScore + this.bonusScore);
    }

    addDistanceScore(dz) {
      this.distanceScore += dz * 10;
      this.syncScore();
    }

    // Escalating positive callout + bonus for cleanly passing obstacle waves
    recordObstaclePass() {
      this.clearStreak++;
      if (this.clearStreak > this.bestStreak) this.bestStreak = this.clearStreak;

      let info;
      if (this.clearStreak === 1) {
        info = { label: 'GOOD!', bonus: 25, color: '#22c55e', tier: 1 };
      } else if (this.clearStreak === 2) {
        info = { label: 'NICE!', bonus: 50, color: '#38bdf8', tier: 2 };
      } else if (this.clearStreak <= 4) {
        info = { label: 'EXCELLENT!', bonus: 100, color: '#f59e0b', tier: 3 };
      } else {
        info = { label: 'EXTRAORDINARY!', bonus: 150, color: '#e879f9', tier: 4 };
      }

      this.bonusScore += info.bonus;
      this.syncScore();
      if (NS.sfx && NS.sfx.praise) NS.sfx.praise(info.tier);
      return { ...info, streak: this.clearStreak };
    }

    // Drop money from the Coin Bag when hitting an obstacle
    dropCoinsOnHit() {
      this.clearStreak = 0;
      if (this.coins <= 0) return 0;

      const dropCount = Math.min(this.coins, Math.max(1, Math.min(5, Math.ceil(this.coins * 0.25))));
      this.coins -= dropCount;
      this.droppedCoins += dropCount;
      this.coinScore = Math.max(0, this.coinScore - dropCount * 50);
      this.syncScore();
      if (NS.sfx && NS.sfx.coinDrop) NS.sfx.coinDrop();
      return dropCount;
    }

    // Spawn a plain coin line (used during Lv 0 Run-in-Place stage)
    spawnCoinLine(zStart, count = 4, lane = 1, spacing = 2.4) {
      for (let i = 0; i < count; i++) {
        this.coinItems.push({ lane, z: zStart + i * spacing, y: 0.45, collected: false });
      }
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
      let collectedNow = 0;
      for (const c of this.coinItems) {
        c.z -= dz;
        if (!c.collected && c.z <= 0.8 && c.z >= -0.6 && Math.round(laneX) === c.lane) {
          if (c.y >= yOffset - 0.3 && c.y <= playerTop) {
            c.collected = true;
            this.coins++;
            this.totalCollected++;
            this.coinScore += 50;
            this.syncScore();
            collectedNow++;
            NS.sfx.coin();
          }
        }
      }
      this.coinItems = this.coinItems.filter((c) => !c.collected && c.z > -2);
      return collectedNow;
    }
  }

  NS.rewardCtrl = new RewardController();
})();
