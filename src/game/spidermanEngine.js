"use strict";
import { UnifiedWorldRenderer } from './js/worldRenderer.js';
import { SpiderManCharacterController } from './js/characterSystem.js';
import { buildManhattanCity } from './js/cityBuilder.js';
import { EnvironmentInteractionSystem } from './js/envInteraction.js';
import { EnemyManager } from './js/enemySystem.js';
import { PlayerCombatController } from './js/combatSystem.js';
import { MissionSystem } from './js/missionSystem.js';
import { EnvironmentFX } from './js/environmentFX.js';
import { VehicleSystem } from './js/vehicleSystem.js';
import { NPCSystem } from './js/npcSystem.js';

export function initSpiderManGame() {
  const __ac = new AbortController();
  const __sig = __ac.signal;
  let __disposed = false;
  const __listen = (target, type, fn, opts) => {
    if (!target || typeof target.addEventListener !== "function") return;
    const nextOpts = opts && typeof opts === "object"
      ? { ...opts, signal: __sig }
      : { capture: Boolean(opts), signal: __sig };
    target.addEventListener(type, fn, nextOpts);
  };


/* ======================================================================
   ADDITIONAL REMASTERED SYSTEMS: Web Audio Engine, TOD, & Particles
   ====================================================================== */

// --- TOD Profiles definition ---
const TOD_PROFILES = {
  golden: {
    sunDir: [-0.68, 0.34, 0.42],
    sunCol: [1.42, 1.02, 0.66],
    ambLow: [0.18, 0.20, 0.28],
    ambHigh: [0.46, 0.56, 0.72],
    fog: [0.68, 0.64, 0.62],
    winLit: 0.45,
    winCol: [1.0, 0.80, 0.48],
    sky0: [0.90, 0.64, 0.44],
    sky1: [0.54, 0.64, 0.80],
    sky2: [0.14, 0.34, 0.66],
    sunGlow: [1.35, 0.76, 0.34],
    sunPower: 18.0,
    starVis: 0.0
  },
  overcast: {
    sunDir: [-0.45, 0.78, 0.32],
    sunCol: [0.76, 0.80, 0.86],
    ambLow: [0.22, 0.25, 0.30],
    ambHigh: [0.42, 0.47, 0.54],
    fog: [0.52, 0.56, 0.62],
    winLit: 0.55,
    winCol: [0.95, 0.88, 0.72],
    sky0: [0.56, 0.60, 0.66],
    sky1: [0.44, 0.49, 0.56],
    sky2: [0.28, 0.34, 0.42],
    sunGlow: [0.55, 0.58, 0.62],
    sunPower: 8.0,
    starVis: 0.0
  },
  dusk: {
    sunDir: [-0.62, 0.24, 0.38],
    sunCol: [1.18, 0.74, 0.50],
    ambLow: [0.12, 0.14, 0.24],
    ambHigh: [0.30, 0.35, 0.52],
    fog: [0.34, 0.32, 0.40],
    winLit: 0.95,
    winCol: [1.0, 0.78, 0.44],
    sky0: [0.72, 0.42, 0.28],
    sky1: [0.34, 0.40, 0.62],
    sky2: [0.06, 0.11, 0.26],
    sunGlow: [0.95, 0.48, 0.20],
    sunPower: 14.0,
    starVis: 0.85
  },
  night: {
    sunDir: [0.22, 0.88, -0.38],
    sunCol: [0.14, 0.18, 0.34],
    ambLow: [0.05, 0.07, 0.14],
    ambHigh: [0.09, 0.13, 0.24],
    fog: [0.05, 0.07, 0.13],
    winLit: 1.0,
    winCol: [1.0, 0.84, 0.52],
    sky0: [0.04, 0.06, 0.12],
    sky1: [0.02, 0.035, 0.08],
    sky2: [0.008, 0.015, 0.04],
    sunGlow: [0.18, 0.24, 0.42],
    sunPower: 52.0,
    starVis: 2.2
  },
  day: {
    sunDir: [-0.52, 0.80, 0.36],
    sunCol: [1.45, 1.38, 1.24],
    ambLow: [0.26, 0.30, 0.38],
    ambHigh: [0.50, 0.60, 0.76],
    fog: [0.68, 0.77, 0.88],
    winLit: 0.14,
    winCol: [0.85, 0.88, 0.92],
    sky0: [0.76, 0.86, 0.96],
    sky1: [0.46, 0.68, 0.92],
    sky2: [0.14, 0.44, 0.84],
    sunGlow: [1.25, 1.15, 0.96],
    sunPower: 26.0,
    starVis: 0.0
  },
  neon: {
    sunDir: [-0.62, 0.42, 0.30],
    sunCol: [0.85, 0.16, 0.72],
    ambLow: [0.06, 0.04, 0.14],
    ambHigh: [0.16, 0.08, 0.26],
    fog: [0.11, 0.06, 0.16],
    winLit: 1.0,
    winCol: [0.10, 0.92, 0.98],
    sky0: [0.38, 0.06, 0.28],
    sky1: [0.15, 0.03, 0.18],
    sky2: [0.02, 0.015, 0.06],
    sunGlow: [0.95, 0.08, 0.90],
    sunPower: 14.0,
    starVis: 1.1
  }
};
let currentTod = 'golden';
const TOD_KEYS = ['sunDir', 'sunCol', 'ambLow', 'ambHigh', 'fog', 'winLit', 'winCol', 'sky0', 'sky1', 'sky2', 'sunGlow', 'sunPower', 'starVis'];
let todCurrent = {};
function initTodCurrent() {
  const target = TOD_PROFILES[currentTod];
  for (const k of TOD_KEYS) {
    if (Array.isArray(target[k])) {
      todCurrent[k] = [...target[k]];
    } else {
      todCurrent[k] = target[k];
    }
  }
}
function updateTodTransition(dt) {
  const target = TOD_PROFILES[currentTod];
  const rate = 1 - Math.pow(0.05, dt);
  for (const k of TOD_KEYS) {
    if (Array.isArray(target[k])) {
      for (let i = 0; i < target[k].length; i++) {
        todCurrent[k][i] = lerp(todCurrent[k][i], target[k][i], rate);
      }
    } else {
      todCurrent[k] = lerp(todCurrent[k], target[k], rate);
    }
  }
}
initTodCurrent();

// --- Procedural Sound Engine ---
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.sfxVolume = 0.7;
    this.musicVolume = 0.4;
    this.windNode = null;
    this.windFilter = null;
    this.windGain = null;
    this.rainNode = null;
    this.rainFilter = null;
    this.rainGain = null;
    this.musicNodes = [];
    this.isMuted = false;
    this.musicTimer = null;
  }
  
  init() {
    if (this.ctx) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    this.ctx = new AudioContextClass();
    this.setupWind();
    this.setupRain();
    this.setupCityAmbience();
    this.startMusic();
  }

  setupRain() {
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * 1.5;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const click = Math.random() > 0.998 ? (Math.random() * 0.8) : 0.0;
      data[i] = (Math.random() * 0.15 - 0.075) + click;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    this.rainFilter = this.ctx.createBiquadFilter();
    this.rainFilter.type = 'highpass';
    this.rainFilter.frequency.value = 1800;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.0;
    noise.connect(this.rainFilter);
    this.rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.ctx.destination);
    noise.start();
    this.rainNode = noise;
  }

  playThunder() {
    if (!this.ctx || this.isMuted) return;
    const now = this.ctx.currentTime;
    const bufferSize = this.ctx.sampleRate * 1.5;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const t = i / bufferSize;
      data[i] = (Math.random() * 2 - 1) * Math.exp(-t * 6.0);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(300, now);
    filter.frequency.exponentialRampToValueAtTime(30, now + 1.2);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.7 * this.sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 1.4);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
    noise.stop(now + 1.5);
  }

  setupWind() {
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.Q.value = 3.0;
    this.windFilter.frequency.value = 200;
    
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.0;
    
    noise.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.ctx.destination);
    
    noise.start();
    this.windNode = noise;
  }

  updateWeatherSound(speed, wetness, isDiving) {
    if (!this.ctx || this.isMuted) return;
    if (this.windFilter && this.windGain) {
      let effectiveSpeed = speed;
      if (isDiving) effectiveSpeed = Math.max(effectiveSpeed, 145);
      const spdRatio = clamp(effectiveSpeed / 150, 0, 1.3);
      const freq = 100 + spdRatio * 1000 + (wetness * 200.0);
      const vol = (spdRatio * spdRatio * 0.28 + (wetness * 0.12)) * this.sfxVolume;
      const now = this.ctx.currentTime;
      this.windFilter.frequency.setTargetAtTime(freq, now, 0.1);
      this.windGain.gain.setTargetAtTime(vol, now, 0.12);
    }
    if (this.rainGain) {
      const vol = wetness * 0.26 * this.sfxVolume;
      const now = this.ctx.currentTime;
      this.rainGain.gain.setTargetAtTime(vol, now, 0.2);
    }
  }

  playShoot() {
    if (!this.ctx || this.isMuted) return;
    const now = this.ctx.currentTime;
    
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(800, now);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.15);
    
    gain.gain.setValueAtTime(0.25 * this.sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
    
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);

    const bufferSize = this.ctx.sampleRate * 0.1;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2000, now);
    filter.frequency.exponentialRampToValueAtTime(500, now + 0.1);
    
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.12 * this.sfxVolume, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
    
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.ctx.destination);
    noise.start(now);
    noise.stop(now + 0.1);
  }

  playRelease() {
    if (!this.ctx || this.isMuted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.linearRampToValueAtTime(600, now + 0.05);
    
    gain.gain.setValueAtTime(0.08 * this.sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.05);
    
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  playZip() {
    if (!this.ctx || this.isMuted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(100, now);
    osc.frequency.exponentialRampToValueAtTime(800, now + 0.2);
    
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1000, now);
    
    gain.gain.setValueAtTime(0.15 * this.sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
    
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  playPunch() {
    if (!this.ctx || this.isMuted) return;
    const now = this.ctx.currentTime;
    
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.linearRampToValueAtTime(40, now + 0.12);
    
    oscGain.gain.setValueAtTime(0.55 * this.sfxVolume, now);
    oscGain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
    
    osc.connect(oscGain);
    oscGain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);

    const bufferSize = this.ctx.sampleRate * 0.08;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(300, now);
    
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.35 * this.sfxVolume, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
    
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.ctx.destination);
    noise.start(now);
    noise.stop(now + 0.08);
  }

  playWipeout() {
    if (!this.ctx || this.isMuted) return;
    const now = this.ctx.currentTime;
    
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(90, now);
    osc.frequency.linearRampToValueAtTime(20, now + 0.4);
    
    gain.gain.setValueAtTime(0.8 * this.sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
    
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.41);
    
    const bufferSize = this.ctx.sampleRate * 0.3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(150, now);
    
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.5 * this.sfxVolume, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
    
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.ctx.destination);
    noise.start(now);
    noise.stop(now + 0.3);
  }

  playToken() {
    if (!this.ctx || this.isMuted) return;
    const now = this.ctx.currentTime;
    
    const playPing = (freq, delay) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + delay);
      
      gain.gain.setValueAtTime(0.0, now + delay);
      gain.gain.linearRampToValueAtTime(0.15 * this.sfxVolume, now + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.005, now + delay + 0.35);
      
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + 0.4);
    };
    
    playPing(523.25, 0.0);
    playPing(783.99, 0.08);
  }

  playTrick() {
    if (!this.ctx || this.isMuted) return;
    const now = this.ctx.currentTime;
    
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.linearRampToValueAtTime(320, now + 0.15);
    osc.frequency.linearRampToValueAtTime(180, now + 0.3);
    
    gain.gain.setValueAtTime(0.12 * this.sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
    
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.31);
  }

  startMusic() {
    if (this.isMuted) return;
    
    const playChord = (chord, duration) => {
      if (!this.ctx || this.isMuted) return;
      const now = this.ctx.currentTime;
      const nodes = [];
      
      chord.forEach(freq => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        
        gain.gain.setValueAtTime(0.0, now);
        gain.gain.linearRampToValueAtTime(0.03 * this.musicVolume, now + 2.0);
        gain.gain.setValueAtTime(0.03 * this.musicVolume, now + duration - 2.0);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(400, now);
        
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);
        
        osc.start(now);
        osc.stop(now + duration);
        nodes.push({ osc, gain });
      });
      
      this.musicNodes = nodes;
    };
    
    const chords = [
      [130.81, 164.81, 196.00, 246.94], // C3, E3, G3, B3
      [110.00, 130.81, 164.81, 196.00], // A2, C3, E3, G3
      [87.31,  130.81, 174.61, 218.27], // F2, C3, F3, A3
      [98.00,  146.83, 196.00, 246.94]  // G2, D3, G3, B3
    ];
    
    let index = 0;
    const duration = 8.0;
    
    const loop = () => {
      if (this.isMuted) return;
      playChord(chords[index], duration);
      index = (index + 1) % chords.length;
      this.musicTimer = setTimeout(loop, (duration - 0.2) * 1000);
    };
    
    loop();
  }
  
  stopMusic() {
    clearTimeout(this.musicTimer);
    this.musicNodes.forEach(node => {
      try {
        node.osc.stop();
      } catch (e) {}
    });
    this.musicNodes = [];
  }
  
  setSfxVolume(val) {
    this.sfxVolume = clamp(val, 0, 1);
  }
  
  setMusicVolume(val) {
    this.musicVolume = clamp(val, 0, 1);
    this.musicNodes.forEach(node => {
      if (this.ctx) {
        const now = this.ctx.currentTime;
        node.gain.gain.setTargetAtTime(0.03 * this.musicVolume, now, 0.2);
      }
    });
  }

  _playTone(freqStart, freqEnd, dur, type = 'sine', vol = 0.2, noiseAmt = 0) {
    if (!this.ctx || this.isMuted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + dur);
    gain.gain.setValueAtTime(vol * this.sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.005, now + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);

    if (noiseAmt > 0) {
      const bs = Math.max(128, (this.ctx.sampleRate * dur) | 0);
      const buf = this.ctx.createBuffer(1, bs, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bs; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / bs * 3.5);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(noiseAmt * this.sfxVolume, now);
      ng.gain.exponentialRampToValueAtTime(0.005, now + dur);
      src.connect(ng);
      ng.connect(this.ctx.destination);
      src.start(now);
    }
  }

  setupCityAmbience() {
    if (!this.ctx || this.cityAmbienceNode) return;
    const bs = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, bs, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bs; i++) data[i] = (Math.random() * 2 - 1) * 0.45;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 180;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.05 * this.sfxVolume;
    src.connect(lp);
    lp.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
    this.cityAmbienceNode = src;
    this.cityAmbienceGain = gain;
    this.hornTimer = setInterval(() => {
      if (!this.ctx || this.isMuted || __disposed) return;
      if (Math.random() < 0.35 && player && player.y < 140) this.playDistantHorn();
    }, 6500);
  }

  playDistantHorn() {
    if (!this.ctx || this.isMuted) return;
    const now = this.ctx.currentTime;
    const vol = 0.022 * this.sfxVolume;
    const base = 290 + Math.random() * 65;
    for (const detune of [0, 1.24]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(base * (detune || 1), now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
      osc.connect(lp); lp.connect(g); g.connect(this.ctx.destination);
      osc.start(now); osc.stop(now + 0.42);
    }
  }

  playLightHit() { this._playTone(210, 62, 0.11, 'triangle', 0.28, 0.16); }
  playHeavyHit() { this._playTone(150, 32, 0.22, 'sawtooth', 0.42, 0.28); }
  playKick() { this._playTone(260, 55, 0.15, 'triangle', 0.34, 0.20); }
  playBlock() { this._playTone(540, 220, 0.10, 'square', 0.18, 0.10); }
  playDodge() { this._playTone(320, 720, 0.12, 'sine', 0.14, 0.12); }
  playPerfectDodge() {
    this._playTone(520, 1240, 0.18, 'sine', 0.22, 0.06);
    this._playTone(260, 90, 0.25, 'triangle', 0.16, 0);
  }
  playCounter() {
    this._playTone(680, 260, 0.14, 'triangle', 0.30, 0.18);
    this._playTone(140, 48, 0.16, 'sine', 0.35, 0);
  }
  playWebShot() { this._playTone(980, 340, 0.09, 'triangle', 0.22, 0.15); }
  playWebImpact() { this._playTone(420, 160, 0.08, 'sine', 0.16, 0.14); }
  playWebYank() { this._playTone(380, 860, 0.14, 'triangle', 0.22, 0.12); }
  playEnvThrow() { this._playTone(280, 110, 0.18, 'sawtooth', 0.20, 0.20); }
  playObjectBreak() { this._playTone(180, 45, 0.24, 'square', 0.30, 0.32); }
  playDefeat() { this._playTone(260, 65, 0.22, 'triangle', 0.28, 0.14); }
  playGunshot() { this._playTone(720, 85, 0.12, 'sawtooth', 0.24, 0.28); }
  playBossRoar() { this._playTone(115, 42, 0.48, 'sawtooth', 0.38, 0.22); }
  playBossShockwave() { this._playTone(165, 28, 0.42, 'sawtooth', 0.46, 0.34); }
  playMissionComplete() {
    if (!this.ctx || this.isMuted) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      setTimeout(() => this._playTone(freq, freq * 1.01, 0.22, 'triangle', 0.22, 0), i * 80);
    });
  }
}
const sfx = new SoundEngine();

