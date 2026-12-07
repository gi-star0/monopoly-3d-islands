// Procedural Web Audio API Engine for Monopoly 3D Islands
// Zero external assets: adaptive island BGM, ocean ambience, and full SFX suite.

const STORAGE_KEY = 'monopoly_islands_audio_v1';

const NOTE_FREQ = {
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.00, A3: 220.00, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.00, B5: 987.77,
  C6: 1046.50, D6: 1174.66, E6: 1318.51, G6: 1567.98
};

// 32-step (2-bar x 4 variations = 64 eighth-note steps) cheerful tropical island loop
const BGM_MELODY = [
  // Bar 1 (C)
  'E5', null, 'G5', null, 'A5', 'G5', 'E5', 'D5',
  // Bar 2 (G)
  'C5', null, 'D5', 'E5', 'G5', null, 'E5', null,
  // Bar 3 (F -> G)
  'F5', null, 'A5', 'G5', 'E5', null, 'D5', 'E5',
  // Bar 4 (C)
  'C5', null, 'G4', 'A4', 'C5', null, null, null,
  // Bar 5 (Am)
  'A5', null, 'G5', 'E5', 'D5', 'E5', 'G5', null,
  // Bar 6 (F)
  'F5', 'E5', 'D5', 'C5', 'D5', null, 'E5', null,
  // Bar 7 (Dm -> G)
  'D5', 'F5', 'A5', null, 'G5', 'F5', 'E5', 'D5',
  // Bar 8 (C)
  'C5', null, 'E5', 'G5', 'C6', null, null, null
];

const BGM_BASS = [
  'C3', null, null, 'G3', 'C3', null, 'G3', null,
  'G3', null, null, 'D3', 'G3', null, 'D3', null,
  'F3', null, null, 'C3', 'G3', null, 'D3', null,
  'C3', null, 'G3', null, 'C3', null, 'G3', null,
  'A3', null, null, 'E3', 'A3', null, 'E3', null,
  'F3', null, null, 'C3', 'F3', null, 'C3', null,
  'D3', null, 'A3', null, 'G3', null, 'D3', null,
  'C3', null, 'G3', null, 'C3', null, 'G3', null,
];

const BGM_ARP = [
  'G4', 'C5', 'E5', 'C5', 'G4', 'C5', 'E5', 'C5',
  'G4', 'B4', 'D5', 'B4', 'G4', 'B4', 'D5', 'B4',
  'A4', 'C5', 'F5', 'C5', 'G4', 'B4', 'D5', 'B4',
  'G4', 'C5', 'E5', 'C5', 'G4', 'C5', 'E5', 'G4',
  'A4', 'C5', 'E5', 'C5', 'A4', 'C5', 'E5', 'C5',
  'A4', 'C5', 'F5', 'C5', 'A4', 'C5', 'F5', 'C5',
  'F4', 'A4', 'D5', 'A4', 'G4', 'B4', 'D5', 'B4',
  'G4', 'C5', 'E5', 'G5', 'E5', 'C5', 'G4', null,
];

