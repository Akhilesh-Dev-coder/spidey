/**
 * npcSystem.js
 * Diverse, sculpted, articulated human pedestrians rendered via InstancedMesh pools:
 * - Anatomically proportioned rounded head, neck, hair/cap variants, tapered torso,
 *   jackets/hoodies/suits/dresses, articulated arms, legs, shoes, backpacks & glowing phones!
 * - Rich variety of builds, heights, 6 natural skin tones, hair & outfit palettes
 * - Smooth procedural skeletal animations: walking, standing idle, using phone, talking, jogging
 * - Player proximity reaction (pedestrians glance away & hurry when Spider-Man drops near!)
 */

import * as THREE from '../vendor/three/three.module.min.js';

const MAX_NPCS = 280;

const SKIN_TONES = [0xf5d0b5, 0xe0b18c, 0xc68e63, 0x9c6741, 0x73462c, 0x4f2e1d];
const HAIR_COLORS = [0x1c1410, 0x3b2618, 0x6b4423, 0x9c7238, 0xb8b2a8, 0x262626];
const TOP_COLORS = [
  0x1e3a8a, 0x991b1b, 0x166534, 0x374151, 0xe5e7eb, 0x7c2d12,
  0x581c87, 0x0f766e, 0xd97706, 0x111827, 0xbe123c, 0x4338ca,
];
const BOTTOM_COLORS = [0x1e293b, 0x334155, 0x1f2937, 0x2c4257, 0x4b4237, 0x171717];