// --- 3D Particle System (Pooled, Zero-Allocation) ---
const MAX_PARTICLES = 800;
const particlePool = Array.from({length: MAX_PARTICLES}, () => ({
  active: false,
  x: 0, y: 0, z: 0,
  vx: 0, vy: 0, vz: 0,
  r: 0, g: 0, b: 0,
  sx: 0, sy: 0, sz: 0,
  life: 0, maxLife: 0,
  type: ''
}));
let activeParticleCount = 0;

function spawnParticle(x, y, z, vx, vy, vz, r, g, b, sx, sy, sz, life, type) {
  let limit = MAX_PARTICLES;
  if (game.quality === 'low') limit = 150;
  else if (game.quality === 'med') limit = 350;
  else if (game.quality === 'high') limit = 600;
  
  if (activeParticleCount >= limit) return;
  
  for (let i = 0; i < MAX_PARTICLES; i++) {
    const p = particlePool[i];
    if (!p.active) {
      p.active = true;
      p.x = x; p.y = y; p.z = z;
      p.vx = vx; p.vy = vy; p.vz = vz;
      p.r = r; p.g = g; p.b = b;
      p.sx = sx; p.sy = sy; p.sz = sz;
      p.life = life; p.maxLife = life;
      p.type = type;
      activeParticleCount++;
      break;
    }
  }
}

function updateParticles(dt) {
  activeParticleCount = 0;
  for (let i = 0; i < MAX_PARTICLES; i++) {
    const p = particlePool[i];
    if (!p.active) continue;
    
    p.life -= dt;
    if (p.life <= 0) {
      p.active = false;
      continue;
    }
    
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    
    activeParticleCount++;
    
    if (p.type === 'spark') {
      p.vy += -24 * dt;
      const f = Math.pow(0.5, dt);
      p.vx *= f; p.vz *= f;
    } else if (p.type === 'dust') {
      p.vy += 4 * dt;
      const f = Math.pow(0.2, dt);
      p.vx *= f; p.vz *= f;
    } else if (p.type === 'wind') {
      const f = Math.pow(0.8, dt);
      p.vx *= f; p.vy *= f; p.vz *= f;
    }
  }
}
/* ======================================================================
   SPIDER-MAN — MANHATTAN SANDBOX
   Single-file WebGL open-world traversal sandbox. No libraries, no assets.

     1  Math (mat4)
     2  Shaders
     3  GL setup
     4  Box geometry + dynamic batching
     5  Island / Manhattan street grid / landmarks
     6  Traffic + pedestrians
     7  Player physics: swinging, zipping, wipeouts
     8  Camera
     9  Input: DualSense gamepad + keyboard/mouse
    10  Render + minimap
    11  Game loop
   ====================================================================== */

/* ============================ 1. MATH ============================ */
function mul(o,a,b){
  for(let c=0;c<4;c++){
    const b0=b[c*4],b1=b[c*4+1],b2=b[c*4+2],b3=b[c*4+3];
    o[c*4  ]=a[0]*b0+a[4]*b1+a[8 ]*b2+a[12]*b3;
    o[c*4+1]=a[1]*b0+a[5]*b1+a[9 ]*b2+a[13]*b3;
    o[c*4+2]=a[2]*b0+a[6]*b1+a[10]*b2+a[14]*b3;
    o[c*4+3]=a[3]*b0+a[7]*b1+a[11]*b2+a[15]*b3;
  }
  return o;
}
function identity(o){o.fill(0);o[0]=o[5]=o[10]=o[15]=1;return o;}
function perspective(o,fovDeg,asp,n,f){
  const t=1/Math.tan(fovDeg*Math.PI/360),nf=1/(n-f);
  o.fill(0);o[0]=t/asp;o[5]=t;o[10]=(f+n)*nf;o[11]=-1;o[14]=2*f*n*nf;return o;
}
function lookAt(o,e,at,up){
  let zx=e[0]-at[0],zy=e[1]-at[1],zz=e[2]-at[2];
  let l=Math.hypot(zx,zy,zz)||1;zx/=l;zy/=l;zz/=l;
  let xx=up[1]*zz-up[2]*zy,xy=up[2]*zx-up[0]*zz,xz=up[0]*zy-up[1]*zx;
  l=Math.hypot(xx,xy,xz)||1;xx/=l;xy/=l;xz/=l;
  const yx=zy*xz-zz*xy,yy=zz*xx-zx*xz,yz=zx*xy-zy*xx;
  o[0]=xx;o[1]=yx;o[2]=zx;o[3]=0;
  o[4]=xy;o[5]=yy;o[6]=zy;o[7]=0;
  o[8]=xz;o[9]=yz;o[10]=zz;o[11]=0;
  o[12]=-(xx*e[0]+xy*e[1]+xz*e[2]);
  o[13]=-(yx*e[0]+yy*e[1]+yz*e[2]);
  o[14]=-(zx*e[0]+zy*e[1]+zz*e[2]);
  o[15]=1;return o;
}
/** Translate + non-uniform scale + Ry then Rx. */
function trs(o,x,y,z,sx,sy,sz,ry,rx){
  const cy=Math.cos(ry),sy_=Math.sin(ry),cx=Math.cos(rx||0),sx_=Math.sin(rx||0);
  o[0]=cy*sx;      o[1]=0*sx;   o[2]=-sy_*sx;    o[3]=0;
  o[4]=sy_*sx_*sy; o[5]=cx*sy;  o[6]=cy*sx_*sy;  o[7]=0;
  o[8]=sy_*cx*sz;  o[9]=-sx_*sz;o[10]=cy*cx*sz;  o[11]=0;
  o[12]=x;o[13]=y;o[14]=z;o[15]=1;return o;
}
/** Stretch the unit box so local +Z spans from -> to (used for web lines). */
function betweenPoints(o,from,to,th){
  let dx=to[0]-from[0],dy=to[1]-from[1],dz=to[2]-from[2];
  const len=Math.hypot(dx,dy,dz)||.001;dx/=len;dy/=len;dz/=len;
  let ux=0,uy=1,uz=0; if(Math.abs(dy)>.99){ux=1;uy=0;}
  let rx=uy*dz-uz*dy,ry=uz*dx-ux*dz,rz=ux*dy-uy*dx;
  const l=Math.hypot(rx,ry,rz)||1;rx/=l;ry/=l;rz/=l;
  const vx=dy*rz-dz*ry,vy=dz*rx-dx*rz,vz=dx*ry-dy*rx;
  o[0]=rx*th;o[1]=ry*th;o[2]=rz*th;o[3]=0;
  o[4]=vx*th;o[5]=vy*th;o[6]=vz*th;o[7]=0;
  o[8]=dx*len;o[9]=dy*len;o[10]=dz*len;o[11]=0;
  o[12]=(from[0]+to[0])/2;o[13]=(from[1]+to[1])/2;o[14]=(from[2]+to[2])/2;o[15]=1;
  return o;
}
const clamp=(v,a,b)=>v<a?a:(v>b?b:v);
const lerp=(a,b,t)=>a+(b-a)*t;

/* ============================ 2 & 3. UNIFIED RENDERER SETUP ============================ */
const canvas = document.getElementById('cv');
const MAX_BATCH = 1600;
const batchData = new Float32Array(MAX_BATCH * 36 * 11);
let bp = 0;

let worldRenderer;
try {
  worldRenderer = new UnifiedWorldRenderer(canvas, batchData);
} catch (err) {
  document.getElementById('ovMsg').textContent = 'This browser could not create a WebGL context.';
  throw err;
}

const envFX = new EnvironmentFX(worldRenderer.scene);
const vehicleSys = new VehicleSystem(worldRenderer.scene);
const npcSys = new NPCSystem(worldRenderer.scene);

const loaderBadge = document.getElementById('modelLoader');
const loaderText = document.getElementById('modelLoaderText');
const character = new SpiderManCharacterController(worldRenderer.scene, {
  onStatus(info) {
    if (__disposed || !loaderBadge || !loaderText) return;
    loaderText.textContent = info.message;
    if (info.phase === 'ready') {
      loaderBadge.classList.add('done');
      setTimeout(() => { if (!__disposed) loaderBadge.classList.add('hidden'); }, 1400);
    } else if (info.phase === 'fallback') {
      loaderBadge.classList.add('warn');
      setTimeout(() => { if (!__disposed) loaderBadge.classList.add('hidden'); }, 5000);
    }
  }
});
character.load(`${import.meta.env.BASE_URL}assets/spiderman.glb`);

/* =============== 4. GEOMETRY: boxes & dynamic batching =============== */
const FC=[
  [[1,0,0],[1,1,0],[1,1,1],[1,0,1]],   // +X
  [[0,0,0],[0,0,1],[0,1,1],[0,1,0]],   // -X
  [[0,1,0],[0,1,1],[1,1,1],[1,1,0]],   // +Y
  [[0,0,0],[1,0,0],[1,0,1],[0,0,1]],   // -Y
  [[0,0,1],[1,0,1],[1,1,1],[0,1,1]],   // +Z
  [[0,0,0],[0,1,0],[1,1,0],[1,0,0]]    // -Z
];
const FN=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const TRI=[0,1,2,0,2,3];

/** Push an axis-aligned box (world space) into a plain array. */
function pushBox(a,cx,cy,cz,w,h,d,r,g,b,uvWorld,parkFlag,category){
  const X=[cx-w/2,cx+w/2],Y=[cy-h/2,cy+h/2],Z=[cz-d/2,cz+d/2];
  for(let f=0;f<6;f++){
    const n=FN[f],cs=FC[f];
    for(let t=0;t<6;t++){
      const c=cs[TRI[t]];
      const x=X[c[0]],y=Y[c[1]],z=Z[c[2]];
      let u=0,v=0;
      if(uvWorld){
        const catOffset = (category !== undefined) ? category * 50000.0 : 0.0;
        if(n[1]!==0){u=x;v=z;}
        else if(n[0]!==0){u=z + catOffset;v=y;}
        else {u=x + catOffset;v=y;}
      }
      else if(parkFlag!==undefined){ u=parkFlag; v=0; }
      a.push(x,y,z,n[0],n[1],n[2],r,g,b,u,v);
    }
  }
}

/** Append a box to the batch, rotated by Ry(yaw) * Rx(pitch).
    The pitch term is what lets limbs swing forward and back. */
function emitBox(cx,cy,cz,hw,hh,hd,yaw,r,g,b,pitch){
  if(bp+396>batchData.length) return;
  const cw=Math.cos(yaw), sw=Math.sin(yaw);
  const p=pitch||0, cp=Math.cos(p), sp=Math.sin(p);
  const LX=[-hw,hw],LY=[-hh,hh],LZ=[-hd,hd];
  for(let f=0;f<6;f++){
    const n=FN[f],cs=FC[f];
    // Normal through Rx then Ry
    const ax=n[0], ay=n[1]*cp-n[2]*sp, az=n[1]*sp+n[2]*cp;
    const nx=ax*cw+az*sw, ny=ay, nz=-ax*sw+az*cw;
    for(let t=0;t<6;t++){
      const k=cs[TRI[t]];
      const lx=LX[k[0]],ly=LY[k[1]],lz=LZ[k[2]];
      const bx=lx, by=ly*cp-lz*sp, bz=ly*sp+lz*cp;
      batchData[bp++]=cx+bx*cw+bz*sw;
      batchData[bp++]=cy+by;
      batchData[bp++]=cz-bx*sw+bz*cw;
      batchData[bp++]=nx;batchData[bp++]=ny;batchData[bp++]=nz;
      batchData[bp++]=r;batchData[bp++]=g;batchData[bp++]=b;
      batchData[bp++]=0;batchData[bp++]=0;
    }
  }
}

/** A limb hanging from a pivot, swinging about its own local X axis.
    Rotating about the shoulder/hip rather than the limb centre is what makes
    a walk cycle read correctly. */
function emitLimb(px,py,pz,yaw,pitch,len,th,r,g,b){
  const cp=Math.cos(pitch), sp=Math.sin(pitch);
  const oy=-len*0.5*cp, oz=-len*0.5*sp;      // centre, half a limb down
  const cw=Math.cos(yaw), sw=Math.sin(yaw);
  emitBox(px+oz*sw, py+oy, pz+oz*cw, th, len*0.5, th, yaw, r,g,b, pitch);
}

/** Torso + head + two arms + two legs, 6 boxes, with per-limb swing. */
function emitHumanoid(x,y,z,yaw,s,bc,hc,aL,aR,lL,lR,lean){
  const cw=Math.cos(yaw), sw=Math.sin(yaw);
  emitBox(x, y+1.55*s, z, 0.56*s,0.70*s,0.34*s, yaw, bc[0],bc[1],bc[2], lean);
  emitBox(x, y+2.58*s, z, 0.33*s,0.30*s,0.33*s, yaw, hc[0],hc[1],hc[2], lean);
  const sh=0.74*s, hp=0.30*s;
  emitLimb(x-sh*cw, y+2.14*s, z+sh*sw, yaw, aL, 1.02*s, 0.17*s, bc[0]*.86,bc[1]*.86,bc[2]*.86);
  emitLimb(x+sh*cw, y+2.14*s, z-sh*sw, yaw, aR, 1.02*s, 0.17*s, bc[0]*.86,bc[1]*.86,bc[2]*.86);
  emitLimb(x-hp*cw, y+0.90*s, z+hp*sw, yaw, lL, 0.94*s, 0.20*s, bc[0]*.55,bc[1]*.55,bc[2]*.68);
  emitLimb(x+hp*cw, y+0.90*s, z-hp*sw, yaw, lR, 0.94*s, 0.20*s, bc[0]*.55,bc[1]*.55,bc[2]*.68);
}

/* ============= 5. MANHATTAN: island, grid, landmarks ============= */
const AVE=190;          // avenue spacing (X) — wider, cinematic swinging canyons
const ST=84;            // street spacing (Z) — spacious cross-streets
const AVE_W=62, ST_W=38;
let NAVE=9, NST=62;
let ISL_Z=(NST-1)*ST/2;        // island half-length  (~2562)
let ISL_X=(NAVE-1)*AVE/2;      // island half-width   (~760)

/** Island centreline drifts, mimicking Manhattan's tilt. */
const centreX=z=>Math.sin(z/ISL_Z*1.35)*72;
/** Half-width of the island at a given z, tapering to points at both tips. */
function halfWidth(z){
  const t=Math.abs(z)/ISL_Z;
  if(t>1) return -1;
  const taper=clamp((1-t)/0.17,0,1);
  return ISL_X*(0.34+0.66*taper);
}
const onLand=(x,z)=>{
  const hw=halfWidth(z);
  return hw>0 && Math.abs(x-centreX(z))<hw;
};

// Central Park: a long green rectangle uptown
let PARK={x0:-250,x1:40,z0:520,z1:1210};
function updatePark() {
  PARK.x0 = -ISL_X * 0.42;
  PARK.x1 = ISL_X * 0.07;
  PARK.z0 = ISL_Z * 0.27;
  PARK.z1 = ISL_Z * 0.64;
}
const inPark=(x,z)=>x>PARK.x0&&x<PARK.x1&&z>PARK.z0&&z<PARK.z1;

let seed=(Math.random()*1e9)|0;
const rnd=()=>{seed=(seed*1664525+1013904223)&0x7fffffff;return seed/0x7fffffff;};

const buildings=[];
const grid=new Map();                 // "gx,gz" -> [buildings]
const GC=90;                          // spatial hash cell size
const gkey=(x,z)=>((x/GC)|0)+','+((z/GC)|0);
function gAdd(b){
  const x0=((b.x-b.w/2)/GC)|0, x1=((b.x+b.w/2)/GC)|0;
  const z0=((b.z-b.d/2)/GC)|0, z1=((b.z+b.d/2)/GC)|0;
  for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++){
    const k=i+','+j; let a=grid.get(k); if(!a){a=[];grid.set(k,a);} a.push(b);
  }
}
function nearBuildings(x,z,r){
  const out=[],seen=new Set();
  const x0=((x-r)/GC)|0,x1=((x+r)/GC)|0,z0=((z-r)/GC)|0,z1=((z+r)/GC)|0;
  for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++){
    const a=grid.get(i+','+j); if(!a) continue;
    for(const b of a) if(!seen.has(b)){seen.add(b);out.push(b);}
  }
  return out;
}

