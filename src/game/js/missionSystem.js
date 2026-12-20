/**
 * missionSystem.js
 * Dynamic Random Street Crimes, Enterable/Rooftop Enemy Hideouts,
 * Multi-Phase Boss Encounters (Ironclad & Viper-Tech), Mission Tracker,
 * and Lightweight XP / Spider-Level Progression.
 */

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class MissionSystem {
  constructor(enemyMgr, hooks = {}) {
    this.enemyMgr = enemyMgr;
    this.hooks = hooks; // { onLandFn, centreXFn, halfWidthFn, buildings, alleys, hideoutSites, rnd, sfx, onNotify, onReward }

    this.crimes = [];
    this.hideouts = [];
    this.bossSites = [];
    this.civilians = []; // { x, y, z, yaw, rescued, missionId }

    this.crimeSpawnCd = 4.0;
    this.nextMissionId = 1;

    this.xp = 0;
    this.level = 1;
    this.xpToNext = 500;
    this.missionsCleared = 0;
  }

  initWorld(worldData) {
    this.crimes.length = 0;
    this.hideouts.length = 0;
    this.bossSites.length = 0;
    this.civilians.length = 0;
    this.enemyMgr.clearAll();
    this.crimeSpawnCd = 3.5;

    const { hideoutSites = [], buildings = [], alleys = [], onLandFn, centreXFn } = worldData;

    // 1. Setup 5 Enterable Hideout Arenas
    hideoutSites.forEach((site, idx) => {
      const waves = idx % 2 === 0
        ? [['thug', 'thug', 'shield', 'gunner'], ['brute', 'agile', 'gunner']]
        : [['thug', 'agile', 'gunner', 'thug'], ['shield', 'brute', 'agile']];

      this.hideouts.push({
        id: 'hideout_' + (idx + 1),
        kind: 'hideout',
        name: site.name,
        x: site.x, y: site.y, z: site.z,
        w: site.w, d: site.d, h: site.h,
        isInterior: true,
        active: false,
        cleared: false,
        waveIdx: 0,
        waves,
        totalEnemies: waves.reduce((s, w) => s + w.length, 0),
        defeatedCount: 0,
        xpReward: 600,
        scoreReward: 3500,
      });
    });

    // Fallback rooftop hideouts if map is small
    if (this.hideouts.length < 3) {
      const roofs = buildings.filter(b => b.h > 36 && b.h < 150 && b.w > 22 && b.d > 22);
      for (let i = 0; i < Math.min(3, roofs.length); i++) {
        const b = roofs[(i * 17) % roofs.length];
        this.hideouts.push({
          id: 'roof_hideout_' + (i + 1),
          kind: 'hideout',
          name: `Rooftop Syndicate Base #${i + 1}`,
          x: b.x, y: b.h, z: b.z,
          w: b.w, d: b.d, h: b.h,
          bounds: b,
          isInterior: false,
          active: false,
          cleared: false,
          waveIdx: 0,
          waves: [['thug', 'shield', 'gunner'], ['brute', 'agile']],
          totalEnemies: 5,
          defeatedCount: 0,
          xpReward: 550,
          scoreReward: 3000,
        });
      }
    }

    // 2. Setup 2 Distinct Multi-Phase Boss Encounters cleanly on open avenue/cross-street plazas
    const boss1Z = -651;
    const boss1X = centreXFn(boss1Z);
    const boss2Z = 217;
    const boss2X = centreXFn(boss2Z);
    this.bossSites.push(
      {
        id: 'boss_1',
        kind: 'boss',
        bossType: 'boss_ironclad',
        name: 'BOSS: IRONCLAD — Exo-Juggernaut',
        x: boss1X,
        y: 0.3,
        z: boss1Z,
        active: false,
        cleared: false,
        bossRef: null,
        escorts: ['thug', 'gunner'],
        xpReward: 1200,
        scoreReward: 7500,
      },
      {
        id: 'boss_2',
        kind: 'boss',
        bossType: 'boss_viper',
        name: 'BOSS: VIPER-TECH — Tactical Mastermind',
        x: onLandFn(boss2X, boss2Z) ? boss2X : centreXFn(220),
        y: 0.3,
        z: boss2Z,
        active: false,
        cleared: false,
        bossRef: null,
        escorts: ['shield', 'agile'],
        xpReward: 1400,
        scoreReward: 8500,
      }
    );

    // Pre-spawn 1 initial street crime near Midtown so action is immediately discoverable
    this.spawnRandomCrime({ x: 0, y: 0, z: -80 }, worldData, true);
  }

  spawnRandomCrime(player, worldData, initial = false) {
    if (this.crimes.length >= 2) return null;
    const { buildings = [], alleys = [], onLandFn, centreXFn, halfWidthFn, rnd } = worldData;

    const templates = [
      { key: 'robbery',  title: 'ARMED ROBBERY',     crew: ['thug', 'thug', 'gunner'],         civs: 1, roof: false },
      { key: 'assault',  title: 'ALLEY AMBUSH',      crew: ['thug', 'agile', 'thug'],          civs: 1, roof: false, preferAlley: true },
      { key: 'hostage',  title: 'HOSTAGE SITUATION', crew: ['thug', 'shield', 'gunner'],       civs: 2, roof: true },
      { key: 'hijack',   title: 'VEHICLE HIJACKING', crew: ['thug', 'brute', 'thug'],          civs: 1, roof: false },
      { key: 'sabotage', title: 'ROOFTOP SABOTAGE',  crew: ['gunner', 'shield', 'agile'],      civs: 0, roof: true },
    ];
    const tpl = templates[(rnd() * templates.length) | 0];

    let sx = 0, sy = 0.3, sz = 0, bounds = null;
    let placed = false;

    if (tpl.roof && buildings.length > 0) {
      const pool = buildings.filter(b => b.h > 32 && b.h < 165 && b.w > 22 && b.d > 22 && !b.minY);
      for (let t = 0; t < 25 && pool.length; t++) {
        const b = pool[(rnd() * pool.length) | 0];
        const d = Math.hypot(b.x - player.x, b.z - player.z);
        if (d > (initial ? 160 : 180) && d < 520) {
          sx = b.x; sy = b.h; sz = b.z; bounds = b; placed = true; break;
        }
      }
    } else if (tpl.preferAlley && alleys.length > 0) {
      for (let t = 0; t < 25; t++) {
        const al = alleys[(rnd() * alleys.length) | 0];
        const d = Math.hypot(al.x - player.x, al.z - player.z);
        if (d > 150 && d < 500) {
          sx = al.x; sy = 0.3; sz = al.z; placed = true; break;
        }
      }
    }

    if (!placed) {
      // Street avenue coordinate away from player
      for (let t = 0; t < 30; t++) {
        const ang = rnd() * Math.PI * 2;
        const dist = (initial ? 180 : 210) + rnd() * 260;
        const tx = player.x + Math.cos(ang) * dist;
        const tz = player.z + Math.sin(ang) * dist;
        if (onLandFn(tx, tz)) {
          // Snap onto nearest avenue/street lane outside building footprints
          sx = tx; sz = tz; sy = 0.3;
          let insideB = false;
          for (const b of buildings) {
            if (Math.abs(sx - b.x) < b.w * 0.5 + 4 && Math.abs(sz - b.z) < b.d * 0.5 + 4) {
              insideB = true; break;
            }
          }
          if (!insideB) { placed = true; break; }
        }
      }
    }
    if (!placed) return null;

    const id = 'crime_' + (this.nextMissionId++);
    const crime = {
      id,
      kind: 'crime',
      crimeType: tpl.key,
      title: `CRIME REPORTED — ${tpl.title}`,
      x: sx, y: sy, z: sz,
      bounds,
      crew: tpl.crew,
      spawned: false,
      totalEnemies: tpl.crew.length,
      defeatedCount: 0,
      ttl: 110,
      xpReward: 280,
      scoreReward: 1600,
      civCount: tpl.civs,
    };

    // Spawn enemies immediately if within 360u, or lazily on approach
    this._spawnCrimeActors(crime);
    this.crimes.push(crime);

    if (this.hooks.onNotify) {
      this.hooks.onNotify(crime.title, 'crime');
    }
    return crime;
  }

  _spawnCrimeActors(crime) {
    if (crime.spawned) return;
    crime.spawned = true;
    const n = crime.crew.length;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2;
      const rad = 5 + Math.random() * 4;
      this.enemyMgr.spawnEnemy(
        crime.crew[i],
        crime.x + Math.cos(ang) * rad,
        crime.y + 2.5,
        crime.z + Math.sin(ang) * rad,
        { bounds: crime.bounds, missionId: crime.id, initialState: 'patrol' }
      );
    }
    for (let c = 0; c < crime.civCount; c++) {
      this.civilians.push({
        x: crime.x + (c - 0.5) * 4,
        y: crime.y,
        z: crime.z - 5,
        yaw: Math.random() * 6.28,
        missionId: crime.id,
        rescued: false,
      });
    }
  }

  onEnemyDefeated(e) {
    if (!e.missionId) return;

    const crime = this.crimes.find(c => c.id === e.missionId);
    if (crime) {
      crime.defeatedCount++;
      return;
    }

    const hideout = this.hideouts.find(h => h.id === e.missionId);
    if (hideout) {
      hideout.defeatedCount++;
      return;
    }
  }

  grantReward(xpAmt, scoreAmt, reason, player, game) {
    this.xp += xpAmt;
    this.missionsCleared++;
    game.score += scoreAmt * Math.max(1, game.combo * 0.5);
    game.hp = Math.min(100, game.hp + 35);

    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level++;
      this.xpToNext = Math.round(this.xpToNext * 1.35);
      game.level = this.level;
      if (this.hooks.onNotify) {
        this.hooks.onNotify(`SPIDER-LEVEL ${this.level}! COMBAT POWER INCREASED`, 'level');
      }
    }

    if (this.hooks.sfx) this.hooks.sfx.playMissionComplete();
    if (this.hooks.onReward) {
      this.hooks.onReward({ xpAmt, scoreAmt, reason, level: this.level });
    }
  }

  update(dt, player, game, worldData) {
    if (game.zenMode) return;

    // 1. Random Street Crime Spawner
    this.crimeSpawnCd -= dt;
    if (this.crimeSpawnCd <= 0) {
      this.crimeSpawnCd = 16 + Math.random() * 12;
      if (this.crimes.length < 2) {
        this.spawnRandomCrime(player, worldData, false);
      }
    }

    // 2. Update Active Crimes
    for (let i = this.crimes.length - 1; i >= 0; i--) {
      const c = this.crimes[i];
      const d = Math.hypot(c.x - player.x, c.z - player.z);
      const remaining = this.enemyMgr.enemies.filter(e => e.missionId === c.id && e.state !== 'defeated').length;

      if (c.spawned && remaining === 0) {
        // Crime Cleared!
        for (const civ of this.civilians) {
          if (civ.missionId === c.id) civ.rescued = true;
        }
        this.grantReward(c.xpReward, c.scoreReward, `${c.title} STOPPED!`, player, game);
        this.crimes.splice(i, 1);
        continue;
      }

      if (d > 220) {
        c.ttl -= dt;
        if (c.ttl <= 0) {
          // Despawn ignored crime cleanly
          for (let ei = this.enemyMgr.enemies.length - 1; ei >= 0; ei--) {
            if (this.enemyMgr.enemies[ei].missionId === c.id) {
              this.enemyMgr.visualPool.release(this.enemyMgr.enemies[ei].id);
              this.enemyMgr.enemies.splice(ei, 1);
            }
          }
          this.civilians = this.civilians.filter(civ => civ.missionId !== c.id);
          this.crimes.splice(i, 1);
        }
      }
    }

    // Clean up rescued civilians after brief celebration
    this.civilians = this.civilians.filter(civ => {
      if (!civ.rescued) return true;
      civ.y += dt * 0;
      return Math.hypot(civ.x - player.x, civ.z - player.z) < 70;
    });

    // 3. Update Hideouts & Wave Reinforcements
    for (const h of this.hideouts) {
      if (h.cleared) continue;
      const d = Math.hypot(h.x - player.x, h.z - player.z);

      if (!h.active && d < 165) {
        h.active = true;
        this._spawnHideoutWave(h, 0);
        if (this.hooks.onNotify) {
          this.hooks.onNotify(`HIDEOUT DISCOVERED: ${h.name.toUpperCase()}`, 'hideout');
        }
      } else if (h.active) {
        const alive = this.enemyMgr.enemies.filter(e => e.missionId === h.id && e.state !== 'defeated').length;
        if (alive <= 1 && h.waveIdx + 1 < h.waves.length) {
          h.waveIdx++;
          this._spawnHideoutWave(h, h.waveIdx);
          if (this.hooks.onNotify) {
            this.hooks.onNotify(`${h.name.toUpperCase()} — REINFORCEMENTS INCOMING!`, 'hideout');
          }
        } else if (alive === 0 && h.waveIdx + 1 >= h.waves.length) {
          h.cleared = true;
          this.grantReward(h.xpReward, h.scoreReward, `HIDEOUT CLEARED: ${h.name}`, player, game);
        }
      }
    }

    // 4. Update Multi-Phase Boss Sites
    for (const b of this.bossSites) {
      if (b.cleared) continue;
      const d = Math.hypot(b.x - player.x, b.z - player.z);

      if (!b.active && d < 165) {
        b.active = true;
        b.bossRef = this.enemyMgr.spawnEnemy(b.bossType, b.x, b.y + 3.0, b.z, {
          missionId: b.id, initialState: 'alerted'
        });
        b.escorts.forEach((et, idx) => {
          const ang = idx * Math.PI + 0.8;
          this.enemyMgr.spawnEnemy(et, b.x + Math.cos(ang) * 10, b.y + 2.5, b.z + Math.sin(ang) * 10, {
            missionId: b.id, initialState: 'alerted'
          });
        });
        if (this.hooks.sfx) this.hooks.sfx.playBossRoar();
        if (this.hooks.onNotify) {
          this.hooks.onNotify(`⚠ ${b.name} ENGAGED!`, 'boss');
        }
      } else if (b.active && b.bossRef && b.bossRef.state === 'defeated') {
        b.cleared = true;
        // Phase 2 Viper/Ironclad escorts scatter/defeated check
        this.grantReward(b.xpReward, b.scoreReward, `${b.name} DEFEATED!`, player, game);
      }
    }
  }

  _spawnHideoutWave(h, wIdx) {
    const wave = h.waves[wIdx] || [];
    for (let i = 0; i < wave.length; i++) {
      const ang = (i / Math.max(1, wave.length)) * Math.PI * 2;
      const rad = h.isInterior ? 8 : 6;
      this.enemyMgr.spawnEnemy(
        wave[i],
        h.x + Math.cos(ang) * rad,
        h.y + 2.5,
        h.z + Math.sin(ang) * rad,
        {
          bounds: h.isInterior ? null : h.bounds,
          missionId: h.id,
          initialState: wIdx === 0 ? 'patrol' : 'chase',
        }
      );
    }
  }

  /** Returns active HUD summary for the closest relevant mission & active boss. */
  getHUDState(player) {
    // Active Boss Bar
    let activeBoss = null;
    for (const b of this.bossSites) {
      if (b.active && !b.cleared && b.bossRef && b.bossRef.state !== 'defeated') {
        const d = Math.hypot(b.bossRef.x - player.x, b.bossRef.z - player.z);
        if (d < 220) {
          activeBoss = {
            name: b.bossRef.name,
            hp: b.bossRef.hp,
            maxHp: b.bossRef.maxHp,
            phase: b.bossRef.bossPhase,
          };
          break;
        }
      }
    }

    // Closest active objective (Crime > Active Hideout > Closest Boss > Closest Hideout)
    let best = null, bd = 1e9;
    const consider = (obj, label, progress) => {
      const d = Math.hypot(obj.x - player.x, obj.z - player.z);
      if (d < bd) {
        bd = d;
        best = { label, distance: Math.round(d), progress, kind: obj.kind };
      }
    };

    for (const c of this.crimes) {
      const rem = this.enemyMgr.enemies.filter(e => e.missionId === c.id && e.state !== 'defeated').length;
      consider(c, c.title, `${c.totalEnemies - rem}/${c.totalEnemies} DEFEATED`);
    }
    if (!best) {
      for (const h of this.hideouts) {
        if (h.cleared) continue;
        if (h.active) {
          consider(h, `HIDEOUT: ${h.name}`, `WAVE ${h.waveIdx + 1}/${h.waves.length}`);
        }
      }
    }
    if (!best) {
      for (const b of this.bossSites) {
        if (!b.cleared) consider(b, b.name, b.active ? `PHASE ${b.bossRef?.bossPhase || 1}` : 'APPROACH TO ENGAGE');
      }
      for (const h of this.hideouts) {
        if (!h.cleared) consider(h, `HIDEOUT: ${h.name}`, `${h.waves.length} WAVES`);
      }
    }

    return {
      activeBoss,
      mission: best,
      xp: this.xp,
      xpToNext: this.xpToNext,
      level: this.level,
      cleared: this.missionsCleared,
    };
  }

  emitCiviliansBatch(cam, emitHumanoidFn) {
    const t = performance.now() * 0.004;
    for (const civ of this.civilians) {
      if ((civ.x - cam.x) ** 2 + (civ.z - cam.z) ** 2 > 220 * 220) continue;
      const wave = civ.rescued ? -2.2 + Math.sin(t * 2) * 0.3 : -1.5 + Math.sin(t * 3) * 0.2;
      emitHumanoidFn(civ.x, civ.y, civ.z, civ.yaw, 0.88, [0.25, 0.55, 0.85], [0.82, 0.68, 0.56], wave, wave, 0.05, -0.05, 0);
    }
  }
}
