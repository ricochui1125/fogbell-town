import { HudSnapshot, KeybindAction, Language, SoundSettings } from '../types/game';
import { TRANSLATIONS, formatKeyCode } from '../i18n/translations';

export interface HudCallbacks {
  onToggleSettings: (open?: boolean) => void;
  onChangeLanguage: (lang: Language) => void;
  onChangeSound: (partial: Partial<SoundSettings>) => void;
  onRebindKey: (action: KeybindAction, code: string) => void;
  onRestoreDefaults: () => void;
  onTestSound: (kind: 'whip' | 'splash' | 'stomp') => void;
}

type HunterTab = 'general' | 'graphics' | 'audio' | 'controls' | 'gameplay';

const TAB_DEFS: { id: HunterTab; en: string; zh: string }[] = [
  { id: 'general', en: 'GENERAL', zh: '基础设置' },
  { id: 'graphics', en: 'GRAPHICS', zh: '画面表现' },
  { id: 'audio', en: 'AUDIO', zh: '声音音效' },
  { id: 'controls', en: 'CONTROLS', zh: '按键操作' },
  { id: 'gameplay', en: 'GAMEPLAY', zh: '游戏选项' },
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
 * Minimalist Top-Left HUD + High-Resolution 5-Tab "HUNTER'S SETTINGS · 猎魔人设置" Overlay (`ESC`):
 * - In-Game HUD: Clean Top-Left panel ONLY displaying `格伦·温斯顿` + 3 Silver Pocket-Watch HP icons
 *   (NO stamina bar, NO bottom skill/control bar, NO manual weather toggles!)
 * - Settings Overlay (`ESC`): Renders over the razor-sharp 1344x756 crimson-and-black 5-tab Gothic
 *   UI frame (`./assets/hunter_settings_frame.webp`) with exact pixel-aligned bilingual tabs
 *   (`GENERAL · 基础设置`, `GRAPHICS · 画面表现`, `AUDIO · 声音音效`, `CONTROLS · 按键操作`, `GAMEPLAY · 游戏选项`),
 *   clean interactive sliders/toggles/keybinds inside the charcoal-black central panel, and footer actions!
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

  // Hunter's Settings Overlay refs
  private readonly modalOverlayEl: HTMLElement;
  private readonly contentPaneEl: HTMLElement;
  private readonly sidebarTabBtns = new Map<HunterTab, HTMLButtonElement>();

  private activeTab: HunterTab = 'general';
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

      <!-- Minimalist Top-Left Panel ONLY: Glenn Winston + 3 Silver Pocket-Watch HP Icons -->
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

      <!-- High-Resolution 5-Tab Crimson-and-Black HUNTER'S SETTINGS · 猎魔人设置 Overlay (ESC) -->
      <div class="settings-overlay" id="settings-overlay">
        <div class="hunter-settings-board" style="background-image: url('./assets/hunter_settings_frame.webp');" role="dialog" aria-modal="true" aria-label="Hunter's Settings">
          <!-- 5 Clean Bilingual Tabs Seated Precisely Inside the 5 Gothic Iron Sidebar Slots -->
          <div class="hunter-sidebar-5">
            ${TAB_DEFS.map(
              (tb, idx) => `
                <button type="button" class="hunter-tab-5 ${idx === 0 ? 'active' : ''}" id="htab-${tb.id}" data-htab="${tb.id}">
                  <span class="ht5-en"><span class="ht5-gem">✦</span> ${tb.en}</span>
                  <span class="ht5-zh">${tb.zh}</span>
                </button>
              `
            ).join('')}
          </div>

          <!-- Clean Interactive Bilingual Controls Inside the Charcoal-Black Central Panel -->
          <div class="hunter-central-panel" id="hunter-central-panel"></div>

          <!-- Crisp Interactive Bottom Iron Footer Bar -->
          <div class="hunter-footer-bar">
            <button type="button" class="hf-btn" id="hfoot-return">
              <kbd>ESC</kbd><span>RETURN TO TOWN / 返回</span>
            </button>
            <div class="hf-brand">✦ HUNTER'S SETTINGS · 猎魔人设置 ✦</div>
            <div class="hf-right">
              <button type="button" class="hf-btn" id="hfoot-restore">
                <kbd>R</kbd><span>DEFAULTS / 默认</span>
              </button>
              <button type="button" class="hf-btn hf-btn-primary" id="hfoot-apply">
                <kbd>F</kbd><span>APPLY / 应用</span>
              </button>
            </div>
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

    for (const tb of TAB_DEFS) {
      const btn = this.root.querySelector(`#htab-${tb.id}`) as HTMLButtonElement;
      this.sidebarTabBtns.set(tb.id, btn);
      btn.addEventListener('click', () => {
        this.listeningKeybind = null;
        this.activeTab = tb.id;
        this.syncSidebarTabs();
        this.renderSettingsPane();
      });
    }

    this.root.querySelector('#hfoot-return')!.addEventListener('click', () => {
      this.listeningKeybind = null;
      this.cb.onToggleSettings(false);
    });
    this.root.querySelector('#hfoot-apply')!.addEventListener('click', () => {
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
        this.syncSidebarTabs();
        this.renderSettingsPane();
      }
    }
  }

  private syncSidebarTabs(): void {
    for (const [tb, btn] of this.sidebarTabBtns.entries()) {
      btn.classList.toggle('active', tb === this.activeTab);
    }
  }

  private renderSettingsPane(): void {
    if (!this.lastSnap) return;
    const settings = this.lastSnap.settings;
    const snd = settings.sound;
    const kb = settings.keybinds;
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    const isFs = Boolean(document.fullscreenElement);

    if (this.activeTab === 'general') {
      this.contentPaneEl.innerHTML = `
        <h3 class="hp-heading">✦ GENERAL · 基础设置 ✦</h3>
        <div class="hp-section">
          <div class="hp-row">
            <span class="hp-label">Language · 显示语言</span>
            <div class="hp-seg-group">
              <button type="button" class="hp-seg ${settings.language === 'zh-CN' ? 'active' : ''}" data-lang="zh-CN">简体中文</button>
              <button type="button" class="hp-seg ${settings.language === 'zh-TW' ? 'active' : ''}" data-lang="zh-TW">繁體中文</button>
              <button type="button" class="hp-seg ${settings.language === 'en' ? 'active' : ''}" data-lang="en">English</button>
            </div>
          </div>
          <div class="hp-row">
            <span class="hp-label">Master Audio · 主音量</span>
            <input class="hp-slider" id="gen-master" type="range" min="0" max="100" value="${Math.round(snd.master * 100)}" />
            <span class="hp-val" id="gen-master-val">${pct(snd.master)}</span>
          </div>
          <div class="hp-row">
            <span class="hp-label">Combat SFX · 战斗音效</span>
            <input class="hp-slider" id="gen-sfx" type="range" min="0" max="100" value="${Math.round(snd.sfx * 100)}" />
            <span class="hp-val" id="gen-sfx-val">${pct(snd.sfx)}</span>
          </div>
          <div class="hp-row">
            <span class="hp-label">Screen Mode · 屏幕模式</span>
            <button type="button" class="hp-action-btn" id="gen-fullscreen">
              ${isFs ? 'Fullscreen · 全屏模式' : 'Windowed · 窗口模式'}
            </button>
          </div>
        </div>
        <div class="hp-divider"></div>
        <div class="hp-quick-guide">
          <div class="hp-guide-item"><b>${formatKeyCode(kb.moveLeft)} / ${formatKeyCode(kb.moveRight)}</b><span>Walk & Steer · 移动转向</span></div>
          <div class="hp-guide-item"><b>${formatKeyCode(kb.jump)}</b><span>Jump / Glide · 跳跃缓降</span></div>
          <div class="hp-guide-item"><b>${formatKeyCode(kb.dodge)}</b><span>Water-Shift · 穿水闪避</span></div>
          <div class="hp-guide-item"><b>LMB / RMB</b><span>Sweep / Guard · 斩击举伞</span></div>
          <div class="hp-guide-item"><b>${formatKeyCode(kb.skiff)}</b><span>Pogo Skiff · 乘伞突进 (30s)</span></div>
          <div class="hp-guide-item"><b>${formatKeyCode(kb.timeStop)}</b><span>Time Stop · 敲伞时停 (60s)</span></div>
          <div class="hp-guide-item"><b>${formatKeyCode(kb.phantom)}</b><span>50% Phantom · 化水虚影</span></div>
          <div class="hp-guide-item"><b>${formatKeyCode(kb.interact)}</b><span>Enter / Exit · 进入建筑</span></div>
        </div>
      `;

      this.contentPaneEl.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((b) => {
        b.addEventListener('click', () => {
          this.cb.onChangeLanguage(b.dataset.lang as Language);
          this.renderSettingsPane();
        });
      });
      this.bindSlider('#gen-master', '#gen-master-val', 'master');
      this.bindSlider('#gen-sfx', '#gen-sfx-val', 'sfx');
      this.bindFullscreen('#gen-fullscreen');
    } else if (this.activeTab === 'graphics') {
      this.contentPaneEl.innerHTML = `
        <h3 class="hp-heading">✦ GRAPHICS · 画面表现 ✦</h3>
        <div class="hp-section">
          <div class="hp-row">
            <span class="hp-label">Screen Mode · 屏幕模式</span>
            <button type="button" class="hp-action-btn" id="vis-fullscreen">
              ${isFs ? 'Switch to Windowed · 切换窗口' : 'Enter Fullscreen · 进入全屏'}
            </button>
          </div>
          <div class="hp-row">
            <span class="hp-label">Character Shading · 角色体积光影</span>
            <span class="hp-badge">12-Layer 2.5D Volumetric Rim Light · 立体光影</span>
          </div>
          <div class="hp-row">
            <span class="hp-label">Resolution Scaling · 分辨率渲染</span>
            <span class="hp-badge">2x Retina High-DPI · 高清渲染</span>
          </div>
          <div class="hp-row">
            <span class="hp-label">Weather & Lighting · 天气光照</span>
            <span class="hp-badge">Zone-Locked Atmosphere · 随区域动态变化</span>
          </div>
        </div>
      `;
      this.bindFullscreen('#vis-fullscreen');
    } else if (this.activeTab === 'audio') {
      this.contentPaneEl.innerHTML = `
        <h3 class="hp-heading">✦ AUDIO · 声音音效 ✦</h3>
        <div class="hp-section">
          <div class="hp-row">
            <span class="hp-label">Master Volume · 主音量</span>
            <input class="hp-slider" id="aud-master" type="range" min="0" max="100" value="${Math.round(snd.master * 100)}" />
            <span class="hp-val" id="aud-master-val">${pct(snd.master)}</span>
          </div>
          <div class="hp-row">
            <span class="hp-label">Rain & Ambience · 雨声环境</span>
            <input class="hp-slider" id="aud-rain" type="range" min="0" max="100" value="${Math.round(snd.rain * 100)}" />
            <span class="hp-val" id="aud-rain-val">${pct(snd.rain)}</span>
          </div>
          <div class="hp-row">
            <span class="hp-label">Combat & SFX · 战斗音效</span>
            <input class="hp-slider" id="aud-sfx" type="range" min="0" max="100" value="${Math.round(snd.sfx * 100)}" />
            <span class="hp-val" id="aud-sfx-val">${pct(snd.sfx)}</span>
          </div>
          <div class="hp-row">
            <span class="hp-label">Mute All Audio · 全部静音</span>
            <label class="hp-check">
              <input id="aud-mute" type="checkbox" ${snd.muted ? 'checked' : ''} />
              <span>${snd.muted ? 'Muted · 已静音' : 'Active · 开启'}</span>
            </label>
          </div>
          <div class="hp-divider"></div>
          <div class="hp-row">
            <span class="hp-label">Preview SFX · 音效试听</span>
            <div class="hp-btn-row">
              <button type="button" class="hp-action-btn" id="btn-test-whip">Whip · 挥伞</button>
              <button type="button" class="hp-action-btn" id="btn-test-splash">Puddle · 踩水</button>
              <button type="button" class="hp-action-btn" id="btn-test-stomp">Knock · 沉敲</button>
            </div>
          </div>
        </div>
      `;
      this.bindSlider('#aud-master', '#aud-master-val', 'master');
      this.bindSlider('#aud-rain', '#aud-rain-val', 'rain');
      this.bindSlider('#aud-sfx', '#aud-sfx-val', 'sfx');
      const muteEl = this.contentPaneEl.querySelector('#aud-mute') as HTMLInputElement;
      muteEl.addEventListener('change', () => {
        this.cb.onChangeSound({ muted: muteEl.checked });
        this.renderSettingsPane();
      });
      this.contentPaneEl.querySelector('#btn-test-whip')!.addEventListener('click', () => this.cb.onTestSound('whip'));
      this.contentPaneEl.querySelector('#btn-test-splash')!.addEventListener('click', () => this.cb.onTestSound('splash'));
      this.contentPaneEl.querySelector('#btn-test-stomp')!.addEventListener('click', () => this.cb.onTestSound('stomp'));
    } else if (this.activeTab === 'controls') {
      const labels: Record<KeybindAction, string> = {
        moveLeft: 'Steer Left · 左移转向',
        moveRight: 'Steer Right · 右移转向',
        jump: 'Jump / Glide · 跳跃缓降',
        dodge: 'Water-Shift · 穿水闪避',
        skiff: 'Pogo Skiff · 乘伞突进 (30s)',
        timeStop: 'Time Stop · 敲伞时停 (60s)',
        phantom: 'Phantom · 化水虚影 (120s)',
        interact: 'Enter / Exit · 进入建筑',
      };
      this.contentPaneEl.innerHTML = `
        <h3 class="hp-heading">✦ CONTROLS · 按键操作 ✦</h3>
        <div class="hp-keybind-grid">
          ${KEYBIND_ORDER.map((action) => {
            const listening = this.listeningKeybind === action;
            const keyText = listening ? 'PRESS KEY…' : formatKeyCode(kb[action]);
            return `
              <div class="hp-kb-row">
                <span class="hp-kb-label">${labels[action]}</span>
                <button type="button" class="hp-kb-btn ${listening ? 'listening' : ''}" data-action="${action}">${keyText}</button>
              </div>
            `;
          }).join('')}
        </div>
        <div class="hp-mouse-note">
          LMB · 左键：3-Hit Diagonal Sweep (三连斜向横扫) &nbsp;|&nbsp; Hold RMB · 按住右键：0.22s Guard & 360° Aim &nbsp;|&nbsp; RMB + LMB：Heavy Thrust &nbsp;|&nbsp; S + A/D：Steer Pogo-Skiff (4.8s)
        </div>
      `;
      this.contentPaneEl.querySelectorAll<HTMLButtonElement>('.hp-kb-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.listeningKeybind = btn.dataset.action as KeybindAction;
          this.renderSettingsPane();
        });
      });
    } else {
      this.contentPaneEl.innerHTML = `
        <h3 class="hp-heading">✦ GAMEPLAY · 游戏选项 ✦</h3>
        <div class="hp-section">
          <div class="hp-row">
            <span class="hp-label">Vitality System · 生命机制</span>
            <span class="hp-badge">3 Silver Pocket-Watch Seals · 三击阵亡 (无精力条)</span>
          </div>
          <div class="hp-row">
            <span class="hp-label">Umbrella Guard Startup · 举伞前摇</span>
            <span class="hp-badge">0.22s Vulnerable Deploy · 精准防御反震</span>
          </div>
          <div class="hp-row">
            <span class="hp-label">Pogo-Skiff Steering · 乘伞操控</span>
            <span class="hp-badge">4.8s Free A/D Steering · 自由左右转向</span>
          </div>
          <div class="hp-row">
            <span class="hp-label">Interior Acoustics · 室内雨声遮挡</span>
            <span class="hp-badge">3-Tier Web Audio Lowpass · 室外/有窗/地下</span>
          </div>
        </div>
      `;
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

  private bindFullscreen(btnSel: string): void {
    const btn = this.contentPaneEl.querySelector(btnSel) as HTMLButtonElement | null;
    if (!btn) return;
    btn.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
      window.setTimeout(() => this.renderSettingsPane(), 180);
    });
  }
}
