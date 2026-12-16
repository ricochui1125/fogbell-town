import { AcousticEnvironment, GroundMaterial, SoundSettings, WeatherMode } from '../types/game';

/**
 * Procedural Web Audio Gothic Soundscape & Dynamic Acoustic Engine:
 * - Separate Master / Rain & Ambience / Combat & SFX gain buses driven by Settings
 * - 3-Tier Rain Acoustics: outdoor full storm, indoor_windowed low-pass muffled rain, underground 0% rain + echoing drips
 * - Fast Stick / Badminton-Racket Whip Attack SFX (`Left Click`):
 *     ~105ms high-Q bandpass noise sweep (350Hz -> 2600Hz -> 850Hz), crisp aerodynamic swish with zero dull thud/sword clang
 * - Authoritative Heavy Ground-Stomp + Clockwork Chime (`E` Time Stop):
 *     High-presence low-end stone/wood THUD + deep resonant bronze harmonic clockwork lock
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
  private whiteNoiseBuffer: AudioBuffer | null = null;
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
    this.masterGain.gain.setTargetAtTime(s.muted ? 0 : s.master * 0.65, now, 0.04);
    this.rainBusGain.gain.setTargetAtTime(s.rain, now, 0.05);
    this.sfxBusGain.gain.setTargetAtTime(s.sfx, now, 0.04);
  }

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
      this.masterGain.gain.value = this.settings.muted ? 0 : this.settings.master * 0.65;
      this.masterGain.connect(this.ctx.destination);

      this.rainBusGain = this.ctx.createGain();
      this.rainBusGain.gain.value = this.settings.rain;
      this.rainBusGain.connect(this.masterGain);

      this.sfxBusGain = this.ctx.createGain();
      this.sfxBusGain.gain.value = this.settings.sfx;
      this.sfxBusGain.connect(this.masterGain);

      // Shared 2-second pink & crisp white noise buffers
      const sr = this.ctx.sampleRate;
      this.pinkNoiseBuffer = this.ctx.createBuffer(1, sr * 2, sr);
      this.whiteNoiseBuffer = this.ctx.createBuffer(1, sr * 2, sr);
      const pData = this.pinkNoiseBuffer.getChannelData(0);
      const wData = this.whiteNoiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < pData.length; i++) {
        const white = Math.random() * 2 - 1;
        wData[i] = white;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        pData[i] = (b0 + b1 + b2 + white * 0.18) * 0.55;
      }

      // Rainstorm bed routed through bandpass + dynamic indoor/outdoor lowpass BiquadFilterNode
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = this.pinkNoiseBuffer;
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
      this.rainGain.connect(this.rainBusGain);
      rainSrc.start();

      // Subtle subterranean cavernous room-tone drone (windowless underground lab only!)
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
      this.undergroundToneGain.connect(this.rainBusGain);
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
      this.rainGain.gain.setTargetAtTime(0.008, now, 0.08);
      this.rainLowpass.frequency.setTargetAtTime(190, now, 0.08);
      this.undergroundToneGain.gain.setTargetAtTime(0.015, now, 0.12);
      return;
    }

    if (acoustic === 'underground') {
      this.rainGain.gain.setTargetAtTime(0.0, now, 0.22);
      this.rainLowpass.frequency.setTargetAtTime(160, now, 0.22);
      this.undergroundToneGain.gain.setTargetAtTime(0.09, now, 0.32);
    } else if (acoustic === 'indoor_windowed') {
      this.rainGain.gain.setTargetAtTime(baseRain * 0.28, now, 0.22);
      this.rainLowpass.frequency.setTargetAtTime(390, now, 0.22);
      this.undergroundToneGain.gain.setTargetAtTime(0.02, now, 0.3);
    } else {
      this.rainGain.gain.setTargetAtTime(baseRain, now, 0.2);
      this.rainLowpass.frequency.setTargetAtTime(6800, now, 0.2);
      this.undergroundToneGain.gain.setTargetAtTime(0.0, now, 0.25);
    }
  }

  public playUndergroundDrip(): void {
    if (!this.ctx || !this.rainBusGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const baseFreq = 980 + Math.random() * 680;
    for (const [delay, amp] of [[0, 0.1], [0.22, 0.036], [0.46, 0.014]]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, now + delay);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.48, now + delay + 0.065);
      g.gain.setValueAtTime(amp, now + delay);
      g.gain.exponentialRampToValueAtTime(0.0008, now + delay + 0.14);
      osc.connect(g);
      g.connect(this.rainBusGain);
      osc.start(now + delay);
      osc.stop(now + delay + 0.15);
    }
  }

  public playDoorTransition(isHatch: boolean): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    if (isHatch) {
      this.playNoiseBurst(0.24, 620, 1.8, 0.26);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.26);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(g);
      g.connect(this.sfxBusGain);
      osc.start(now);
      osc.stop(now + 0.3);
    } else {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(118, now);
      osc.frequency.linearRampToValueAtTime(165, now + 0.28);
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 420;
      g.gain.setValueAtTime(0.1, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(f);
      f.connect(g);
      g.connect(this.sfxBusGain);
      osc.start(now);
      osc.stop(now + 0.35);
    }
  }

  public playFootstep(mat: GroundMaterial, intensity = 1.0): void {
    if (!this.ctx || !this.sfxBusGain || !this.pinkNoiseBuffer || this.settings.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = mat === 'wood' ? 135 : mat === 'marble' ? 280 : mat === 'cobble' ? 205 : 185;
    osc.frequency.setValueAtTime(baseFreq * (0.92 + Math.random() * 0.16), now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.055);
    g.gain.setValueAtTime(0.11 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    g.connect(this.sfxBusGain);
    osc.start(now);
    osc.stop(now + 0.065);

    if (mat === 'cobble') {
      this.playNoiseBurst(0.08, 2200, 1.4, 0.08 * intensity);
    }
  }

  public playJump(wet: boolean): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    this.playNoiseBurst(0.13, wet ? 1750 : 900, 1.1, 0.14);
  }

  public playUmbrellaOpen(): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    this.playNoiseBurst(0.18, 950, 0.9, 0.2);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.22);
    g.gain.setValueAtTime(0.001, now);
    g.gain.setValueAtTime(0.14, now + 0.16);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    osc.connect(g);
    g.connect(this.sfxBusGain);
    osc.start(now + 0.15);
    osc.stop(now + 0.24);
  }

  public playUmbrellaClose(): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    this.playNoiseBurst(0.11, 1300, 1.2, 0.13);
  }

  /**
   * REQUIREMENT #5: Fast Stick / Badminton-Racket Aerodynamic Whip SFX (`Left Click`):
   * - ~105ms burst of crisp white/pink noise routed through a high-Q bandpass BiquadFilterNode
   * - Rapid frequency sweep: 350Hz -> 2600Hz -> 850Hz with tight snappy envelope
   * - ZERO dull low-end thuds or heavy sword clangs!
   */
  public playSlash(pitch = 1.0): void {
    if (!this.ctx || !this.sfxBusGain || !this.whiteNoiseBuffer || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const dur = 0.106; // ~105ms crisp racket/stick whip!

    // Primary high-Q aerodynamic shaft-whip bandpass sweep (350Hz -> 2600Hz -> 850Hz)
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 320; // strictly remove any dull low-end mud!

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 4.8;
    bp.frequency.setValueAtTime(350 * pitch, now);
    bp.frequency.exponentialRampToValueAtTime(2600 * pitch, now + 0.042);
    bp.frequency.exponentialRampToValueAtTime(850 * pitch, now + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.58, now + 0.028);
    g.gain.exponentialRampToValueAtTime(0.18, now + 0.068);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.008);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBusGain);
    src.start(now, Math.random() * 1.2, dur + 0.02);

    // Subtle secondary high-velocity air-cut swish harmonic (badminton string/frame crispness!)
    const airSrc = this.ctx.createBufferSource();
    airSrc.buffer = this.whiteNoiseBuffer;
    const airBp = this.ctx.createBiquadFilter();
    airBp.type = 'bandpass';
    airBp.Q.value = 6.2;
    airBp.frequency.setValueAtTime(900 * pitch, now + 0.008);
    airBp.frequency.exponentialRampToValueAtTime(3800 * pitch, now + 0.048);
    airBp.frequency.exponentialRampToValueAtTime(1400 * pitch, now + dur);

    const ag = this.ctx.createGain();
    ag.gain.setValueAtTime(0.001, now);
    ag.gain.linearRampToValueAtTime(0.24, now + 0.036);
    ag.gain.exponentialRampToValueAtTime(0.001, now + dur);

    airSrc.connect(airBp);
    airBp.connect(ag);
    ag.connect(this.sfxBusGain);
    airSrc.start(now, Math.random() * 1.2, dur + 0.015);
  }

  public playSnapShutHeavyThrust(): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    // Crisp mechanical umbrella snap-shut click
    const snap = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    snap.type = 'square';
    snap.frequency.setValueAtTime(1780, now);
    snap.frequency.exponentialRampToValueAtTime(280, now + 0.036);
    sg.gain.setValueAtTime(0.16, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
    snap.connect(sg);
    sg.connect(this.sfxBusGain);
    snap.start(now);
    snap.stop(now + 0.045);

    // Followed immediately by a sharper, higher-velocity aerodynamic piercing whip!
    this.playSlash(1.18);
  }

  /**
   * REQUIREMENT #6: Realistic Liquid Water Splash & Droplet Dispersion SFX (`SPACE` Water-Shift Dodge)!
   */
  public playWaterShift(): void {
    if (!this.ctx || !this.sfxBusGain || !this.whiteNoiseBuffer || this.settings.muted) return;
    const now = this.ctx.currentTime;

    // 1. Broadband liquid splash surge (bandpass sweeping 600Hz -> 2300Hz -> 900Hz)
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(620, now);
    bp.frequency.exponentialRampToValueAtTime(2350, now + 0.085);
    bp.frequency.exponentialRampToValueAtTime(860, now + 0.3);

    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.001, now);
    sg.gain.linearRampToValueAtTime(0.38, now + 0.025);
    sg.gain.exponentialRampToValueAtTime(0.16, now + 0.14);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    src.connect(bp);
    bp.connect(sg);
    sg.connect(this.sfxBusGain);
    src.start(now, Math.random() * 1.0, 0.34);

    // 2. Staggered resonant liquid bubble & water droplet pitch-up sweeps!
    const droplets: [number, number, number, number][] = [
      [0.015, 420, 1180, 0.13],
      [0.055, 680, 1620, 0.11],
      [0.095, 540, 1400, 0.10],
      [0.145, 820, 1950, 0.085],
      [0.195, 610, 1520, 0.07],
    ];
    for (const [delay, f0, f1, amp] of droplets) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0 * (0.94 + Math.random() * 0.12), now + delay);
      osc.frequency.exponentialRampToValueAtTime(f1 * (0.94 + Math.random() * 0.12), now + delay + 0.068);
      g.gain.setValueAtTime(0.001, now + delay);
      g.gain.linearRampToValueAtTime(amp, now + delay + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, now + delay + 0.085);
      osc.connect(g);
      g.connect(this.sfxBusGain);
      osc.start(now + delay);
      osc.stop(now + delay + 0.095);
    }
  }

  public playSkiffLaunch(): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    this.playUmbrellaOpen();
    this.playNoiseBurst(0.34, 1750, 1.4, 0.2);
  }

  /**
   * REQUIREMENT #6: Authoritative Metallic Umbrella-Tip Ferrule Strike on Stone/Wood Floor + Clockwork Resonance (`E`)!
   */
  public playTimeStopTap(): void {
    if (!this.ctx || !this.sfxBusGain || !this.pinkNoiseBuffer || this.settings.muted) return;
    const now = this.ctx.currentTime;

    // 1. Sharp high-frequency metallic umbrella ferrule click/ring striking stone/wood floor!
    const metalFreqs: [number, number, number][] = [
      [3180, 0.32, 0.14],
      [4820, 0.22, 0.095],
      [2120, 0.28, 0.18],
    ];
    for (const [f, amp, decay] of metalFreqs) {
      const m = this.ctx.createOscillator();
      const mg = this.ctx.createGain();
      m.type = 'triangle';
      m.frequency.setValueAtTime(f, now);
      m.frequency.exponentialRampToValueAtTime(f * 0.92, now + decay);
      mg.gain.setValueAtTime(amp, now);
      mg.gain.exponentialRampToValueAtTime(0.0008, now + decay);
      m.connect(mg);
      mg.connect(this.sfxBusGain);
      m.start(now);
      m.stop(now + decay + 0.02);
    }
    this.playNoiseBurst(0.055, 2900, 2.8, 0.48);

    // 2. Deep authoritative stone/wood floor THUD!
    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(148, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.42);
    subG.gain.setValueAtTime(0.88, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    sub.connect(subG);
    subG.connect(this.sfxBusGain);
    sub.start(now);
    sub.stop(now + 0.55);

    const knock = this.ctx.createOscillator();
    const knockG = this.ctx.createGain();
    knock.type = 'triangle';
    knock.frequency.setValueAtTime(255, now);
    knock.frequency.exponentialRampToValueAtTime(66, now + 0.14);
    knockG.gain.setValueAtTime(0.64, now);
    knockG.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    knock.connect(knockG);
    knockG.connect(this.sfxBusGain);
    knock.start(now);
    knock.stop(now + 0.2);

    this.playNoiseBurst(0.15, 340, 1.4, 0.62);

    // 3. Subtle deep Victorian clockwork resonance chime
    const bellFreqs: [number, number, number][] = [
      [110, 0.38, 1.45],
      [220, 0.30, 1.3],
      [440, 0.22, 1.15],
      [659.25, 0.15, 1.0],
      [880, 0.12, 0.9],
    ];
    for (const [f, amp, decay] of bellFreqs) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = f <= 220 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now + 0.014);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.024);
      g.gain.exponentialRampToValueAtTime(0.0008, now + decay);
      osc.connect(g);
      g.connect(this.sfxBusGain);
      osc.start(now);
      osc.stop(now + decay + 0.04);
    }
  }

  public playTimeStopResume(hasDetonations: boolean): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(hasDetonations ? 1420 : 660, now + 0.22);
    g.gain.setValueAtTime(0.26, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(g);
    g.connect(this.sfxBusGain);
    osc.start(now);
    osc.stop(now + 0.34);

    if (hasDetonations) {
      this.playSlash(1.25);
    }
  }

  public playAqueousPhantom(): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted) return;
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
    g.connect(this.sfxBusGain);
    osc.start(now);
    osc.stop(now + 0.52);
  }

  public playDistantFogbell(): void {
    if (!this.ctx || !this.rainBusGain || this.settings.muted) return;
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
      g.connect(this.rainBusGain);
      osc.start(now);
      osc.stop(now + 3.25);
    }
  }

  private playNoiseBurst(duration: number, freq: number, q: number, gainAmp: number): void {
    if (!this.ctx || !this.sfxBusGain || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainAmp, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxBusGain);
    src.start(now, Math.random() * 1.1, duration + 0.02);
  }
}
