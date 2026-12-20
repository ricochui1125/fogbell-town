import {
  HudSnapshot,
  KeybindAction,
  Language,
  ResolutionPreset,
  SoundSettings,
  StageActGroup,
  StageId,
} from '../types/game';
import { STAGE_ORDER, STAGES } from '../world/WorldStages';
import { TRANSLATIONS, formatKeyCode, formatResolutionLabel } from '../i18n/translations';

export interface HudCallbacks {
  onToggleSettings: (open?: boolean) => void;
  onToggleMapMenu: (open?: boolean) => void;
  onFastTravelToStage: (stageId: StageId) => void;
  onToggleDevMode: () => void;
  onChangeLanguage: (lang: Language) => void;
  onChangeSound: (partial: Partial<SoundSettings>) => void;
  onChangeResolution: (res: ResolutionPreset) => void;
  onRebindKey: (action: KeybindAction, code: string) => void;
  onRestoreDefaults: () => void;
  onTriggerSkill: (action: 'skiff' | 'timeStop' | 'phantom') => void;
}

type SettingsTab = 'sound' | 'display' | 'resolution' | 'keybinds' | 'language';
type CdSkillKey = 'skiff' | 'timeStop' | 'phantom';

const TAB_ORDER: SettingsTab[] = ['sound', 'display', 'resolution', 'keybinds', 'language'];
const CD_SLOT_ORDER: CdSkillKey[] = ['skiff', 'timeStop', 'phantom'];
const ACT_GROUP_ORDER: StageActGroup[] = ['act1', 'cathedral', 'basement', 'summit'];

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
  'mapTravel',
  'interact',
];

interface CdSlotRefs {
  root: HTMLButtonElement;
  mask: HTMLElement;
  count: HTMLElement;
  keyBadge: HTMLElement;
  wasOnCooldown: boolean;
}

/**
 * Minimalist HUD + Bottom Skill Bar (S/E/Q + X World Map Travel) + 14-Stage World Map Overlay + 5-Tab Settings UI (`ESC`):
 * - Top-Left HUD: ONLY the 3 Silver Pocket-Watch HP Icons (character name removed; NO stamina bar!).
 * - Minimal Corner `DEV` Indicator: visible ONLY when Developer Mode (`F1` / `~`) is active; hidden when off.
 * - Bottom-Center Skill Row: `S` (30s), `E` (60s), `Q` (120s), and `X` (World Map Travel, locked during combat).
 * - World Map Travel Modal (`X`): shows all 14 stages — undiscovered stages are visibly locked until visited once!
 * - 5-Tab Single-Language Settings (`ESC`): NO Preview Clips, NO top language pill, strictly 1 language at a time.
 */
export class GameHUD {
  private readonly root: HTMLElement;
  private readonly cb: HudCallbacks;

  private readonly sealEls: HTMLElement[] = [];
  private readonly cdSlots = new Map<CdSkillKey, CdSlotRefs>();
  private readonly mapSkillBtn: HTMLButtonElement;
  private readonly mapSkillKeyEl: HTMLElement;
  private readonly devBadgeEl: HTMLButtonElement;
  private readonly toastEl: HTMLElement;
  private readonly bossHudEl: HTMLElement;
  private readonly bossNameEl: HTMLElement;
  private readonly bossStunPillEl: HTMLElement;
  private readonly bossHpFillEl: HTMLElement;
  private readonly bossHpTrailEl: HTMLElement;
  private readonly bossHpTextEl: HTMLElement;
  private readonly issenCalloutEl: HTMLElement;

  private readonly doorPromptEl: HTMLElement;
  private readonly doorKeyEl: HTMLElement;
  private readonly doorActionEl: HTMLElement;
  private readonly doorNameEl: HTMLElement;
  private readonly zoneWrapEl: HTMLElement;
  private readonly zoneMainEl: HTMLElement;
  private readonly zoneSubEl: HTMLElement;
  private readonly fadeCurtainEl: HTMLElement;

