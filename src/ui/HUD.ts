import {
  HudSnapshot,
  KeybindAction,
  Language,
  ResolutionPreset,
  SoundSettings,
} from '../types/game';
import { TRANSLATIONS, formatKeyCode, formatResolutionLabel } from '../i18n/translations';

export interface HudCallbacks {
  onToggleSettings: (open?: boolean) => void;
  onChangeLanguage: (lang: Language) => void;
  onChangeSound: (partial: Partial<SoundSettings>) => void;
  onChangeResolution: (res: ResolutionPreset) => void;
  onRebindKey: (action: KeybindAction, code: string) => void;
  onRestoreDefaults: () => void;
  onTestSound: (kind: 'whip' | 'splash' | 'stomp') => void;
}

type SettingsTab = 'sound' | 'display' | 'resolution' | 'keybinds';

const TAB_ORDER: SettingsTab[] = ['sound', 'display', 'resolution', 'keybinds'];

const RESOLUTION_PRESETS: ResolutionPreset[] = [
  '1280x720',
  '1600x900',
  '1920x1080',
  'auto',
];

const KEYBIND_ORDER: KeybindAction[] = [
  'moveLeft',
  'moveRight',
  'jump',
  'dodge',
  'skiff',
  'timeStop',
  'phantom',
  'interact',
];

/**
 * Minimalist Top-Left HUD + Strict Single-Language 4-Tab Hunter's Settings Menu (`ESC`):
 * - In-Game HUD: Clean Top-Left panel ONLY showing Glenn Winston (`格伦·温斯顿` / `Glenn Winston`)
 *   and 3 Silver Pocket-Watch HP seals (NO stamina bar, NO bottom skill bar, NO weather buttons!)
 * - Settings Overlay (`ESC`): Renders over `public/assets/settings_bg.webp` (`1344x756` blank ornate shell)
 *   * Minimal `EN` / `中文` toggle pill seated neatly inside the blank top center parchment ribbon banner
 *   * Strictly ONE language at a time (`lang === 'en'` -> English ONLY; `lang === 'zh'` -> Simplified Chinese ONLY)
 *   * ONLY 4 left-side tabs: Sound (`声音`), Display Mode (`显示模式`), Resolution (`分辨率`), Keybinds (`按键`)
 */
export class GameHUD {
  private readonly root: HTMLElement;
  private readonly cb: HudCallbacks;

  private readonly glennNameEl: HTMLElement;
  private readonly sealEls: HTMLElement[] = [];
  private readonly doorPromptEl: HTMLElement;
  private readonly doorKeyEl: HTMLElement;
  private readonly doorActionEl: HTMLElement;
  private readonly doorNameEl: HTMLElement;
  private readonly zoneWrapEl: HTMLElement;
  private readonly zoneMainEl: HTMLElement;
  private readonly zoneSubEl: HTMLElement;
  private readonly fadeCurtainEl: HTMLElement;

  // Settings Overlay refs
  private readonly modalOverlayEl: HTMLElement;
  private readonly contentPaneEl: HTMLElement;
  private readonly langEnBtn: HTMLButtonElement;
  private readonly langZhBtn: HTMLButtonElement;
  private readonly returnLabelEl: HTMLElement;
  private readonly restoreLabelEl: HTMLElement;
  private readonly sidebarTabBtns = new Map<SettingsTab, HTMLButtonElement>();

  private activeTab: SettingsTab = 'sound';
  public listeningKeybind: KeybindAction | null = null;
  private lastLang: Language | null = null;
  private lastSettingsOpen = false;
  private lastZoneKey = '';
  private zoneHideTimer: number | null = null;
  private lastSnap: HudSnapshot | null = null;

