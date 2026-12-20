/**
 * cityBuilder.js
 * Procedural Manhattan Architecture, Alleys, Rooftops, Streets,
 * Enterable Interiors, and Interactive Environmental Props.
 *
 * Uses static vertex batching into `arr` (world city mesh) so rich architectural
 * detail adds zero extra WebGL draw calls.
 */

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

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
  let propIdCounter = 1;

  const addCollider = (x, z, w, d, h, minY = 0, meta = null) => {
    const bb = { x, z, w, d, h, minY, meta };
    buildings.push(bb);
    return bb;
  };

  const addProp = (type, x, y, z, yaw = 0) => {
    const defs = {
      crate:           { w: 2.2, h: 2.0, d: 2.2, hp: 35,  mass: 1.0, throwable: true,  breakable: true,  explosive: false },
      barrel_explosive:{ w: 1.6, h: 2.3, d: 1.6, hp: 20,  mass: 0.9, throwable: true,  breakable: true,  explosive: true  },
      ac_prop:         { w: 2.6, h: 1.9, d: 2.2, hp: 50,  mass: 1.3, throwable: true,  breakable: true,  explosive: false },
      junction_box:    { w: 1.8, h: 2.4, d: 1.2, hp: 25,  mass: 2.0, throwable: false, breakable: true,  explosive: true  },
      barrier:         { w: 3.6, h: 1.6, d: 1.0, hp: 40,  mass: 1.2, throwable: true,  breakable: true,  explosive: false },
      dumpster:        { w: 3.4, h: 2.2, d: 2.2, hp: 90,  mass: 2.2, throwable: true,  breakable: false, explosive: false },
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
      state: 'idle', // idle | held | thrown | broken
      webbed: 0,
      respawnT: 0,
      flash: 0,
    });
  };

  /* ---------- Helper Builders for Architectural Details ---------- */
  function addRooftopDetails(rx, ry, rz, w, d, cat, isTiered) {
    // Parapet railing around roof perimeter (thin low rim, non-blocking)
    const pw = 0.6, ph = 1.1;
    pushBox(arr, rx, ry + ph * 0.5, rz - d * 0.5 + pw * 0.5, w, ph, pw, 0.24, 0.24, 0.27, false);
    pushBox(arr, rx, ry + ph * 0.5, rz + d * 0.5 - pw * 0.5, w, ph, pw, 0.24, 0.24, 0.27, false);
    pushBox(arr, rx - w * 0.5 + pw * 0.5, ry + ph * 0.5, rz, pw, ph, d - pw * 2, 0.24, 0.24, 0.27, false);
    pushBox(arr, rx + w * 0.5 - pw * 0.5, ry + ph * 0.5, rz, pw, ph, d - pw * 2, 0.24, 0.24, 0.27, false);

    // Helipad on tall modern skyscrapers
    if ((cat === 6 || cat === 3 || cat === 9) && w > 38 && d > 32 && rnd() < 0.55) {
      pushBox(arr, rx, ry + 0.12, rz, 22, 0.24, 22, 0.25, 0.27, 0.30, false);
      pushBox(arr, rx, ry + 0.25, rz, 14, 0.10, 2.0, 0.95, 0.85, 0.20, false);
      pushBox(arr, rx - 4.5, ry + 0.25, rz, 2.0, 0.10, 10, 0.95, 0.85, 0.20, false);
      pushBox(arr, rx + 4.5, ry + 0.25, rz, 2.0, 0.10, 10, 0.95, 0.85, 0.20, false);
      return;
    }

    // Rooftop stairwell access bulkhead
    if (w > 20 && d > 18 && rnd() < 0.7) {
      const sx = rx + (rnd() - 0.5) * (w * 0.45);
      const sz = rz + (rnd() - 0.5) * (d * 0.45);
      pushBox(arr, sx, ry + 2.2, sz, 6.2, 4.4, 5.4, 0.26, 0.25, 0.27, false);
      // Service door
      pushBox(arr, sx, ry + 1.6, sz + 2.75, 2.0, 3.0, 0.15, 0.12, 0.13, 0.15, false);
    }

    // HVAC / Ventilation units
    if (rnd() < 0.78 && w > 18) {
      const hvacW = 5.5 + rnd() * 4;
      const hvacD = 5.0 + rnd() * 3.5;
      const hvacH = 3.2 + rnd() * 2.5;
      const offX = (rnd() - 0.5) * Math.max(2, w - hvacW - 8);
      const offZ = (rnd() - 0.5) * Math.max(2, d - hvacD - 8);
      pushBox(arr, rx + offX, ry + hvacH * 0.5, rz + offZ, hvacW, hvacH, hvacD, 0.34, 0.36, 0.39, false);
      pushBox(arr, rx + offX, ry + hvacH + 0.4, rz + offZ, hvacW * 0.6, 0.8, hvacD * 0.6, 0.15, 0.16, 0.18, false);
      // Duct pipe
      pushBox(arr, rx + offX + hvacW * 0.5 + 1.5, ry + 1.2, rz + offZ, 3.0, 1.2, 1.2, 0.42, 0.44, 0.48, false);
    }

    // Wooden / steel water tower on residential/brick buildings
    if ((cat === 1 || cat === 5 || cat === 7) && rnd() < 0.65 && w > 18) {
      const tankW = 4.8 + rnd() * 1.8;
      const tankH = 7.2 + rnd() * 2.5;
      const offX = (rnd() - 0.5) * Math.max(2, w - tankW - 8);
      const offZ = (rnd() - 0.5) * Math.max(2, d - tankW - 8);
      pushBox(arr, rx + offX - tankW * 0.3, ry + 2.0, rz + offZ - tankW * 0.3, 0.5, 4.0, 0.5, 0.14, 0.14, 0.16, false);
      pushBox(arr, rx + offX + tankW * 0.3, ry + 2.0, rz + offZ - tankW * 0.3, 0.5, 4.0, 0.5, 0.14, 0.14, 0.16, false);
      pushBox(arr, rx + offX - tankW * 0.3, ry + 2.0, rz + offZ + tankW * 0.3, 0.5, 4.0, 0.5, 0.14, 0.14, 0.16, false);
      pushBox(arr, rx + offX + tankW * 0.3, ry + 2.0, rz + offZ + tankW * 0.3, 0.5, 4.0, 0.5, 0.14, 0.14, 0.16, false);
      pushBox(arr, rx + offX, ry + 4.0 + tankH * 0.5, rz + offZ, tankW, tankH, tankW, 0.42, 0.28, 0.18, false);
      pushBox(arr, rx + offX, ry + 4.0 + tankH + 1.0, rz + offZ, tankW * 1.08, 2.0, tankW * 1.08, 0.22, 0.23, 0.26, false);
    }

    // Satellite dish or chimney
    if (rnd() < 0.45) {
      const dx = (rnd() - 0.5) * (w - 8);
      const dz = (rnd() - 0.5) * (d - 8);
      pushBox(arr, rx + dx, ry + 1.2, rz + dz, 0.6, 2.4, 0.6, 0.5, 0.5, 0.55, false);
      pushBox(arr, rx + dx, ry + 2.7, rz + dz + 0.4, 2.4, 2.2, 0.4, 0.72, 0.74, 0.78, false);
    }

    // Antennas with red aviation beacon
    if (rnd() < 0.48) {
      const antH = 14 + rnd() * 22;
      const offX = (rnd() - 0.5) * (w - 8);
      const offZ = (rnd() - 0.5) * (d - 8);
      pushBox(arr, rx + offX, ry + antH * 0.5, rz + offZ, 0.5, antH, 0.5, 0.58, 0.60, 0.64, false);
      pushBox(arr, rx + offX, ry + antH + 0.4, rz + offZ, 0.9, 0.9, 0.9, 3.0, 0.1, 0.1, false);
    }

    // Glowing Manhattan rooftop billboards
    if ((cat === 2 || cat === 3 || cat === 6) && w > 24 && rnd() < 0.32) {
      const boardW = 14 + rnd() * 10;
      const boardH = 8 + rnd() * 5;
      const offX = (rnd() - 0.5) * Math.max(2, w - boardW - 8);
      const offZ = (rnd() - 0.5) * Math.max(2, d - 10);
      pushBox(arr, rx + offX, ry + 3.0, rz + offZ, boardW - 4, 6.0, 1.0, 0.20, 0.20, 0.22, false);
      const palette = [[2.8, 0.25, 1.9], [0.2, 2.6, 2.6], [2.8, 1.7, 0.2], [2.6, 0.15, 0.15]];
      const bc = palette[(rnd() * palette.length) | 0];
      pushBox(arr, rx + offX, ry + 6.0 + boardH * 0.5, rz + offZ, boardW, boardH, 0.6, bc[0], bc[1], bc[2], false);
    }

    // Spawn 1-2 interactive combat props on mid/low accessible rooftops
    if (ry < 185 && rnd() < 0.42) {
      const px = rx + (rnd() - 0.5) * Math.max(4, w - 12);
      const pz = rz + (rnd() - 0.5) * Math.max(4, d - 12);
      const r = rnd();
      addProp(r < 0.4 ? 'crate' : (r < 0.72 ? 'ac_prop' : 'barrel_explosive'), px, ry, pz, rnd() * 6.28);
    }
  }

  function addFacadeDetails(bx, bz, w, d, h, cat, isCorner) {
    // Ground-floor storefront / lobby canopy
    if (w > 16 && d > 14) {
      const lobbyH = Math.min(7.5, h * 0.22);
      // Entrance canopy on +Z or -Z street face
      const side = rnd() < 0.5 ? 1 : -1;
      const cz = bz + side * (d * 0.5 + 1.4);
      const canCol = cat === 5 ? [0.55, 0.14, 0.14] : (cat === 2 ? [0.14, 0.28, 0.52] : [0.22, 0.23, 0.26]);
      pushBox(arr, bx, lobbyH, cz, Math.min(14, w * 0.42), 0.7, 2.8, canCol[0], canCol[1], canCol[2], false);
      // Glowing storefront glass strip at ground level
      pushBox(arr, bx, 2.8, bz + side * (d * 0.5 + 0.12), Math.min(18, w * 0.62), 4.2, 0.25, 0.85, 0.78, 0.58, false);
    }

    // Horizontal architectural ledges / cornices
    if (h > 36) {
      const ledgeCount = h > 160 ? 3 : (h > 80 ? 2 : 1);
      for (let i = 1; i <= ledgeCount; i++) {
        const ly = (h * i) / (ledgeCount + 0.35);
        pushBox(arr, bx, ly, bz, w + 1.1, 1.1, d + 1.1, 0.22, 0.22, 0.25, false);
      }
      // Roof cornice lip
      pushBox(arr, bx, h - 0.8, bz, w + 1.5, 1.6, d + 1.5, 0.25, 0.24, 0.26, false);
    }

    // Fire escapes on residential/brick mid-rise buildings (cat 1, 5, 7)
    if ((cat === 1 || cat === 5 || cat === 7) && h >= 28 && h <= 130 && rnd() < 0.65) {
      const faceSide = rnd() < 0.5 ? 1 : -1;
      const fx = bx;
      const fz = bz + faceSide * (d * 0.5 + 1.1);
      const floors = Math.min(7, Math.floor((h - 10) / 11));
      for (let f = 1; f <= floors; f++) {
        const fy = 9 + f * 11;
        pushBox(arr, fx, fy, fz, 7.2, 0.35, 2.1, 0.12, 0.13, 0.15, false);
        pushBox(arr, fx, fy + 1.1, fz + faceSide * 0.95, 7.2, 0.22, 0.18, 0.12, 0.13, 0.15, false);
        if (f < floors) {
          const lx = fx + (f % 2 ? 2.2 : -2.2);
          pushBox(arr, lx, fy + 5.5, fz, 0.3, 11.0, 0.3, 0.12, 0.13, 0.15, false);
        }
      }
    }

    // Industrial exterior pipes on warehouses/industrial blocks (cat 4, 8)
    if ((cat === 4 || cat === 8) && rnd() < 0.7) {
      const px = bx + (w * 0.5 + 0.45);
      pushBox(arr, px, h * 0.48, bz + d * 0.22, 0.7, h * 0.9, 0.7, 0.32, 0.34, 0.36, false);
      pushBox(arr, px, h * 0.48, bz - d * 0.22, 0.7, h * 0.9, 0.7, 0.32, 0.34, 0.36, false);
    }
  }

  function buildArchitecturalBuilding(cx, cz, w, d, h, cat, isCorner) {
    let r = 0.15, g = 0.15, b = 0.18;
    if (cat === 1)      { r = 0.24; g = 0.16; b = 0.13; } // Brownstone
    else if (cat === 2) { r = 0.18; g = 0.21; b = 0.25; } // Commercial midrise
    else if (cat === 3) { r = 0.26; g = 0.24; b = 0.21; } // Limestone office
    else if (cat === 4) { r = 0.17; g = 0.16; b = 0.16; } // Industrial
    else if (cat === 5) { r = 0.30; g = 0.13; b = 0.11; } // Red brick apt
    else if (cat === 6) { r = 0.08; g = 0.15; b = 0.24; } // Glass skyscraper
    else if (cat === 7) { r = 0.20; g = 0.19; b = 0.20; } // Shop / tenement
    else if (cat === 8) { r = 0.23; g = 0.21; b = 0.19; } // Warehouse
    else if (cat === 9) { r = 0.25; g = 0.25; b = 0.28; } // Landmark tower

    // Tiered skyscraper setback profile for tall towers (h > 155)
    if (h > 155 && w > 28 && d > 24 && rnd() < 0.72) {
      const h1 = h * 0.62;
      const h2 = h * 0.26;
      const h3 = h - h1 - h2;
      pushBox(arr, cx, h1 * 0.5, cz, w, h1, d, r, g, b, true, undefined, cat);
      addCollider(cx, cz, w, d, h1);
      addFacadeDetails(cx, cz, w, d, h1, cat, isCorner);

      const w2 = w * 0.76, d2 = d * 0.76;
      pushBox(arr, cx, h1 + h2 * 0.5, cz, w2, h2, d2, r * 1.08, g * 1.08, b * 1.08, true, undefined, cat);
      addCollider(cx, cz, w2, d2, h1 + h2, h1);

      const w3 = w * 0.52, d3 = d * 0.52;
      pushBox(arr, cx, h1 + h2 + h3 * 0.5, cz, w3, h3, d3, r * 1.15, g * 1.15, b * 1.15, true, undefined, cat);
      addCollider(cx, cz, w3, d3, h, h1 + h2);
      addRooftopDetails(cx, h, cz, w3, d3, cat, true);
    } else {
      pushBox(arr, cx, h * 0.5, cz, w, h, d, r, g, b, true, undefined, cat);
      addCollider(cx, cz, w, d, h);
      addFacadeDetails(cx, cz, w, d, h, cat, isCorner);
      addRooftopDetails(cx, h, cz, w, d, cat, false);
    }
  }

  /* ---------- 1. City Blocks, Alleys, Street Furniture ---------- */
  for (let a = 0; a < NAVE - 1; a++) {
    for (let s = 0; s < NST - 1; s++) {
      const bx = (a - (NAVE - 1) / 2) * AVE + AVE / 2;
      const bz = (s - (NST - 1) / 2) * ST + ST / 2;
      const cx = bx + centreX(bz);
      if (!onLand(cx, bz)) continue;
      if (inPark(cx - centreX(bz), bz)) continue;

      const bw = AVE - AVE_W, bd = ST - ST_W;

      // Sidewalk concrete slab raised slightly above asphalt
      pushBox(arr, cx, 0.14, bz, bw + 6.5, 0.28, bd + 6.5, 0.18, 0.18, 0.20, false);

      const dMid = Math.hypot(cx * 1.4, bz + 150) / 900;
      const dFin = Math.hypot(cx * 1.4, bz + 1520) / 700;
      const boost = Math.max(0, 1 - Math.min(dMid, dFin));
      const tall = lerp(46, 305, Math.pow(boost, 0.85));

      // Streetlights & traffic signals at block corners
      const corners = [
        [cx - bw * 0.5 - 2.2, bz - bd * 0.5 - 2.2, -1, -1],
        [cx + bw * 0.5 + 2.2, bz - bd * 0.5 - 2.2,  1, -1],
        [cx - bw * 0.5 - 2.2, bz + bd * 0.5 + 2.2, -1,  1],
        [cx + bw * 0.5 + 2.2, bz + bd * 0.5 + 2.2,  1,  1]
      ];
      for (let ci = 0; ci < corners.length; ci++) {
        const [lx, lz, sxDir, szDir] = corners[ci];
        if (!onLand(lx, lz)) continue;
        // Streetlight pole + lamp
        pushBox(arr, lx, 4.5, lz, 0.35, 9.0, 0.35, 0.20, 0.21, 0.24, false);
        pushBox(arr, lx + sxDir * 0.7, 9.0, lz, 1.4, 0.25, 0.25, 0.20, 0.21, 0.24, false);
        pushBox(arr, lx + sxDir * 1.3, 8.5, lz, 0.8, 0.7, 0.8, 3.0, 2.5, 1.3, false);

        // Traffic light arm on alternate corners
        if ((a + s + ci) % 3 === 0) {
          pushBox(arr, lx, 6.2, lz + szDir * 1.8, 0.28, 0.28, 3.6, 0.16, 0.17, 0.19, false);
          pushBox(arr, lx, 5.7, lz + szDir * 3.2, 0.55, 1.4, 0.55, 0.12, 0.12, 0.14, false);
          const isGreen = ((a + s) % 2 === 0);
          pushBox(arr, lx, isGreen ? 5.3 : 6.1, lz + szDir * 3.5, 0.35, 0.35, 0.2,
                  isGreen ? 0.3 : 2.8, isGreen ? 2.6 : 0.2, 0.2, false);
        }

        // Benches, trash bins, bus stops, and occasional road barriers
        if (ci === 0 && rnd() < 0.38) {
          // Bus stop shelter
          pushBox(arr, lx - sxDir * 4.5, 1.9, lz, 4.2, 3.6, 0.2, 0.28, 0.34, 0.42, false);
          pushBox(arr, lx - sxDir * 4.5, 3.7, lz + szDir * 0.9, 4.6, 0.25, 2.2, 0.22, 0.24, 0.28, false);
          pushBox(arr, lx - sxDir * 4.5, 0.7, lz + szDir * 0.7, 3.0, 0.5, 0.9, 0.45, 0.32, 0.20, false);
        } else if (rnd() < 0.35) {
          // Sidewalk bench or trash bin
          pushBox(arr, lx - sxDir * 2.5, 0.55, lz, 2.6, 0.75, 1.0, 0.45, 0.30, 0.20, false);
          pushBox(arr, lx - sxDir * 4.6, 0.65, lz, 0.75, 1.1, 0.75, 0.18, 0.34, 0.20, false);
        }
      }

      // Occasional construction zone / interactive barrier on street edge
      if (rnd() < 0.16 && onLand(cx, bz + bd * 0.5 + 3.2)) {
        const cz = bz + bd * 0.5 + 3.2;
        pushBox(arr, cx - 3, 0.8, cz, 2.4, 1.4, 0.8, 1.0, 0.42, 0.08, false);
        pushBox(arr, cx + 3, 0.8, cz, 2.4, 1.4, 0.8, 1.0, 0.42, 0.08, false);
        addProp('barrier', cx, 0.28, cz, 0);
        addProp('barrel_explosive', cx + 5.5, 0.28, cz, 0);
      }

      // Split ~58% of blocks into two buildings with a genuine navigable ALLEY between them!
      const splitBlock = rnd() < 0.58;
      if (splitBlock) {
        const alleyW = 9.0 + rnd() * 3.0;
        const wEach = (bw - alleyW) * 0.5;
        const ox1 = -(alleyW * 0.5 + wEach * 0.5);
        const ox2 =  (alleyW * 0.5 + wEach * 0.5);

        const alleyX = cx;
        alleys.push({ x: alleyX, z: bz, w: alleyW, d: bd });

        // Alley props: dumpsters, crates, junction box, amber alley light
        pushBox(arr, alleyX, 4.2, bz, 0.4, 0.4, 0.4, 2.6, 1.8, 0.7, false);
        if (rnd() < 0.65) addProp('dumpster', alleyX - alleyW * 0.22, 0.28, bz + (rnd() - 0.5) * bd * 0.5, 0);
        if (rnd() < 0.55) addProp('crate', alleyX + alleyW * 0.22, 0.28, bz + (rnd() - 0.5) * bd * 0.4, rnd() * 3.14);
        if (rnd() < 0.35) addProp('junction_box', alleyX - alleyW * 0.32, 0.28, bz - bd * 0.2, 0);

        for (const ox of [ox1, ox2]) {
          if (!onLand(cx + ox, bz)) continue;
          const d = bd * (0.82 + rnd() * 0.14);
          const h = clamp(tall * (0.36 + rnd() * 1.05), 22, 315);
          const cat = pickCategory(h, rnd);
          buildArchitecturalBuilding(cx + ox, bz, wEach, d, h, cat, true);
        }
      } else {
        if (!onLand(cx, bz)) continue;
        const w = bw * (0.84 + rnd() * 0.12);
        const d = bd * (0.82 + rnd() * 0.14);
        const h = clamp(tall * (0.42 + rnd() * 1.15), 24, 335);
        const cat = pickCategory(h, rnd);
        buildArchitecturalBuilding(cx, bz, w, d, h, cat, false);
      }
    }
  }

  /* ---------- 2. Enterable Interior / Hideout Arenas (Open Portals!) ---------- */
  // Placed cleanly in wide plaza/alley-cleared pads or industrial yards along Manhattan
  const interiorSpecs = [
    { name: 'Red Hook Warehouse Interior',   type: 'warehouse', x: -300, z: -620, w: 34, d: 44, h: 22 },
    { name: 'Midtown Cargo Depot Interior',  type: 'warehouse', x:  300, z:  124, w: 34, d: 44, h: 22 },
    { name: 'Hell\'s Kitchen Underpass',     type: 'bunker',    x: -300, z:  372, w: 34, d: 44, h: 20 },
    { name: 'Financial Exo-Lab Hangar',      type: 'hangar',    x:  150, z: -992, w: 36, d: 46, h: 24 },
    { name: 'SoHo Gallery Atrium Lobby',     type: 'lobby',     x: -150, z: -496, w: 34, d: 42, h: 22 },
  ];

  for (const spec of interiorSpecs) {
    const ix = spec.x + centreX(spec.z);
    const iz = spec.z;
    if (!onLand(ix, iz)) continue;

    // Build real hollow room: floor, roof with skylight cutout, and 4 walls with 16u wide front+back doorways!
    const wallT = 2.0;
    const doorW = 16.0;
    const doorH = 12.0;
    const sideW = (spec.w - doorW) * 0.5;

    // Floor pad
    pushBox(arr, ix, 0.25, iz, spec.w, 0.5, spec.d, 0.14, 0.15, 0.18, false);
    // Roof slab (left/right halves leaving central skylight)
    pushBox(arr, ix - spec.w * 0.28, spec.h, iz, spec.w * 0.44, 1.4, spec.d, 0.20, 0.21, 0.24, false);
    pushBox(arr, ix + spec.w * 0.28, spec.h, iz, spec.w * 0.44, 1.4, spec.d, 0.20, 0.21, 0.24, false);
    addCollider(ix - spec.w * 0.28, iz, spec.w * 0.44, spec.d, spec.h + 0.7, spec.h - 0.7);
    addCollider(ix + spec.w * 0.28, iz, spec.w * 0.44, spec.d, spec.h + 0.7, spec.h - 0.7);

    // Glowing overhead interior light bars
    pushBox(arr, ix, spec.h - 0.8, iz - 6, 12, 0.4, 1.2, 2.2, 2.4, 2.8, false);
    pushBox(arr, ix, spec.h - 0.8, iz + 6, 12, 0.4, 1.2, 2.2, 2.4, 2.8, false);

    // West & East solid walls
    const colW = spec.type === 'lobby' ? [0.28, 0.25, 0.22] : [0.20, 0.19, 0.21];
    pushBox(arr, ix - spec.w * 0.5 + wallT * 0.5, spec.h * 0.5, iz, wallT, spec.h, spec.d, colW[0], colW[1], colW[2], true, undefined, 4);
    pushBox(arr, ix + spec.w * 0.5 - wallT * 0.5, spec.h * 0.5, iz, wallT, spec.h, spec.d, colW[0], colW[1], colW[2], true, undefined, 4);
    addCollider(ix - spec.w * 0.5 + wallT * 0.5, iz, wallT, spec.d, spec.h);
    addCollider(ix + spec.w * 0.5 - wallT * 0.5, iz, wallT, spec.d, spec.h);

    // North & South portal walls (with wide 14u open doorways so Spider-Man runs/zips right in!)
    for (const dirZ of [-1, 1]) {
      const wz = iz + dirZ * (spec.d * 0.5 - wallT * 0.5);
      pushBox(arr, ix - spec.w * 0.5 + sideW * 0.5, spec.h * 0.5, wz, sideW, spec.h, wallT, colW[0], colW[1], colW[2], true, undefined, 4);
      pushBox(arr, ix + spec.w * 0.5 - sideW * 0.5, spec.h * 0.5, wz, sideW, spec.h, wallT, colW[0], colW[1], colW[2], true, undefined, 4);
      // Lintel above doorway (y = doorH..spec.h)
      pushBox(arr, ix, doorH + (spec.h - doorH) * 0.5, wz, doorW, spec.h - doorH, wallT, colW[0], colW[1], colW[2], false);
      addCollider(ix - spec.w * 0.5 + sideW * 0.5, wz, sideW, wallT, spec.h);
      addCollider(ix + spec.w * 0.5 - sideW * 0.5, wz, sideW, wallT, spec.h);
      addCollider(ix, wz, doorW, wallT, spec.h, doorH);
    }

    // Interior structural pillars & interactive combat props
    for (const px of [-12, 12]) {
      pushBox(arr, ix + px, spec.h * 0.5, iz, 2.2, spec.h, 2.2, 0.28, 0.29, 0.32, false);
      addCollider(ix + px, iz, 2.2, 2.2, spec.h);
    }
    addProp('crate', ix - 6, 0.5, iz - 5, 0.2);
    addProp('barrel_explosive', ix + 6, 0.5, iz + 5, 0);
    addProp('barrel_explosive', ix - 7, 0.5, iz + 6, 0);
    addProp('junction_box', ix + 15, 0.5, iz, 0);

    hideoutSites.push({
      name: spec.name,
      type: spec.type,
      x: ix, y: 0.5, z: iz,
      w: spec.w, d: spec.d, h: spec.h,
      isInterior: true,
    });
  }

  /* ---------- 3. Landmark Towers ---------- */
  for (const L of LANDMARKS) {
    const cx = L.x + centreX(L.z);
    pushBox(arr, cx, L.h * 0.5, L.z, L.w, L.h, L.d, L.col[0], L.col[1], L.col[2], true, undefined, 9);
    pushBox(arr, cx, L.h + 18, L.z, L.w * 0.62, 36, L.d * 0.62, L.col[0] * 1.1, L.col[1] * 1.1, L.col[2] * 1.1, true, undefined, 9);
    if (L.spire > 0) {
      pushBox(arr, cx, L.h + 36 + L.spire * 0.35, L.z, L.w * 0.30, L.spire * 0.7, L.d * 0.30,
              L.col[0] * 1.2, L.col[1] * 1.2, L.col[2] * 1.2, true, undefined, 9);
      pushBox(arr, cx, L.h + 36 + L.spire * 0.85, L.z, L.w * 0.07, L.spire * 0.5, L.d * 0.07, 0.85, 0.80, 0.62, false);
    }
    addCollider(cx, L.z, L.w, L.d, L.h + 36);
  }

  /* ---------- 4. Land Surface & Central Park Trees ---------- */
  const land = [];
  const XSTEP = 34, ZSTEP = ST;
  for (let z = -ISL_Z; z < ISL_Z; z += ZSTEP) {
    const hw = halfWidth(z + ZSTEP * 0.5); if (hw <= 0) continue;
    const c = centreX(z + ZSTEP * 0.5);
    for (let x = c - hw; x < c + hw; x += XSTEP) {
      const w = Math.min(XSTEP, c + hw - x);
      const park = inPark(x + w * 0.5 - c, z + ZSTEP * 0.5) ? 1 : 0;
      pushBox(land, x + w * 0.5, -0.6, z + ZSTEP * 0.5, w, 1.2, ZSTEP,
              0.052, 0.055, 0.064, false, park);
      if (park && rnd() < 0.28) {
        // Stylized Central Park trees (trunk + foliage canopy)
        const tx = x + w * 0.5 + (rnd() - 0.5) * 14;
        const tz = z + ZSTEP * 0.5 + (rnd() - 0.5) * 28;
        pushBox(arr, tx, 2.5, tz, 1.2, 5.0, 1.2, 0.24, 0.16, 0.10, false);
        pushBox(arr, tx, 7.0, tz, 6.4, 5.4, 6.4, 0.07, 0.20, 0.08, false);
      }
    }
  }

  /* ---------- 5. River ---------- */
  const water = [];
  pushBox(water, 0, -2.2, 0, ISL_X * 9, 1.0, ISL_Z * 2.7, 0.05, 0.07, 0.12, false);

  return {
    water, land, arr,
    buildings, alleys, hideoutSites, interactiveProps
  };
}

function pickCategory(h, rnd) {
  const n = rnd();
  if (h > 235) return n < 0.42 ? 6 : (n < 0.80 ? 3 : 9);
  if (h > 145) return n < 0.48 ? 2 : 6;
  if (h < 46)  return n < 0.45 ? 7 : (n < 0.8 ? 4 : 8);
  return n < 0.30 ? 5 : (n < 0.65 ? 1 : 8);
}
