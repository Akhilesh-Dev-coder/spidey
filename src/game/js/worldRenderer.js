/**
 * worldRenderer.js
 * Unified single-context Three.js WebGLRenderer pipeline hosting:
 * - Existing Manhattan sky, water, land, buildings, traffic, pedestrians, enemies, particles, tokens
 * - Real-time PBR lighting + skeletal shadow receiver synced to TOD & weather
 * - Upgraded 3D catenary/vibrating silk web lines (single & dual-web)
 * - Rigged Spider-Man SkinnedMesh character sharing the exact same depth buffer & camera
 */

import * as THREE from '../vendor/three/three.module.min.js';

const SKY_VS = `
precision mediump float;
attribute vec3 position;
varying vec2 vP;
void main() {
  vP = position.xy;
  gl_Position = vec4(position.xy, 0.9995, 1.0);
}`;

const SKY_FS = `
precision mediump float;
varying vec2 vP;
uniform float uAz, uHalfFov, uAspect, uTime, uWetness;
uniform vec3 uSky0, uSky1, uSky2, uSunGlow;
uniform float uSunPower, uStarVis;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}

void main(){
  float t = clamp(vP.y*0.5+0.5, 0.0, 1.0);
  vec3 col = mix(uSky0, uSky1, smoothstep(0.02,0.30,t));
  col = mix(col, uSky2, smoothstep(0.26,0.85,t));
  vec3 rainSky = vec3(0.08, 0.09, 0.12);
  col = mix(col, rainSky, uWetness * 0.85);

  float az = uAz + vP.x*uHalfFov*uAspect;
  float cosAz = cos(az);
  float elev = vP.y * uHalfFov;
  float distToSun = acos(clamp(cosAz * cos(elev), -1.0, 1.0));

  float discSize = 0.055;
  float sunDisc = smoothstep(discSize, discSize - 0.005, distToSun);
  col += vec3(1.2, 1.1, 0.95) * sunDisc * (1.0 - uWetness * 0.95);

  float sunGlowVal = pow(max(0.0, cosAz), uSunPower) * (1.0 - smoothstep(0.0, 0.55, t));
  col += uSunGlow * sunGlowVal * (1.0 - uWetness * 0.90);

  float starVisFinal = uStarVis * (1.0 - uWetness);
  float stars = step(0.9977, hash(floor(vP * vec2(320.0, 220.0)))) * smoothstep(0.45, 0.9, t) * starVisFinal;
  col += vec3(1.6) * stars;

  float cloudCoord = az * 2.5 + vP.y * 1.5 + uTime * 0.025;
  float cloudStrength = sin(cloudCoord) * cos(cloudCoord * 0.6 + sin(cloudCoord * 1.3)) * 0.5 + 0.5;
  float cloudMask = smoothstep(0.12, 0.5, t) * (1.0 - smoothstep(0.65, 0.9, t));
  vec3 cloudCol = mix(vec3(1.0, 0.72, 0.65) * 0.85, vec3(0.18, 0.20, 0.25), uWetness);
  col = mix(col, cloudCol, cloudStrength * cloudMask * 0.35 * (1.0 - uWetness * 0.3));

  gl_FragColor = vec4(col, 1.0);
}`;

const WORLD_VS = `
precision highp float;
attribute vec3 aPos;
attribute vec3 aNrm;
attribute vec3 aCol;
attribute vec2 aUV;
uniform mat4 uVP;
uniform mat4 uModel;
varying vec3 vNrm, vCol, vW;
varying vec2 vUV;
void main(){
  vec4 wp = uModel * vec4(aPos, 1.0);
  vW = wp.xyz;
  vNrm = normalize((uModel * vec4(aNrm, 0.0)).xyz);
  vCol = aCol;
  vUV = aUV;
  gl_Position = uVP * wp;
}`;

