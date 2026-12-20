/**
 * enemySystem.js
 * Reusable Enemy Framework, 14-state AI FSM, Group Attack Coordinator,
 * 5 Enemy Classes (Thug, Brute, Gunner, Shield, Agile),
 * 2 Multi-Phase Bosses (Ironclad & Viper-Tech), Projectiles,
 * and Pooled Articulated Three.js Enemy Visuals.
 */

import * as THREE from '../vendor/three/three.module.min.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

export const ENEMY_CLASSES = {
  thug: {
    name: 'Street Thug', hp: 100, speed: 19, scale: 1.0, radius: 1.5,
    atkRange: 7.5, dmg: 10, windup: 0.55, webNeed: 2.0, guardMax: 0,
    unblockable: false, bodyCol: 0x2b303a, accentCol: 0x8b2e35, skinCol: 0xc29578,
  },
  brute: {
    name: 'Heavy Brute', hp: 260, speed: 13.5, scale: 1.44, radius: 2.2,
    atkRange: 9.5, dmg: 22, windup: 0.92, webNeed: 4.5, guardMax: 0,
    unblockable: true, bodyCol: 0x2f2524, accentCol: 0xd96b1f, skinCol: 0xb68466,
  },
  gunner: {
    name: 'Armed Gunner', hp: 90, speed: 17, scale: 0.98, radius: 1.4,
    atkRange: 52, dmg: 12, windup: 0.78, webNeed: 1.8, guardMax: 0,
    unblockable: false, bodyCol: 0x232d3b, accentCol: 0x2c82c9, skinCol: 0xc99c7e,
  },
  shield: {
    name: 'Shield Enforcer', hp: 145, speed: 16, scale: 1.08, radius: 1.6,
    atkRange: 7.5, dmg: 14, windup: 0.68, webNeed: 2.6, guardMax: 80,
    unblockable: false, bodyCol: 0x1f242d, accentCol: 0x4b9cd3, skinCol: 0xba8b6e,
  },
  agile: {
    name: 'Agile Striker', hp: 115, speed: 27, scale: 0.96, radius: 1.35,
    atkRange: 7.0, dmg: 12, windup: 0.42, webNeed: 2.2, guardMax: 0,
    unblockable: false, bodyCol: 0x181520, accentCol: 0xc81d4e, skinCol: 0xc6987a,
  },
  boss_ironclad: {
    name: 'IRONCLAD — Exo-Juggernaut', hp: 950, speed: 16, scale: 1.92, radius: 3.0,
    atkRange: 12.0, dmg: 26, windup: 0.88, webNeed: 6.0, guardMax: 0,
    unblockable: true, bodyCol: 0x3b3f47, accentCol: 0xff5a1f, skinCol: 0x997055, isBoss: true,
  },
  boss_viper: {
    name: 'VIPER-TECH — Tactical Mastermind', hp: 820, speed: 25, scale: 1.28, radius: 1.8,
    atkRange: 48.0, dmg: 18, windup: 0.52, webNeed: 5.0, guardMax: 120,
    unblockable: false, bodyCol: 0x121926, accentCol: 0x00e5ff, skinCol: 0xb88f74, isBoss: true,
  },
};

export class EnemyManager {
  constructor(scene, hooks = {}) {
    this.scene = scene;
    this.hooks = hooks; // { nearBuildingsFn, onLandFn, hurtPlayerFn, spawnParticleFn, sfx, onEnemyDefeated, onBossPhase }
    this.enemies = [];
    this.projectiles = [];
    this.nextId = 1;
    this.activeAttackerIds = new Set();
    this.coordTimer = 0;

    this.visualPool = new EnemyVisualPool(scene);
  }

  clearAll() {
    this.enemies.length = 0;
    this.projectiles.length = 0;
    this.activeAttackerIds.clear();
    this.visualPool.releaseAll();
  }

  spawnEnemy(type, x, y, z, meta = {}) {
    const def = ENEMY_CLASSES[type] || ENEMY_CLASSES.thug;
    const e = {
      id: this.nextId++,
      type,
      name: def.name,
      isBoss: !!def.isBoss,
      x, y, z,
      homeX: x, homeY: y, homeZ: z,
      bounds: meta.bounds || null, // { x, z, w, d, h } if on a rooftop or hideout
      missionId: meta.missionId || null,
      vx: 0, vy: 0, vz: 0,
      yaw: meta.yaw ?? Math.random() * Math.PI * 2,
      hp: def.hp,
      maxHp: def.hp,
      guardHp: def.guardMax,
      maxGuardHp: def.guardMax,
      speed: def.speed,
      scale: def.scale,
      radius: def.radius,
      atkRange: def.atkRange,
      dmg: def.dmg,
      baseWindup: def.windup,
      unblockable: def.unblockable,

      // 14-state FSM
      state: meta.initialState || 'patrol', // idle, patrol, suspicious, alerted, chase, approach, attack, block, dodge, stunned, knocked_down, recover, retreat, defeated
      awareness: 0, // 0..1
      atkCd: 0.7 + Math.random() * 1.1,
      windupT: 0,
      windupTotal: def.windup,
      atkHitDone: false,
      atkKind: 'punch', // punch | kick | heavy | shoot | charge | shockwave
      stunT: 0,
      downT: 0,
      dodgeT: 0,
      blockT: 0,
      reloadT: 0,
      ammo: type === 'gunner' ? 4 : (type === 'boss_viper' ? 6 : 0),
      webMeter: 0,
      webNeed: def.webNeed,
      webbedT: 0,
      air: false,
      flash: 0,
      phase: Math.random() * Math.PI * 2,
      patrolAng: Math.random() * Math.PI * 2,
      patrolT: 1 + Math.random() * 2,
      flankSign: Math.random() < 0.5 ? -1 : 1,

      // Boss multi-phase state
      bossPhase: 1,
      bossSpecialCd: 3.5,
      chargeDirX: 0,
      chargeDirZ: 0,
      chargeT: 0,
      telegraphVisible: false,
      telegraphKind: 'counter', // 'counter' (red) | 'unblockable' (gold)
      defeatFadeT: 0,
      cleanup: false,
      _hitThisSwing: false,
    };
    this.enemies.push(e);
    return e;
  }

