import { HudSnapshot, LightingMode, WeatherMode } from '../types/game';
import { FOGBELL_ZONES, WORLD_MAX_X, WORLD_MIN_X } from '../world/WorldCollision';

export interface HudCallbacks {
  onSelectLighting: (mode: LightingMode) => void;
  onToggleAutoLighting: () => void;
  onSelectWeather: (mode: WeatherMode) => void;
  onToggleDof: () => void;
  onToggleMute: () => void;
  onTeleportZone: (x: number, lighting: LightingMode) => void;
  onResetCooldowns: () => void;
}

export class GameHUD {
  private readonly root: HTMLElement;
  private readonly cb: HudCallbacks;

  // Cached DOM references for 60fps zero-layout-thrash updates
  private hpFill!: HTMLElement;
  private staminaFill!: HTMLElement;
  private stanceText!: HTMLElement;
  private deployMeterWrap!: HTMLElement;
  private deployMeterFill!: HTMLElement;
  private aimReadout!: HTMLElement;

  private zoneBanner!: HTMLElement;
  private zoneBannerTitle!: HTMLElement;
  private zoneBannerSub!: HTMLElement;
  private zoneChip!: HTMLElement;
  private lastZoneId = '';
  private bannerHideTimeout: number | null = null;

  private timeStopBanner!: HTMLElement;
  private worldMarker!: HTMLElement;

  private skillSlots!: Record<'dodge' | 'skiff' | 'timestop' | 'phantom', {
    el: HTMLElement;
    mask: HTMLElement;
    cdText: HTMLElement;
  }>;

  private drawerPanel!: HTMLElement;
  private controlsBox!: HTMLElement;
  private lightButtons: Partial<Record<LightingMode, HTMLButtonElement>> = {};
  private weatherButtons: Partial<Record<WeatherMode, HTMLButtonElement>> = {};
  private autoLightBtn!: HTMLButtonElement;
  private dofBtn!: HTMLButtonElement;
  private muteBtn!: HTMLButtonElement;
  private uiHidden = false;

  constructor(container: HTMLElement, callbacks: HudCallbacks) {
    this.root = container;
    this.cb = callbacks;
    this.buildDom();
  }

