import { HudSnapshot } from '../types/game';

/**
 * Minimalist Custom Soulslike HUD:
 * - Top-Left ONLY: Glenn Winston's name + 3 ornate Silver Pocket-Watch / Glowing Lantern HP Seals (NO stamina bar!)
 * - Minimal floating `[F] Enter / 进入` prompt near enterable doorways
 * - Smooth fade-to-black transition curtain when entering/exiting interiors
 * - Subtle auto-fading district/interior arrival title
 * - ZERO bottom skill bars, control prompts, clocks, or weather/debug toggles!
 */
export class GameHUD {
  private readonly root: HTMLElement;
  private readonly sealEls: HTMLElement[] = [];
  private readonly doorPromptEl: HTMLElement;
  private readonly doorActionEl: HTMLElement;
  private readonly doorNameEl: HTMLElement;
  private readonly zoneWrapEl: HTMLElement;
  private readonly zoneMainEl: HTMLElement;
  private readonly zoneSubEl: HTMLElement;
  private readonly fadeCurtainEl: HTMLElement;

  private lastZoneKey = '';
  private zoneHideTimer: number | null = null;

  constructor(container: HTMLElement) {
    this.root = container;

    const sealSvg = `
      <svg viewBox="0 0 36 40" fill="none">
        <!-- Silver Pocket-Watch Crown Loop & Filigree Casing -->
        <circle cx="18" cy="5.5" r="2.8" stroke="#c8d6e4" stroke-width="1.35" />
        <rect x="15.5" y="7.8" width="5" height="2.4" rx="1" fill="#b89b6a" />
        <circle cx="18" cy="23" r="12.5" fill="rgba(14,20,30,0.88)" stroke="#cfdbe8" stroke-width="1.5" />
        <circle cx="18" cy="23" r="9.6" stroke="#b89b6a" stroke-width="0.9" stroke-dasharray="2 1.8" />
        <!-- Glowing Warm Lantern Seal Core -->
        <g class="seal-flame">
          <circle cx="18" cy="23" r="6.8" fill="url(#lanternGlow)" />
          <path d="M18 16.5 C21 20.5, 21.6 24.4, 18 28.8 C14.4 24.4, 15 20.5, 18 16.5 Z" fill="#fff0c4" />
          <circle cx="18" cy="23.4" r="2.1" fill="#ffffff" />
        </g>
        <!-- Shattered Glass Cracks (shown when extinguished) -->
        <path class="seal-crack" d="M10 17 L18 23 L26 16 M18 23 L13 33 M18 23 L25 31" stroke="#8592a4" stroke-width="1.3" />
      </svg>
    `;

    this.root.innerHTML = `
      <svg width="0" height="0" style="position:absolute">
        <defs>
          <radialGradient id="lanternGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#ffe7a8" stop-opacity="0.95" />
            <stop offset="55%" stop-color="#df9e48" stop-opacity="0.45" />
            <stop offset="100%" stop-color="#df9e48" stop-opacity="0" />
          </radialGradient>
        </defs>
      </svg>

      <!-- Clean Top-Left Status Only: Glenn Winston + 3 Silver Pocket-Watch / Lantern Seals -->
      <section class="glenn-vitals" aria-label="Glenn Winston Vitality">
        <div class="glenn-title">格伦·温斯顿</div>
        <div class="seal-row">
          <div class="hp-seal intact" id="hp-seal-0">${sealSvg}</div>
          <div class="hp-seal intact" id="hp-seal-1">${sealSvg}</div>
          <div class="hp-seal intact" id="hp-seal-2">${sealSvg}</div>
        </div>
      </section>

      <!-- Minimal Auto-Fading Zone Arrival Serif Title -->
      <div class="zone-title-fade" id="zone-title-fade">
        <div class="zone-title-main" id="zone-title-main"></div>
        <div class="zone-title-rule"></div>
        <div class="zone-title-sub" id="zone-title-sub"></div>
      </div>

      <!-- Minimal Floating World Doorway Prompt ([F] Enter / 进入) -->
      <div class="door-prompt" id="door-prompt">
        <span class="door-key">F</span>
        <span id="door-action">进入 · Enter</span>
        <span class="door-sub" id="door-name"></span>
      </div>

      <!-- Smooth Fade-to-Black Interior Transition Curtain -->
      <div class="fade-curtain" id="fade-curtain"></div>
    `;

    for (let i = 0; i < 3; i++) {
      this.sealEls.push(this.root.querySelector(`#hp-seal-${i}`)!);
    }
    this.doorPromptEl = this.root.querySelector('#door-prompt')!;
    this.doorActionEl = this.root.querySelector('#door-action')!;
    this.doorNameEl = this.root.querySelector('#door-name')!;
    this.zoneWrapEl = this.root.querySelector('#zone-title-fade')!;
    this.zoneMainEl = this.root.querySelector('#zone-title-main')!;
    this.zoneSubEl = this.root.querySelector('#zone-title-sub')!;
    this.fadeCurtainEl = this.root.querySelector('#fade-curtain')!;
  }

  public update(s: HudSnapshot): void {
    // 1. Update 3 Silver Pocket-Watch / Lantern HP Seals
    for (let i = 0; i < this.sealEls.length; i++) {
      const intact = i < s.hpSeals;
      this.sealEls[i].classList.toggle('intact', intact);
      this.sealEls[i].classList.toggle('shattered', !intact);
    }

    // 2. Smooth fade-to-black curtain opacity
    this.fadeCurtainEl.style.opacity = s.fadeOpacity.toFixed(3);

    // 3. Minimal floating doorway prompt (`[F] Enter / 进入`)
    if (s.nearbyDoorway && s.doorwayScreenPos && s.fadeOpacity < 0.2) {
      this.doorActionEl.textContent = `${s.nearbyDoorway.actionLabelZh} · ${s.nearbyDoorway.actionLabelEn}`;
      this.doorNameEl.textContent = s.nearbyDoorway.promptZh;
      this.doorPromptEl.style.left = `${Math.round(s.doorwayScreenPos.x)}px`;
      this.doorPromptEl.style.top = `${Math.round(s.doorwayScreenPos.y)}px`;
      this.doorPromptEl.classList.add('visible');
    } else {
      this.doorPromptEl.classList.remove('visible');
    }

    // 4. Subtle zone arrival serif title when changing district or entering/exiting an interior
    const zoneKey = `${s.locationId}:${s.zoneTitleZh}`;
    if (zoneKey !== this.lastZoneKey && s.fadeOpacity < 0.25) {
      this.lastZoneKey = zoneKey;
      this.zoneMainEl.textContent = `✦ ${s.zoneTitleZh} ✦`;
      this.zoneSubEl.textContent = `${s.zoneTitleEn} · ${s.zoneSubtitleZh}`;
      this.zoneWrapEl.classList.add('visible');
      if (this.zoneHideTimer !== null) window.clearTimeout(this.zoneHideTimer);
      this.zoneHideTimer = window.setTimeout(() => {
        this.zoneWrapEl.classList.remove('visible');
      }, 2800);
    }
  }
}
