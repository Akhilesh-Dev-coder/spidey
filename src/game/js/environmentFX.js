/**
 * environmentFX.js
 * Living New York environmental layer using InstancedMesh & procedural CanvasTextures:
 * - Organic multi-lobe street & Central Park trees (tapered trunks + swaying foliage clusters)
 * - Animated Midtown LED billboards with sleek modern graphics
 * - Rising soft NYC street steam plumes
 * - Spinning rooftop HVAC exhaust fans
 * - Pulsing red aviation warning beacons
 * - Animated traffic signal light bulbs synced to VehicleSystem intersection phases
 * - Ambient circling NYC helicopters with spinning main/tail rotors & blinking nav lights
 */

import * as THREE from '../vendor/three/three.module.min.js';

function makeBillboardTexture(variant) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');

  const themes = [
    { bg0: '#0b1024', bg1: '#1d4ed8', acc: '#38bdf8', title: 'OSCORP', sub: 'TOMORROW TODAY' },
    { bg0: '#1f0b12', bg1: '#b91c1c', acc: '#fbbf24', title: 'DAILY BUGLE', sub: 'MANHATTAN LIVE' },
    { bg0: '#071b18', bg1: '#0f766e', acc: '#34d399', title: 'ROXXON', sub: 'CLEAN ENERGY' },
    { bg0: '#1c1028', bg1: '#6d28d9', acc: '#f472b6', title: 'MIDTOWN', sub: 'CITY NIGHTS' },
  ];
  const t = themes[variant % themes.length];
  const g = ctx.createLinearGradient(0, 0, 512, 256);
  g.addColorStop(0, t.bg0);
  g.addColorStop(1, t.bg1);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle architectural LED scanline grid
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 0; y < 256; y += 8) ctx.fillRect(0, y, 512, 2);

  // Abstract diagonal accent bars
  ctx.fillStyle = t.acc;
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.moveTo(360, 0); ctx.lineTo(512, 0); ctx.lineTo(430, 256); ctx.lineTo(290, 256);
  ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;

  // Frame border
  ctx.strokeStyle = t.acc;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 240);

  // Bold clean display typography
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(t.title, 256, 128);

  ctx.fillStyle = t.acc;
  ctx.font = '700 22px sans-serif';
  ctx.fillText(t.sub, 256, 178);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSteamTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(226, 232, 240, 0.50)');
  g.addColorStop(0.55, 'rgba(203, 213, 225, 0.18)');
  g.addColorStop(1, 'rgba(203, 213, 225, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class EnvironmentFX {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this._tmpMat = new THREE.Matrix4();
    this._tmpPos = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._tmpScale = new THREE.Vector3();
    this._tmpEuler = new THREE.Euler();
    this._tmpColor = new THREE.Color();

    this.billboardTex = [0, 1, 2, 3].map(v => makeBillboardTexture(v));
    this.steamTex = makeSteamTexture();

    this.trees = [];
    this.steamParticles = [];
    this.beacons = [];
    this.hvacFans = [];
    this.signalHeads = [];
    this.helicopters = [];

    this._buildHelicopters();
  }

  _buildHelicopters() {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.65 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.15, metalness: 0.85, transparent: true, opacity: 0.72 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.4, metalness: 0.3 });
    const bladeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.75 });
    const navRed = new THREE.MeshBasicMaterial({ color: 0xff2233 });
    const navGreen = new THREE.MeshBasicMaterial({ color: 0x22ff66 });

    for (let i = 0; i < 3; i++) {
      const h = new THREE.Group();
      // Fuselage pod
      const pod = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), bodyMat);
      pod.scale.set(2.1, 1.5, 3.6);
      h.add(pod);
      // Canopy windshield
      const can = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), glassMat);
      can.scale.set(1.75, 1.05, 2.0);
      can.position.set(0, 0.25, 1.85);
      h.add(can);
      // Accent stripe
      const str = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.35, 3.2), stripeMat);
      str.position.set(0, -0.3, -0.1);
      h.add(str);
      // Tail boom
      const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.62, 7.6, 6), bodyMat);
      boom.rotation.x = Math.PI / 2;
      boom.position.set(0, 0.35, -5.6);
      h.add(boom);
      // Tail fin
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.2, 1.4), stripeMat);
      fin.position.set(0, 1.1, -9.2);
      h.add(fin);
      // Landing skids
      for (const sx of [-1.5, 1.5]) {
        const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 5.4, 5), bodyMat);
        skid.rotation.x = Math.PI / 2;
        skid.position.set(sx, -1.75, 0.3);
        h.add(skid);
      }
      // Main rotor
      const mainRotor = new THREE.Group();
      mainRotor.position.set(0, 1.85, 0);
      mainRotor.add(new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.10, 0.45), bladeMat));
      mainRotor.add(new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.10, 14.5), bladeMat));
      h.add(mainRotor);
      // Tail rotor
      const tailRotor = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.8, 0.30), bladeMat);
      tailRotor.position.set(0.35, 1.15, -9.3);
      h.add(tailRotor);
      // Navigation strobe lights
      const rLight = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 6), navRed);
      rLight.position.set(-2.1, -0.35, 0.6);
      h.add(rLight);
      const gLight = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 6), navGreen);
      gLight.position.set(2.1, -0.35, 0.6);
      h.add(gLight);

      this.group.add(h);
      this.helicopters.push({
        group: h, mainRotor, tailRotor, rLight,
        rx: 380 + i * 210,
        rz: 680 + i * 320,
        alt: 360 + i * 110,
        speed: 0.08 + i * 0.025,
        phase: i * 2.1,
        centerZ: -460 + i * 340,
      });
    }
  }

  populate(cityMeta) {
    // Dispose old city-dependent meshes while preserving helicopters
    const keep = new Set(this.helicopters.map(h => h.group));
    for (let i = this.group.children.length - 1; i >= 0; i--) {
      const ch = this.group.children[i];
      if (keep.has(ch)) continue;
      if (ch.geometry) ch.geometry.dispose();
      if (ch.material && !Array.isArray(ch.material)) ch.material.dispose();
      this.group.remove(ch);
    }

    this.trees = cityMeta.trees || [];
    this.beacons = cityMeta.beacons || [];
    this.hvacFans = cityMeta.hvacFans || [];
    this.signalHeads = cityMeta.signalHeads || [];
    const steamVents = cityMeta.steamVents || [];
    const billboards = cityMeta.billboards || [];

    // 1. Organic multi-cluster street & park trees (2 draw calls total!)
    if (this.trees.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.32, 0.56, 5.2, 6);
      trunkGeo.translate(0, 2.6, 0);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3626, roughness: 0.92, metalness: 0.0 });
      this.trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, this.trees.length);

      const leafGeo = new THREE.IcosahedronGeometry(3.2, 1);
      const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.0 });
      this.leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, this.trees.length * 3);

      for (let i = 0; i < this.trees.length; i++) {
        const t = this.trees[i];
        const s = t.scale;
        this._tmpPos.set(t.x, t.y, t.z);
        this._tmpEuler.set(0, t.shade * 6.28, 0);
        this._tmpQuat.setFromEuler(this._tmpEuler);
        this._tmpScale.set(s, s, s);
        this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
        this.trunkMesh.setMatrixAt(i, this._tmpMat);

        // 3 overlapping organic foliage lobes per tree for full natural silhouette
        const gBase = 0.24 + t.shade * 0.14;
        const lobes = [
          [0, 6.6 * s, 0, 1.0 * s, 0.85 * s, 1.0 * s],
          [1.6 * s, 5.9 * s, 1.0 * s, 0.72 * s, 0.65 * s, 0.72 * s],
          [-1.5 * s, 6.0 * s, -0.9 * s, 0.70 * s, 0.66 * s, 0.70 * s],
        ];
        for (let l = 0; l < 3; l++) {
          const lb = lobes[l];
          this._tmpPos.set(t.x + lb[0], t.y + lb[1], t.z + lb[2]);
          this._tmpScale.set(lb[3], lb[4], lb[5]);
          this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
          const idx = i * 3 + l;
          this.leafMesh.setMatrixAt(idx, this._tmpMat);
          this._tmpColor.setRGB(0.14 + t.shade * 0.10, gBase + l * 0.03, 0.11 + t.shade * 0.04);
          this.leafMesh.setColorAt(idx, this._tmpColor);
        }
      }
      this.trunkMesh.instanceMatrix.needsUpdate = true;
      this.leafMesh.instanceMatrix.needsUpdate = true;
      if (this.leafMesh.instanceColor) this.leafMesh.instanceColor.needsUpdate = true;
      this.group.add(this.trunkMesh);
      this.group.add(this.leafMesh);
    }

    // 2. Animated LED Midtown Billboards
    for (const b of billboards) {
      const geo = new THREE.PlaneGeometry(b.w, b.h);
      const mat = new THREE.MeshBasicMaterial({
        map: this.billboardTex[b.variant % this.billboardTex.length],
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(b.x, b.y, b.z);
      mesh.rotation.y = b.yaw;
      this.group.add(mesh);
    }

    // 3. Spinning Rooftop HVAC Exhaust Fans (1 draw call)
    if (this.hvacFans.length > 0) {
      const fanGeo = new THREE.BoxGeometry(1, 0.16, 0.24);
      const fanMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.6 });
      this.fanMesh = new THREE.InstancedMesh(fanGeo, fanMat, this.hvacFans.length * 2);
      this.group.add(this.fanMesh);
    } else {
      this.fanMesh = null;
    }

    // 4. Pulsing Red Aviation Warning Beacons (1 draw call)
    if (this.beacons.length > 0) {
      const bGeo = new THREE.SphereGeometry(0.95, 6, 6);
      const bMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
      this.beaconMesh = new THREE.InstancedMesh(bGeo, bMat, this.beacons.length);
      this.group.add(this.beaconMesh);
    } else {
      this.beaconMesh = null;
    }

    // 5. Animated Traffic Signal Bulbs synced to VehicleSystem (1 draw call)
    if (this.signalHeads.length > 0) {
      const sGeo = new THREE.SphereGeometry(0.32, 6, 6);
      const sMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      this.signalMesh = new THREE.InstancedMesh(sGeo, sMat, this.signalHeads.length);
      this.group.add(this.signalMesh);
    } else {
      this.signalMesh = null;
    }

    // 6. Soft Rising Manhattan Manhole Steam Plumes
    this.steamParticles = [];
    if (steamVents.length > 0) {
      const pGeo = new THREE.PlaneGeometry(3.2, 3.2);
      const pMat = new THREE.MeshBasicMaterial({
        map: this.steamTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.42,
        side: THREE.DoubleSide,
      });
      const count = steamVents.length * 3;
      this.steamMesh = new THREE.InstancedMesh(pGeo, pMat, count);
      for (const v of steamVents) {
        for (let k = 0; k < 3; k++) {
          this.steamParticles.push({
            x: v.x, y: v.y, z: v.z,
            life: (v.phase + k * 0.33) % 1,
            speed: 0.24 + (k * 0.05),
          });
        }
      }
      this.group.add(this.steamMesh);
    } else {
      this.steamMesh = null;
    }
  }

  update(dt, now, cam, signalCycle) {
    const T = now * 0.001;

    // 1. Update helicopters circling the Manhattan skyline
    for (const h of this.helicopters) {
      const ang = T * h.speed + h.phase;
      const nx = Math.cos(ang) * h.rx;
      const nz = h.centerZ + Math.sin(ang) * h.rz;
      const tx = -Math.sin(ang) * h.rx;
      const tz = Math.cos(ang) * h.rz;
      h.group.position.set(nx, h.alt + Math.sin(T * 0.9 + h.phase) * 4.5, nz);
      h.group.rotation.y = Math.atan2(tx, tz);
      h.group.rotation.z = -0.06;
      h.mainRotor.rotation.y = T * 24.0;
      h.tailRotor.rotation.x = T * 34.0;
      h.rLight.visible = (Math.sin(T * 6.0 + h.phase) > 0.2);
    }

    // 2. Spin rooftop HVAC fans
    if (this.fanMesh) {
      for (let i = 0; i < this.hvacFans.length; i++) {
        const f = this.hvacFans[i];
        const a = T * 6.5 + i * 0.9;
        for (let b = 0; b < 2; b++) {
          this._tmpPos.set(f.x, f.y, f.z);
          this._tmpEuler.set(0, a + b * Math.PI * 0.5, 0);
          this._tmpQuat.setFromEuler(this._tmpEuler);
          this._tmpScale.set(f.r * 1.9, 1, 1);
          this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
          this.fanMesh.setMatrixAt(i * 2 + b, this._tmpMat);
        }
      }
      this.fanMesh.instanceMatrix.needsUpdate = true;
    }

    // 3. Pulse red aviation warning beacons
    if (this.beaconMesh) {
      for (let i = 0; i < this.beacons.length; i++) {
        const b = this.beacons[i];
        const pulse = Math.sin(T * 2.8 + b.phase);
        const s = pulse > 0.15 ? 1.0 + (pulse - 0.15) * 0.85 : 0.28;
        this._tmpPos.set(b.x, b.y, b.z);
        this._tmpQuat.identity();
        this._tmpScale.setScalar(s);
        this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
        this.beaconMesh.setMatrixAt(i, this._tmpMat);
      }
      this.beaconMesh.instanceMatrix.needsUpdate = true;
    }

    // 4. Sync traffic signal light colors (Red / Yellow / Green)
    if (this.signalMesh) {
      const zGreen = signalCycle < 0.44;
      const zYellow = signalCycle >= 0.44 && signalCycle < 0.50;
      const xGreen = signalCycle >= 0.50 && signalCycle < 0.94;
      const xYellow = signalCycle >= 0.94;
      for (let i = 0; i < this.signalHeads.length; i++) {
        const sh = this.signalHeads[i];
        let isGreen = sh.axis === 'z' ? zGreen : xGreen;
        let isYellow = sh.axis === 'z' ? zYellow : xYellow;
        if (isGreen) this._tmpColor.setHex(0x22e56b);
        else if (isYellow) this._tmpColor.setHex(0xfbbf24);
        else this._tmpColor.setHex(0xff3333);
        const yOff = isGreen ? -0.38 : (isYellow ? 0.0 : 0.38);
        this._tmpPos.set(sh.x, sh.y + yOff, sh.z + 0.32);
        this._tmpQuat.identity();
        this._tmpScale.setScalar(1.0);
        this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
        this.signalMesh.setMatrixAt(i, this._tmpMat);
        this.signalMesh.setColorAt(i, this._tmpColor);
      }
      this.signalMesh.instanceMatrix.needsUpdate = true;
      if (this.signalMesh.instanceColor) this.signalMesh.instanceColor.needsUpdate = true;
    }

    // 5. Billboard rising NYC manhole steam plumes facing camera
    if (this.steamMesh && this.steamParticles.length > 0) {
      const billQuat = this._tmpQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), cam.yaw);
      for (let i = 0; i < this.steamParticles.length; i++) {
        const p = this.steamParticles[i];
        p.life = (p.life + dt * p.speed) % 1.0;
        const h = p.life * 9.5;
        const sway = Math.sin(T * 1.4 + i) * p.life * 1.6;
        const scale = 0.65 + p.life * 2.1;
        const fade = p.life < 0.8 ? 1.0 : (1.0 - (p.life - 0.8) * 5.0);
        this._tmpPos.set(p.x + sway, p.y + h + 0.8, p.z + sway * 0.5);
        this._tmpScale.set(scale * fade, scale * fade, 1);
        this._tmpMat.compose(this._tmpPos, billQuat, this._tmpScale);
        this.steamMesh.setMatrixAt(i, this._tmpMat);
      }
      this.steamMesh.instanceMatrix.needsUpdate = true;
    }
  }
}