  hasLineOfSight(ax, ay, az, bx, by, bz) {
    const nearBuildingsFn = this.hooks.nearBuildingsFn;
    if (!nearBuildingsFn) return true;
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 2) return true;
    const steps = Math.min(8, Math.ceil(dist / 10));
    const list = nearBuildingsFn((ax + bx) * 0.5, (az + bz) * 0.5, dist * 0.5 + 4);
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const px = ax + dx * t, py = ay + dy * t, pz = az + dz * t;
      for (const b of list) {
        if (py > (b.minY || 0) && py < b.h &&
            Math.abs(px - b.x) < b.w * 0.5 && Math.abs(pz - b.z) < b.d * 0.5) {
          return false;
        }
      }
    }
    return true;
  }

  applyWebHit(e, amount = 1.0, pullDir = null) {
    if (e.state === 'defeated') return false;
    // Shield enemy blocks front web-shots unless stunned/airborne
    if (e.type === 'shield' && e.guardHp > 0 && e.state !== 'stunned' && !e.air) {
      e.guardHp = Math.max(0, e.guardHp - 18);
      e.flash = 0.5;
      if (this.hooks.sfx) this.hooks.sfx.playBlock();
      return false;
    }

    e.webMeter += amount;
    e.flash = 0.6;
    if (e.state === 'attack') {
      // Interrupt non-boss attack windup on strong web hit
      if (!e.isBoss || e.bossPhase === 1) {
        e.windupT = 0;
        e.telegraphVisible = false;
        e.state = 'stunned';
        e.stunT = 0.65;
      }
    }
    if (e.webMeter >= e.webNeed) {
      e.webMeter = e.webNeed;
      e.webbedT = e.isBoss ? 2.6 : 5.5;
      e.state = 'stunned';
      e.stunT = e.webbedT;
      e.windupT = 0;
      e.telegraphVisible = false;
      this.activeAttackerIds.delete(e.id);
      if (this.hooks.sfx) this.hooks.sfx.playWebImpact();
    } else {
      e.stunT = Math.max(e.stunT, e.type === 'brute' ? 0.35 : 0.7);
      if (e.state !== 'knocked_down' && !e.air) e.state = 'stunned';
    }

    if (pullDir) {
      const resist = e.type === 'brute' || e.isBoss ? 0.35 : 1.0;
      e.vx += pullDir.x * 26 * resist;
      e.vz += pullDir.z * 26 * resist;
      if (!e.isBoss && e.type !== 'brute') {
        e.vy = Math.max(e.vy, 10);
        e.air = true;
      }
    }
    return true;
  }

  damageEnemy(e, dmg, knockX = 0, knockY = 0, knockZ = 0, opts = {}) {
    if (e.state === 'defeated') return { hit: false, blocked: false, defeated: false };

    // Shield frontal block check
    if (e.type === 'shield' && e.guardHp > 0 && !opts.bypassShield && !e.air && e.webbedT <= 0 && e.state !== 'stunned') {
      const toPlayerX = -knockX, toPlayerZ = -knockZ;
      const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
      const len = Math.hypot(toPlayerX, toPlayerZ) || 1;
      const frontalDot = (fx * toPlayerX + fz * toPlayerZ) / len;
      if (frontalDot > -0.2) {
        if (opts.heavy) {
          e.guardHp = Math.max(0, e.guardHp - dmg * 1.1);
        } else {
          e.guardHp = Math.max(0, e.guardHp - dmg * 0.3);
        }
        e.state = 'block';
        e.blockT = 0.45;
        e.flash = 0.6;
        if (this.hooks.sfx) this.hooks.sfx.playBlock();
        if (e.guardHp <= 0) {
          e.state = 'stunned';
          e.stunT = 1.6;
        }
        return { hit: false, blocked: true, guardBroken: e.guardHp <= 0, defeated: false };
      }
    }

    // Agile fighter evades predictable light attacks when not stunned/webbed
    if (e.type === 'agile' && !opts.unavoidable && !opts.heavy && !e.air &&
        e.webbedT <= 0 && e.state !== 'stunned' && e.state !== 'knocked_down' &&
        Math.random() < 0.38) {
      e.state = 'dodge';
      e.dodgeT = 0.42;
      const rx = Math.cos(e.yaw), rz = -Math.sin(e.yaw);
      const side = Math.random() < 0.5 ? 1 : -1;
      e.vx = rx * 28 * side;
      e.vz = rz * 28 * side;
      if (this.hooks.sfx) this.hooks.sfx.playDodge();
      return { hit: false, dodged: true, defeated: false };
    }

    const finalDmg = e.webbedT > 0 ? dmg * 1.25 : dmg;
    e.hp = Math.max(0, e.hp - finalDmg);
    e.flash = 1.0;
    e.awareness = 1.0;
    e.windupT = 0;
    e.telegraphVisible = false;
    this.activeAttackerIds.delete(e.id);

    // Boss Phase 2 transition
    if (e.isBoss && e.bossPhase === 1 && e.hp > 0 && e.hp <= e.maxHp * 0.55) {
      e.bossPhase = 2;
      e.speed *= 1.25;
      e.baseWindup *= 0.85;
      e.stunT = 1.0;
      e.state = 'stunned';
      if (this.hooks.onBossPhase) this.hooks.onBossPhase(e, 2);
      if (this.hooks.sfx) this.hooks.sfx.playBossRoar();
    }

    const kbResist = e.type === 'brute' ? 0.55 : (e.isBoss ? 0.30 : 1.0);
    e.vx = knockX * kbResist;
    e.vz = knockZ * kbResist;
    if (knockY > 0 && !e.isBoss) {
      e.vy = knockY * (e.type === 'brute' ? 0.5 : 1.0);
      e.air = true;
    }

    if (e.hp <= 0) {
      e.state = 'defeated';
      e.defeatFadeT = e.isBoss ? 5.0 : 3.5;
      e.air = false;
      e.vy = Math.max(e.vy, 14);
      e.telegraphVisible = false;
      this.activeAttackerIds.delete(e.id);
      if (this.hooks.sfx) this.hooks.sfx.playDefeat();
      if (this.hooks.onEnemyDefeated) this.hooks.onEnemyDefeated(e);
      return { hit: true, blocked: false, defeated: true, dmg: finalDmg };
    }

    if (opts.knockdown && !e.isBoss) {
      e.state = 'knocked_down';
      e.downT = 1.8;
    } else if (!e.air) {
      e.state = 'stunned';
      e.stunT = opts.stunDur || (e.type === 'brute' ? 0.45 : 0.72);
    }
    return { hit: true, blocked: false, defeated: false, dmg: finalDmg };
  }

  update(dt, player, cam) {
    const px = player.x, py = player.y, pz = player.z;
    const nearBuildingsFn = this.hooks.nearBuildingsFn;
    const onLandFn = this.hooks.onLandFn;

    // 1. Group Attack Coordinator (runs every ~0.18s)
    this.coordTimer -= dt;
    if (this.coordTimer <= 0) {
      this.coordTimer = 0.18;
      this._coordinateGroupAttacks(px, py, pz);
    }

    // 2. Update Enemies within active simulation radius (280u)
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.flash = Math.max(0, e.flash - dt * 4.5);

      const dx = px - e.x, dy = py - e.y, dz = pz - e.z;
      const dist2 = dx * dx + dz * dz;
      if (dist2 > 280 * 280 && !e.isBoss) {
        // Distant enemy sleeps cheaply
        continue;
      }

      const dist = Math.hypot(dx, dy, dz);
      const horizDist = Math.hypot(dx, dz) || 0.001;

      // Determine surface floor height under enemy
      let floorY = onLandFn(e.x, e.z) ? 0 : -2;
      if (e.bounds) {
        floorY = e.bounds.isInterior ? 0.5 : e.bounds.h;
      } else if (nearBuildingsFn) {
        for (const b of nearBuildingsFn(e.x, e.z, 3)) {
          if (Math.abs(e.x - b.x) < b.w * 0.5 && Math.abs(e.z - b.z) < b.d * 0.5 && b.h <= e.y + 3) {
            if (b.h > floorY) floorY = b.h;
          }
        }
      }
      const standY = floorY + 2.4 * e.scale;

      // Defeated ragdoll & cleanup
      if (e.state === 'defeated') {
        e.vy += -58 * dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.z += e.vz * dt;
        e.vx *= Math.pow(0.08, dt);
        e.vz *= Math.pow(0.08, dt);
        if (e.y <= floorY + 0.9) {
          e.y = floorY + 0.9;
          e.vy = 0;
        }
        e.defeatFadeT -= dt;
        if (e.defeatFadeT <= 0) {
          this.visualPool.release(e.id);
          this.enemies.splice(i, 1);
        }
        continue;
      }

      // Webbed decay
      if (e.webbedT > 0) {
        e.webbedT -= dt;
        if (e.webbedT <= 0) e.webMeter = 0;
      } else if (e.webMeter > 0) {
        e.webMeter = Math.max(0, e.webMeter - dt * 0.35);
      }

      // Airborne juggle physics
      if (e.air) {
        e.vy += -58 * dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.z += e.vz * dt;
        e.vx *= Math.pow(0.28, dt);
        e.vz *= Math.pow(0.28, dt);
        this._resolveEnemyWalls(e, nearBuildingsFn, true);
        if (e.y <= standY && e.vy <= 0) {
          e.y = standY;
          e.vy = 0;
          e.air = false;
          if (e.state !== 'stunned') {
            e.state = 'knocked_down';
            e.downT = 0.85;
          }
        }
        continue;
      }

      // Shield guard slow regen when not blocking
      if (e.maxGuardHp > 0 && e.state !== 'block' && e.state !== 'stunned') {
        e.guardHp = Math.min(e.maxGuardHp, e.guardHp + dt * 5);
      }

      // Block / Dodge / Stun / Knockdown / Recover states
      if (e.state === 'block') {
        e.blockT -= dt;
        e.yaw = Math.atan2(dx, dz);
        e.y = standY;
        if (e.blockT <= 0) e.state = 'approach';
        continue;
      }

      if (e.state === 'dodge') {
        e.dodgeT -= dt;
        e.x += e.vx * dt;
        e.z += e.vz * dt;
        e.vx *= Math.pow(0.05, dt);
        e.vz *= Math.pow(0.05, dt);
        this._resolveEnemyWalls(e, nearBuildingsFn, false);
        this._clampToBounds(e);
        e.y = standY;
        if (e.dodgeT <= 0) e.state = 'approach';
        continue;
      }

      if (e.state === 'knocked_down') {
        e.downT -= dt;
        e.x += e.vx * dt;
        e.z += e.vz * dt;
        e.vx *= Math.pow(0.04, dt);
        e.vz *= Math.pow(0.04, dt);
        this._resolveEnemyWalls(e, nearBuildingsFn, false);
        this._clampToBounds(e);
        e.y = standY;
        if (e.downT <= 0) {
          e.state = 'recover';
          e.stunT = 0.45;
        }
        continue;
      }

      if (e.state === 'recover') {
        e.stunT -= dt;
        e.y = standY;
        if (e.stunT <= 0) e.state = 'approach';
        continue;
      }

      if (e.state === 'stunned') {
        e.stunT -= dt;
        e.x += e.vx * dt;
        e.z += e.vz * dt;
        e.vx *= Math.pow(0.02, dt);
        e.vz *= Math.pow(0.02, dt);
        this._resolveEnemyWalls(e, nearBuildingsFn, true);
        this._clampToBounds(e);
        e.y = standY;
        if (e.stunT <= 0 && e.webbedT <= 0) {
          e.state = 'approach';
        }
        continue;
      }

      // Active Boss Special Charge
      if (e.isBoss && e.chargeT > 0) {
        e.chargeT -= dt;
        e.x += e.chargeDirX * 48 * dt;
        e.z += e.chargeDirZ * 48 * dt;
        e.phase += dt * 14;
        const hitWall = this._resolveEnemyWalls(e, nearBuildingsFn, false);
        this._clampToBounds(e);
        e.y = standY;
        if (Math.hypot(px - e.x, pz - e.z) < 6.0 && Math.abs(py - e.y) < 6.0) {
          if (this.hooks.hurtPlayerFn) this.hooks.hurtPlayerFn(e.dmg, e, true);
          e.chargeT = 0;
        } else if (hitWall) {
          // Crashing into a wall stuns Ironclad (vulnerability window!)
          e.chargeT = 0;
          e.state = 'stunned';
          e.stunT = 2.6;
          e.flash = 0.8;
          if (this.hooks.sfx) this.hooks.sfx.playHeavyHit();
        }
        continue;
      }

      // Awareness & Detection FSM
      if (dist > 145) {
        e.awareness = Math.max(0, e.awareness - dt * 0.4);
        e.state = e.awareness > 0.2 ? 'suspicious' : 'patrol';
      } else if (dist > 85 && e.awareness < 0.85) {
        e.awareness = Math.min(1, e.awareness + dt * 0.85);
        e.state = e.awareness > 0.65 ? 'alerted' : 'suspicious';
      } else {
        e.awareness = 1.0;
        if (e.state === 'idle' || e.state === 'patrol' || e.state === 'suspicious' || e.state === 'alerted') {
          e.state = 'chase';
        }
      }

      // Patrol / Suspicious movement
      if (e.state === 'idle' || e.state === 'patrol' || e.state === 'suspicious') {
        e.patrolT -= dt;
        if (e.patrolT <= 0) {
          e.patrolT = 2.0 + Math.random() * 2.5;
          e.patrolAng = Math.atan2(e.homeX - e.x, e.homeZ - e.z) + (Math.random() - 0.5) * 2.2;
        }
        if (e.state === 'suspicious') {
          e.yaw = Math.atan2(dx, dz);
        } else {
          e.yaw = e.patrolAng;
          e.x += Math.sin(e.yaw) * e.speed * 0.35 * dt;
          e.z += Math.cos(e.yaw) * e.speed * 0.35 * dt;
          e.phase += dt * 5.0;
          this._resolveEnemyWalls(e, nearBuildingsFn, false);
          this._clampToBounds(e);
        }
        e.y = standY;
        continue;
      }

      // Combat AI: Face player
      e.yaw = Math.atan2(dx, dz);
      e.atkCd = Math.max(0, e.atkCd - dt);
      if (e.isBoss) e.bossSpecialCd = Math.max(0, e.bossSpecialCd - dt);

      // Retreat / Reload for Gunner
      if (e.type === 'gunner' && e.reloadT > 0) {
        e.reloadT -= dt;
        e.state = 'retreat';
        if (horizDist < 24) {
          e.x -= (dx / horizDist) * e.speed * 0.85 * dt;
          e.z -= (dz / horizDist) * e.speed * 0.85 * dt;
          e.phase += dt * 8.0;
        }
        this._resolveEnemyWalls(e, nearBuildingsFn, false);
        this._clampToBounds(e);
        e.y = standY;
        if (e.reloadT <= 0) {
          e.ammo = 4;
          e.state = 'approach';
        }
        continue;
      }

      // Attack Execution State
      if (e.state === 'attack') {
        e.windupT -= dt;
        e.telegraphVisible = e.windupT > 0;
        e.telegraphKind = e.unblockable ? 'unblockable' : 'counter';
        if (e.windupT <= 0) {
          e.telegraphVisible = false;
          this._executeEnemyAttack(e, player, dx, dy, dz, dist, standY);
        }
        e.y = standY;
        continue;
      }

      // Chase / Approach / Flanking
      const desiredDist = (e.type === 'gunner' || (e.type === 'boss_viper' && e.bossPhase === 1)) ? 34 : (e.atkRange - 1.0);
      if (horizDist > desiredDist + 4) {
        e.state = 'chase';
        e.x += (dx / horizDist) * e.speed * dt;
        e.z += (dz / horizDist) * e.speed * dt;
        e.phase += dt * 9.5;
      } else if ((e.type === 'gunner') && horizDist < 16) {
        e.state = 'retreat';
        e.x -= (dx / horizDist) * e.speed * 0.9 * dt;
        e.z -= (dz / horizDist) * e.speed * 0.9 * dt;
        e.phase += dt * 8.5;
      } else {
        e.state = 'approach';
        // Circle/flank smoothly around Spider-Man
        const rx = -dz / horizDist, rz = dx / horizDist;
        e.x += rx * e.flankSign * e.speed * 0.48 * dt;
        e.z += rz * e.flankSign * e.speed * 0.48 * dt;
        e.phase += dt * 6.5;

        // Check if coordinator granted attack slot
        const hasToken = this.activeAttackerIds.has(e.id) || e.isBoss;
        if (hasToken && e.atkCd <= 0 && Math.abs(dy) < 18) {
          this._beginEnemyAttack(e, dist, horizDist);
        }
      }

      this._resolveEnemyWalls(e, nearBuildingsFn, false);
      this._clampToBounds(e);
      e.y = standY;
    }

    // 3. Update Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.z += pr.vz * dt;

      if (pr.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      // Hit building wall?
      let hitWall = false;
      if (nearBuildingsFn) {
        for (const b of nearBuildingsFn(pr.x, pr.z, 3)) {
          if (pr.y > (b.minY || 0) && pr.y < b.h &&
              Math.abs(pr.x - b.x) < b.w * 0.5 && Math.abs(pr.z - b.z) < b.d * 0.5) {
            hitWall = true;
            break;
          }
        }
      }
      if (hitWall) {
        this.projectiles.splice(i, 1);
        continue;
      }

      // Hit Spider-Man?
      if (Math.hypot(pr.x - px, pr.y - py, pr.z - pz) < 3.0) {
        if (this.hooks.hurtPlayerFn) {
          this.hooks.hurtPlayerFn(pr.dmg, null, false);
        }
        this.projectiles.splice(i, 1);
      }
    }

    // 4. Sync Articulated Enemy Visuals
    this.visualPool.update(this.enemies, cam, dt);
  }

  _coordinateGroupAttacks(px, py, pz) {
    // Prune dead/stale attacker tokens
    for (const id of [...this.activeAttackerIds]) {
      const e = this.enemies.find(x => x.id === id);
      if (!e || e.state === 'defeated' || e.state === 'stunned' || e.state === 'knocked_down' || e.webbedT > 0) {
        this.activeAttackerIds.delete(id);
      }
    }

    const candidates = this.enemies
      .filter(e => e.state !== 'defeated' && e.state !== 'stunned' && e.state !== 'knocked_down' &&
                   e.webbedT <= 0 && e.awareness > 0.8 && Math.hypot(px - e.x, pz - e.z) < 62 && Math.abs(py - e.y) < 18)
      .sort((a, b) => Math.hypot(px - a.x, pz - a.z) - Math.hypot(px - b.x, pz - b.z));

    for (const c of candidates) {
      if (this.activeAttackerIds.size >= 2) break;
      if (!this.activeAttackerIds.has(c.id) && c.atkCd <= 0.15) {
        this.activeAttackerIds.add(c.id);
      }
    }
  }

  _beginEnemyAttack(e, dist, horizDist) {
    if (!this.hasLineOfSight(e.x, e.y + 1.2, e.z, this.hooks.getPlayerPos ? this.hooks.getPlayerPos().x : e.x, e.y + 1.2, this.hooks.getPlayerPos ? this.hooks.getPlayerPos().z : e.z)) {
      return;
    }

    e.state = 'attack';
    e.atkHitDone = false;
    e.windupTotal = e.baseWindup;
    e.windupT = e.baseWindup;

    if (e.type === 'gunner') {
      e.atkKind = 'shoot';
      e.unblockable = false;
    } else if (e.type === 'boss_ironclad') {
      if (e.bossSpecialCd <= 0 && horizDist > 13) {
        e.atkKind = 'charge';
        e.windupT = 0.95;
        e.windupTotal = 0.95;
        e.bossSpecialCd = 6.5;
        e.unblockable = true;
      } else if (e.bossSpecialCd <= 0) {
        e.atkKind = 'shockwave';
        e.windupT = 0.90;
        e.windupTotal = 0.90;
        e.bossSpecialCd = 5.5;
        e.unblockable = true;
      } else {
        e.atkKind = 'heavy';
        e.unblockable = true;
      }
    } else if (e.type === 'boss_viper') {
      if (horizDist > 14) {
        e.atkKind = 'shoot';
        e.windupT = 0.55;
        e.unblockable = false;
      } else {
        e.atkKind = e.bossPhase === 2 ? 'heavy' : 'kick';
        e.unblockable = e.bossPhase === 2;
      }
    } else if (e.type === 'brute') {
      e.atkKind = 'heavy';
      e.unblockable = true;
    } else {
      e.atkKind = Math.random() < 0.42 ? 'kick' : 'punch';
      e.unblockable = false;
    }
  }

  _executeEnemyAttack(e, player, dx, dy, dz, dist, standY) {
    if (e.atkKind === 'shoot') {
      const len = Math.hypot(dx, dy, dz) || 1;
      const spd = e.isBoss ? 86 : 68;
      this.projectiles.push({
        x: e.x + Math.sin(e.yaw) * 1.4,
        y: e.y + 1.1,
        z: e.z + Math.cos(e.yaw) * 1.4,
        vx: (dx / len) * spd,
        vy: ((player.y - (e.y + 1.1)) / len) * spd,
        vz: (dz / len) * spd,
        dmg: e.dmg,
        life: 1.6,
        color: e.isBoss ? 0x00e5ff : 0xffaa33,
      });
      if (this.hooks.sfx) this.hooks.sfx.playGunshot();
      if (e.type === 'gunner') {
        e.ammo--;
        if (e.ammo <= 0) e.reloadT = 2.0;
      }
      e.atkCd = e.isBoss ? 0.8 : 1.5;
      e.state = 'approach';
      this.activeAttackerIds.delete(e.id);
      return;
    }

    if (e.atkKind === 'charge') {
      const h = Math.hypot(dx, dz) || 1;
      e.chargeDirX = dx / h;
      e.chargeDirZ = dz / h;
      e.chargeT = 0.72;
      e.atkCd = 2.0;
      e.state = 'chase';
      if (this.hooks.sfx) this.hooks.sfx.playBossRoar();
      return;
    }

    if (e.atkKind === 'shockwave') {
      if (this.hooks.spawnParticleFn) {
        for (let i = 0; i < 24; i++) {
          const ang = (i / 24) * Math.PI * 2;
          this.hooks.spawnParticleFn(
            e.x, standY - 1.2, e.z,
            Math.cos(ang) * 28, 3.0, Math.sin(ang) * 28,
            1.0, 0.45, 0.12, 0.7, 0.4, 0.7, 0.42, 'spark'
          );
        }
      }
      if (this.hooks.sfx) this.hooks.sfx.playBossShockwave();
      if (dist < 19 && Math.abs(player.y - e.y) < 5.5) {
        if (this.hooks.hurtPlayerFn) this.hooks.hurtPlayerFn(e.dmg, e, true);
      }
      e.atkCd = 2.2;
      e.state = 'approach';
      this.activeAttackerIds.delete(e.id);
      return;
    }

    // Melee strike (punch / kick / heavy)
    if (dist <= e.atkRange + 2.5 && Math.abs(dy) < 7.0 && this.hasLineOfSight(e.x, e.y + 1, e.z, player.x, player.y, player.z)) {
      if (this.hooks.hurtPlayerFn) {
        this.hooks.hurtPlayerFn(e.dmg, e, e.unblockable);
      }
    }
    e.atkCd = (e.type === 'agile' ? 0.85 : 1.45) + Math.random() * 0.5;
    e.state = 'approach';
    this.activeAttackerIds.delete(e.id);
  }

  _resolveEnemyWalls(e, nearBuildingsFn, checkSlam) {
    if (!nearBuildingsFn) return false;
    let hit = false;
    const rad = e.radius;
    for (const b of nearBuildingsFn(e.x, e.z, rad + 3)) {
      if (e.y < (b.minY || 0) || e.y - 2.0 > b.h) continue;
      const x0 = b.x - b.w * 0.5, x1 = b.x + b.w * 0.5;
      const z0 = b.z - b.d * 0.5, z1 = b.z + b.d * 0.5;
      const cx = clamp(e.x, x0, x1), cz = clamp(e.z, z0, z1);
      const dx = e.x - cx, dz = e.z - cz;
      const dist = Math.hypot(dx, dz);
      if (dist < rad) {
        hit = true;
        let nx = 0, nz = 0, depth = 0;
        if (dist > 0.001) {
          nx = dx / dist; nz = dz / dist; depth = rad - dist;
        } else {
          const ox = Math.min(e.x - x0, x1 - e.x), oz = Math.min(e.z - z0, z1 - e.z);
          if (ox < oz) { nx = e.x < b.x ? -1 : 1; depth = ox + rad; }
          else { nz = e.z < b.z ? -1 : 1; depth = oz + rad; }
        }
        e.x += nx * depth;
        e.z += nz * depth;
        const vn = e.vx * nx + e.vz * nz;
        if (vn < 0) {
          if (checkSlam && -vn > 18 && !e.isBoss) {
            // Wall-slam bonus impact!
            e.hp = Math.max(0, e.hp - 25);
            e.flash = 1.0;
            e.stunT = Math.max(e.stunT, 1.3);
            if (this.hooks.sfx) this.hooks.sfx.playHeavyHit();
            if (e.hp <= 0) {
              e.state = 'defeated';
              e.defeatFadeT = 3.0;
              if (this.hooks.onEnemyDefeated) this.hooks.onEnemyDefeated(e);
            }
          }
          e.vx -= vn * nx * 1.1;
          e.vz -= vn * nz * 1.1;
        }
      }
    }
    return hit;
  }

  _clampToBounds(e) {
    if (!e.bounds || e.bounds.isInterior) return;
    const b = e.bounds;
    e.x = clamp(e.x, b.x - b.w * 0.45, b.x + b.w * 0.45);
    e.z = clamp(e.z, b.z - b.d * 0.45, b.z + b.d * 0.45);
  }

  /** Returns active counterable/telegraphing enemy near Spider-Man. */
  findCounterableEnemy(player, maxDist = 24) {
    let best = null, bd = 1e9;
    for (const e of this.enemies) {
      if (e.state !== 'attack' || !e.telegraphVisible || e.unblockable) continue;
      const d = Math.hypot(e.x - player.x, e.y - player.y, e.z - player.z);
      if (d <= maxDist && d < bd) { bd = d; best = e; }
    }
    return best;
  }
}