/** Hand-placed towers so the skyline has recognisable anchors. */
const LANDMARKS=[
  {name:'Empire State', x:-80,  z:-160, w:86, d:86, h:540, spire:160, col:[.20,.21,.26]},
  {name:'Chrysler',     x: 270, z:-420, w:66, d:66, h:440, spire:140, col:[.23,.22,.20]},
  {name:'432 Park',     x:-180, z: 400, w:40, d:40, h:580, spire:24,  col:[.26,.26,.29]},
  {name:'MetLife',      x: 160, z:-300, w:126,d:64, h:360, spire:0,   col:[.19,.20,.24]},
  {name:'One WTC',      x: -40, z:-1980,w:72, d:72, h:570, spire:140, col:[.21,.24,.30]},
  {name:'Rockefeller',  x:-260, z:-60,  w:96, d:60, h:390, spire:0,   col:[.20,.19,.22]}
];

function buildWorld(){
  const city = buildManhattanCity({
    NAVE, NST, AVE, ST, AVE_W, ST_W, ISL_X, ISL_Z,
    centreX, halfWidth, onLand, inPark, LANDMARKS, rnd, pushBox
  });

  buildings.length = 0; grid.clear();
  for (const bb of city.buildings) {
    buildings.push(bb);
    gAdd(bb);
  }

  /* ---------- Land surface: a grid of quads following the island ---------- */
  const land=[];
  const XSTEP=34, ZSTEP=ST;
  for(let z=-ISL_Z;z<ISL_Z;z+=ZSTEP){
    const hw=halfWidth(z+ZSTEP/2); if(hw<=0) continue;
    const c=centreX(z+ZSTEP/2);
    for(let x=c-hw;x<c+hw;x+=XSTEP){
      const w=Math.min(XSTEP,c+hw-x);
      const park=inPark(x+w/2-c,z+ZSTEP/2)?1:0;
      pushBox(land,x+w/2,-0.6,z+ZSTEP/2,w,1.2,ZSTEP,
              .052,.055,.064,false,park);
    }
  }

  /* ---------- River: one big plane under everything ---------- */
  const water=[];
  pushBox(water,0,-2.2,0,ISL_X*9,1.0,ISL_Z*2.7,.05,.07,.12,false);

  worldRenderer.setWorldArrays(water, land, city.arr);
  envFX.populate(city);
  return {
    water,
    land,
    arr: city.arr,
    alleys: city.alleys,
    hideoutSites: city.hideoutSites,
    interactiveProps: city.interactiveProps,
  };
}
let world=buildWorld();

/* ============== 6. TRAFFIC & PEDESTRIANS ============== */
const CAR_COLS=[[.72,.10,.11],[.10,.14,.42],[.80,.78,.74],[.13,.14,.16],
                [.70,.62,.16],[.16,.42,.30],[.55,.56,.60]];
const cars=[], peds=[];

function spawnTraffic(){
  cars.length=0;
  /* Avenue traffic: fixed X, moving along Z. Alternate avenues run opposite
     directions, the way Manhattan's one-way avenues do. */
  for(let a=0;a<NAVE;a++){
    const ax=(a-(NAVE-1)/2)*AVE;
    const dir=(a%2)?1:-1;
    for(let k=0;k<11;k++){
      const z=-ISL_Z+rnd()*ISL_Z*2;
      cars.push({axis:'z',ax,z,x:ax+centreX(z)+dir*7,dir,
                 spd:26+rnd()*22,col:CAR_COLS[(rnd()*CAR_COLS.length)|0],
                 truck:rnd()<0.18});
    }
  }
  /* Cross-street traffic: fixed Z, moving along X. */
  for(let s=0;s<NST;s+=2){
    const sz=(s-(NST-1)/2)*ST;
    if(halfWidth(sz)<=0) continue;
    const dir=(s%4)?1:-1;
    for(let k=0;k<2;k++){
      cars.push({axis:'x',sz,z:sz+dir*6,x:centreX(sz)+(rnd()*2-1)*halfWidth(sz)*.9,
                 dir,spd:20+rnd()*16,col:CAR_COLS[(rnd()*CAR_COLS.length)|0],
                 truck:rnd()<0.12});
    }
  }

  /* Pedestrians walk the perimeter of a block's sidewalk. */
  peds.length=0;
  const pool=buildings.filter(b=>b.h<200);
  for(let i=0;i<260;i++){
    const b=pool[(rnd()*pool.length)|0]; if(!b) break;
    const col=[.18+rnd()*.5,.18+rnd()*.45,.20+rnd()*.5];
    peds.push({b,t:rnd(),spd:0.055+rnd()*0.075,dir:rnd()<.5?1:-1,col,
               // Skin/hair tone for the head, and the sidewalk loop length so
               // the walk cycle can be driven by distance rather than time
               hc:[.55+rnd()*.35,.42+rnd()*.30,.34+rnd()*.28],
               per:2*((b.w+6)+(b.d+6)), ph:rnd()*6.3});
  }
  vehicleSys.assignVehicleMeta(cars, rnd);
  npcSys.assignNpcMeta(peds, rnd);
}

function updateTraffic(dt){
  for(const c of cars){
    const moveSpd = c.curSpd !== undefined ? c.curSpd : c.spd;
    if(c.axis==='z'){
      c.z+=c.dir*moveSpd*dt;
      if(c.z> ISL_Z) c.z=-ISL_Z; else if(c.z<-ISL_Z) c.z=ISL_Z;
      c.x=c.ax+centreX(c.z)+c.dir*7;
      // Avenues narrow at the island tips; skip cars that fall off the land
      c.hidden=!onLand(c.x,c.z);
    } else {
      c.x+=c.dir*moveSpd*dt;
      const hw=halfWidth(c.sz), cc=centreX(c.sz);
      if(c.x>cc+hw) c.x=cc-hw; else if(c.x<cc-hw) c.x=cc+hw;
      // The wrap uses the centreline's width, but the lane is offset in z, so
      // near the tapered tips a car can still end up over the river.
      c.hidden=!onLand(c.x,c.z);
    }
  }
  // Pedestrian motion is updated inside npcSys.updateAndRender with speed/scared/idle variation!
}

/** Position of a pedestrian along its block's sidewalk perimeter. */
function pedPos(p){
  const b=p.b, m=3.0;                        // sidewalk offset from the facade
  const w=b.w/2+m, d=b.d/2+m;
  const per=2*(w*2+d*2), t=p.t*per;
  let x,z,yaw;
  if(t< w*2){            x=b.x-w+t;        z=b.z-d; yaw=Math.PI/2; }
  else if(t< w*2+d*2){   x=b.x+w;          z=b.z-d+(t-w*2); yaw=0; }
  else if(t< w*4+d*2){   x=b.x+w-(t-w*2-d*2); z=b.z+d; yaw=-Math.PI/2; }
  else {                 x=b.x-w;          z=b.z+d-(t-w*4-d*2); yaw=Math.PI; }
  return {x,z,yaw};
}

/* ============== 6b. EXPANDED ENEMIES, HYBRID COMBAT & MISSIONS ============== */
const sparks = [];
const spark = (x, y, z) => { if (sparks.length < 48) sparks.push({ x, y, z, t: 0.32 }); };

let envSys = null;
let enemyMgr = null;
let combatSys = null;
let missionSys = null;
let combatCueTimer = 0;

function showCombatCue(text, kind = '', dur = 1.6) {
  const node = document.getElementById('combatCue');
  if (!node) return;
  node.textContent = text;
  node.className = kind ? ('on ' + kind) : 'on';
  combatCueTimer = dur;
}

function initCombatSystems() {
  if (enemyMgr) return;

  envSys = new EnvironmentInteractionSystem({
    spawnParticle,
    sfx,
    onExplosion: (p, radius, dmg, isExp) => {
      cam.shake = Math.max(cam.shake, isExp ? 0.65 : 0.32);
      spark(p.x, p.y + 1.0, p.z);
      rumble(0.8, 0.5, 180);
    },
    onPropHitEnemy: (e, dmg, dx, dz, isExp) => {
      const h = Math.hypot(dx, dz) || 1;
      enemyMgr.damageEnemy(e, dmg, (dx / h) * 18, isExp ? 16 : 6, (dz / h) * 18, {
        heavy: true,
        bypassShield: true,
        knockdown: isExp || dmg > 55,
      });
      spark(e.x, e.y + 1.4, e.z);
      game.score += (isExp ? 320 : 210) * game.combo;
      game.combo = Math.min(9.9, game.combo + 0.45);
      game.comboT = 3.2;
    },
  });

  enemyMgr = new EnemyManager(worldRenderer.scene, {
    nearBuildingsFn: nearBuildings,
    onLandFn: onLand,
    sfx,
    spawnParticleFn: spawnParticle,
    getPlayerPos: () => player,
    hurtPlayerFn: (dmg, attacker, unblockable) => {
      combatSys.onPlayerHurt(dmg, attacker, unblockable, player, game);
    },
    onEnemyDefeated: (e) => {
      game.kos++;
      game.score += (e.isBoss ? 2500 : 500) * game.combo;
      game.combo = Math.min(9.9, game.combo + 0.6);
      game.comboT = 3.5;
      cam.shake = Math.max(cam.shake, e.isBoss ? 0.85 : 0.42);
      rumble(0.9, 0.55, 190);
      if (missionSys) missionSys.onEnemyDefeated(e);
    },
    onBossPhase: (e, phase) => {
      showCombatCue(`${e.name} — PHASE ${phase}!`, 'counter', 2.4);
      cam.shake = Math.max(cam.shake, 0.7);
    },
  });

  combatSys = new PlayerCombatController(enemyMgr, envSys, {
    sfx,
    spawnParticle,
    spark,
    rumble,
    addScore: (pts, comboInc) => {
      game.score += pts * game.combo;
      game.combo = Math.min(9.9, game.combo + comboInc);
      game.comboT = 3.2;
    },
    onPerfectDodge: () => showCombatCue('⚡ PERFECT DODGE! COUNTER WINDOW', 'perfect', 1.4),
    onCounter: (e) => showCombatCue('💥 COUNTER STRIKE!', 'counter', 1.2),
    onFinisher: (e) => showCombatCue(e.isBoss ? '💥 HEAVY TAKEDOWN!' : '🔥 WEB FINISHER!', 'finisher', 1.4),
    onBanner: (msg) => showCombatCue(msg, '', 1.6),
    onPlayerDamageVisual: (dmg) => {
      el.flash.classList.add('on');
      setTimeout(() => el.flash.classList.remove('on'), 150);
    },
  });

  missionSys = new MissionSystem(enemyMgr, {
    onLandFn: onLand,
    centreXFn: centreX,
    halfWidthFn: halfWidth,
    buildings,
    alleys: world.alleys || [],
    hideoutSites: world.hideoutSites || [],
    rnd,
    sfx,
    onNotify: (msg, kind) => showCombatCue(msg, kind === 'level' ? 'perfect' : '', 2.4),
    onReward: (r) => showCombatCue(`✓ ${r.reason} (+${r.xpAmt} XP)`, 'perfect', 2.4),
  });
}

function spawnCamps() {
  sparks.length = 0;
  initCombatSystems();
  envSys.setProps(world.interactiveProps || []);
  if (game.zenMode) {
    enemyMgr.clearAll();
    missionSys.crimes.length = 0;
    missionSys.hideouts.length = 0;
    missionSys.bossSites.length = 0;
    missionSys.civilians.length = 0;
    return;
  }
  missionSys.initWorld({
    hideoutSites: world.hideoutSites || [],
    buildings,
    alleys: world.alleys || [],
    onLandFn: onLand,
    centreXFn: centreX,
    halfWidthFn: halfWidth,
    rnd,
  });
}

function updateEnemies(dt) {
  if (!enemyMgr) return;
  enemyMgr.update(dt, player, cam);
  envSys.update(dt, player, enemyMgr.enemies, nearBuildings, onLand);
  combatSys.update(dt, player, cam, game);
  missionSys.update(dt, player, game, {
    buildings,
    alleys: world.alleys || [],
    onLandFn: onLand,
    centreXFn: centreX,
    halfWidthFn: halfWidth,
    rnd,
  });
  for (let i = sparks.length - 1; i >= 0; i--) {
    if ((sparks[i].t -= dt) <= 0) sparks.splice(i, 1);
  }
}

function findTarget() {
  return combatSys ? combatSys.findBestTarget(player, cam, 24, 15) : null;
}

function attack() {
  if (!combatSys) return;
  combatSys.doLightAttack(player, cam, game);
}

function hurtPlayer(dmg) {
  if (!combatSys) return;
  combatSys.onPlayerHurt(dmg, null, false, player, game);
}

/* ============== 7. PLAYER PHYSICS ============== */
const PH={
  grav:-64, maxSpd:220, jump:46,
  airSteer:58, thrust:38, reel:68, payout:52,
  minRope:32, range:400,
  rad:2.5, run:38, drag:0.11,
  zipRange:350, zipSpeed:185,
  wipeSpeed:110         // wall impact above this = wipeout (no death)
};
let player, cam;

function resetPlayer(){
  // Perch on the Empire State setback for the classic opening dive
  const L=LANDMARKS[0], cx=L.x+centreX(L.z);
  player={x:cx+L.w/2+16,y:L.h+40,z:L.z,vx:0,vy:0,vz:8,
          onGround:false,rope:null,ropeLeft:null,ropeTime:0,ropeLeftTime:0,
          wallRun:null,wallRunCd:0,lean:0,yaw:0,
          zip:null,wipe:0,hang:0,atk:0,groundY:0};
  cam={yaw:0,pitch:-0.10,x:cx,y:L.h+60,z:L.z+70,dist:30,fov:70,shake:0,
       roll:0,landDip:0,lookX:cx+L.w/2+16,lookY:L.h+43,lookZ:L.z,pointLaunchTimer:0};
}

/* ---- Anchor search: a rooftop above us, ahead of the camera ---- */
function findAnchor(maxRange, preferSide = null, excludeAnchor = null) {
  const R = maxRange || PH.range;
  const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);

  const vx = player.vx, vy = player.vy, vz = player.vz;
  const vSpeed = Math.hypot(vx, vz);
  let ndx = 0, ndz = 0;
  if (vSpeed > 1) {
    ndx = vx / vSpeed;
    ndz = vz / vSpeed;
  }

  const mf = input.moveY, mr = input.moveX;
  const rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
  let ix = fx * mf + rx * mr;
  let iz = fz * mf + rz * mr;
  const iLen = Math.hypot(ix, iz);
  if (iLen > 0.01) {
    ix /= iLen;
    iz /= iLen;
  }

  let best = null, bs = -1e9;

  for (const b of nearBuildings(player.x, player.z, R)) {
    const ax = clamp(player.x, b.x - b.w / 2, b.x + b.w / 2);
    const az = clamp(player.z, b.z - b.d / 2, b.z + b.d / 2);
    const ay = b.h;

    if (ay < player.y + 15) continue;
    if (excludeAnchor && Math.hypot(ax - excludeAnchor.ax, az - excludeAnchor.az) < 12) continue;

    const dx = ax - player.x;
    const dy = ay - player.y;
    const dz = az - player.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > R || dist < 22) continue;

    const hz = Math.hypot(dx, dz);
    if (hz < dist * 0.22) continue;

    const ndx_anchor = dx / hz;
    const ndz_anchor = dz / hz;

    const alignCam = (dx * fx + dz * fz) / hz;
    if (alignCam < -0.15) continue;

    let alignVel = 0;
    if (vSpeed > 5) {
      alignVel = ndx_anchor * ndx + ndz_anchor * ndz;
    }

    let alignInput = 0;
    if (iLen > 0.1) {
      alignInput = ndx_anchor * ix + ndz_anchor * iz;
    }

    const ux = dx / dist, uy = dy / dist, uz = dz / dist;
    let cosAngle = 0;
    const totSpeed = Math.hypot(vx, vy, vz);
    if (totSpeed > 1) {
      cosAngle = (vx * ux + vy * uy + vz * uz) / totSpeed;
    }
    const tangencyScore = 1.0 - Math.abs(cosAngle);

    let distScore = 0;
    if (dist >= 60 && dist <= 170) {
      distScore = 50;
    } else if (dist < 60) {
      distScore = 50 - (60 - dist) * 1.5;
    } else {
      distScore = 50 - (dist - 170) * 0.4;
    }

    const heightScore = dy * 0.15;

    let clearanceScore = 0;
    if (alignVel > 0.8 && dist < 50 && vSpeed > 25) {
      clearanceScore = -100;
    }

    // Optional left/right side preference for dual-web swinging
    let sideScore = 0;
    if (preferSide) {
      const sideDot = (dx * rx + dz * rz) / hz; // +1 right of cam, -1 left of cam
      sideScore = (preferSide === 'L' ? -sideDot : sideDot) * 95;
    }

    let sc = alignCam * 140 +
             alignVel * 80 +
             alignInput * 120 +
             tangencyScore * 90 +
             distScore +
             heightScore +
             clearanceScore +
             sideScore;

    if (sc > bs) {
      bs = sc;
      best = { ax, ay, az, dist };
    }
  }

  if (!best) return null;
  const L = Math.max(PH.minRope, best.dist);
  return { ax: best.ax, ay: best.ay, az: best.az, len: L, len0: L, handSide: preferSide || null };
}