const BGM_TRACKS = {
  title: {
    stepDur: 0.29,
    oceanGain: 0.055,
    melody: [
      'G4', null, 'C5', null, 'E5', null, 'G5', 'E5',
      'F5', null, 'D5', null, 'B4', null, 'G4', null,
      'C5', null, 'E5', null, 'A5', 'G5', 'E5', 'D5',
      'E5', null, 'G5', null, 'C6', null, null, null,
      'A5', null, 'G5', 'F5', 'E5', null, 'D5', 'C5',
      'D5', null, 'F5', 'E5', 'D5', null, 'B4', null,
      'C5', 'D5', 'E5', 'G5', 'A5', null, 'G5', 'E5',
      'G5', null, 'E5', 'D5', 'C5', null, null, null,
    ],
    bass: [
      'C3', null, null, null, 'G3', null, null, null,
      'F3', null, null, null, 'G3', null, null, null,
      'A3', null, null, null, 'E3', null, null, null,
      'C3', null, 'G3', null, 'C4', null, null, null,
      'F3', null, null, null, 'C3', null, null, null,
      'D3', null, null, null, 'G3', null, null, null,
      'A3', null, 'F3', null, 'G3', null, 'D3', null,
      'C3', null, 'G3', null, 'C3', null, null, null,
    ],
    arp: [
      'C5', 'E5', 'G5', 'E5', 'C5', 'E5', 'G5', 'E5',
      'A4', 'C5', 'F5', 'C5', 'G4', 'B4', 'D5', 'B4',
      'A4', 'C5', 'E5', 'C5', 'G4', 'B4', 'E5', 'B4',
      'G4', 'C5', 'E5', 'G5', 'C5', 'E5', 'G5', null,
      'A4', 'C5', 'F5', 'C5', 'G4', 'C5', 'E5', 'C5',
      'F4', 'A4', 'D5', 'A4', 'G4', 'B4', 'D5', 'B4',
      'E4', 'A4', 'C5', 'A4', 'D4', 'G4', 'B4', 'G4',
      'G4', 'C5', 'E5', 'C5', 'C5', null, null, null,
    ]
  },
  lobby: {
    stepDur: 0.245,
    oceanGain: 0.035,
    melody: [
      'C5', 'E5', 'G5', null, 'E5', 'G5', 'A5', null,
      'G5', 'E5', 'D5', 'E5', 'C5', null, 'G4', null,
      'F5', 'A5', 'C6', null, 'A5', 'G5', 'F5', 'E5',
      'D5', 'F5', 'E5', 'D5', 'G5', null, null, null,
      'E5', 'G5', 'A5', null, 'G5', 'E5', 'C5', 'D5',
      'F5', 'E5', 'D5', 'C5', 'D5', null, 'G4', null,
      'C5', 'D5', 'E5', 'G5', 'A5', 'G5', 'E5', 'D5',
      'C5', null, 'E5', 'G5', 'C6', null, null, null,
    ],
    bass: [
      'C3', null, 'G3', null, 'C3', null, 'G3', null,
      'G3', null, 'D3', null, 'C3', null, 'G3', null,
      'F3', null, 'C3', null, 'F3', null, 'C3', null,
      'D3', null, 'A3', null, 'G3', null, 'D3', null,
      'A3', null, 'E3', null, 'A3', null, 'E3', null,
      'F3', null, 'C3', null, 'G3', null, 'D3', null,
      'C3', null, 'G3', null, 'F3', null, 'G3', null,
      'C3', null, 'G3', null, 'C3', null, null, null,
    ],
    arp: BGM_ARP
  },
  game: {
    melody: BGM_MELODY,
    bass: BGM_BASS,
    arp: BGM_ARP,
    oceanGain: 0.065
  },
  settlement_win: {
    stepDur: 0.225,
    oceanGain: 0.0,
    melody: [
      'C5', 'E5', 'G5', 'C6', null, 'G5', 'A5', 'C6',
      'D6', null, 'C6', 'A5', 'G5', null, 'E5', 'G5',
      'F5', 'A5', 'C6', null, 'G5', 'B5', 'D6', null,
      'E6', null, 'D6', 'C6', 'C6', null, null, null,
      'A5', 'G5', 'E5', 'G5', 'C6', null, 'G5', null,
      'F5', 'E5', 'D5', 'E5', 'G5', null, 'E5', null,
      'F5', 'G5', 'A5', 'B5', 'C6', 'D6', 'E6', null,
      'G6', null, 'E6', 'D6', 'C6', null, null, null,
    ],
    bass: [
      'C3', null, 'G3', null, 'C4', null, 'G3', null,
      'F3', null, 'C4', null, 'C3', null, 'G3', null,
      'F3', null, 'C3', null, 'G3', null, 'D3', null,
      'C3', null, 'G3', null, 'C3', null, null, null,
      'A3', null, 'E3', null, 'C3', null, 'G3', null,
      'F3', null, 'C3', null, 'G3', null, 'D3', null,
      'F3', null, 'G3', null, 'C4', null, 'G3', null,
      'G3', null, 'D3', null, 'C3', null, null, null,
    ],
    arp: [
      'C5', 'E5', 'G5', 'C6', 'C5', 'E5', 'G5', 'C6',
      'F5', 'A5', 'C6', 'A5', 'E5', 'G5', 'C6', 'G5',
      'F5', 'A5', 'C6', 'A5', 'G5', 'B5', 'D6', 'B5',
      'E5', 'G5', 'C6', 'G5', 'C5', 'E5', 'G5', null,
      'E5', 'A5', 'C6', 'A5', 'E5', 'G5', 'C6', 'G5',
      'F5', 'A5', 'C6', 'A5', 'D5', 'G5', 'B5', 'G5',
      'F5', 'A5', 'D6', 'B5', 'E5', 'G5', 'C6', 'G5',
      'G5', 'B5', 'D6', 'B5', 'C6', null, null, null,
    ]
  },
  settlement_lose: {
    stepDur: 0.305,
    oceanGain: 0.0,
    melody: [
      'E5', null, 'D5', null, 'C5', null, 'A4', null,
      'B4', null, 'C5', null, 'G4', null, null, null,
      'F4', null, 'A4', null, 'G4', null, 'E4', null,
      'D4', null, 'E4', 'F4', 'G4', null, null, null,
      'C5', null, 'B4', null, 'A4', null, 'G4', null,
      'F4', null, 'G4', 'A4', 'E4', null, null, null,
      'D4', null, 'F4', 'E4', 'D4', null, 'B3' in NOTE_FREQ ? 'B3' : 'G3', null,
      'C4', null, 'E4', 'G4', 'C5', null, null, null,
    ],
    bass: [
      'A3', null, null, 'E3', 'A3', null, 'E3', null,
      'G3', null, null, 'D3', 'C3', null, 'G3', null,
      'F3', null, null, 'C3', 'C3', null, 'G3', null,
      'D3', null, 'A3', null, 'G3', null, null, null,
      'A3', null, null, 'E3', 'F3', null, 'C3', null,
      'D3', null, 'A3', null, 'C3', null, 'G3', null,
      'F3', null, 'D3', null, 'G3', null, 'D3', null,
      'C3', null, 'G3', null, 'C3', null, null, null,
    ],
    arp: [
      'A4', 'C5', 'E5', 'C5', 'A4', 'C5', 'E5', 'C5',
      'G4', 'B4', 'D5', 'B4', 'G4', 'C5', 'E5', 'C5',
      'F4', 'A4', 'C5', 'A4', 'E4', 'G4', 'C5', 'G4',
      'F4', 'A4', 'D5', 'A4', 'G4', 'B4', 'D5', null,
      'A4', 'C5', 'E5', 'C5', 'F4', 'A4', 'C5', 'A4',
      'F4', 'A4', 'D5', 'A4', 'G4', 'C5', 'E5', null,
      'F4', 'A4', 'D5', 'A4', 'G4', 'B4', 'D5', 'B4',
      'G4', 'C5', 'E5', 'C5', 'C5', null, null, null,
    ]
  }
};

