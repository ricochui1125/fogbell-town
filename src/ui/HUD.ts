import { HudSnapshot, KeybindAction, Language, SoundSettings } from '../types/game';
import { TRANSLATIONS, formatKeyCode } from '../i18n/translations';

export interface HudCallbacks {
  onActivateSkill: (action: 'dodge' | 'skiff' | 'timeStop' | 'phantom') => void;
  onToggleSettings: (open?: boolean) => void;
  onChangeLanguage: (lang: Language) => void;
  onChangeSound: (partial: Partial<SoundSettings>) => void;
  onRebindKey: (action: KeybindAction, code: string) => void;
  onRestoreDefaults: () => void;
  onTestSound: (kind: 'whip' | 'stomp') => void;
}

type SettingsTab = 'language' | 'sound' | 'keybinds';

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

const SKILL_ORDER: ('dodge' | 'skiff' | 'timeStop' | 'phantom')[] = [
  'dodge',
  'skiff',
  'timeStop',
  'phantom',
];

const SKILL_ICONS: Record<'dodge' | 'skiff' | 'timeStop' | 'phantom', string> = {
  dodge: `<svg viewBox="0 0 36 36" fill="none">
    <path d="M6 21 C11 13, 18 11, 28 14 C23 17, 19 20, 14 25" stroke="#d9e6f4" stroke-width="2" stroke-linecap="round"/>
    <path d="M9 26 C15 22, 22 20, 30 21" stroke="#b89b6a" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="25" cy="11" r="1.8" fill="#e6f2ff"/>
    <circle cx="15" cy="14" r="1.3" fill="#e6f2ff"/>
  </svg>`,
  skiff: `<svg viewBox="0 0 36 36" fill="none">
    <path d="M6 19 Q18 28 30 19 Q18 22 6 19 Z" fill="rgba(220,232,244,0.22)" stroke="#e4d0a4" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M18 22 L28 11" stroke="#e4d0a4" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M7 27 L25 27" stroke="#9db6cc" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="4 3"/>
  </svg>`,
  timeStop: `<svg viewBox="0 0 36 36" fill="none">
    <circle cx="18" cy="18" r="11" stroke="#e3c894" stroke-width="1.7"/>
    <circle cx="18" cy="18" r="7.5" stroke="#b89b6a" stroke-width="1" stroke-dasharray="2 2"/>
    <path d="M18 11 L18 18 L23 20" stroke="#f2e6c8" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="18" cy="18" r="1.8" fill="#fff2cf"/>
  </svg>`,
  phantom: `<svg viewBox="0 0 36 36" fill="none">
    <path d="M18 7 C24 14, 26 20, 26 23 A8 8 0 0 1 10 23 C10 20, 12 14, 18 7 Z" fill="rgba(216,232,246,0.18)" stroke="#dce9f6" stroke-width="1.7"/>
    <path d="M15 22 C15 19, 16.5 16.5, 18 13.5" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" opacity="0.8"/>
  </svg>`,
};