function hitBuilding(b){
  const y0 = b.minY !== undefined ? b.minY : 0;
  const x0=b.x-b.w/2,x1=b.x+b.w/2,z0=b.z-b.d/2,z1=b.z+b.d/2;
  const cx=clamp(player.x,x0,x1),cy=clamp(player.y,y0,b.h),cz=clamp(player.z,z0,z1);
  const dx=player.x-cx,dy=player.y-cy,dz=player.z-cz;
  const dist=Math.hypot(dx,dy,dz);
  if(dist>PH.rad) return null;
  if(dist>0.0001) return {nx:dx/dist,ny:dy/dist,nz:dz/dist,depth:PH.rad-dist};
  const ox=Math.min(player.x-x0,x1-player.x),oy=Math.min(player.y-y0,b.h-player.y),
        oz=Math.min(player.z-z0,z1-player.z);
  if(oy<=ox&&oy<=oz) return {nx:0,ny:1,nz:0,depth:oy+PH.rad};
  if(ox<=oz) return {nx:player.x<b.x?-1:1,ny:0,nz:0,depth:ox+PH.rad};
  return {nx:0,ny:0,nz:player.z<b.z?-1:1,depth:oz+PH.rad};
}

/** A hard wall hit costs speed and the combo — it never ends the run. */
function wipeout(force){
  player.wipe=0.65;
  player.rope=null; player.ropeLeft=null; player.zip=null; player.wallRun=null;
  game.combo=1; game.comboT=0;
  cam.shake=Math.min(1,force/PH.maxSpd);
  el.flash.classList.add('on');
  setTimeout(()=>el.flash.classList.remove('on'),170);
  rumble(Math.min(1,force/120),0.5,220);
}

function spawnLandingDust(x, y, z, count = 12) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 6 + Math.random() * 10;
    const vx = Math.cos(angle) * speed;
    const vy = 1 + Math.random() * 5;
    const vz = Math.sin(angle) * speed;
    spawnParticle(x, y, z, vx, vy, vz, 
                  0.55, 0.55, 0.55, 
                  0.8, 0.8, 0.8, 
                  0.35 + Math.random() * 0.25, 'dust');
  }
}

function spawnLaunchRing(x, y, z) {
  const count = 16;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const speed = 15 + Math.random() * 5;
    const vx = Math.cos(angle) * speed;
    const vz = Math.sin(angle) * speed;
    spawnParticle(x, y, z, vx, 0, vz, 
                  0.5, 0.9, 1.0, 
                  0.6, 0.6, 0.6, 
                  0.3, 'launch_ring');
  }
}

function resolveCollisions(){
  const wasOnGround = player.onGround;
  player.onGround = false;

  // Track surface directly below Spider-Man for real-time shadow projection
  let belowY = onLand(player.x, player.z) ? 0 : -2;
  for (const b of nearBuildings(player.x, player.z, 6)) {
    if (Math.abs(player.x - b.x) < b.w / 2 + 1.5 && Math.abs(player.z - b.z) < b.d / 2 + 1.5 && b.h <= player.y + 1.5 && (!b.minY || b.minY < player.y)) {
      if (b.h > belowY) belowY = b.h;
    }
  }
  player.groundY = belowY;

  // Street / river surface
  const surf = onLand(player.x, player.z) ? 0 : -2;
  if (player.y - PH.rad <= surf) {
    const impact = -player.vy;
    player.y = surf + PH.rad;
    if (player.vy < 0) {
      if (!wasOnGround && impact > 12 && !player.zip) {
        spawnLandingDust(player.x, player.y - PH.rad, player.z);
        cam.shake = Math.max(cam.shake, Math.min(0.18, impact * 0.0035));
        cam.landDip = Math.max(cam.landDip || 0, Math.min(2.2, impact * 0.035));
        character.triggerLanding(impact);
        sfx.init();
        sfx.playRelease();
      }
      player.vy = 0;
    }
    player.onGround = true;
    player.wallRun = null;
    if (impact > PH.wipeSpeed && !player.zip) wipeout(impact);
  }

  for (const b of nearBuildings(player.x, player.z, PH.rad + 4)) {
    const h = hitBuilding(b); if (!h) continue;
    const vn = player.vx * h.nx + player.vy * h.ny + player.vz * h.nz;
    player.x += h.nx * h.depth; player.y += h.ny * h.depth; player.z += h.nz * h.depth;
    if (vn < 0) {
      const impact = -vn;
      // Check wall-run attachment when brushing a vertical wall while moving/sprinting
      const horizSpd = Math.hypot(player.vx, player.vz);
      const wantsWallRun = (Math.abs(input.moveY) > 0.2 || Math.abs(input.moveX) > 0.2 || input.reel);
      if (!player.onGround && !player.rope && !player.ropeLeft && !player.zip &&
          Math.abs(h.ny) < 0.35 && player.wallRunCd <= 0 && player.wipe <= 0 &&
          wantsWallRun && impact < PH.wipeSpeed && (horizSpd > 14 || player.vy > 8)) {
        player.vx -= vn * h.nx; player.vz -= vn * h.nz;
        player.wallRun = { b, nx: h.nx, nz: h.nz, t: 0 };
      } else {
        player.vx -= vn * h.nx; player.vy -= vn * h.ny; player.vz -= vn * h.nz;
        player.vx *= 0.84; player.vz *= 0.84;
        if (!player.zip) {
          if (impact > PH.wipeSpeed && h.ny < 0.7) wipeout(impact);
          else if (impact > 12) {
            spawnLandingDust(player.x, player.y, player.z, 6);
            sfx.init();
            sfx.playRelease();
          }
        }
      }
    }
    if (h.ny > 0.7) {
      if (!wasOnGround && !player.zip) {
        const impact = -vn;
        if (impact > 12) {
          cam.shake = Math.max(cam.shake, Math.min(0.18, impact * 0.0035));
          cam.landDip = Math.max(cam.landDip || 0, Math.min(2.2, impact * 0.035));
          character.triggerLanding(impact);
        }
      }
      player.onGround = true;
      player.wallRun = null;
    }
  }
}

function updatePlayer(dt){
  const I=input;

  // Camera-relative movement basis
  const fx=-Math.sin(cam.yaw), fz=-Math.cos(cam.yaw);
  const rx= Math.cos(cam.yaw), rz=-Math.sin(cam.yaw);
  const mf=I.moveY, mr=I.moveX;                 // -1..1 analog

  if(player.wipe>0){ player.wipe-=dt; }         // brief stun, no control
  if(player.atk>0){ player.atk-=dt; }           // punch animation timer

  // Ground dodge slide timer decrement
  if (player.slideTime > 0) {
    player.slideTime -= dt;
    if (Math.random() < 0.45) {
      spawnParticle(player.x, player.y - PH.rad, player.z, 
                    -player.vx * 0.2 + (Math.random() - 0.5) * 4, 
                    Math.random() * 5, 
                    -player.vz * 0.2 + (Math.random() - 0.5) * 4,
                    0.6, 0.6, 0.6, 0.45, 0.45, 0.45, 0.2, 'dust');
    }
  }

  // Health regenerates a few seconds after the last hit
  game.hpT+=dt;
  if(game.hpT>3&&game.hp<100) game.hp=Math.min(100,game.hp+dt*17);

  // Traversal Timers
  if (player.rope) {
    player.ropeTime = (player.ropeTime || 0) + dt;
  } else {
    player.ropeTime = 0;
  }
  if (player.ropeLeft) {
    player.ropeLeftTime = (player.ropeLeftTime || 0) + dt;
  } else {
    player.ropeLeftTime = 0;
  }
  if (player.zip) {
    player.zipTime = (player.zipTime || 0) + dt;
  } else {
    player.zipTime = 0;
  }
  if (player.wallRunCd > 0) player.wallRunCd = Math.max(0, player.wallRunCd - dt);

  // Decrement Input Buffers
  if (input.swingBuffer > 0) input.swingBuffer -= dt;
  if (input.leftSwingBuffer > 0) input.leftSwingBuffer -= dt;
  if (input.zipBuffer > 0) input.zipBuffer -= dt;
  if (input.jumpBuffer > 0) input.jumpBuffer -= dt;
  if (input.diveBuffer > 0) input.diveBuffer -= dt;
  if (input.mouseMoveTimer > 0) input.mouseMoveTimer -= dt;

  // 1. Jump Launch / Wall-Jump / Point Launch Buffer Check
  if (input.jumpBuffer > 0) {
    if (player.wallRun) {
      const wr = player.wallRun;
      player.wallRun = null;
      player.wallRunCd = 0.25;
      player.vx += wr.nx * 36 + fx * 18;
      player.vz += wr.nz * 36 + fz * 18;
      player.vy = 46;
      character.triggerJump();
      sfx.init();
      sfx.playRelease();
      rumble(0.35, 0.25, 90);
      input.jumpBuffer = 0;
    } else if (player.rope || player.ropeLeft) {
      jumpLaunch();
      input.jumpBuffer = 0;
      input.swingBuffer = 0;
    } else if (player.zip) {
      const z = player.zip;
      const dx = z.ax - player.x, dy = z.ay - player.y, dz = z.az - player.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 120) {
        player.zip = null;
        const speed = Math.hypot(player.vx, player.vy, player.vz);
        const launchSpeed = Math.max(125, speed * 1.15);
        player.vx = fx * launchSpeed;
        player.vz = fz * launchSpeed;
        player.vy = 32;
        cam.pointLaunchTimer = 0.45;
        character.triggerJump();
        sfx.init();
        sfx.playZip();
        sfx.playRelease();
        cam.shake = 0.4;
        spawnLaunchRing(player.x, player.y, player.z);
        game.score += 250 * game.combo;
        game.combo = Math.min(9.9, game.combo + 0.25);
        game.comboT = 3.0;
        rumble(0.7, 0.4, 200);
        input.jumpBuffer = 0;
      }
    } else if (player.onGround) {
      player.vy = PH.jump;
      player.onGround = false;
      character.triggerJump();
      rumble(0.2, 0.3, 70);
      sfx.init();
      sfx.playRelease();
      input.jumpBuffer = 0;
    }
  }

  // 2. Primary Swing Buffer Check
  if (input.swingPressed && !player.rope && !player.zip && !player.onGround) {
    if (input.swingBuffer > 0) {
      const a = findAnchor(PH.range, input.leftSwingPressed ? 'R' : null, player.ropeLeft);
      if (a) {
        player.rope = a;
        player.ropeTime = 0;
        player.wallRun = null;
        rumble(0.35, 0.15, 90);
        sfx.init();
        sfx.playShoot();
        input.swingBuffer = 0;
      }
    }
  }

  // 2b. Secondary Left-Hand Dual-Web Swing Buffer Check
  if (input.leftSwingPressed && !player.ropeLeft && !player.zip && !player.onGround) {
    if (input.leftSwingBuffer > 0) {
      const aL = findAnchor(PH.range, 'L', player.rope);
      if (aL) {
        player.ropeLeft = aL;
        player.ropeLeftTime = 0;
        player.wallRun = null;
        rumble(0.3, 0.15, 80);
        sfx.init();
        sfx.playShoot();
        input.leftSwingBuffer = 0;
      }
    }
  }

  // 3. Zip Buffer Check
  if (input.zipBuffer > 0 && !player.zip && player.wipe <= 0) {
    const a = findAnchor(PH.zipRange);
    if (a) {
      player.zip = { ax: a.ax, ay: a.ay + 8, az: a.az, t: 3.0 };
      player.zipTime = 0;
      player.rope = null;
      player.ropeLeft = null;
      player.wallRun = null;
      rumble(0.5, 0.3, 150);
      sfx.init();
      sfx.playZip();
      input.zipBuffer = 0;
    }
  }

  /* ---- Web-zip / Wall-Run / Swinging / Airborne Movement ---- */
  if (player.zip) {
    const z = player.zip;
    z.t -= dt;
    let dx = z.ax - player.x, dy = z.ay - player.y, dz = z.az - player.z;
    const L = Math.hypot(dx, dy, dz);
    if (L < 10 || z.t <= 0) {
      player.zip = null;
      player.vy = Math.max(player.vy, 26);
      sfx.playRelease();
    } else {
      const s = PH.zipSpeed / L;
      player.vx = dx * s; player.vy = dy * s; player.vz = dz * s;
    }
  }
  else if (player.wallRun) {
    const wr = player.wallRun;
    wr.t += dt;
    const b = wr.b;
    const h = hitBuilding(b);
    const wantsHold = (Math.abs(mf) > 0.15 || Math.abs(mr) > 0.15 || I.reel);
    // Check if player ran past rooftop or stopped pressing toward wall
    if (!h || player.y > b.h + 1.5 || !wantsHold || wr.t > 4.0) {
      if (player.y >= b.h - 2.5) {
        // Clean rooftop vault!
        player.vy = Math.max(player.vy, 24);
        player.vx += -wr.nx * 14;
        player.vz += -wr.nz * 14;
      }
      player.wallRun = null;
      player.wallRunCd = 0.2;
    } else {
      // Tangent vector along the wall surface guided by camera + input
      const moveX = fx * mf + rx * mr;
      const moveZ = fz * mf + rz * mr;
      const dotN = moveX * wr.nx + moveZ * wr.nz;
      let tx = moveX - dotN * wr.nx;
      let tz = moveZ - dotN * wr.nz;
      const tl = Math.hypot(tx, tz);
      const wallSpd = I.reel ? 54 : 42;
      if (tl > 0.05) {
        tx /= tl; tz /= tl;
        player.vx = lerp(player.vx, tx * wallSpd, 1 - Math.pow(0.01, dt));
        player.vz = lerp(player.vz, tz * wallSpd, 1 - Math.pow(0.01, dt));
      }
      // Vertical climb boost when pressing forward/sprint
      const targetVy = mf > 0.3 ? (I.reel ? 28 : 18) : 4;
      player.vy = lerp(player.vy, targetVy, 1 - Math.pow(0.02, dt));
      // Keep lightly pressed to wall
      player.x -= wr.nx * 0.15;
      player.z -= wr.nz * 0.15;
      game.score += 180 * game.combo * dt;
    }
  }
  else if (player.rope || player.ropeLeft) {
    const activeRopes = [];
    if (player.rope) activeRopes.push(player.rope);
    if (player.ropeLeft) activeRopes.push(player.ropeLeft);

    for (const r of activeRopes) {
      const minLen = Math.max(PH.minRope, r.len0 * 0.34);
      if (I.reel) {
        r.len = Math.max(minLen, r.len - PH.reel * dt);
        // Angular momentum conservation boost on reel-in
        const ts = Math.hypot(player.vx, player.vy, player.vz);
        if (ts > 5) {
          const g = 1 + 0.55 * dt;
          player.vx *= g; player.vy *= g; player.vz *= g;
        }
      } else {
        r.len = Math.min(r.len0, r.len + PH.payout * dt);
      }

      if ((mf || mr) && player.wipe <= 0) {
        let dx = player.x - r.ax, dy = player.y - r.ay, dz = player.z - r.az;
        const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;

        let tx = fx * mf + rx * mr;
        let ty = mf > 0 ? 0.32 : 0;
        let tz = fz * mf + rz * mr;

        const d = tx * dx + ty * dy + tz * dz;
        tx -= d * dx; ty -= d * dy; tz -= d * dz;

        const tl = Math.hypot(tx, ty, tz);
        if (tl > 0.001) {
          const boostFactor = I.reel ? 1.45 : (activeRopes.length > 1 ? 1.35 : 1.0);
          const s = (PH.thrust * boostFactor) * dt / (tl * activeRopes.length);
          player.vx += tx * s; player.vy += ty * s; player.vz += tz * s;
        }
      }
    }
  }
  else if(!player.onGround){
    if(player.wipe<=0){
      if (I.reel && !player.rope && !player.zip) {
        if (!player.trickType) {
          if (mf > 0.3) player.trickType = 'frontflip';
          else if (mf < -0.3) player.trickType = 'backflip';
          else if (Math.abs(mr) > 0.3) player.trickType = 'spin';
          else player.trickType = 'spin';
          
          if (player.trickType) {
            player.trickTime = 0.5;
            sfx.init();
            sfx.playTrick();
          }
        }
      }

      if (player.trickType) {
        player.trickTime -= dt;
        game.score += 800 * game.combo * dt;
        game.combo = Math.min(9.9, game.combo + dt * 0.45);
        game.comboT = 3.0;
        
        if (Math.random() < 0.35) {
          spawnParticle(player.x, player.y + 0.8, player.z, 
                        (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6,
                        1.0, 0.9, 0.6, 0.35, 0.35, 0.35, 0.22, 'wind');
        }
        
        if (player.trickTime <= 0) {
          player.trickType = null;
        }
        player.vx += (fx * mf + rx * mr) * PH.airSteer * 0.3 * dt;
        player.vz += (fz * mf + rz * mr) * PH.airSteer * 0.3 * dt;
      } else {
        let steer = PH.airSteer;
        if (I.dive) {
          steer *= 1.4;
        }
        player.vx += (fx * mf + rx * mr) * steer * dt;
        player.vz += (fz * mf + rz * mr) * steer * dt;
        
        if (I.dive) {
          player.vy -= 95 * dt;
          player.vx += fx * 45 * dt;
          player.vz += fz * 45 * dt;
          
          if (Math.random() < 0.45) {
            spawnParticle(player.x + (Math.random() - 0.5) * 2, player.y + 1, player.z + (Math.random() - 0.5) * 2,
                          -player.vx * 0.15, -player.vy * 0.15 - 12, -player.vz * 0.15,
                          0.85, 0.85, 0.95, 0.15, 1.2, 0.15, 0.22, 'wind');
          }
        }
      }
    }
  }
  else if(player.wipe<=0){
    if ((I.diveBuffer > 0 || (I.dive && (!player.slideTime || player.slideTime <= 0))) && (!player.slideTime || player.slideTime <= 0)) {
      I.diveBuffer = 0;
      if (combatSys) {
        combatSys.doDodge(player, I, cam);
      } else {
        player.slideTime = 0.5;
        sfx.init();
        sfx.playRelease();
        player.vx = fx * 55;
        player.vz = fz * 55;
      }
      game.score += 60 * game.combo;
      game.combo = Math.min(9.9, game.combo + 0.1);
      game.comboT = 3.0;
    }

    if (player.slideTime > 0) {
      player.vx *= Math.pow(0.18, dt);
      player.vz *= Math.pow(0.18, dt);
    } else {
      const sp=PH.run*(I.reel?1.85:1);
      const tx=fx*mf+rx*mr, tz=fz*mf+rz*mr, tl=Math.hypot(tx,tz);
      if(tl>0.001){
        player.vx=lerp(player.vx,tx/tl*sp,1-Math.pow(0.0015,dt));
        player.vz=lerp(player.vz,tz/tl*sp,1-Math.pow(0.0015,dt));
      } else {player.vx*=Math.pow(0.02,dt);player.vz*=Math.pow(0.02,dt);}
    }
  }

  /* ---- Gravity + drag ---- */
  if (!player.zip && !player.wallRun) {
    player.vy += PH.grav * dt;

    if (!player.onGround) {
      const horizSpd = Math.hypot(player.vx, player.vz);
      if (horizSpd > 25) {
        const lift = Math.min(14.0, horizSpd * 0.08);
        player.vy += lift * dt;
      }
    }

    const df = Math.pow(1 - PH.drag, dt);
    player.vx *= df; player.vz *= df;
    if (player.rope || player.ropeLeft) player.vy *= df;
  }

  let sp = Math.hypot(player.vx, player.vy, player.vz);
  const hasAnyRope = !!(player.rope || player.ropeLeft);
  const substeps = (hasAnyRope || player.zip || sp > 65) ? 4 : 2;
  const sdt = dt / substeps;

  for (let step = 0; step < substeps; step++) {
    player.x += player.vx * sdt;
    player.y += player.vy * sdt;
    player.z += player.vz * sdt;

    for (const [r, rTime] of [[player.rope, player.ropeTime], [player.ropeLeft, player.ropeLeftTime]]) {
      if (!r) continue;
      const dx = player.x - r.ax, dy = player.y - r.ay, dz = player.z - r.az;
      const L = Math.hypot(dx, dy, dz);
      if (L > r.len && L > 0.001) {
        const nx = dx / L, ny = dy / L, nz = dz / L;
        // Smooth initial tautness ramp over first 90ms so attaching never teleports/jolts
        const taut = clamp((rTime || 0.12) / 0.09, 0.25, 1.0);
        const targetDist = lerp(L, r.len, taut);
        player.x = r.ax + nx * targetDist;
        player.y = r.ay + ny * targetDist;
        player.z = r.az + nz * targetDist;

        const vn = player.vx * nx + player.vy * ny + player.vz * nz;
        if (vn > 0) {
          // Remove only outward radial component -> 100% tangential momentum preserved!
          player.vx -= vn * nx * taut;
          player.vy -= vn * ny * taut;
          player.vz -= vn * nz * taut;
        }
      }
    }

    resolveCollisions();
  }

  sp = Math.hypot(player.vx, player.vy, player.vz);
  if (sp > PH.maxSpd) { const s = PH.maxSpd / sp; player.vx *= s; player.vy *= s; player.vz *= s; sp = PH.maxSpd; }

  if (sp > 45) {
    const spawnChance = clamp((sp - 45) / 100, 0.15, 0.85);
    if (Math.random() < spawnChance) {
      const side = Math.random() < 0.5 ? -1.0 : 1.0;
      const px = player.x + (side * (1.2 + Math.random() * 2.0)) * Math.cos(player.yaw);
      const pz = player.z - (side * (1.2 + Math.random() * 2.0)) * Math.sin(player.yaw);
      const py = player.y + 0.5 + (Math.random() - 0.5) * 2.0;
      
      const pSize = 0.1 + (sp / PH.maxSpd) * 0.15;
      const pLen = 1.5 + (sp / PH.maxSpd) * 3.5;
      
      spawnParticle(px, py, pz, 
                    -player.vx * 0.15 + (Math.random() - 0.5) * 2, 
                    -player.vy * 0.15 + (Math.random() - 0.5) * 2, 
                    -player.vz * 0.15 + (Math.random() - 0.5) * 2, 
                    0.92, 0.95, 1.0, 
                    pSize, pSize, pLen, 
                    0.15 + Math.random() * 0.15, 'wind');
    }
  }

  if (player.rope || player.ropeLeft) {
    player.hang = sp < 6 ? player.hang + dt : 0;
    if (player.hang > 0.7) { player.rope = null; player.ropeLeft = null; player.hang = 0; }
  } else player.hang = 0;

  const LX=ISL_X*4, LZ=ISL_Z*1.3;
  if (game.borderWrap) {
    let dx = 0, dz = 0;
    if (player.x > LX) dx = -2 * LX + 100;
    else if (player.x < -LX) dx = 2 * LX - 100;
    if (player.z > LZ) dz = -2 * LZ + 100;
    else if (player.z < -LZ) dz = 2 * LZ - 100;
    
    if (dx !== 0 || dz !== 0) {
      player.x += dx;
      player.z += dz;
      cam.x += dx;
      cam.z += dz;
      if (player.rope) player.rope = null;
      if (player.ropeLeft) player.ropeLeft = null;
      if (player.zip) player.zip = null;
      if (player.wallRun) player.wallRun = null;
    }
  } else {
    if(Math.abs(player.x)>LX){player.x=clamp(player.x,-LX,LX);player.vx*=-0.3;}
    if(Math.abs(player.z)>LZ){player.z=clamp(player.z,-LZ,LZ);player.vz*=-0.3;}
  }

  const hs=Math.hypot(player.vx,player.vz);
  if(hs>1.5) player.yaw=Math.atan2(player.vx,player.vz);
  player.lean=lerp(player.lean,
    player.rope?clamp(hs*0.009,0,0.8):(player.onGround?0:0.28),1-Math.pow(0.01,dt));

  game.speed=sp;

  /* ---- Tokens ---- */
  for(const t of tokens){
    t.spin+=dt*2.6;
    if(Math.hypot(t.x-player.x,t.y-player.y,t.z-player.z)<8){
      game.tokens++; game.score+=300*game.combo;
      game.combo=Math.min(9.9,game.combo+0.35); game.comboT=3.2;
      rumble(0.28,0.55,110);
      sfx.init();
      sfx.playToken();
      Object.assign(t,newToken());
    }
  }

  /* ---- Style combo: fast, high and airborne keeps it alive ---- */
  if(!player.onGround && player.wipe<=0){
    const hb=clamp(player.y/150,0,1.5);
    game.score+=(hs*0.05+hs*hb*0.04)*game.combo*dt*10;
    if(hs>70){ game.comboT=Math.max(game.comboT,0.9);
               game.combo=Math.min(9.9,game.combo+dt*0.30); }
  }
  game.comboT-=dt;
  if(game.comboT<=0) game.combo=Math.max(1,game.combo-dt*1.4);

  // Update procedural particle states
  updateParticles(dt);
}

