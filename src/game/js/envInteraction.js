/**
 * envInteraction.js
 * Interactive city props: throwable crates, explosive fuel barrels & electrical
 * junction boxes, breakable barriers, alley dumpsters, web-pull & throw physics,
 * and environmental wall-slam / barrel-detonation combat interactions.
 */

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class EnvironmentInteractionSystem {
  constructor(hooks = {}) {
    this.props = [];
    this.hooks = hooks; // { spawnParticle, onExplosion, onPropImpact, sfx }
    this.heldProp = null;
    this.yankTimer = 0;
  }

  setProps(propsList) {
    this.props = propsList || [];
    this.heldProp = null;
    this.yankTimer = 0;
  }

  /** Finds nearest throwable/interactive prop in front of player/camera. */
  findInteractableProp(player, cam, maxDist = 48) {
    const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
    let best = null, bestScore = 1e9;
    for (const p of this.props) {
      if (p.state !== 'idle' || !p.throwable) continue;
      const dx = p.x - player.x, dy = p.y - player.y, dz = p.z - player.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > maxDist || Math.abs(dy) > 22) continue;
      const h = Math.hypot(dx, dz) || 1;
      const dot = (dx * fx + dz * fz) / h;
      if (dot < -0.1) continue;
      const score = dist * (1.25 - dot * 0.4);
      if (score < bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }

  /** Web-yanks a nearby prop and hurls it at the best enemy target (or forward). */
  webThrowProp(player, cam, enemies) {
    const prop = this.heldProp || this.findInteractableProp(player, cam, 52);
    if (!prop) return null;

    // Pick best enemy near camera look or player
    const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
    let targetEnemy = null, bestD = 1e9;
    for (const e of enemies) {
      if (e.state === 'defeated' || e.state === 'down') continue;
      const dx = e.x - player.x, dy = e.y - player.y, dz = e.z - player.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > 85 || Math.abs(dy) > 26) continue;
      const h = Math.hypot(dx, dz) || 1;
      if ((dx * fx + dz * fz) / h < -0.25) continue;
      if (d < bestD) { bestD = d; targetEnemy = e; }
    }

    prop.state = 'thrown';
    prop.y = Math.max(prop.y, player.y + 0.5);
    let tx, ty, tz;
    if (targetEnemy) {
      tx = targetEnemy.x - prop.x;
      ty = (targetEnemy.y + 1.2) - prop.y;
      tz = targetEnemy.z - prop.z;
    } else {
      tx = fx * 45;
      ty = 3.0;
      tz = fz * 45;
    }
    const len = Math.hypot(tx, ty, tz) || 1;
    const throwSpd = 95;
    prop.vx = (tx / len) * throwSpd;
    prop.vy = (ty / len) * throwSpd + 6;
    prop.vz = (tz / len) * throwSpd;
    prop.throwTimer = 1.6;
    this.heldProp = null;

    if (this.hooks.sfx) this.hooks.sfx.playEnvThrow();
    return prop;
  }

  detonateProp(p, enemies) {
    if (p.state === 'broken') return;
    p.state = 'broken';
    p.respawnT = 32;

    const isExp = p.explosive;
    const radius = isExp ? 22 : 9;
    const dmg = isExp ? 95 : 40;

    if (this.hooks.spawnParticle) {
      const count = isExp ? 28 : 14;
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (isExp ? 16 : 8) + Math.random() * 18;
        const r = isExp ? 1.0 : 0.65;
        const g = isExp ? (0.35 + Math.random() * 0.5) : 0.48;
        const b = isExp ? 0.1 : 0.25;
        this.hooks.spawnParticle(
          p.x, p.y, p.z,
          Math.cos(ang) * spd, 4 + Math.random() * 16, Math.sin(ang) * spd,
          r, g, b, isExp ? 0.7 : 0.45, isExp ? 0.7 : 0.45, isExp ? 0.7 : 0.45,
          0.45 + Math.random() * 0.35, 'spark'
        );
      }
    }

    if (this.hooks.sfx) {
      if (isExp) this.hooks.sfx.playHeavyHit();
      else this.hooks.sfx.playObjectBreak();
    }

    if (this.hooks.onExplosion) {
      this.hooks.onExplosion(p, radius, dmg, isExp);
    }

    // Damage enemies in radius
    for (const e of enemies) {
      if (e.state === 'defeated' || e.state === 'down') continue;
      const dx = e.x - p.x, dy = e.y - p.y, dz = e.z - p.z;
      const d = Math.hypot(dx, dy, dz);
      if (d <= radius) {
        const falloff = 1.0 - (d / radius) * 0.45;
        if (this.hooks.onPropHitEnemy) {
          this.hooks.onPropHitEnemy(e, dmg * falloff, dx, dz, isExp);
        }
      }
    }
  }

  update(dt, player, enemies, nearBuildingsFn, onLandFn) {
    const px = player.x, pz = player.z;
    const simR2 = 240 * 240;

    for (const p of this.props) {
      if (p.flash > 0) p.flash = Math.max(0, p.flash - dt * 5);

      if (p.state === 'broken') {
        p.respawnT -= dt;
        if (p.respawnT <= 0) {
          // Only respawn if player isn't standing right on it
          const d2 = (p.x - px) ** 2 + (p.z - pz) ** 2;
          if (d2 > 36 * 36) {
            p.state = 'idle';
            p.hp = p.maxHp;
            p.y = p.baseY + p.h * 0.5;
            p.vx = p.vy = p.vz = 0;
            p.pitch = 0;
          }
        }
        continue;
      }

      const d2 = (p.x - px) ** 2 + (p.z - pz) ** 2;
      if (d2 > simR2 && p.state === 'idle') continue;

      if (p.state === 'thrown') {
        p.throwTimer -= dt;
        p.vy += -48 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.yaw += dt * 9.0;
        p.pitch += dt * 7.5;

        // Check enemy collision
        let impacted = false;
        for (const e of enemies) {
          if (e.state === 'defeated' || e.state === 'down') continue;
          const dist = Math.hypot(e.x - p.x, (e.y + 1.2) - p.y, e.z - p.z);
          if (dist < 4.2) {
            if (p.explosive || p.breakable) {
              this.detonateProp(p, enemies);
            } else if (this.hooks.onPropHitEnemy) {
              this.hooks.onPropHitEnemy(e, 75, p.vx, p.vz, false);
              p.vx *= -0.25; p.vz *= -0.25; p.vy = 8;
              p.state = 'falling';
            }
            impacted = true;
            break;
          }
        }
        if (impacted) continue;

        // Check ground/roof/building collision
        const surf = onLandFn(p.x, p.z) ? 0 : -2;
        if (p.y - p.h * 0.5 <= surf || p.throwTimer <= 0) {
          if (p.explosive || p.breakable) {
            this.detonateProp(p, enemies);
          } else {
            p.y = surf + p.h * 0.5;
            p.vx = p.vy = p.vz = 0;
            p.pitch = 0;
            p.state = 'idle';
          }
          continue;
        }
        for (const b of nearBuildingsFn(p.x, p.z, 6)) {
          if (p.y >= (b.minY || 0) && p.y <= b.h + p.h * 0.5 &&
              Math.abs(p.x - b.x) < b.w * 0.5 + 1.0 && Math.abs(p.z - b.z) < b.d * 0.5 + 1.0) {
            if (p.explosive || p.breakable) this.detonateProp(p, enemies);
            else { p.vx = p.vy = p.vz = 0; p.pitch = 0; p.state = 'idle'; }
            break;
          }
        }
      } else if (p.state === 'falling') {
        p.vy += -52 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const surf = onLandFn(p.x, p.z) ? 0 : -2;
        if (p.y - p.h * 0.5 <= surf) {
          p.y = surf + p.h * 0.5;
          p.vx = p.vy = p.vz = 0;
          p.pitch = 0;
          p.state = 'idle';
        }
      } else {
        // Idle prop: check if a knocked-back or airborne enemy slams into it!
        for (const e of enemies) {
          if (e.state === 'defeated' || e.state === 'down') continue;
          const spd = Math.hypot(e.vx, e.vy, e.vz);
          if (spd < 10) continue;
          if (Math.abs(e.x - p.x) < p.w * 0.5 + 1.6 &&
              Math.abs(e.z - p.z) < p.d * 0.5 + 1.6 &&
              Math.abs((e.y + 1.0) - p.y) < p.h * 0.5 + 1.8) {
            if (p.explosive || p.breakable) {
              this.detonateProp(p, enemies);
            } else {
              p.flash = 1.0;
              if (this.hooks.onPropHitEnemy) {
                this.hooks.onPropHitEnemy(e, 28, -e.vx, -e.vz, false);
              }
            }
            break;
          }
        }
      }
    }
  }

  /** Emits visible props into the shared batch buffer (zero extra draw calls). */
  emitBatch(cam, emitBoxFn) {
    const cull2 = 280 * 280;
    for (const p of this.props) {
      if (p.state === 'broken') continue;
      const dx = p.x - cam.x, dz = p.z - cam.z;
      if (dx * dx + dz * dz > cull2) continue;

      const f = p.flash * 0.6;
      if (p.type === 'barrel_explosive') {
        emitBoxFn(p.x, p.y, p.z, p.w * 0.5, p.h * 0.5, p.d * 0.5, p.yaw, 0.85 + f, 0.14 + f, 0.12 + f, p.pitch);
        emitBoxFn(p.x, p.y + 0.15, p.z, p.w * 0.52, 0.22, p.d * 0.52, p.yaw, 0.98, 0.82, 0.15, p.pitch);
      } else if (p.type === 'crate') {
        emitBoxFn(p.x, p.y, p.z, p.w * 0.5, p.h * 0.5, p.d * 0.5, p.yaw, 0.52 + f, 0.36 + f, 0.20 + f, p.pitch);
      } else if (p.type === 'junction_box') {
        emitBoxFn(p.x, p.y, p.z, p.w * 0.5, p.h * 0.5, p.d * 0.5, p.yaw, 0.22 + f, 0.32 + f, 0.45 + f, p.pitch);
        emitBoxFn(p.x, p.y + 0.5, p.z, p.w * 0.35, 0.25, p.d * 0.55, p.yaw, 1.4, 1.2, 0.2, p.pitch);
      } else if (p.type === 'barrier') {
        emitBoxFn(p.x, p.y, p.z, p.w * 0.5, p.h * 0.5, p.d * 0.5, p.yaw, 0.92 + f, 0.42 + f, 0.10 + f, p.pitch);
      } else if (p.type === 'dumpster') {
        emitBoxFn(p.x, p.y, p.z, p.w * 0.5, p.h * 0.5, p.d * 0.5, p.yaw, 0.12 + f, 0.34 + f, 0.20 + f, p.pitch);
      } else {
        emitBoxFn(p.x, p.y, p.z, p.w * 0.5, p.h * 0.5, p.d * 0.5, p.yaw, 0.42 + f, 0.44 + f, 0.48 + f, p.pitch);
      }
    }
  }
}
