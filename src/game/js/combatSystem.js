/**
 * combatSystem.js
 * Hybrid Spider-Man (aerial combos, web-shots, web-yanks, ground slam) +
 * Arkham-style (group counters, directional/perfect dodge, finishers) Combat System.
 */

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

export class PlayerCombatController {
  constructor(enemyMgr, envSys, hooks = {}) {
    this.enemyMgr = enemyMgr;
    this.envSys = envSys;
    this.hooks = hooks; // { sfx, spawnParticle, spark, rumble, addScore, onPerfectDodge, onCounter, onFinisher, onBanner }

    this.activeMove = null; // 'light1'|'light2'|'kick'|'launcher'|'air_punch'|'air_kick'|'ground_slam'|'dodge'|'perfect_dodge'|'counter'|'finisher'|'web_shot'|'web_yank'
    this.moveTimer = 0;
    this.moveDuration = 0;
    this.hitTriggered = false;
    this.comboStep = 0;
    this.comboResetT = 0;
    this.queuedAction = null;

    this.dodgeCd = 0;
    this.dodgeIFrames = 0;
    this.perfectDodgeT = 0;
    this.counterWindowT = 0;
    this.hitReactT = 0;
    this.groundSlamPending = false;
    this.timeScale = 1.0;
    this.slowMoT = 0;

    this.webShots = []; // active player web projectiles { x, y, z, vx, vy, vz, life, targetId }
    this.webVisualBeam = null; // { toX, toY, toZ, t } brief web-yank/shot beam
  }