/* ---- Actions ---- */
function jumpLaunch() {
  if (!player.rope && !player.ropeLeft) return;
  const speed = Math.hypot(player.vx, player.vy, player.vz);
  const fx = -Math.sin(cam.yaw);
  const fz = -Math.cos(cam.yaw);
  const wasDual = !!(player.rope && player.ropeLeft);
  player.rope = null;
  player.ropeLeft = null;
  const boostForward = (wasDual ? 38 : 30) + Math.min(35, speed * 0.3);
  const boostUp = (wasDual ? 26 : 22) + Math.min(18, speed * 0.2);
  player.vx += fx * boostForward;
  player.vz += fz * boostForward;
  player.vy = Math.max(player.vy + boostUp, 28);
  const newSpeed = Math.hypot(player.vx, player.vy, player.vz);
  if (newSpeed > PH.maxSpd) {
    const scale = PH.maxSpd / newSpeed;
    player.vx *= scale; player.vy *= scale; player.vz *= scale;
  }
  character.triggerJump();
  sfx.init();
  sfx.playRelease();
  sfx.playZip();
  cam.shake = Math.max(cam.shake, 0.28);
  spawnLaunchRing(player.x, player.y, player.z);
  cam.pointLaunchTimer = 0.35;
  game.score += 200 * game.combo;
  game.combo = Math.min(9.9, game.combo + 0.18);
  game.comboT = 3.2;
  rumble(0.6, 0.3, 160);
}

function shootWeb(){
  if(player.wipe>0) return;
  if(player.rope || player.ropeLeft) {
    input.jumpBuffer = 0.18;
  } else if(player.zip) {
    input.jumpBuffer = 0.18;
  } else if(player.onGround || player.wallRun) {
    input.jumpBuffer = 0.18;
  } else {
    input.swingBuffer = 0.18;
  }
}
const releaseWeb=()=>{
  if(player.rope){
    // Preserve full swing momentum with a subtle natural forward arc carry
    if (player.vy > -8 && input.moveY > 0.2) {
      player.vy += 4.5;
    }
    player.rope=null;
    sfx.playRelease();
  }
};
function shootLeftWeb() {
  if (player.wipe > 0 || player.onGround || player.zip) return;
  input.leftSwingBuffer = 0.18;
}
function releaseLeftWeb() {
  if (player.ropeLeft) {
    player.ropeLeft = null;
    sfx.playRelease();
  }
}

function webZip(){
  if(player.zip||player.wipe>0) return;
  input.zipBuffer = 0.18;
}

/* ---- Tokens ---- */
const TOKENS=52; let tokens=[];
function newToken(){
  for(let tries=0;tries<40;tries++){
    const z=-ISL_Z+rnd()*ISL_Z*2, hw=halfWidth(z);
    if(hw<=0) continue;
    const x=centreX(z)+(rnd()*2-1)*hw*0.92;
    return {x,y:36+rnd()*180,z,spin:rnd()*6.3};
  }
  return {x:0,y:120,z:0,spin:0};
}
const spawnTokens=()=>{tokens=[];for(let i=0;i<TOKENS;i++)tokens.push(newToken());};

/* ============== 8. CAMERA (Cinematic Follow + Anti-Clip) ============== */
function clipCameraToBuildings(lx, ly, lz, ex, ey, ez) {
  const dx = ex - lx, dy = ey - ly, dz = ez - lz;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-3) return [ex, ey, ez];

  const minDist = 6.5;
  let bestT = 1.0;

  for (const b of nearBuildings((lx + ex) * 0.5, (lz + ez) * 0.5, dist * 0.5 + 12)) {
    const x0 = b.x - b.w / 2 - 1.8, x1 = b.x + b.w / 2 + 1.8;
    const y0 = (b.minY !== undefined && b.minY > 0) ? (b.minY - 0.5) : -5.0, y1 = b.h + 1.8;
    const z0 = b.z - b.d / 2 - 1.8, z1 = b.z + b.d / 2 + 1.8;

    let tmin = 0.0, tmax = bestT;
    const axes = [
      [lx, dx, x0, x1],
      [ly, dy, y0, y1],
      [lz, dz, z0, z1],
    ];
    let hit = true;
    for (const [o, d, a0, a1] of axes) {
      if (Math.abs(d) < 1e-6) {
        if (o < a0 || o > a1) { hit = false; break; }
      } else {
        let t1 = (a0 - o) / d;
        let t2 = (a1 - o) / d;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) { hit = false; break; }
      }
    }
    if (hit && tmin > 0.01 && tmin < bestT) {
      bestT = tmin;
    }
  }

  if (bestT < 1.0) {
    const clampedDist = Math.max(minDist, dist * bestT * 0.90);
    const s = clampedDist / dist;
    return [lx + dx * s, ly + dy * s, lz + dz * s];
  }
  return [ex, ey, ez];
}

