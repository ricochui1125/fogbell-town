import {
  DoorwayActionKind,
  KeybindAction,
  Language,
  ResolutionPreset,
  StageActGroup,
  StageId,
} from '../types/game';

export interface TranslationPack {
  gameTitle: string;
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
  boothActivateAction: string;
  boothTravelAction: string;
  boothPropName: string;
  fastTravelTitle: string;
  fastTravelSubtitle: string;
  fastTravelCurrent: string;
  fastTravelDevNote: string;
  fastTravelClose: string;
  toastBoothActivated: string;
  toastDevOn: string;
  toastDevOff: string;
  actGroups: Record<StageActGroup, string>;
  stages: Record<StageId, { title: string; subtitle: string }>;
}

/**
 * STRICTLY SINGLE-LANGUAGE TRANSLATIONS:
 * When `lang === 'en'`, ONLY English text is rendered across HUD, prompts, Fast Travel, and Settings.
 * When `lang === 'zh'`, ONLY Simplified Chinese text is rendered across HUD, prompts, Fast Travel, and Settings.
 */
export const TRANSLATIONS: Record<Language, TranslationPack> = {
  zh: {
    gameTitle: '雾钟镇：深渊挽歌',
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
      interact: '交互 / 切换区域',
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
      descend: '下行至',
      ascend: '登上',
      travel: '前往',
    },
    boothActivateAction: '激活',
    boothTravelAction: '传送',
    boothPropName: '黑色英式电话亭',
    fastTravelTitle: '电话亭快速传送',
    fastTravelSubtitle: '选择已激活的黑色电话亭即可立刻前往',
    fastTravelCurrent: '当前位置',
    fastTravelDevNote: '开发者模式已启用 · 全部 14 处电话亭已解锁',
    fastTravelClose: '关闭',
    toastBoothActivated: '黑色电话亭已激活 · 重生点已记录 · 生命已恢复',
    toastDevOn: '开发者模式已开启（全传送点 · 无冷却 · 无限生命）',
    toastDevOff: '开发者模式已关闭',
    actGroups: {
      act1: '第一幕 · 雾钟镇外城',
      cathedral: '圣所大教堂 · 主殿与上层',
      basement: '大教堂地下建筑群',
      summit: '至高圣坛与最深处',
    },
    stages: {
      map1_entry_plaza: { title: '镇口积水广场', subtitle: '永不停歇的温热暴雨笼罩着雾钟镇入口' },
      map2_harbor_pier: { title: '雾隐旧港栈桥', subtitle: '海雾深处潮湿腐朽的旧码头与木栈道' },
      map3_flooded_avenue: { title: '积水石板街与旧宅区', subtitle: '废弃的维多利亚连排公寓与湿滑石板大道' },
      map4_mariners_tenement: { title: '旧水手公寓', subtitle: '窗外暴雨绵绵 · 室内余烬微明' },
      map5_fish_market: { title: '下沉鱼市与逆流排水广场', subtitle: '排水暗渠正违背重力朝大教堂方向涌流' },
      map6_cathedral_steps: { title: '大教堂石阶广场', subtitle: '满月风暴下的圣所大教堂宏伟正门' },
      map7_cathedral_nave: { title: '圣所大教堂 · 主殿', subtitle: '琥珀金彩窗映雨痕 · 通往钟楼、圣物室与地窖的中枢大厅' },
      map8_bell_tower: { title: '锈蚀钟楼', subtitle: '高窗风暴低鸣 · 氧化青铜巨钟悬于穹顶' },
      map9_crimson_reliquary: { title: '绯红圣物室', subtitle: '隔绝风雨的无窗秘窟 · 尘封的珊瑚圣器与早期档案' },
      map10_b1_cistern: { title: 'B1 · 逆流蓄水池', subtitle: '大教堂地底无窗水库 · 逆流排水管轰鸣低回' },
      map11_b2_labs: { title: 'B2 · 炼金与人体实验区', subtitle: '沸腾的神血蒸馏罐与冰冷的炼金手术廊' },
      map12_b3_vault: { title: 'B3 · 十月培养库', subtitle: '排列着十月陈酿玻璃培养柱的幽暗地下长廊' },
      map13_high_altar: { title: '至高圣坛', subtitle: '碎裂穹顶直面满月狂风骤雨 · 教皇王座屹立其上' },
      map14_b4_reservoir: { title: 'B4 · 深渊水库', subtitle: '圣坛正下方的幽深海窟 · 符文锁链束缚着沉眠古神' },
    },
  },
  en: {
    gameTitle: 'Fogbell Town: Elegy of the Deep',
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
      interact: 'Interact / Travel',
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
      exit: 'Exit to',
      descend: 'Descend to',
      ascend: 'Ascend to',
      travel: 'Proceed to',
    },
    boothActivateAction: 'Activate',
    boothTravelAction: 'Fast Travel',
    boothPropName: 'Black Telephone Booth',
    fastTravelTitle: 'TELEPHONE BOOTH FAST TRAVEL',
    fastTravelSubtitle: 'Select an unlocked telephone booth to travel immediately',
    fastTravelCurrent: 'Current',
    fastTravelDevNote: 'Developer Mode Active · All 14 Telephone Booths Unlocked',
    fastTravelClose: 'Close',
    toastBoothActivated: 'Telephone Booth Activated · Checkpoint Saved & Health Restored',
    toastDevOn: 'Developer Mode Enabled (All Booths · 0s CD · Infinite HP)',
    toastDevOff: 'Developer Mode Disabled',
    actGroups: {
      act1: 'Act I · Exterior Fogbell Town',
      cathedral: 'Sanctum Cathedral · Hub & Upper Wings',
      basement: 'Cathedral Basement Complex',
      summit: 'Summit & Abyssal Depths',
    },
    stages: {
      map1_entry_plaza: { title: 'Town Entry & Flooded Plaza', subtitle: 'Thirty Years of Endless Warm Coastal Rain' },
      map2_harbor_pier: { title: 'Harbor Pier', subtitle: 'Rain-Soaked Timber Docks Shrouded in Sea Mist' },
      map3_flooded_avenue: { title: 'Flooded Avenue & Tenements', subtitle: 'Drenched Cobblestone Street & Abandoned Lodgings' },
      map4_mariners_tenement: { title: "Mariners' Tenement", subtitle: 'Muffled Storm Outside & Dying Hearth Embers' },
      map5_fish_market: { title: 'Sunken Fish Market & Reverse Drains', subtitle: 'Drainage Channels Flowing Upward Toward the Cathedral' },
      map6_cathedral_steps: { title: 'Cathedral Grand Steps', subtitle: 'Tempestuous Moonlit Approach to Sanctum Cathedral' },
      map7_cathedral_nave: { title: 'Cathedral Main Nave', subtitle: 'Amber Stained Glass in Muffled Rain · Central Hub Hall' },
      map8_bell_tower: { title: 'Rusted Bell Tower', subtitle: 'Storm-Lashed Belfry & Silent Oxidized Bronze Fogbell' },
      map9_crimson_reliquary: { title: 'Crimson Reliquary', subtitle: 'Windowless Vault of Calcified Coral & Early Archives' },
      map10_b1_cistern: { title: 'B1: Inverted Cistern', subtitle: 'Windowless Subterranean Vault & Upward Drainpipes' },
      map11_b2_labs: { title: 'B2: Distillation & Experimentation Labs', subtitle: 'Boiling God-Blood Vats & Forgotten Surgical Wards' },
      map12_b3_vault: { title: 'B3: Ten-Month Incubation Vault', subtitle: 'Arched Crypt Lined with Aging Glass Cylinders' },
      map13_high_altar: { title: 'High Altar', subtitle: 'Shattered Vault Open to the Stormy Full Moon' },
      map14_b4_reservoir: { title: 'B4: Abyssal Reservoir', subtitle: 'Subterranean Sea Cavern of the Chained Old God' },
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
