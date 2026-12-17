import { DoorwayActionKind, KeybindAction, Language, ResolutionPreset } from '../types/game';

export interface TranslationPack {
  gameTitle: string;
  protagonistName: string;
  settingsTitle: string;
  tabs: {
    sound: string;
    display: string;
    resolution: string;
    keybinds: string;
    language: string;
  };
  skillTooltips: {
    skiff: string;
    timeStop: string;
    phantom: string;
  };
  soundMaster: string;
  soundSfx: string;
  soundRain: string;
  soundMute: string;
  soundMutedOn: string;
  soundMutedOff: string;
  soundPreview: string;
  soundTestWhip: string;
  soundTestSplash: string;
  soundTestThump: string;
  displayDesc: string;
  fullscreen: string;
  windowed: string;
  resolutionDesc: string;
  resolutionAuto: string;
  resolutionActivePrefix: string;
  languageDesc: string;
  languageActivePrefix: string;
  keybindHint: string;
  pressKey: string;
  restoreDefaults: string;
  returnToGame: string;
  keybindLabels: Record<KeybindAction, string>;
  fixedBindings: {
    leftClickKey: string;
    leftClickLabel: string;
    rightClickKey: string;
    rightClickLabel: string;
    escKey: string;
    escLabel: string;
  };
  doorActions: Record<DoorwayActionKind, string>;
  places: Record<string, { title: string; subtitle: string }>;
  doorTargets: Record<string, string>;
}

/**
 * STRICTLY SINGLE-LANGUAGE TRANSLATIONS:
 * When `lang === 'en'`, ONLY English text is rendered across HUD, prompts, CD tooltips, and Settings.
 * When `lang === 'zh'`, ONLY Simplified Chinese text is rendered across HUD, prompts, CD tooltips, and Settings.
 */
