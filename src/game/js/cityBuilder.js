/**
 * cityBuilder.js
 * Cinematic New York-inspired Manhattan Architecture, Landmarks, Bridges,
 * Distant Skyline, Alleys, Rooftop Gardens/Machinery, Street Props & Interiors.
 *
 * Preserves exact building colliders, web attachment bounds, alleys, hideouts,
 * and interactive props while emitting rich instanced-FX metadata for trees,
 * street steam vents, animated billboards, aviation beacons, HVAC fans & signals.
 */

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

const AWNING_PALETTE = [
  [0.62, 0.14, 0.14], // classic deli burgundy
  [0.12, 0.28, 0.50], // navy bistro
  [0.14, 0.42, 0.24], // emerald café
  [0.66, 0.42, 0.12], // amber bakery
  [0.24, 0.24, 0.28], // modern slate awning
  [0.48, 0.16, 0.36], // boutique plum
];

const SIGN_PALETTE = [
  [1.0, 0.35, 0.25],
  [0.20, 0.85, 1.0],
  [1.0, 0.82, 0.24],
  [0.95, 0.30, 0.72],
  [0.35, 1.0, 0.62],
];

export function buildManhattanCity(cfg) {
  const {
    NAVE, NST, AVE, ST, AVE_W, ST_W, ISL_X, ISL_Z,
    centreX, halfWidth, onLand, inPark, LANDMARKS, rnd, pushBox
  } = cfg;

  const arr = [];
  const buildings = [];
  const alleys = [];
  const hideoutSites = [];
  const interactiveProps = [];

  // Metadata lists consumed by EnvironmentFX (InstancedMesh / animated FX)
  const trees = [];        // { x, y, z, scale, shade }
  const steamVents = [];   // { x, y, z, phase }
  const billboards = [];   // { x, y, z, w, h, yaw, variant }
  const beacons = [];      // { x, y, z, phase }
  const hvacFans = [];     // { x, y, z, r }
  const signalHeads = [];  // { x, y, z, axis, phaseOffset }

  let propIdCounter = 1;

  const addCollider = (x, z, w, d, h, minY = 0, meta = null) => {
    const bb = { x, z, w, d, h, minY, meta };
    buildings.push(bb);
    return bb;
  };

  const addProp = (type, x, y, z, yaw = 0) => {
    const defs = {
      crate:            { w: 2.2, h: 2.0, d: 2.2, hp: 35,  mass: 1.0, throwable: true,  breakable: true,  explosive: false },
      barrel_explosive: { w: 1.6, h: 2.3, d: 1.6, hp: 20,  mass: 0.9, throwable: true,  breakable: true,  explosive: true  },
      ac_prop:          { w: 2.6, h: 1.9, d: 2.2, hp: 50,  mass: 1.3, throwable: true,  breakable: true,  explosive: false },
      junction_box:     { w: 1.8, h: 2.4, d: 1.2, hp: 25,  mass: 2.0, throwable: false, breakable: true,  explosive: true  },
      barrier:          { w: 3.6, h: 1.6, d: 1.0, hp: 40,  mass: 1.2, throwable: true,  breakable: true,  explosive: false },
      dumpster:         { w: 3.4, h: 2.2, d: 2.2, hp: 90,  mass: 2.2, throwable: true,  breakable: false, explosive: false },
    };
    const def = defs[type] || defs.crate;
    interactiveProps.push({
      id: propIdCounter++,
      type,
      x, y: y + def.h * 0.5, z,
      baseY: y,
      vx: 0, vy: 0, vz: 0,
      yaw, pitch: 0,
      w: def.w, h: def.h, d: def.d,
      hp: def.hp, maxHp: def.hp,
      mass: def.mass,
      throwable: def.throwable,
      breakable: def.breakable,
      explosive: def.explosive,
      state: 'idle',
      webbed: 0,
      respawnT: 0,
      flash: 0,
    });
  };

  /* ---------- Helper Builders for Rich Architectural Details ---------- */
  function addWaterTower(x, y, z, scale = 1.0) {
    const legH = 4.4 * scale;
    const tw = 4.4 * scale;
    const th = 6.2 * scale;
    // 4 steel support stilts + cross bracing
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        pushBox(arr, x + sx * tw * 0.34, y + legH * 0.5, z + sz * tw * 0.34, 0.38 * scale, legH, 0.38 * scale, 0.16, 0.16, 0.18, false);
      }
    }
    pushBox(arr, x, y + legH * 0.45, z, tw * 0.72, 0.25 * scale, tw * 0.72, 0.18, 0.18, 0.20, false);
    // Support deck platform
    pushBox(arr, x, y + legH, z, tw * 1.08, 0.42 * scale, tw * 1.08, 0.20, 0.20, 0.22, false);
    // Cedar wood tank barrel with 3 iron tension hoops
    pushBox(arr, x, y + legH + th * 0.5, z, tw, th, tw, 0.46, 0.30, 0.18, false);
    for (const hf of [0.22, 0.50, 0.78]) {
      pushBox(arr, x, y + legH + th * hf, z, tw * 1.04, 0.20 * scale, tw * 1.04, 0.14, 0.14, 0.16, false);
    }
    // Stepped conical slate roof + finial
    pushBox(arr, x, y + legH + th + 0.7 * scale, z, tw * 1.12, 1.0 * scale, tw * 1.12, 0.22, 0.23, 0.25, false);
    pushBox(arr, x, y + legH + th + 1.55 * scale, z, tw * 0.74, 0.9 * scale, tw * 0.74, 0.20, 0.21, 0.24, false);
    pushBox(arr, x, y + legH + th + 2.3 * scale, z, tw * 0.36, 0.8 * scale, tw * 0.36, 0.18, 0.19, 0.22, false);
    pushBox(arr, x, y + legH + th + 3.0 * scale, z, 0.26 * scale, 0.9 * scale, 0.26 * scale, 0.25, 0.26, 0.28, false);
  }

  function addConstructionCrane(x, y, z, boomLen = 46, mastH = 54) {
    // Vertical yellow steel truss mast
    pushBox(arr, x, y + mastH * 0.5, z, 2.2, mastH, 2.2, 0.82, 0.62, 0.10, false);
    // Horizontal cross bands for truss silhouette
    for (let cy = 6; cy < mastH; cy += 7) {
      pushBox(arr, x, y + cy, z, 2.8, 0.55, 2.8, 0.58, 0.44, 0.08, false);
    }
    // Operator cab
    pushBox(arr, x + 2.2, y + mastH - 1.5, z, 3.2, 3.2, 2.6, 0.92, 0.92, 0.94, false);
    pushBox(arr, x + 3.7, y + mastH - 1.2, z, 0.4, 1.8, 2.2, 0.18, 0.36, 0.52, false);
    // Main jib boom & counter-jib
    const yawDir = rnd() < 0.5 ? 1 : -1;
    pushBox(arr, x + yawDir * (boomLen * 0.36), y + mastH + 1.2, z, boomLen * 0.9, 1.6, 1.8, 0.88, 0.66, 0.10, false);
    pushBox(arr, x - yawDir * 11, y + mastH + 1.2, z, 18, 1.6, 1.8, 0.82, 0.62, 0.10, false);
    // Counterweight concrete blocks
    pushBox(arr, x - yawDir * 17, y + mastH - 0.6, z, 5.2, 3.2, 3.4, 0.48, 0.49, 0.52, false);
    // Apex tower + stay cables
    pushBox(arr, x, y + mastH + 7.5, z, 1.4, 11.0, 1.4, 0.85, 0.64, 0.10, false);
    // Hook drop cable
    pushBox(arr, x + yawDir * (boomLen * 0.68), y + mastH - 10, z, 0.25, 20, 0.25, 0.15, 0.15, 0.18, false);
    beacons.push({ x, y: y + mastH + 13.5, z, phase: rnd() * 6.28 });
    beacons.push({ x: x + yawDir * (boomLen * 0.80), y: y + mastH + 2.4, z, phase: rnd() * 6.28 });
  }

  function addRooftopDetails(rx, ry, rz, w, d, cat) {
    // Detailed concrete/stone parapet coping around roof perimeter
    const pw = 0.75, ph = 1.25;
    pushBox(arr, rx, ry + ph * 0.5, rz - d * 0.5 + pw * 0.5, w, ph, pw, 0.28, 0.28, 0.30, false);
    pushBox(arr, rx, ry + ph * 0.5, rz + d * 0.5 - pw * 0.5, w, ph, pw, 0.28, 0.28, 0.30, false);
    pushBox(arr, rx - w * 0.5 + pw * 0.5, ry + ph * 0.5, rz, pw, ph, d - pw * 2, 0.28, 0.28, 0.30, false);
    pushBox(arr, rx + w * 0.5 - pw * 0.5, ry + ph * 0.5, rz, pw, ph, d - pw * 2, 0.28, 0.28, 0.30, false);

    // Helipad on tall modern skyscrapers
    if ((cat === 6 || cat === 3 || cat === 9) && w > 36 && d > 30 && rnd() < 0.5) {
      pushBox(arr, rx, ry + 0.14, rz, 23, 0.28, 23, 0.20, 0.22, 0.26, false);
      // Yellow octagonal rim segments
      pushBox(arr, rx, ry + 0.29, rz - 9.5, 16, 0.08, 0.9, 0.94, 0.80, 0.16, false);
      pushBox(arr, rx, ry + 0.29, rz + 9.5, 16, 0.08, 0.9, 0.94, 0.80, 0.16, false);
      pushBox(arr, rx - 9.5, ry + 0.29, rz, 0.9, 0.08, 16, 0.94, 0.80, 0.16, false);
      pushBox(arr, rx + 9.5, ry + 0.29, rz, 0.9, 0.08, 16, 0.94, 0.80, 0.16, false);
      // Crisp 'H' marking
      pushBox(arr, rx, ry + 0.30, rz, 10, 0.08, 1.8, 0.95, 0.95, 0.96, false);
      pushBox(arr, rx - 4.2, ry + 0.30, rz, 1.8, 0.08, 10, 0.95, 0.95, 0.96, false);
      pushBox(arr, rx + 4.2, ry + 0.30, rz, 1.8, 0.08, 10, 0.95, 0.95, 0.96, false);
      // Corner approach beacons
      beacons.push({ x: rx - 10, y: ry + 0.6, z: rz - 10, phase: 0 });
      beacons.push({ x: rx + 10, y: ry + 0.6, z: rz + 10, phase: 1.5 });
      return;
    }

    // Lush Manhattan rooftop garden on select residential/commercial mid-rises
    if ((cat === 1 || cat === 2 || cat === 5 || cat === 9) && w > 24 && d > 22 && rnd() < 0.24) {
      pushBox(arr, rx, ry + 0.2, rz, w * 0.66, 0.4, d * 0.66, 0.10, 0.26, 0.11, false);
      // Wooden pergola frame + planter beds
      pushBox(arr, rx - w * 0.16, ry + 0.7, rz - d * 0.14, 4.8, 1.0, 2.2, 0.40, 0.27, 0.16, false);
      pushBox(arr, rx + w * 0.16, ry + 0.7, rz + d * 0.14, 4.8, 1.0, 2.2, 0.40, 0.27, 0.16, false);
      trees.push({ x: rx - w * 0.18, y: ry + 0.4, z: rz + d * 0.16, scale: 0.72 + rnd() * 0.25, shade: rnd() });
      trees.push({ x: rx + w * 0.18, y: ry + 0.4, z: rz - d * 0.16, scale: 0.68 + rnd() * 0.22, shade: rnd() });
    }

    // Rooftop elevator / stairwell access bulkhead with skylight
    if (w > 18 && d > 16 && rnd() < 0.76) {
      const sx = rx + (rnd() - 0.5) * (w * 0.42);
      const sz = rz + (rnd() - 0.5) * (d * 0.42);
      pushBox(arr, sx, ry + 2.4, sz, 6.4, 4.8, 5.6, 0.29, 0.28, 0.30, false);
      pushBox(arr, sx, ry + 4.95, sz, 6.9, 0.35, 6.1, 0.22, 0.22, 0.25, false);
      pushBox(arr, sx, ry + 1.65, sz + 2.86, 2.0, 3.1, 0.18, 0.12, 0.13, 0.15, false);
    }

    // HVAC / Ventilation units with spinning rooftop exhaust fan hooks
    if (rnd() < 0.80 && w > 18) {
      const hvacW = 5.4 + rnd() * 3.8;
      const hvacD = 4.8 + rnd() * 3.2;
      const hvacH = 3.0 + rnd() * 2.2;
      const offX = (rnd() - 0.5) * Math.max(2, w - hvacW - 8);
      const offZ = (rnd() - 0.5) * Math.max(2, d - hvacD - 8);
      pushBox(arr, rx + offX, ry + hvacH * 0.5, rz + offZ, hvacW, hvacH, hvacD, 0.40, 0.42, 0.45, false);
      pushBox(arr, rx + offX, ry + hvacH + 0.35, rz + offZ, hvacW * 0.58, 0.7, hvacD * 0.58, 0.16, 0.17, 0.19, false);
      pushBox(arr, rx + offX + hvacW * 0.5 + 1.4, ry + 1.15, rz + offZ, 2.8, 1.1, 1.1, 0.46, 0.48, 0.52, false);
      if (hvacFans.length < 180) {
        hvacFans.push({ x: rx + offX, y: ry + hvacH + 0.78, z: rz + offZ, r: Math.min(hvacW, hvacD) * 0.28 });
      }
    }

    // Iconic wooden Manhattan water tower
    if ((cat === 1 || cat === 5 || cat === 7 || cat === 8) && rnd() < 0.62 && w > 18) {
      const offX = (rnd() - 0.5) * Math.max(2, w - 12);
      const offZ = (rnd() - 0.5) * Math.max(2, d - 12);
      addWaterTower(rx + offX, ry, rz + offZ, 0.88 + rnd() * 0.28);
    }

    // Rooftop skylight frame
    if (w > 22 && d > 20 && rnd() < 0.35) {
      const lx = rx + (rnd() - 0.5) * (w - 14);
      const lz = rz + (rnd() - 0.5) * (d - 14);
      pushBox(arr, lx, ry + 0.55, lz, 6.2, 1.1, 4.4, 0.18, 0.20, 0.24, false);
      pushBox(arr, lx, ry + 1.12, lz, 5.4, 0.18, 3.6, 0.55, 0.72, 0.88, false);
    }

    // Communications masts + pulsing red aviation beacons
    if (rnd() < 0.46) {
      const antH = 14 + rnd() * 24;
      const offX = (rnd() - 0.5) * (w - 8);
      const offZ = (rnd() - 0.5) * (d - 8);
      pushBox(arr, rx + offX, ry + antH * 0.5, rz + offZ, 0.48, antH, 0.48, 0.58, 0.60, 0.64, false);
      pushBox(arr, rx + offX, ry + antH * 0.72, rz + offZ, 2.2, 0.35, 0.35, 0.48, 0.50, 0.54, false);
      beacons.push({ x: rx + offX, y: ry + antH + 0.5, z: rz + offZ, phase: rnd() * 6.28 });
    }

    // Animated LED rooftop billboards in Midtown & commercial districts
    if ((cat === 2 || cat === 3 || cat === 6) && w > 24 && rnd() < 0.30 && billboards.length < 48) {
      const boardW = 16 + rnd() * 10;
      const boardH = 8.5 + rnd() * 4.5;
      const offX = (rnd() - 0.5) * Math.max(2, w - boardW - 8);
      const offZ = (rnd() - 0.5) * Math.max(2, d - 10);
      // Support frame
      pushBox(arr, rx + offX - boardW * 0.3, ry + 3.0, rz + offZ, 0.8, 6.0, 0.8, 0.18, 0.19, 0.21, false);
      pushBox(arr, rx + offX + boardW * 0.3, ry + 3.0, rz + offZ, 0.8, 6.0, 0.8, 0.18, 0.19, 0.21, false);
      billboards.push({
        x: rx + offX,
        y: ry + 6.0 + boardH * 0.5,
        z: rz + offZ,
        w: boardW,
        h: boardH,
        yaw: rnd() < 0.5 ? 0 : Math.PI * 0.5,
        variant: (rnd() * 4) | 0,
      });
    }

    // Interactive combat props on accessible rooftops
    if (ry < 185 && rnd() < 0.42) {
      const px = rx + (rnd() - 0.5) * Math.max(4, w - 12);
      const pz = rz + (rnd() - 0.5) * Math.max(4, d - 12);
      const r = rnd();
      addProp(r < 0.4 ? 'crate' : (r < 0.72 ? 'ac_prop' : 'barrel_explosive'), px, ry, pz, rnd() * 6.28);
    }
  }

  function addFacadeDetails(bx, bz, w, d, h, cat) {
    // Detailed ground-floor retail storefronts, awnings, doors & blade signs
    if (w > 16 && d > 14) {
      const lobbyH = Math.min(7.8, h * 0.22);
      const awnCol = AWNING_PALETTE[(rnd() * AWNING_PALETTE.length) | 0];
      const signCol = SIGN_PALETTE[(rnd() * SIGN_PALETTE.length) | 0];

      for (const side of [-1, 1]) {
        if (side === -1 && rnd() < 0.4) continue;
        const cz = bz + side * (d * 0.5 + 1.55);
        // Sloped canvas awning with thin front valance trim
        pushBox(arr, bx, lobbyH, cz, Math.min(18, w * 0.58), 0.55, 3.1, awnCol[0], awnCol[1], awnCol[2], false);
        pushBox(arr, bx, lobbyH - 0.45, bz + side * (d * 0.5 + 3.05), Math.min(18, w * 0.58), 0.65, 0.22,
                awnCol[0] * 0.85, awnCol[1] * 0.85, awnCol[2] * 0.85, false);
        // Warm illuminated shop display strip
        pushBox(arr, bx, 3.2, bz + side * (d * 0.5 + 0.14), Math.min(20, w * 0.66), 4.6, 0.25, 0.96, 0.86, 0.68, false);
        // Storefront doorway frame
        pushBox(arr, bx, 2.5, bz + side * (d * 0.5 + 0.22), 3.4, 4.4, 0.28, 0.10, 0.11, 0.13, false);

        // Projecting neon blade sign on commercial blocks
        if ((cat === 2 || cat === 3 || cat === 7) && rnd() < 0.45) {
          const sx = bx + (rnd() < 0.5 ? -1 : 1) * (w * 0.34);
          pushBox(arr, sx, lobbyH + 3.2, bz + side * (d * 0.5 + 1.6), 0.42, 4.8, 2.2,
                  signCol[0] * 1.15, signCol[1] * 1.15, signCol[2] * 1.15, false);
        }
      }
    }

    // Horizontal architectural ledges / limestone belt courses
    if (h > 34) {
      const ledgeCount = h > 180 ? 4 : (h > 95 ? 2 : 1);
      for (let i = 1; i <= ledgeCount; i++) {
        const ly = (h * i) / (ledgeCount + 0.35);
        pushBox(arr, bx, ly, bz, w + 1.25, 1.15, d + 1.25, 0.28, 0.27, 0.29, false);
      }
      // Classic projecting roof cornice lip
      pushBox(arr, bx, h - 0.85, bz, w + 1.9, 1.7, d + 1.9, 0.31, 0.30, 0.32, false);
    }

    // Vertical structural pilasters on tall office/glass towers
    if ((cat === 6 || cat === 3 || cat === 9) && h > 90 && w > 28) {
      const pCount = 3;
      for (let i = -1; i <= 1; i++) {
        const px = bx + i * (w * 0.32);
        pushBox(arr, px, h * 0.5, bz + d * 0.5 + 0.28, 1.1, h - 2, 0.55, 0.22, 0.24, 0.28, false);
        pushBox(arr, px, h * 0.5, bz - d * 0.5 - 0.28, 1.1, h - 2, 0.55, 0.22, 0.24, 0.28, false);
      }
      void pCount;
    }

    // Detailed multi-story iron fire escapes on residential & brick mid-rises
    if ((cat === 1 || cat === 5 || cat === 7) && h >= 28 && h <= 130 && rnd() < 0.72) {
      const faceSide = rnd() < 0.5 ? 1 : -1;
      const fx = bx + (rnd() < 0.5 ? -w * 0.14 : w * 0.14);
      const fz = bz + faceSide * (d * 0.5 + 1.2);
      const floors = Math.min(8, Math.floor((h - 10) / 10.5));
      for (let f = 1; f <= floors; f++) {
        const fy = 9 + f * 10.5;
        // Landing grate
        pushBox(arr, fx, fy, fz, 7.6, 0.32, 2.2, 0.11, 0.12, 0.14, false);
        // Front & side safety rails
        pushBox(arr, fx, fy + 1.15, fz + faceSide * 1.0, 7.6, 0.22, 0.18, 0.11, 0.12, 0.14, false);
        pushBox(arr, fx - 3.7, fy + 0.65, fz + faceSide * 1.0, 0.18, 1.1, 0.18, 0.11, 0.12, 0.14, false);
        pushBox(arr, fx + 3.7, fy + 0.65, fz + faceSide * 1.0, 0.18, 1.1, 0.18, 0.11, 0.12, 0.14, false);
        // Zigzag connecting stair stringer
        if (f < floors) {
          const lx = fx + (f % 2 ? 2.1 : -2.1);
          pushBox(arr, lx, fy + 5.2, fz, 0.32, 10.6, 0.32, 0.11, 0.12, 0.14, false);
        }
      }
    }

    // Industrial exterior standpipes
    if ((cat === 4 || cat === 8) && rnd() < 0.72) {
      const px = bx + (w * 0.5 + 0.45);
      pushBox(arr, px, h * 0.48, bz + d * 0.22, 0.7, h * 0.9, 0.7, 0.36, 0.38, 0.40, false);
      pushBox(arr, px, h * 0.48, bz - d * 0.22, 0.7, h * 0.9, 0.7, 0.36, 0.38, 0.40, false);
    }
  }

  function buildArchitecturalBuilding(cx, cz, w, d, h, cat) {
    // Rich sophisticated Manhattan palette (muted warm limestone, terracotta, brick, slate glass)
    let r = 0.22, g = 0.22, b = 0.24;
    if (cat === 1)      { r = 0.36; g = 0.24; b = 0.19; } // Brownstone
    else if (cat === 2) { r = 0.26; g = 0.30; b = 0.36; } // Modern commercial
    else if (cat === 3) { r = 0.42; g = 0.38; b = 0.33; } // Limestone office
    else if (cat === 4) { r = 0.25; g = 0.23; b = 0.22; } // Industrial loft
    else if (cat === 5) { r = 0.42; g = 0.19; b = 0.16; } // Red brick apt
    else if (cat === 6) { r = 0.14; g = 0.24; b = 0.36; } // Blue-silver glass skyscraper
    else if (cat === 7) { r = 0.30; g = 0.28; b = 0.27; } // Retail / tenement
    else if (cat === 8) { r = 0.34; g = 0.31; b = 0.28; } // Masonry commercial
    else if (cat === 9) { r = 0.35; g = 0.37; b = 0.42; } // Signature modern tower

    // Multi-tiered setback skyscraper massing for tall towers
    if (h > 145 && w > 26 && d > 22 && rnd() < 0.78) {
      const h1 = h * 0.56;
      const h2 = h * 0.27;
      const h3 = h - h1 - h2;
      pushBox(arr, cx, h1 * 0.5, cz, w, h1, d, r, g, b, true, undefined, cat);
      addCollider(cx, cz, w, d, h1);
      addFacadeDetails(cx, cz, w, d, h1, cat);

      const w2 = w * 0.76, d2 = d * 0.76;
      pushBox(arr, cx, h1 + h2 * 0.5, cz, w2, h2, d2, r * 1.07, g * 1.07, b * 1.07, true, undefined, cat);
      addCollider(cx, cz, w2, d2, h1 + h2, h1);
      pushBox(arr, cx, h1 + 0.5, cz, w2 + 1.4, 1.0, d2 + 1.4, 0.32, 0.33, 0.36, false);

      const w3 = w * 0.52, d3 = d * 0.52;
      pushBox(arr, cx, h1 + h2 + h3 * 0.5, cz, w3, h3, d3, r * 1.14, g * 1.14, b * 1.14, true, undefined, cat);
      addCollider(cx, cz, w3, d3, h, h1 + h2);
      pushBox(arr, cx, h1 + h2 + 0.5, cz, w3 + 1.2, 1.0, d3 + 1.2, 0.35, 0.36, 0.40, false);

      // Sleek illuminated crown band & optional spire on glass supertalls
      if (h > 230 && rnd() < 0.55) {
        pushBox(arr, cx, h + 1.2, cz, w3 + 0.6, 2.2, d3 + 0.6, 0.75, 0.84, 0.96, false);
        pushBox(arr, cx, h + 22, cz, 1.4, 42, 1.4, 0.72, 0.76, 0.82, false);
        beacons.push({ x: cx, y: h + 44, z: cz, phase: rnd() * 6.28 });
      }
      addRooftopDetails(cx, h, cz, w3, d3, cat);
    } else {
      pushBox(arr, cx, h * 0.5, cz, w, h, d, r, g, b, true, undefined, cat);
      addCollider(cx, cz, w, d, h);
      addFacadeDetails(cx, cz, w, d, h, cat);
      addRooftopDetails(cx, h, cz, w, d, cat);
    }
  }

  /* ---------- 1. City Blocks, Alleys, Street Furniture & Sidewalk Trees ---------- */
  let craneCount = 0;
  for (let a = 0; a < NAVE - 1; a++) {
    for (let s = 0; s < NST - 1; s++) {
      const bx = (a - (NAVE - 1) / 2) * AVE + AVE / 2;
      const bz = (s - (NST - 1) / 2) * ST + ST / 2;
      const cx = bx + centreX(bz);
      if (!onLand(cx, bz)) continue;
      if (inPark(cx - centreX(bz), bz)) continue;

      const bw = AVE - AVE_W, bd = ST - ST_W;

      // Raised concrete sidewalk slab with subtle curb lip
      pushBox(arr, cx, 0.16, bz, bw + 6.8, 0.32, bd + 6.8, 0.28, 0.28, 0.30, false);

      const dMid = Math.hypot(cx * 1.25, bz + 200) / 1200;
      const dFin = Math.hypot(cx * 1.25, bz + 1980) / 900;
      const boost = Math.max(0, 1 - Math.min(dMid, dFin));
      const tall = lerp(75, 480, Math.pow(boost, 0.80));

      // Ornate streetlamps, traffic signals, hydrants, trash bins, newspaper boxes & trees
      const corners = [
        [cx - bw * 0.5 - 2.3, bz - bd * 0.5 - 2.3, -1, -1],
        [cx + bw * 0.5 + 2.3, bz - bd * 0.5 - 2.3,  1, -1],
        [cx - bw * 0.5 - 2.3, bz + bd * 0.5 + 2.3, -1,  1],
        [cx + bw * 0.5 + 2.3, bz + bd * 0.5 + 2.3,  1,  1],
      ];
      for (let ci = 0; ci < corners.length; ci++) {
        const [lx, lz, sxDir, szDir] = corners[ci];
        if (!onLand(lx, lz)) continue;

        // Ornate NYC cast-iron streetlight (pedestal base, tapered pole, curved arm, lantern)
        pushBox(arr, lx, 0.65, lz, 0.62, 1.3, 0.62, 0.14, 0.16, 0.18, false);
        pushBox(arr, lx, 5.1, lz, 0.32, 8.2, 0.32, 0.16, 0.18, 0.20, false);
        pushBox(arr, lx + sxDir * 0.85, 9.2, lz, 1.75, 0.24, 0.24, 0.16, 0.18, 0.20, false);
        pushBox(arr, lx + sxDir * 1.55, 8.85, lz, 0.85, 0.55, 0.72, 2.8, 2.4, 1.6, false);

        // Traffic signal gantry + animated signal head metadata synced to traffic simulation
        if ((a + s + ci) % 3 === 0) {
          pushBox(arr, lx, 6.4, lz + szDir * 2.0, 0.26, 0.26, 4.0, 0.14, 0.16, 0.18, false);
          pushBox(arr, lx, 5.9, lz + szDir * 3.7, 0.52, 1.45, 0.52, 0.10, 0.10, 0.12, false);
          if (signalHeads.length < 180) {
            signalHeads.push({
              x: lx,
              y: 5.9,
              z: lz + szDir * 3.7,
              axis: (ci % 2 === 0) ? 'z' : 'x',
              phaseOffset: (a + s) % 2,
            });
          }
        }

        // Red NYC fire hydrant on corners
        if (ci === 1 && rnd() < 0.55) {
          pushBox(arr, lx - sxDir * 1.8, 0.65, lz, 0.45, 1.1, 0.45, 0.78, 0.14, 0.12, false);
          pushBox(arr, lx - sxDir * 1.8, 1.25, lz, 0.58, 0.25, 0.58, 0.82, 0.16, 0.14, false);
        }

        // Newspaper boxes (classic blue/red/yellow trio)
        if (ci === 2 && rnd() < 0.32) {
          pushBox(arr, lx - sxDir * 2.6, 0.65, lz, 0.75, 1.2, 0.7, 0.15, 0.36, 0.68, false);
          pushBox(arr, lx - sxDir * 3.5, 0.65, lz, 0.75, 1.2, 0.7, 0.76, 0.18, 0.16, false);
          pushBox(arr, lx - sxDir * 4.4, 0.65, lz, 0.75, 1.2, 0.7, 0.85, 0.66, 0.14, false);
        }

        // Bus stop shelter with bench & ad frame
        if (ci === 0 && rnd() < 0.36) {
          pushBox(arr, lx - sxDir * 4.6, 1.9, lz, 4.4, 3.6, 0.18, 0.30, 0.38, 0.48, false);
          pushBox(arr, lx - sxDir * 4.6, 3.7, lz + szDir * 0.9, 4.8, 0.24, 2.3, 0.18, 0.20, 0.24, false);
          pushBox(arr, lx - sxDir * 4.6, 0.68, lz + szDir * 0.7, 3.0, 0.45, 0.85, 0.42, 0.30, 0.19, false);
          // Side ad lightbox
          pushBox(arr, lx - sxDir * 6.8, 1.9, lz + szDir * 0.85, 0.20, 2.6, 1.8, 1.2, 1.35, 1.6, false);
        } else if (rnd() < 0.34) {
          // Sidewalk bench + green/black mesh trash bin
          pushBox(arr, lx - sxDir * 2.5, 0.52, lz, 2.6, 0.70, 0.95, 0.46, 0.30, 0.18, false);
          pushBox(arr, lx - sxDir * 4.7, 0.68, lz, 0.72, 1.15, 0.72, 0.14, 0.30, 0.20, false);
        }

        // Sidewalk street trees (real organic InstancedMesh canopies added via `trees`!)
        if (ci === 3 && rnd() < 0.55 && trees.length < 480) {
          const tx = lx - sxDir * 5.8;
          const tz = lz;
          if (onLand(tx, tz)) {
            // Iron tree grate
            pushBox(arr, tx, 0.34, tz, 2.4, 0.06, 2.4, 0.18, 0.16, 0.14, false);
            trees.push({ x: tx, y: 0.32, z: tz, scale: 0.82 + rnd() * 0.35, shade: rnd() });
          }
        }
      }

      // Occasional construction zone / interactive barrier
      if (rnd() < 0.16 && onLand(cx, bz + bd * 0.5 + 3.2)) {
        const cz = bz + bd * 0.5 + 3.2;
        pushBox(arr, cx - 3, 0.8, cz, 2.4, 1.4, 0.8, 1.0, 0.44, 0.08, false);
        pushBox(arr, cx + 3, 0.8, cz, 2.4, 1.4, 0.8, 1.0, 0.44, 0.08, false);
        addProp('barrier', cx, 0.32, cz, 0);
        addProp('barrel_explosive', cx + 5.5, 0.32, cz, 0);
      }

      // Subtle rising NYC manhole steam vents along avenues
      if (rnd() < 0.18 && steamVents.length < 42) {
        steamVents.push({
          x: cx + bw * 0.5 + 5.2,
          y: 0.2,
          z: bz + (rnd() - 0.5) * bd * 0.5,
          phase: rnd() * 6.28,
        });
      }

      // Split ~58% of blocks into two buildings with a genuine navigable ALLEY between them!
      const splitBlock = rnd() < 0.58;
      if (splitBlock) {
        const alleyW = 11.5 + rnd() * 4.0;
        const wEach = (bw - alleyW) * 0.5;
        const ox1 = -(alleyW * 0.5 + wEach * 0.5);
        const ox2 =  (alleyW * 0.5 + wEach * 0.5);

        const alleyX = cx;
        alleys.push({ x: alleyX, z: bz, w: alleyW, d: bd });
        pushBox(arr, alleyX, 4.2, bz, 0.4, 0.4, 0.4, 2.6, 1.8, 0.7, false);
        if (rnd() < 0.65) addProp('dumpster', alleyX - alleyW * 0.22, 0.32, bz + (rnd() - 0.5) * bd * 0.5, 0);
        if (rnd() < 0.55) addProp('crate', alleyX + alleyW * 0.22, 0.32, bz + (rnd() - 0.5) * bd * 0.4, rnd() * 3.14);
        if (rnd() < 0.35) addProp('junction_box', alleyX - alleyW * 0.32, 0.32, bz - bd * 0.2, 0);

        for (const ox of [ox1, ox2]) {
          if (!onLand(cx + ox, bz)) continue;
          const d = bd * (0.82 + rnd() * 0.14);
          const h = clamp(tall * (0.42 + rnd() * 1.05), 38, 480);
          const cat = pickCategory(h, rnd);
          buildArchitecturalBuilding(cx + ox, bz, wEach, d, h, cat);
        }
      } else {
        if (!onLand(cx, bz)) continue;
        const w = bw * (0.84 + rnd() * 0.12);
        const d = bd * (0.82 + rnd() * 0.14);
        const h = clamp(tall * (0.48 + rnd() * 1.12), 42, 520);
        const cat = pickCategory(h, rnd);
        buildArchitecturalBuilding(cx, bz, w, d, h, cat);
        // Place occasional construction crane on tall midtown towers
        if (h > 250 && craneCount < 6 && rnd() < 0.16) {
          addConstructionCrane(cx + w * 0.18, h, bz, 50 + rnd() * 20, 48 + rnd() * 24);
          craneCount++;
        }
      }
    }
  }

  /* ---------- 2. Enterable Interior / Hideout Arenas ---------- */
  const interiorSpecs = [
    { name: 'Red Hook Warehouse Interior',   type: 'warehouse', x: -300, z: -620, w: 34, d: 44, h: 22 },
    { name: 'Midtown Cargo Depot Interior',  type: 'warehouse', x:  300, z:  124, w: 34, d: 44, h: 22 },
    { name: "Hell's Kitchen Underpass",      type: 'bunker',    x: -300, z:  372, w: 34, d: 44, h: 20 },
    { name: 'Financial Exo-Lab Hangar',      type: 'hangar',    x:  150, z: -992, w: 36, d: 46, h: 24 },
    { name: 'SoHo Gallery Atrium Lobby',     type: 'lobby',     x: -150, z: -496, w: 34, d: 42, h: 22 },
  ];

  for (const spec of interiorSpecs) {
    const ix = spec.x + centreX(spec.z);
    const iz = spec.z;
    if (!onLand(ix, iz)) continue;

    const wallT = 2.0, doorW = 16.0, doorH = 12.0;
    const sideW = (spec.w - doorW) * 0.5;
    pushBox(arr, ix, 0.25, iz, spec.w, 0.5, spec.d, 0.18, 0.19, 0.22, false);
    pushBox(arr, ix - spec.w * 0.28, spec.h, iz, spec.w * 0.44, 1.4, spec.d, 0.26, 0.27, 0.30, false);
    pushBox(arr, ix + spec.w * 0.28, spec.h, iz, spec.w * 0.44, 1.4, spec.d, 0.26, 0.27, 0.30, false);
    addCollider(ix - spec.w * 0.28, iz, spec.w * 0.44, spec.d, spec.h + 0.7, spec.h - 0.7);
    addCollider(ix + spec.w * 0.28, iz, spec.w * 0.44, spec.d, spec.h + 0.7, spec.h - 0.7);

    pushBox(arr, ix, spec.h - 0.8, iz - 6, 12, 0.4, 1.2, 2.2, 2.4, 2.8, false);
    pushBox(arr, ix, spec.h - 0.8, iz + 6, 12, 0.4, 1.2, 2.2, 2.4, 2.8, false);

    const colW = spec.type === 'lobby' ? [0.36, 0.32, 0.28] : [0.24, 0.23, 0.25];
    pushBox(arr, ix - spec.w * 0.5 + wallT * 0.5, spec.h * 0.5, iz, wallT, spec.h, spec.d, colW[0], colW[1], colW[2], true, undefined, 4);
    pushBox(arr, ix + spec.w * 0.5 - wallT * 0.5, spec.h * 0.5, iz, wallT, spec.h, spec.d, colW[0], colW[1], colW[2], true, undefined, 4);
    addCollider(ix - spec.w * 0.5 + wallT * 0.5, iz, wallT, spec.d, spec.h);
    addCollider(ix + spec.w * 0.5 - wallT * 0.5, iz, wallT, spec.d, spec.h);

    for (const dirZ of [-1, 1]) {
      const wz = iz + dirZ * (spec.d * 0.5 - wallT * 0.5);
      pushBox(arr, ix - spec.w * 0.5 + sideW * 0.5, spec.h * 0.5, wz, sideW, spec.h, wallT, colW[0], colW[1], colW[2], true, undefined, 4);
      pushBox(arr, ix + spec.w * 0.5 - sideW * 0.5, spec.h * 0.5, wz, sideW, spec.h, wallT, colW[0], colW[1], colW[2], true, undefined, 4);
      pushBox(arr, ix, doorH + (spec.h - doorH) * 0.5, wz, doorW, spec.h - doorH, wallT, colW[0], colW[1], colW[2], false);
      addCollider(ix - spec.w * 0.5 + sideW * 0.5, wz, sideW, wallT, spec.h);
      addCollider(ix + spec.w * 0.5 - sideW * 0.5, wz, sideW, wallT, spec.h);
      addCollider(ix, wz, doorW, wallT, spec.h, doorH);
    }

    for (const px of [-12, 12]) {
      pushBox(arr, ix + px, spec.h * 0.5, iz, 2.2, spec.h, 2.2, 0.30, 0.31, 0.34, false);
      addCollider(ix + px, iz, 2.2, 2.2, spec.h);
    }
    addProp('crate', ix - 6, 0.5, iz - 5, 0.2);
    addProp('barrel_explosive', ix + 6, 0.5, iz + 5, 0);
    addProp('barrel_explosive', ix - 7, 0.5, iz + 6, 0);
    addProp('junction_box', ix + 15, 0.5, iz, 0);

    hideoutSites.push({
      name: spec.name, type: spec.type,
      x: ix, y: 0.5, z: iz, w: spec.w, d: spec.d, h: spec.h,
      isInterior: true,
    });
  }

  /* ---------- 3. Iconic Sculpted Landmark Towers ---------- */
  for (const L of LANDMARKS) {
    const cx = L.x + centreX(L.z);
    const cz = L.z;
    const r = L.col[0] * 1.45, g = L.col[1] * 1.45, b = L.col[2] * 1.45;

    // Podium base
    pushBox(arr, cx, 18, cz, L.w * 1.06, 36, L.d * 1.06, r * 0.92, g * 0.92, b * 0.92, true, undefined, 9);
    // Main shaft
    pushBox(arr, cx, L.h * 0.5, cz, L.w, L.h, L.d, r, g, b, true, undefined, 9);
    // Vertical architectural corner buttresses
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        pushBox(arr, cx + sx * L.w * 0.48, L.h * 0.48, cz + sz * L.d * 0.48, 3.2, L.h * 0.96, 3.2, r * 1.12, g * 1.12, b * 1.12, false);
      }
    }
    // Stepped Art Deco / modern setbacks
    pushBox(arr, cx, L.h + 18, cz, L.w * 0.70, 36, L.d * 0.70, r * 1.08, g * 1.08, b * 1.08, true, undefined, 9);
    pushBox(arr, cx, L.h + 36, cz, L.w * 0.74, 2.2, L.d * 0.74, 0.92, 0.85, 0.70, false);

    if (L.name === 'Chrysler') {
      // Gleaming terraced steel Art Deco arches
      for (let t = 0; t < 4; t++) {
        const s = 0.56 - t * 0.11;
        pushBox(arr, cx, L.h + 40 + t * 14, cz, L.w * s, 14, L.d * s, 0.76, 0.80, 0.86, false);
      }
      pushBox(arr, cx, L.h + 96 + L.spire * 0.35, cz, 2.2, L.spire * 0.7, 2.2, 0.88, 0.90, 0.95, false);
      beacons.push({ x: cx, y: L.h + 96 + L.spire * 0.72, z: cz, phase: 0.4 });
    } else if (L.name === 'One WTC') {
      // Tapered blue-glass obelisk + communication ring + spire
      pushBox(arr, cx, L.h + 48, cz, L.w * 0.54, 24, L.d * 0.54, 0.24, 0.42, 0.62, true, undefined, 6);
      pushBox(arr, cx, L.h + 61, cz, L.w * 0.42, 4.0, L.d * 0.42, 0.72, 0.84, 0.96, false);
      pushBox(arr, cx, L.h + 63 + L.spire * 0.45, cz, 2.4, L.spire * 0.9, 2.4, 0.82, 0.88, 0.95, false);
      beacons.push({ x: cx, y: L.h + 63 + L.spire * 0.92, z: cz, phase: 1.1 });
    } else if (L.spire > 0) {
      // Empire State classic illuminated crown & needle mast
      pushBox(arr, cx, L.h + 36 + L.spire * 0.28, cz, L.w * 0.34, L.spire * 0.56, L.d * 0.34, r * 1.18, g * 1.18, b * 1.18, true, undefined, 9);
      pushBox(arr, cx, L.h + 36 + L.spire * 0.58, cz, L.w * 0.22, 6, L.d * 0.22, 0.96, 0.88, 0.68, false);
      pushBox(arr, cx, L.h + 36 + L.spire * 0.88, cz, 2.4, L.spire * 0.62, 2.4, 0.88, 0.86, 0.80, false);
      beacons.push({ x: cx, y: L.h + 36 + L.spire * 1.2, z: cz, phase: 0.0 });
    } else {
      // Rooftop observation terrace & illuminated crown trim
      pushBox(arr, cx, L.h + 38, cz, L.w * 0.50, 4, L.d * 0.50, 0.86, 0.82, 0.72, false);
      beacons.push({ x: cx, y: L.h + 44, z: cz, phase: rnd() * 6.28 });
    }

    addCollider(cx, cz, L.w, L.d, L.h + 36);
  }

  /* ---------- 4. Monumental Suspension Bridges (Brooklyn / Williamsburg inspired) ---------- */
  function addSuspensionBridge(bz, eastSide) {
    const startX = centreX(bz) + eastSide * (halfWidth(bz) - 10);
    const spanLen = 780;
    const deckY = 48;
    const deckW = 28;
    const dir = eastSide;
    const tower1X = startX + dir * 210;
    const tower2X = startX + dir * 560;
    const midX = startX + dir * (spanLen * 0.5);

    // Steel truss road deck + edge barrier rails
    pushBox(arr, midX, deckY, bz, spanLen, 3.2, deckW, 0.20, 0.21, 0.24, false);
    pushBox(arr, midX, deckY + 2.2, bz - deckW * 0.48, spanLen, 1.8, 0.8, 0.34, 0.35, 0.38, false);
    pushBox(arr, midX, deckY + 2.2, bz + deckW * 0.48, spanLen, 1.8, 0.8, 0.34, 0.35, 0.38, false);

    // Twin limestone Gothic suspension towers
    for (const tx of [tower1X, tower2X]) {
      pushBox(arr, tx, 24, bz, 20, 48, 38, 0.34, 0.32, 0.29, false); // river pier
      pushBox(arr, tx, 95, bz - 12, 12, 136, 9, 0.42, 0.39, 0.35, false);
      pushBox(arr, tx, 95, bz + 12, 12, 136, 9, 0.42, 0.39, 0.35, false);
      pushBox(arr, tx, 108, bz, 10, 12, 24, 0.40, 0.37, 0.33, false);
      pushBox(arr, tx, 158, bz, 13, 14, 34, 0.44, 0.40, 0.36, false);
      beacons.push({ x: tx, y: 168, z: bz - 12, phase: 0.2 });
      beacons.push({ x: tx, y: 168, z: bz + 12, phase: 0.2 });
    }

    // Parabolic main suspension cables + vertical suspender wires
    const cableSegs = 18;
    for (const sz of [-12, 12]) {
      for (let i = 0; i < cableSegs; i++) {
        const u = i / (cableSegs - 1);
        const cx = lerp(startX, startX + dir * spanLen, u);
        let cy;
        if (cx < Math.min(tower1X, tower2X)) {
          const t = Math.abs(cx - startX) / 210;
          cy = lerp(deckY + 4, 156, t * t);
        } else if (cx > Math.max(tower1X, tower2X)) {
          const t = Math.abs(startX + dir * spanLen - cx) / 220;
          cy = lerp(deckY + 4, 156, t * t);
        } else {
          const spanU = (cx - Math.min(tower1X, tower2X)) / 350 - 0.5;
          cy = 62 + spanU * spanU * 4 * 94;
        }
        pushBox(arr, cx, cy, bz + sz, spanLen / cableSegs + 2, 1.5, 1.5, 0.42, 0.43, 0.45, false);
        // Vertical suspender wire down to deck
        if (i > 0 && i < cableSegs - 1) {
          const h = Math.max(2, cy - deckY);
          pushBox(arr, cx, deckY + h * 0.5, bz + sz, 0.38, h, 0.38, 0.36, 0.37, 0.40, false);
          // Warm bridge necklace lamp bulb along main cable
          pushBox(arr, cx, cy + 1.4, bz + sz, 0.85, 0.85, 0.85, 2.4, 1.9, 1.1, false);
        }
      }
    }
  }
  addSuspensionBridge(-980, 1);   // East River Bridge (Brooklyn-inspired)
  addSuspensionBridge(-320, -1);  // West Hudson Crossing

  /* ---------- 5. Distant Waterfront Skyline Silhouette (Brooklyn / NJ Shores) ---------- */
  for (const shoreSide of [-1, 1]) {
    for (let z = -ISL_Z * 1.15; z <= ISL_Z * 1.15; z += 130 + rnd() * 70) {
      const distX = ISL_X * 1.85 + 780 + rnd() * 480;
      const sx = shoreSide * distX;
      const sw = 54 + rnd() * 90;
      const sd = 54 + rnd() * 82;
      const sh = 65 + Math.pow(rnd(), 1.3) * 320;
      const cat = (rnd() < 0.45) ? 6 : ((rnd() < 0.72) ? 3 : 2);
      pushBox(arr, sx, sh * 0.5, z, sw, sh, sd, 0.22, 0.25, 0.30, true, undefined, cat);
      if (sh > 180 && rnd() < 0.55) {
        pushBox(arr, sx, sh + 22, z, sw * 0.58, 44, sd * 0.58, 0.26, 0.29, 0.34, true, undefined, cat);
      }
    }
  }

  /* ---------- 6. Central Park Organic Trees ---------- */
  for (let z = -ISL_Z; z < ISL_Z; z += ST) {
    const hw = halfWidth(z + ST * 0.5); if (hw <= 0) continue;
    const c = centreX(z + ST * 0.5);
    for (let x = c - hw; x < c + hw; x += 34) {
      const w = Math.min(34, c + hw - x);
      const park = inPark(x + w * 0.5 - c, z + ST * 0.5);
      if (park && rnd() < 0.58 && trees.length < 620) {
        const tx = x + w * 0.5 + (rnd() - 0.5) * 18;
        const tz = z + ST * 0.5 + (rnd() - 0.5) * 38;
        trees.push({ x: tx, y: 0.0, z: tz, scale: 1.0 + rnd() * 0.7, shade: rnd() });
      }
    }
  }

  return {
    arr,
    buildings,
    alleys,
    hideoutSites,
    interactiveProps,
    trees,
    steamVents,
    billboards,
    beacons,
    hvacFans,
    signalHeads,
  };
}

function pickCategory(h, rnd) {
  const n = rnd();
  if (h > 340) return n < 0.48 ? 6 : (n < 0.80 ? 3 : 9);
  if (h > 210) return n < 0.48 ? 2 : 6;
  if (h < 72)  return n < 0.45 ? 7 : (n < 0.8 ? 4 : 8);
  return n < 0.30 ? 5 : (n < 0.65 ? 1 : 8);
}