  private buildDom(): void {
    this.root.innerHTML = `
      <!-- Top-Left: Glenn Winston Vitality & Umbrella Guard Status -->
      <section class="gothic-panel status-plate" aria-label="Protagonist Status">
        <div class="crest-badge" title="Glenn Winston · Retired Demon Hunter">
          <svg viewBox="0 0 36 36" fill="none" stroke="#d8bc88" stroke-width="1.4">
            <circle cx="15" cy="14" r="6.5" />
            <circle cx="15" cy="14" r="2.2" fill="#e8cfa0" stroke="none" opacity="0.65" />
            <path d="M21 17 C24 22, 22 28, 17 31" stroke-dasharray="2 2" />
            <path d="M7 29 L29 7" stroke-width="1.6" />
            <path d="M24 7 L29 7 L29 12" />
          </svg>
        </div>
        <div class="status-bars">
          <div class="status-name-row">
            <div class="status-name">格伦·温斯顿 <span>GLENN WINSTON</span></div>
          </div>
          <div class="bar-track"><div class="bar-fill hp" id="hud-hp-fill" style="width:100%"></div></div>
          <div class="bar-track stamina-track"><div class="bar-fill stamina" id="hud-stamina-fill" style="width:100%"></div></div>
          <div class="stance-row">
            <span class="stance-pill" id="hud-stance">✦ 收伞 · CLOSED</span>
            <span id="hud-deploy-wrap" style="display:none">
              <span class="deploy-meter"><span class="deploy-meter-fill" id="hud-deploy-fill"></span></span>
            </span>
            <span id="hud-aim-readout"></span>
          </div>
        </div>
      </section>

      <!-- Top-Center: Time Stop & Cinematic Zone Arrival Banner -->
      <div class="timestop-banner" id="hud-timestop-banner">✦ 敲伞时停 · TIME FROZEN <span id="hud-ts-sec">3.0s</span> ✦</div>

      <div class="zone-banner" id="hud-zone-banner">
        <div class="zone-banner-title" id="hud-zone-title"></div>
        <div class="zone-banner-rule"></div>
        <div class="zone-banner-sub" id="hud-zone-sub"></div>
      </div>

      <!-- Top-Right: Minimalist World & Atmosphere Showcase Drawer -->
      <div class="world-controls-wrap">
        <div class="gothic-panel top-bar-strip">
          <span class="zone-chip" id="hud-zone-chip">✦ 圣所大教堂广场</span>
          <button class="hud-btn" id="btn-drawer-toggle">✦ 场景与光影</button>
          <button class="hud-btn" id="btn-mute">音效: 开</button>
          <button class="hud-btn" id="btn-hide-ui" title="H">隐藏 UI</button>
        </div>

        <div class="gothic-panel drawer-panel hidden" id="hud-drawer-panel">
          <div>
            <div class="drawer-section-title">✦ 光照时段 · Atmosphere (1 / 2 / 3)</div>
            <div class="btn-row" id="row-lighting">
              <button class="hud-btn" data-light="overcast">1 浓雾阴天</button>
              <button class="hud-btn" data-light="twilight">2 暮霭黄昏</button>
              <button class="hud-btn" data-light="fullmoon">3 暴雨满月</button>
              <button class="hud-btn" id="btn-auto-light">区域联动</button>
            </div>
          </div>

          <div>
            <div class="drawer-section-title">✦ 天气与景深 · Weather (V) &amp; Bokeh DOF</div>
            <div class="btn-row" id="row-weather">
              <button class="hud-btn" data-weather="mist">轻雾</button>
              <button class="hud-btn" data-weather="heavy_fog">大雾</button>
              <button class="hud-btn" data-weather="drizzle">细雨</button>
              <button class="hud-btn" data-weather="storm_leaves">暴雨+红枫</button>
              <button class="hud-btn" id="btn-dof">景深: 开</button>
            </div>
          </div>

          <div>
            <div class="drawer-section-title">✦ 雾钟镇地标传送 · Fast Travel (7 Zones)</div>
            <div class="btn-row" id="row-zones"></div>
          </div>

          <div>
            <div class="drawer-section-title">✦ 动作测试工具 · Sandbox</div>
            <div class="btn-row">
              <button class="hud-btn" id="btn-reset-cd">重置技能冷却 · Reset Cooldowns [R]</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Bottom-Left: Ability Cooldown Medallions -->
      <div class="skill-dock">
        <div class="gothic-panel skill-slot ready" id="slot-dodge">
          <div class="skill-cd-mask"></div>
          <div class="skill-key">SPACE</div>
          <div class="skill-name-zh">穿水闪避</div>
          <div class="skill-name-en">Water-Shift</div>
          <div class="skill-cd-text"></div>
        </div>
        <div class="gothic-panel skill-slot ready" id="slot-skiff">
          <div class="skill-cd-mask"></div>
          <div class="skill-key">S</div>
          <div class="skill-name-zh">乘伞突进</div>
          <div class="skill-name-en">Skiff · 30s</div>
          <div class="skill-cd-text"></div>
        </div>
        <div class="gothic-panel skill-slot ready" id="slot-timestop">
          <div class="skill-cd-mask"></div>
          <div class="skill-key">E</div>
          <div class="skill-name-zh">敲伞时停</div>
          <div class="skill-name-en">Time Stop · 60s</div>
          <div class="skill-cd-text"></div>
        </div>
        <div class="gothic-panel skill-slot ready" id="slot-phantom">
          <div class="skill-cd-mask"></div>
          <div class="skill-key">Q</div>
          <div class="skill-name-zh">化水虚影</div>
          <div class="skill-name-en">Phantom · 120s</div>
          <div class="skill-cd-text"></div>
        </div>
      </div>

      <!-- Bottom-Center: Minimalist Map Progress Line -->
      <div class="world-progress-strip" title="Fogbell Town West-to-East Progress">
        <div class="world-progress-marker" id="hud-world-marker"></div>
      </div>

      <!-- Bottom-Right: Collapsible Controls Reference -->
      <aside class="gothic-panel controls-legend" id="hud-controls">
        <div class="controls-header" id="hud-controls-toggle">
          <span>✦ 绅士操作 · CONTROLS</span>
          <span>[TAB]</span>
        </div>
        <div class="controls-list">
          <kbd>A / D</kbd><span>优雅漫步 · Move</span>
          <kbd>W</kbd><span>跳跃 / 开伞缓降 · Jump &amp; Glide</span>
          <kbd>SPACE</kbd><span>穿水闪避 (无敌帧) · Water-Shift</span>
          <kbd>左键 LMB</kbd><span>雨伞三连横扫 · Sweep Combo</span>
          <kbd>按住右键</kbd><span>0.22s 开伞 / 360°瞄准防御</span>
          <kbd>右键+左键</kbd><span>快速收伞重刺 · Snap-Shut Thrust</span>
          <kbd>S / E / Q</kbd><span>乘伞突进 / 敲伞时停 / 化水虚影</span>
          <kbd>1-3 / V / R</kbd><span>时段 / 天气 / 重置技能冷却</span>
        </div>
      </aside>
    `;

    this.hpFill = this.root.querySelector('#hud-hp-fill')!;
    this.staminaFill = this.root.querySelector('#hud-stamina-fill')!;
    this.stanceText = this.root.querySelector('#hud-stance')!;
    this.deployMeterWrap = this.root.querySelector('#hud-deploy-wrap')!;
    this.deployMeterFill = this.root.querySelector('#hud-deploy-fill')!;
    this.aimReadout = this.root.querySelector('#hud-aim-readout')!;

    this.zoneBanner = this.root.querySelector('#hud-zone-banner')!;
    this.zoneBannerTitle = this.root.querySelector('#hud-zone-title')!;
    this.zoneBannerSub = this.root.querySelector('#hud-zone-sub')!;
    this.zoneChip = this.root.querySelector('#hud-zone-chip')!;
    this.timeStopBanner = this.root.querySelector('#hud-timestop-banner')!;
    this.worldMarker = this.root.querySelector('#hud-world-marker')!;

    this.drawerPanel = this.root.querySelector('#hud-drawer-panel')!;
    this.controlsBox = this.root.querySelector('#hud-controls')!;
    this.autoLightBtn = this.root.querySelector('#btn-auto-light')!;
    this.dofBtn = this.root.querySelector('#btn-dof')!;
    this.muteBtn = this.root.querySelector('#btn-mute')!;

    const bindSlot = (id: string) => {
      const el = this.root.querySelector<HTMLElement>(`#slot-${id}`)!;
      return {
        el,
        mask: el.querySelector<HTMLElement>('.skill-cd-mask')!,
        cdText: el.querySelector<HTMLElement>('.skill-cd-text')!,
      };
    };
    this.skillSlots = {
      dodge: bindSlot('dodge'),
      skiff: bindSlot('skiff'),
      timestop: bindSlot('timestop'),
      phantom: bindSlot('phantom'),
    };

    // Wire drawer & toggle buttons
    this.root.querySelector('#btn-drawer-toggle')!.addEventListener('click', () => {
      if (this.uiHidden) {
        this.toggleUiHidden();
        this.drawerPanel.classList.remove('hidden');
      } else {
        this.drawerPanel.classList.toggle('hidden');
      }
    });
    this.root.querySelector('#hud-controls-toggle')!.addEventListener('click', () => {
      this.controlsBox.classList.toggle('collapsed');
    });
    if (window.innerWidth < 980) {
      this.controlsBox.classList.add('collapsed');
    }
    this.root.querySelector('#btn-hide-ui')!.addEventListener('click', () => this.toggleUiHidden());
    this.muteBtn.addEventListener('click', () => this.cb.onToggleMute());
    this.dofBtn.addEventListener('click', () => this.cb.onToggleDof());
    this.autoLightBtn.addEventListener('click', () => this.cb.onToggleAutoLighting());
    this.root.querySelector('#btn-reset-cd')!.addEventListener('click', () => this.cb.onResetCooldowns());

    this.root.querySelectorAll<HTMLButtonElement>('[data-light]').forEach((btn) => {
      const mode = btn.dataset.light as LightingMode;
      this.lightButtons[mode] = btn;
      btn.addEventListener('click', () => this.cb.onSelectLighting(mode));
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-weather]').forEach((btn) => {
      const mode = btn.dataset.weather as WeatherMode;
      this.weatherButtons[mode] = btn;
      btn.addEventListener('click', () => this.cb.onSelectWeather(mode));
    });

