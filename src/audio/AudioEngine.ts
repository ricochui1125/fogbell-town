import { AcousticEnvironment, GroundMaterial, SoundSettings, WeatherMode } from '../types/game';

type FoleyClipKey = 'dodge_splash' | 'cane_thump' | 'umbrella_swish';

const FOLEY_PATHS: Record<FoleyClipKey, string> = {
  dodge_splash: './audio/dodge_splash.mp3',
  cane_thump: './audio/cane_thump.mp3',
  umbrella_swish: './audio/umbrella_swish.mp3',
};

/**
 * Real Recorded Foley AudioBuffer Engine + 3-Tier Rain Acoustics:
 * - Loads real audio clips via `fetch` + `AudioContext.decodeAudioData`:
 *     * `public/audio/dodge_splash.mp3`   — SPACE Water-Shift Dodge (real shallow-puddle splash)
 *     * `public/audio/cane_thump.mp3`     — E Time-Stop Stomp (UNTOUCHED single solid heavy knock)
 *     * `public/audio/umbrella_swish.mp3` — Left Click Attack (fast stick/racket air swish)
 * - Safe try/catch loader: if any file is absent, logs a single console warning naming the expected
 *   file and falls back strictly to a very short muted broadband splash/thump (ZERO sci-fi oscillator sweeps!)
 * - Preserves 3-tier Web Audio rain ambience (full outdoors, low-pass muffled inside windowed
 *   interiors such as Cathedral Nave, and 0% rain + subtle water drips underground)
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rainBusGain: GainNode | null = null;
  private sfxBusGain: GainNode | null = null;

  private rainGain: GainNode | null = null;
  private rainBandFilter: BiquadFilterNode | null = null;
  private rainLowpass: BiquadFilterNode | null = null;
  private undergroundToneGain: GainNode | null = null;

  private pinkNoiseBuffer: AudioBuffer | null = null;
  private readonly foleyBuffers = new Map<FoleyClipKey, AudioBuffer>();
  private readonly warnedMissing = new Set<FoleyClipKey>();
  private foleyLoadStarted = false;
  private initialized = false;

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

      // Shared 2-second soft pink noise buffer for rain ambience & minimal muted fallbacks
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

      // Rainstorm ambience bed routed through bandpass + dynamic indoor lowpass BiquadFilterNode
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

      // Subtle low-passed underground room tone (strictly muted outdoors; active in windowless underground lab)
      const roomSrc = this.ctx.createBufferSource();
      roomSrc.buffer = this.pinkNoiseBuffer;
      roomSrc.loop = true;
      const roomLp = this.ctx.createBiquadFilter();
      roomLp.type = 'lowpass';
      roomLp.frequency.value = 135;
      this.undergroundToneGain = this.ctx.createGain();
      this.undergroundToneGain.gain.value = 0.0;
      roomSrc.connect(roomLp);
      roomLp.connect(this.undergroundToneGain);
      this.undergroundToneGain.connect(this.rainBusGain);
      roomSrc.start();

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
    isTimeStopped: boolean
  ): void {
    if (!this.ctx || !this.rainGain || !this.rainLowpass || !this.undergroundToneGain) return;
    const now = this.ctx.currentTime;

    const baseRain =
      weather === 'tempest'
        ? 0.3
        : weather === 'storm_leaves'
          ? 0.25
          : weather === 'drizzle'
            ? 0.16
            : 0.1;

    if (isTimeStopped) {
      this.rainGain.gain.setTargetAtTime(0.006, now, 0.08);
      this.rainLowpass.frequency.setTargetAtTime(190, now, 0.08);
      this.undergroundToneGain.gain.setTargetAtTime(0.012, now, 0.12);
      return;
    }

    if (acoustic === 'underground') {
      this.rainGain.gain.setTargetAtTime(0.0, now, 0.22);
      this.rainLowpass.frequency.setTargetAtTime(160, now, 0.22);
      this.undergroundToneGain.gain.setTargetAtTime(0.11, now, 0.32);
    } else if (acoustic === 'indoor_windowed') {
      // Muffled low-pass indoor rain acoustics inside Cathedral Nave & Tenements
      this.rainGain.gain.setTargetAtTime(baseRain * 0.28, now, 0.22);
      this.rainLowpass.frequency.setTargetAtTime(380, now, 0.22);
      this.undergroundToneGain.gain.setTargetAtTime(0.02, now, 0.3);
    } else {
      this.rainGain.gain.setTargetAtTime(baseRain, now, 0.2);
      this.rainLowpass.frequency.setTargetAtTime(6800, now, 0.2);
      this.undergroundToneGain.gain.setTargetAtTime(0.0, now, 0.25);
    }
  }

  // === REAL RECORDED FOLEY CLIPS (WITH MINIMAL MUTED NOISE FALLBACKS — ZERO OSCILLATOR SWEEPS!) ===

  /** Left Click Attack: `public/audio/umbrella_swish.mp3` */
  public playSlash(pitch = 1.0): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    if (this.playBufferClip('umbrella_swish', 0.92, pitch)) return;
    // Minimal muted air-noise fallback only if clip is absent
    this.playMutedNoise(0.095, 1600 * pitch, 2.2, 0.18, 'bandpass');
  }

  /** Hold RMB + LMB Snap-Shut Heavy Thrust: sharper playback of `umbrella_swish.mp3` + muted cloth snap */
  public playSnapShutHeavyThrust(): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    this.playMutedNoise(0.032, 950, 1.4, 0.16, 'bandpass');
    if (this.playBufferClip('umbrella_swish', 1.0, 1.18)) return;
    this.playMutedNoise(0.11, 2100, 2.4, 0.2, 'bandpass');
  }

  /** SPACE Water-Shift Dodge: `public/audio/dodge_splash.mp3` */
  public playWaterShift(): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    if (this.playBufferClip('dodge_splash', 0.96, 0.96 + Math.random() * 0.08)) return;
    // Very short muted broadband splash fallback only if clip is absent (ZERO oscillator chirps!)
    this.playMutedNoise(0.16, 1500, 0.95, 0.18, 'bandpass');
  }

  /** E Time-Stop Stomp: `public/audio/cane_thump.mp3` (one single solid heavy knock/thump) */
  public playTimeStopTap(): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    if (this.playBufferClip('cane_thump', 1.0, 1.0)) return;
    // Minimal muted low-pass thump fallback only if clip is absent
    this.playMutedNoise(0.09, 175, 0.8, 0.35, 'lowpass');
  }

  // === SUBTLE NATURAL AMBIENT / INTERACTION FOLEY (NO SCI-FI OSCILLATORS!) ===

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
    if (this.playBufferClip('dodge_splash', 0.52, 0.78)) return;
    this.playMutedNoise(0.22, 920, 1.3, 0.14, 'bandpass');
  }

  public playDoorTransition(isHatch: boolean): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    this.playMutedNoise(isHatch ? 0.18 : 0.22, isHatch ? 480 : 260, 1.1, 0.22, 'lowpass');
  }

  public playUndergroundDrip(): void {
    if (!this.ctx || !this.rainBusGain || this.settings.muted) return;
    this.playMutedNoise(0.032, 2100 + Math.random() * 900, 4.5, 0.09, 'bandpass', this.rainBusGain);
  }

  public playDistantFogbell(): void {
    if (!this.ctx || !this.rainBusGain || this.settings.muted) return;
    this.playMutedNoise(0.85, 210, 6.0, 0.08, 'bandpass', this.rainBusGain);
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