  // World Map Fast-Travel Overlay (`X` Skill)
  private readonly travelOverlayEl: HTMLElement;
  private readonly travelTitleEl: HTMLElement;
  private readonly travelSubEl: HTMLElement;
  private readonly travelListEl: HTMLElement;
  private readonly travelCloseLabelEl: HTMLElement;

  // Settings Overlay refs
  private readonly modalOverlayEl: HTMLElement;
  private readonly ribbonTitleEl: HTMLElement;
  private readonly contentPaneEl: HTMLElement;
  private readonly returnLabelEl: HTMLElement;
  private readonly restoreLabelEl: HTMLElement;
  private readonly sidebarTabBtns = new Map<SettingsTab, HTMLButtonElement>();

  private activeTab: SettingsTab = 'sound';
  public listeningKeybind: KeybindAction | null = null;
  private lastLang: Language | null = null;
  private lastSettingsOpen = false;
  private lastMapMenuOpen = false;
  private lastStageKey = '';
  private lastToastText = '';
  private lastIssenText = '';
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

    const skillIcons: Record<CdSkillKey, string> = {
      skiff: `
        <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M16 6 V22" stroke="#e8d2a2" stroke-width="1.7" stroke-linecap="round" />
          <path d="M16 6 C16 3.8, 19.6 3.8, 19.6 6.1" stroke="#e8d2a2" stroke-width="1.6" stroke-linecap="round" />
          <path d="M5 17.5 C8.5 23.5, 23.5 23.5, 27 17.5 C23.8 19.2, 20.2 19.2, 16 17.8 C11.8 19.2, 8.2 19.2, 5 17.5 Z" fill="rgba(184,155,106,0.22)" stroke="#f0d9aa" stroke-width="1.5" stroke-linejoin="round" />
          <path d="M8 26.2 H24" stroke="#b89b6a" stroke-width="1.15" stroke-linecap="round" stroke-dasharray="3 2.5" opacity="0.72" />
        </svg>
      `,
      timeStop: `
        <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <circle cx="16" cy="5.5" r="2" stroke="#e8d2a2" stroke-width="1.3" />
          <circle cx="16" cy="17.5" r="9.6" fill="rgba(184,155,106,0.16)" stroke="#f0d9aa" stroke-width="1.55" />
          <circle cx="16" cy="17.5" r="7" stroke="#b89b6a" stroke-width="0.9" stroke-dasharray="1.8 2" opacity="0.75" />
          <path d="M16 12.2 V17.5 L20.2 20" stroke="#fff2d2" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      `,
      phantom: `
        <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M16 5.5 C20.4 11.5, 22.8 15.6, 22.8 19.4 C22.8 23.3, 19.8 26.2, 16 26.2 C12.2 26.2, 9.2 23.3, 9.2 19.4 C9.2 15.6, 11.6 11.5, 16 5.5 Z" fill="rgba(196,220,242,0.2)" stroke="#dcecf8" stroke-width="1.55" stroke-linejoin="round" />
          <path d="M13 18.8 C13 21.1, 14.4 22.7, 16.4 23" stroke="#ffffff" stroke-width="1.25" stroke-linecap="round" opacity="0.82" />
          <ellipse cx="16" cy="27.2" rx="9" ry="1.8" stroke="#b89b6a" stroke-width="1" opacity="0.6" />
        </svg>
      `,
    };