  constructor(container: HTMLElement, callbacks: HudCallbacks) {
    this.root = container;
    this.cb = callbacks;

    const sealSvg = `
      <svg viewBox="0 0 36 40" fill="none">
        <circle cx="18" cy="5.5" r="2.8" stroke="#c8d6e4" stroke-width="1.35" />
        <rect x="15.5" y="7.8" width="5" height="2.4" rx="1" fill="#b89b6a" />
        <circle cx="18" cy="23" r="12.5" fill="rgba(14,20,30,0.88)" stroke="#cfdbe8" stroke-width="1.5" />
        <circle cx="18" cy="23" r="9.6" stroke="#b89b6a" stroke-width="0.9" stroke-dasharray="2 1.8" />
        <g class="seal-flame">
          <circle cx="18" cy="23" r="6.8" fill="url(#lanternGlow)" />
          <path d="M18 16.5 C21 20.5, 21.6 24.4, 18 28.8 C14.4 24.4, 15 20.5, 18 16.5 Z" fill="#fff0c4" />
          <circle cx="18" cy="23.4" r="2.1" fill="#ffffff" />
        </g>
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

      <!-- Minimalist Top-Left HUD ONLY: Protagonist Name + 3 Silver Pocket-Watch HP Icons -->
      <section class="glenn-vitals">
        <div class="glenn-title" id="glenn-title">格伦·温斯顿</div>
        <div class="seal-row">
          <div class="hp-seal intact" id="hp-seal-0">${sealSvg}</div>
          <div class="hp-seal intact" id="hp-seal-1">${sealSvg}</div>
          <div class="hp-seal intact" id="hp-seal-2">${sealSvg}</div>
        </div>
      </section>

      <!-- Subtle Auto-Fading Zone Arrival Title -->
      <div class="zone-title-fade" id="zone-title-fade">
        <div class="zone-title-main" id="zone-title-main"></div>
        <div class="zone-title-rule"></div>
        <div class="zone-title-sub" id="zone-title-sub"></div>
      </div>

      <!-- Minimal Floating Doorway Prompt Centered Directly on Enterable/Exit Doors -->
      <div class="door-prompt" id="door-prompt">
        <span class="door-key" id="door-key">F</span>
        <span id="door-action"></span>
        <span class="door-sub" id="door-name"></span>
      </div>

      <!-- High-Resolution 4-Tab Single-Language Hunter's Settings Overlay (ESC) -->
      <div class="settings-overlay" id="settings-overlay">
        <div class="hunter-settings-board" style="background-image: url('./assets/settings_bg.webp');" role="dialog" aria-modal="true" aria-label="Settings">
          <!-- Minimal EN / 中文 Language Toggle Pill Seated Neatly Inside Top Center Parchment Ribbon -->
          <div class="ribbon-lang-pill" role="group" aria-label="Language">
            <button type="button" class="ribbon-lang-btn" id="lang-btn-en" data-lang="en">EN</button>
            <span class="ribbon-lang-sep">/</span>
            <button type="button" class="ribbon-lang-btn active" id="lang-btn-zh" data-lang="zh">中文</button>
          </div>

          <!-- ONLY 4 Left-Side Tabs Seated Inside the 4 Gothic Iron Slots -->
          <div class="hunter-sidebar-4">
            ${TAB_ORDER.map(
              (tb, idx) => `
                <button type="button" class="hunter-tab-4 ${idx === 0 ? 'active' : ''}" id="htab-${tb}" data-htab="${tb}">
                  <span class="ht4-gem">✦</span>
                  <span class="ht4-label" id="htab-label-${tb}"></span>
                </button>
              `
            ).join('')}
          </div>

          <!-- Clean Single-Language Controls Inside the Charcoal-Black Central Panel -->
          <div class="hunter-central-panel" id="hunter-central-panel"></div>

          <!-- Minimal Single-Language Bottom Footer Bar -->
          <div class="hunter-footer-bar">
            <button type="button" class="hf-btn" id="hfoot-return">
              <kbd>ESC</kbd><span id="hfoot-return-label">返回</span>
            </button>
            <button type="button" class="hf-btn" id="hfoot-restore">
              <kbd>R</kbd><span id="hfoot-restore-label">恢复默认</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Smooth Fade-to-Black Interior Transition Curtain -->
      <div class="fade-curtain" id="fade-curtain"></div>
    `;

    this.glennNameEl = this.root.querySelector('#glenn-title')!;
    for (let i = 0; i < 3; i++) {
      this.sealEls.push(this.root.querySelector(`#hp-seal-${i}`)!);
    }
    this.doorPromptEl = this.root.querySelector('#door-prompt')!;
    this.doorKeyEl = this.root.querySelector('#door-key')!;
    this.doorActionEl = this.root.querySelector('#door-action')!;
    this.doorNameEl = this.root.querySelector('#door-name')!;
    this.zoneWrapEl = this.root.querySelector('#zone-title-fade')!;
    this.zoneMainEl = this.root.querySelector('#zone-title-main')!;
    this.zoneSubEl = this.root.querySelector('#zone-title-sub')!;
    this.fadeCurtainEl = this.root.querySelector('#fade-curtain')!;

    this.modalOverlayEl = this.root.querySelector('#settings-overlay')!;
    this.contentPaneEl = this.root.querySelector('#hunter-central-panel')!;
    this.langEnBtn = this.root.querySelector('#lang-btn-en') as HTMLButtonElement;
    this.langZhBtn = this.root.querySelector('#lang-btn-zh') as HTMLButtonElement;
    this.returnLabelEl = this.root.querySelector('#hfoot-return-label')!;
    this.restoreLabelEl = this.root.querySelector('#hfoot-restore-label')!;

    this.langEnBtn.addEventListener('click', () => {
      this.cb.onChangeLanguage('en');
    });
    this.langZhBtn.addEventListener('click', () => {
      this.cb.onChangeLanguage('zh');
    });

    for (const tb of TAB_ORDER) {
      const btn = this.root.querySelector(`#htab-${tb}`) as HTMLButtonElement;
      this.sidebarTabBtns.set(tb, btn);
      btn.addEventListener('click', () => {
        this.listeningKeybind = null;
        this.activeTab = tb;
        this.syncSidebarTabs();
        this.renderSettingsPane();
      });
    }

    this.root.querySelector('#hfoot-return')!.addEventListener('click', () => {
      this.listeningKeybind = null;
      this.cb.onToggleSettings(false);
    });
    this.root.querySelector('#hfoot-restore')!.addEventListener('click', () => {
      this.listeningKeybind = null;
      this.cb.onRestoreDefaults();
      this.renderSettingsPane();
    });
    this.modalOverlayEl.addEventListener('click', (e) => {
      if (e.target === this.modalOverlayEl) {
        this.listeningKeybind = null;
        this.cb.onToggleSettings(false);
      }
    });
  }

