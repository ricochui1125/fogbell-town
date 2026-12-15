import { GroundMaterial, WeatherMode } from '../types/game';

/**
 * Zero-dependency Web Audio procedural Gothic sound engine for Fogbell Town.
 * Synthesizes layered rain ambience, distant fogbell resonance, wet cobblestone footsteps,
 * mechanical umbrella open/snap-shut clicks, silver rapier slashes, aqueous surges, and Time Stop chimes.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private initialized = false;
  public muted = false;
  private timeStopMuffled = false;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);

      // Shared 2-second pink-tinted noise buffer for rain, water splashes, and wind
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

      // Continuous rainstorm bed
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = this.noiseBuffer;
      rainSrc.loop = true;

      this.rainFilter = this.ctx.createBiquadFilter();
      this.rainFilter.type = 'bandpass';
      this.rainFilter.frequency.value = 1450;
      this.rainFilter.Q.value = 0.65;

      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0.24;

      rainSrc.connect(this.rainFilter);
      this.rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.masterGain);
      rainSrc.start();

      this.initialized = true;
    } catch {
      // Gracefully no-op in restricted audio environments
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  public updateAmbience(weather: WeatherMode, isTimeStopped: boolean): void {
    if (!this.ctx || !this.rainGain || !this.rainFilter) return;
    const now = this.ctx.currentTime;

    const weatherLevel =
      weather === 'storm_leaves' ? 0.26 : weather === 'drizzle' ? 0.16 : 0.07;

    if (isTimeStopped !== this.timeStopMuffled) {
      this.timeStopMuffled = isTimeStopped;
    }

    const targetGain = isTimeStopped ? 0.025 : weatherLevel;
    const targetFreq = isTimeStopped ? 260 : weather === 'storm_leaves' ? 1650 : 1150;
    this.rainGain.gain.setTargetAtTime(targetGain, now, 0.12);
    this.rainFilter.frequency.setTargetAtTime(targetFreq, now, 0.12);
  }

  public playFootstep(mat: GroundMaterial, intensity = 1.0): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Crisp boot heel click
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = mat === 'wood' ? 140 : mat === 'bridge' ? 230 : 195;
    osc.frequency.setValueAtTime(baseFreq * (0.92 + Math.random() * 0.16), now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.055);
    g.gain.setValueAtTime(0.11 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.065);

    // Shallow water splash hiss on wet cobblestones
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
    // Silk canopy whoosh + crisp brass catch click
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
    // Water-and-air sweep whoosh
    this.playNoiseBurst(0.2, 1950 * pitch, 1.3, 0.24);

    // Concealed silver rapier harmonic ring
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
    // Crisp mechanical umbrella SNAP click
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

    // Piercing silver lance burst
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
    this.playNoiseBurst(0.26, 1250, 2.2, 0.28);
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.24);
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playSkiffLaunch(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.playUmbrellaOpen();
    this.playNoiseBurst(0.52, 1600, 1.2, 0.26);
  }

  public playTimeStopTap(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Crisp cane-tip cobblestone tap + resonant deep bronze chime + sub-bass time-freeze drop!
    const bellFreqs = [880, 1320, 440, 110];
    bellFreqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx === 3 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      if (idx === 3) {
        osc.frequency.exponentialRampToValueAtTime(46, now + 0.65);
      }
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
    this.playNoiseBurst(0.45, 900, 2.4, 0.26);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.48);
    g.gain.setValueAtTime(0.16, now);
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