    const mapIconSvg = `
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <circle cx="16" cy="16" r="10.2" fill="rgba(184,155,106,0.14)" stroke="#e8d2a2" stroke-width="1.45" />
        <path d="M16 6.8 L18.5 13.5 L25.2 16 L18.5 18.5 L16 25.2 L13.5 18.5 L6.8 16 L13.5 13.5 Z" fill="rgba(240,217,170,0.28)" stroke="#f6e2b8" stroke-width="1.25" stroke-linejoin="round" />
        <circle cx="16" cy="16" r="2.1" fill="#fff4d6" />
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

      <!-- Minimalist Top-Left HUD: ONLY the 3 Silver Pocket-Watch HP Icons (NO name text, NO stamina bar!) -->
      <section class="glenn-vitals" aria-label="Health">
        <div class="seal-row">
          <div class="hp-seal intact" id="hp-seal-0">${sealSvg}</div>
          <div class="hp-seal intact" id="hp-seal-1">${sealSvg}</div>
          <div class="hp-seal intact" id="hp-seal-2">${sealSvg}</div>
        </div>
      </section>

      <!-- Minimal Corner DEV Badge (strictly hidden when Developer Mode is OFF) -->
      <button type="button" class="dev-badge" id="dev-badge" title="F1">DEV</button>

      <!-- Subtle Toast Notification (Region Discovered / Combat Lock / Dev Mode Toggle) -->
      <div class="hud-toast" id="hud-toast"></div>

      <!-- Dramatic Onimusha (一闪 · 破势) Critical Counter Callout -->
      <div class="issen-callout" id="issen-callout"></div>

      <!-- Classic Soulslike Boss / Enemy HP Bar (Positioned cleanly above the bottom skill row) -->
      <section class="boss-hud" id="boss-hud" aria-label="Boss Health">
        <div class="boss-header">
          <div class="boss-name-wrap">
            <span class="boss-name" id="boss-name"></span>
            <span class="boss-stun-pill" id="boss-stun-pill"></span>
          </div>
          <span class="boss-hp-text" id="boss-hp-text"></span>
        </div>
        <div class="boss-bar-track">
          <div class="boss-hp-trail" id="boss-hp-trail"></div>
          <div class="boss-hp-fill" id="boss-hp-fill"></div>
        </div>
      </section>

      <!-- Minimal Sleek Bottom-Center Skill Bar: S (30s), E (60s), Q (120s) + X (World Map Travel) -->
      <section class="skill-cd-row" id="skill-cd-row" aria-label="Skills">
        ${CD_SLOT_ORDER.map(
          (sk) => `
            <button type="button" class="cd-slot ready" id="cd-slot-${sk}" data-skill="${sk}">
              <span class="cd-icon-box">
                ${skillIcons[sk]}
                <span class="cd-mask" id="cd-mask-${sk}"></span>
                <span class="cd-count" id="cd-count-${sk}"></span>
              </span>
              <kbd class="cd-key" id="cd-key-${sk}"></kbd>
            </button>
          `
        ).join('')}
        <span class="cd-divider" aria-hidden="true"></span>
        <button type="button" class="cd-slot ready" id="cd-slot-mapTravel" data-skill="mapTravel">
          <span class="cd-icon-box">
            ${mapIconSvg}
            <span class="cd-combat-lock" aria-hidden="true">✕</span>
          </span>
          <kbd class="cd-key" id="cd-key-mapTravel">X</kbd>
        </button>
      </section>

      <!-- Subtle Auto-Fading Stage Arrival Title -->
      <div class="zone-title-fade" id="zone-title-fade">
        <div class="zone-title-main" id="zone-title-main"></div>
        <div class="zone-title-rule"></div>
        <div class="zone-title-sub" id="zone-title-sub"></div>
      </div>

      <!-- Minimal Floating [F] Prompt Centered Dead-On Baked Doors, Ships & Archways -->
      <div class="door-prompt" id="door-prompt">
        <span class="door-key" id="door-key">F</span>
        <span id="door-action"></span>
        <span class="door-sub" id="door-name"></span>
      </div>

      <!-- Dark-Obsidian Single-Language [X] World Map Fast-Travel Overlay -->
      <div class="fast-travel-overlay" id="fast-travel-overlay">
        <div class="fast-travel-panel" role="dialog" aria-modal="true" aria-label="World Map Travel">
          <div class="ft-header">
            <h2 class="ft-title" id="ft-title"></h2>
            <p class="ft-sub" id="ft-sub"></p>
          </div>
          <div class="ft-list" id="ft-list"></div>
          <div class="ft-footer">
            <button type="button" class="hf-btn" id="ft-close-btn">
              <kbd>ESC</kbd><span id="ft-close-label"></span>
            </button>
          </div>
        </div>
      </div>

      <!-- High-Resolution Original 5-Tab Single-Language Hunter's Settings Overlay (ESC) -->
      <div class="settings-overlay" id="settings-overlay">
        <div class="hunter-settings-board" style="background-image: url('./assets/settings_bg_5tab.webp');" role="dialog" aria-modal="true" aria-label="Settings">
          <!-- Top Center Parchment Ribbon: STRICTLY Settings Title ONLY -->
          <div class="ribbon-title" id="ribbon-title">设置</div>

          <!-- ONLY 5 Left-Side Tabs Seated Pixel-Accurately Inside the 5 Gothic Iron Slots -->
          <div class="hunter-sidebar-5">
            ${TAB_ORDER.map(
              (tb, idx) => `
                <button type="button" class="hunter-tab-5 ${idx === 0 ? 'active' : ''}" id="htab-${tb}" data-htab="${tb}">
                  <span class="ht5-gem">✦</span>
                  <span class="ht5-label" id="htab-label-${tb}"></span>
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