  public refreshSettingsPane(): void {
    this.syncLanguageChrome();
    this.renderSettingsPane();
  }

  public handleKeybindCapture(code: string): boolean {
    if (!this.listeningKeybind) return false;
    if (code === 'Escape') {
      this.listeningKeybind = null;
      this.renderSettingsPane();
      return true;
    }
    const target = this.listeningKeybind;
    this.listeningKeybind = null;
    this.cb.onRebindKey(target, code);
    this.renderSettingsPane();
    return true;
  }

  public update(s: HudSnapshot): void {
    this.lastSnap = s;
    const t = TRANSLATIONS[s.settings.language];
    if (this.lastLang !== s.settings.language) {
      this.lastLang = s.settings.language;
      this.glennNameEl.textContent = t.protagonistName;
      document.title = t.gameTitle;
      this.syncLanguageChrome();
      if (s.settingsOpen) this.renderSettingsPane();
    }

    for (let i = 0; i < this.sealEls.length; i++) {
      const intact = i < s.hpSeals;
      this.sealEls[i].classList.toggle('intact', intact);
      this.sealEls[i].classList.toggle('shattered', !intact);
    }

    this.fadeCurtainEl.style.opacity = s.fadeOpacity.toFixed(3);

    if (s.nearbyDoorway && s.doorwayScreenPos && s.fadeOpacity < 0.2 && !s.settingsOpen) {
      this.doorKeyEl.textContent = formatKeyCode(s.settings.keybinds.interact);
      this.doorActionEl.textContent = t.doorActions[s.nearbyDoorway.actionKind];
      this.doorNameEl.textContent = t.doorTargets[s.nearbyDoorway.targetNameKey] ?? '';
      this.doorPromptEl.style.left = `${Math.round(s.doorwayScreenPos.x)}px`;
      this.doorPromptEl.style.top = `${Math.round(s.doorwayScreenPos.y)}px`;
      this.doorPromptEl.classList.add('visible');
    } else {
      this.doorPromptEl.classList.remove('visible');
    }

    const placeId = s.locationId === 'exterior' ? s.zoneId : s.locationId;
    const zoneKey = `${s.settings.language}:${placeId}`;
    if (zoneKey !== this.lastZoneKey && s.fadeOpacity < 0.25) {
      this.lastZoneKey = zoneKey;
      const place = t.places[placeId];
      if (place) {
        this.zoneMainEl.textContent = `✦ ${place.title} ✦`;
        this.zoneSubEl.textContent = place.subtitle;
        this.zoneWrapEl.classList.add('visible');
        if (this.zoneHideTimer !== null) window.clearTimeout(this.zoneHideTimer);
        this.zoneHideTimer = window.setTimeout(() => {
          this.zoneWrapEl.classList.remove('visible');
        }, 2600);
      }
    }

    if (s.settingsOpen !== this.lastSettingsOpen) {
      this.lastSettingsOpen = s.settingsOpen;
      this.modalOverlayEl.classList.toggle('open', s.settingsOpen);
      if (s.settingsOpen) {
        this.listeningKeybind = null;
        this.syncLanguageChrome();
        this.syncSidebarTabs();
        this.renderSettingsPane();
      }
    }
  }