function updateCamera(dt){
  const speed = Math.hypot(player.vx, player.vz);
  const totalSpeed = game.speed;
  const t = clamp(totalSpeed / PH.maxSpd, 0, 1);
  const I = input;
  const swinging = !!(player.rope || player.ropeLeft);

  let isManualCam = false;
  if (padIndex !== null && navigator.getGamepads) {
    const gp = navigator.getGamepads()[padIndex];
    if (gp && (Math.abs(gp.axes[2]) > 0.16 || Math.abs(gp.axes[3]) > 0.16)) {
      isManualCam = true;
    }
  }
  if (input.dragActive || input.mouseMoveTimer > 0) {
    isManualCam = true;
  }

  if (!isManualCam) {
    if (swinging) {
      const targetYaw = player.yaw + Math.PI;
      let diff = targetYaw - cam.yaw;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      cam.yaw += diff * 1.85 * dt;
    } else if (player.wallRun) {
      const targetYaw = player.yaw + Math.PI;
      let diff = targetYaw - cam.yaw;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      cam.yaw += diff * 1.5 * dt;
    } else if (totalSpeed > 55 && !player.onGround) {
      const targetYaw = player.yaw + Math.PI;
      let diff = targetYaw - cam.yaw;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      cam.yaw += diff * 0.95 * dt;
    } else if (player.onGround && speed > 5) {
      const targetYaw = player.yaw + Math.PI;
      let diff = targetYaw - cam.yaw;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      cam.yaw += diff * 0.85 * dt;
    }
  }

  let baseFov = 68;
  let baseDist = 23;
  let baseHeight = 7.2;

  if (player.onGround) {
    const isRunning = speed > 10;
    baseDist = isRunning ? 20.5 : 16.0;
    baseFov = isRunning ? 73.0 : 65.0;
    baseHeight = isRunning ? 5.6 : 4.8;
  } else if (player.wallRun) {
    baseDist = 22.0;
    baseFov = 76.0;
    baseHeight = 6.0;
  } else if (swinging) {
    // Swing arc framing: pulls back & drops slightly at bottom of arc for cinematic scale
    const arcDrop = clamp(-player.vy / 85, -0.4, 0.7);
    baseDist = 26.5 + t * 13.5 + (player.ropeLeft && player.rope ? 3.5 : 0);
    baseFov = 75 + t * 17;
    baseHeight = 5.6 - arcDrop * 1.8;
  } else if (I.dive) {
    baseDist = 31;
    baseFov = 84;
    baseHeight = 11.0;
  } else {
    baseDist = 24 + t * 12;
    baseFov = 70 + t * 14;
    baseHeight = 7.4;
  }

  let pullback = 0;
  let fovPunch = 0;
  if (player.zip) {
    pullback = 7.5;
    fovPunch = 10.5;
  }
  if (cam.pointLaunchTimer > 0) {
    cam.pointLaunchTimer -= dt;
    const factor = cam.pointLaunchTimer / 0.45;
    pullback = Math.max(pullback, factor * 13);
    fovPunch = Math.max(fovPunch, factor * 19);
  }

  const targetDist = baseDist + pullback;
  const targetFov = baseFov + fovPunch;

  cam.dist = lerp(cam.dist, targetDist, 1 - Math.pow(0.015, dt));
  cam.fov = lerp(cam.fov, targetFov, 1 - Math.pow(0.04, dt));
  cam.shake = Math.max(0, cam.shake - dt * 2.2);
  cam.landDip = lerp(cam.landDip || 0, 0, 1 - Math.pow(0.004, dt));

  const rx_cam = Math.cos(cam.yaw), rz_cam = -Math.sin(cam.yaw);
  const lateralSpd = player.vx * rx_cam + player.vz * rz_cam;
  const targetRoll = clamp(-lateralSpd * 0.0035, -0.16, 0.16);
  cam.roll = lerp(cam.roll || 0, targetRoll, 1 - Math.pow(0.015, dt));

  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);

  // Velocity-based look-ahead so high-speed turns frame upcoming buildings cleanly
  const shiftMax = 11.5;
  const shiftX = clamp(player.vx * 0.11, -shiftMax, shiftMax);
  const shiftY = clamp(player.vy * 0.055, -5.0, 5.0);
  const shiftZ = clamp(player.vz * 0.11, -shiftMax, shiftMax);

  const lookAtX = player.x + shiftX;
  const lookAtY = player.y + 2.6 - (cam.landDip || 0) + shiftY;
  const lookAtZ = player.z + shiftZ;
  cam.lookX = lerp(cam.lookX ?? lookAtX, lookAtX, 1 - Math.pow(0.0008, dt));
  cam.lookY = lerp(cam.lookY ?? lookAtY, lookAtY, 1 - Math.pow(0.0008, dt));
  cam.lookZ = lerp(cam.lookZ ?? lookAtZ, lookAtZ, 1 - Math.pow(0.0008, dt));

  let ex = lookAtX + Math.sin(cam.yaw) * cp * cam.dist;
  let ey = lookAtY - sp * cam.dist + baseHeight - (cam.landDip || 0) * 0.6;
  let ez = lookAtZ + Math.cos(cam.yaw) * cp * cam.dist;

  // Prevent ground clipping + building wall clipping
  let floor = (onLand(ex, ez) ? 0 : -2) + 3.5;
  if (ey < floor) ey = floor;
  [ex, ey, ez] = clipCameraToBuildings(cam.lookX, cam.lookY, cam.lookZ, ex, ey, ez);

  const catchUp = player.onGround ? 0.0002 : 0.0012;
  const k = 1 - Math.pow(catchUp, dt);
  cam.x = lerp(cam.x, ex, k);
  cam.y = lerp(cam.y, ey, k);
  cam.z = lerp(cam.z, ez, k);

  if (cam.shake > 0.01) {
    const s = cam.shake * 2.2;
    cam.x += (Math.random() * 2 - 1) * s;
    cam.y += (Math.random() * 2 - 1) * s;
    cam.z += (Math.random() * 2 - 1) * s;
  }
}

/* ============== 9. INPUT: DualSense + keyboard/mouse ============== */
const input={
  moveX:0,moveY:0,web:false,leftWeb:false,reel:false,dive:false,
  swingBuffer:0,leftSwingBuffer:0,zipBuffer:0,jumpBuffer:0,diveBuffer:0,
  swingPressed:false,leftSwingPressed:false,dragActive:false,mouseMoveTimer:0
};
const keys={};
let padIndex=null, padPrev={};

/** DualSense over the standard Gamepad mapping. */
const PAD={CROSS:0,CIRCLE:1,SQUARE:2,TRIANGLE:3,L1:4,R1:5,L2:6,R2:7,
           SHARE:8,OPTIONS:9,L3:10,R3:11,UP:12,DOWN:13,LEFT:14,RIGHT:15,PS:16};
const DEAD=0.16;
const dz=v=>Math.abs(v)<DEAD?0:(v-Math.sign(v)*DEAD)/(1-DEAD);

function rumble(strong,weak,ms){
  if(padIndex===null) return;
  const gp=navigator.getGamepads&&navigator.getGamepads()[padIndex];
  if(gp&&gp.vibrationActuator&&gp.vibrationActuator.playEffect){
    try{
      gp.vibrationActuator.playEffect('dual-rumble',
        {duration:ms,strongMagnitude:clamp(strong,0,1),weakMagnitude:clamp(weak,0,1)});
    }catch(e){/* haptics unsupported — ignore */}
  }
}

__listen(window, 'gamepadconnected',e=>{
  padIndex=e.gamepad.index;
  el.padState.textContent='🎮 '+(/dualsense|wireless controller|054c/i.test(e.gamepad.id)
    ?'DUALSENSE CONNECTED':'GAMEPAD CONNECTED');
  el.padState.classList.add('on');
  rumble(0.4,0.4,240);
});
__listen(window, 'gamepaddisconnected',e=>{
  if(padIndex===e.gamepad.index){
    padIndex=null;
    el.padState.textContent='⌨ KEYBOARD + MOUSE';
    el.padState.classList.remove('on');
  }
});

function pollPad(dt){
  if(padIndex===null||!navigator.getGamepads) return false;
  const gp=navigator.getGamepads()[padIndex];
  if(!gp) return false;
  const b=gp.buttons, ax=gp.axes;
  const down=i=>b[i]&&(b[i].pressed||b[i].value>0.35);
  const tapped=i=>{const d=down(i),was=padPrev[i];padPrev[i]=d;return d&&!was;};

  // Left stick steers, right stick moves the camera. The stick only overrides
  // the keyboard when it is actually deflected, so both stay live at once.
  const lx=dz(ax[0]||0), ly=-dz(ax[1]||0);
  if(lx||ly){ input.moveX=lx; input.moveY=ly; }
  cam.yaw  -= dz(ax[2]||0)*2.6*dt;
  cam.pitch = clamp(cam.pitch - dz(ax[3]||0)*1.9*dt,-1.05,0.95);

  const web=down(PAD.R2)||down(PAD.R1);
  if(web&&!input.web){
    input.swingPressed=true;
    shootWeb();
  }
  if(!web&&input.web){
    input.swingPressed=false;
    releaseWeb();
  }
  input.web=web;

  const leftWeb=down(PAD.L1);
  if(leftWeb&&!input.leftWeb){
    input.leftSwingPressed=true;
    shootLeftWeb();
  }
  if(!leftWeb&&input.leftWeb){
    input.leftSwingPressed=false;
    releaseLeftWeb();
  }
  input.leftWeb=leftWeb;

  input.reel=input.reel||down(PAD.L2);
  input.dive=input.dive||down(PAD.CIRCLE);
  if(tapped(PAD.CIRCLE)) input.diveBuffer = 0.18;

  if(tapped(PAD.SQUARE)){
    if(!game.running) start();
    else if(combatSys){
      if(down(PAD.L2)) combatSys.doHeavyAttack(player, cam);
      else combatSys.doLightAttack(player, cam, game);
    } else attack();
  }
  if(tapped(PAD.R1) && game.running && combatSys){
    if(envSys && envSys.findInteractableProp(player, cam, 30) && combatSys.findBestTarget(player, cam, 60, 24)){
      combatSys.doWebYankOrThrow(player, cam, game);
    } else {
      combatSys.doWebShot(player, cam);
    }
  }
  if(tapped(PAD.CROSS)){ if(!game.running) start(); else shootWeb(); }
  if(tapped(PAD.TRIANGLE)){
    if(combatSys && !player.rope && !player.ropeLeft && (enemyMgr?.findCounterableEnemy(player, 24) || (player.onGround && combatSys.findBestTarget(player, cam, 18, 12)))){
      combatSys.doCounterOrFinisher(player, cam, game);
    } else webZip();
  }
  if(tapped(PAD.OPTIONS)){ if(game.running) pauseGame(); else start(); }
  if(tapped(PAD.R2)&&!game.running) start();
  return true;
}

__listen(window, 'keydown',e=>{
  keys[e.code]=true;
  switch(e.code){
    case 'Space': case 'ArrowUp':
      e.preventDefault();
      if(!game.running) start(); else if(!e.repeat) { 
        sfx.init(); 
        input.swingPressed = true;
        shootWeb(); 
      }
      break;
    case 'ArrowLeft': case 'ArrowRight':
      e.preventDefault();
      break;
    case 'KeyE': if(!e.repeat) { sfx.init(); attack(); } break;
    case 'KeyC': if(!e.repeat && game.running) { sfx.init(); if(combatSys) combatSys.doHeavyAttack(player, cam); } break;
    case 'KeyV': if(!e.repeat && game.running) { sfx.init(); if(combatSys) combatSys.doCounterOrFinisher(player, cam, game); } break;
    case 'KeyG':
      if(!e.repeat && game.running) {
        sfx.init();
        if(combatSys){
          if(e.shiftKey || (envSys && envSys.findInteractableProp(player, cam, 34) && combatSys.findBestTarget(player, cam, 60, 24))){
            combatSys.doWebYankOrThrow(player, cam, game);
          } else {
            combatSys.doWebShot(player, cam);
          }
        }
      }
      break;
    case 'ControlLeft': case 'ControlRight':
      if(!e.repeat) input.diveBuffer = 0.18;
      break;
    case 'KeyF': if(!e.repeat) { sfx.init(); webZip(); } break;
    case 'KeyQ':
      if(!e.repeat && game.running) {
        sfx.init();
        input.leftSwingPressed = true;
        shootLeftWeb();
      }
      break;
    case 'KeyR': game.hasStarted = true; startNewGame(); break;
    case 'Escape': if(document.pointerLockElement) document.exitPointerLock(); break;
  }
});
__listen(window, 'keyup',e=>{
  keys[e.code]=false;
  if(e.code==='Space'||e.code==='ArrowUp') {
    input.swingPressed = false;
    releaseWeb();
  } else if (e.code === 'KeyQ') {
    input.leftSwingPressed = false;
    releaseLeftWeb();
  }
});
__listen(window, 'blur',()=>{for(const k in keys) keys[k]=false; __clearTouchInputs();});

function pollKeys(dt){
  const kY = (keys['KeyW']?1:0)-(keys['KeyS']?1:0);
  const kX = (keys['KeyD']?1:0)-(keys['KeyA']?1:0);
  if (kX !== 0 || kY !== 0) {
    input.moveY = kY;
    input.moveX = kX;
  } else if (!('ontouchstart' in window || navigator.maxTouchPoints > 0)) {
    input.moveY = kY;
    input.moveX = kX;
  }
  input.reel = !!(input.touchReel || keys['ShiftLeft'] || keys['ShiftRight']);
  input.dive = !!(input.touchDive || keys['ControlLeft'] || keys['ControlRight']);
  
  if (keys['ArrowLeft']) {
    cam.yaw += 2.2 * dt;
    input.mouseMoveTimer = 1.5;
  }
  if (keys['ArrowRight']) {
    cam.yaw -= 2.2 * dt;
    input.mouseMoveTimer = 1.5;
  }
}

__listen(window, 'mousemove',e=>{
  if(document.pointerLockElement!==canvas) return;
  cam.yaw-=e.movementX*0.0025;
  cam.pitch=clamp(cam.pitch-e.movementY*0.0021,-1.05,0.95);
  input.mouseMoveTimer = 1.5;
});
__listen(canvas, 'mousedown',e=>{
  if(!game.running){start();return;}
  if(document.pointerLockElement!==canvas){
    try{
      const pl=canvas.requestPointerLock();
      if(pl&&pl.catch) pl.catch(()=>{});
    }catch(e){}
    return;
  }
  if(e.button===0){
    input.swingPressed=true;
    shootWeb();
  } else if(e.button===2){
    webZip();
  }
});
__listen(window, 'mouseup',e=>{
  if(e.button===0){
    input.swingPressed=false;
    releaseWeb();
  }
});
__listen(canvas, 'contextmenu',e=>e.preventDefault());
__listen(canvas, 'touchstart',e=>{
  if (('ontouchstart' in window) || navigator.maxTouchPoints > 0) return;
  e.preventDefault();
  if(!game.running) start(); else shootWeb();
},{passive:false});
__listen(canvas, 'touchend',e=>{
  if (('ontouchstart' in window) || navigator.maxTouchPoints > 0) return;
  e.preventDefault();
  releaseWeb();
},{passive:false});

/* ============== 10. RENDER (Unified Single Three.js Pipeline) ============== */
const _webLeftOrigin = [0, 0, 0];
const _webRightOrigin = [0, 0, 0];