  findBestTarget(player, cam, maxRange = 26, maxVert = 16) {
    const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
    let best = null, bestScore = 1e9;
    for (const e of this.enemyMgr.enemies) {
      if (e.state === 'defeated') continue;
      const dx = e.x - player.x, dy = e.y - player.y, dz = e.z - player.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > maxRange || Math.abs(dy) > maxVert) continue;
      const h = Math.hypot(dx, dz) || 1;
      const dot = (dx * fx + dz * fz) / h;
      if (dot < -0.25) continue;
      if (!this.enemyMgr.hasLineOfSight(player.x, player.y + 1, player.z, e.x, e.y + 1, e.z)) continue;
      const score = d * (1.25 - dot * 0.45) - (e.air ? 4 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  _startMove(name, dur, player) {
    this.activeMove = name;
    this.moveTimer = dur;
    this.moveDuration = dur;
    this.hitTriggered = false;
    player.combatMove = name;
    player.combatProgress = 0;
  }

  doLightAttack(player, cam, game) {
    if (player.wipe > 0) return;
    if (this.activeMove && this.moveTimer > 0.14 && !this.activeMove.startsWith('dodge')) {
      this.queuedAction = 'light';
      return;
    }

    const air = !player.onGround && !player.rope && !player.zip;
    this.comboResetT = 1.65;

    if (air) {
      this.comboStep = (this.comboStep + 1) % 2;
      const mv = this.comboStep === 0 ? 'air_punch' : 'air_kick';
      this._startMove(mv, 0.28, player);
    } else {
      this.comboStep = (this.comboStep + 1) % 3;
      const mv = this.comboStep === 1 ? 'light1' : (this.comboStep === 2 ? 'light2' : 'kick');
      this._startMove(mv, mv === 'kick' ? 0.34 : 0.26, player);
    }

    const target = this.findBestTarget(player, cam, 24, 16);
    if (target) {
      const dx = target.x - player.x, dz = target.z - player.z;
      const h = Math.hypot(dx, dz) || 1;
      player.yaw = Math.atan2(dx, dz);
      // Responsive close-in lunge
      const lunge = h > 5.5 ? Math.min(34, h * 2.4) : 10;
      player.vx = (dx / h) * lunge;
      player.vz = (dz / h) * lunge;
      if (air) {
        player.vy = Math.max(player.vy, 14);
        player.y = lerp(player.y, target.y + 0.5, 0.25);
      }
    }
    if (this.hooks.sfx) {
      if (this.activeMove === 'kick' || this.activeMove === 'air_kick') this.hooks.sfx.playKick();
      else this.hooks.sfx.playLightHit();
    }
  }

  doHeavyAttack(player, cam) {
    if (player.wipe > 0) return;
    if (this.activeMove && this.moveTimer > 0.16) {
      this.queuedAction = 'heavy';
      return;
    }

    const air = !player.onGround && !player.rope && !player.zip;
    if (air && player.y - (player.groundY || 0) > 8) {
      // Diving Ground Slam!
      this._startMove('ground_slam', 0.45, player);
      this.groundSlamPending = true;
      player.vy = -88;
      const target = this.findBestTarget(player, cam, 32, 32);
      if (target) {
        const dx = target.x - player.x, dz = target.z - player.z, h = Math.hypot(dx, dz) || 1;
        player.vx = (dx / h) * 32;
        player.vz = (dz / h) * 32;
      }
      if (this.hooks.sfx) this.hooks.sfx.playZip();
      return;
    }

    // Ground Launcher / Heavy Guard Break
    this._startMove('launcher', 0.38, player);
    const target = this.findBestTarget(player, cam, 24, 14);
    if (target) {
      const dx = target.x - player.x, dz = target.z - player.z, h = Math.hypot(dx, dz) || 1;
      player.yaw = Math.atan2(dx, dz);
      player.vx = (dx / h) * 20;
      player.vz = (dz / h) * 20;
    }
    if (this.hooks.sfx) this.hooks.sfx.playHeavyHit();
  }

  doDodge(player, input, cam) {
    if (player.wipe > 0 || this.dodgeCd > 0) return false;

    const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
    const rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
    let dx = fx * input.moveY + rx * input.moveX;
    let dz = fz * input.moveY + rz * input.moveX;
    const len = Math.hypot(dx, dz);
    if (len > 0.1) {
      dx /= len; dz /= len;
    } else {
      // Default backward/lateral evasive hop
      dx = -fx * 0.7 + rx * 0.7;
      dz = -fz * 0.7 + rz * 0.7;
    }

    // Check Perfect Dodge timing (imminent enemy windup or incoming projectile!)
    let isPerfect = false;
    for (const e of this.enemyMgr.enemies) {
      if (e.state === 'attack' && e.windupT > 0 && e.windupT <= 0.44) {
        const d = Math.hypot(e.x - player.x, e.y - player.y, e.z - player.z);
        if (d < 22) { isPerfect = true; break; }
      }
    }
    if (!isPerfect) {
      for (const pr of this.enemyMgr.projectiles) {
        if (Math.hypot(pr.x - player.x, pr.y - player.y, pr.z - player.z) < 16) {
          isPerfect = true; break;
        }
      }
    }

    this.dodgeCd = 0.52;
    this.dodgeIFrames = isPerfect ? 0.42 : 0.28;
    player.slideTime = 0.32;
    player.vx = dx * (isPerfect ? 64 : 52);
    player.vz = dz * (isPerfect ? 64 : 52);
    if (!player.onGround) player.vy = Math.max(player.vy, 10);
    player.yaw = Math.atan2(dx, dz);

    if (isPerfect) {
      this._startMove('perfect_dodge', 0.34, player);
      this.perfectDodgeT = 0.9;
      this.counterWindowT = 1.6;
      this.timeScale = 0.30;
      this.slowMoT = 0.55;
      if (this.hooks.sfx) this.hooks.sfx.playPerfectDodge();
      if (this.hooks.onPerfectDodge) this.hooks.onPerfectDodge();
    } else {
      this._startMove('dodge', 0.30, player);
      if (this.hooks.sfx) this.hooks.sfx.playDodge();
    }
    return true;
  }

  doCounterOrFinisher(player, cam, game) {
    if (player.wipe > 0) return false;

    // 1. Check Counter against telegraphing attacker or Perfect Dodge counter window
    const counterTarget = this.enemyMgr.findCounterableEnemy(player, 26) ||
      (this.counterWindowT > 0 ? this.findBestTarget(player, cam, 26, 16) : null);

    if (counterTarget) {
      this.counterWindowT = 0;
      this.timeScale = 1.0;
      this.slowMoT = 0;
      this._startMove('counter', 0.34, player);
      const dx = counterTarget.x - player.x, dz = counterTarget.z - player.z;
      const h = Math.hypot(dx, dz) || 1;
      player.yaw = Math.atan2(dx, dz);
      player.x = counterTarget.x - (dx / h) * 3.8;
      player.z = counterTarget.z - (dz / h) * 3.8;
      player.y = Math.max(player.y, counterTarget.y);
      player.vx = (dx / h) * 14;
      player.vz = (dz / h) * 14;

      const res = this.enemyMgr.damageEnemy(counterTarget, 56, (dx / h) * 26, 10, (dz / h) * 26, {
        heavy: true, bypassShield: true, unavoidable: true, stunDur: 1.4
      });
      this.hitTriggered = true;
      if (this.hooks.spark) this.hooks.spark(counterTarget.x, counterTarget.y + 1.5, counterTarget.z);
      if (this.hooks.sfx) this.hooks.sfx.playCounter();
      if (this.hooks.rumble) this.hooks.rumble(0.75, 0.4, 140);
      if (this.hooks.addScore) this.hooks.addScore(350, 0.8);
      if (this.hooks.onCounter) this.hooks.onCounter(counterTarget, res);
      cam.shake = Math.max(cam.shake, 0.42);
      return true;
    }

    // 2. Contextual Finisher (requires combo >= 3.0 or low-HP enemy)
    const finTarget = this.findBestTarget(player, cam, 24, 18);
    if (finTarget && (game.combo >= 2.8 || finTarget.hp <= 45 || finTarget.webbedT > 0)) {
      this._startMove('finisher', 0.46, player);
      const dx = finTarget.x - player.x, dz = finTarget.z - player.z;
      const h = Math.hypot(dx, dz) || 1;
      player.yaw = Math.atan2(dx, dz);
      player.x = finTarget.x - (dx / h) * 3.4;
      player.z = finTarget.z - (dz / h) * 3.4;
      player.y = finTarget.y + 0.8;
      player.vx = 0; player.vy = 14; player.vz = 0;

      const dmg = finTarget.isBoss ? 140 : (finTarget.type === 'brute' ? 150 : 999);
      const res = this.enemyMgr.damageEnemy(finTarget, dmg, (dx / h) * 34, 18, (dz / h) * 34, {
        heavy: true, bypassShield: true, unavoidable: true, knockdown: true
      });
      this.hitTriggered = true;
      cam.finisherTimer = 0.40;
      cam.shake = Math.max(cam.shake, 0.60);
      if (this.hooks.spark) this.hooks.spark(finTarget.x, finTarget.y + 1.8, finTarget.z);
      if (this.hooks.sfx) this.hooks.sfx.playHeavyHit();
      if (this.hooks.rumble) this.hooks.rumble(0.95, 0.65, 220);
      if (this.hooks.addScore) this.hooks.addScore(550, 0.5);
      if (this.hooks.onFinisher) this.hooks.onFinisher(finTarget, res);
      return true;
    }

    return false;
  }

  doWebShot(player, cam) {
    if (player.wipe > 0) return false;
    this._startMove('web_shot', 0.20, player);

    const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
    const target = this.findBestTarget(player, cam, 68, 28);
    let vx, vy, vz;
    if (target) {
      const dx = target.x - player.x, dy = (target.y + 1.2) - player.y, dz = target.z - player.z;
      const len = Math.hypot(dx, dy, dz) || 1;
      vx = (dx / len) * 145; vy = (dy / len) * 145; vz = (dz / len) * 145;
      player.yaw = Math.atan2(dx, dz);
    } else {
      vx = fx * 145; vy = Math.sin(cam.pitch) * 45; vz = fz * 145;
    }

    this.webShots.push({
      x: player.x, y: player.y + 1.2, z: player.z,
      vx, vy, vz, life: 0.7, targetId: target ? target.id : null,
    });
    if (this.hooks.sfx) this.hooks.sfx.playWebShot();
    return true;
  }

  doWebYankOrThrow(player, cam, game) {
    if (player.wipe > 0) return false;

    // 1. Check nearby interactive prop to web-pull & throw at enemies!
    const thrownProp = this.envSys ? this.envSys.webThrowProp(player, cam, this.enemyMgr.enemies) : null;
    if (thrownProp) {
      this._startMove('web_yank', 0.30, player);
      this.webVisualBeam = { toX: thrownProp.x, toY: thrownProp.y, toZ: thrownProp.z, t: 0.22 };
      if (this.hooks.addScore) this.hooks.addScore(180, 0.3);
      return true;
    }

    // 2. Otherwise Web-Yank targeted enemy (pulls enemy toward Spider-Man or pulls Spider-Man to airborne enemy!)
    const target = this.findBestTarget(player, cam, 58, 26);
    if (!target) return this.doWebShot(player, cam);

    this._startMove('web_yank', 0.30, player);
    const dx = target.x - player.x, dy = target.y - player.y, dz = target.z - player.z;
    const dist = Math.hypot(dx, dy, dz) || 1;
    player.yaw = Math.atan2(dx, dz);
    this.webVisualBeam = { toX: target.x, toY: target.y + 1.0, toZ: target.z, t: 0.24 };

    if (target.air || !player.onGround) {
      // Zip-Strike toward airborne enemy!
      player.vx = (dx / dist) * 78;
      player.vy = (dy / dist) * 78 + 12;
      player.vz = (dz / dist) * 78;
    } else {
      // Yank enemy toward Spider-Man + weaken shield guard!
      if (target.type === 'shield' && target.guardHp > 0) {
        target.guardHp = Math.max(0, target.guardHp - 55);
      }
      this.enemyMgr.applyWebHit(target, 1.3, { x: -dx / dist, z: -dz / dist });
    }
    if (this.hooks.sfx) this.hooks.sfx.playWebYank();
    if (this.hooks.addScore) this.hooks.addScore(120, 0.25);
    return true;
  }

  onPlayerHurt(dmg, attacker, unblockable, player, game) {
    if (this.dodgeIFrames > 0 || player.slideTime > 0) {
      return { evaded: true };
    }
    this.hitReactT = 0.28;
    this.activeMove = 'hit_react';
    this.moveTimer = 0.28;
    this.moveDuration = 0.28;
    return { evaded: false };
  }

  update(dt, player, cam, game) {
    if (this.dodgeCd > 0) this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    if (this.dodgeIFrames > 0) this.dodgeIFrames = Math.max(0, this.dodgeIFrames - dt);
    if (this.perfectDodgeT > 0) this.perfectDodgeT = Math.max(0, this.perfectDodgeT - dt);
    if (this.counterWindowT > 0) this.counterWindowT = Math.max(0, this.counterWindowT - dt);
    if (this.hitReactT > 0) this.hitReactT = Math.max(0, this.hitReactT - dt);
    if (this.webVisualBeam) {
      this.webVisualBeam.t -= dt;
      if (this.webVisualBeam.t <= 0) this.webVisualBeam = null;
    }

    if (this.slowMoT > 0) {
      this.slowMoT -= dt;
      if (this.slowMoT <= 0) this.timeScale = 1.0;
    } else {
      this.timeScale = 1.0;
    }

    if (this.comboResetT > 0) {
      this.comboResetT -= dt;
      if (this.comboResetT <= 0) this.comboStep = 0;
    }

    // Active Ground Slam landing check
    if (this.groundSlamPending && (player.onGround || player.y - (player.groundY || 0) <= 3.2)) {
      this.groundSlamPending = false;
      cam.shake = Math.max(cam.shake, 0.58);
      if (this.hooks.sfx) this.hooks.sfx.playBossShockwave();
      if (this.hooks.spawnParticle) {
        for (let i = 0; i < 20; i++) {
          const a = (i / 20) * Math.PI * 2;
          this.hooks.spawnParticle(player.x, player.y - 2.2, player.z,
            Math.cos(a) * 24, 3.5, Math.sin(a) * 24,
            0.55, 0.9, 1.0, 0.65, 0.4, 0.65, 0.36, 'spark');
        }
      }
      for (const e of this.enemyMgr.enemies) {
        if (e.state === 'defeated') continue;
        const dx = e.x - player.x, dy = e.y - player.y, dz = e.z - player.z;
        const d = Math.hypot(dx, dy, dz);
        if (d < 20 && Math.abs(dy) < 10) {
          const h = Math.hypot(dx, dz) || 1;
          this.enemyMgr.damageEnemy(e, 58, (dx / h) * 24, 24, (dz / h) * 24, {
            heavy: true, bypassShield: true, unavoidable: true,
          });
          if (this.hooks.addScore) this.hooks.addScore(180, 0.3);
        }
      }
    }

    // Active Attack Hit-Frame Evaluation
    if (this.activeMove) {
      this.moveTimer -= dt;
      const prog = 1 - clamp(this.moveTimer / Math.max(0.05, this.moveDuration), 0, 1);
      player.combatMove = this.activeMove;
      player.combatProgress = prog;

      if (!this.hitTriggered && prog >= 0.35 &&
          ['light1', 'light2', 'kick', 'launcher', 'air_punch', 'air_kick'].includes(this.activeMove)) {
        this.hitTriggered = true;
        this._resolveMeleeHit(player, cam, game);
      }

      if (this.moveTimer <= 0) {
        this.activeMove = null;
        player.combatMove = null;
        player.combatProgress = 0;
        if (this.queuedAction) {
          const q = this.queuedAction;
          this.queuedAction = null;
          if (q === 'light') this.doLightAttack(player, cam, game);
          else if (q === 'heavy') this.doHeavyAttack(player, cam);
        }
      }
    } else {
      player.combatMove = null;
      player.combatProgress = 0;
    }

    // Update Player Web-Shot Projectiles
    for (let i = this.webShots.length - 1; i >= 0; i--) {
      const ws = this.webShots[i];
      ws.life -= dt;
      ws.x += ws.vx * dt;
      ws.y += ws.vy * dt;
      ws.z += ws.vz * dt;

      if (ws.life <= 0) {
        this.webShots.splice(i, 1);
        continue;
      }

      // Check enemy hit
      let hit = false;
      for (const e of this.enemyMgr.enemies) {
        if (e.state === 'defeated') continue;
        if (Math.hypot(e.x - ws.x, (e.y + 1.0) - ws.y, e.z - ws.z) < e.radius + 2.2) {
          this.enemyMgr.applyWebHit(e, 1.05);
          if (this.hooks.spark) this.hooks.spark(ws.x, ws.y, ws.z);
          if (this.hooks.addScore) this.hooks.addScore(65, 0.15);
          hit = true;
          break;
        }
      }
      if (hit) {
        this.webShots.splice(i, 1);
        continue;
      }

      // Check explosive prop hit!
      if (this.envSys) {
        for (const p of this.envSys.props) {
          if (p.state === 'idle' && p.explosive && Math.hypot(p.x - ws.x, p.y - ws.y, p.z - ws.z) < 3.2) {
            this.envSys.detonateProp(p, this.enemyMgr.enemies);
            this.webShots.splice(i, 1);
            hit = true;
            break;
          }
        }
      }
    }
  }

  _resolveMeleeHit(player, cam, game) {
    const mv = this.activeMove;
    const isHeavy = mv === 'launcher' || mv === 'kick';
    const isAir = mv === 'air_punch' || mv === 'air_kick';
    const target = this.findBestTarget(player, cam, 16, 12);

    if (!target) {
      if (this.hooks.rumble) this.hooks.rumble(0.08, 0.06, 40);
      return;
    }

    const dx = target.x - player.x, dz = target.z - player.z, h = Math.hypot(dx, dz) || 1;
    const levelMult = 1 + (game.level ? (game.level - 1) * 0.08 : 0);
    const baseDmg = mv === 'launcher' ? 38 : (mv === 'kick' || mv === 'air_kick' ? 34 : 26);
    const dmg = Math.round(baseDmg * levelMult);

    let kx = (dx / h) * (mv === 'kick' ? 22 : 12);
    let kz = (dz / h) * (mv === 'kick' ? 22 : 12);
    let ky = 0;

    if (mv === 'launcher') {
      kx = (dx / h) * 10; kz = (dz / h) * 10; ky = 38;
      // Optional air follow-up pop for Spider-Man if holding jump/forward
    } else if (isAir) {
      kx = (dx / h) * 12; kz = (dz / h) * 12; ky = 22;
      player.vy = Math.max(player.vy, 16);
    }

    const res = this.enemyMgr.damageEnemy(target, dmg, kx, ky, kz, {
      heavy: isHeavy,
      bypassShield: isAir,
      knockdown: mv === 'kick' && Math.random() < 0.4,
    });

    if (res.hit) {
      if (this.hooks.spark) this.hooks.spark(target.x, target.y + 1.5, target.z);
      cam.shake = Math.max(cam.shake, isHeavy ? 0.38 : 0.24);
      if (this.hooks.rumble) this.hooks.rumble(isHeavy ? 0.7 : 0.45, 0.3, 100);
      if (this.hooks.addScore) this.hooks.addScore(isHeavy ? 180 : 120, isHeavy ? 0.45 : 0.35);
    } else if (res.blocked) {
      if (this.hooks.spark) this.hooks.spark(target.x, target.y + 1.4, target.z);
      if (this.hooks.onBanner) this.hooks.onBanner('🛡 SHIELDED — USE HEAVY (C), AIR ATTACK, OR WEB-YANK (G)');
    } else if (res.dodged) {
      if (this.hooks.onBanner) this.hooks.onBanner('⚡ AGILE DODGE — WEB-SHOT (G) OR COUNTER (V)!');
    }
  }

  emitBatchProjectiles(emitBoxFn) {
    for (const ws of this.webShots) {
      emitBoxFn(ws.x, ws.y, ws.z, 0.35, 0.35, 0.9, Math.atan2(ws.vx, ws.vz), 1.4, 1.5, 1.6, 0);
    }
  }
}
