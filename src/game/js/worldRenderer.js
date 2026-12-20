/**
 * worldRenderer.js
 * Unified single-context Three.js WebGLRenderer pipeline hosting:
 * - Cinematic New York sky dome with atmospheric scattering, sun disc, clouds & crisp stars
 * - Parallax interior-mapped architectural facades with Fresnel glass reflections & AO
 * - Detailed asphalt roads, crosswalks, curbs, puddles, park lawns & animated river ripples
 * - Real-time PBR lighting + skeletal shadow receiver synced to TOD & weather
 * - Upgraded 3D catenary/vibrating silk web lines (single & dual-web)
 * - Rigged Spider-Man SkinnedMesh character sharing the exact same depth buffer & camera
 */

import * as THREE from '../vendor/three/three.module.min.js';

const SKY_VS = `
precision highp float;
attribute vec3 position;
varying vec2 vP;
void main() {
  vP = position.xy;
  gl_Position = vec4(position.xy, 0.9995, 1.0);
}`;

const SKY_FS = `
precision highp float;
varying vec2 vP;
uniform float uAz, uPitch, uHalfFov, uAspect, uTime, uWetness;
uniform vec3 uSky0, uSky1, uSky2, uSunGlow, uSunDir, uSunCol, uAmbLow;
uniform float uSunPower, uStarVis;

float hash21(vec2 p){
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p){
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for(int i = 0; i < 4; i++){
    v += a * vnoise(p);
    p = rot * p * 2.06 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main(){
  // Construct approximate view ray direction for seamless horizon & sun
  float fovY = uHalfFov;
  float az = uAz + vP.x * fovY * uAspect;
  float el = clamp(uPitch + vP.y * fovY, -1.2, 1.45);
  vec3 dir = normalize(vec3(-sin(az) * cos(el), sin(el), -cos(az) * cos(el)));

  float t = clamp(dir.y * 0.92 + 0.04, 0.0, 1.0);
  float horizonBand = exp(-max(0.0, abs(dir.y)) * 7.5);

  vec3 col = mix(uSky0, uSky1, smoothstep(0.0, 0.28, t));
  col = mix(col, uSky2, smoothstep(0.20, 0.86, t));

  // Warm/cool atmospheric scattering near horizon
  col += uSunGlow * horizonBand * 0.28 * (1.0 - uWetness * 0.72);

  // Rainy / overcast cloud deck tint
  vec3 rainSky = mix(vec3(0.18, 0.21, 0.26), vec3(0.09, 0.11, 0.15), smoothstep(0.0, 0.8, t));
  col = mix(col, rainSky, uWetness * 0.82);

  // Physical-feeling sun disc + Mie scattering halo
  vec3 sunD = normalize(uSunDir);
  float mu = max(0.0, dot(dir, sunD));
  float sunDisc = smoothstep(0.9985, 0.99935, mu);
  float sunHalo = pow(mu, max(4.0, uSunPower)) * 0.85 + pow(mu, 4.0) * 0.18;
  col += uSunGlow * sunHalo * (1.0 - uWetness * 0.88);
  col += vec3(1.9, 1.65, 1.35) * sunDisc * (1.0 - uWetness * 0.95) * step(0.01, sunD.y + 0.08);

  // Crisp multi-layer stars at night
  float starFade = uStarVis * (1.0 - uWetness) * smoothstep(0.08, 0.45, t);
  if(starFade > 0.01){
    vec2 sp = vec2(az * 95.0, el * 95.0);
    vec2 sid = floor(sp);
    vec2 sf = fract(sp) - 0.5;
    float sh = hash21(sid);
    if(sh > 0.992){
      float twinkle = 0.65 + 0.35 * sin(uTime * (2.0 + sh * 5.0) + sh * 50.0);
      float dotS = smoothstep(0.22, 0.02, length(sf));
      col += vec3(0.85, 0.92, 1.0) * dotS * twinkle * starFade * 1.4;
    }
  }

  // Soft sunlit cumulus clouds projected onto sky dome
  if(dir.y > 0.015){
    vec2 cUV = dir.xz / (dir.y + 0.22) * 1.35 + vec2(uTime * 0.010, uTime * 0.004);
    float n1 = fbm(cUV);
    float n2 = fbm(cUV * 1.9 + vec2(uTime * 0.006, -uTime * 0.005));
    float density = smoothstep(0.42 - uWetness * 0.22, 0.80 - uWetness * 0.14, n1 * 0.72 + n2 * 0.28);
    float horizonFade = smoothstep(0.015, 0.22, dir.y);
    float rimLight = pow(mu, 5.0) * 0.75 + 0.25;
    vec3 cloudShadow = mix(uAmbLow * 1.6, vec3(0.16, 0.18, 0.22), uWetness);
    vec3 cloudLit = mix(uSunCol * 1.15 + uSky0 * 0.32, vec3(0.32, 0.35, 0.41), uWetness);
    vec3 cloudCol = mix(cloudShadow, cloudLit, clamp(0.38 + (n2 - 0.42) * 1.2 + rimLight * 0.45, 0.0, 1.0));
    col = mix(col, cloudCol, density * horizonFade * (0.58 + uWetness * 0.32));
  }

  // Subtle below-horizon aerial fade for river/distant city seam
  if(dir.y < 0.0){
    col = mix(col, uSky0 * 0.75, clamp(-dir.y * 4.0, 0.0, 0.8));
  }

  gl_FragColor = vec4(col, 1.0);
}`;

const WORLD_VS = `
precision highp float;
attribute vec3 aPos, aNrm, aCol;
attribute vec2 aUV;
uniform mat4 uVP, uModel;
varying vec3 vNrm, vCol, vW;
varying vec2 vUV;
void main(){
  vec4 w = uModel * vec4(aPos, 1.0);
  vW = w.xyz;
  vNrm = mat3(uModel) * aNrm;
  vCol = aCol;
  vUV = aUV;
  gl_Position = uVP * w;
}`;