export const TRANSLATIONS: Record<Language, TranslationPack> = {
  zh: {
    gameTitle: '雾钟镇：深渊挽歌',
    protagonistName: '格伦·温斯顿',
    settingsTitle: '设置',
    tabs: {
      sound: '声音',
      display: '显示模式',
      resolution: '分辨率',
      keybinds: '按键',
      language: '语言',
    },
    skillTooltips: {
      skiff: '乘伞突进 · 30秒冷却',
      timeStop: '敲伞时停 · 60秒冷却',
      phantom: '化水虚影 · 120秒冷却',
    },
    soundMaster: '主音量',
    soundSfx: '音效音量',
    soundRain: '雨声环境',
    soundMute: '静音',
    soundMutedOn: '已静音',
    soundMutedOff: '开启',
    soundPreview: '音效试听',
    soundTestWhip: '挥伞',
    soundTestSplash: '水花',
    soundTestThump: '敲地',
    displayDesc: '切换沉浸全屏模式或窗口化显示',
    fullscreen: '全屏',
    windowed: '窗口化',
    resolutionDesc: '选择渲染分辨率预设或自动匹配当前屏幕',
    resolutionAuto: '自动',
    resolutionActivePrefix: '当前输出',
    languageDesc: '切换游戏界面、提示与菜单的显示语言',
    languageActivePrefix: '当前语言',
    keybindHint: '点击按键槽后按新键重绑',
    pressKey: '请按键…',
    restoreDefaults: '恢复默认',
    returnToGame: '返回',
    keybindLabels: {
      moveLeft: '向左移动 / 转向',
      moveRight: '向右移动 / 转向',
      jump: '跳跃 / 开伞缓降',
      dodge: '穿水闪避',
      skiff: '乘伞突进（30秒）',
      timeStop: '敲伞时停（60秒）',
      phantom: '化水虚影（120秒）',
      interact: '进入 / 离开建筑',
    },
    fixedBindings: {
      leftClickKey: '左键',
      leftClickLabel: '三连收伞横扫',
      rightClickKey: '按住右键',
      rightClickLabel: '举伞防御 / 右键+左键重刺',
      escKey: 'ESC',
      escLabel: '打开 / 关闭设置',
    },
    doorActions: {
      enter: '进入',
      exit: '离开',
      descend: '潜入',
      ascend: '返回地面',
    },
    places: {
      harbor: { title: '雾隐旧港与栈桥', subtitle: '海雾弥漫的潮湿木栈与旧港石堤' },
      avenue: { title: '积水石板街与旧城区', subtitle: '三十年未曾停歇的温热暴雨' },
      gazebo_walk: { title: '水岸长街与青铜凉亭', subtitle: '满月运河畔的氧化青铜喷泉穹顶' },
      cathedral_plaza: { title: '圣所大教堂广场', subtitle: '风雨教会正门与琥珀金彩绘玻璃' },
      aqueduct_row: { title: '逆流暗渠与炼金通道', subtitle: '违背重力向上奔涌的雨渠与地窖铁门' },
      bell_tower: { title: '锈蚀钟楼与水车庭院', subtitle: '雨动水车与沉默的青铜雾钟' },
      abyssal_cliff: { title: '深渊海崖观潮台', subtitle: '满月暴风之下的无尽深渊海' },
      tenement_interior: { title: '废弃旧宅室内', subtitle: '高窗外雨声低沉 · 炉火余烬未熄' },
      cathedral_nave: { title: '圣所大教堂 · 中殿', subtitle: '琥珀金彩窗映雨痕 · 圣坛静默无声' },
      alchemical_lab: { title: '地下炼金实验室', subtitle: '无窗深层地窖 · 隔绝风雨仅闻滴水' },
      bell_tower_interior: { title: '锈蚀钟楼内部', subtitle: '高窗风暴低鸣 · 古钟静悬高穹' },
    },
    doorTargets: {
      tenement: '废弃旧宅',
      cathedral: '圣所大教堂',
      lab: '地下炼金实验室',
      belltower: '锈蚀钟楼',
      avenue: '积水石板街',
      plaza: '圣所大教堂广场',
      aqueduct: '逆流暗渠',
      courtyard: '钟楼庭院',
    },
  },
  en: {
    gameTitle: 'Fogbell Town: Elegy of the Deep',
    protagonistName: 'Glenn Winston',
    settingsTitle: 'SETTINGS',
    tabs: {
      sound: 'Sound',
      display: 'Display Mode',
      resolution: 'Resolution',
      keybinds: 'Keybinds',
      language: 'Language',
    },
    skillTooltips: {
      skiff: 'Umbrella Pogo Glide · 30s CD',
      timeStop: 'Cane-Tap Time Stop · 60s CD',
      phantom: 'Aqueous Phantom · 120s CD',
    },
    soundMaster: 'Master Volume',
    soundSfx: 'SFX Volume',
    soundRain: 'Rain Ambience',
    soundMute: 'Mute Audio',
    soundMutedOn: 'Muted',
    soundMutedOff: 'On',
    soundPreview: 'Preview Clips',
    soundTestWhip: 'Swish',
    soundTestSplash: 'Splash',
    soundTestThump: 'Thump',
    displayDesc: 'Toggle between immersive fullscreen and windowed display',
    fullscreen: 'Fullscreen',
    windowed: 'Windowed',
    resolutionDesc: 'Choose an internal render preset or match your display automatically',
    resolutionAuto: 'Auto',
    resolutionActivePrefix: 'Active Output',
    languageDesc: 'Choose the display language for HUD, prompts, and menus',
    languageActivePrefix: 'Current Language',
    keybindHint: 'Click a slot and press any key to rebind',
    pressKey: 'Press key…',
    restoreDefaults: 'Restore Defaults',
    returnToGame: 'Return',
    keybindLabels: {
      moveLeft: 'Move / Steer Left',
      moveRight: 'Move / Steer Right',
      jump: 'Jump / Umbrella Glide',
      dodge: 'Water-Shift Dodge',
      skiff: 'Umbrella Pogo (30s)',
      timeStop: 'Time Stop Stomp (60s)',
      phantom: 'Aqueous Phantom (120s)',
      interact: 'Enter / Exit Door',
    },
    fixedBindings: {
      leftClickKey: 'Left Click',
      leftClickLabel: '3-Hit Closed Sweep',
      rightClickKey: 'Right Click',
      rightClickLabel: 'Hold Guard / Heavy Thrust',
      escKey: 'ESC',
      escLabel: 'Open / Close Settings',
    },
    doorActions: {
      enter: 'Enter',
      exit: 'Exit',
      descend: 'Descend',
      ascend: 'Ascend',
    },
    places: {
      harbor: { title: 'Mist-Veiled Harbor & Pier', subtitle: 'Damp Timber Walkways & Old Sea Quay' },
      avenue: { title: 'Flooded Cobblestone Avenue', subtitle: 'Thirty Years of Endless Warm Rain' },
      gazebo_walk: { title: 'Waterfront Copper Gazebo', subtitle: 'Verdigris Dome & Moonlit Canal Fountain' },
      cathedral_plaza: { title: 'Sanctum Cathedral Plaza', subtitle: 'Wind & Rain Church & Amber Stained Glass' },
      aqueduct_row: { title: 'Reverse-Flow Aqueduct', subtitle: 'Upward-Rushing Canals & Cellar Hatch' },
      bell_tower: { title: 'Rusted Bell Tower', subtitle: 'Rain-Driven Waterwheel & Bronze Fogbell' },
      abyssal_cliff: { title: 'Abyssal Cliff Overlook', subtitle: 'Tempestuous Sea Beneath the Full Moon' },
      tenement_interior: { title: 'Abandoned Tenement', subtitle: 'Muffled Storm Outside & Dying Hearth Embers' },
      cathedral_nave: { title: 'Sanctum Cathedral Nave', subtitle: 'Amber Stained Glass in Muffled Rain' },
      alchemical_lab: { title: 'Subterranean Alchemical Lab', subtitle: 'Windowless Vault Silent of Rain' },
      bell_tower_interior: { title: 'Rusted Bell Tower Belfry', subtitle: 'Muffled Storm Wind & Silent Bronze Bell' },
    },
    doorTargets: {
      tenement: 'Abandoned Tenement',
      cathedral: 'Sanctum Cathedral',
      lab: 'Alchemical Lab',
      belltower: 'Rusted Bell Tower',
      avenue: 'Cobblestone Avenue',
      plaza: 'Cathedral Plaza',
      aqueduct: 'Reverse Aqueduct',
      courtyard: 'Bell Courtyard',
    },
  },
};

export function formatResolutionLabel(preset: ResolutionPreset, lang: Language): string {
  if (preset === 'auto') return TRANSLATIONS[lang].resolutionAuto;
  return preset.replace('x', ' × ');
}

export function formatKeyCode(code: string): string {
  if (code === 'Space') return 'SPACE';
  if (code.startsWith('Key')) return code.slice(3).toUpperCase();
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'ArrowLeft') return '←';
  if (code === 'ArrowRight') return '→';
  if (code === 'ArrowUp') return '↑';
  if (code === 'ArrowDown') return '↓';
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'SHIFT';
  if (code === 'ControlLeft' || code === 'ControlRight') return 'CTRL';
  if (code === 'AltLeft' || code === 'AltRight') return 'ALT';
  if (code === 'Tab') return 'TAB';
  if (code === 'Enter') return 'ENTER';
  return code.toUpperCase().slice(0, 6);
}
