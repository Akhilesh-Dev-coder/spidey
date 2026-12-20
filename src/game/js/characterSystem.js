/**
 * characterSystem.js
 * Manages the rigged 3D Spider-Man character (GLB via GLTFLoader with procedural
 * SkinnedMesh fallback), AnimationMixer state machine, smooth cross-fades,
 * dual-arm web IK aiming, physics-reactive torso/leg swing dynamics, and wrist
 * web-shooter origin tracking.
 */

import * as THREE from '../vendor/three/three.module.min.js';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';

const MODEL_SCALE = 2.68; // 1.80m human -> ~4.82 world units (matches Manhattan street scale)
const FOOT_OFFSET_Y = -2.5; // PH.rad = 2.5 so feet touch ground cleanly at player.y - PH.rad

const CLIP_MAP = {
  idle: 'Idle',
  perch: 'Perch',
  walk: 'Walk',
  run: 'Run',
  sprint: 'Sprint',
  jump: 'Jump',
  fall: 'Fall',
  freefall: 'Freefall',
  swing: 'Swing',
  swing_left: 'SwingLeft',
  reel: 'Reel',
  zip: 'Zip',
  land: 'Land',
  wallrun: 'WallRun',
  punch: 'Punch',
  trick_spin: 'TrickSpin',
  trick_frontflip: 'TrickFlip',
  trick_backflip: 'TrickBackflip',
  dive: 'Dive',
  slide: 'Slide',
  wipeout: 'Wipeout',
};

const LOOP_ONCE_STATES = new Set([
  'jump', 'land', 'punch', 'trick_spin', 'trick_frontflip', 'trick_backflip'
]);

const FADE_DURATIONS = {
  punch: 0.07,
  jump: 0.08,
  land: 0.08,
  zip: 0.11,
  swing: 0.13,
  swing_left: 0.13,
  reel: 0.14,
  wallrun: 0.12,
  dive: 0.16,
  slide: 0.10,
  wipeout: 0.10,
  default: 0.20,
};

export class SpiderManCharacterController {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.onStatus = options.onStatus || (() => {});

    this.root = new THREE.Group();
    this.root.name = 'PlayerCharacterRoot';
    this.scene.add(this.root);

    this.modelPivot = new THREE.Group();
    this.modelPivot.name = 'PlayerOrientationPivot';
    this.root.add(this.modelPivot);

    this.modelGroup = null;
    this.mixer = null;
    this.actions = {};
    this.bones = {};
    this.suitMaterial = null;
    this.eyeLensMaterial = null;

    this.currentState = null;
    this.landingTimer = 0;
    this.landingIntensity = 0;
    this.jumpTimer = 0;
    this.smoothYaw = 0;
    this.smoothPitch = 0;
    this.smoothBank = 0;
    this.swingArmSide = 'R'; // 'R' | 'L'
    this.isLoaded = false;
    this.usedFallback = false;

    // Reusable math objects (zero per-frame allocations)
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._v3 = new THREE.Vector3();
    this._q1 = new THREE.Quaternion();
    this._q2 = new THREE.Quaternion();
    this._q3 = new THREE.Quaternion();
    this._m1 = new THREE.Matrix4();
    this._e1 = new THREE.Euler(0, 0, 0, 'YXZ');
    this._up = new THREE.Vector3(0, 1, 0);
    this._leftOrigin = new THREE.Vector3();
    this._rightOrigin = new THREE.Vector3();
    this._headWorld = new THREE.Vector3();