const WORLD_FS = `
precision highp float;
varying vec3 vNrm, vCol, vW;
varying vec2 vUV;
uniform vec3 uTint, uCam, uFog;
uniform float uMode, uEmis, uTime, uWetness, uLightning;
uniform vec3 uSunDir, uSunCol, uAmbLow, uAmbHigh, uWinCol, uSunGlow;
uniform vec4 uGrid;
uniform float uWinLit, uIslZ;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hash3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }

void main(){
  vec3 N = normalize(vNrm);
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(uCam - vW);
  float diff = max(dot(N, L), 0.0);
  float wrapDiff = max(0.0, (dot(N, L) + 0.35) / 1.35);
  vec3 amb = mix(uAmbLow, uAmbHigh, N.y * 0.5 + 0.5);
  vec3 base = vCol * uTint;

  // Crisp subtle micro-contact AO near street level
  float groundAO = smoothstep(0.0, 26.0, vW.y) * 0.30 + 0.70;
  vec3 col = base * (amb * groundAO + uSunCol * (diff * 0.85 + wrapDiff * 0.22));

  // ---------- MODE 1: CINEMATIC MANHATTAN ARCHITECTURE ----------
  if(uMode > 0.5 && uMode < 1.5){
    if(abs(N.y) < 0.55){
      float cat = floor(vUV.x / 50000.0 + 0.5);
      vec2 uv = vec2(vUV.x - cat * 50000.0, vUV.y);

      // Building style parameters (mullions, sills, reflectivity, interior depth)
      vec2 cell = vec2(4.5, 5.2);
      float wX = 0.14, wY = 0.20, wW = 0.86, wH = 0.82;
      float threshold = 0.48;
      vec3 lightCol = uWinCol;
      float glassReflect = 0.28;
      float masonryGrain = 0.06;

      if (cat == 1.0) {        // Brownstone / classic residential
        cell = vec2(3.8, 4.6); wX = 0.22; wY = 0.24; wW = 0.78; wH = 0.78;
        threshold = 0.58; lightCol = vec3(1.0, 0.74, 0.44); glassReflect = 0.18; masonryGrain = 0.14;
      } else if (cat == 2.0) { // Modern commercial mid-rise
        cell = vec2(4.2, 5.4); wX = 0.10; wY = 0.22; wW = 0.90; wH = 0.84;
        threshold = 0.44; lightCol = vec3(0.92, 0.94, 1.0); glassReflect = 0.52; masonryGrain = 0.05;
      } else if (cat == 3.0) { // Art Deco limestone office
        cell = vec2(5.2, 6.2); wX = 0.18; wY = 0.22; wW = 0.82; wH = 0.80;
        threshold = 0.42; lightCol = vec3(1.0, 0.84, 0.58); glassReflect = 0.36; masonryGrain = 0.10;
      } else if (cat == 4.0) { // Industrial loft / warehouse
        cell = vec2(6.5, 5.2); wX = 0.14; wY = 0.24; wW = 0.86; wH = 0.76;
        threshold = 0.66; lightCol = vec3(0.95, 0.80, 0.50); glassReflect = 0.22; masonryGrain = 0.16;
      } else if (cat == 5.0) { // Red brick apartment
        cell = vec2(3.4, 4.3); wX = 0.24; wY = 0.26; wW = 0.76; wH = 0.76;
        threshold = 0.55; lightCol = vec3(1.0, 0.70, 0.40); glassReflect = 0.16; masonryGrain = 0.18;
      } else if (cat == 6.0) { // Reflective glass curtain-wall skyscraper
        cell = vec2(4.8, 5.6); wX = 0.05; wY = 0.14; wW = 0.95; wH = 0.90;
        threshold = 0.36; lightCol = vec3(0.84, 0.91, 1.0); glassReflect = 0.88; masonryGrain = 0.02;
      } else if (cat == 7.0) { // Retail / tenement
        cell = vec2(4.4, 5.0); wX = 0.16; wY = 0.22; wW = 0.84; wH = 0.80;
        threshold = 0.50; lightCol = vec3(1.0, 0.80, 0.54); glassReflect = 0.24; masonryGrain = 0.13;
      } else if (cat == 8.0) { // Masonry / concrete commercial
        cell = vec2(5.8, 5.6); wX = 0.18; wY = 0.28; wW = 0.82; wH = 0.76;
        threshold = 0.64; lightCol = vec3(1.0, 0.76, 0.48); glassReflect = 0.20; masonryGrain = 0.12;
      } else if (cat == 9.0) { // Signature landmark tower
        cell = vec2(5.0, 6.0); wX = 0.10; wY = 0.16; wW = 0.90; wH = 0.86;
        threshold = 0.32; lightCol = vec3(1.0, 0.91, 0.74); glassReflect = 0.68; masonryGrain = 0.05;
      }

      // Fine masonry / concrete surface grain
      float grain = hash(floor(uv * vec2(1.8, 2.8))) * 2.0 - 1.0;
      float floorBand = smoothstep(0.0, 0.10, fract(uv.y / cell.y)) * (1.0 - smoothstep(0.92, 1.0, fract(uv.y / cell.y)));
      col *= (1.0 + grain * masonryGrain) * (0.90 + 0.10 * floorBand);

      // Subtle brick courses on brick/brownstone buildings
      if(cat == 1.0 || cat == 5.0){
        float row = floor(uv.y * 2.4);
        float mortar = step(0.90, fract(uv.y * 2.4)) + step(0.94, fract(uv.x * 1.1 + mod(row, 2.0) * 0.5));
        col *= (1.0 - clamp(mortar, 0.0, 1.0) * 0.18);
      }

      vec2 id = floor(uv / cell);
      vec2 g = fract(uv / cell);
      float inWin = step(wX, g.x) * step(g.x, wW) * step(wY, g.y) * step(g.y, wH);
      float h = hash(id + cat * 17.3);

      // Ground-floor double-height retail glazing
      float groundFloor = step(vW.y, 10.5) * step(1.5, vW.y);
      if(groundFloor > 0.5){
        inWin = step(0.08, g.x) * step(g.x, 0.92) * step(0.06, g.y);
      }

      // Subtle vertical stone sill / lintel molding around recessed windows
      float sill = step(wX - 0.04, g.x) * step(g.x, wW + 0.04) * step(wY - 0.06, g.y) * step(g.y, wY);
      float lintel = step(wX - 0.04, g.x) * step(g.x, wW + 0.04) * step(wH, g.y) * step(g.y, wH + 0.06);
      col = mix(col, col * 1.28, (sill + lintel) * (1.0 - inWin) * 0.65);

      if(inWin > 0.5){
        // Normalized window local coordinates (0..1)
        vec2 wg = (g - vec2(wX, wY)) / max(vec2(0.05), vec2(wW - wX, wH - wY));

        // Pseudo-3D interior parallax shading (ceiling, back wall, blinds, floor depth)
        vec3 tanX = normalize(cross(vec3(0.0, 1.0, 0.0), N));
        vec2 viewShift = vec2(dot(V, tanX), V.y) * 0.24;
        vec2 roomUV = clamp(wg - viewShift, 0.0, 1.0);
        float backWall = smoothstep(0.05, 0.35, roomUV.y) * (1.0 - smoothstep(0.75, 0.98, roomUV.y));
        float blinds = step(0.68, fract(h * 19.7)) * step(0.55 - fract(h * 7.3) * 0.35, wg.y);
        float mullionV = step(0.47, wg.x) * step(wg.x, 0.53) * step(0.5, fract(h * 41.0 + cat));
        float interiorLum = 0.45 + 0.55 * backWall - blinds * 0.28;

        // Per-office varied color temperature (warm tungsten, cool LED, subtle sunset bounce)
        float lit = step(threshold, h) * uWinLit;
        if(groundFloor > 0.5) lit = max(lit, 0.72 * (0.5 + 0.5 * uWinLit));
        lit *= 0.85 + 0.15 * step(0.4, fract(h * 31.0 + uTime * 0.03));

        vec3 tintVar = mix(lightCol, vec3(0.72, 0.86, 1.0), smoothstep(0.62, 0.95, fract(h * 23.1)));
        tintVar = mix(tintVar, vec3(1.0, 0.68, 0.36), smoothstep(0.0, 0.35, fract(h * 11.7)));
        if(h > 0.975 && (cat == 2.0 || cat == 6.0)){
          tintVar = mix(vec3(1.0, 0.32, 0.22), vec3(0.18, 0.85, 1.0), step(0.5, fract(h * 63.0)));
        }

        // Physical Fresnel sky & sun reflection on glass pane
        vec3 Rdir = reflect(-V, N);
        float ndv = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - ndv, 3.2) * 0.82 + 0.18;
        float skyGrad = smoothstep(-0.15, 0.75, Rdir.y);
        vec3 reflCol = mix(uFog * 1.15, uAmbHigh * 2.2 + vec3(0.25, 0.36, 0.52) * (1.0 - uWetness * 0.5), skyGrad);
        float sunSpec = pow(max(0.0, dot(Rdir, L)), 38.0) * 1.65;
        reflCol += uSunCol * sunSpec * (1.0 - uWetness * 0.75);

        // Building-to-building vertical reflection variation for rich glass curtain walls
        float paneVar = 0.84 + 0.32 * hash(id * 1.37 + cat);
        vec3 glassBase = vec3(0.055, 0.075, 0.11) * paneVar;
        vec3 litInterior = tintVar * interiorLum * (1.18 + 0.35 * groundFloor) * lit;

        vec3 winFinal = mix(glassBase, reflCol, fresnel * glassReflect) + litInterior * (1.0 - fresnel * glassReflect * 0.35);
        // Dark crisp aluminum mullions
        winFinal = mix(winFinal, vec3(0.07, 0.08, 0.10), mullionV * 0.85);
        col = winFinal;
      }

      // Subtle atmospheric uplight bounce at street base during evening/night
      float streetGlow = exp(-max(0.0, vW.y) * 0.07) * uWinLit * 0.16;
      col += vec3(1.0, 0.72, 0.42) * streetGlow;

      // Subtle cornice/spandrel horizontal trim darkening
      float spandrel = step(0.95, g.y) + step(g.y, 0.05);
      col *= (1.0 - spandrel * 0.22);
    } else {
      // Rooftop gravel / concrete variation (no flat single-color roofs!)
      float rNoise = hash(floor(vW.xz * 0.35)) * 0.14 + hash(floor(vW.xz * 1.4)) * 0.06;
      col *= (0.76 + rNoise);
    }
  }
  // ---------- MODE 2: DETAILED NYC STREETS, CROSSWALKS, CURBS & PARK ----------
  else if(uMode > 1.5 && uMode < 2.5){
    if(vUV.x > 0.5){
      // Lush Central Park grass with sunlit organic patches & subtle walking paths
      float g1 = hash(floor(vW.xz * 0.12));
      float g2 = sin(vW.x * 0.035) * cos(vW.z * 0.028);
      vec3 grassDark = vec3(0.055, 0.125, 0.048);
      vec3 grassLight = vec3(0.115, 0.225, 0.075);
      col = mix(grassDark, grassLight, clamp(0.45 + g2 * 0.35 + (g1 - 0.5) * 0.28, 0.0, 1.0));
      col *= (amb + uSunCol * (diff * 0.7 + 0.3));
      // Subtle park pedestrian paths
      float pathWave = abs(sin(vW.z * 0.015 + vW.x * 0.008));
      float isPath = 1.0 - smoothstep(0.018, 0.032, pathWave);
      col = mix(col, vec3(0.24, 0.22, 0.19) * (amb + uSunCol * 0.5), isPath * 0.75);
    } else {
      // Dynamic Manhattan Avenue & Street asphalt coordinate frame (matches AVE/ST/AVE_W/ST_W/ISL_Z)
      float posX = vW.x - sin(vW.z / max(1.0, uIslZ) * 1.35) * 72.0;
      vec2 gridPt = vec2(posX, vW.z);
      vec2 cell = uGrid.xy;
      vec2 f = fract(gridPt / cell) - 0.5;
      vec2 aq = abs(f);

      // Base asphalt aggregate micro-texture + tire-track wear
      float agg = hash(floor(vW.xz * 1.85)) * 0.14 + hash(floor(vW.xz * 0.35)) * 0.08;
      float halfAve = (uGrid.z * 0.5) / uGrid.x;
      float halfSt = (uGrid.w * 0.5) / uGrid.y;
      float aveEdge = 0.5 - halfAve;
      float stEdge = 0.5 - halfSt;
      float tireWear = smoothstep(aveEdge + 0.01, aveEdge + 0.04, aq.x) * (1.0 - smoothstep(aveEdge + 0.04, aveEdge + 0.07, aq.x));
      vec3 asphalt = vec3(0.088, 0.092, 0.102) * (0.85 + agg) * (1.0 - tireWear * 0.12);

      // Fine intersection detection
      float inAve = step(aveEdge, aq.x);
      float inSt = step(stEdge, aq.y);
      float isRoad = max(inAve, inSt);
      vec3 surf = mix(vec3(0.26, 0.26, 0.28), asphalt, isRoad);

      // Concrete sidewalk slab grid outside road bed
      if(isRoad < 0.5){
        float slab = step(0.95, fract(gridPt.x * 0.25)) + step(0.95, fract(gridPt.y * 0.25));
        surf *= (0.94 + hash(floor(gridPt * 0.25)) * 0.10) * (1.0 - clamp(slab, 0.0, 1.0) * 0.22);
      }

      // Double yellow NYC centerline on avenues
      float aveCenter = step(0.494, aq.x) * (1.0 - inSt);
      float aveGap = step(0.498, aq.x);
      surf = mix(surf, vec3(0.90, 0.68, 0.14), aveCenter * (1.0 - aveGap) * 0.90);

      // Dashed white lane dividers on avenues
      float lanePos = 0.5 - halfAve * 0.5;
      float laneMark = (step(lanePos - 0.0025, aq.x) * step(aq.x, lanePos + 0.0025)) * (1.0 - inSt) * step(0.45, fract(gridPt.y * 0.10));
      surf = mix(surf, vec3(0.80, 0.81, 0.83), laneMark * 0.72);

      // Yellow centerline on cross-streets
      float stCenter = step(0.488, aq.y) * (1.0 - inAve);
      surf = mix(surf, vec3(0.86, 0.64, 0.14), stCenter * 0.80);

      // Crisp zebra crosswalks at all 4 sides of every intersection
      float cwX = step(aveEdge, aq.x) * step(aq.x, 0.488) * step(stEdge - 0.048, aq.y) * step(aq.y, stEdge);
      float cwZ = step(stEdge, aq.y) * step(aq.y, 0.480) * step(aveEdge - 0.042, aq.x) * step(aq.x, aveEdge);
      float barsX = step(0.45, fract(gridPt.x * 0.42)) * cwX;
      float barsZ = step(0.45, fract(gridPt.y * 0.42)) * cwZ;
      surf = mix(surf, vec3(0.86, 0.87, 0.88), max(barsX, barsZ) * 0.85);

      // Occasional circular manhole covers in the roadway
      vec2 mhCell = fract(gridPt * 0.032) - 0.5;
      float manhole = step(length(mhCell), 0.035) * inAve * (1.0 - cwX);
      surf = mix(surf, vec3(0.18, 0.17, 0.16), manhole * 0.85);

      // Wet rain puddles & dynamic sky/sun reflection on wet asphalt
      col = surf * (amb * 1.15 + uSunCol * (diff * 0.90 + 0.18));
      if(uWetness > 0.01){
        float puddle = smoothstep(0.46, 0.68, hash(floor(vW.xz * 0.08)) * 0.6 + 0.4 * sin(vW.x * 0.09) * cos(vW.z * 0.09));
        col *= (1.0 - uWetness * 0.38 * (0.4 + 0.6 * puddle));
        vec3 R = reflect(-V, vec3(0.0, 1.0, 0.0));
        float f = pow(1.0 - max(dot(vec3(0.0, 1.0, 0.0), V), 0.0), 3.0);
        float ripple = 0.82 + 0.18 * sin(vW.x * 0.9 + uTime * 5.0) * cos(vW.z * 0.9 - uTime * 4.2);
        vec3 puddleRefl = mix(uAmbHigh * 2.0, uSunCol * 1.5, pow(max(0.0, dot(R, L)), 14.0));
        col += puddleRefl * uWetness * (0.12 + 0.42 * puddle) * f * ripple;
      }
    }
  }
  // ---------- MODE 3: HUDSON / EAST RIVER WATER ----------
  else if(uMode > 2.5 && uMode < 3.5){
    float w1 = sin(vW.x * 0.024 + uTime * 0.85) * cos(vW.z * 0.021 - uTime * 0.65);
    float w2 = sin(vW.x * 0.068 - uTime * 1.35 + vW.z * 0.044) * 0.5;
    float w3 = cos(vW.x * 0.14 + uTime * 1.9 - vW.z * 0.11) * 0.25;
    float waveH = (w1 + w2 + w3);
    vec3 wNrm = normalize(vec3(waveH * 0.075, 1.0, (w2 - w1) * 0.075));
    vec3 R = reflect(-V, wNrm);
    float fresnel = pow(1.0 - max(dot(wNrm, V), 0.0), 4.0) * 0.86 + 0.14;
    vec3 deepCol = mix(vec3(0.022, 0.052, 0.085), vec3(0.035, 0.08, 0.13), clamp(waveH * 0.35 + 0.5, 0.0, 1.0));
    vec3 skyRefl = mix(uFog * 1.05, uAmbHigh * 1.9 + uSunGlow * 0.42, smoothstep(0.0, 0.65, max(0.0, R.y)));
    float glitter = pow(max(0.0, dot(R, L)), 140.0) * 3.8 + pow(max(0.0, dot(R, L)), 18.0) * 0.55;
    col = mix(deepCol, skyRefl, fresnel) + uSunCol * glitter * (1.0 - uWetness * 0.85);
  }

  // Smooth exponential aerial perspective fading gracefully into horizon color
  float d = length(vW - uCam);
  float fogAmt = clamp(1.0 - exp(-d * 0.00046), 0.0, 1.0);
  // Warmer sunward horizon scattering
  float sunAlign = pow(max(0.0, dot(-V, L)), 4.0);
  vec3 fogCol = mix(uFog, uFog + uSunGlow * 0.22, sunAlign * (1.0 - uWetness * 0.78));
  col = mix(col, fogCol, fogAmt);

  gl_FragColor = vec4(col + base * uEmis + vec3(0.85, 0.88, 0.95) * uLightning * 0.72, 1.0);
}`;

