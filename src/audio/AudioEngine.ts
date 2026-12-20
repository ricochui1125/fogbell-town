import {
  AcousticEnvironment,
  GroundMaterial,
  SoundSettings,
  StageMusicKind,
  WeatherMode,
} from '../types/game';

type FoleyClipKey = 'cane_thump' | 'umbrella_swish';

const FOLEY_PATHS: Record<FoleyClipKey, string> = {
  cane_thump: './audio/cane_thump.mp3',
  umbrella_swish: './audio/umbrella_swish.mp3',
};

/**
 * Liturgical D-minor / Phrygian solemn cathedral organ & choral pad voicings (Hz).
 * Slowly cycles across 4 hushed sacred chords with soft low-pass filtering & cavern delay.
 */
const SACRED_CHORDS_HZ: number[][] = [
  [146.83, 220.0, 293.66, 349.23, 440.0], // Dm (D3, A3, D4, F4, A4)
  [116.54, 174.61, 293.66, 349.23, 440.0], // Bbmaj7 (Bb2, F3, D4, F4, A4)
  [130.81, 196.0, 261.63, 329.63, 392.0], // C (C3, G3, C4, E4, G4)
  [110.0, 164.81, 220.0, 277.18, 329.63], // A (A2, E3, A3, C#4, E4)
];