export function createAudioEngine() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;

  let state = { bgmEnabled: true, sfxEnabled: true, volume: 0.7 };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      if (typeof saved.bgmEnabled === 'boolean') state.bgmEnabled = saved.bgmEnabled;
      if (typeof saved.sfxEnabled === 'boolean') state.sfxEnabled = saved.sfxEnabled;
      if (typeof saved.volume === 'number' && !Number.isNaN(saved.volume)) {
        state.volume = Math.max(0, Math.min(1, saved.volume));
      }
    }
  } catch {
    // ignore storage access issues
  }

  let ctx = null;
  let masterGain = null;
  let bgmGain = null;
  let sfxGain = null;
  let ambientGain = null;
  let noiseBuffer = null;
  let timeOfDay = 'day';
  let currentTrack = 'title';
  let urgentMode = false;
  let unlocked = false;

  // BGM scheduler state
  let bgmTimer = null;
  let bgmStep = 0;
  let nextStepTime = 0;
  let ambientNodes = null;
  let oceanBedGainNode = null;

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }

  function createNoiseBuffer(audioCtx) {
    const len = audioCtx.sampleRate * 2;
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    // Gentle pink-ish noise approximation for natural ocean/whoosh/explosion
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.96300 * b1 + white * 0.2965164;
      b2 = 0.57000 * b2 + white * 1.0526913;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.18));
    }
    return buf;
  }

  function ensureContext() {
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.005;
      comp.release.value = 0.18;

      masterGain = ctx.createGain();
      masterGain.gain.value = state.volume;

      bgmGain = ctx.createGain();
      bgmGain.gain.value = state.bgmEnabled ? 0.55 : 0;

      ambientGain = ctx.createGain();
      ambientGain.gain.value = state.bgmEnabled ? 1.0 : 0;

      sfxGain = ctx.createGain();
      sfxGain.gain.value = state.sfxEnabled ? 0.92 : 0;

      bgmGain.connect(masterGain);
      ambientGain.connect(masterGain);
      sfxGain.connect(masterGain);
      masterGain.connect(comp);
      comp.connect(ctx.destination);

      noiseBuffer = createNoiseBuffer(ctx);
    }
    return ctx;
  }

  function startOceanAmbience() {
    if (!ctx || ambientNodes) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 380;
    filter.Q.value = 0.7;

    // LFO gently swells ocean wave brightness every ~7 seconds
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.14;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 210;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const bedGain = ctx.createGain();
    const trackInfo = BGM_TRACKS[currentTrack] || BGM_TRACKS.game;
    bedGain.gain.value = typeof trackInfo.oceanGain === 'number' ? trackInfo.oceanGain : 0.065;
    oceanBedGainNode = bedGain;

    src.connect(filter);
    filter.connect(bedGain);
    bedGain.connect(ambientGain);

    src.start();
    lfo.start();
    ambientNodes = { src, lfo };
  }

  function playBgmNote(freq, when, dur, { type = 'triangle', gain = 0.08, cutoff = 2600, attack = 0.012 } = {}) {
    if (!ctx || !bgmGain) return;
    const osc = ctx.createOscillator();
    const flt = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);

    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(cutoff, when);

    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(gain, when + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    osc.connect(flt);
    flt.connect(env);
    env.connect(bgmGain);

    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  function playBgmShaker(when, accent = false) {
    if (!ctx || !noiseBuffer || !bgmGain) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(accent ? 5200 : 6800, when);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(accent ? 0.024 : 0.012, when + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, when + 0.055);
    src.connect(hp);
    hp.connect(env);
    env.connect(bgmGain);
    src.start(when);
    src.stop(when + 0.07);
  }

  function scheduleBgmStep(stepIndex, when) {
    const track = BGM_TRACKS[currentTrack] || BGM_TRACKS.game;
    const isGame = currentTrack === 'game';
    const isUrgent = isGame && urgentMode;
    const isNight = isGame && timeOfDay === 'night';
    const isDusk = isGame && timeOfDay === 'dusk';

    const mel = track.melody[stepIndex % track.melody.length];
    if (mel && NOTE_FREQ[mel]) {
      if (isUrgent) {
        playBgmNote(NOTE_FREQ[mel], when, 0.16, { type: 'sawtooth', gain: 0.072, cutoff: 2600, attack: 0.004 });
        playBgmNote(NOTE_FREQ[mel] * 2, when, 0.08, { type: 'triangle', gain: 0.025, cutoff: 3800, attack: 0.003 });
      } else if (currentTrack === 'title') {
        playBgmNote(NOTE_FREQ[mel], when, 0.36, { type: 'sine', gain: 0.082, cutoff: 3800, attack: 0.01 });
        playBgmNote(NOTE_FREQ[mel] * 2, when, 0.14, { type: 'sine', gain: 0.02, cutoff: 4600, attack: 0.005 });
      } else if (currentTrack === 'settlement_win') {
        playBgmNote(NOTE_FREQ[mel], when, 0.25, { type: 'triangle', gain: 0.095, cutoff: 3600, attack: 0.006 });
        playBgmNote(NOTE_FREQ[mel] * 2, when, 0.12, { type: 'sine', gain: 0.03, cutoff: 4800, attack: 0.004 });
      } else if (currentTrack === 'settlement_lose') {
        playBgmNote(NOTE_FREQ[mel], when, 0.34, { type: 'sine', gain: 0.072, cutoff: 2100, attack: 0.015 });
      } else if (isNight) {
        // Music-box / celesta bell
        playBgmNote(NOTE_FREQ[mel], when, 0.42, { type: 'sine', gain: 0.075, cutoff: 4200, attack: 0.005 });
        playBgmNote(NOTE_FREQ[mel] * 2, when, 0.22, { type: 'sine', gain: 0.02, cutoff: 5000, attack: 0.004 });
      } else if (isDusk) {
        // Warm Rhodes-style electric piano
        playBgmNote(NOTE_FREQ[mel], when, 0.36, { type: 'triangle', gain: 0.078, cutoff: 1850, attack: 0.015 });
      } else {
        // Cheerful wooden marimba
        playBgmNote(NOTE_FREQ[mel], when, 0.28, { type: 'triangle', gain: 0.088, cutoff: 2900, attack: 0.008 });
        playBgmNote(NOTE_FREQ[mel] * 2, when, 0.09, { type: 'sine', gain: 0.022, cutoff: 3600, attack: 0.003 });
      }
    }

    const bass = track.bass[stepIndex % track.bass.length];
    if (bass && NOTE_FREQ[bass]) {
      playBgmNote(NOTE_FREQ[bass], when, isUrgent ? 0.18 : 0.3, {
        type: isUrgent ? 'triangle' : 'sine',
        gain: isUrgent ? 0.11 : isNight ? 0.065 : 0.095,
        cutoff: isUrgent ? 950 : 700,
        attack: 0.008
      });
    }

    const arp = track.arp[stepIndex % track.arp.length];
    if (arp && NOTE_FREQ[arp]) {
      playBgmNote(NOTE_FREQ[arp], when, isUrgent ? 0.12 : 0.19, {
        type: 'sine',
        gain: isUrgent ? 0.036 : isNight ? 0.032 : 0.028,
        cutoff: isDusk ? 1400 : 2400,
        attack: 0.006
      });
    }

    if (isUrgent) {
      playBgmShaker(when, stepIndex % 2 === 0);
    } else if (!isNight && currentTrack !== 'settlement_lose' && stepIndex % 2 === 1) {
      playBgmShaker(when, stepIndex % 4 === 3);
    }
  }

  function getCurrentStepDuration() {
    const track = BGM_TRACKS[currentTrack] || BGM_TRACKS.game;
    if (currentTrack === 'game') {
      if (urgentMode) return 0.165;
      return timeOfDay === 'night' ? 0.31 : timeOfDay === 'dusk' ? 0.285 : 0.26;
    }
    return track.stepDur || 0.26;
  }

  function startBgmScheduler() {
    if (!ctx || bgmTimer) return;
    nextStepTime = ctx.currentTime + 0.08;
    bgmTimer = setInterval(() => {
      if (!ctx || ctx.state !== 'running' || !state.bgmEnabled) return;
      const stepDur = getCurrentStepDuration();
      while (nextStepTime < ctx.currentTime + 0.16) {
        scheduleBgmStep(bgmStep, nextStepTime);
        bgmStep = (bgmStep + 1) % BGM_MELODY.length;
        nextStepTime += stepDur;
      }
    }, 45);
  }

  function unlock() {
    const c = ensureContext();
    if (!c) return;
    if (c.state === 'suspended') {
      c.resume().catch(() => {});
    }
    if (!unlocked) {
      unlocked = true;
      startOceanAmbience();
      startBgmScheduler();
    }
  }

  function duckBgm(duration = 0.65) {
    if (!ctx || !bgmGain || !state.bgmEnabled) return;
    const now = ctx.currentTime;
    bgmGain.gain.cancelScheduledValues(now);
    bgmGain.gain.setValueAtTime(bgmGain.gain.value, now);
    bgmGain.gain.linearRampToValueAtTime(0.24, now + 0.06);
    bgmGain.gain.linearRampToValueAtTime(0.55, now + duration);
  }

  // Low-level SFX primitives
  function tone(freq, {
    delay = 0,
    dur = 0.15,
    endFreq = null,
    type = 'sine',
    gain = 0.2,
    attack = 0.006,
    cutoff = 6000
  } = {}) {
    if (!state.sfxEnabled) return;
    const c = ensureContext();
    if (!c || c.state !== 'running') return;
    const t = c.currentTime + delay;

    const osc = c.createOscillator();
    const flt = c.createBiquadFilter();
    const env = c.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    }

    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(cutoff, t);

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(gain, t + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(flt);
    flt.connect(env);
    env.connect(sfxGain);

    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  function noiseBurst({
    delay = 0,
    dur = 0.2,
    filterType = 'bandpass',
    freq = 1200,
    endFreq = null,
    q = 1.2,
    gain = 0.2,
    attack = 0.008
  } = {}) {
    if (!state.sfxEnabled) return;
    const c = ensureContext();
    if (!c || c.state !== 'running' || !noiseBuffer) return;
    const t = c.currentTime + delay;

    const src = c.createBufferSource();
    src.buffer = noiseBuffer;

    const flt = c.createBiquadFilter();
    flt.type = filterType;
    flt.Q.setValueAtTime(q, t);
    flt.frequency.setValueAtTime(Math.max(40, freq), t);
    if (endFreq !== null) {
      flt.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + dur);
    }

    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(gain, t + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(flt);
    flt.connect(env);
    env.connect(sfxGain);

    src.start(t);
    src.stop(t + dur + 0.03);
  }

  // =========================================================
  // Public Sound Effects API
  // =========================================================

  function playUiClick() {
    tone(660, { dur: 0.055, endFreq: 880, type: 'triangle', gain: 0.14, cutoff: 3400 });
  }

  function playUiToggle(on = true) {
    if (on) {
      tone(523.25, { dur: 0.08, type: 'sine', gain: 0.14 });
      tone(783.99, { delay: 0.055, dur: 0.12, type: 'sine', gain: 0.16 });
    } else {
      tone(659.25, { dur: 0.08, type: 'sine', gain: 0.12 });
      tone(440, { delay: 0.055, dur: 0.12, type: 'sine', gain: 0.12 });
    }
  }

  function playIslandClick(elevation = 0.5) {
    const base = 320 + Math.min(1.8, Math.max(0, elevation)) * 110;
    tone(base, { dur: 0.14, endFreq: base * 1.45, type: 'sine', gain: 0.18 });
    tone(base * 1.5, { delay: 0.03, dur: 0.09, endFreq: base * 1.25, type: 'triangle', gain: 0.09 });
  }

  function playGameStart() {
    duckBgm(0.6);
    const seq = [
      { f: NOTE_FREQ.C5, d: 0.00 },
      { f: NOTE_FREQ.E5, d: 0.08 },
      { f: NOTE_FREQ.G5, d: 0.16 },
      { f: NOTE_FREQ.C6, d: 0.25 }
    ];
    seq.forEach((n, idx) => {
      tone(n.f, {
        delay: n.d,
        dur: idx === 3 ? 0.34 : 0.14,
        type: 'triangle',
        gain: 0.2
      });
    });
  }

  function playDiceRoll(durationMs = 800) {
    const steps = 8;
    const totalSec = Math.max(0.4, durationMs / 1000);
    for (let i = 0; i < steps; i++) {
      const ratio = i / steps;
      const t = Math.pow(ratio, 1.35) * (totalSec * 0.86);
      const pitch = 380 + ((i * 137) % 280);
      tone(pitch, { delay: t, dur: 0.042, endFreq: pitch * 0.65, type: 'triangle', gain: 0.13 - ratio * 0.04, cutoff: 2600 });
      noiseBurst({ delay: t, dur: 0.035, filterType: 'bandpass', freq: 2400 + i * 160, q: 3.5, gain: 0.08 });
    }
  }

  function playDiceResult(value = 1) {
    // Solid wooden table thud + crisp reveal chime
    tone(175, { dur: 0.11, endFreq: 75, type: 'sine', gain: 0.24 });
    tone(NOTE_FREQ.G5, { delay: 0.04, dur: 0.16, type: 'triangle', gain: 0.18 });
    if (value === 6) {
      tone(NOTE_FREQ.B5, { delay: 0.1, dur: 0.2, type: 'sine', gain: 0.16 });
      tone(NOTE_FREQ.D6, { delay: 0.16, dur: 0.28, type: 'sine', gain: 0.18 });
    } else {
      tone(NOTE_FREQ.C6, { delay: 0.1, dur: 0.22, type: 'sine', gain: 0.16 });
    }
  }

  function playHop(stepIdx = 0) {
    const scale = [NOTE_FREQ.C5, NOTE_FREQ.D5, NOTE_FREQ.E5, NOTE_FREQ.G5, NOTE_FREQ.A5, NOTE_FREQ.C6];
    const f = scale[stepIdx % scale.length];
    // Elastic takeoff pop
    tone(f * 0.72, { dur: 0.095, endFreq: f * 1.15, type: 'sine', gain: 0.17 });
    // Soft landing tap near end of hop
    tone(150, { delay: 0.18, dur: 0.06, endFreq: 85, type: 'sine', gain: 0.11 });
  }

  function playJumpRoof() {
    // Exaggerated rubbery spring BOING!
    tone(220, { dur: 0.34, endFreq: 760, type: 'sine', gain: 0.22 });
    tone(330, { delay: 0.04, dur: 0.28, endFreq: 980, type: 'triangle', gain: 0.1 });
  }

  function playRoofLand() {
    tone(190, { dur: 0.1, endFreq: 110, type: 'sine', gain: 0.18 });
    tone(NOTE_FREQ.E5, { delay: 0.04, dur: 0.15, type: 'sine', gain: 0.14 });
    tone(NOTE_FREQ.G5, { delay: 0.1, dur: 0.2, type: 'sine', gain: 0.15 });
  }

  function playJumpDown() {
    noiseBurst({ dur: 0.28, filterType: 'bandpass', freq: 1800, endFreq: 420, q: 1.8, gain: 0.18 });
    tone(540, { dur: 0.24, endFreq: 180, type: 'sine', gain: 0.15 });
    tone(140, { delay: 0.24, dur: 0.1, endFreq: 70, type: 'sine', gain: 0.2 });
  }

  function playPassGo() {
    duckBgm(0.8);
    const notes = [NOTE_FREQ.C5, NOTE_FREQ.E5, NOTE_FREQ.G5, NOTE_FREQ.B5, NOTE_FREQ.C6, NOTE_FREQ.E6];
    notes.forEach((f, i) => {
      tone(f, { delay: i * 0.065, dur: 0.28, type: i % 2 === 0 ? 'triangle' : 'sine', gain: 0.18 });
    });
  }

  function playBuyProperty() {
    duckBgm(0.5);
    // Cash register KA-CHING! + flag thud
    tone(160, { dur: 0.09, endFreq: 70, type: 'sine', gain: 0.22 });
    tone(1318.5, { delay: 0.07, dur: 0.22, type: 'sine', gain: 0.18 });
    tone(2093.0, { delay: 0.14, dur: 0.34, type: 'sine', gain: 0.2 });
    tone(2637.0, { delay: 0.17, dur: 0.26, type: 'triangle', gain: 0.11 });
  }

  function playPayRent() {
    // Descending comic coin drain
    tone(587.33, { dur: 0.13, endFreq: 523.25, type: 'triangle', gain: 0.18 });
    tone(440, { delay: 0.12, dur: 0.14, endFreq: 392, type: 'triangle', gain: 0.17 });
    tone(329.63, { delay: 0.25, dur: 0.28, endFreq: 246.94, type: 'sawtooth', gain: 0.09, cutoff: 1400 });
  }

  function playReceiveRent() {
    duckBgm(0.5);
    tone(1046.5, { dur: 0.14, type: 'sine', gain: 0.16 });
    tone(1567.98, { delay: 0.07, dur: 0.28, type: 'sine', gain: 0.2 });
    tone(2093.0, { delay: 0.13, dur: 0.3, type: 'sine', gain: 0.16 });
  }

  function playCoinBurst(count = 7, spreadSec = 0.65) {
    duckBgm(0.6);
    const bellNotes = [1975.53, 2637.02, 2349.32, 3135.96, 2093.0];
    for (let i = 0; i < count; i++) {
      const d = (i / Math.max(1, count)) * spreadSec;
      const baseF = bellNotes[i % bellNotes.length] + (i % 3) * 45;
      tone(baseF, { delay: d, dur: 0.12, type: 'sine', gain: 0.17 });
      tone(baseF * 1.5, { delay: d + 0.025, dur: 0.15, type: 'triangle', gain: 0.09 });
    }
  }

  function playChanceCard(isPositive = true) {
    duckBgm(0.7);
    const sparkle = [NOTE_FREQ.C5, NOTE_FREQ.E5, NOTE_FREQ.G5, NOTE_FREQ.B5];
    sparkle.forEach((f, i) => {
      tone(f, { delay: i * 0.045, dur: 0.15, type: 'sine', gain: 0.14 });
    });
    if (isPositive) {
      tone(NOTE_FREQ.C6, { delay: 0.22, dur: 0.22, type: 'triangle', gain: 0.2 });
      tone(NOTE_FREQ.E6, { delay: 0.3, dur: 0.34, type: 'sine', gain: 0.22 });
    } else {
      tone(NOTE_FREQ.F4, { delay: 0.22, dur: 0.16, endFreq: NOTE_FREQ.E4, type: 'triangle', gain: 0.16 });
      tone(NOTE_FREQ.D4, { delay: 0.38, dur: 0.28, endFreq: NOTE_FREQ.C4 * 0.9, type: 'sawtooth', gain: 0.09, cutoff: 1300 });
    }
  }

  function playVolcanoBoom() {
    duckBgm(1.1);
    // Deep volcanic sub-boom + roaring magma burst + launch whoosh + return chime
    tone(115, { dur: 0.55, endFreq: 32, type: 'sine', gain: 0.36 });
    tone(88, { dur: 0.45, endFreq: 28, type: 'triangle', gain: 0.24, cutoff: 380 });
    noiseBurst({ dur: 0.68, filterType: 'lowpass', freq: 1100, endFreq: 180, q: 1.0, gain: 0.34 });
    noiseBurst({ delay: 0.12, dur: 0.48, filterType: 'bandpass', freq: 500, endFreq: 2400, q: 1.6, gain: 0.18 });
    tone(260, { delay: 0.55, dur: 0.32, endFreq: 880, type: 'sine', gain: 0.16 });
  }

  function playJailBonk() {
    duckBgm(0.6);
    // Hollow cartoon BONK! + metallic jail clank
    tone(280, { dur: 0.14, endFreq: 105, type: 'triangle', gain: 0.28 });
    tone(160, { delay: 0.02, dur: 0.18, endFreq: 80, type: 'sine', gain: 0.24 });
    tone(920, { delay: 0.16, dur: 0.16, type: 'square', gain: 0.06, cutoff: 2100 });
    tone(311.13, { delay: 0.26, dur: 0.16, type: 'triangle', gain: 0.14 });
    tone(277.18, { delay: 0.41, dur: 0.26, endFreq: 246.94, type: 'triangle', gain: 0.13 });
  }

  function playTimeShift(preset = 'day') {
    if (preset === 'night') {
      tone(NOTE_FREQ.E5, { dur: 0.2, type: 'sine', gain: 0.12 });
      tone(NOTE_FREQ.B5, { delay: 0.08, dur: 0.28, type: 'sine', gain: 0.13 });
      tone(NOTE_FREQ.E6, { delay: 0.16, dur: 0.35, type: 'sine', gain: 0.12 });
    } else if (preset === 'dusk') {
      tone(NOTE_FREQ.A4, { dur: 0.22, type: 'triangle', gain: 0.12 });
      tone(NOTE_FREQ.E5, { delay: 0.08, dur: 0.3, type: 'sine', gain: 0.13 });
    } else if (preset === 'dawn') {
      tone(NOTE_FREQ.G4, { dur: 0.18, type: 'sine', gain: 0.12 });
      tone(NOTE_FREQ.D5, { delay: 0.07, dur: 0.22, type: 'sine', gain: 0.13 });
      tone(NOTE_FREQ.G5, { delay: 0.14, dur: 0.28, type: 'sine', gain: 0.12 });
    } else {
      tone(NOTE_FREQ.C5, { dur: 0.16, type: 'triangle', gain: 0.12 });
      tone(NOTE_FREQ.G5, { delay: 0.07, dur: 0.24, type: 'sine', gain: 0.14 });
    }
  }

  function playSkillReady() {
    duckBgm(0.6);
    const notes = [NOTE_FREQ.E5, NOTE_FREQ.G5, NOTE_FREQ.B5, NOTE_FREQ.E6];
    notes.forEach((f, i) => {
      tone(f, { delay: i * 0.055, dur: 0.22, type: 'sine', gain: 0.16 });
    });
  }

  function playSkillActivate() {
    duckBgm(1.1);
    noiseBurst({ dur: 0.34, filterType: 'bandpass', freq: 420, endFreq: 3200, q: 1.5, gain: 0.22 });
    const fanfare = [
      [NOTE_FREQ.C5, 0.04, 0.14],
      [NOTE_FREQ.G5, 0.11, 0.14],
      [NOTE_FREQ.C6, 0.18, 0.22],
      [NOTE_FREQ.E6, 0.26, 0.42],
      [NOTE_FREQ.G6, 0.34, 0.46]
    ];
    fanfare.forEach(([f, d, dur]) => {
      tone(f, { delay: d, dur, type: 'triangle', gain: 0.22 });
    });
    tone(NOTE_FREQ.C4, { delay: 0.18, dur: 0.45, type: 'sine', gain: 0.2 });
  }

  function playFlagVanish() {
    duckBgm(0.8);
    noiseBurst({ dur: 0.45, filterType: 'bandpass', freq: 2400, endFreq: 520, q: 1.8, gain: 0.16 });
    const chime = [NOTE_FREQ.B5, NOTE_FREQ.G5, NOTE_FREQ.E5, NOTE_FREQ.G5, NOTE_FREQ.C6, NOTE_FREQ.E6];
    chime.forEach((f, i) => {
      tone(f, { delay: i * 0.08, dur: 0.24, type: 'sine', gain: 0.16 });
    });
    tone(NOTE_FREQ.G6, { delay: 0.56, dur: 0.42, type: 'triangle', gain: 0.18 });
  }

  function playInflationAlert() {
    duckBgm(1.3);
    // Dramatic rising alert siren + gleaming economic boom chord
    noiseBurst({ dur: 0.36, filterType: 'bandpass', freq: 520, endFreq: 2800, q: 1.4, gain: 0.22 });
    tone(NOTE_FREQ.A4, { dur: 0.14, endFreq: NOTE_FREQ.E5, type: 'sawtooth', gain: 0.12, cutoff: 1900 });
    tone(NOTE_FREQ.E5, { delay: 0.14, dur: 0.14, endFreq: NOTE_FREQ.A5, type: 'sawtooth', gain: 0.14, cutoff: 2300 });
    const fanfare = [
      [NOTE_FREQ.C5, 0.28, 0.16],
      [NOTE_FREQ.E5, 0.36, 0.16],
      [NOTE_FREQ.G5, 0.44, 0.18],
      [NOTE_FREQ.C6, 0.52, 0.44],
      [NOTE_FREQ.G6, 0.60, 0.48]
    ];
    fanfare.forEach(([f, d, dur]) => {
      tone(f, { delay: d, dur, type: 'triangle', gain: 0.2 });
    });
  }

  function playGameOver(outcome = 'win') {
    duckBgm(1.4);
    if (outcome === 'win') {
      const fanfare = [
        [NOTE_FREQ.C5, 0.00, 0.14],
        [NOTE_FREQ.E5, 0.10, 0.14],
        [NOTE_FREQ.G5, 0.20, 0.14],
        [NOTE_FREQ.C6, 0.32, 0.24],
        [NOTE_FREQ.G5, 0.50, 0.14],
        [NOTE_FREQ.C6, 0.64, 0.55]
      ];
      fanfare.forEach(([f, d, dur]) => tone(f, { delay: d, dur, type: 'triangle', gain: 0.22 }));
      tone(NOTE_FREQ.E6, { delay: 0.64, dur: 0.55, type: 'sine', gain: 0.16 });
    } else if (outcome === 'lose') {
      const sad = [
        [NOTE_FREQ.G4, 0.00, 0.22],
        [NOTE_FREQ.F4, 0.20, 0.22],
        [NOTE_FREQ.E4, 0.40, 0.22],
        [NOTE_FREQ.D4, 0.62, 0.48]
      ];
      sad.forEach(([f, d, dur]) => tone(f, { delay: d, dur, type: 'triangle', gain: 0.18 }));
    } else {
      tone(NOTE_FREQ.C5, { dur: 0.28, type: 'sine', gain: 0.16 });
      tone(NOTE_FREQ.G5, { delay: 0.12, dur: 0.36, type: 'sine', gain: 0.18 });
    }
  }

  function playEmote(emotion = 'joy') {
    unlock();
    if (!state.sfxEnabled) return;
    if (emotion === 'joy') {
      tone(NOTE_FREQ.C5, { dur: 0.1, type: 'triangle', gain: 0.14 });
      tone(NOTE_FREQ.E5, { delay: 0.07, dur: 0.1, type: 'triangle', gain: 0.15 });
      tone(NOTE_FREQ.G5, { delay: 0.14, dur: 0.12, type: 'triangle', gain: 0.16 });
      tone(NOTE_FREQ.C6, { delay: 0.22, dur: 0.22, type: 'sine', gain: 0.17 });
    } else if (emotion === 'angry') {
      tone(190, { dur: 0.14, type: 'sawtooth', gain: 0.14, cutoff: 700 });
      tone(155, { delay: 0.12, dur: 0.18, type: 'sawtooth', gain: 0.15, cutoff: 620 });
    } else if (emotion === 'sad') {
      tone(NOTE_FREQ.G4, { dur: 0.16, type: 'sine', gain: 0.14, endFreq: NOTE_FREQ.F4 });
      tone(NOTE_FREQ.E4, { delay: 0.16, dur: 0.28, type: 'sine', gain: 0.15, endFreq: NOTE_FREQ.C4 });
    } else if (emotion === 'shock') {
      tone(NOTE_FREQ.B4, { dur: 0.08, type: 'triangle', gain: 0.16, endFreq: NOTE_FREQ.G5 });
      tone(NOTE_FREQ.A5, { delay: 0.07, dur: 0.16, type: 'sine', gain: 0.17, endFreq: NOTE_FREQ.D5 });
    } else {
      tone(NOTE_FREQ.E5, { dur: 0.08, type: 'sine', gain: 0.14 });
      tone(NOTE_FREQ.G5, { delay: 0.08, dur: 0.08, type: 'sine', gain: 0.14 });
      tone(NOTE_FREQ.E5, { delay: 0.16, dur: 0.08, type: 'sine', gain: 0.14 });
      tone(NOTE_FREQ.C6, { delay: 0.24, dur: 0.22, type: 'sine', gain: 0.16 });
    }
  }

  function playClockTick(secondsLeft = 10) {
    if (!state.sfxEnabled) return;
    const isHigh = secondsLeft % 2 === 0;
    const tickFreq = isHigh ? 1320 : 980;
    tone(tickFreq, { dur: 0.045, type: 'triangle', gain: 0.19, cutoff: 4200, attack: 0.002 });
    noiseBurst({ dur: 0.024, filterType: 'highpass', freq: 3400, gain: 0.08, attack: 0.002 });
    if (secondsLeft <= 3) {
      tone(NOTE_FREQ.A5, { delay: 0.035, dur: 0.09, type: 'sine', gain: 0.16 });
    }
  }

  function setBgmTrack(trackName = 'game') {
    const next = BGM_TRACKS[trackName] ? trackName : 'game';
    if (next !== currentTrack) {
      currentTrack = next;
      bgmStep = 0;
      if (ctx) nextStepTime = ctx.currentTime + 0.06;
    }
    if (ctx && oceanBedGainNode) {
      const targetOcean = typeof BGM_TRACKS[next].oceanGain === 'number' ? BGM_TRACKS[next].oceanGain : 0.065;
      oceanBedGainNode.gain.setTargetAtTime(targetOcean, ctx.currentTime, 0.2);
    }
  }

  function setUrgentMode(urgent) {
    const next = !!urgent;
    if (next === urgentMode) return;
    urgentMode = next;
    if (ctx && nextStepTime > ctx.currentTime + 0.18) {
      nextStepTime = ctx.currentTime + 0.06;
    }
  }

  function setBgmEnabled(enabled) {
    state.bgmEnabled = !!enabled;
    saveState();
    unlock();
    if (ctx && bgmGain && ambientGain) {
      const now = ctx.currentTime;
      bgmGain.gain.setTargetAtTime(state.bgmEnabled ? 0.55 : 0, now, 0.06);
      ambientGain.gain.setTargetAtTime(state.bgmEnabled ? 1.0 : 0, now, 0.06);
    }
  }

  function setSfxEnabled(enabled) {
    state.sfxEnabled = !!enabled;
    saveState();
    unlock();
    if (ctx && sfxGain) {
      sfxGain.gain.setTargetAtTime(state.sfxEnabled ? 0.92 : 0, ctx.currentTime, 0.03);
    }
  }

  function setVolume(vol) {
    state.volume = Math.max(0, Math.min(1, Number(vol) || 0));
    saveState();
    if (ctx && masterGain) {
      masterGain.gain.setTargetAtTime(state.volume, ctx.currentTime, 0.03);
    }
  }

  function setTimeOfDay(preset) {
    timeOfDay = preset || 'day';
  }

  return {
    unlock,
    setBgmEnabled,
    setSfxEnabled,
    setVolume,
    setTimeOfDay,
    setBgmTrack,
    setUrgentMode,
    getBgmTrack: () => currentTrack,
    isUrgentMode: () => urgentMode,
    isBgmEnabled: () => state.bgmEnabled,
    isSfxEnabled: () => state.sfxEnabled,
    getVolume: () => state.volume,
    getContextState: () => (ctx ? ctx.state : 'uninitialized'),
    playUiClick,
    playUiToggle,
    playIslandClick,
    playGameStart,
    playDiceRoll,
    playDiceResult,
    playHop,
    playJumpRoof,
    playRoofLand,
    playJumpDown,
    playPassGo,
    playBuyProperty,
    playPayRent,
    playReceiveRent,
    playCoinBurst,
    playChanceCard,
    playVolcanoBoom,
    playJailBonk,
    playTimeShift,
    playSkillReady,
    playSkillActivate,
    playFlagVanish,
    playInflationAlert,
    playGameOver,
    playEmote,
    playClockTick
  };
}