function render(now, dt = 0.016){
  const T = now * 0.001;
  const tod = todCurrent;

  /* ---- Update Rigged Spider-Man Character & Animation State Machine ---- */
  const nightFactor = (currentTod === 'night' || currentTod === 'neon') ? 1.0 : (currentTod === 'dusk' ? 0.45 : 0.05);
  character.update(dt, player, input, cam, {
    wetness: game.wetness || 0.0,
    nightFactor,
  });
  character.getWebOrigins(_webLeftOrigin, _webRightOrigin);

  /* ---- Detailed Instanced Vehicles, Articulated NPCs & Living Environment FX ---- */
  vehicleSys.updateTrafficAndRender(cars, game.running ? dt : 0.008, now, cam, ST, AVE);
  npcSys.updateAndRender(peds, pedPos, game.running ? dt : 0.008, now, cam, player);
  envFX.update(game.running ? dt : 0.016, now, cam, vehicleSys.signalCycle);

  /* ---- Dynamic batch mesh: enemies, props, projectiles & particles ---- */
  bp = 0;

  /* ---- Interactive city props, civilians & web projectiles ---- */
  if (envSys) envSys.emitBatch(cam, emitBox);
  if (combatSys) combatSys.emitBatchProjectiles(emitBox);
  if (missionSys) missionSys.emitCiviliansBatch(cam, emitHumanoid);
  if (enemyMgr) enemyMgr.visualPool.renderProjectiles(enemyMgr.projectiles);

  /* ---- Dynamic particles ---- */
  for (let i = 0; i < MAX_PARTICLES; i++) {
    const p = particlePool[i];
    if (!p.active) continue;
    const k = p.life / p.maxLife;
    let sizeScale = k;
    if (p.type === 'launch_ring') sizeScale = (1 - k) * 3.5;
    else if (p.type === 'rain') sizeScale = 1.0;
    emitBox(p.x, p.y, p.z, p.sx * sizeScale, p.sy * sizeScale, p.sz * sizeScale, 0, p.r, p.g, p.b);
  }

  /* ---- Impact sparks ---- */
  for (const sp of sparks) {
    const k = sp.t / 0.3, r = 0.35 + 1.5 * (1 - k);
    emitBox(sp.x, sp.y, sp.z, r, r, r, sp.t * 22, 3.4, 2.6, 1.1);
  }

  /* ---- Web anchor spark accents ---- */
  const activeAnchor = player.rope || player.zip;
  if (activeAnchor && Math.random() < 0.25) {
    spawnParticle(activeAnchor.ax, activeAnchor.ay, activeAnchor.az,
                  (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8,
                  1.0, 1.0, 1.0, 0.3, 0.3, 0.3, 0.2, 'spark');
  }

  worldRenderer.renderFrame({
    now,
    cam,
    player,
    todCurrent: tod,
    game,
    tokens,
    bp,
    groundHeightBelowPlayer: player.groundY,
    cityGrid: { ave: AVE, st: ST, aveW: AVE_W, stW: ST_W, islZ: ISL_Z },
    webOrigins: {
      left: _webLeftOrigin,
      right: _webRightOrigin,
      primarySide: character.swingArmSide,
    },
    combatWebBeam: combatSys ? combatSys.webVisualBeam : null,
    targetDpr: game.targetDpr || 1.5,
  });
}

/* ---- Minimap: island silhouette, park, roads, player ---- */
const mm=document.getElementById('mm'), mx=mm.getContext('2d');
let islandPath=null;
function buildIslandPath(){
  const p=new Path2D(); let first=true;
  for(let z=-ISL_Z;z<=ISL_Z;z+=40){
    const hw=halfWidth(z); if(hw<=0) continue;
    const P=mapPt(centreX(z)+hw,z);
    if(first){p.moveTo(P[0],P[1]);first=false;} else p.lineTo(P[0],P[1]);
  }
  for(let z=ISL_Z;z>=-ISL_Z;z-=40){
    const hw=halfWidth(z); if(hw<=0) continue;
    const P=mapPt(centreX(z)-hw,z); p.lineTo(P[0],P[1]);
  }
  p.closePath(); return p;
}
function mapPt(x,z){
  return [mm.width/2 + x/(ISL_X*1.7)*(mm.width/2),
          mm.height/2 + z/(ISL_Z*1.06)*(mm.height/2)];
}
function drawMinimap(){
  mx.clearRect(0,0,mm.width,mm.height);
  if(!islandPath) islandPath=buildIslandPath();
  mx.fillStyle='rgba(12,26,48,.85)'; mx.fillRect(0,0,mm.width,mm.height);
  mx.fillStyle='rgba(150,160,178,.30)'; mx.fill(islandPath);
  mx.strokeStyle='rgba(158,193,255,.55)'; mx.lineWidth=1; mx.stroke(islandPath);

  // Central Park
  const a=mapPt(PARK.x0+centreX(PARK.z0),PARK.z0), b=mapPt(PARK.x1+centreX(PARK.z1),PARK.z1);
  mx.fillStyle='rgba(60,140,70,.55)';
  mx.fillRect(a[0],a[1],b[0]-a[0],b[1]-a[1]);

  // Landmarks
  mx.fillStyle='rgba(255,179,71,.9)';
  for(const L of LANDMARKS){const p=mapPt(L.x+centreX(L.z),L.z);mx.fillRect(p[0]-1.5,p[1]-1.5,3,3);}

  // Active crimes, hideouts, and boss encounters on minimap
  const puls=0.55+0.45*Math.sin(performance.now()*0.005);
  if(missionSys){
    for(const h of missionSys.hideouts){
      if(h.cleared) continue;
      const p=mapPt(h.x,h.z);
      mx.fillStyle='rgba(168,85,247,'+(0.60+0.30*puls).toFixed(2)+')';
      mx.fillRect(p[0]-2.5,p[1]-2.5,5,5);
    }
    for(const c of missionSys.crimes){
      const p=mapPt(c.x,c.z);
      mx.beginPath(); mx.arc(p[0],p[1],4.2,0,6.283);
      mx.fillStyle='rgba(255,60,60,'+(0.35*puls).toFixed(2)+')'; mx.fill();
      mx.strokeStyle='rgba(255,140,40,'+(0.65+0.35*puls).toFixed(2)+')';
      mx.lineWidth=1.5; mx.stroke();
    }
    for(const b of missionSys.bossSites){
      if(b.cleared) continue;
      const p=mapPt(b.x,b.z);
      mx.save(); mx.translate(p[0],p[1]); mx.rotate(Math.PI/4);
      mx.fillStyle='rgba(251,191,36,'+(0.70+0.30*puls).toFixed(2)+')';
      mx.fillRect(-3,-3,6,6);
      mx.restore();
    }
  }

  // Tokens near the player
  mx.fillStyle='rgba(214,40,40,.85)';
  for(const t of tokens){
    if(Math.hypot(t.x-player.x,t.z-player.z)>700) continue;
    const p=mapPt(t.x,t.z); mx.fillRect(p[0]-1,p[1]-1,2,2);
  }

  // Player arrow, pointing along travel
  const p=mapPt(player.x,player.z);
  mx.save(); mx.translate(p[0],p[1]); mx.rotate(-player.yaw+Math.PI);
  mx.fillStyle='#fff'; mx.beginPath();
  mx.moveTo(0,-5); mx.lineTo(3.6,4); mx.lineTo(0,2); mx.lineTo(-3.6,4);
  mx.closePath(); mx.fill(); mx.restore();
}

/* ============== 11. GAME LOOP ============== */
const el={
  ov:document.getElementById('ov'),ovCta:document.getElementById('ovCta'),
  score:document.getElementById('scoreVal'),combo:document.getElementById('comboVal'),
  spd:document.getElementById('spdVal'),spdBar:document.getElementById('spdBar'),
  alt:document.getElementById('alt'),tok:document.getElementById('tok'),
  state:document.getElementById('stateMsg'),ret:document.getElementById('ret'),
  flash:document.getElementById('flash'),speedFx:document.getElementById('speedFx'),
  padState:document.getElementById('padState'),
  hpBar:document.getElementById('hpBar'),kos:document.getElementById('kos'),
  alertMsg:document.getElementById('alertMsg'),
  missionBox:document.getElementById('missionBox'),
  mTitle:document.getElementById('missionTitle'),
  mObj:document.getElementById('missionObj'),
  mLevel:document.getElementById('lvlVal'),
  mXpBar:document.getElementById('xpBar'),
  bossBarBox:document.getElementById('bossBarBox'),
  bossName:document.getElementById('bossName'),
  bossPhase:document.getElementById('bossPhase'),
  bossHpFill:document.getElementById('bossHpBar'),
  targetHud:document.getElementById('targetHud'),
  tName:document.getElementById('targetName'),
  tHpFill:document.getElementById('targetHpBar'),
  combatCue:document.getElementById('combatCue')
};
const game={running:false,hasStarted:false,score:0,tokens:0,speed:0,combo:1,comboT:0,
            hp:100,hpT:0,kos:0,level:1,nearCamp:false,
            last:0,raf:null,anchorReady:false,hud:0,
            zenMode:false,borderWrap:false,mapSize:'standard'};

const isTouchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
let __clearTouchInputs = () => {};

function startNewGame(){
  game.score=0; game.tokens=0; game.combo=1; game.comboT=0;
  game.hp=100; game.hpT=99; game.kos=0; game.level=1;
  if (missionSys) {
    missionSys.xp = 0; missionSys.level = 1; missionSys.xpToNext = 500; missionSys.missionsCleared = 0;
  }
  resetPlayer(); spawnTokens(); spawnCamps();
  resumeGame();
}
function resumeGame(){
  game.running=true;
  el.ov.classList.add('hidden');
  game.last=performance.now();
  sfx.init();
  if(!isTouchDevice && document.pointerLockElement!==canvas&&canvas.requestPointerLock&&padIndex===null){
    try{
      const pl=canvas.requestPointerLock();
      if(pl&&pl.catch) pl.catch(()=>{});
    }catch(e){}
  }
}
function pauseGame(){
  game.running=false;
  __clearTouchInputs();
  el.ov.classList.remove('hidden');
  if(game.hasStarted){
    el.ovCta.innerHTML = isTouchDevice
      ? 'TAP TO RESUME'
      : 'CLICK TO RESUME &nbsp;·&nbsp; OR PRESS KEYBOARD R TO RESTART';
  }
}
function start(){
  if (isTouchDevice && !game.hasStarted) toggleMobileFullscreen();
  if(game.hasStarted){
    resumeGame();
  } else {
    game.hasStarted=true;
    startNewGame();
  }
}

__listen(el.ov, 'click', e => {
  if (game.running) return;
  if (isTouchDevice) {
    if (e.target.closest('#ovCta')) start();
    return;
  }
  const isSetting = e.target.closest('.settings-panel');
  if (!isSetting) start();
});

function updateHUD(dt){
  game.hud+=dt; if(game.hud<0.05) return; game.hud=0;
  el.score.textContent=Math.floor(game.score).toLocaleString();
  const mph=Math.round(game.speed*1.5);
  el.spd.innerHTML=mph+'<small> MPH</small>';
  el.spdBar.style.width=clamp(game.speed/PH.maxSpd*100,0,100)+'%';
  el.alt.textContent=Math.max(0,Math.round(player.y));
  el.tok.textContent=game.tokens;
  el.kos.textContent=game.kos;
  el.speedFx.style.opacity = clamp((game.speed - 50) / (PH.maxSpd - 50) * 0.85, 0, 0.85);
  el.hpBar.style.width=clamp(game.hp,0,100)+'%';

  // Combat cues, nearest crime/hideout/boss/hostile alerts & target bar
  const liveEnemies = enemyMgr ? enemyMgr.enemies : [];
  const counterable = enemyMgr ? enemyMgr.findCounterableEnemy(player, 24) : null;
  const nearHostiles = liveEnemies.filter(e => e.state !== 'defeated' && Math.hypot(e.x - player.x, e.z - player.z) < 95).length;

  const btnCounterEl = isTouchDevice ? document.getElementById('btnCounter') : null;
  if (btnCounterEl) btnCounterEl.classList.toggle('ready', !!counterable);

  if (counterable) {
    el.alertMsg.classList.add('on');
    el.alertMsg.textContent = isTouchDevice
      ? '⚡ TAP CNTR TO COUNTER!'
      : '⚠ INCOMING ATTACK — PRESS V / △ TO COUNTER!';
  } else if (nearHostiles > 0) {
    el.alertMsg.classList.add('on');
    el.alertMsg.textContent = isTouchDevice
      ? '⚠ ' + nearHostiles + ' HOSTILE' + (nearHostiles > 1 ? 'S' : '') + ' NEARBY'
      : '⚠ ' + nearHostiles + ' HOSTILE' + (nearHostiles > 1 ? 'S' : '') + ' — E: PUNCH · C: LAUNCH · G: WEB · CTRL: DODGE';
  } else if (missionSys && missionSys.crimes.length > 0) {
    const c = missionSys.crimes[0];
    const cd = Math.round(Math.hypot(c.x - player.x, c.z - player.z));
    if (cd < 550) {
      el.alertMsg.classList.add('on');
      el.alertMsg.textContent = '🚨 ' + c.title + ' — ' + cd + ' M';
    } else el.alertMsg.classList.remove('on');
  } else {
    el.alertMsg.classList.remove('on');
  }

  // Mission & Boss & Target HUD Panels
  if (missionSys && !game.zenMode) {
    const ms = missionSys.getHUDState(player);
    el.missionBox.classList.add('on');
    el.mLevel.textContent = 'LVL ' + ms.level;
    el.mXpBar.style.width = clamp((ms.xp / Math.max(1, ms.xpToNext)) * 100, 0, 100) + '%';
    if (ms.mission) {
      el.mTitle.textContent = ms.mission.label;
      el.mObj.textContent = ms.mission.progress + ' · ' + ms.mission.distance + 'M AWAY';
    } else {
      el.mTitle.textContent = 'PATROL MANHATTAN';
      el.mObj.textContent = ms.cleared + ' ENCOUNTERS CLEARED';
    }
    if (ms.activeBoss) {
      el.bossBarBox.classList.add('on');
      el.bossName.textContent = ms.activeBoss.name;
      el.bossPhase.textContent = 'PHASE ' + ms.activeBoss.phase;
      el.bossHpFill.style.width = clamp((ms.activeBoss.hp / ms.activeBoss.maxHp) * 100, 0, 100) + '%';
    } else {
      el.bossBarBox.classList.remove('on');
    }
  } else {
    el.missionBox.classList.remove('on');
    el.bossBarBox.classList.remove('on');
  }

  const tgt = findTarget();
  if (tgt && tgt.state !== 'defeated') {
    el.targetHud.classList.add('on');
    const webPct = Math.round(clamp((tgt.webMeter / Math.max(1, tgt.webNeed)) * 100, 0, 100));
    el.tName.textContent = webPct > 0 ? `${tgt.name} · WEB ${webPct}%` : tgt.name;
    el.tHpFill.style.width = clamp((tgt.hp / tgt.maxHp) * 100, 0, 100) + '%';
  } else {
    el.targetHud.classList.remove('on');
  }

  if (combatCueTimer > 0) {
    combatCueTimer -= 0.05;
    if (combatCueTimer <= 0) el.combatCue.classList.remove('on');
  }

  if(game.combo>1.05){el.combo.classList.add('on');
    el.combo.textContent='×'+game.combo.toFixed(1)+' STYLE';}
  else el.combo.classList.remove('on');

  el.ret.className=(player.rope||player.ropeLeft)?'hooked':
    (tgt?'ready':(game.anchorReady?'ready':''));
  el.state.textContent=
    (combatSys && combatSys.activeMove)?combatSys.activeMove.replace('_',' ').toUpperCase():
    player.slideTime>0?'DODGING':
    player.trickType?'STYLE TRICK':
    player.atk>0?'STRIKING':
    player.wipe>0?'WIPEOUT':
    player.wallRun?'WALL-RUNNING':
    player.zip?'WEB-ZIP':
    (player.rope && player.ropeLeft)?'DUAL-SWING':
    (player.rope || player.ropeLeft)?'SWINGING':
    player.onGround?'PERCHED':
    game.anchorReady?'WEB READY':'FREEFALL';
}

function loop(now){
  if(__disposed) return;
  if(!__disposed) game.raf=requestAnimationFrame(loop);
  const dt=Math.min(0.033,(now-game.last)/1000)||0.016;
  game.last=now;

  pollKeys(dt);                        // keyboard first...
  pollPad(dt);                       // ...then the pad layers on top of it

  if(game.running){
    game.weather = game.weather || 'clear';
    if (game.weather === 'rain' || game.weather === 'storm') {
      game.wetness = lerp(game.wetness || 0.0, 1.0, 1 - Math.pow(0.12, dt));
    } else {
      game.wetness = lerp(game.wetness || 0.0, 0.0, 1 - Math.pow(0.04, dt));
    }

    if (game.weather === 'storm') {
      game.lightningTimer = (game.lightningTimer || 6.0) - dt;
      if (game.lightningTimer <= 0) {
        game.lightningFlash = 0.22;
        game.lightningTimer = 8 + Math.random() * 14;
        setTimeout(() => {
          sfx.init();
          sfx.playThunder();
        }, 200 + Math.random() * 800);
      }
    }
    if (game.lightningFlash > 0.0) {
      game.lightningFlash -= dt;
    }

    if (game.weather === 'rain' || game.weather === 'storm') {
      const rainCount = game.weather === 'storm' ? 14 : 7;
      let factor = 1.0;
      if (game.quality === 'low') factor = 0.15;
      else if (game.quality === 'med') factor = 0.5;
      
      const count = Math.ceil(rainCount * factor);
      for (let i = 0; i < count; i++) {
        const rx = player.x + (Math.random() - 0.5) * 110;
        const rz = player.z + (Math.random() - 0.5) * 110;
        const ry = player.y + 40 + Math.random() * 20;
        const rvy = -120 - Math.random() * 40;
        spawnParticle(rx, ry, rz, (Math.random() - 0.5) * 2, rvy, (Math.random() - 0.5) * 2, 
                      0.55, 0.60, 0.70, 0.06, 2.5, 0.06, 0.4, 'rain');
      }

      const splashCount = game.quality === 'low' ? 0 : (game.quality === 'med' ? 1 : 3);
      for (let i = 0; i < splashCount; i++) {
        const rx = player.x + (Math.random() - 0.5) * 45;
        const rz = player.z + (Math.random() - 0.5) * 45;
        let ry = 0;
        for (const b of nearBuildings(rx, rz, 15)) {
          if (Math.abs(rx - b.x) < b.w/2 && Math.abs(rz - b.z) < b.d/2) {
            ry = b.h;
            break;
          }
        }
        if (Math.abs(player.y - ry) < 55) {
          spawnParticle(rx, ry + 0.15, rz, 
                        (Math.random() - 0.5) * 4, 2.5 + Math.random() * 3.5, (Math.random() - 0.5) * 4,
                        0.6, 0.65, 0.75, 0.18, 0.18, 0.18, 0.18, 'dust');
        }
      }
    }

    const simDt = dt * (combatSys ? combatSys.timeScale : 1.0);
    updateTraffic(simDt);
    updatePlayer(simDt);
    updateEnemies(dt);
    const pref = !player.onGround && !player.rope && !player.zip ? findAnchor() : null;
    player.preferredAnchor = pref || (player.rope ? player.rope : (player.zip ? player.zip : null));
    game.anchorReady = !player.rope && !player.zip && !player.onGround && !!pref;
    
    updateTodTransition(dt);
    
    updateCamera(dt);
    updateHUD(dt);
    if((now/100|0)%2===0) drawMinimap();
    sfx.updateWeatherSound(game.speed, game.wetness || 0.0, !!(input.dive && !player.onGround));
  } else {
    sfx.updateWeatherSound(0, 0.0);
  }
  render(now, game.running ? dt : 0.016);
}

function toggleMobileFullscreen() {
  const docEl = document.documentElement;
  const requestFs = docEl.requestFullscreen || docEl.webkitRequestFullscreen || docEl.mozRequestFullScreen || docEl.msRequestFullscreen;
  if (requestFs && !document.fullscreenElement && !document.webkitFullscreenElement && !document.mozFullScreenElement) {
    try {
      const p = requestFs.call(docEl);
      if (p && p.then) {
        p.then(() => lockLandscapeOrientation()).catch(() => lockLandscapeOrientation());
      } else {
        lockLandscapeOrientation();
      }
    } catch(e) {
      lockLandscapeOrientation();
    }
  } else {
    lockLandscapeOrientation();
  }
}

function lockLandscapeOrientation() {
  try {
    if (screen.orientation && screen.orientation.lock) {
      screen.orientation.lock('landscape').catch(() => {});
    } else if (screen.lockOrientation) {
      screen.lockOrientation('landscape');
    }
  } catch(e) {}
}

let __resetJoystickUi = () => {};

function setupMobileControls() {
  if (!isTouchDevice) return;
  document.body.classList.add('touch-device');
  el.ovCta.innerHTML = 'TAP TO PLAY';

  game.joyMode = localStorage.getItem('spidey_joy_mode') || 'dynamic';
  game.touchSens = parseFloat(localStorage.getItem('spidey_touch_sens') || '1.0');

  // Sync saved mobile preferences into settings UI buttons
  document.querySelectorAll('#joyModeGroup .s-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.joy === game.joyMode);
  });
  document.querySelectorAll('#touchSensGroup .s-btn').forEach(b => {
    b.classList.toggle('active', Math.abs(parseFloat(b.dataset.sens) - game.touchSens) < 0.05);
  });

  const jBase = document.getElementById('joystickBase');
  const jKnob = document.getElementById('joystickKnob');
  const topBar = document.getElementById('mobileTopBar');
  const touchBtns = document.getElementById('touchButtons');
  const portraitOverlay = document.getElementById('portraitOverlay');
  let jActiveTouchId = null;
  let jCenterX = 0;
  let jCenterY = 0;
  let dragTouchId = null;
  let lastDragX = 0;
  let lastDragY = 0;

  function resetJoystickPosition() {
    jBase.style.left = '';
    jBase.style.top = '';
    jBase.style.bottom = '';
    jBase.style.opacity = game.joyMode === 'dynamic' ? '0.45' : '1';
  }
  __resetJoystickUi = resetJoystickPosition;
  resetJoystickPosition();

  function clearTouchInputs() {
    jActiveTouchId = null;
    dragTouchId = null;
    input.moveX = 0;
    input.moveY = 0;
    input.dragActive = false;
    input.swingPressed = false;
    input.dive = false;
    input.touchDive = false;
    input.reel = false;
    input.touchReel = false;
    jKnob.style.transform = 'translate(0px, 0px)';
    resetJoystickPosition();
    releaseWeb();
    if (touchBtns) {
      touchBtns.querySelectorAll('.t-btn.active').forEach(b => b.classList.remove('active'));
    }
  }
  __clearTouchInputs = clearTouchInputs;

  function isUiTarget(target) {
    return (
      (topBar && topBar.contains(target)) ||
      (touchBtns && touchBtns.contains(target)) ||
      (el.ov && el.ov.contains(target)) ||
      (portraitOverlay && portraitOverlay.contains(target))
    );
  }

  function handleJoystickMove(clientX, clientY) {
    let dx = clientX - jCenterX;
    let dy = clientY - jCenterY;
    const maxDist = Math.max(30, (jBase.offsetWidth || 92) * 0.42);
    const dist = Math.hypot(dx, dy);
    if (dist > maxDist) {
      dx = (dx / dist) * maxDist;
      dy = (dy / dist) * maxDist;
    }
    jKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    input.moveX = dx / maxDist;
    input.moveY = -dy / maxDist;
  }

  // Combined touchstart: left half = joystick, right half = camera drag
  __listen(window, 'touchstart', e => {
    if (!game.running) return;
    sfx.init();
    for (const t of e.changedTouches) {
      if (isUiTarget(t.target)) continue;
      const isLeftHalf = t.clientX < window.innerWidth * 0.5;
      const isDirectJoystick = jBase.contains(t.target);

      if (jActiveTouchId === null && ((game.joyMode === 'dynamic' && isLeftHalf) || (game.joyMode === 'fixed' && isDirectJoystick))) {
        if (game.joyMode === 'dynamic') {
          const halfW = (jBase.offsetWidth || 92) / 2;
          const halfH = (jBase.offsetHeight || 92) / 2;
          jCenterX = clamp(t.clientX, halfW + 6, window.innerWidth * 0.5 - 12);
          jCenterY = clamp(t.clientY, halfH + 46, window.innerHeight - halfH - 6);
          jBase.style.left = (jCenterX - halfW) + 'px';
          jBase.style.top = (jCenterY - halfH) + 'px';
          jBase.style.bottom = 'auto';
          jBase.style.opacity = '1';
        } else {
          const rect = jBase.getBoundingClientRect();
          jCenterX = rect.left + rect.width / 2;
          jCenterY = rect.top + rect.height / 2;
        }
        jActiveTouchId = t.identifier;
        handleJoystickMove(t.clientX, t.clientY);
        continue;
      }

      if (dragTouchId === null && !isDirectJoystick && (!isLeftHalf || game.joyMode === 'fixed')) {
        dragTouchId = t.identifier;
        lastDragX = t.clientX;
        lastDragY = t.clientY;
        input.dragActive = true;
        input.mouseMoveTimer = 1.5;
      }
    }
  }, {passive: true});

  // Non-passive touchmove prevents browser scroll / pull-to-refresh / rubber-banding during play
  __listen(window, 'touchmove', e => {
    if (!game.running) return;
    let handled = false;
    for (const t of e.touches) {
      if (t.identifier === jActiveTouchId) {
        handleJoystickMove(t.clientX, t.clientY);
        handled = true;
      } else if (t.identifier === dragTouchId) {
        const dx = t.clientX - lastDragX;
        const dy = t.clientY - lastDragY;
        const sens = game.touchSens || 1.0;
        cam.yaw -= dx * 0.0068 * sens;
        cam.pitch = clamp(cam.pitch - dy * 0.0052 * sens, -1.05, 0.95);
        lastDragX = t.clientX;
        lastDragY = t.clientY;
        input.mouseMoveTimer = 1.5;
        handled = true;
      }
    }
    if (handled && e.cancelable) e.preventDefault();
  }, {passive: false});

  const handleTouchEnd = e => {
    for (const t of e.changedTouches) {
      if (t.identifier === jActiveTouchId) {
        jActiveTouchId = null;
        jKnob.style.transform = 'translate(0px, 0px)';
        input.moveX = 0;
        input.moveY = 0;
        resetJoystickPosition();
      }
      if (t.identifier === dragTouchId) {
        dragTouchId = null;
        input.dragActive = false;
        input.mouseMoveTimer = 1.5;
      }
    }
  };
  __listen(window, 'touchend', handleTouchEnd, {passive: true});
  __listen(window, 'touchcancel', handleTouchEnd, {passive: true});
  __listen(document, 'visibilitychange', () => {
    if (document.hidden) clearTouchInputs();
  });

  // Haptic feedback helper
  function triggerHaptic(ms = 16) {
    if (navigator.vibrate) {
      try { navigator.vibrate(ms); } catch(err) {}
    }
  }

  // Touch Action Button mappings
  const bindBtn = (id, pressFn, releaseFn) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    __listen(btn, 'touchstart', e => {
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      sfx.init();
      triggerHaptic(18);
      btn.classList.add('active');
      if (pressFn) pressFn();
    }, {passive: false});
    const endFn = e => {
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      btn.classList.remove('active');
      if (releaseFn) releaseFn();
    };
    __listen(btn, 'touchend', endFn, {passive: false});
    __listen(btn, 'touchcancel', endFn, {passive: false});
  };

  bindBtn('btnAttack', () => { if(!game.running) start(); else attack(); });
  bindBtn('btnCounter', () => { if(!game.running) start(); else if(combatSys) combatSys.doCounterOrFinisher(player, cam, game); });
  bindBtn('btnWebShot', () => {
    if(!game.running) start();
    else if(combatSys){
      if(envSys && envSys.findInteractableProp(player, cam, 34) && combatSys.findBestTarget(player, cam, 60, 24)){
        combatSys.doWebYankOrThrow(player, cam, game);
      } else combatSys.doWebShot(player, cam);
    }
  });
  bindBtn('btnZip', () => { if(!game.running) start(); else webZip(); });
  bindBtn('btnDodge', () => { input.touchDive = true; input.dive = true; input.diveBuffer = 0.18; }, () => { input.touchDive = false; input.dive = false; });
  bindBtn('btnTrick', () => { input.touchReel = true; input.reel = true; }, () => { input.touchReel = false; input.reel = false; });
  bindBtn('btnSwing', () => { if(!game.running) start(); else { input.swingPressed = true; shootWeb(); } }, () => { input.swingPressed = false; releaseWeb(); });

  // Quick Top Bar Button Listeners
  __listen(document.getElementById('btnMobileMenu'), 'click', e => {
    e.stopPropagation();
    triggerHaptic(22);
    pauseGame();
  });
  __listen(document.getElementById('btnMobileFs'), 'click', e => {
    e.stopPropagation();
    triggerHaptic(22);
    toggleMobileFullscreen();
  });
  __listen(document.getElementById('btnMobileRecenter'), 'click', e => {
    e.stopPropagation();
    triggerHaptic(20);
    cam.yaw = player.yaw;
    cam.pitch = -0.10;
    input.mouseMoveTimer = 0;
  });

  // Portrait Overlay Fullscreen CTA & Skip fallback (for iOS Safari)
  __listen(document.getElementById('portraitFsBtn'), 'click', () => {
    toggleMobileFullscreen();
    if (portraitOverlay) portraitOverlay.classList.add('dismissed');
    setTimeout(() => worldRenderer.resize(game.targetDpr || 1.0), 150);
  });
  const skipBtn = document.getElementById('portraitSkipBtn');
  if (skipBtn) {
    __listen(skipBtn, 'click', () => {
      if (portraitOverlay) portraitOverlay.classList.add('dismissed');
      worldRenderer.resize(game.targetDpr || 1.0);
    });
  }

  document.getElementById('padState').textContent = '📱 MOBILE TOUCH CONTROLS';
}

