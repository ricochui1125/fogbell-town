import { KeybindAction, KeybindMap, Language, SoundSettings, UserSettings } from '../types/game';

const STORAGE_KEY = 'fogbell_town_settings_v2';

export const DEFAULT_KEYBINDS: KeybindMap = {
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  jump: 'KeyW',
  dodge: 'Space',
  skiff: 'KeyS',
  timeStop: 'KeyE',
  phantom: 'KeyQ',
  interact: 'KeyF',
};

export const DEFAULT_SOUND: SoundSettings = {
  master: 0.85,
  rain: 0.85,
  sfx: 0.92,
  muted: false,
};

export function createDefaultSettings(): UserSettings {
  return {
    language: 'zh-CN',
    sound: { ...DEFAULT_SOUND },
    keybinds: { ...DEFAULT_KEYBINDS },
  };
}

export class SettingsStore {
  public data: UserSettings;

  constructor() {
    this.data = this.load();
  }

  private load(): UserSettings {
    const def = createDefaultSettings();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw) as Partial<UserSettings>;
      const lang: Language =
        parsed.language === 'zh-CN' || parsed.language === 'zh-TW' || parsed.language === 'en'
          ? parsed.language
          : def.language;
      const sound: SoundSettings = {
        master: clamp01(parsed.sound?.master, def.sound.master),
        rain: clamp01(parsed.sound?.rain, def.sound.rain),
        sfx: clamp01(parsed.sound?.sfx, def.sound.sfx),
        muted: Boolean(parsed.sound?.muted),
      };
      const keybinds: KeybindMap = { ...def.keybinds };
      if (parsed.keybinds) {
        for (const k of Object.keys(def.keybinds) as KeybindAction[]) {
          const val = parsed.keybinds[k];
          if (typeof val === 'string' && val.length > 0) keybinds[k] = val;
        }
      }
      return { language: lang, sound, keybinds };
    } catch {
      return def;
    }
  }

  public save(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota errors
    }
  }

  public setLanguage(lang: Language): void {
    this.data.language = lang;
    this.save();
  }

  public setSound(partial: Partial<SoundSettings>): void {
    this.data.sound = {
      ...this.data.sound,
      ...partial,
    };
    this.save();
  }

  public rebind(action: KeybindAction, newCode: string): void {
    if (!newCode || newCode === 'Escape') return;
    const prevCode = this.data.keybinds[action];
    // Swap cleanly if another action already used newCode
    for (const k of Object.keys(this.data.keybinds) as KeybindAction[]) {
      if (k !== action && this.data.keybinds[k] === newCode) {
        this.data.keybinds[k] = prevCode;
      }
    }
    this.data.keybinds[action] = newCode;
    this.save();
  }

  public restoreDefaults(): void {
    this.data = createDefaultSettings();
    this.save();
  }
}

function clamp01(v: unknown, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(0, Math.min(1, v));
}