/**
 * Single-Language Minimalist Soulslike HUD + Skill Cooldown Bar + Gothic Settings Menu:
 * - Top-Left: Glenn's name + 3 Silver Pocket-Watch HP icons (NO stamina bar)
 * - Top-Right: Wrought-iron clockwork Settings button
 * - Bottom-Center: Skill cooldown slots with radial/curtain countdown & clickable keycap buttons directly beneath each skill
 * - Gothic Settings Modal: Deep crimson & wrought-iron Bloodborne/Victorian aesthetic with Language (zh-CN / zh-TW / en),
 *   Sound sliders, and interactive Keybind rebinding — strictly ONE language displayed at a time!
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
  private readonly settingsBtnLabelEl: HTMLElement;

  // Skill cooldown slot DOM refs
  private readonly skillCardEls = new Map<string, HTMLElement>();
  private readonly skillMaskEls = new Map<string, HTMLElement>();
  private readonly skillTimerEls = new Map<string, HTMLElement>();
  private readonly skillNameEls = new Map<string, HTMLElement>();
  private readonly skillBtnEls = new Map<string, HTMLButtonElement>();

  // Settings modal DOM refs
  private readonly modalOverlayEl: HTMLElement;
  private readonly modalTitleEl: HTMLElement;
  private readonly modalFooterBrandEl: HTMLElement;
  private readonly modalRestoreBtn: HTMLButtonElement;
  private readonly modalCloseBtn: HTMLButtonElement;
  private readonly tabBtns = new Map<SettingsTab, HTMLButtonElement>();
  private readonly contentPaneEl: HTMLElement;

  private activeTab: SettingsTab = 'language';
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

    const skillSlotsHtml = SKILL_ORDER.map(
      (sk) => `
      <div class="skill-unit">
        <div class="skill-slot ready" id="skill-slot-${sk}" data-skill="${sk}">
          <div class="skill-icon">${SKILL_ICONS[sk]}</div>
          <div class="skill-cd-mask" id="skill-mask-${sk}"></div>
          <div class="skill-cd-text" id="skill-timer-${sk}"></div>
        </div>
        <button type="button" class="skill-activate-btn" id="skill-btn-${sk}" data-skill="${sk}">
          <span class="skill-btn-key"></span>
        </button>
        <div class="skill-label" id="skill-name-${sk}"></div>
      </div>
    `
    ).join('');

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

      <!-- Top-Left: Glenn Winston + 3 Silver Pocket-Watch HP Icons (NO Stamina Bar!) -->
      <section class="glenn-vitals">
        <div class="glenn-title" id="glenn-title"></div>
        <div class="seal-row">
          <div class="hp-seal intact" id="hp-seal-0">${sealSvg}</div>
          <div class="hp-seal intact" id="hp-seal-1">${sealSvg}</div>
          <div class="hp-seal intact" id="hp-seal-2">${sealSvg}</div>
        </div>
      </section>

      <!-- Top-Right: Gothic Clockwork Settings Button -->
      <button type="button" class="settings-trigger-btn" id="settings-trigger-btn" aria-label="Settings">
        <svg class="gear-svg" viewBox="0 0 28 28" fill="none">
          <circle cx="14" cy="14" r="5" stroke="#e2c996" stroke-width="1.8"/>
          <circle cx="14" cy="14" r="2" fill="#e2c996"/>
          <path d="M14 2.5V6M14 22V25.5M2.5 14H6M22 14H25.5M5.9 5.9L8.4 8.4M19.6 19.6L22.1 22.1M22.1 5.9L19.6 8.4M8.4 19.6L5.9 22.1" stroke="#b89b6a" stroke-width="2.2" stroke-linecap="round"/>
        </svg>
        <span id="settings-btn-label"></span>
      </button>

      <!-- Auto-Fading Single-Language Zone Arrival Serif Title -->
      <div class="zone-title-fade" id="zone-title-fade">
        <div class="zone-title-main" id="zone-title-main"></div>
        <div class="zone-title-rule"></div>
        <div class="zone-title-sub" id="zone-title-sub"></div>
      </div>

      <!-- Floating World Doorway Prompt (Single Language!) -->
      <div class="door-prompt" id="door-prompt">
        <span class="door-key" id="door-key">F</span>
        <span id="door-action"></span>
        <span class="door-sub" id="door-name"></span>
      </div>

      <!-- Bottom Skill Cooldown Bar + Clickable Keycap Buttons Directly Underneath -->
      <section class="skill-cooldown-bar" id="skill-cooldown-bar">
        ${skillSlotsHtml}
      </section>

      <!-- Gothic Crimson & Wrought-Iron Settings Modal (Visual Style of Reference Image, ZERO Baked Text, Single Language!) -->
      <div class="settings-overlay" id="settings-overlay">
        <div class="gothic-modal" role="dialog" aria-modal="true">
          <!-- Ornate Top-Right Clockwork Gears & Pocket Watch SVG Emblem -->
          <div class="modal-clockwork" aria-hidden="true">
            <svg viewBox="0 0 110 110" fill="none">
              <circle cx="68" cy="44" r="28" stroke="#9e8762" stroke-width="2.4" fill="rgba(16,14,16,0.85)"/>
              <circle cx="68" cy="44" r="22" stroke="#6c5d48" stroke-width="1.2" stroke-dasharray="3 3"/>
              <path d="M68 27V44L79 49" stroke="#e4cfa2" stroke-width="2" stroke-linecap="round"/>
              <circle cx="28" cy="68" r="16" stroke="#766348" stroke-width="2" stroke-dasharray="4 3"/>
              <circle cx="28" cy="68" r="6" stroke="#9e8762" stroke-width="1.6"/>
              <circle cx="88" cy="84" r="12" stroke="#766348" stroke-width="1.8" stroke-dasharray="3 3"/>
            </svg>
          </div>

          <header class="modal-header">
            <div class="modal-crest">✦</div>
            <h2 class="modal-title" id="modal-title"></h2>
            <div class="modal-crest">✦</div>
          </header>

          <div class="modal-body">
            <nav class="modal-sidebar">
              <button type="button" class="modal-tab active" id="tab-language" data-tab="language"></button>
              <button type="button" class="modal-tab" id="tab-sound" data-tab="sound"></button>
              <button type="button" class="modal-tab" id="tab-keybinds" data-tab="keybinds"></button>
            </nav>
            <div class="modal-content" id="modal-content"></div>
          </div>

          <footer class="modal-footer">
            <button type="button" class="modal-footer-btn" id="modal-close-btn"></button>
            <div class="modal-footer-brand" id="modal-footer-brand"></div>
            <button type="button" class="modal-footer-btn danger" id="modal-restore-btn"></button>
          </footer>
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
    this.settingsBtnLabelEl = this.root.querySelector('#settings-btn-label')!;

    for (const sk of SKILL_ORDER) {
      const slot = this.root.querySelector(`#skill-slot-${sk}`) as HTMLElement;
      const mask = this.root.querySelector(`#skill-mask-${sk}`) as HTMLElement;
      const timer = this.root.querySelector(`#skill-timer-${sk}`) as HTMLElement;
      const name = this.root.querySelector(`#skill-name-${sk}`) as HTMLElement;
      const btn = this.root.querySelector(`#skill-btn-${sk}`) as HTMLButtonElement;
      this.skillCardEls.set(sk, slot);
      this.skillMaskEls.set(sk, mask);
      this.skillTimerEls.set(sk, timer);
      this.skillNameEls.set(sk, name);
      this.skillBtnEls.set(sk, btn);

      const trigger = (ev: MouseEvent) => {
        ev.stopPropagation();
        this.cb.onActivateSkill(sk);
      };
      btn.addEventListener('click', trigger);
      slot.addEventListener('click', trigger);
    }

    const triggerBtn = this.root.querySelector('#settings-trigger-btn') as HTMLButtonElement;
    triggerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onToggleSettings();
    });

    this.modalOverlayEl = this.root.querySelector('#settings-overlay')!;
    this.modalTitleEl = this.root.querySelector('#modal-title')!;
    this.modalFooterBrandEl = this.root.querySelector('#modal-footer-brand')!;
    this.modalRestoreBtn = this.root.querySelector('#modal-restore-btn') as HTMLButtonElement;
    this.modalCloseBtn = this.root.querySelector('#modal-close-btn') as HTMLButtonElement;
    this.contentPaneEl = this.root.querySelector('#modal-content')!;

    for (const tab of ['language', 'sound', 'keybinds'] as SettingsTab[]) {
      const el = this.root.querySelector(`#tab-${tab}`) as HTMLButtonElement;
      this.tabBtns.set(tab, el);
      el.addEventListener('click', () => {
        this.listeningKeybind = null;
        this.activeTab = tab;
        this.syncTabButtons();
        this.renderSettingsPane();
      });
    }

    this.modalCloseBtn.addEventListener('click', () => {
      this.listeningKeybind = null;
      this.cb.onToggleSettings(false);
    });
    this.modalRestoreBtn.addEventListener('click', () => {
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
    const langChanged = this.lastLang !== s.settings.language;

    if (langChanged) {
      this.lastLang = s.settings.language;
      this.glennNameEl.textContent = t.protagonistName;
      this.settingsBtnLabelEl.textContent = t.openSettingsHint;
      this.modalTitleEl.textContent = t.settingsTitle;
      this.modalFooterBrandEl.textContent = `✦ ${t.gameTitle} ✦`;
      this.modalRestoreBtn.textContent = t.restoreDefaults;
      this.modalCloseBtn.textContent = `ESC · ${t.closeSettings}`;
      this.tabBtns.get('language')!.textContent = `✦ ${t.tabLanguage}`;
      this.tabBtns.get('sound')!.textContent = `✦ ${t.tabSound}`;
      this.tabBtns.get('keybinds')!.textContent = `✦ ${t.tabKeybinds}`;
      for (const sk of SKILL_ORDER) {
        this.skillNameEls.get(sk)!.textContent = t.skills[sk];
      }
      document.title = t.gameTitle;
      if (s.settingsOpen) this.renderSettingsPane();
    }

    // 1. Update 3 Silver Pocket-Watch HP Seals
    for (let i = 0; i < this.sealEls.length; i++) {
      const intact = i < s.hpSeals;
      this.sealEls[i].classList.toggle('intact', intact);
      this.sealEls[i].classList.toggle('shattered', !intact);
    }

    // 2. Smooth fade-to-black curtain opacity
    this.fadeCurtainEl.style.opacity = s.fadeOpacity.toFixed(3);

    // 3. Skill Cooldown Slots & Clickable Keycap Buttons right below each skill
    for (const sk of s.skills) {
      const slot = this.skillCardEls.get(sk.action);
      const mask = this.skillMaskEls.get(sk.action);
      const timer = this.skillTimerEls.get(sk.action);
      const btn = this.skillBtnEls.get(sk.action);
      if (!slot || !mask || !timer || !btn) continue;

      const isActive = sk.activeRemaining > 0.01;
      const isCooling = sk.cooldown > 0.05;
      const ratio = sk.maxCooldown > 0 ? Math.min(1, Math.max(0, sk.cooldown / sk.maxCooldown)) : 0;

      slot.classList.toggle('ready', !isCooling && !isActive);
      slot.classList.toggle('cooling', isCooling && !isActive);
      slot.classList.toggle('active-skill', isActive);

      mask.style.height = isCooling ? `${(ratio * 100).toFixed(1)}%` : '0%';
      if (isActive) {
        timer.textContent = `${sk.activeRemaining.toFixed(1)}s`;
      } else if (isCooling) {
        timer.textContent = sk.cooldown >= 10 ? `${Math.ceil(sk.cooldown)}s` : `${sk.cooldown.toFixed(1)}s`;
      } else {
        timer.textContent = '';
      }

      const keySpan = btn.querySelector('.skill-btn-key')!;
      keySpan.textContent = formatKeyCode(s.settings.keybinds[sk.action]);
      btn.disabled = isCooling && !isActive;
    }

    // 4. Floating Doorway Prompt (strictly single-language + dynamic bound interact key!)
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

    // 5. Auto-Fading Zone Arrival Title (strictly single-language!)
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

    // 6. Settings Modal open/close sync
    if (s.settingsOpen !== this.lastSettingsOpen) {
      this.lastSettingsOpen = s.settingsOpen;
      this.modalOverlayEl.classList.toggle('open', s.settingsOpen);
      if (s.settingsOpen) {
        this.listeningKeybind = null;
        this.syncTabButtons();
        this.renderSettingsPane();
      }
    }
  }

  private syncTabButtons(): void {
    for (const [tab, btn] of this.tabBtns.entries()) {
      btn.classList.toggle('active', tab === this.activeTab);
    }
  }

  private renderSettingsPane(): void {
    if (!this.lastSnap) return;
    const settings = this.lastSnap.settings;
    const t = TRANSLATIONS[settings.language];

    if (this.activeTab === 'language') {
      const langs: { id: Language; nativeName: string }[] = [
        { id: 'zh-CN', nativeName: '简体中文' },
        { id: 'zh-TW', nativeName: '繁體中文' },
        { id: 'en', nativeName: 'English' },
      ];
      this.contentPaneEl.innerHTML = `
        <p class="settings-desc">${t.languageDesc}</p>
        <div class="lang-grid">
          ${langs
            .map(
              (l) => `
            <button type="button" class="lang-card ${settings.language === l.id ? 'selected' : ''}" data-lang="${l.id}">
              <span class="lang-diamond">✦</span>
              <span class="lang-label">${l.nativeName}</span>
            </button>
          `
            )
            .join('')}
        </div>
      `;
      this.contentPaneEl.querySelectorAll<HTMLButtonElement>('.lang-card').forEach((btn) => {
        btn.addEventListener('click', () => {
          const lang = btn.dataset.lang as Language;
          this.cb.onChangeLanguage(lang);
        });
      });
    } else if (this.activeTab === 'sound') {
      const snd = settings.sound;
      const pct = (v: number) => `${Math.round(v * 100)}%`;
      this.contentPaneEl.innerHTML = `
        <div class="sound-stack">
          <div class="sound-row">
            <label for="vol-master">${t.soundMaster}</label>
            <input id="vol-master" type="range" min="0" max="100" value="${Math.round(snd.master * 100)}" />
            <span class="sound-val" id="val-master">${pct(snd.master)}</span>
          </div>
          <div class="sound-row">
            <label for="vol-rain">${t.soundRain}</label>
            <input id="vol-rain" type="range" min="0" max="100" value="${Math.round(snd.rain * 100)}" />
            <span class="sound-val" id="val-rain">${pct(snd.rain)}</span>
          </div>
          <div class="sound-row">
            <label for="vol-sfx">${t.soundSfx}</label>
            <input id="vol-sfx" type="range" min="0" max="100" value="${Math.round(snd.sfx * 100)}" />
            <span class="sound-val" id="val-sfx">${pct(snd.sfx)}</span>
          </div>
          <div class="sound-toggle-row">
            <label class="mute-check">
              <input id="sound-mute" type="checkbox" ${snd.muted ? 'checked' : ''} />
              <span>${t.soundMute}</span>
            </label>
            <div class="sound-test-btns">
              <button type="button" class="gothic-mini-btn" id="btn-test-whip">${t.soundTestWhip}</button>
              <button type="button" class="gothic-mini-btn" id="btn-test-stomp">${t.soundTestStomp}</button>
            </div>
          </div>
        </div>
      `;

      const bindSlider = (id: string, valId: string, key: 'master' | 'rain' | 'sfx') => {
        const inp = this.contentPaneEl.querySelector(`#${id}`) as HTMLInputElement;
        const val = this.contentPaneEl.querySelector(`#${valId}`) as HTMLElement;
        inp.addEventListener('input', () => {
          const n = Number(inp.value) / 100;
          val.textContent = `${Math.round(n * 100)}%`;
          this.cb.onChangeSound({ [key]: n });
        });
      };
      bindSlider('vol-master', 'val-master', 'master');
      bindSlider('vol-rain', 'val-rain', 'rain');
      bindSlider('vol-sfx', 'val-sfx', 'sfx');

      const muteEl = this.contentPaneEl.querySelector('#sound-mute') as HTMLInputElement;
      muteEl.addEventListener('change', () => {
        this.cb.onChangeSound({ muted: muteEl.checked });
      });

      this.contentPaneEl.querySelector('#btn-test-whip')!.addEventListener('click', () => {
        this.cb.onTestSound('whip');
      });
      this.contentPaneEl.querySelector('#btn-test-stomp')!.addEventListener('click', () => {
        this.cb.onTestSound('stomp');
      });
    } else if (this.activeTab === 'keybinds') {
      this.contentPaneEl.innerHTML = `
        <p class="settings-desc">${t.keybindsDesc}</p>
        <div class="keybind-list">
          ${KEYBIND_ORDER.map((action) => {
            const listening = this.listeningKeybind === action;
            const keyText = listening ? t.pressAnyKey : formatKeyCode(settings.keybinds[action]);
            return `
              <div class="keybind-row">
                <span class="keybind-action">${t.keybindLabels[action]}</span>
                <button type="button" class="keybind-btn ${listening ? 'listening' : ''}" data-action="${action}">
                  ${keyText}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      `;
      this.contentPaneEl.querySelectorAll<HTMLButtonElement>('.keybind-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.listeningKeybind = btn.dataset.action as KeybindAction;
          this.renderSettingsPane();
        });
      });
    }
  }
}