function buildInterleavedGeometry(floatArray, dynamic = false) {
  const geo = new THREE.BufferGeometry();
  const ib = new THREE.InterleavedBuffer(floatArray, 11);
  if (dynamic) ib.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aPos', new THREE.InterleavedBufferAttribute(ib, 3, 0));
  geo.setAttribute('aNrm', new THREE.InterleavedBufferAttribute(ib, 3, 3));
  geo.setAttribute('aCol', new THREE.InterleavedBufferAttribute(ib, 3, 6));
  geo.setAttribute('aUV',  new THREE.InterleavedBufferAttribute(ib, 2, 9));
  return { geo, ib };
}

export class UnifiedWorldRenderer {
  constructor(canvas, batchData) {
    this.canvas = canvas;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.7, 9500);
    this.fog = new THREE.FogExp2(0x7c8ea4, 0.00046);
    this.scene.fog = this.fog;

    // Shared shader uniforms across world meshes
    this.sharedUniforms = {
      uVP: { value: new THREE.Matrix4() },
      uCam: { value: new THREE.Vector3() },
      uFog: { value: new THREE.Vector3(0.30, 0.29, 0.35) },
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.62, 0.42, 0.30) },
      uSunCol: { value: new THREE.Vector3(1.08, 0.77, 0.54) },
      uAmbLow: { value: new THREE.Vector3(0.10, 0.12, 0.20) },
      uAmbHigh: { value: new THREE.Vector3(0.30, 0.33, 0.45) },
      uWinLit: { value: 1.0 },
      uWinCol: { value: new THREE.Vector3(1.0, 0.78, 0.42) },
      uSunGlow: { value: new THREE.Vector3(0.85, 0.47, 0.17) },
      uGrid: { value: new THREE.Vector4(190, 84, 62, 38) },
      uIslZ: { value: 2562 },
      uWetness: { value: 0.0 },
      uLightning: { value: 0.0 },
    };

    // 1. Sky Dome Quad
    this.skyUniforms = {
      uAz: { value: 0 },
      uPitch: { value: 0 },
      uHalfFov: { value: 0.6 },
      uAspect: { value: 1 },
      uTime: { value: 0 },
      uWetness: { value: 0 },
      uSky0: { value: new THREE.Vector3() },
      uSky1: { value: new THREE.Vector3() },
      uSky2: { value: new THREE.Vector3() },
      uSunGlow: { value: new THREE.Vector3() },
      uSunDir: { value: new THREE.Vector3(-0.62, 0.42, 0.30) },
      uSunCol: { value: new THREE.Vector3(1.08, 0.77, 0.54) },
      uAmbLow: { value: new THREE.Vector3(0.10, 0.12, 0.20) },
      uSunPower: { value: 14 },
      uStarVis: { value: 1 },
    };
    const skyGeo = new THREE.BufferGeometry();
    skyGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
      -1, -1, 0,  3, -1, 0,  -1, 3, 0
    ]), 3));
    const skyMat = new THREE.RawShaderMaterial({
      vertexShader: SKY_VS,
      fragmentShader: SKY_FS,
      uniforms: this.skyUniforms,
      depthTest: false,
      depthWrite: false,
      fog: false,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.skyMesh.frustumCulled = false;
    this.skyMesh.renderOrder = -1000;
    this.scene.add(this.skyMesh);

    // 2. World City / Land / Water Groups
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    // 3. Dynamic Batch Mesh (Enemies, Particles, Sparks, Props)
    const { geo: batchGeo, ib: batchIb } = buildInterleavedGeometry(batchData, true);
    this.batchGeo = batchGeo;
    this.batchIb = batchIb;
    this.batchMat = this._makeWorldMaterial(0.0, 0.10);
    this.batchMesh = new THREE.Mesh(batchGeo, this.batchMat);
    this.batchMesh.frustumCulled = false;
    this.scene.add(this.batchMesh);

    // 4. PBR Lighting for Character, Vehicles, NPCs & Skeletal Shadow Receiver
    this.hemiLight = new THREE.HemisphereLight(0xaec6ec, 0x3b3e4f, 1.25);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffd5a6, 2.35);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 160;
    this.sunLight.shadow.camera.left = -22;
    this.sunLight.shadow.camera.right = 22;
    this.sunLight.shadow.camera.top = 22;
    this.sunLight.shadow.camera.bottom = -22;
    this.sunLight.shadow.bias = -0.001;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x7cb2ff, 0.9);
    this.rimLight.position.set(20, 12, -25);
    this.scene.add(this.rimLight);

    // Real-time skeletal shadow receiver plane that follows directly beneath Spider-Man
    const shadowPlaneGeo = new THREE.PlaneGeometry(36, 36);
    shadowPlaneGeo.rotateX(-Math.PI / 2);
    const shadowPlaneMat = new THREE.ShadowMaterial({
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    this.shadowPlane.receiveShadow = true;
    this.scene.add(this.shadowPlane);

    // 5. Tokens InstancedMesh (1 draw call for all spinning tokens)
    const tokenGeo = new THREE.OctahedronGeometry(2.2, 0);
    const tokenMat = new THREE.MeshStandardMaterial({
      color: 0xff2230,
      emissive: 0xcc1822,
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.5,
    });
    this.tokenMesh = new THREE.InstancedMesh(tokenGeo, tokenMat, 64);
    this.tokenMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.tokenMesh.frustumCulled = false;
    this.scene.add(this.tokenMesh);

    // 6. Anchor Target Indicator
    const indGeo = new THREE.OctahedronGeometry(1.1, 0);
    const indMat = new THREE.MeshBasicMaterial({ color: 0xff3344, wireframe: true });
    this.anchorIndicator = new THREE.Mesh(indGeo, indMat);
    this.anchorIndicator.visible = false;
    this.scene.add(this.anchorIndicator);

    // 7. Upgraded 3D Silk Web Lines (supports up to 2 simultaneous webs!)
    this.webLines = [this._createWebMesh(), this._createWebMesh()];
    this.webLines.forEach(w => this.scene.add(w.group));

    // 8. Sleek tapered translucent air-slipstream ribbons behind Spider-Man's wrists at high speed
    this.airTrails = [this._createAirTrail(), this._createAirTrail()];
    this.airTrails.forEach(t => this.scene.add(t.mesh));

    this._tmpMat4 = new THREE.Matrix4();
    this._tmpPos = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._tmpScale = new THREE.Vector3();
    this._tmpEuler = new THREE.Euler();
    this._tmpUp = new THREE.Vector3(0, 1, 0);
    this._tmpDir = new THREE.Vector3();
    this._pts = Array.from({ length: 13 }, () => new THREE.Vector3());
    this._targetPos = new THREE.Vector3();
  }

  _makeWorldMaterial(mode, emis = 0.0) {
    return new THREE.RawShaderMaterial({
      vertexShader: WORLD_VS,
      fragmentShader: WORLD_FS,
      uniforms: {
        uVP: this.sharedUniforms.uVP,
        uModel: { value: new THREE.Matrix4() },
        uTint: { value: new THREE.Vector3(1, 1, 1) },
        uCam: this.sharedUniforms.uCam,
        uFog: this.sharedUniforms.uFog,
        uMode: { value: mode },
        uEmis: { value: emis },
        uTime: this.sharedUniforms.uTime,
        uSunDir: this.sharedUniforms.uSunDir,
        uSunCol: this.sharedUniforms.uSunCol,
        uAmbLow: this.sharedUniforms.uAmbLow,
        uAmbHigh: this.sharedUniforms.uAmbHigh,
        uWinLit: this.sharedUniforms.uWinLit,
        uWinCol: this.sharedUniforms.uWinCol,
        uSunGlow: this.sharedUniforms.uSunGlow,
        uGrid: this.sharedUniforms.uGrid,
        uIslZ: this.sharedUniforms.uIslZ,
        uWetness: this.sharedUniforms.uWetness,
        uLightning: this.sharedUniforms.uLightning,
      },
    });
  }

  setWorldArrays(waterArr, landArr, cityArr) {
    while (this.worldGroup.children.length > 0) {
      const ch = this.worldGroup.children[0];
      ch.geometry.dispose();
      ch.material.dispose();
      this.worldGroup.remove(ch);
    }

    const addPart = (arr, mode) => {
      const f32 = arr instanceof Float32Array ? arr : new Float32Array(arr);
      const { geo } = buildInterleavedGeometry(f32, false);
      geo.setDrawRange(0, f32.length / 11);
      const mat = this._makeWorldMaterial(mode, 0.0);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      this.worldGroup.add(mesh);
      return mesh;
    };

    addPart(waterArr, 3.0);
    addPart(landArr, 2.0);
    addPart(cityArr, 1.0);
  }

  _createWebMesh() {
    const segs = 12;
    const group = new THREE.Group();
    group.visible = false;

    const segGeo = new THREE.CylinderGeometry(0.11, 0.14, 1.0, 6, 1, true);
    const segMat = new THREE.MeshStandardMaterial({
      color: 0xf4f8ff,
      emissive: 0xcce4ff,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.1,
      transparent: true,
      opacity: 0.92,
    });

    const segments = [];
    for (let i = 0; i < segs; i++) {
      const m = new THREE.Mesh(segGeo, segMat);
      m.frustumCulled = false;
      group.add(m);
      segments.push(m);
    }

    const splatGeo = new THREE.SphereGeometry(0.65, 8, 8);
    const splatMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const splat = new THREE.Mesh(splatGeo, splatMat);
    group.add(splat);

    return { group, segments, splat, segs };
  }

  _createAirTrail() {
    const N = 14;
    const positions = new Float32Array(N * 2 * 3);
    const alphas = new Float32Array(N * 2);
    const indices = [];
    for (let i = 0; i < N - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
    geo.setIndex(indices);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uOpacity: { value: 0.0 } },
      vertexShader: `
        attribute float aAlpha;
        varying float vA;
        void main() {
          vA = aAlpha;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float uOpacity;
        varying float vA;
        void main() {
          gl_FragColor = vec4(0.92, 0.96, 1.0, vA * uOpacity);
        }`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    const history = Array.from({ length: N }, () => [0, 0, 0]);
    return { mesh, geo, mat, positions, alphas, history, N, initialized: false };
  }

  _updateAirTrail(idx, originArr, speed, active) {
    const tr = this.airTrails[idx];
    const targetOp = active ? THREE.MathUtils.clamp((speed - 55) / 110, 0, 0.42) : 0;
    tr.mat.uniforms.uOpacity.value = THREE.MathUtils.lerp(tr.mat.uniforms.uOpacity.value, targetOp, 0.16);
    if (tr.mat.uniforms.uOpacity.value < 0.01 || !originArr) {
      tr.mesh.visible = false;
      tr.initialized = false;
      return;
    }
    tr.mesh.visible = true;
    const h = tr.history;
    if (!tr.initialized) {
      for (let i = 0; i < tr.N; i++) {
        h[i][0] = originArr[0];
        h[i][1] = originArr[1];
        h[i][2] = originArr[2];
      }
      tr.initialized = true;
    } else {
      for (let i = tr.N - 1; i > 0; i--) {
        h[i][0] = h[i - 1][0];
        h[i][1] = h[i - 1][1];
        h[i][2] = h[i - 1][2];
      }
      h[0][0] = originArr[0];
      h[0][1] = originArr[1];
      h[0][2] = originArr[2];
    }

    const pos = tr.positions;
    const al = tr.alphas;
    for (let i = 0; i < tr.N; i++) {
      const t = 1 - i / (tr.N - 1);
      const halfW = 0.28 * t;
      const x = h[i][0], y = h[i][1], z = h[i][2];
      const o = i * 6;
      pos[o]     = x; pos[o + 1] = y + halfW; pos[o + 2] = z;
      pos[o + 3] = x; pos[o + 4] = y - halfW; pos[o + 5] = z;
      al[i * 2] = t * t;
      al[i * 2 + 1] = t * t;
    }
    tr.geo.attributes.position.needsUpdate = true;
    tr.geo.attributes.aAlpha.needsUpdate = true;
  }

  _updateWebLine(slotIdx, fromArr, toArr, elapsed, speed, maxSpd, isZip) {
    const w = this.webLines[slotIdx];
    if (!fromArr || !toArr) {
      w.group.visible = false;
      return;
    }
    w.group.visible = true;

    const midX = (fromArr[0] + toArr[0]) * 0.5;
    const midY = (fromArr[1] + toArr[1]) * 0.5;
    const midZ = (fromArr[2] + toArr[2]) * 0.5;

    const vibAmt = Math.sin(performance.now() * 0.085) * 0.20 * Math.exp(-elapsed * 4.5);
    const sagBase = isZip ? 0.04 : 0.95;
    const sag = sagBase * Math.max(0.08, 1.0 - (speed / maxSpd) * 0.85) + vibAmt;

    const ctrlX = midX;
    const ctrlY = midY - sag;
    const ctrlZ = midZ;

    for (let i = 0; i <= w.segs; i++) {
      const t = i / w.segs;
      const mt = 1 - t;
      this._pts[i].set(
        mt * mt * fromArr[0] + 2 * mt * t * ctrlX + t * t * toArr[0],
        mt * mt * fromArr[1] + 2 * mt * t * ctrlY + t * t * toArr[1],
        mt * mt * fromArr[2] + 2 * mt * t * ctrlZ + t * t * toArr[2]
      );
    }

    const th = isZip ? 0.85 : 1.05;
    for (let i = 0; i < w.segs; i++) {
      const p0 = this._pts[i];
      const p1 = this._pts[i + 1];
      this._tmpDir.subVectors(p1, p0);
      const len = this._tmpDir.length();
      if (len < 1e-4) continue;
      this._tmpDir.divideScalar(len);
      const seg = w.segments[i];
      seg.position.copy(p0).addScaledVector(this._tmpDir, len * 0.5);
      seg.quaternion.setFromUnitVectors(this._tmpUp, this._tmpDir);
      seg.scale.set(th, len * 1.02, th);
    }
    w.splat.position.set(toArr[0], toArr[1], toArr[2]);
  }

  resize(targetDpr = 1.5) {
    const dpr = Math.min(window.devicePixelRatio || 1, targetDpr);
    const w = Math.max(1, this.canvas.clientWidth);
    const h = Math.max(1, this.canvas.clientHeight);
    if (this._w !== w || this._h !== h || this._dpr !== dpr) {
      this._w = w;
      this._h = h;
      this._dpr = dpr;
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h, false);
    }
    return w / h;
  }

  renderFrame(state) {
    const {
      now, cam, player, todCurrent, game, tokens, bp,
      groundHeightBelowPlayer, cityGrid, webOrigins, combatWebBeam, targetDpr
    } = state;

    const aspect = this.resize(targetDpr);
    const T = now * 0.001;

    // --- Camera Transform (exact match to original lookAt + roll) ---
    this.camera.fov = cam.fov;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    const roll = cam.roll || 0;
    const cRx = Math.cos(cam.yaw);
    const cRz = -Math.sin(cam.yaw);
    this.camera.up.set(Math.sin(roll) * cRx, Math.cos(roll), Math.sin(roll) * cRz);
    this.camera.position.set(cam.x, cam.y, cam.z);

    const lookAtY = cam.lookY !== undefined ? cam.lookY : player.y + 3;
    const lookAtX = cam.lookX !== undefined ? cam.lookX : player.x;
    const lookAtZ = cam.lookZ !== undefined ? cam.lookZ : player.z;
    this._targetPos.set(lookAtX, lookAtY, lookAtZ);
    this.camera.lookAt(this._targetPos);
    this.camera.updateMatrixWorld();

    // Update VP matrix for custom world shader
    this.sharedUniforms.uVP.value.multiplyMatrices(
      this.camera.projectionMatrix,
      this.camera.matrixWorldInverse
    );
    this.sharedUniforms.uCam.value.set(cam.x, cam.y, cam.z);
    this.sharedUniforms.uTime.value = T;
    this.sharedUniforms.uSunDir.value.fromArray(todCurrent.sunDir);
    this.sharedUniforms.uSunCol.value.fromArray(todCurrent.sunCol);
    this.sharedUniforms.uAmbLow.value.fromArray(todCurrent.ambLow);
    this.sharedUniforms.uAmbHigh.value.fromArray(todCurrent.ambHigh);
    this.sharedUniforms.uFog.value.fromArray(todCurrent.fog);
    this.sharedUniforms.uWinLit.value = todCurrent.winLit;
    this.sharedUniforms.uWinCol.value.fromArray(todCurrent.winCol);
    this.sharedUniforms.uSunGlow.value.fromArray(todCurrent.sunGlow);
    if (cityGrid) {
      this.sharedUniforms.uGrid.value.set(cityGrid.ave, cityGrid.st, cityGrid.aveW, cityGrid.stW);
      this.sharedUniforms.uIslZ.value = cityGrid.islZ;
    }
    this.sharedUniforms.uWetness.value = game.wetness || 0.0;
    this.sharedUniforms.uLightning.value = game.lightningFlash || 0.0;

    // Sync sky dome uniforms
    this.skyUniforms.uAz.value = cam.yaw;
    this.skyUniforms.uPitch.value = cam.pitch || 0;
    this.skyUniforms.uHalfFov.value = (cam.fov * Math.PI) / 360;
    this.skyUniforms.uAspect.value = aspect;
    this.skyUniforms.uTime.value = T;
    this.skyUniforms.uWetness.value = game.wetness || 0.0;
    this.skyUniforms.uSky0.value.fromArray(todCurrent.sky0);
    this.skyUniforms.uSky1.value.fromArray(todCurrent.sky1);
    this.skyUniforms.uSky2.value.fromArray(todCurrent.sky2);
    this.skyUniforms.uSunGlow.value.fromArray(todCurrent.sunGlow);
    this.skyUniforms.uSunDir.value.fromArray(todCurrent.sunDir);
    this.skyUniforms.uSunCol.value.fromArray(todCurrent.sunCol);
    this.skyUniforms.uAmbLow.value.fromArray(todCurrent.ambLow);
    this.skyUniforms.uSunPower.value = todCurrent.sunPower;
    this.skyUniforms.uStarVis.value = todCurrent.starVis;

    // Sync Three.js FogExp2 to match horizon haze smoothly
    this.fog.color.setRGB(todCurrent.fog[0], todCurrent.fog[1], todCurrent.fog[2]);
    this.fog.density = 0.00046 + (game.wetness || 0) * 0.00038;

    // --- Sync PBR Three.js Lights for Spider-Man, Vehicles, NPCs & City Props ---
    const sd = this.sharedUniforms.uSunDir.value;
    const wetness = game.wetness || 0.0;
    const flash = game.lightningFlash || 0.0;
    this.sunLight.position.set(player.x + sd.x * 65, player.y + sd.y * 65 + 22, player.z + sd.z * 65);
    this.sunLight.target.position.set(player.x, player.y, player.z);
    this.sunLight.target.updateMatrixWorld();
    this.sunLight.color.setRGB(
      Math.min(1.6, todCurrent.sunCol[0] * (1 - wetness * 0.6) + flash * 0.8),
      Math.min(1.6, todCurrent.sunCol[1] * (1 - wetness * 0.6) + flash * 0.8),
      Math.min(1.6, todCurrent.sunCol[2] * (1 - wetness * 0.5) + flash * 0.9)
    );
    this.sunLight.intensity = 1.9 + todCurrent.winLit * 0.25 + flash * 1.4;

    this.hemiLight.color.setRGB(
      Math.min(1.0, todCurrent.ambHigh[0] * 1.95 + 0.16),
      Math.min(1.0, todCurrent.ambHigh[1] * 1.95 + 0.16),
      Math.min(1.0, todCurrent.ambHigh[2] * 1.95 + 0.20)
    );
    this.hemiLight.groundColor.setRGB(
      Math.min(1.0, todCurrent.ambLow[0] * 2.1 + 0.09),
      Math.min(1.0, todCurrent.ambLow[1] * 2.1 + 0.09),
      Math.min(1.0, todCurrent.ambLow[2] * 2.1 + 0.12)
    );
    this.hemiLight.intensity = 1.15 + (1 - wetness) * 0.25;

    this.rimLight.position.set(player.x - sd.x * 30, player.y + 12, player.z - sd.z * 30);
    this.rimLight.color.setRGB(
      0.38 + todCurrent.winCol[0] * 0.42,
      0.48 + todCurrent.winCol[1] * 0.42,
      0.66 + todCurrent.winCol[2] * 0.42
    );

    // Position skeletal shadow plane cleanly on surface directly below Spider-Man
    const surfY = groundHeightBelowPlayer !== undefined ? groundHeightBelowPlayer : 0;
    const heightAbove = Math.max(0, player.y - 2.5 - surfY);
    this.shadowPlane.visible = heightAbove < 45;
    this.shadowPlane.position.set(player.x, surfY + 0.08, player.z);
    this.shadowPlane.material.opacity = THREE.MathUtils.clamp(0.46 - heightAbove * 0.008, 0.08, 0.46);

    // --- Update Dynamic Batch Buffer ---
    if (bp > 0) {
      this.batchMesh.visible = true;
      this.batchIb.needsUpdate = true;
      this.batchGeo.setDrawRange(0, bp / 11);
    } else {
      this.batchMesh.visible = false;
    }

    // --- Update Tokens InstancedMesh ---
    let tCount = 0;
    for (let i = 0; i < tokens.length && tCount < 64; i++) {
      const t = tokens[i];
      const dx = t.x - cam.x, dz = t.z - cam.z;
      if (dx * dx + dz * dz > 1.1e6) continue;
      this._tmpPos.set(t.x, t.y + Math.sin(t.spin * 1.3) * 1.7, t.z);
      this._tmpEuler.set(0.5, t.spin, 0);
      this._tmpQuat.setFromEuler(this._tmpEuler);
      this._tmpScale.set(1, 1, 1);
      this._tmpMat4.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
      this.tokenMesh.setMatrixAt(tCount++, this._tmpMat4);
    }
    this.tokenMesh.count = tCount;
    this.tokenMesh.instanceMatrix.needsUpdate = true;

    // --- Update Anchor Target Indicator ---
    const a = player.preferredAnchor;
    if (a && (player.rope || player.zip || game.anchorReady)) {
      this.anchorIndicator.visible = true;
      this.anchorIndicator.position.set(a.ax, a.ay, a.az);
      this.anchorIndicator.rotation.set(T * 1.5, T * 2.5, 0);
      if (player.rope) {
        this.anchorIndicator.scale.setScalar(1.35);
        this.anchorIndicator.material.color.setRGB(0.3, 0.9, 1.0);
      } else if (player.zip) {
        this.anchorIndicator.scale.setScalar(1.3);
        this.anchorIndicator.material.color.setRGB(1.0, 0.7, 0.2);
      } else {
        this.anchorIndicator.scale.setScalar(1.1);
        this.anchorIndicator.material.color.setRGB(1.0, 0.18, 0.25);
      }
    } else {
      this.anchorIndicator.visible = false;
    }

    // --- Update Web Lines (from actual character wrist origins!) ---
    const spd = Math.hypot(player.vx, player.vy, player.vz);
    const airFast = !player.onGround && (Boolean(player.rope || player.ropeLeft || player.zip) || spd > 65);
    this._updateAirTrail(0, webOrigins.left, spd, airFast);
    this._updateAirTrail(1, webOrigins.right, spd, airFast);
    if (player.zip) {
      this._updateWebLine(0, webOrigins.right, [player.zip.ax, player.zip.ay, player.zip.az], player.zipTime || 0, spd, 220, true);
      this._updateWebLine(1, webOrigins.left, [player.zip.ax, player.zip.ay, player.zip.az], player.zipTime || 0, spd, 220, true);
    } else {
      if (player.rope) {
        const primaryOrigin = webOrigins.primarySide === 'L' ? webOrigins.left : webOrigins.right;
        this._updateWebLine(0, primaryOrigin, [player.rope.ax, player.rope.ay, player.rope.az], player.ropeTime || 0, spd, 220, false);
      } else {
        this.webLines[0].group.visible = false;
      }

      if (player.ropeLeft) {
        this._updateWebLine(1, webOrigins.left, [player.ropeLeft.ax, player.ropeLeft.ay, player.ropeLeft.az], player.ropeLeftTime || 0, spd, 220, false);
      } else if (combatWebBeam) {
        this._updateWebLine(1, webOrigins.right, [combatWebBeam.toX, combatWebBeam.toY, combatWebBeam.toZ], 0.02, 140, 220, true);
      } else {
        this.webLines[1].group.visible = false;
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}