      <!-- Smooth Fade-to-Black Stage Transition Curtain -->
      <div class="fade-curtain" id="fade-curtain"></div>
    `;

    for (let i = 0; i < 3; i++) {
      this.sealEls.push(this.root.querySelector(`#hp-seal-${i}`)!);
    }

    this.devBadgeEl = this.root.querySelector('#dev-badge') as HTMLButtonElement;
    this.devBadgeEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.devBadgeEl.blur();
      this.cb.onToggleDevMode();
    });

    this.toastEl = this.root.querySelector('#hud-toast')!;
    this.bossHudEl = this.root.querySelector('#boss-hud')!;
    this.bossNameEl = this.root.querySelector('#boss-name')!;
    this.bossStunPillEl = this.root.querySelector('#boss-stun-pill')!;
    this.bossHpFillEl = this.root.querySelector('#boss-hp-fill')!;
    this.bossHpTrailEl = this.root.querySelector('#boss-hp-trail')!;
    this.bossHpTextEl = this.root.querySelector('#boss-hp-text')!;
    this.issenCalloutEl = this.root.querySelector('#issen-callout')!;

    for (const sk of CD_SLOT_ORDER) {
      const slotEl = this.root.querySelector(`#cd-slot-${sk}`) as HTMLButtonElement;
      const maskEl = this.root.querySelector(`#cd-mask-${sk}`) as HTMLElement;
      const countEl = this.root.querySelector(`#cd-count-${sk}`) as HTMLElement;
      const keyEl = this.root.querySelector(`#cd-key-${sk}`) as HTMLElement;
      this.cdSlots.set(sk, {
        root: slotEl,
        mask: maskEl,
        count: countEl,
        keyBadge: keyEl,
        wasOnCooldown: false,
      });
      slotEl.addEventListener('click', (e) => {
        e.stopPropagation();
        slotEl.blur();
        this.cb.onTriggerSkill(sk);
      });
    }

    this.mapSkillBtn = this.root.querySelector('#cd-slot-mapTravel') as HTMLButtonElement;
    this.mapSkillKeyEl = this.root.querySelector('#cd-key-mapTravel') as HTMLElement;
    this.mapSkillBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.mapSkillBtn.blur();
      this.cb.onToggleMapMenu();
    });

    this.doorPromptEl = this.root.querySelector('#door-prompt')!;
    this.doorKeyEl = this.root.querySelector('#door-key')!;
    this.doorActionEl = this.root.querySelector('#door-action')!;
    this.doorNameEl = this.root.querySelector('#door-name')!;
    this.zoneWrapEl = this.root.querySelector('#zone-title-fade')!;
    this.zoneMainEl = this.root.querySelector('#zone-title-main')!;
    this.zoneSubEl = this.root.querySelector('#zone-title-sub')!;
    this.fadeCurtainEl = this.root.querySelector('#fade-curtain')!;

    this.travelOverlayEl = this.root.querySelector('#fast-travel-overlay')!;
    this.travelTitleEl = this.root.querySelector('#ft-title')!;
    this.travelSubEl = this.root.querySelector('#ft-sub')!;
    this.travelListEl = this.root.querySelector('#ft-list')!;
    this.travelCloseLabelEl = this.root.querySelector('#ft-close-label')!;
    this.root.querySelector('#ft-close-btn')!.addEventListener('click', () => {
      this.cb.onToggleMapMenu(false);
    });
    this.travelOverlayEl.addEventListener('click', (e) => {
      if (e.target === this.travelOverlayEl) {
        this.cb.onToggleMapMenu(false);
      }
    });

    this.modalOverlayEl = this.root.querySelector('#settings-overlay')!;
    this.ribbonTitleEl = this.root.querySelector('#ribbon-title')!;
    this.contentPaneEl = this.root.querySelector('#hunter-central-panel')!;
    this.returnLabelEl = this.root.querySelector('#hfoot-return-label')!;
    this.restoreLabelEl = this.root.querySelector('#hfoot-restore-label')!;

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
      document.title = t.gameTitle;
      this.syncLanguageChrome();
      if (s.settingsOpen) this.renderSettingsPane();
      if (s.mapMenuOpen) this.renderMapTravelPane();
    }

    // 1. Top-Left 3 Silver Pocket-Watch HP seals ONLY
    for (let i = 0; i < this.sealEls.length; i++) {
      const intact = i < s.hpSeals;
      this.sealEls[i].classList.toggle('intact', intact);
      this.sealEls[i].classList.toggle('shattered', !intact);
    }

    // 2. Developer Mode minimal corner badge (completely hidden when OFF)
    this.devBadgeEl.classList.toggle('active', s.devMode);

    // 3. Brief feedback toast
    const toastVal = s.toastText ?? '';
    if (toastVal !== this.lastToastText) {
      this.lastToastText = toastVal;
      this.toastEl.textContent = toastVal;
      this.toastEl.classList.toggle('visible', toastVal.length > 0);
    }

    // 3b. Onimusha `一闪 · 破势` Critical Counter Callout
    const issenVal = s.issenCallout ?? '';
    if (issenVal !== this.lastIssenText) {
      this.lastIssenText = issenVal;
      this.issenCalloutEl.textContent = issenVal;
      this.issenCalloutEl.classList.toggle('visible', issenVal.length > 0);
    }

    // 3c. Boss / Enemy HP Bar (with stunned indicator pill)
    const showBoss = Boolean(s.bossHud?.visible && !s.settingsOpen && !s.mapMenuOpen && s.fadeOpacity < 0.35);
    this.bossHudEl.classList.toggle('visible', showBoss);
    if (s.bossHud && showBoss) {
      const pct = Math.max(0, Math.min(100, (s.bossHud.hp / Math.max(1, s.bossHud.maxHp)) * 100));
      const bossLabel = t.enemyNames[s.bossHud.nameKey];
      if (this.bossNameEl.textContent !== bossLabel) {
        this.bossNameEl.textContent = bossLabel;
      }
      if (this.bossStunPillEl.textContent !== t.enemyStunnedTag) {
        this.bossStunPillEl.textContent = t.enemyStunnedTag;
      }
      this.bossHudEl.classList.toggle('stunned', s.bossHud.stunned);
      this.bossHpFillEl.style.width = `${pct.toFixed(1)}%`;
      this.bossHpTrailEl.style.width = `${pct.toFixed(1)}%`;
      const hpStr = `${s.bossHud.hp} / ${s.bossHud.maxHp}`;
      if (this.bossHpTextEl.textContent !== hpStr) {
        this.bossHpTextEl.textContent = hpStr;
      }
    }

    // 4. Minimal Bottom-Center Skill Row (S 30s, E 60s, Q 120s + X World Map Travel)
    for (const sk of CD_SLOT_ORDER) {
      const refs = this.cdSlots.get(sk);
      const info = s.skills.find((item) => item.action === sk);
      if (!refs || !info) continue;

      const keyCode = formatKeyCode(s.settings.keybinds[sk]);
      if (refs.keyBadge.textContent !== keyCode) {
        refs.keyBadge.textContent = keyCode;
      }

      const onCd = !s.devMode && info.cooldown > 0.05;
      const isActive = info.activeRemaining > 0.02;

      if (refs.wasOnCooldown && !onCd) {
        refs.root.classList.remove('ready-pulse');
        void refs.root.offsetWidth;
        refs.root.classList.add('ready-pulse');
      }
      refs.wasOnCooldown = onCd;

      refs.root.classList.toggle('on-cd', onCd);
      refs.root.classList.toggle('ready', !onCd);
      refs.root.classList.toggle('is-active', isActive);

      if (onCd) {
        const pct = Math.min(100, Math.max(0, (info.cooldown / Math.max(1, info.maxCooldown)) * 100));
        refs.mask.style.height = `${pct.toFixed(1)}%`;
        const secLabel = `${Math.ceil(info.cooldown)}s`;
        if (refs.count.textContent !== secLabel) {
          refs.count.textContent = secLabel;
        }
      } else {
        refs.mask.style.height = '0%';
        if (refs.count.textContent !== '') {
          refs.count.textContent = '';
        }
      }
    }

    const mapKeyCode = formatKeyCode(s.settings.keybinds.mapTravel);
    if (this.mapSkillKeyEl.textContent !== mapKeyCode) {
      this.mapSkillKeyEl.textContent = mapKeyCode;
    }
    this.mapSkillBtn.classList.toggle('combat-locked', s.inCombat);
    this.mapSkillBtn.classList.toggle('ready', !s.inCombat);
    this.mapSkillBtn.classList.toggle('is-active', s.mapMenuOpen);

    // 5. Fade curtain & world prompt centered directly on baked doorway/ship/archway
    this.fadeCurtainEl.style.opacity = s.fadeOpacity.toFixed(3);

    if (s.nearbyPrompt && s.fadeOpacity < 0.2 && !s.settingsOpen && !s.mapMenuOpen) {
      this.doorKeyEl.textContent = formatKeyCode(s.settings.keybinds.interact);
      this.doorActionEl.textContent = s.nearbyPrompt.actionText;
      this.doorNameEl.textContent = s.nearbyPrompt.targetText;
      this.doorPromptEl.style.left = `${Math.round(s.nearbyPrompt.screenX)}px`;
      this.doorPromptEl.style.top = `${Math.round(s.nearbyPrompt.screenY)}px`;
      this.doorPromptEl.classList.add('visible');
    } else {
      this.doorPromptEl.classList.remove('visible');
    }

    // 6. Auto-fading stage arrival title
    const stageKey = `${s.settings.language}:${s.stageId}`;
    if (stageKey !== this.lastStageKey && s.fadeOpacity < 0.25) {
      this.lastStageKey = stageKey;
      const place = t.stages[s.stageId];
      if (place) {
        this.zoneMainEl.textContent = `✦ ${place.title} ✦`;
        this.zoneSubEl.textContent = place.subtitle;
        this.zoneWrapEl.classList.add('visible');
        if (this.zoneHideTimer !== null) window.clearTimeout(this.zoneHideTimer);
        this.zoneHideTimer = window.setTimeout(() => {
          this.zoneWrapEl.classList.remove('visible');
        }, 2800);
      }
    }

    // 7. World Map Travel Modal (`X`) open/close sync
    if (s.mapMenuOpen !== this.lastMapMenuOpen) {
      this.lastMapMenuOpen = s.mapMenuOpen;
      this.travelOverlayEl.classList.toggle('open', s.mapMenuOpen);
      if (s.mapMenuOpen) {
        this.renderMapTravelPane();
      }
    }

    // 8. Settings Modal open/close sync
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
    this.ribbonTitleEl.textContent = t.settingsTitle;

    for (const tb of TAB_ORDER) {
      const lbl = this.root.querySelector(`#htab-label-${tb}`);
      if (lbl) lbl.textContent = t.tabs[tb];
    }
    for (const sk of CD_SLOT_ORDER) {
      const refs = this.cdSlots.get(sk);
      if (refs) refs.root.title = t.skillTooltips[sk];
    }
    this.mapSkillBtn.title = t.skillTooltips.mapTravel;
    this.returnLabelEl.textContent = t.returnToGame;
    this.restoreLabelEl.textContent = t.restoreDefaults;
    this.travelCloseLabelEl.textContent = t.mapMenuClose;
  }

  private syncSidebarTabs(): void {
    for (const [tb, btn] of this.sidebarTabBtns.entries()) {
      btn.classList.toggle('active', tb === this.activeTab);
    }
  }

  private renderMapTravelPane(): void {
    if (!this.lastSnap) return;
    const s = this.lastSnap;
    const t = TRANSLATIONS[s.settings.language];
    this.travelTitleEl.textContent = `✦ ${t.mapMenuTitle} ✦`;
    this.travelSubEl.textContent = s.devMode ? t.mapMenuDevNote : t.mapMenuSubtitle;
    this.travelCloseLabelEl.textContent = t.mapMenuClose;

    const discoveredSet = new Set<StageId>(s.discoveredStages);
    const groupsHtml = ACT_GROUP_ORDER.map((grp) => {
      const stagesInGroup = STAGE_ORDER.map((id) => STAGES[id]).filter((st) => st.actGroup === grp);
      if (stagesInGroup.length === 0) return '';
      return `
        <div class="ft-group">
          <div class="ft-group-title">${t.actGroups[grp]}</div>
          <div class="ft-group-grid">
            ${stagesInGroup
              .map((st) => {
                const isHere = st.id === s.stageId;
                const isUnlocked = s.devMode || discoveredSet.has(st.id);
                const stageMeta = t.stages[st.id];
                return `
                  <button
                    type="button"
                    class="ft-dest-btn ${isHere ? 'current' : ''} ${isUnlocked ? 'unlocked' : 'locked'}"
                    data-stage="${st.id}"
                    ${isUnlocked ? '' : 'disabled'}
                  >
                    <span class="ft-dest-num">${String(st.order).padStart(2, '0')}</span>
                    <span class="ft-dest-name">${stageMeta.title}</span>
                    ${
                      isHere
                        ? `<span class="ft-here-tag">${t.mapMenuCurrent}</span>`
                        : isUnlocked
                          ? '<span class="ft-arrow">→</span>'
                          : `<span class="ft-lock-tag">${t.mapMenuLocked}</span>`
                    }
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>
      `;
    }).join('');

    this.travelListEl.innerHTML = groupsHtml;
    this.travelListEl.querySelectorAll<HTMLButtonElement>('.ft-dest-btn.unlocked').forEach((btn) => {
      btn.addEventListener('click', () => {
        const destId = btn.dataset.stage as StageId | undefined;
        if (destId) this.cb.onFastTravelToStage(destId);
      });
    });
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
      // Preview Clips completely removed per user spec — clean volume sliders & Mute toggle only!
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
    } else if (this.activeTab === 'keybinds') {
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
    } else {
      const activeLangName = lang === 'en' ? 'English' : lang === 'zh-TW' ? '繁體中文' : '简体中文';
      this.contentPaneEl.innerHTML = `
        <h3 class="hp-heading">✦ ${t.tabs.language} ✦</h3>
        <p class="hp-desc">${t.languageDesc}</p>
        <div class="hp-choice-grid hp-choice-grid-3">
          <button type="button" class="hp-choice-btn ${lang === 'en' ? 'active' : ''}" id="btn-lang-en">English</button>
          <button type="button" class="hp-choice-btn ${lang === 'zh' ? 'active' : ''}" id="btn-lang-zh">简体中文</button>
          <button type="button" class="hp-choice-btn ${lang === 'zh-TW' ? 'active' : ''}" id="btn-lang-zh-tw">繁體中文</button>
        </div>
        <div class="hp-status-line">${t.languageActivePrefix}: <b>${activeLangName}</b></div>
      `;
      this.contentPaneEl.querySelector('#btn-lang-en')!.addEventListener('click', () => {
        this.cb.onChangeLanguage('en');
      });
      this.contentPaneEl.querySelector('#btn-lang-zh')!.addEventListener('click', () => {
        this.cb.onChangeLanguage('zh');
      });
      this.contentPaneEl.querySelector('#btn-lang-zh-tw')!.addEventListener('click', () => {
        this.cb.onChangeLanguage('zh-TW');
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