  private syncLanguageChrome(): void {
    const lang: Language = this.lastSnap?.settings.language ?? 'zh';
    const t = TRANSLATIONS[lang];
    this.langEnBtn.classList.toggle('active', lang === 'en');
    this.langZhBtn.classList.toggle('active', lang === 'zh');

    for (const tb of TAB_ORDER) {
      const lbl = this.root.querySelector(`#htab-label-${tb}`);
      if (lbl) lbl.textContent = t.tabs[tb];
    }
    this.returnLabelEl.textContent = t.returnToGame;
    this.restoreLabelEl.textContent = t.restoreDefaults;
  }

  private syncSidebarTabs(): void {
    for (const [tb, btn] of this.sidebarTabBtns.entries()) {
      btn.classList.toggle('active', tb === this.activeTab);
    }
  }

  private renderSettingsPane(): void {
    if (!this.lastSnap) return;
    const settings = this.lastSnap.settings;
    const lang = settings.language;
    const t = TRANSLATIONS[lang];
    const snd = settings.sound;
    const kb = settings.keybinds;
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    const isFs = Boolean(document.fullscreenElement);

    if (this.activeTab === 'sound') {
      this.contentPaneEl.innerHTML = `
        <h3 class="hp-heading">✦ ${t.tabs.sound} ✦</h3>
        <div class="hp-section">
          <div class="hp-row">
            <span class="hp-label">${t.soundMaster}</span>
            <input class="hp-slider" id="aud-master" type="range" min="0" max="100" value="${Math.round(snd.master * 100)}" />
            <span class="hp-val" id="aud-master-val">${pct(snd.master)}</span>
          </div>
          <div class="hp-row">
            <span class="hp-label">${t.soundSfx}</span>
            <input class="hp-slider" id="aud-sfx" type="range" min="0" max="100" value="${Math.round(snd.sfx * 100)}" />
            <span class="hp-val" id="aud-sfx-val">${pct(snd.sfx)}</span>
          </div>
          <div class="hp-row">
            <span class="hp-label">${t.soundRain}</span>
            <input class="hp-slider" id="aud-rain" type="range" min="0" max="100" value="${Math.round(snd.rain * 100)}" />
            <span class="hp-val" id="aud-rain-val">${pct(snd.rain)}</span>
          </div>
          <div class="hp-row">
            <span class="hp-label">${t.soundMute}</span>
            <label class="hp-check">
              <input id="aud-mute" type="checkbox" ${snd.muted ? 'checked' : ''} />
              <span>${snd.muted ? t.soundMutedOn : t.soundMutedOff}</span>
            </label>
          </div>
          <div class="hp-divider"></div>
          <div class="hp-row">
            <span class="hp-label">${t.soundPreview}</span>
            <div class="hp-btn-row">
              <button type="button" class="hp-action-btn" id="btn-test-whip">${t.soundTestWhip}</button>
              <button type="button" class="hp-action-btn" id="btn-test-splash">${t.soundTestPuddle}</button>
              <button type="button" class="hp-action-btn" id="btn-test-stomp">${t.soundTestThump}</button>
            </div>
          </div>
        </div>
      `;
      this.bindSlider('#aud-master', '#aud-master-val', 'master');
      this.bindSlider('#aud-sfx', '#aud-sfx-val', 'sfx');
      this.bindSlider('#aud-rain', '#aud-rain-val', 'rain');
      const muteEl = this.contentPaneEl.querySelector('#aud-mute') as HTMLInputElement;
      muteEl.addEventListener('change', () => {
        this.cb.onChangeSound({ muted: muteEl.checked });
        this.renderSettingsPane();
      });
      this.contentPaneEl.querySelector('#btn-test-whip')!.addEventListener('click', () => this.cb.onTestSound('whip'));
      this.contentPaneEl.querySelector('#btn-test-splash')!.addEventListener('click', () => this.cb.onTestSound('splash'));
      this.contentPaneEl.querySelector('#btn-test-stomp')!.addEventListener('click', () => this.cb.onTestSound('stomp'));
    } else if (this.activeTab === 'display') {
      this.contentPaneEl.innerHTML = `
        <h3 class="hp-heading">✦ ${t.tabs.display} ✦</h3>
        <p class="hp-desc">${t.displayDesc}</p>
        <div class="hp-choice-grid">
          <button type="button" class="hp-choice-btn ${!isFs ? 'active' : ''}" id="btn-mode-windowed">${t.windowed}</button>
          <button type="button" class="hp-choice-btn ${isFs ? 'active' : ''}" id="btn-mode-fullscreen">${t.fullscreen}</button>
        </div>
      `;
      this.contentPaneEl.querySelector('#btn-mode-fullscreen')!.addEventListener('click', () => {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen?.().catch(() => {});
        }
        window.setTimeout(() => this.renderSettingsPane(), 180);
      });
      this.contentPaneEl.querySelector('#btn-mode-windowed')!.addEventListener('click', () => {
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
        window.setTimeout(() => this.renderSettingsPane(), 180);
      });
    } else if (this.activeTab === 'resolution') {
      const currentDim =
        settings.resolution === 'auto'
          ? `${Math.round(window.innerWidth)} × ${Math.round(window.innerHeight)}`
          : formatResolutionLabel(settings.resolution, lang);
      this.contentPaneEl.innerHTML = `
        <h3 class="hp-heading">✦ ${t.tabs.resolution} ✦</h3>
        <p class="hp-desc">${t.resolutionDesc}</p>
        <div class="hp-choice-grid">
          ${RESOLUTION_PRESETS.map(
            (preset) => `
              <button type="button" class="hp-choice-btn ${settings.resolution === preset ? 'active' : ''}" data-res="${preset}">
                ${formatResolutionLabel(preset, lang)}
              </button>
            `
          ).join('')}
        </div>
        <div class="hp-status-line">${t.resolutionActivePrefix}: <b>${currentDim}</b></div>
      `;
      this.contentPaneEl.querySelectorAll<HTMLButtonElement>('[data-res]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.cb.onChangeResolution(btn.dataset.res as ResolutionPreset);
          this.renderSettingsPane();
        });
      });
    } else {
      // Tab 4: Keybinds (all 10 controls strictly in the active single language!)
      this.contentPaneEl.innerHTML = `
        <h3 class="hp-heading">✦ ${t.tabs.keybinds} ✦</h3>
        <div class="hp-keybind-grid">
          ${KEYBIND_ORDER.map((action) => {
            const listening = this.listeningKeybind === action;
            const keyText = listening ? t.pressKey : formatKeyCode(kb[action]);
            return `
              <div class="hp-kb-row">
                <span class="hp-kb-label">${t.keybindLabels[action]}</span>
                <button type="button" class="hp-kb-btn ${listening ? 'listening' : ''}" data-action="${action}">${keyText}</button>
              </div>
            `;
          }).join('')}
          <div class="hp-kb-row hp-kb-fixed">
            <span class="hp-kb-label">${t.fixedBindings.leftClickLabel}</span>
            <span class="hp-kb-static">${t.fixedBindings.leftClickKey}</span>
          </div>
          <div class="hp-kb-row hp-kb-fixed">
            <span class="hp-kb-label">${t.fixedBindings.rightClickLabel}</span>
            <span class="hp-kb-static">${t.fixedBindings.rightClickKey}</span>
          </div>
        </div>
        <div class="hp-mouse-note">${t.fixedBindings.escKey}: ${t.fixedBindings.escLabel} · ${t.keybindHint}</div>
      `;
      this.contentPaneEl.querySelectorAll<HTMLButtonElement>('.hp-kb-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.listeningKeybind = btn.dataset.action as KeybindAction;
          this.renderSettingsPane();
        });
      });
    }
  }

  private bindSlider(inputSel: string, valSel: string, key: 'master' | 'rain' | 'sfx'): void {
    const inp = this.contentPaneEl.querySelector(inputSel) as HTMLInputElement | null;
    const val = this.contentPaneEl.querySelector(valSel) as HTMLElement | null;
    if (!inp || !val) return;
    inp.addEventListener('input', () => {
      const n = Number(inp.value) / 100;
      val.textContent = `${Math.round(n * 100)}%`;
      this.cb.onChangeSound({ [key]: n });
    });
  }
}