/* =========================================================================
   POOLED ARTICULATED THREE.JS ENEMY VISUALS + PROJECTILE RENDERER
   ========================================================================= */

class EnemyVisualPool {
  constructor(scene) {
    this.scene = scene;
    this.pool = [];
    this.assigned = new Map(); // enemyId -> rig
    this.projGroup = new THREE.Group();
    this.scene.add(this.projGroup);

    // Shared geometries (high reuse, low draw overhead)
    this.geo = {
      torso: new THREE.BoxGeometry(0.95, 1.25, 0.56),
      chestArmor: new THREE.BoxGeometry(1.06, 0.70, 0.66),
      head: new THREE.SphereGeometry(0.34, 12, 10),
      arm: new THREE.CapsuleGeometry(0.16, 0.75, 4, 8),
      leg: new THREE.CapsuleGeometry(0.18, 0.85, 4, 8),
      shield: new THREE.BoxGeometry(0.18, 1.55, 1.05),
      rifle: new THREE.BoxGeometry(0.14, 0.22, 1.25),
      visor: new THREE.BoxGeometry(0.54, 0.14, 0.34),
      cocoon: new THREE.SphereGeometry(0.95, 10, 8),
      ring: new THREE.RingGeometry(0.55, 0.82, 18),
      proj: new THREE.SphereGeometry(0.36, 8, 8),
    };

    for (let i = 0; i < 32; i++) {
      this.pool.push(this._createRig());
    }
    this.projMeshes = [];
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(this.geo.proj, new THREE.MeshBasicMaterial({ color: 0xffaa33 }));
      m.visible = false;
      this.projGroup.add(m);
      this.projMeshes.push(m);
    }
  }

  _createRig() {
    const root = new THREE.Group();
    root.visible = false;
    this.scene.add(root);

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2b303a, roughness: 0.55, metalness: 0.2 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0x8b2e35, roughness: 0.45, metalness: 0.3 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc29578, roughness: 0.65 });
    const webMat = new THREE.MeshStandardMaterial({ color: 0xf0f6ff, roughness: 0.35, transparent: true, opacity: 0.85, wireframe: true });

    const pivot = new THREE.Group();
    root.add(pivot);

    const torso = new THREE.Mesh(this.geo.torso, bodyMat);
    torso.position.y = 1.45;
    torso.castShadow = true;
    pivot.add(torso);

    const armor = new THREE.Mesh(this.geo.chestArmor, accentMat);
    armor.position.set(0, 0.22, 0.02);
    torso.add(armor);

    const head = new THREE.Mesh(this.geo.head, skinMat);
    head.position.set(0, 0.88, 0);
    torso.add(head);

    const visor = new THREE.Mesh(this.geo.visor, new THREE.MeshBasicMaterial({ color: 0x00e5ff }));
    visor.position.set(0, 0.04, 0.24);
    head.add(visor);

    const armL = new THREE.Group();
    armL.position.set(0.68, 0.46, 0);
    torso.add(armL);
    const armLMesh = new THREE.Mesh(this.geo.arm, bodyMat);
    armLMesh.position.y = -0.45;
    armL.add(armLMesh);

    const shield = new THREE.Mesh(this.geo.shield, new THREE.MeshStandardMaterial({
      color: 0x2a3b4f, emissive: 0x104060, roughness: 0.25, metalness: 0.75
    }));
    shield.position.set(0.18, -0.45, 0.22);
    shield.rotation.y = Math.PI * 0.5;
    armL.add(shield);

    const armR = new THREE.Group();
    armR.position.set(-0.68, 0.46, 0);
    torso.add(armR);
    const armRMesh = new THREE.Mesh(this.geo.arm, bodyMat);
    armRMesh.position.y = -0.45;
    armR.add(armRMesh);

    const rifle = new THREE.Mesh(this.geo.rifle, new THREE.MeshStandardMaterial({ color: 0x1a1c20, metalness: 0.8, roughness: 0.3 }));
    rifle.position.set(0, -0.75, 0.45);
    rifle.rotation.x = Math.PI * 0.45;
    armR.add(rifle);

    const legL = new THREE.Group();
    legL.position.set(0.28, 0.82, 0);
    pivot.add(legL);
    const legLMesh = new THREE.Mesh(this.geo.leg, bodyMat);
    legLMesh.position.y = -0.46;
    legL.add(legLMesh);

    const legR = new THREE.Group();
    legR.position.set(-0.28, 0.82, 0);
    pivot.add(legR);
    const legRMesh = new THREE.Mesh(this.geo.leg, bodyMat);
    legRMesh.position.y = -0.46;
    legR.add(legRMesh);

    const cocoon = new THREE.Mesh(this.geo.cocoon, webMat);
    cocoon.position.y = 1.35;
    cocoon.scale.set(0.85, 1.35, 0.75);
    cocoon.visible = false;
    pivot.add(cocoon);

    // Overhead Counter/Warning Halo
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xff2233, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(this.geo.ring, ringMat);
    ring.position.y = 2.95;
    ring.visible = false;
    root.add(ring);

    return {
      root, pivot, torso, armor, head, visor,
      armL, armR, legL, legR, shield, rifle, cocoon, ring, ringMat,
      bodyMat, accentMat, skinMat,
      inUse: false, lastType: null,
    };
  }

  release(id) {
    const rig = this.assigned.get(id);
    if (rig) {
      rig.root.visible = false;
      rig.inUse = false;
      this.assigned.delete(id);
    }
  }

  releaseAll() {
    for (const rig of this.pool) {
      rig.root.visible = false;
      rig.inUse = false;
    }
    this.assigned.clear();
  }

  update(enemies, cam, dt) {
    const activeIds = new Set();
    const maxR2 = 185 * 185;

    for (const e of enemies) {
      const dx = e.x - cam.x, dz = e.z - cam.z;
      if (dx * dx + dz * dz > maxR2 && !e.isBoss) continue;
      activeIds.add(e.id);

      let rig = this.assigned.get(e.id);
      if (!rig) {
        rig = this.pool.find(r => !r.inUse);
        if (!rig) continue;
        rig.inUse = true;
        this.assigned.set(e.id, rig);
        rig.lastType = null;
      }

      if (rig.lastType !== e.type) {
        const def = ENEMY_CLASSES[e.type] || ENEMY_CLASSES.thug;
        rig.bodyMat.color.setHex(def.bodyCol);
        rig.accentMat.color.setHex(def.accentCol);
        rig.skinMat.color.setHex(def.skinCol);
        rig.shield.visible = (e.type === 'shield');
        rig.rifle.visible = (e.type === 'gunner' || e.type === 'boss_viper');
        rig.visor.visible = (e.type === 'agile' || e.type === 'boss_viper' || e.type === 'boss_ironclad');
        rig.visor.material.color.setHex(e.type === 'boss_ironclad' ? 0xff5a1f : (e.type === 'agile' ? 0xff2244 : 0x00e5ff));
        rig.lastType = e.type;
      }

      rig.root.visible = true;
      rig.root.position.set(e.x, e.y - 2.4 * e.scale, e.z);
      rig.root.scale.setScalar(e.scale * 1.15);
      rig.root.rotation.y = e.yaw;

      // Hit flash emissive
      const fl = e.flash;
      rig.bodyMat.emissive.setRGB(fl * 0.9, fl * 0.8, fl * 0.8);
      rig.accentMat.emissive.setRGB(fl * 0.9, fl * 0.4, fl * 0.4);

      // Web cocoon indicator
      rig.cocoon.visible = e.webbedT > 0 || e.webMeter > 0.6;
      if (rig.cocoon.visible) {
        const k = clamp(e.webMeter / e.webNeed, 0.35, 1.05);
        rig.cocoon.scale.set(0.85 * k, 1.35 * k, 0.75 * k);
      }

      // Telegraph Spider-Sense / Counter halo
      rig.ring.visible = !!e.telegraphVisible;
      if (rig.ring.visible) {
        rig.ringMat.color.setHex(e.telegraphKind === 'unblockable' ? 0xffaa00 : 0xff1e33);
        const pulse = 0.85 + 0.3 * Math.sin(performance.now() * 0.025);
        rig.ring.scale.setScalar(pulse);
        rig.ring.lookAt(cam.x, cam.y, cam.z);
      }

      // Procedural Limb Animations by FSM State
      const sw = Math.sin(e.phase);
      rig.pivot.rotation.set(0, 0, 0);
      rig.pivot.position.y = 0;
      rig.torso.rotation.set(0, 0, 0);
      rig.armL.rotation.set(0, 0, 0);
      rig.armR.rotation.set(0, 0, 0);
      rig.legL.rotation.set(0, 0, 0);
      rig.legR.rotation.set(0, 0, 0);

      if (e.state === 'defeated' || e.state === 'knocked_down') {
        rig.pivot.rotation.x = Math.PI * 0.48;
        rig.pivot.position.y = 0.45;
        rig.armL.rotation.z = -0.7;
        rig.armR.rotation.z = 0.7;
      } else if (e.state === 'stunned' || e.webbedT > 0) {
        rig.torso.rotation.x = -0.28;
        rig.armL.rotation.x = -0.8;
        rig.armR.rotation.x = -0.8;
      } else if (e.state === 'block') {
        rig.armL.rotation.x = -1.1;
        rig.armL.rotation.y = -0.6;
        rig.torso.rotation.y = -0.35;
      } else if (e.state === 'attack') {
        const k = 1 - clamp(e.windupT / Math.max(0.1, e.windupTotal), 0, 1);
        if (e.atkKind === 'shoot') {
          rig.armR.rotation.x = -1.55;
        } else if (e.atkKind === 'heavy' || e.atkKind === 'shockwave' || e.atkKind === 'charge') {
          rig.armL.rotation.x = -2.4 * k;
          rig.armR.rotation.x = -2.4 * k;
          rig.torso.rotation.x = -0.25 * k;
        } else if (e.atkKind === 'kick') {
          rig.legR.rotation.x = -1.4 * Math.sin(k * Math.PI);
          rig.torso.rotation.x = -0.2;
        } else {
          rig.armR.rotation.x = -1.9 * Math.sin(k * Math.PI);
          rig.torso.rotation.y = 0.4 * Math.sin(k * Math.PI);
        }
      } else if (e.state === 'chase' || e.state === 'approach' || e.state === 'patrol' || e.state === 'retreat') {
        rig.armL.rotation.x = sw * 0.6;
        rig.armR.rotation.x = e.type === 'gunner' ? -1.15 : -sw * 0.6;
        rig.legL.rotation.x = -sw * 0.65;
        rig.legR.rotation.x = sw * 0.65;
        rig.torso.rotation.x = e.state === 'chase' ? 0.18 : 0.05;
      } else {
        // Idle breathing
        const b = Math.sin(performance.now() * 0.003 + e.id) * 0.05;
        rig.armL.rotation.z = -0.15 + b;
        rig.armR.rotation.z = 0.15 - b;
      }
    }

    // Release out-of-range rigs
    for (const [id] of this.assigned) {
      if (!activeIds.has(id)) this.release(id);
    }
  }

  renderProjectiles(projectiles) {
    for (let i = 0; i < this.projMeshes.length; i++) {
      const m = this.projMeshes[i];
      if (i < projectiles.length) {
        const pr = projectiles[i];
        m.visible = true;
        m.position.set(pr.x, pr.y, pr.z);
        m.material.color.setHex(pr.color);
      } else {
        m.visible = false;
      }
    }
  }
}