const WORLD_FS = `
precision mediump float;
varying vec3 vNrm, vCol, vW;
varying vec2 vUV;
uniform vec3 uTint, uCam, uFog;
uniform float uMode, uEmis, uTime, uWetness, uLightning;
uniform vec3 uSunDir, uSunCol, uAmbLow, uAmbHigh, uWinCol;
uniform float uWinLit;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }

void main(){
  vec3 L = normalize(uSunDir);
  float diff = max(dot(vNrm,L),0.0);
  vec3 amb = mix(uAmbLow, uAmbHigh, vNrm.y*0.5+0.5);
  vec3 base = vCol * uTint;
  vec3 col = base*(amb + uSunCol*diff);

  if(uMode>0.5 && uMode<1.5){
    if(abs(vNrm.y)<0.5){
      float cat = floor(vUV.x / 50000.0 + 0.5);
      vec2 uv = vec2(vUV.x - cat * 50000.0, vUV.y);

      vec2 cell = vec2(4.4, 6.0);
      float wX = 0.16, wY = 0.22;
      float wW = 0.84, wH = 0.80;
      float threshold = 0.52;
      vec3 lightCol = uWinCol;
      float glassReflect = 0.0;

      if (cat == 1.0) {
        cell = vec2(3.5, 5.0); wX = 0.20; wY = 0.28; wW = 0.80; wH = 0.76;
        threshold = 0.65; lightCol = vec3(1.0, 0.75, 0.45);
      } else if (cat == 2.0) {
        cell = vec2(4.2, 5.8); wX = 0.15; wY = 0.20; wW = 0.85; wH = 0.80;
        threshold = 0.45; lightCol = vec3(0.82, 0.90, 1.0);
      } else if (cat == 3.0) {
        cell = vec2(6.0, 8.0); wX = 0.12; wY = 0.18; wW = 0.88; wH = 0.82;
        threshold = 0.38; lightCol = vec3(1.0, 0.85, 0.60); glassReflect = 0.25;
      } else if (cat == 4.0) {
        cell = vec2(7.0, 5.0); wX = 0.10; wY = 0.30; wW = 0.90; wH = 0.70;
        threshold = 0.72; lightCol = vec3(0.85, 0.80, 0.55);
      } else if (cat == 5.0) {
        cell = vec2(3.0, 4.5); wX = 0.22; wY = 0.25; wW = 0.78; wH = 0.75;
        threshold = 0.60; lightCol = vec3(1.0, 0.70, 0.40);
      } else if (cat == 6.0) {
        cell = vec2(5.0, 7.0); wX = 0.08; wY = 0.12; wW = 0.92; wH = 0.88;
        threshold = 0.40; lightCol = vec3(0.68, 0.85, 1.0); glassReflect = 0.70;
      } else if (cat == 7.0) {
        cell = vec2(8.0, 10.0); wX = 0.30; wY = 0.40; wW = 0.70; wH = 0.60;
        threshold = 0.85; lightCol = vec3(0.9, 0.8, 0.6);
      } else if (cat == 8.0) {
        cell = vec2(9.0, 8.0); wX = 0.40; wY = 0.40; wW = 0.60; wH = 0.60;
        threshold = 0.92; lightCol = vec3(1.0, 0.50, 0.15);
      } else if (cat == 9.0) {
        cell = vec2(5.5, 7.5); wX = 0.12; wY = 0.18; wW = 0.88; wH = 0.82;
        threshold = 0.32; lightCol = vec3(1.0, 0.92, 0.75); glassReflect = 0.40;
      }

      vec2 id = floor(uv / cell);
      vec2 g = fract(uv / cell);
      float w = step(wX, g.x) * step(g.x, wW) * step(wY, g.y) * step(g.y, wH);
      float h = hash(id);

      float lit = step(threshold, h) * uWinLit;
      lit *= 0.75 + 0.25 * step(0.5, fract(h * 31.0 + uTime * 0.05));

      vec3 windowColor = lightCol;
      if (h > 0.96 && (cat == 2.0 || cat == 3.0 || cat == 9.0)) {
        windowColor = mix(vec3(1.0, 0.15, 0.2), vec3(0.0, 0.95, 0.95), step(0.5, fract(h * 73.0)));
      }

      col = mix(col, windowColor * 1.45, w * lit * 0.95);
      col = mix(col, col * 0.30, w * (1.0 - lit));

      if (glassReflect > 0.0) {
        vec3 V = normalize(uCam - vW);
        vec3 R_dir = reflect(-V, vNrm);
        float reflectFactor = pow(1.0 - max(dot(vNrm, V), 0.0), 3.0) * glassReflect;
        vec3 envColor = mix(uAmbHigh, uSunCol, max(0.0, R_dir.y * 0.5 + 0.5));
        col += envColor * reflectFactor * 0.45 * (1.0 - uWetness * 0.6);
      }

      float border = step(0.96, max(g.x, g.y)) + step(max(g.x, g.y), 0.04);
      col = mix(col, col * 0.65, border * 0.4);
    } else {
      col *= 0.65;
    }
  } else if(uMode>1.5 && uMode<2.5){
    if(vUV.x>0.5){
      col = vec3(0.055,0.115,0.055)*(0.72+0.55*hash(floor(vW.xz*0.09)));
    } else {
      float posX = vW.x - sin(vW.z / 1891.0 * 1.35) * 72.0;
      vec2 gridPt = vec2(posX, vW.z);
      vec2 q = abs(fract(gridPt / vec2(150.0, 62.0)) - 0.5);
      float lane = smoothstep(0.47, 0.49, max(q.x, q.y));
      col = mix(col, vec3(0.55, 0.52, 0.40), lane * 0.28);

      float centerLineX = step(0.485, q.x) * (1.0 - step(0.493, q.x));
      float gapX = step(0.488, q.x) * (1.0 - step(0.490, q.x));
      col = mix(col, vec3(0.85, 0.65, 0.15), centerLineX * (1.0 - gapX) * 0.8);

      float inCrosswalk = step(0.42, q.x) * step(q.x, 0.45) * step(q.y, 0.41);
      float stripes = step(0.5, sin(gridPt.y * 1.5)) * inCrosswalk;
      col = mix(col, vec3(0.72, 0.72, 0.72), stripes * 0.65);

      if (uWetness > 0.0) {
        col *= (1.0 - uWetness * 0.45);
        float wave = sin(vW.x * 0.5 + uTime * 4.0) * cos(vW.z * 0.5 - uTime * 3.5);
        float reflectionStrength = uWetness * 0.35;
        col += vec3(0.4, 0.45, 0.6) * max(0.0, 0.5 + 0.5 * wave) * reflectionStrength;
      }
      col *= 0.70+0.30*hash(floor(vW.xz*0.22));
    }
  } else if(uMode>2.5 && uMode<3.5){
    float w1=sin(vW.x*0.021+uTime*0.7)+sin(vW.z*0.017-uTime*0.55);
    float w2=sin(vW.x*0.052-uTime*1.1)*0.5;
    float s=pow(max(0.0,(w1+w2)*0.42),3.0);
    col = mix(vec3(0.035,0.055,0.10), vec3(0.32,0.20,0.16), 0.45);
    col += vec3(1.0,0.62,0.32)*s*0.85;
  }

  float d=length(vW-uCam);
  col = mix(col, uFog, clamp(1.0-exp(-d*0.00085),0.0,1.0));
  gl_FragColor = vec4(col + base*uEmis + vec3(0.85, 0.88, 0.95) * uLightning * 0.78, 1.0);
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
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.7, 6000);
    this.fog = new THREE.FogExp2(0x4c4a59, 0.00085);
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
      uWetness: { value: 0.0 },
      uLightning: { value: 0.0 },
    };

    // 1. Sky Dome Quad
    this.skyUniforms = {
      uAz: { value: 0 },
      uHalfFov: { value: 0.6 },
      uAspect: { value: 1 },
      uTime: { value: 0 },
      uWetness: { value: 0 },
      uSky0: { value: new THREE.Vector3() },
      uSky1: { value: new THREE.Vector3() },
      uSky2: { value: new THREE.Vector3() },
      uSunGlow: { value: new THREE.Vector3() },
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

    // 3. Dynamic Batch Mesh (Cars, Peds, Enemies, Particles, Sparks)
    const { geo: batchGeo, ib: batchIb } = buildInterleavedGeometry(batchData, true);
    this.batchGeo = batchGeo;
    this.batchIb = batchIb;
    this.batchMat = this._makeWorldMaterial(0.0, 0.10);
    this.batchMesh = new THREE.Mesh(batchGeo, this.batchMat);
    this.batchMesh.frustumCulled = false;
    this.scene.add(this.batchMesh);

    // 4. PBR Lighting for Character + Skeletal Shadow Receiver
    this.hemiLight = new THREE.HemisphereLight(0x8aa2d0, 0x2a2f44, 1.15);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffcf9a, 2.2);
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

    this.rimLight = new THREE.DirectionalLight(0x70a8ff, 0.85);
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

    // 5. Tokens InstancedMesh (1 draw call for all 52 spinning tokens)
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

    // Anchor web-splat node
    const splatGeo = new THREE.SphereGeometry(0.65, 8, 8);
    const splatMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const splat = new THREE.Mesh(splatGeo, splatMat);
    group.add(splat);

    return { group, segments, splat, segs };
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
      groundHeightBelowPlayer, webOrigins, combatWebBeam, targetDpr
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
    this.camera.updateMatrixWorld(true);

    // Compute exact VP matrix for RawShaderMaterial world meshes
    this.sharedUniforms.uVP.value.multiplyMatrices(
      this.camera.projectionMatrix,
      this.camera.matrixWorldInverse
    );
    this.sharedUniforms.uCam.value.set(cam.x, cam.y, cam.z);
    this.sharedUniforms.uTime.value = T;
    this.sharedUniforms.uWetness.value = game.wetness || 0.0;

    const lightning = (game.lightningFlash > 0.0 && Math.sin(game.lightningFlash * 80.0) > 0.0) ? 1.0 : 0.0;
    this.sharedUniforms.uLightning.value = lightning;

    this.sharedUniforms.uSunDir.value.set(todCurrent.sunDir[0], todCurrent.sunDir[1], todCurrent.sunDir[2]);
    this.sharedUniforms.uSunCol.value.set(todCurrent.sunCol[0], todCurrent.sunCol[1], todCurrent.sunCol[2]);
    this.sharedUniforms.uAmbLow.value.set(todCurrent.ambLow[0], todCurrent.ambLow[1], todCurrent.ambLow[2]);
    this.sharedUniforms.uAmbHigh.value.set(todCurrent.ambHigh[0], todCurrent.ambHigh[1], todCurrent.ambHigh[2]);
    this.sharedUniforms.uWinLit.value = todCurrent.winLit;
    this.sharedUniforms.uWinCol.value.set(todCurrent.winCol[0], todCurrent.winCol[1], todCurrent.winCol[2]);

    // Fog sync
    let fogR = todCurrent.fog[0], fogG = todCurrent.fog[1], fogB = todCurrent.fog[2];
    if (game.wetness > 0.0) {
      fogR = fogR + (0.08 - fogR) * game.wetness * 0.85;
      fogG = fogG + (0.09 - fogG) * game.wetness * 0.85;
      fogB = fogB + (0.12 - fogB) * game.wetness * 0.85;
    }
    if (lightning > 0.5) {
      fogR = 0.85; fogG = 0.88; fogB = 0.95;
    }
    this.sharedUniforms.uFog.value.set(fogR, fogG, fogB);
    this.fog.color.setRGB(fogR, fogG, fogB);

    // Sky uniforms
    this.skyUniforms.uAz.value = cam.yaw + Math.PI - (-0.95);
    this.skyUniforms.uHalfFov.value = (cam.fov * Math.PI) / 360;
    this.skyUniforms.uAspect.value = aspect;
    this.skyUniforms.uTime.value = T;
    this.skyUniforms.uWetness.value = game.wetness || 0.0;
    this.skyUniforms.uSky0.value.set(...todCurrent.sky0);
    this.skyUniforms.uSky1.value.set(...todCurrent.sky1);
    this.skyUniforms.uSky2.value.set(...todCurrent.sky2);
    this.skyUniforms.uSunGlow.value.set(...todCurrent.sunGlow);
    this.skyUniforms.uSunPower.value = todCurrent.sunPower;
    this.skyUniforms.uStarVis.value = todCurrent.starVis;

    // --- Sync Character PBR Lighting & Shadow ---
    this.hemiLight.color.setRGB(
      Math.min(1.5, todCurrent.ambHigh[0] * 2.2),
      Math.min(1.5, todCurrent.ambHigh[1] * 2.2),
      Math.min(1.5, todCurrent.ambHigh[2] * 2.2)
    );
    this.hemiLight.groundColor.setRGB(
      Math.min(1.0, todCurrent.ambLow[0] * 1.8),
      Math.min(1.0, todCurrent.ambLow[1] * 1.8),
      Math.min(1.0, todCurrent.ambLow[2] * 1.8)
    );

    const sd = this.sharedUniforms.uSunDir.value;
    this.sunLight.position.set(player.x + sd.x * 50, player.y + sd.y * 50 + 20, player.z + sd.z * 50);
    this.sunLight.target.position.set(player.x, player.y, player.z);
    this.sunLight.target.updateMatrixWorld();
    this.sunLight.color.setRGB(
      Math.min(1.8, todCurrent.sunCol[0] * 1.15 + lightning * 1.5),
      Math.min(1.8, todCurrent.sunCol[1] * 1.15 + lightning * 1.5),
      Math.min(1.8, todCurrent.sunCol[2] * 1.15 + lightning * 1.6)
    );
    this.sunLight.intensity = 1.9 + lightning * 2.2;

    this.rimLight.position.set(player.x - sd.x * 30, player.y + 12, player.z - sd.z * 30);
    this.rimLight.color.setRGB(
      0.35 + todCurrent.winCol[0] * 0.45,
      0.45 + todCurrent.winCol[1] * 0.45,
      0.65 + todCurrent.winCol[2] * 0.45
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
    if (player.zip) {
      this._updateWebLine(0, webOrigins.right, [player.zip.ax, player.zip.ay, player.zip.az], player.zipTime || 0, spd, 180, true);
      this._updateWebLine(1, webOrigins.left, [player.zip.ax, player.zip.ay, player.zip.az], player.zipTime || 0, spd, 180, true);
    } else {
      if (player.rope) {
        const primaryOrigin = webOrigins.primarySide === 'L' ? webOrigins.left : webOrigins.right;
        this._updateWebLine(0, primaryOrigin, [player.rope.ax, player.rope.ay, player.rope.az], player.ropeTime || 0, spd, 180, false);
      } else {
        this.webLines[0].group.visible = false;
      }

      if (player.ropeLeft) {
        this._updateWebLine(1, webOrigins.left, [player.ropeLeft.ax, player.ropeLeft.ay, player.ropeLeft.az], player.ropeLeftTime || 0, spd, 180, false);
      } else if (combatWebBeam) {
        this._updateWebLine(1, webOrigins.right, [combatWebBeam.toX, combatWebBeam.toY, combatWebBeam.toZ], 0.02, 120, 180, true);
      } else {
        this.webLines[1].group.visible = false;
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}