    // Populate all 7 Fogbell Town fast-travel zones
    const zoneRow = this.root.querySelector('#row-zones')!;
    for (const z of FOGBELL_ZONES) {
      const b = document.createElement('button');
      b.className = 'hud-btn';
      b.textContent = z.nameZh;
      b.title = `${z.nameEn} (${z.subtitleEn})`;
      b.addEventListener('click', () => this.cb.onTeleportZone(z.spawnX, z.defaultLighting));
      zoneRow.appendChild(b);
    }
  }

  public toggleUiHidden(): void {
    this.uiHidden = !this.uiHidden;
    if (this.uiHidden) {
      this.drawerPanel.classList.add('hidden');
    }
    this.root.classList.toggle('hud-hidden', this.uiHidden);
    const btn = this.root.querySelector('#btn-hide-ui')!;
    btn.textContent = this.uiHidden ? '显示 UI' : '隐藏 UI';
  }

  public toggleControlsLegend(): void {
    this.controlsBox.classList.toggle('collapsed');
  }

  public showZoneBanner(nameZh: string, nameEn: string, subZh: string, subEn: string): void {
    this.zoneBannerTitle.textContent = `✦ ${nameZh} · ${nameEn} ✦`;
    this.zoneBannerSub.textContent = `${subZh}  |  ${subEn}`;
    this.zoneBanner.classList.add('visible');
    if (this.bannerHideTimeout !== null) window.clearTimeout(this.bannerHideTimeout);
    this.bannerHideTimeout = window.setTimeout(() => {
      this.zoneBanner.classList.remove('visible');
    }, 3400);
  }

  public update(s: HudSnapshot): void {
    this.hpFill.style.width = `${(s.hp / s.maxHp) * 100}%`;
    this.staminaFill.style.width = `${(s.stamina / s.maxStamina) * 100}%`;

    // Stance & Umbrella Guard Status
    this.stanceText.className = 'stance-pill';
    this.deployMeterWrap.style.display = 'none';
    this.aimReadout.textContent = '';

    if (s.timeStopRemaining > 0) {
      this.stanceText.textContent = `✦ 时停领域 · TIME STOP (${s.timeStopRemaining.toFixed(1)}s)`;
      this.stanceText.classList.add('invincible');
    } else if (s.isAqueousPhantom) {
      this.stanceText.textContent = `✦ 化水虚影 · PHANTOM (${s.aqueousRemaining.toFixed(1)}s)`;
      this.stanceText.classList.add('invincible');
    } else if (s.actionState === 'skiff') {
      this.stanceText.textContent = '✦ 乘伞突进 · SKIFF INVINCIBLE';
      this.stanceText.classList.add('invincible');
    } else if (s.actionState === 'dodge') {
      this.stanceText.textContent = '✦ 穿水闪避 · I-FRAMES';
      this.stanceText.classList.add('invincible');
    } else if (s.isGliding) {
      this.stanceText.textContent = '✦ 举伞缓降 · UMBRELLA GLIDE';
      this.stanceText.classList.add('active-guard');
    } else if (s.guardState === 'deploying') {
      this.stanceText.textContent = '✦ 展开中 · DEPLOYING';
      this.stanceText.classList.add('deploying');
      this.deployMeterWrap.style.display = 'inline-block';
      this.deployMeterFill.style.width = `${Math.round(s.guardWindupProgress * 100)}%`;
    } else if (s.guardState === 'active') {
      this.stanceText.textContent = '✦ 举伞防御 · ACTIVE GUARD';
      this.stanceText.classList.add('active-guard');
      this.aimReadout.textContent = `${Math.round((s.umbrellaAngle * 180) / Math.PI)}°`;
    } else if (s.actionState === 'heavy_thrust') {
      this.stanceText.textContent = '✦ 收伞重刺 · SNAP THRUST';
      this.stanceText.classList.add('deploying');
    } else {
      this.stanceText.textContent = s.isAirborne ? '✦ 腾跃 · AIRBORNE' : '✦ 收伞 · CLOSED';
    }

    // Time stop banner
    const tsActive = s.timeStopRemaining > 0;
    this.timeStopBanner.classList.toggle('active', tsActive);
    if (tsActive) {
      const secEl = this.timeStopBanner.querySelector('#hud-ts-sec');
      if (secEl) secEl.textContent = `${s.timeStopRemaining.toFixed(1)}s`;
    }

    // Zone arrival detection
    if (s.currentZone.id !== this.lastZoneId) {
      this.lastZoneId = s.currentZone.id;
      this.zoneChip.textContent = `✦ ${s.currentZone.nameZh}`;
      this.showZoneBanner(
        s.currentZone.nameZh,
        s.currentZone.nameEn,
        s.currentZone.subtitleZh,
        s.currentZone.subtitleEn
      );
    }

    // World progress marker
    const pct = ((s.playerX - WORLD_MIN_X) / (WORLD_MAX_X - WORLD_MIN_X)) * 100;
    this.worldMarker.style.left = `${Math.max(0, Math.min(100, pct))}%`;

    // Skill medallions
    this.updateSkillSlot(this.skillSlots.dodge, s.dodgeCooldown, 0.52, s.actionState === 'dodge');
    this.updateSkillSlot(this.skillSlots.skiff, s.skiffCooldown, s.skiffMaxCooldown, s.skiffRemaining > 0);
    this.updateSkillSlot(this.skillSlots.timestop, s.timeStopCooldown, s.timeStopMaxCooldown, s.timeStopRemaining > 0);
    this.updateSkillSlot(this.skillSlots.phantom, s.phantomCooldown, s.phantomMaxCooldown, s.aqueousRemaining > 0);

    // Drawer button highlights
    (['overcast', 'twilight', 'fullmoon'] as LightingMode[]).forEach((m) => {
      this.lightButtons[m]?.classList.toggle('active', s.lightingMode === m);
    });
    (['mist', 'heavy_fog', 'drizzle', 'storm_leaves'] as WeatherMode[]).forEach((m) => {
      this.weatherButtons[m]?.classList.toggle('active', s.weatherMode === m);
    });
    this.autoLightBtn.classList.toggle('active', s.autoLighting);
    this.dofBtn.classList.toggle('active', s.dofEnabled);
    this.dofBtn.textContent = s.dofEnabled ? '景深: 开' : '景深: 关';
    this.muteBtn.textContent = s.audioMuted ? '音效: 关' : '音效: 开';
  }

  private updateSkillSlot(
    slot: { el: HTMLElement; mask: HTMLElement; cdText: HTMLElement },
    cd: number,
    maxCd: number,
    isActive: boolean
  ): void {
    slot.el.classList.toggle('active-skill', isActive);
    slot.el.classList.toggle('on-cooldown', cd > 0.05 && !isActive);
    slot.el.classList.toggle('ready', cd <= 0.05 && !isActive);

    if (cd > 0.05 && !isActive) {
      const ratio = Math.min(1, cd / maxCd);
      slot.mask.style.height = `${ratio * 100}%`;
      slot.cdText.textContent = cd >= 10 ? `${Math.ceil(cd)}s` : `${cd.toFixed(1)}s`;
    } else {
      slot.mask.style.height = '0%';
      slot.cdText.textContent = '';
    }
  }
}