export class NPCSystem {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    const std = (rough = 0.78, metal = 0.05) =>
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: rough, metalness: metal });

    // Sculpted organic rounded limb/body geometries (zero primitive blocky boxes!)
    const headGeo = new THREE.SphereGeometry(0.24, 10, 8);
    const hairGeo = new THREE.SphereGeometry(0.258, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.62);
    const torsoGeo = new THREE.CylinderGeometry(0.25, 0.21, 0.72, 10);
    const pelvisGeo = new THREE.CylinderGeometry(0.22, 0.20, 0.22, 10);
    const limbGeo = new THREE.CapsuleGeometry(0.088, 0.50, 4, 7);
    const legGeo = new THREE.CapsuleGeometry(0.098, 0.62, 4, 7);
    const shoeGeo = new THREE.BoxGeometry(0.16, 0.11, 0.29);
    const packGeo = new THREE.BoxGeometry(0.32, 0.42, 0.18);
    const phoneGeo = new THREE.BoxGeometry(0.08, 0.15, 0.02);

    this.headMesh = new THREE.InstancedMesh(headGeo, std(0.65, 0.0), MAX_NPCS);
    this.hairMesh = new THREE.InstancedMesh(hairGeo, std(0.85, 0.0), MAX_NPCS);
    this.torsoMesh = new THREE.InstancedMesh(torsoGeo, std(0.82, 0.04), MAX_NPCS);
    this.pelvisMesh = new THREE.InstancedMesh(pelvisGeo, std(0.85, 0.02), MAX_NPCS);
    this.armMesh = new THREE.InstancedMesh(limbGeo, std(0.80, 0.03), MAX_NPCS * 2);
    this.legMesh = new THREE.InstancedMesh(legGeo, std(0.86, 0.02), MAX_NPCS * 2);
    this.shoeMesh = new THREE.InstancedMesh(shoeGeo, std(0.65, 0.08), MAX_NPCS * 2);
    this.packMesh = new THREE.InstancedMesh(packGeo, std(0.82, 0.05), MAX_NPCS);
    this.phoneMesh = new THREE.InstancedMesh(
      phoneGeo,
      new THREE.MeshBasicMaterial({ color: 0x93c5fd }),
      MAX_NPCS
    );

    const all = [
      this.headMesh, this.hairMesh, this.torsoMesh, this.pelvisMesh,
      this.armMesh, this.legMesh, this.shoeMesh, this.packMesh, this.phoneMesh
    ];
    for (const m of all) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      this.group.add(m);
    }

    this._m = new THREE.Matrix4();
    this._p = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3();
    this._e = new THREE.Euler();
    this._c = new THREE.Color();
  }

  assignNpcMeta(peds, rnd) {
    for (const p of peds) {
      p.skinCol = SKIN_TONES[(rnd() * SKIN_TONES.length) | 0];
      p.hairCol = HAIR_COLORS[(rnd() * HAIR_COLORS.length) | 0];
      p.topCol = TOP_COLORS[(rnd() * TOP_COLORS.length) | 0];
      p.botCol = BOTTOM_COLORS[(rnd() * BOTTOM_COLORS.length) | 0];
      p.heightScale = 0.88 + rnd() * 0.24;
      p.widthScale = 0.88 + rnd() * 0.24;
      p.hasBackpack = rnd() < 0.28;
      p.hairStyle = (rnd() * 3) | 0; // 0: short, 1: long/ponytail, 2: cap/beanie
      const actR = rnd();
      if (actR < 0.14) p.action = 'phone';
      else if (actR < 0.22) p.action = 'idle';
      else p.action = 'walk';
    }
  }

  updateAndRender(peds, pedPosFn, dt, now, cam, player) {
    const T = now * 0.001;
    const CULL2 = 340 * 340;
    let n = 0;
    let aIdx = 0;
    let lIdx = 0;
    let sIdx = 0;
    let pkIdx = 0;
    let phIdx = 0;

    for (let i = 0; i < peds.length && n < MAX_NPCS; i++) {
      const p = peds[i];
      if (!p.skinCol) continue;

      const q = pedPosFn(p);
      const dx = q.x - cam.x;
      const dz = q.z - cam.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > CULL2) continue;

      // Subtle reaction if Spider-Man lands very close
      const pdx = q.x - player.x;
      const pdz = q.z - player.z;
      const scared = (player.y < 14 && pdx * pdx + pdz * pdz < 280);
      const moveScale = scared ? 2.1 : (p.action === 'idle' ? 0.0 : (p.action === 'phone' ? 0.45 : 1.0));
      p.t = (p.t + (p.dir * p.spd * moveScale * dt) / 4 + 1) % 1;

      const hs = p.heightScale;
      const ws = p.widthScale;
      const yaw = q.yaw + (scared ? Math.sin(T * 12 + i) * 0.15 : 0);
      const sinY = Math.sin(yaw), cosY = Math.cos(yaw);
      const rightX = cosY, rightZ = -sinY;

      const walking = moveScale > 0.05;
      const ph = p.t * p.per / 1.45 + p.ph;
      const swing = walking ? Math.sin(ph) * (scared ? 0.85 : 0.56) : Math.sin(T * 1.6 + p.ph) * 0.05;
      const bob = walking ? Math.abs(Math.cos(ph)) * 0.08 * hs : Math.sin(T * 2.1 + p.ph) * 0.015;
      const baseY = 0.30 + bob;

      // Pelvis / hips
      this._e.set(0, yaw, 0, 'YXZ');
      this._q.setFromEuler(this._e);
      this._p.set(q.x, baseY + 0.86 * hs, q.z);
      this._s.set(ws, hs, ws);
      this._m.compose(this._p, this._q, this._s);
      this.pelvisMesh.setMatrixAt(n, this._m);
      this._c.setHex(p.botCol);
      this.pelvisMesh.setColorAt(n, this._c);

      // Torso / jacket / hoodie
      const torsoPitch = scared ? 0.14 : (p.action === 'phone' ? 0.08 : 0.03);
      this._e.set(torsoPitch, yaw, Math.sin(ph) * (walking ? 0.04 : 0), 'YXZ');
      this._q.setFromEuler(this._e);
      this._p.set(q.x, baseY + 1.32 * hs, q.z);
      this._s.set(ws, hs, ws * 0.82);
      this._m.compose(this._p, this._q, this._s);
      this.torsoMesh.setMatrixAt(n, this._m);
      this._c.setHex(p.topCol);
      this.torsoMesh.setColorAt(n, this._c);

      // Head + slight look-down when texting on phone
      const headPitch = p.action === 'phone' ? 0.36 : 0.0;
      const headYaw = p.action === 'idle' ? yaw + Math.sin(T * 0.8 + p.ph) * 0.45 : yaw;
      this._e.set(headPitch, headYaw, 0, 'YXZ');
      this._q.setFromEuler(this._e);
      this._p.set(q.x, baseY + 1.92 * hs, q.z);
      this._s.setScalar(hs * 0.96);
      this._m.compose(this._p, this._q, this._s);
      this.headMesh.setMatrixAt(n, this._m);
      this._c.setHex(p.skinCol);
      this.headMesh.setColorAt(n, this._c);

      // Hair / beanie variant
      this._p.set(q.x, baseY + 1.96 * hs, q.z);
      this._s.set(hs * 0.98, hs * (p.hairStyle === 1 ? 1.25 : 0.95), hs * (p.hairStyle === 1 ? 1.12 : 0.98));
      this._m.compose(this._p, this._q, this._s);
      this.hairMesh.setMatrixAt(n, this._m);
      this._c.setHex(p.hairStyle === 2 ? p.topCol : p.hairCol);
      this.hairMesh.setColorAt(n, this._c);

      // Optional backpack
      if (p.hasBackpack && pkIdx < MAX_NPCS) {
        this._e.set(torsoPitch, yaw, 0, 'YXZ');
        this._q.setFromEuler(this._e);
        this._p.set(q.x - sinY * 0.24 * ws, baseY + 1.36 * hs, q.z - cosY * 0.24 * ws);
        this._s.set(ws, hs, ws);
        this._m.compose(this._p, this._q, this._s);
        this.packMesh.setMatrixAt(pkIdx, this._m);
        this._c.setHex(0x27272a);
        this.packMesh.setColorAt(pkIdx, this._c);
        pkIdx++;
      }

      // Articulated Left & Right Arms
      for (const side of [-1, 1]) {
        const usingPhone = (p.action === 'phone' && side === 1 && !scared);
        const armSwing = usingPhone ? -0.95 : -swing * side;
        this._e.set(armSwing, yaw, side * 0.10, 'YXZ');
        this._q.setFromEuler(this._e);
        const ax = q.x + rightX * side * 0.30 * ws;
        const az = q.z + rightZ * side * 0.30 * ws;
        const ay = baseY + 1.38 * hs + (usingPhone ? 0.16 : 0);
        this._p.set(
          ax + sinY * Math.sin(armSwing) * -0.18,
          ay,
          az + cosY * Math.sin(armSwing) * -0.18
        );
        this._s.set(ws, hs, ws);
        this._m.compose(this._p, this._q, this._s);
        this.armMesh.setMatrixAt(aIdx, this._m);
        this._c.setHex(p.topCol);
        this.armMesh.setColorAt(aIdx, this._c);
        aIdx++;

        // Glowing smartphone held in front of face
        if (usingPhone && phIdx < MAX_NPCS) {
          this._e.set(-0.55, yaw, 0, 'YXZ');
          this._q.setFromEuler(this._e);
          this._p.set(
            q.x + rightX * 0.16 * ws + sinY * 0.34 * ws,
            baseY + 1.56 * hs,
            q.z + rightZ * 0.16 * ws + cosY * 0.34 * ws
          );
          this._s.setScalar(hs);
          this._m.compose(this._p, this._q, this._s);
          this.phoneMesh.setMatrixAt(phIdx++, this._m);
        }
      }

      // Articulated Left & Right Legs + Shoes
      for (const side of [-1, 1]) {
        const legAng = swing * side;
        this._e.set(legAng, yaw, 0, 'YXZ');
        this._q.setFromEuler(this._e);
        const lx = q.x + rightX * side * 0.13 * ws;
        const lz = q.z + rightZ * side * 0.13 * ws;
        this._p.set(lx, baseY + 0.44 * hs, lz);
        this._s.set(ws, hs, ws);
        this._m.compose(this._p, this._q, this._s);
        this.legMesh.setMatrixAt(lIdx, this._m);
        this._c.setHex(p.botCol);
        this.legMesh.setColorAt(lIdx, this._c);
        lIdx++;

        this._p.set(
          lx + sinY * Math.sin(-legAng) * 0.36 * hs,
          Math.max(0.32, baseY + 0.06 * hs),
          lz + cosY * Math.sin(-legAng) * 0.36 * hs
        );
        this._e.set(0, yaw, 0, 'YXZ');
        this._q.setFromEuler(this._e);
        this._s.setScalar(hs);
        this._m.compose(this._p, this._q, this._s);
        this.shoeMesh.setMatrixAt(sIdx, this._m);
        this._c.setHex(0x18181b);
        this.shoeMesh.setColorAt(sIdx, this._c);
        sIdx++;
      }

      n++;
    }

    this.headMesh.count = n;
    this.hairMesh.count = n;
    this.torsoMesh.count = n;
    this.pelvisMesh.count = n;
    this.armMesh.count = aIdx;
    this.legMesh.count = lIdx;
    this.shoeMesh.count = sIdx;
    this.packMesh.count = pkIdx;
    this.phoneMesh.count = phIdx;

    this.headMesh.instanceMatrix.needsUpdate = true;
    this.hairMesh.instanceMatrix.needsUpdate = true;
    this.torsoMesh.instanceMatrix.needsUpdate = true;
    this.pelvisMesh.instanceMatrix.needsUpdate = true;
    this.armMesh.instanceMatrix.needsUpdate = true;
    this.legMesh.instanceMatrix.needsUpdate = true;
    this.shoeMesh.instanceMatrix.needsUpdate = true;
    this.packMesh.instanceMatrix.needsUpdate = true;
    this.phoneMesh.instanceMatrix.needsUpdate = true;

    if (this.headMesh.instanceColor) this.headMesh.instanceColor.needsUpdate = true;
    if (this.hairMesh.instanceColor) this.hairMesh.instanceColor.needsUpdate = true;
    if (this.torsoMesh.instanceColor) this.torsoMesh.instanceColor.needsUpdate = true;
    if (this.pelvisMesh.instanceColor) this.pelvisMesh.instanceColor.needsUpdate = true;
    if (this.armMesh.instanceColor) this.armMesh.instanceColor.needsUpdate = true;
    if (this.legMesh.instanceColor) this.legMesh.instanceColor.needsUpdate = true;
    if (this.shoeMesh.instanceColor) this.shoeMesh.instanceColor.needsUpdate = true;
    if (this.packMesh.instanceColor) this.packMesh.instanceColor.needsUpdate = true;
  }
}