/**
 * Zone-Adaptive Web Audio Engine for Fogbell Town:
 * - `public/audio/cane_thump.mp3`     — E Time-Stop Stomp (UNTOUCHED!)
 * - `public/audio/umbrella_swish.mp3` — Left Click Attack (fast stick/racket air swish)
 * - SPACE Water-Shift Dodge is 100% SILENT (zero playback, zero loading, zero fallback).
 * - Smooth per-zone music & environmental ambience crossfading tied to Settings Sound sliders:
 *     * Exterior Streets / Pier: full street rain ambience (+ gentle coastal sea-swell on Harbor Pier)
 *     * Mariners' Tenement (windowed): muffled low-pass rain + quiet wooden room creaks
 *     * Cathedral Main Nave / Bell Tower / High Altar: solemn liturgical pipe-organ & choral pad
 *       layered with muffled indoor rain (Nave/Bell Tower) or tempest rain (shattered-roof High Altar)
 *     * Crimson Reliquary (windowless sacred): quiet solemn organ/crypt pad (0% rain!)
 *     * Basement / Sewers (B1–B3, windowless): echoing cavern water drips + dark subterranean drone (0% rain!)
 *     * B4 Abyssal Reservoir (windowless): echoing cavern water drips + deep subtle abyssal rumble (0% rain!)
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rainBusGain: GainNode | null = null;
  private sfxBusGain: GainNode | null = null;

  // Rain bed
  private rainGain: GainNode | null = null;
  private rainBandFilter: BiquadFilterNode | null = null;
  private rainLowpass: BiquadFilterNode | null = null;

  // Zone-specific atmospheric / music stems
  private harborSurfGain: GainNode | null = null;
  private tenementRoomGain: GainNode | null = null;
  private sacredMusicGain: GainNode | null = null;
  private sacredChoirFilter: BiquadFilterNode | null = null;
  private sacredOscs: OscillatorNode[] = [];
  private sewerDroneGain: GainNode | null = null;
  private abyssalRumbleGain: GainNode | null = null;
  private cavernEchoInput: GainNode | null = null;

  private pinkNoiseBuffer: AudioBuffer | null = null;
  private readonly foleyBuffers = new Map<FoleyClipKey, AudioBuffer>();
  private readonly warnedMissing = new Set<FoleyClipKey>();
  private foleyLoadStarted = false;
  private initialized = false;

  private sacredChordIdx = 0;
  private sacredChordTimer = 7.5;
  private woodCreakTimer = 6.0;

  private settings: SoundSettings = {
    master: 0.85,
    rain: 0.85,
    sfx: 0.92,
    muted: false,
  };

  public applySoundSettings(s: SoundSettings): void {
    this.settings = { ...s };
    if (!this.ctx || !this.masterGain || !this.rainBusGain || !this.sfxBusGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(s.muted ? 0 : s.master * 0.72, now, 0.04);
    this.rainBusGain.gain.setTargetAtTime(s.rain, now, 0.05);
    this.sfxBusGain.gain.setTargetAtTime(s.sfx, now, 0.04);
  }

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (!this.foleyLoadStarted) {
        this.loadFoleyClips();
      }
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.settings.muted ? 0 : this.settings.master * 0.72;
      this.masterGain.connect(this.ctx.destination);

      this.rainBusGain = this.ctx.createGain();
      this.rainBusGain.gain.value = this.settings.rain;
      this.rainBusGain.connect(this.masterGain);

      this.sfxBusGain = this.ctx.createGain();
      this.sfxBusGain.gain.value = this.settings.sfx;
      this.sfxBusGain.connect(this.masterGain);

      // Shared 2-second soft pink noise buffer
      const sr = this.ctx.sampleRate;
      this.pinkNoiseBuffer = this.ctx.createBuffer(1, sr * 2, sr);
      const pData = this.pinkNoiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < pData.length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        pData[i] = (b0 + b1 + b2 + white * 0.16) * 0.55;
      }

      // 1. Rainstorm ambience bed (bandpass + dynamic indoor low-pass BiquadFilterNode)
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = this.pinkNoiseBuffer;
      rainSrc.loop = true;

      this.rainBandFilter = this.ctx.createBiquadFilter();
      this.rainBandFilter.type = 'bandpass';
      this.rainBandFilter.frequency.value = 1500;
      this.rainBandFilter.Q.value = 0.55;

      this.rainLowpass = this.ctx.createBiquadFilter();
      this.rainLowpass.type = 'lowpass';
      this.rainLowpass.frequency.value = 6800;
      this.rainLowpass.Q.value = 0.7;

      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0.24;

      rainSrc.connect(this.rainBandFilter);
      this.rainBandFilter.connect(this.rainLowpass);
      this.rainLowpass.connect(this.rainGain);
      this.rainGain.connect(this.rainBusGain);
      rainSrc.start();

      // 2. Harbor Pier gentle distant sea-swell bed (Map 2)
      const surfSrc = this.ctx.createBufferSource();
      surfSrc.buffer = this.pinkNoiseBuffer;
      surfSrc.loop = true;
      const surfLp = this.ctx.createBiquadFilter();
      surfLp.type = 'lowpass';
      surfLp.frequency.value = 260;
      const surfLfo = this.ctx.createOscillator();
      surfLfo.frequency.value = 0.14;
      const surfLfoGain = this.ctx.createGain();
      surfLfoGain.gain.value = 85;
      surfLfo.connect(surfLfoGain);
      surfLfoGain.connect(surfLp.frequency);
      this.harborSurfGain = this.ctx.createGain();
      this.harborSurfGain.gain.value = 0.0;
      surfSrc.connect(surfLp);
      surfLp.connect(this.harborSurfGain);
      this.harborSurfGain.connect(this.rainBusGain);
      surfSrc.start();
      surfLfo.start();

      // 3. Mariners' Tenement quiet warm room tone (Map 4)
      const tenSrc = this.ctx.createBufferSource();
      tenSrc.buffer = this.pinkNoiseBuffer;
      tenSrc.loop = true;
      const tenLp = this.ctx.createBiquadFilter();
      tenLp.type = 'lowpass';
      tenLp.frequency.value = 175;
      this.tenementRoomGain = this.ctx.createGain();
      this.tenementRoomGain.gain.value = 0.0;
      tenSrc.connect(tenLp);
      tenLp.connect(this.tenementRoomGain);
      this.tenementRoomGain.connect(this.rainBusGain);
      tenSrc.start();

      // 4. Solemn Holy Cathedral Pipe-Organ & Ethereal Choral Pad (Maps 7, 8, 9, 13)
      this.sacredMusicGain = this.ctx.createGain();
      this.sacredMusicGain.gain.value = 0.0;

      this.sacredChoirFilter = this.ctx.createBiquadFilter();
      this.sacredChoirFilter.type = 'lowpass';
      this.sacredChoirFilter.frequency.value = 640;
      this.sacredChoirFilter.Q.value = 0.9;

      // Soft stereo/cavern feedback delay for cathedral stone reverb tail
      const sacredDelay = this.ctx.createDelay(1.2);
      sacredDelay.delayTime.value = 0.34;
      const sacredFeedback = this.ctx.createGain();
      sacredFeedback.gain.value = 0.42;
      const sacredDelayLp = this.ctx.createBiquadFilter();
      sacredDelayLp.type = 'lowpass';
      sacredDelayLp.frequency.value = 920;

      this.sacredChoirFilter.connect(this.sacredMusicGain);
      this.sacredChoirFilter.connect(sacredDelay);
      sacredDelay.connect(sacredDelayLp);
      sacredDelayLp.connect(sacredFeedback);
      sacredFeedback.connect(sacredDelay);
      sacredDelayLp.connect(this.sacredMusicGain);
      this.sacredMusicGain.connect(this.rainBusGain);

      // Slow breathing filter modulation so the pipe organ feels alive & ethereal
      const breathLfo = this.ctx.createOscillator();
      breathLfo.frequency.value = 0.11;
      const breathGain = this.ctx.createGain();
      breathGain.gain.value = 145;
      breathLfo.connect(breathGain);
      breathGain.connect(this.sacredChoirFilter.frequency);
      breathLfo.start();

      const firstChord = SACRED_CHORDS_HZ[0];
      const types: OscillatorType[] = ['triangle', 'sine', 'triangle', 'sine', 'sine'];
      const gains = [0.22, 0.16, 0.15, 0.12, 0.09];
      for (let i = 0; i < firstChord.length; i++) {
        const osc = this.ctx.createOscillator();
        osc.type = types[i];
        osc.frequency.value = firstChord[i];
        osc.detune.value = (i - 2) * 3.5; // Warm chorus detune like real cathedral pipes
        const vGain = this.ctx.createGain();
        vGain.gain.value = gains[i];
        osc.connect(vGain);
        vGain.connect(this.sacredChoirFilter);
        osc.start();
        this.sacredOscs.push(osc);
      }

      // 5. Cathedral Basement / Sewers Subterranean Room Drone (Maps 10, 11, 12 — 0% rain!)
      const sewerSrc = this.ctx.createBufferSource();
      sewerSrc.buffer = this.pinkNoiseBuffer;
      sewerSrc.loop = true;
      const sewerLp = this.ctx.createBiquadFilter();
      sewerLp.type = 'lowpass';
      sewerLp.frequency.value = 128;
      this.sewerDroneGain = this.ctx.createGain();
      this.sewerDroneGain.gain.value = 0.0;
      sewerSrc.connect(sewerLp);
      sewerLp.connect(this.sewerDroneGain);
      this.sewerDroneGain.connect(this.rainBusGain);
      sewerSrc.start();

      // 6. B4 Abyssal Reservoir Deep Subtle Sub-Cavern Rumble (Map 14 — 0% rain!)
      const abyssOsc1 = this.ctx.createOscillator();
      abyssOsc1.type = 'sine';
      abyssOsc1.frequency.value = 43.65; // Low F1 deep ocean resonance
      const abyssOsc2 = this.ctx.createOscillator();
      abyssOsc2.type = 'triangle';
      abyssOsc2.frequency.value = 65.41; // C2 fifth
      const abyssLp = this.ctx.createBiquadFilter();
      abyssLp.type = 'lowpass';
      abyssLp.frequency.value = 105;
      this.abyssalRumbleGain = this.ctx.createGain();
      this.abyssalRumbleGain.gain.value = 0.0;
      abyssOsc1.connect(abyssLp);
      abyssOsc2.connect(abyssLp);
      abyssLp.connect(this.abyssalRumbleGain);
      this.abyssalRumbleGain.connect(this.rainBusGain);
      abyssOsc1.start();
      abyssOsc2.start();

      // 7. Cavern Echo Delay Bus for Realistic Underground Echoing Water Drips (Maps 10–12 & 14)
      this.cavernEchoInput = this.ctx.createGain();
      this.cavernEchoInput.gain.value = 1.0;
      const dripDelay = this.ctx.createDelay(0.9);
      dripDelay.delayTime.value = 0.24;
      const dripFb = this.ctx.createGain();
      dripFb.gain.value = 0.48;
      const dripLp = this.ctx.createBiquadFilter();
      dripLp.type = 'lowpass';
      dripLp.frequency.value = 1850;
      this.cavernEchoInput.connect(this.rainBusGain);
      this.cavernEchoInput.connect(dripDelay);
      dripDelay.connect(dripLp);
      dripLp.connect(dripFb);
      dripFb.connect(dripDelay);
      dripLp.connect(this.rainBusGain);

      this.initialized = true;
      this.loadFoleyClips();
    } catch {
      // Safe no-op in restricted audio environments
    }
  }

  private loadFoleyClips(): void {
    if (this.foleyLoadStarted || !this.ctx) return;
    this.foleyLoadStarted = true;
    const ctx = this.ctx;

    (Object.keys(FOLEY_PATHS) as FoleyClipKey[]).forEach((key) => {
      const url = FOLEY_PATHS[key];
      void (async () => {
        try {
          const res = await fetch(url);
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
          }
          const arrayBuf = await res.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arrayBuf);
          this.foleyBuffers.set(key, decoded);
        } catch {
          if (!this.warnedMissing.has(key)) {
            this.warnedMissing.add(key);
            console.warn(`[Fogbell Audio] Missing or unreadable audio clip: public/audio/${key}.mp3 (using muted fallback)`);
          }
        }
      })();
    });
  }

  private playBufferClip(key: FoleyClipKey, gainAmp: number, playbackRate = 1.0): boolean {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return false;
    const buf = this.foleyBuffers.get(key);
    if (!buf) return false;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.max(0.6, Math.min(1.6, playbackRate));

    const g = this.ctx.createGain();
    g.gain.value = gainAmp;
    src.connect(g);
    g.connect(this.sfxBusGain);
    src.start(this.ctx.currentTime);
    return true;
  }

  public updateAmbience(
    weather: WeatherMode,
    acoustic: AcousticEnvironment,
    music: StageMusicKind,
    isTimeStopped: boolean,
    worldDt: number
  ): void {
    if (
      !this.ctx ||
      !this.rainGain ||
      !this.rainLowpass ||
      !this.harborSurfGain ||
      !this.tenementRoomGain ||
      !this.sacredMusicGain ||
      !this.sewerDroneGain ||
      !this.abyssalRumbleGain
    ) {
      return;
    }

    const now = this.ctx.currentTime;

    // Advance slow liturgical pipe-organ chord progression during Cathedral / Sacred zones
    if ((music === 'cathedral_sacred' || music === 'reliquary_sacred') && worldDt > 0 && !isTimeStopped) {
      this.sacredChordTimer -= worldDt;
      if (this.sacredChordTimer <= 0) {
        this.sacredChordTimer = 7.5;
        this.sacredChordIdx = (this.sacredChordIdx + 1) % SACRED_CHORDS_HZ.length;
        const chord = SACRED_CHORDS_HZ[this.sacredChordIdx];
        for (let i = 0; i < this.sacredOscs.length && i < chord.length; i++) {
          this.sacredOscs[i].frequency.setTargetAtTime(chord[i], now, 0.85);
        }
      }
    }

    // Subtle occasional wooden timber creak inside Mariners' Tenement (Map 4)
    if (music === 'tenement' && worldDt > 0 && !isTimeStopped) {
      this.woodCreakTimer -= worldDt;
      if (this.woodCreakTimer <= 0) {
        this.woodCreakTimer = 6.5 + Math.random() * 8.0;
        this.playWoodCreak();
      }
    }

    if (isTimeStopped) {
      this.rainGain.gain.setTargetAtTime(0.005, now, 0.08);
      this.rainLowpass.frequency.setTargetAtTime(190, now, 0.08);
      this.harborSurfGain.gain.setTargetAtTime(0.0, now, 0.1);
      this.tenementRoomGain.gain.setTargetAtTime(0.0, now, 0.1);
      this.sacredMusicGain.gain.setTargetAtTime(0.015, now, 0.12);
      this.sewerDroneGain.gain.setTargetAtTime(0.01, now, 0.12);
      this.abyssalRumbleGain.gain.setTargetAtTime(0.01, now, 0.12);
      return;
    }

    const baseRain =
      weather === 'tempest'
        ? 0.3
        : weather === 'storm_leaves'
          ? 0.25
          : weather === 'drizzle'
            ? 0.16
            : 0.12;

    // 1. Rain Acoustics (strictly 0% in ALL windowless underground/reliquary zones!)
    if (acoustic === 'underground') {
      this.rainGain.gain.setTargetAtTime(0.0, now, 0.35);
      this.rainLowpass.frequency.setTargetAtTime(150, now, 0.35);
    } else if (acoustic === 'indoor_windowed') {
      this.rainGain.gain.setTargetAtTime(baseRain * 0.27, now, 0.35);
      this.rainLowpass.frequency.setTargetAtTime(380, now, 0.35);
    } else {
      this.rainGain.gain.setTargetAtTime(baseRain, now, 0.35);
      this.rainLowpass.frequency.setTargetAtTime(6800, now, 0.35);
    }

    // 2. Smooth Per-Zone Music & Environmental Bed Crossfades (0.55s exponential crossfade)
    const xf = 0.55;
    this.harborSurfGain.gain.setTargetAtTime(music === 'harbor_fog' ? 0.14 : 0.0, now, xf);
    this.tenementRoomGain.gain.setTargetAtTime(music === 'tenement' ? 0.065 : 0.0, now, xf);
    this.sacredMusicGain.gain.setTargetAtTime(
      music === 'cathedral_sacred' ? 0.165 : music === 'reliquary_sacred' ? 0.125 : 0.0,
      now,
      xf
    );
    if (this.sacredChoirFilter) {
      this.sacredChoirFilter.frequency.setTargetAtTime(
        music === 'reliquary_sacred' ? 460 : 650,
        now,
        xf
      );
    }
    this.sewerDroneGain.gain.setTargetAtTime(
      music === 'sewer_drips' ? 0.12 : music === 'abyssal_cavern' ? 0.08 : 0.0,
      now,
      xf
    );
    this.abyssalRumbleGain.gain.setTargetAtTime(music === 'abyssal_cavern' ? 0.13 : 0.0, now, xf);
  }

  // === REAL RECORDED FOLEY CLIPS ===

  /** Left Click Attack: `public/audio/umbrella_swish.mp3` */
  public playSlash(pitch = 1.0): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    if (this.playBufferClip('umbrella_swish', 0.92, pitch)) return;
    this.playMutedNoise(0.095, 1600 * pitch, 2.2, 0.18, 'bandpass');
  }

  /** Hold RMB + LMB Snap-Shut Heavy Thrust */
  public playSnapShutHeavyThrust(): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    this.playMutedNoise(0.032, 950, 1.4, 0.16, 'bandpass');
    if (this.playBufferClip('umbrella_swish', 1.0, 1.18)) return;
    this.playMutedNoise(0.11, 2100, 2.4, 0.2, 'bandpass');
  }

  /** SPACE Water-Shift Dodge: 100% SILENT by design (zero playback or fallback!) */
  public playWaterShift(): void {
    // Intentionally silent
  }

  /** E Time-Stop Stomp: `public/audio/cane_thump.mp3` (UNTOUCHED single solid heavy knock/thump) */
  public playTimeStopTap(): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    if (this.playBufferClip('cane_thump', 1.0, 1.0)) return;
    this.playMutedNoise(0.09, 175, 0.8, 0.35, 'lowpass');
  }

  // === SUBTLE AMBIENT & INTERACTION FOLEY ===

  public playFootstep(mat: GroundMaterial, intensity = 1.0): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    const lpFreq = mat === 'wood' ? 210 : mat === 'cobble' ? 290 : 250;
    this.playMutedNoise(0.042, lpFreq, 0.9, 0.16 * intensity, 'lowpass');
    if (mat === 'cobble') {
      this.playMutedNoise(0.055, 2200, 1.4, 0.065 * intensity, 'bandpass');
    }
  }

  public playJump(wet: boolean): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    this.playMutedNoise(0.08, wet ? 1550 : 620, 1.1, 0.12, 'bandpass');
  }

  public playUmbrellaOpen(): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    this.playMutedNoise(0.14, 920, 0.9, 0.16, 'bandpass');
  }

  public playUmbrellaClose(): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    this.playMutedNoise(0.09, 1250, 1.1, 0.12, 'bandpass');
  }

  public playSkiffLaunch(): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    this.playUmbrellaOpen();
    this.playMutedNoise(0.18, 1300, 1.2, 0.14, 'bandpass');
  }

  public playGuardBlock(): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    if (this.playBufferClip('cane_thump', 0.58, 1.32)) {
      this.playMutedNoise(0.07, 1700, 1.4, 0.16, 'bandpass');
      return;
    }
    this.playMutedNoise(0.08, 280, 1.0, 0.26, 'lowpass');
  }

  public playHurt(): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    this.playMutedNoise(0.12, 220, 0.9, 0.34, 'lowpass');
    this.playMutedNoise(0.075, 2600, 2.0, 0.14, 'bandpass');
  }

  public playTimeStopResume(hasDetonations: boolean): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    if (hasDetonations) {
      this.playSlash(1.22);
    } else {
      this.playMutedNoise(0.12, 520, 1.0, 0.12, 'lowpass');
    }
  }

  public playAqueousPhantom(): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    this.playMutedNoise(0.22, 920, 1.3, 0.12, 'bandpass');
  }

  /** Subtle warm lantern/candelabra/sconce ignition whoosh + delicate liturgical resonance */
  public playCheckpointIgnite(): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    // Soft flame whoosh
    this.playMutedNoise(0.24, 640, 1.1, 0.18, 'bandpass');
    // Gentle warm golden fifth shimmer (D4 + A4)
    for (const [freq, amp] of [[293.66, 0.08], [440.0, 0.055]]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.95);
      osc.connect(g);
      g.connect(this.sfxBusGain);
      osc.start(now);
      osc.stop(now + 1.0);
    }
  }

  public playDoorTransition(isHatch: boolean): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    this.playMutedNoise(isHatch ? 0.18 : 0.22, isHatch ? 480 : 260, 1.1, 0.22, 'lowpass');
  }

  /** Realistic echoing subterranean cavern water droplet (AUDIO ONLY — zero coded falling streaks!) */
  public playUndergroundDrip(): void {
    if (!this.ctx || !this.cavernEchoInput || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const startFreq = 920 + Math.random() * 580;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 1.95, now + 0.048);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.095, now + 0.007);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.075);

    osc.connect(g);
    g.connect(this.cavernEchoInput);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  /** Quiet old timber creak inside Mariners' Tenement (Map 4) */
  private playWoodCreak(): void {
    if (!this.ctx || !this.rainBusGain || this.settings.muted) return;
    this.playMutedNoise(0.28, 310 + Math.random() * 140, 5.5, 0.045, 'bandpass', this.rainBusGain);
  }

  /** Faint distant bronze fogbell pulse inside Rusted Bell Tower (Map 8) */
  public playDistantFogbell(): void {
    if (!this.ctx || !this.rainBusGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    for (const [freq, amp, dur] of [[146.83, 0.06, 2.8], [293.66, 0.032, 1.9], [349.23, 0.018, 1.4]]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0006, now + dur);
      osc.connect(g);
      g.connect(this.rainBusGain);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    }
  }

  /** Crisp high-frequency crystalline glint ("SHING!") signaling the brief Heavy-Attack Issen (`一闪`) white-flash frame */
  public playIssenTellGlint(): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    for (const [f0, f1, amp, dur] of [
      [2850, 4200, 0.14, 0.17],
      [4280, 5600, 0.085, 0.14],
    ]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, now + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(g);
      g.connect(this.sfxBusGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }
    this.playMutedNoise(0.09, 3800, 3.2, 0.11, 'bandpass');
  }

  /** Dramatic Onimusha-style Issen (`一闪`) counter-shatter impact + steel ring + sub-bass punch */
  public playIssenCounter(): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    // Deep kinetic impact punch
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(165, now);
    sub.frequency.exponentialRampToValueAtTime(38, now + 0.24);
    const subG = this.ctx.createGain();
    subG.gain.setValueAtTime(0.36, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    sub.connect(subG);
    subG.connect(this.sfxBusGain);
    sub.start(now);
    sub.stop(now + 0.3);

    // Razor-sharp harmonic steel flash ring
    for (const [freq, amp, dur] of [
      [1760, 0.16, 0.42],
      [2637, 0.12, 0.36],
      [3520, 0.08, 0.28],
    ]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.94, now + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(g);
      g.connect(this.sfxBusGain);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    }
    // High-pressure water-blade shatter spray
    this.playMutedNoise(0.22, 2600, 1.4, 0.24, 'bandpass');
  }

  /** Pressurized compressed-water assassin knife slash */
  public playWaterKnifeSlash(heavy: boolean): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    this.playMutedNoise(heavy ? 0.19 : 0.11, heavy ? 1450 : 2250, heavy ? 1.5 : 2.4, heavy ? 0.24 : 0.15, 'bandpass');
    if (heavy) {
      this.playMutedNoise(0.16, 380, 1.1, 0.2, 'lowpass');
    }
  }

  /** Tactile enemy impact confirm */
  public playEnemyHit(critical: boolean): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(critical ? 210 : 155, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.11);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(critical ? 0.28 : 0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.sfxBusGain);
    osc.start(now);
    osc.stop(now + 0.13);
    this.playMutedNoise(0.09, critical ? 1900 : 1200, 1.4, critical ? 0.2 : 0.13, 'bandpass');
  }

  /** Water-assassin dissolution burst on defeat */
  public playEnemyDefeat(): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    this.playMutedNoise(0.55, 860, 1.1, 0.26, 'bandpass');
    this.playMutedNoise(0.42, 240, 1.0, 0.24, 'lowpass');
  }

  private playMutedNoise(
    duration: number,
    freq: number,
    q: number,
    gainAmp: number,
    type: BiquadFilterType,
    destination?: GainNode
  ): void {
    if (!this.ctx || !this.pinkNoiseBuffer) return;
    const dest = destination ?? this.sfxBusGain;
    if (!dest) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainAmp, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(now, Math.random() * 1.1, duration + 0.02);
  }
}
