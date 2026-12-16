import { AcousticEnvironment, GroundMaterial, WeatherMode } from '../types/game';

/**
 * Procedural Web Audio Gothic Soundscape & Dynamic Acoustic Engine:
 * - Outdoor: Full-spectrum diagonal storm rain ambience
 * - Indoors with Windows: Muffled low-pass filtered rain (BiquadFilterNode ~380Hz + reduced gain)
 * - Underground / Windowless: 0% rain audio (completely silent rain), replaced by subtle cavernous room tone & echoing water drips
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private rainBandFilter: BiquadFilterNode | null = null;
  private rainLowpass: BiquadFilterNode | null = null;
  private undergroundToneGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private initialized = false;
  public muted = false;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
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
      this.masterGain.gain.value = this.muted ? 0 : 0.44;
      this.masterGain.connect(this.ctx.destination);

      // Shared 2-second pink-tinted noise buffer
      const sr = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, sr * 2, sr);
      const data = this.noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.18) * 0.55;
      }

      // Rainstorm bed routed through bandpass + dynamic indoor/outdoor lowpass BiquadFilterNode!
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = this.noiseBuffer;
      rainSrc.loop = true;

      this.rainBandFilter = this.ctx.createBiquadFilter();
      this.rainBandFilter.type = 'bandpass';
      this.rainBandFilter.frequency.value = 1550;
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
      this.rainGain.connect(this.masterGain);
      rainSrc.start();

      // Subtle subterranean cavernous room-tone drone (only audible in windowless underground zones!)
      const droneOsc = this.ctx.createOscillator();
      droneOsc.type = 'sine';
      droneOsc.frequency.value = 54;
      const droneFilter = this.ctx.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.frequency.value = 110;
      this.undergroundToneGain = this.ctx.createGain();
      this.undergroundToneGain.gain.value = 0.0;
      droneOsc.connect(droneFilter);
      droneFilter.connect(this.undergroundToneGain);
      this.undergroundToneGain.connect(this.masterGain);
      droneOsc.start();

      this.initialized = true;
    } catch {
      // No-op in restricted audio environments
    }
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
      this.rainGain.gain.setTargetAtTime(0.015, now, 0.12);
      this.rainLowpass.frequency.setTargetAtTime(220, now, 0.12);
      this.undergroundToneGain.gain.setTargetAtTime(0.02, now, 0.15);
      return;
    }

    if (acoustic === 'underground') {
      // Windowless Underground: 0% rain audio — completely silent rain + subtle subterranean room tone!
      this.rainGain.gain.setTargetAtTime(0.0, now, 0.22);
      this.rainLowpass.frequency.setTargetAtTime(160, now, 0.22);
      this.undergroundToneGain.gain.setTargetAtTime(0.085, now, 0.35);
    } else if (acoustic === 'indoor_windowed') {
      // Indoors with Windows: quiet, muffled indoor rain via BiquadFilterNode low-pass!
      this.rainGain.gain.setTargetAtTime(baseRain * 0.28, now, 0.22);
      this.rainLowpass.frequency.setTargetAtTime(390, now, 0.22);
      this.undergroundToneGain.gain.setTargetAtTime(0.02, now, 0.3);
    } else {
      // Outdoors: full crisp diagonal rainstorm ambience
      this.rainGain.gain.setTargetAtTime(baseRain, now, 0.2);
      this.rainLowpass.frequency.setTargetAtTime(6800, now, 0.2);
      this.undergroundToneGain.gain.setTargetAtTime(0.0, now, 0.25);
    }
  }

  public playUndergroundDrip(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const baseFreq = 980 + Math.random() * 680;
    // Primary cavernous water drip plink + faint echo
    for (const [delay, amp] of [[0, 0.085], [0.22, 0.032], [0.46, 0.012]]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, now + delay);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.48, now + delay + 0.065);
      g.gain.setValueAtTime(amp, now + delay);
      g.gain.exponentialRampToValueAtTime(0.0008, now + delay + 0.14);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + delay);
      osc.stop(now + delay + 0.15);
    }
  }

  public playDoorTransition(isHatch: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (isHatch) {
      // Heavy iron lab hatch clank
      this.playNoiseBurst(0.24, 620, 1.8, 0.22);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.26);
      g.gain.setValueAtTime(0.2, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.3);
    } else {
      // Heavy Gothic oak door creak & solemn latch click
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(118, now);
      osc.frequency.linearRampToValueAtTime(165, now + 0.28);
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 420;
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(f);
      f.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.35);
    }
  }

  public playFootstep(mat: GroundMaterial, intensity = 1.0): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = mat === 'wood' ? 135 : mat === 'marble' ? 280 : mat === 'bridge' ? 230 : 195;
    osc.frequency.setValueAtTime(baseFreq * (0.92 + Math.random() * 0.16), now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.055);
    g.gain.setValueAtTime(0.11 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.065);

    if (mat === 'puddle' || mat === 'stone') {
      this.playNoiseBurst(0.085, 2200, 1.4, 0.09 * intensity);
    }
  }

  public playJump(wet: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.playNoiseBurst(0.14, wet ? 1750 : 900, 1.1, 0.14);
  }

  public playUmbrellaOpen(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playNoiseBurst(0.18, 950, 0.9, 0.18);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.22);
    g.gain.setValueAtTime(0.001, now);
    g.gain.setValueAtTime(0.14, now + 0.16);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now + 0.15);
    osc.stop(now + 0.24);
  }

  public playUmbrellaClose(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.playNoiseBurst(0.11, 1300, 1.2, 0.12);
  }

  public playSlash(pitch = 1.0): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playNoiseBurst(0.2, 1950 * pitch, 1.3, 0.24);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1480 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(740 * pitch, now + 0.18);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public playSnapShutHeavyThrust(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const snap = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    snap.type = 'square';
    snap.frequency.setValueAtTime(1650, now);
    snap.frequency.exponentialRampToValueAtTime(220, now + 0.04);
    sg.gain.setValueAtTime(0.16, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    snap.connect(sg);
    sg.connect(this.masterGain);
    snap.start(now);
    snap.stop(now + 0.05);

    this.playNoiseBurst(0.28, 2500, 1.1, 0.3);
    const ring = this.ctx.createOscillator();
    const rg = this.ctx.createGain();
    ring.type = 'triangle';
    ring.frequency.setValueAtTime(920, now + 0.02);
    ring.frequency.exponentialRampToValueAtTime(320, now + 0.28);
    rg.gain.setValueAtTime(0.16, now + 0.02);
    rg.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    ring.connect(rg);
    rg.connect(this.masterGain);
    ring.start(now + 0.02);
    ring.stop(now + 0.32);
  }

  public playWaterShift(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.playNoiseBurst(0.3, 1380, 1.8, 0.28);
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.26);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.29);
  }

  public playSkiffLaunch(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.playUmbrellaOpen();
    this.playNoiseBurst(0.42, 1600, 1.2, 0.24);
  }

  public playTimeStopTap(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const bellFreqs = [880, 1320, 440, 110];
    bellFreqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx === 3 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      if (idx === 3) osc.frequency.exponentialRampToValueAtTime(46, now + 0.65);
      g.gain.setValueAtTime(idx === 3 ? 0.32 : 0.14 / (idx + 1), now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (idx === 3 ? 0.85 : 1.15));
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.2);
    });
  }

  public playTimeStopResume(hasDetonations: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(hasDetonations ? 1420 : 660, now + 0.22);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.34);

    if (hasDetonations) {
      this.playNoiseBurst(0.32, 3200, 1.4, 0.34);
    }
  }

  public playAqueousPhantom(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playNoiseBurst(0.45, 950, 2.2, 0.24);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.48);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.52);
  }

  public playDistantFogbell(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (const [f, amp] of [
      [196, 0.14],
      [392, 0.06],
      [587, 0.03],
    ]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(amp, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 3.2);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 3.25);
    }
  }

  private playNoiseBurst(duration: number, freq: number, q: number, gainAmp: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainAmp, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 1.1, duration + 0.02);
  }
}