/* ---- Boot ---- */
updatePark();
resetPlayer();
spawnTokens();
spawnTraffic();
spawnCamps();
applyGraphicsSettings(localStorage.getItem('spidey_gfx') || 'auto');
setupMobileControls();
drawMinimap();
window.__spidey = {
  get world() { return world; },
  get buildings() { return buildings; },
  get player() { return player; },
  get cam() { return cam; },
  get game() { return game; },
  get enemyMgr() { return enemyMgr; },
  get envSys() { return envSys; },
  get combatSys() { return combatSys; },
  get missionSys() { return missionSys; },
};

// Setup TOD buttons
const handleTodChange = e => {
  const btn = e.target.closest('.s-btn');
  if (!btn) return;
  e.preventDefault();
  document.querySelectorAll('#todGroup .s-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  currentTod = btn.dataset.tod;
  initTodCurrent();
  render(performance.now(), 0.016);
  sfx.init();
};
__listen(document.getElementById('todGroup'), 'click', handleTodChange);

// Setup GFX buttons
const handleGfxChange = e => {
  const btn = e.target.closest('.s-btn');
  if (!btn) return;
  applyGraphicsSettings(btn.dataset.gfx);
  sfx.init();
};
__listen(document.getElementById('gfxGroup'), 'click', handleGfxChange);

// Setup Weather buttons
const handleWeaChange = e => {
  const btn = e.target.closest('.s-btn');
  if (!btn) return;
  document.querySelectorAll('#weaGroup .s-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  game.weather = btn.dataset.wea;
  sfx.init();
};
__listen(document.getElementById('weaGroup'), 'click', handleWeaChange);

// Setup Volume sliders
__listen(document.getElementById('sfxVol'), 'input', e => {
  sfx.setSfxVolume(parseFloat(e.target.value));
  sfx.init();
});
__listen(document.getElementById('musVol'), 'input', e => {
  sfx.setMusicVolume(parseFloat(e.target.value));
  sfx.init();
});

// Setup Map Size buttons
const handleMapChange = e => {
  const btn = e.target.closest('.s-btn');
  if (!btn) return;
  document.querySelectorAll('#mapGroup .s-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  game.mapSize = btn.dataset.map;
  updateMapSize(btn.dataset.map);
  sfx.init();
};
__listen(document.getElementById('mapGroup'), 'click', handleMapChange);

// Setup Zen Mode buttons
const handleZenChange = e => {
  const btn = e.target.closest('.s-btn');
  if (!btn) return;
  document.querySelectorAll('#zenGroup .s-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  game.zenMode = (btn.dataset.zen === 'on');
  spawnCamps();
  sfx.init();
};
__listen(document.getElementById('zenGroup'), 'click', handleZenChange);

// Setup Border buttons
const handleBorderChange = e => {
  const btn = e.target.closest('.s-btn');
  if (!btn) return;
  document.querySelectorAll('#borderGroup .s-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  game.borderWrap = (btn.dataset.border === 'wrap');
  sfx.init();
};
__listen(document.getElementById('borderGroup'), 'click', handleBorderChange);

// Setup Joystick Mode buttons
const handleJoyModeChange = e => {
  const btn = e.target.closest('.s-btn');
  if (!btn) return;
  document.querySelectorAll('#joyModeGroup .s-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  game.joyMode = btn.dataset.joy;
  localStorage.setItem('spidey_joy_mode', btn.dataset.joy);
  __resetJoystickUi();
  sfx.init();
};
__listen(document.getElementById('joyModeGroup'), 'click', handleJoyModeChange);

// Setup Touch Sensitivity buttons
const handleSensChange = e => {
  const btn = e.target.closest('.s-btn');
  if (!btn) return;
  document.querySelectorAll('#touchSensGroup .s-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  game.touchSens = parseFloat(btn.dataset.sens);
  localStorage.setItem('spidey_touch_sens', btn.dataset.sens);
  sfx.init();
};
__listen(document.getElementById('touchSensGroup'), 'click', handleSensChange);

// Setup Overlay Fullscreen button
const handleFsClick = e => {
  e.preventDefault();
  toggleMobileFullscreen();
  sfx.init();
};
__listen(document.getElementById('btnOverlayFullscreen'), 'click', handleFsClick);

function updateMapSize(size) {
  if (size === 'standard') {
    NAVE = 9;
    NST = 62;
  } else if (size === 'expanded') {
    NAVE = 13;
    NST = 92;
  } else if (size === 'mega') {
    NAVE = 17;
    NST = 124;
  }
  ISL_Z = (NST - 1) * ST / 2;
  ISL_X = (NAVE - 1) * AVE / 2;
  updatePark();
  
  world = buildWorld();
  islandPath = null;
  
  resetPlayer();
  spawnTokens();
  spawnTraffic();
  spawnCamps();
  drawMinimap();
}

function applyGraphicsSettings(preset) {
  let finalPreset = preset || localStorage.getItem('spidey_gfx') || 'auto';
  
  document.querySelectorAll('#gfxGroup .s-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.gfx === finalPreset);
  });
  
  const isSmallPhone = Math.min(window.innerWidth, window.innerHeight) < 520;
  if (finalPreset === 'auto') {
    finalPreset = isTouchDevice ? (isSmallPhone ? 'low' : 'med') : 'high';
  }
  
  game.quality = finalPreset;
  localStorage.setItem('spidey_gfx', preset || 'auto');
  
  let dpr = 1.5;
  if (finalPreset === 'low') dpr = isTouchDevice ? 1.0 : 0.9;
  else if (finalPreset === 'med') dpr = 1.15;
  else if (finalPreset === 'high') dpr = 1.6;
  
  game.targetDpr = dpr;
  worldRenderer.renderer.shadowMap.enabled = (finalPreset !== 'low' && !isSmallPhone);
  worldRenderer.resize(dpr);
  
  if (finalPreset === 'low') {
    game.viewDist2 = 280 * 280;
  } else if (finalPreset === 'med') {
    game.viewDist2 = 450 * 450;
  } else {
    game.viewDist2 = 800 * 800;
  }
}

// Keep WebGL canvas crisp & properly proportioned on phone rotation, fullscreen, & address bar resize
const handleResize = () => {
  if (__disposed || !worldRenderer) return;
  worldRenderer.resize(game.targetDpr || 1.0);
  if (isTouchDevice) __resetJoystickUi();
};
__listen(window, 'resize', handleResize);
__listen(window, 'orientationchange', () => setTimeout(handleResize, 120));

// Pause integration on losing pointer lock (desktop only)
__listen(document, 'pointerlockchange',()=>{
  if(!isTouchDevice && document.pointerLockElement!==canvas && game.running){
    pauseGame();
  }
});

if(!__disposed) game.raf=requestAnimationFrame(loop);

  return function cleanupSpiderManGame() {
    __disposed = true;
    __ac.abort();
    if (game && game.raf) cancelAnimationFrame(game.raf);
    if (document.pointerLockElement === canvas && document.exitPointerLock) {
      try { document.exitPointerLock(); } catch (_) {}
    }
    if (sfx && sfx.hornTimer) {
      clearInterval(sfx.hornTimer);
      sfx.hornTimer = null;
    }
    if (sfx && sfx.ctx && typeof sfx.ctx.close === "function") {
      try { sfx.ctx.close(); } catch (_) {}
    }
    if (worldRenderer && worldRenderer.renderer) {
      try { worldRenderer.renderer.dispose(); } catch (_) {}
    }
    if (window.__spidey) delete window.__spidey;
  };
}