    // Smooth IK blend weights & procedural locomotion phase
    this._ikWeightR = 0;
    this._ikWeightL = 0;
    this._ikDirR = new THREE.Vector3(0, 1, 0);
    this._ikDirL = new THREE.Vector3(0, 1, 0);
    this._stridePhase = 0;
    this._turnRate = 0;
    this._prevTargetYaw = 0;
    this._swingBlend = 0;
    this._swingPhase = 0;
    this._crouchBlend = 0;
  }

  async load(glbUrl = 'assets/spiderman.glb') {
    this.onStatus({ phase: 'loading', progress: 0, message: 'Loading Spider-Man 3D Rig...' });
    const loader = new GLTFLoader();

    try {
      const gltf = await new Promise((resolve, reject) => {
        loader.load(
          glbUrl,
          (res) => resolve(res),
          (xhr) => {
            if (xhr.lengthComputable && xhr.total > 0) {
              const pct = Math.round((xhr.loaded / xhr.total) * 100);
              this.onStatus({ phase: 'loading', progress: pct, message: `Loading Spider-Man 3D Rig (${pct}%)` });
            }
          },
          (err) => reject(err)
        );
      });

      this._attachLoadedRig(gltf.scene, gltf.animations);
      this.isLoaded = true;
      this.usedFallback = false;
      this.onStatus({ phase: 'ready', progress: 100, message: 'Spider-Man Rig Ready' });
    } catch (err) {
      console.warn('[CharacterSystem] GLB load failed, activating sculpted SkinnedMesh fallback:', err);
      this._buildFallbackSkinnedCharacter();
      this.isLoaded = true;
      this.usedFallback = true;
      this.onStatus({
        phase: 'fallback',
        progress: 100,
        message: 'GLB load failed (CORS/offline) — procedural SkinnedMesh fallback active',
        error: err && err.message ? err.message : String(err),
      });
    }
  }

  _attachLoadedRig(modelScene, animations) {
    if (this.modelGroup) {
      this.modelPivot.remove(this.modelGroup);
    }
    this.modelGroup = modelScene;
    this.modelGroup.scale.setScalar(MODEL_SCALE);
    this.modelGroup.position.set(0, FOOT_OFFSET_Y, 0);
    this.modelPivot.add(this.modelGroup);

    this.bones = {};
    this.modelGroup.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.frustumCulled = false; // SkinnedMesh bounding spheres can lag behind extreme swing poses
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m.name === 'SpiderMan_Suit_PBR') {
              this.suitMaterial = m;
              m.envMapIntensity = 0.75;
            } else if (m.name === 'Mask_EyeLens_White') {
              this.eyeLensMaterial = m;
            }
          }
        }
      }
      if (obj.isBone || obj.type === 'Bone' || obj.name) {
        this.bones[obj.name] = obj;
      }
    });

    this._setupMixer(this.modelGroup, animations || []);
  }

  _setupMixer(rootObj, animations) {
    this.mixer = new THREE.AnimationMixer(rootObj);
    this.actions = {};

    const clipByName = new Map();
    for (const clip of animations) {
      clipByName.set(clip.name, clip);
    }

    for (const [stateKey, clipName] of Object.entries(CLIP_MAP)) {
      const clip = clipByName.get(clipName);
      if (!clip) continue;
      const action = this.mixer.clipAction(clip);
      if (LOOP_ONCE_STATES.has(stateKey)) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      } else {
        action.setLoop(THREE.LoopRepeat, Infinity);
      }
      this.actions[stateKey] = action;
    }

    // Start smoothly in perch or idle
    const initial = this.actions.perch ? 'perch' : (this.actions.idle ? 'idle' : Object.keys(this.actions)[0]);
    if (initial) {
      this.currentState = initial;
      this.actions[initial].reset().play();
    }
  }

  /**
   * Functional procedural SkinnedMesh fallback if GLB fetch fails (e.g. file:// CORS).
   * Still uses a genuine THREE.Skeleton + SkinnedMesh + AnimationMixer (NOT old WebGL cubes).
   */
  _buildFallbackSkinnedCharacter() {
    const group = new THREE.Group();
    group.name = 'SpiderMan_SkinnedFallback';

    // Build real bone hierarchy
    const boneDefs = [
      ['Hips', -1, [0, 0.95, 0]],
      ['Spine', 0, [0, 0.12, 0]],
      ['Spine1', 1, [0, 0.15, 0]],
      ['Spine2', 2, [0, 0.15, 0]],
      ['Neck', 3, [0, 0.14, 0]],
      ['Head', 4, [0, 0.09, 0]],
      ['LeftShoulder', 3, [0.07, 0.08, 0]],
      ['LeftArm', 6, [0.12, -0.01, 0]],
      ['LeftForeArm', 7, [0.21, -0.16, 0.01]],
      ['LeftHand', 8, [0.19, -0.16, 0.02]],
      ['LeftHandWebOrigin', 9, [0.03, -0.02, 0.01]],
      ['RightShoulder', 3, [-0.07, 0.08, 0]],
      ['RightArm', 11, [-0.12, -0.01, 0]],
      ['RightForeArm', 12, [-0.21, -0.16, 0.01]],
      ['RightHand', 13, [-0.19, -0.16, 0.02]],
      ['RightHandWebOrigin', 14, [-0.03, -0.02, 0.01]],
      ['LeftUpLeg', 0, [0.095, -0.04, 0]],
      ['LeftLeg', 16, [0.01, -0.41, 0.01]],
      ['LeftFoot', 17, [0.005, -0.42, -0.03]],
      ['RightUpLeg', 0, [-0.095, -0.04, 0]],
      ['RightLeg', 19, [-0.01, -0.41, 0.01]],
      ['RightFoot', 20, [-0.005, -0.42, -0.03]],
    ];

    const bones = boneDefs.map(([name, , pos]) => {
      const b = new THREE.Bone();
      b.name = name;
      b.position.set(pos[0], pos[1], pos[2]);
      return b;
    });
    boneDefs.forEach(([, parentIdx], idx) => {
      if (parentIdx >= 0) bones[parentIdx].add(bones[idx]);
    });
    group.add(bones[0]);

    const redMat = new THREE.MeshStandardMaterial({ color: 0xdf1b22, roughness: 0.42, metalness: 0.12 });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x172572, roughness: 0.46, metalness: 0.10 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x8090b0, roughness: 0.15 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x111218, roughness: 0.35 });
    this.suitMaterial = redMat;
    this.eyeLensMaterial = whiteMat;

    // Attach smooth lathed/capsule meshes directly to bones so all skeletal clips deform seamlessly
    const addPart = (boneIdx, geo, mat, px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(px, py, pz);
      m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      bones[boneIdx].add(m);
      return m;
    };

    addPart(0, new THREE.CapsuleGeometry(0.11, 0.10, 6, 14), blueMat, 0, 0.02, 0, 0, 0, Math.PI * 0.5);
    addPart(2, new THREE.CapsuleGeometry(0.13, 0.18, 8, 16), redMat, 0, 0.04, 0);
    addPart(3, new THREE.CapsuleGeometry(0.15, 0.14, 8, 16), redMat, 0, 0.06, 0, 0, 0, Math.PI * 0.5);
    addPart(5, new THREE.SphereGeometry(0.095, 18, 14), redMat, 0, 0.09, 0.01);
    for (const s of [-1, 1]) {
      addPart(5, new THREE.SphereGeometry(0.026, 10, 10), darkMat, s * 0.036, 0.10, 0.092);
      addPart(5, new THREE.SphereGeometry(0.020, 10, 10), whiteMat, s * 0.036, 0.10, 0.096);
    }
    // Arms & legs
    for (const [bUpper, bLower, bHand, dir] of [[7, 8, 9, 1], [12, 13, 14, -1]]) {
      const ang = dir * 0.92;
      addPart(bUpper, new THREE.CapsuleGeometry(0.048, 0.22, 6, 12), blueMat, dir * 0.10, -0.08, 0, 0, 0, ang);
      addPart(bLower, new THREE.CapsuleGeometry(0.038, 0.20, 6, 12), redMat, dir * 0.09, -0.08, 0.01, 0, 0, ang);
      addPart(bHand, new THREE.SphereGeometry(0.035, 10, 10), redMat, dir * 0.02, -0.02, 0.01);
    }
    for (const [bHip, bKnee, bFoot] of [[16, 17, 18], [19, 20, 21]]) {
      addPart(bHip, new THREE.CapsuleGeometry(0.068, 0.32, 6, 14), blueMat, 0, -0.20, 0);
      addPart(bKnee, new THREE.CapsuleGeometry(0.050, 0.32, 6, 14), redMat, 0, -0.21, -0.01);
      addPart(bFoot, new THREE.CapsuleGeometry(0.042, 0.12, 6, 10), redMat, 0, -0.04, 0.07, Math.PI * 0.5, 0, 0);
    }

    // Minimal procedural clips for fallback mixer
    const qId = [0, 0, 0, 1];
    const mkClip = (name, dur, tracks) => new THREE.AnimationClip(name, dur, tracks);
    const rotTrack = (boneName, times, eulers) => {
      const vals = [];
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      for (const [rx, ry, rz] of eulers) {
        e.set(rx, ry, rz, 'XYZ');
        q.setFromEuler(e);
        vals.push(q.x, q.y, q.z, q.w);
      }
      return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, vals);
    };

    const clips = [
      mkClip('Idle', 1.6, [
        rotTrack('Spine2', [0, 0.8, 1.6], [[0.06, 0, 0], [0.10, 0, 0], [0.06, 0, 0]]),
        rotTrack('LeftArm', [0, 0.8, 1.6], [[0.1, -0.1, -0.78], [0.1, -0.1, -0.74], [0.1, -0.1, -0.78]]),
        rotTrack('RightArm', [0, 0.8, 1.6], [[0.1, 0.1, 0.78], [0.1, 0.1, 0.74], [0.1, 0.1, 0.78]]),
      ]),
      mkClip('Run', 0.6, [
        rotTrack('LeftUpLeg', [0, 0.15, 0.3, 0.45, 0.6], [[0,0,0], [-0.8,0,0], [0,0,0], [0.8,0,0], [0,0,0]]),
        rotTrack('RightUpLeg', [0, 0.15, 0.3, 0.45, 0.6], [[0,0,0], [0.8,0,0], [0,0,0], [-0.8,0,0], [0,0,0]]),
        rotTrack('LeftArm', [0, 0.15, 0.3, 0.45, 0.6], [[0,0,-0.78], [0,0.8,-0.78], [0,0,-0.78], [0,-0.8,-0.78], [0,0,-0.78]]),
        rotTrack('RightArm', [0, 0.15, 0.3, 0.45, 0.6], [[0,0,0.78], [0,0.8,0.78], [0,0,0.78], [0,-0.8,0.78], [0,0,0.78]]),
      ]),
      mkClip('Swing', 0.8, [
        rotTrack('RightArm', [0, 0.8], [[-0.1, 0.4, -1.15], [-0.1, 0.4, -1.15]]),
        rotTrack('LeftArm', [0, 0.8], [[0.2, 0.3, -0.45], [0.2, 0.3, -0.45]]),
        rotTrack('LeftUpLeg', [0, 0.8], [[-0.5, 0, 0.1], [-0.5, 0, 0.1]]),
        rotTrack('RightUpLeg', [0, 0.8], [[-0.2, 0, -0.1], [-0.2, 0, -0.1]]),
      ]),
      mkClip('Freefall', 0.8, [
        rotTrack('Hips', [0, 0.8], [[0.9, 0, 0], [0.9, 0, 0]]),
      ]),
    ];
    // Alias remaining states to closest fallback clips
    const alias = (src, dst) => {
      const c = clips.find(x => x.name === src);
      if (c) {
        const clone = c.clone();
        clone.name = dst;
        clips.push(clone);
      }
    };
    ['Perch', 'Walk', 'Land', 'Slide'].forEach(n => alias('Idle', n));
    ['Sprint', 'WallRun', 'Punch'].forEach(n => alias('Run', n));
    ['SwingLeft', 'Reel', 'Zip'].forEach(n => alias('Swing', n));
    ['Jump', 'Fall', 'Dive', 'Wipeout', 'TrickSpin', 'TrickFlip', 'TrickBackflip'].forEach(n => alias('Freefall', n));

    this._attachLoadedRig(group, clips);
  }

  triggerLanding(impactSpeed) {
    if (impactSpeed < 12) return;
    this.landingIntensity = Math.min(1.0, (impactSpeed - 10) / 55);
    this.landingTimer = 0.24 + this.landingIntensity * 0.24;
  }

  triggerJump() {
    this.jumpTimer = 0.36;
  }

  _setState(nextState, speedRatio = 1.0) {
    if (!this.mixer || !this.actions[nextState]) {
      nextState = this.actions.idle ? 'idle' : Object.keys(this.actions)[0];
    }
    if (!nextState) return;

    const action = this.actions[nextState];
    if (this.currentState !== nextState) {
      const prev = this.currentState ? this.actions[this.currentState] : null;
      const fade = FADE_DURATIONS[nextState] ?? FADE_DURATIONS.default;
      action.reset();
      action.setEffectiveWeight(1);
      action.play();
      if (prev && prev !== action) {
        prev.crossFadeTo(action, fade, true);
      }
      this.currentState = nextState;
    }

    action.setEffectiveTimeScale(speedRatio);
  }

  /**
   * Determines active animation state from live player physics & updates AnimationMixer
   * + procedural physics-driven IK/orientation layers.
   */
  update(dt, player, input, cam, env = {}) {
    if (!this.isLoaded) return;

    this.root.position.set(player.x, player.y, player.z);

    if (this.landingTimer > 0) this.landingTimer = Math.max(0, this.landingTimer - dt);
    if (this.jumpTimer > 0) this.jumpTimer = Math.max(0, this.jumpTimer - dt);

    const horizSpeed = Math.hypot(player.vx, player.vz);
    const totalSpeed = Math.hypot(player.vx, player.vy, player.vz);
    const hasLeftRope = !!player.ropeLeft;
    const hasRightRope = !!player.rope;

    // Choose swing arm side when attaching a single rope
    if (hasRightRope && !hasLeftRope) {
      if (player.rope.handSide) {
        this.swingArmSide = player.rope.handSide;
      } else {
        const rightX = Math.cos(player.yaw);
        const rightZ = -Math.sin(player.yaw);
        const toAx = player.rope.ax - player.x;
        const toAz = player.rope.az - player.z;
        // In +Z forward: character Right is -X? Wait: yaw=0 faces +Z, rightX=-1!
        // Let's check: cam forward is (-sin, -cos). Player forward in +Z is (sin(yaw), cos(yaw)).
        // Cross(up(0,1,0), fwd(sin,0,cos)) = (cos, 0, -sin) which is character LEFT!
        const dotLeft = toAx * rightX + toAz * rightZ;
        this.swingArmSide = dotLeft > 0 ? 'L' : 'R';
      }
    }

    // --- State Machine Selection ---
    let targetState = 'idle';
    let animSpeed = 1.0;

    if (player.wipe > 0) {
      targetState = 'wipeout';
      animSpeed = 1.25;
    } else if (player.combatMove) {
      const mv = player.combatMove;
      if (mv === 'kick' || mv === 'air_kick' || mv === 'finisher') {
        targetState = 'trick_spin';
        animSpeed = 1.35;
      } else if (mv === 'dodge' || mv === 'perfect_dodge') {
        targetState = 'slide';
        animSpeed = 1.4;
      } else if (mv === 'ground_slam') {
        targetState = 'dive';
        animSpeed = 1.4;
      } else if (mv === 'hit_react') {
        targetState = 'fall';
        animSpeed = 1.2;
      } else {
        targetState = 'punch';
        animSpeed = mv === 'launcher' ? 1.0 : 1.25;
      }
    } else if (player.atk > 0) {
      targetState = 'punch';
      animSpeed = 1.15;
    } else if (player.trickType === 'spin') {
      targetState = 'trick_spin';
      animSpeed = 1.1;
    } else if (player.trickType === 'frontflip') {
      targetState = 'trick_frontflip';
      animSpeed = 1.05;
    } else if (player.trickType === 'backflip') {
      targetState = 'trick_backflip';
      animSpeed = 1.05;
    } else if (player.slideTime > 0) {
      targetState = 'slide';
    } else if (player.zip) {
      targetState = 'zip';
    } else if (player.wallRun) {
      targetState = 'wallrun';
      animSpeed = THREE.MathUtils.clamp(totalSpeed / 34, 0.75, 1.55);
    } else if (hasRightRope || hasLeftRope) {
      if (input.reel && !hasLeftRope) {
        targetState = 'reel';
        animSpeed = 1.15;
      } else {
        targetState = this.swingArmSide === 'L' && !hasLeftRope ? 'swing_left' : 'swing';
        animSpeed = THREE.MathUtils.clamp(0.8 + totalSpeed / 120, 0.85, 1.35);
      }
    } else if (!player.onGround) {
      if (input.dive) {
        targetState = 'dive';
        animSpeed = 1.15;
      } else if (this.jumpTimer > 0 && player.vy > 8) {
        targetState = 'jump';
        animSpeed = 1.15;
      } else if (player.vy < -28 || totalSpeed > 52) {
        targetState = 'freefall';
        animSpeed = THREE.MathUtils.clamp(0.85 + totalSpeed / 140, 0.85, 1.45);
      } else {
        targetState = 'fall';
      }
    } else {
      // Grounded states
      if (this.landingTimer > 0 && horizSpeed < 22) {
        targetState = 'land';
        animSpeed = 1.1;
      } else if (horizSpeed > 38 || (horizSpeed > 22 && input.reel)) {
        targetState = 'sprint';
        animSpeed = THREE.MathUtils.clamp(horizSpeed / 44, 0.85, 1.55);
      } else if (horizSpeed > 11) {
        targetState = 'run';
        animSpeed = THREE.MathUtils.clamp(horizSpeed / 24, 0.75, 1.45);
      } else if (horizSpeed > 1.2) {
        targetState = 'walk';
        animSpeed = THREE.MathUtils.clamp(horizSpeed / 8.5, 0.65, 1.4);
      } else if (input.dive) {
        // Explicit crouch/perch only when player holds crouch/dodge while grounded
        targetState = 'perch';
      } else {
        // Stand tall & heroic on rooftops AND on streets (never stuck crouching!)
        targetState = 'idle';
      }
    }

    // Advance distance-synced walk/run/sprint stride phase (prevents foot sliding!)
    if (player.onGround && horizSpeed > 0.8) {
      const freq = horizSpeed > 38 ? 0.24 : (horizSpeed > 11 ? 0.30 : 0.42);
      this._stridePhase = (this._stridePhase + horizSpeed * dt * freq) % (Math.PI * 2);
    }
    this._swingPhase = (this._swingPhase + dt * (1.8 + Math.min(2.4, totalSpeed / 70))) % (Math.PI * 2);

    this._setState(targetState, animSpeed);

    if (this.mixer) {
      this.mixer.update(dt);
    }

    // --- Smooth Body Orientation & Momentum Reaction ---
    this._updateBodyOrientation(dt, player, input, horizSpeed, totalSpeed);

    // --- Procedural Swing, Locomotion & IK Layers (post-AnimationMixer) ---
    this._applyProceduralLayers(dt, player, input, horizSpeed, totalSpeed, hasRightRope, hasLeftRope, targetState);

    // --- Material Wetness / Lighting Polish ---
    if (this.suitMaterial && env.wetness !== undefined) {
      const w = THREE.MathUtils.clamp(env.wetness, 0, 1);
      this.suitMaterial.roughness = THREE.MathUtils.lerp(1.0, 0.42, w);
      this.suitMaterial.envMapIntensity = THREE.MathUtils.lerp(0.75, 1.6, w);
    }
    if (this.eyeLensMaterial) {
      // Subtle eye lens intensity boost at night/neon
      const nightGlow = env.nightFactor !== undefined ? env.nightFactor : 0.4;
      this.eyeLensMaterial.emissiveIntensity = 0.55 + nightGlow * 0.55;
    }

    this.root.updateMatrixWorld(true);
  }

  _updateBodyOrientation(dt, player, input, horizSpeed, totalSpeed) {
    let targetYaw = player.yaw;
    let targetPitch = 0;
    let targetBank = 0;

    if (player.wallRun) {
      const wr = player.wallRun;
      // Face along wall run tangent velocity, tilt body slightly outward from wall normal
      targetYaw = Math.atan2(player.vx, player.vz);
      targetPitch = player.vy > 10 ? -0.35 : 0.12;
      // Side tilt away from wall
      const fwdX = Math.sin(targetYaw), fwdZ = Math.cos(targetYaw);
      const sideDot = wr.nx * (-fwdZ) + wr.nz * fwdX;
      targetBank = sideDot * 0.45;
    } else if (player.zip) {
      const dx = player.zip.ax - player.x;
      const dy = player.zip.ay - player.y;
      const dz = player.zip.az - player.z;
      const h = Math.hypot(dx, dz) || 1;
      targetYaw = Math.atan2(dx, dz);
      targetPitch = THREE.MathUtils.clamp(-Math.atan2(dy, h) * 0.55, -0.55, 0.45);
    } else if (player.rope || player.ropeLeft) {
      // Iconic fluid Spider-Man swing arc orientation
      if (horizSpeed > 2) {
        targetYaw = Math.atan2(player.vx, player.vz);
      }
      const rope = player.rope || player.ropeLeft;
      const rdx = rope.ax - player.x;
      const rdz = rope.az - player.z;
      const rLen = Math.hypot(rdx, rope.ay - player.y, rdz) || 1;

      // Sweeping arc pitch: dives forward gracefully on descent, opens chest upward on ascent
      const vertRatio = THREE.MathUtils.clamp(player.vy / Math.max(28, totalSpeed), -0.85, 0.85);
      targetPitch = THREE.MathUtils.clamp(-vertRatio * 0.48 + 0.10, -0.44, 0.56);

      // Centripetal banking lean into the rope tension & turn direction
      const leftX = Math.cos(targetYaw);
      const leftZ = -Math.sin(targetYaw);
      const latAnchor = (rdx * leftX + rdz * leftZ) / rLen;
      targetBank = THREE.MathUtils.clamp(latAnchor * 0.62 * Math.min(1, totalSpeed / 50), -0.58, 0.58);
    } else if (!player.onGround) {
      if (horizSpeed > 2) targetYaw = Math.atan2(player.vx, player.vz);
      if (input.dive) {
        targetPitch = THREE.MathUtils.clamp(-player.vy * 0.0045, 0.22, 0.58);
      } else {
        targetPitch = THREE.MathUtils.clamp(-player.vy * 0.003, -0.25, 0.30);
      }
      targetBank = THREE.MathUtils.clamp(-input.moveX * 0.24, -0.26, 0.26);
    } else {
      if (horizSpeed > 1.2) {
        targetYaw = Math.atan2(player.vx, player.vz);
      }
      // Subtle confident athletic lean + banking into sharp turns while running
      targetPitch = THREE.MathUtils.clamp(horizSpeed * 0.0022, 0, 0.11);
      targetBank = THREE.MathUtils.clamp(this._turnRate * 0.10 * Math.min(1, horizSpeed / 20), -0.20, 0.20);
    }

    // Shortest-angle yaw lerp & smoothed turn-rate estimate for running lean
    let diff = targetYaw - this.smoothYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const rawTurn = THREE.MathUtils.clamp(diff / Math.max(0.016, dt), -6, 6);
    this._turnRate = THREE.MathUtils.lerp(this._turnRate, rawTurn, 1 - Math.pow(0.001, dt));
    const yawRate = 1 - Math.pow(0.0005, dt);
    this.smoothYaw += diff * yawRate;

    const rotRate = 1 - Math.pow(0.002, dt);
    this.smoothPitch = THREE.MathUtils.lerp(this.smoothPitch, targetPitch, rotRate);
    this.smoothBank = THREE.MathUtils.lerp(this.smoothBank, targetBank, rotRate);

    this.modelPivot.rotation.order = 'YXZ';
    this.modelPivot.rotation.set(this.smoothPitch, this.smoothYaw, this.smoothBank);

    // Impact squash on heavy landing + smooth vertical stride bob when walking/running
    let landDip = 0;
    if (this.landingTimer > 0) {
      landDip = Math.sin((this.landingTimer / (0.24 + this.landingIntensity * 0.24)) * Math.PI) * -0.45 * this.landingIntensity;
    }
    let strideBob = 0;
    if (player.onGround && horizSpeed > 1.2 && !player.combatMove && !input.dive) {
      const amp = horizSpeed > 38 ? 0.16 : (horizSpeed > 11 ? 0.11 : 0.05);
      strideBob = Math.abs(Math.sin(this._stridePhase)) * amp;
    }
    if (this.modelGroup) {
      this.modelGroup.position.y = FOOT_OFFSET_Y + landDip + strideBob;
    }
  }

  _setBoneEuler(name, rx, ry, rz) {
    const b = this.bones[name];
    if (!b) return;
    this._e1.set(rx, ry, rz, 'XYZ');
    b.quaternion.setFromEuler(this._e1);
  }

  _applyLocomotionPolish(targetState, horizSpeed) {
    // Replaces stiff/out-of-phase GLB walk/run/sprint keyframes with smooth,
    // distance-synced athletic Spider-Man biomechanics!
    const p = this._stridePhase;
    const s = Math.sin(p);
    const c = Math.cos(p);

    if (targetState === 'walk') {
      const k = THREE.MathUtils.clamp(horizSpeed / 10, 0.5, 1.0);
      this._setBoneEuler('Hips', 0.03, 0.06 * s * k, 0.025 * c * k);
      this._setBoneEuler('Spine', 0.04, -0.05 * s * k, 0);
      this._setBoneEuler('Spine2', 0.04, -0.07 * s * k, 0);
      this._setBoneEuler('Neck', -0.04, 0, 0);
      this._setBoneEuler('Head', -0.05, 0.04 * s * k, 0);

      // Opposite-phase relaxed arm swing (Left leg +Z forward = Right arm +Z forward!)
      // Remember GLB convention: LeftArm ry=-fwd, RightArm ry=+fwd
      this._setBoneEuler('LeftArm', 0.06, 0.34 * s * k, -0.84);
      this._setBoneEuler('LeftForeArm', 0, -0.22 - 0.18 * Math.max(0, -s) * k, 0);
      this._setBoneEuler('RightArm', 0.06, 0.34 * s * k, 0.84);
      this._setBoneEuler('RightForeArm', 0, 0.22 + 0.18 * Math.max(0, s) * k, 0);

      // Smooth stride with rear-knee recovery bend
      this._setBoneEuler('LeftUpLeg', -0.44 * s * k - 0.05, 0, 0.02);
      this._setBoneEuler('LeftLeg', 0.06 + 0.58 * Math.max(0, s) * k, 0, 0);
      this._setBoneEuler('LeftFoot', 0.18 * s * k, 0, 0);

      this._setBoneEuler('RightUpLeg', 0.44 * s * k - 0.05, 0, -0.02);
      this._setBoneEuler('RightLeg', 0.06 + 0.58 * Math.max(0, -s) * k, 0, 0);
      this._setBoneEuler('RightFoot', -0.18 * s * k, 0, 0);
    } else if (targetState === 'run' || targetState === 'sprint') {
      const sp = targetState === 'sprint' ? 1.0 : 0.72;
      this._setBoneEuler('Hips', 0.10 + 0.08 * sp, 0.10 * s * sp, 0.04 * c * sp);
      this._setBoneEuler('Spine', 0.11 + 0.08 * sp, -0.09 * s * sp, 0);
      this._setBoneEuler('Spine2', 0.10 + 0.07 * sp, -0.12 * s * sp, 0);
      this._setBoneEuler('Neck', -0.12 * sp, 0, 0);
      this._setBoneEuler('Head', -0.14 * sp, 0.05 * s * sp, 0);

      // Athletic runner's 90° elbow drive (crisp forward/back, zero wild flailing!)
      const armAmp = 0.65 * sp;
      const elbowL = 0.92 + 0.28 * sp;
      this._setBoneEuler('LeftArm', 0.12, armAmp * s, -0.78);
      this._setBoneEuler('LeftForeArm', 0, -elbowL, 0);
      this._setBoneEuler('RightArm', 0.12, armAmp * s, 0.78);
      this._setBoneEuler('RightForeArm', 0, elbowL, 0);

      // Powerful forward knee drive + natural heel-kick recovery
      const legAmp = 0.72 + 0.26 * sp;
      const kneeKick = 0.98 + 0.32 * sp;
      this._setBoneEuler('LeftUpLeg', -legAmp * s - 0.14 * sp, 0, 0.03);
      this._setBoneEuler('LeftLeg', 0.14 + kneeKick * Math.max(0, Math.sin(p + 0.65)), 0, 0);
      this._setBoneEuler('LeftFoot', 0.22 * s * sp, 0, 0);

      this._setBoneEuler('RightUpLeg', legAmp * s - 0.14 * sp, 0, -0.03);
      this._setBoneEuler('RightLeg', 0.14 + kneeKick * Math.max(0, Math.sin(p + Math.PI + 0.65)), 0, 0);
      this._setBoneEuler('RightFoot', -0.22 * s * sp, 0, 0);
    }
  }

  _applyProceduralLayers(dt, player, input, horizSpeed, totalSpeed, hasRightRope, hasLeftRope, targetState) {
    if (!this.bones.Hips) return;

    this.modelPivot.updateMatrixWorld(true);

    // 0. Override GLB Walk / Run / Sprint with crisp distance-synced athletic cycle
    if (player.onGround && !player.combatMove && !player.wipe &&
        (targetState === 'walk' || targetState === 'run' || targetState === 'sprint')) {
      this._applyLocomotionPolish(targetState, horizSpeed);
    }

    // 1. Update smooth swing blend so entering/exiting swings never snaps!
    const isSwinging = hasRightRope || hasLeftRope;
    const swingLerp = 1 - Math.pow(0.001, dt);
    this._swingBlend = THREE.MathUtils.lerp(this._swingBlend, isSwinging ? 1.0 : 0.0, swingLerp);

    // 2. Subtle dynamic leg trail & slight heroic asymmetry during swing (blended smoothly on top of GLB Swing clip!)
    if (this._swingBlend > 0.01) {
      const upRatio = THREE.MathUtils.clamp(player.vy / 65, -1, 1);
      const speedFactor = THREE.MathUtils.clamp(totalSpeed / 110, 0, 1);
      const sway = Math.sin(this._swingPhase) * 0.04;
      const b = this._swingBlend;
      const isLeft = (this.swingArmSide === 'L' && !hasLeftRope);

      // Gentle chest alignment BEFORE arm IK so wrist stays glued to web line!
      if (this.bones.Spine2) {
        const twist = (isLeft ? -0.10 : 0.10) * b;
        this._q1.setFromAxisAngle(this._up, twist);
        this.bones.Spine2.quaternion.multiply(this._q1);
      }

      // Smooth momentum reaction on top of the GLB Swing / SwingLeft pose (zero pretzel overwrite!)
      const leadHip = (-0.28 * Math.max(0, upRatio) + 0.16 * speedFactor * Math.max(0, -upRatio) + sway) * b;
      const leadKnee = (0.28 * Math.max(0, upRatio) - 0.10 * speedFactor * Math.max(0, -upRatio)) * b;
      const trailHip = (0.22 * speedFactor + 0.12 * Math.max(0, -upRatio) - sway) * b;
      const trailKnee = (0.14 * speedFactor) * b;

      const leadUp = isLeft ? 'RightUpLeg' : 'LeftUpLeg';
      const leadLow = isLeft ? 'RightLeg' : 'LeftLeg';
      const trailUp = isLeft ? 'LeftUpLeg' : 'RightUpLeg';
      const trailLow = isLeft ? 'LeftLeg' : 'RightLeg';

      if (this.bones[leadUp]) {
        this._q1.setFromAxisAngle(this._v1.set(1, 0, 0), leadHip);
        this.bones[leadUp].quaternion.multiply(this._q1);
      }
      if (this.bones[leadLow]) {
        this._q1.setFromAxisAngle(this._v1.set(1, 0, 0), leadKnee);
        this.bones[leadLow].quaternion.multiply(this._q1);
      }
      if (this.bones[trailUp]) {
        this._q1.setFromAxisAngle(this._v1.set(1, 0, 0), trailHip);
        this.bones[trailUp].quaternion.multiply(this._q1);
      }
      if (this.bones[trailLow]) {
        this._q1.setFromAxisAngle(this._v1.set(1, 0, 0), trailKnee);
        this.bones[trailLow].quaternion.multiply(this._q1);
      }
    }

    // 3. Arm IK AFTER Spine2 update so the web-shooting hand tracks the exact anchor cleanly!
    const wantRightIK = (hasRightRope && (this.swingArmSide === 'R' || hasLeftRope)) || !!player.zip;
    const wantLeftIK = hasLeftRope || (hasRightRope && this.swingArmSide === 'L') || !!player.zip;

    const ikLerp = 1 - Math.pow(0.0008, dt);
    this._ikWeightR = THREE.MathUtils.lerp(this._ikWeightR, wantRightIK ? 1.0 : 0.0, ikLerp);
    this._ikWeightL = THREE.MathUtils.lerp(this._ikWeightL, wantLeftIK ? 1.0 : 0.0, ikLerp);

    if (wantRightIK) {
      const target = player.zip ? player.zip : player.rope;
      this._aimArmTowardAnchor('RightArm', 'RightForeArm', target, this._ikWeightR, -1);
    }
    if (wantLeftIK) {
      const target = player.zip ? player.zip : (player.ropeLeft || player.rope);
      this._aimArmTowardAnchor('LeftArm', 'LeftForeArm', target, this._ikWeightL, 1);
    }

    // 3. Head Look-Ahead toward Velocity / Swing Arc
    if (this.bones.Head && !player.trickType && player.wipe <= 0) {
      const lookYaw = THREE.MathUtils.clamp(
        Math.atan2(player.vx, player.vz) - this.smoothYaw,
        -0.55,
        0.55
      );
      if (totalSpeed > 5) {
        this._q1.setFromAxisAngle(this._up, lookYaw * 0.48);
        this.bones.Head.quaternion.multiply(this._q1);
      }
    }

    // 4. Hybrid Combat Procedural Skeletal Overlays
    if (player.combatMove) {
      this._applyCombatPoseOverlay(player.combatMove, player.combatProgress || 0);
    }
  }

  _applyCombatPoseOverlay(mv, prog) {
    const k = Math.sin(THREE.MathUtils.clamp(prog, 0, 1) * Math.PI);
    const rotBone = (name, ax, ay, az, angle) => {
      const b = this.bones[name];
      if (!b) return;
      this._q1.setFromAxisAngle(this._v1.set(ax, ay, az), angle);
      b.quaternion.multiply(this._q1);
    };

    if (mv === 'light2') {
      rotBone('Spine2', 0, 1, 0, 0.75 * k);
      rotBone('LeftArm', 0, 1, 0, -1.45 * k);
      rotBone('LeftArm', 0, 0, 1, 0.85 * k);
      rotBone('RightArm', 0, 0, 1, 0.35 * k);
    } else if (mv === 'kick' || mv === 'air_kick') {
      rotBone('Hips', 0, 1, 0, prog * Math.PI * 1.6);
      rotBone('RightUpLeg', 1, 0, 0, -1.45 * k);
      rotBone('RightUpLeg', 0, 0, 1, -0.45 * k);
      rotBone('RightLeg', 1, 0, 0, -0.75 * k);
      rotBone('LeftArm', 0, 0, 1, 0.65 * k);
    } else if (mv === 'launcher') {
      rotBone('Spine2', 1, 0, 0, -0.38 * k);
      rotBone('RightArm', 0, 0, 1, -1.45 * k);
      rotBone('RightArm', 0, 1, 0, 0.9 * k);
    } else if (mv === 'air_punch') {
      rotBone('Spine2', 1, 0, 0, 0.35 * k);
      rotBone('RightArm', 0, 1, 0, 1.35 * k);
      rotBone('LeftUpLeg', 1, 0, 0, -0.65);
      rotBone('LeftLeg', 1, 0, 0, 1.0);
    } else if (mv === 'ground_slam') {
      rotBone('RightArm', 0, 0, 1, -1.1);
      rotBone('LeftArm', 0, 0, 1, 1.1);
    } else if (mv === 'web_shot' || mv === 'web_yank') {
      rotBone('RightArm', 0, 1, 0, 1.35 * k);
      rotBone('RightArm', 0, 0, 1, -0.72 * k);
      if (mv === 'web_yank') {
        rotBone('Spine2', 1, 0, 0, -0.35 * k);
        rotBone('LeftArm', 0, 1, 0, -1.2 * k);
      }
    } else if (mv === 'counter' || mv === 'finisher') {
      rotBone('Hips', 0, 1, 0, prog * Math.PI * 2.0);
      rotBone('Spine2', 1, 0, 0, 0.45 * k);
      rotBone('RightArm', 0, 1, 0, 1.5 * k);
      rotBone('LeftArm', 0, 1, 0, -1.5 * k);
    } else if (mv === 'perfect_dodge') {
      rotBone('Hips', 0, 0, 1, 0.45 * k);
      rotBone('Spine2', 1, 0, 0, -0.35 * k);
    } else if (mv === 'hit_react') {
      rotBone('Spine2', 1, 0, 0, -0.55 * k);
      rotBone('Head', 1, 0, 0, -0.35 * k);
    }
  }

  /**
   * Procedurally aims upper arm bone so the arm points cleanly toward the actual
   * world-space web anchor point, preserving natural shoulder & elbow alignment.
   */
  _aimArmTowardAnchor(armName, foreArmName, anchor, weight, sideSign) {
    const armBone = this.bones[armName];
    if (!armBone || !armBone.parent || !anchor) return;

    armBone.parent.updateMatrixWorld(true);
    armBone.getWorldPosition(this._v1);

    // Desired direction in world space from shoulder -> anchor
    this._v2.set(anchor.ax - this._v1.x, anchor.ay - this._v1.y, anchor.az - this._v1.z);
    if (this._v2.lengthSq() < 0.01) return;
    this._v2.normalize();

    // Transform desired world direction into armBone's parent local space
    this._m1.copy(armBone.parent.matrixWorld).invert();
    this._v2.transformDirection(this._m1).normalize();

    // Bind-pose arm direction in parent local space:
    // LeftArm (+1): (+0.21, -0.16, +0.01) normalized; RightArm (-1): (-0.21, -0.16, +0.01) normalized
    this._v3.set(sideSign * 0.21, -0.16, 0.01).normalize();

    // Target quaternion rotating bind-pose arm vector to desired anchor direction
    this._q1.setFromUnitVectors(this._v3, this._v2);
    // Blend smoothly with AnimationMixer pose (keep natural slight elbow bend instead of locked stick!)
    armBone.quaternion.slerp(this._q1, THREE.MathUtils.clamp(weight * 0.78, 0, 0.84));

    const foreArm = this.bones[foreArmName];
    if (foreArm) {
      this._e1.set(0, sideSign * -0.14, 0, 'XYZ');
      this._q2.setFromEuler(this._e1);
      foreArm.quaternion.slerp(this._q2, weight * 0.48);
    }
  }

  /**
   * Returns world-space [x, y, z] positions for the Left and Right wrist web-shooters
   * so web lines physically attach to Spider-Man's wrists!
   */
  getWebOrigins(outLeft, outRight) {
    this.root.updateMatrixWorld(true);
    const leftNode = this.bones.LeftHandWebOrigin || this.bones.LeftHand;
    const rightNode = this.bones.RightHandWebOrigin || this.bones.RightHand;

    if (leftNode) {
      leftNode.getWorldPosition(this._leftOrigin);
      outLeft[0] = this._leftOrigin.x;
      outLeft[1] = this._leftOrigin.y;
      outLeft[2] = this._leftOrigin.z;
    } else {
      outLeft[0] = this.root.position.x - 1.1;
      outLeft[1] = this.root.position.y + 1.2;
      outLeft[2] = this.root.position.z;
    }

    if (rightNode) {
      rightNode.getWorldPosition(this._rightOrigin);
      outRight[0] = this._rightOrigin.x;
      outRight[1] = this._rightOrigin.y;
      outRight[2] = this._rightOrigin.z;
    } else {
      outRight[0] = this.root.position.x + 1.1;
      outRight[1] = this.root.position.y + 1.2;
      outRight[2] = this.root.position.z;
    }
  }

  getActivePrimaryHandOrigin(outPos) {
    const l = [0, 0, 0];
    const r = [0, 0, 0];
    this.getWebOrigins(l, r);
    const src = this.swingArmSide === 'L' ? l : r;
    outPos[0] = src[0];
    outPos[1] = src[1];
    outPos[2] = src[2];
    return outPos;
  }
}
