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
    mapTravel: string;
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
  mapMenuTitle: string;
  mapMenuSubtitle: string;
  mapMenuCurrent: string;
  mapMenuLocked: string;
  mapMenuDevNote: string;
  mapMenuClose: string;
  toastStageDiscovered: string;
  toastCombatMapLocked: string;
  toastDevOn: string;
  toastDevOff: string;
  enemyNames: {
    drowned_walker: string;
  };
  enemyStunnedTag: string;
  issenCallout: string;
  toastEnemyDefeated: string;
  toastGlennFallen: string;
  actGroups: Record<StageActGroup, string>;
  stages: Record<StageId, { title: string; subtitle: string }>;
}

/**
 * STRICTLY SINGLE-LANGUAGE TRANSLATIONS (`zh` 简体中文 | `zh-TW` 繁體中文 | `en` English):
 * Displays strictly ONE language at a time across HUD, prompts, World Map Travel, and Settings.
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
      mapTravel: '世界地图传送 · 非战斗可用',
    },
    soundMaster: '主音量',
    soundSfx: '音效音量',
    soundRain: '环境与音乐',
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
      mapTravel: '世界地图传送',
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
      sail: '登船前往',
    },
    mapMenuTitle: '雾钟镇 · 世界地图传送',
    mapMenuSubtitle: '首次抵达区域后解锁传送 · 战斗中无法使用',
    mapMenuCurrent: '当前位置',
    mapMenuLocked: '未探索',
    mapMenuDevNote: '开发者模式已启用 · 全部 14 处区域已解锁',
    mapMenuClose: '关闭',
    toastStageDiscovered: '已记录新区域至世界地图',
    toastCombatMapLocked: '战斗中无法使用地图传送',
    toastDevOn: '开发者模式已开启（全地图解锁 · 无冷却 · 无限生命）',
    toastDevOff: '开发者模式已关闭',
    enemyNames: {
      drowned_walker: '溺亡行者 · 暗潮水刃刺客',
    },
    enemyStunnedTag: '破势眩晕',
    issenCallout: '一闪 · 破势',
    toastEnemyDefeated: '已斩杀 · 溺亡行者消散于雨雾之中',
    toastGlennFallen: '三枚银怀表悉数碎裂 · 重归镇口广场',
    actGroups: {
      act1: '第一幕 · 雾钟镇外城',
      cathedral: '圣所大教堂 · 主殿与上层',
      basement: '大教堂地下建筑群',
      summit: '至高圣坛与最深处',
    },
    stages: {
      map1_entry_plaza: { title: '镇口积水广场', subtitle: '永不停歇的温热暴雨笼罩着雾钟镇入口与旧码头' },
      map2_harbor_pier: { title: '雾隐旧港栈桥', subtitle: '海雾深处潮湿腐朽的旧码头与木栈道' },
      map3_flooded_avenue: { title: '积水石板街与旧宅区', subtitle: '废弃的维多利亚连排公寓与湿滑石板大道' },
      map4_mariners_tenement: { title: '旧水手公寓', subtitle: '窗外暴雨绵绵 · 室内余烬微明' },
      map5_fish_market: { title: '下沉鱼市与逆流排水广场', subtitle: '石造引水渠与潮湿鱼市向大教堂延伸' },
      map6_cathedral_steps: { title: '大教堂石阶广场', subtitle: '满月风暴下的圣所大教堂宏伟正门' },
      map7_cathedral_nave: { title: '圣所大教堂 · 主殿', subtitle: '琥珀金彩窗映雨痕 · 通往钟楼、圣物室与地窖的中枢大厅' },
      map8_bell_tower: { title: '锈蚀钟楼', subtitle: '高窗风暴低鸣 · 氧化青铜巨钟悬于穹顶' },
      map9_crimson_reliquary: { title: '绯红圣物室', subtitle: '隔绝风雨的无窗秘窟 · 尘封的圣器与早期档案' },
      map10_b1_cistern: { title: 'B1 · 逆流蓄水池', subtitle: '大教堂地底无窗水库 · 幽深石窟水声低回' },
      map11_b2_labs: { title: 'B2 · 炼金与人体实验区', subtitle: '沸腾的蒸馏罐与冰冷的炼金手术廊' },
      map12_b3_vault: { title: 'B3 · 十月培养库', subtitle: '排列着十月陈酿玻璃培养柱的幽暗地下长廊' },
      map13_high_altar: { title: '至高圣坛', subtitle: '碎裂穹顶直面满月狂风骤雨 · 教皇王座屹立其上' },
      map14_b4_reservoir: { title: 'B4 · 深渊水库', subtitle: '圣坛正下方的幽深海窟 · 巨型铁链横亘暗潮之上' },
    },
  },
  'zh-TW': {
    gameTitle: '霧鐘鎮：深淵輓歌',
    settingsTitle: '設定',
    tabs: {
      sound: '聲音',
      display: '顯示模式',
      resolution: '解析度',
      keybinds: '按鍵',
      language: '語言',
    },
    skillTooltips: {
      skiff: '乘傘突進 · 30秒冷卻',
      timeStop: '敲傘時停 · 60秒冷卻',
      phantom: '化水虛影 · 120秒冷卻',
      mapTravel: '世界地圖傳送 · 非戰鬥可用',
    },
    soundMaster: '主音量',
    soundSfx: '音效音量',
    soundRain: '環境與音樂',
    soundMute: '靜音',
    soundMutedOn: '已靜音',
    soundMutedOff: '開啟',
    displayDesc: '切換沉浸全螢幕模式或視窗化顯示',
    fullscreen: '全螢幕',
    windowed: '視窗化',
    resolutionDesc: '選擇渲染解析度預設或自動配合目前螢幕',
    resolutionAuto: '自動',
    resolutionActivePrefix: '目前輸出',
    languageDesc: '切換遊戲介面、提示與選單的顯示語言',
    languageActivePrefix: '目前語言',
    keybindHint: '點擊按鍵槽後按新鍵重綁',
    pressKey: '請按鍵…',
    restoreDefaults: '恢復預設',
    returnToGame: '返回',
    keybindLabels: {
      moveLeft: '向左移動 / 轉向',
      moveRight: '向右移動 / 轉向',
      jump: '跳躍 / 開傘緩降',
      dodge: '穿水閃避',
      skiff: '乘傘突進（30秒）',
      timeStop: '敲傘時停（60秒）',
      phantom: '化水虛影（120秒）',
      mapTravel: '世界地圖傳送',
      interact: '互動 / 切換區域',
    },
    fixedBindings: {
      leftClickKey: '左鍵',
      leftClickLabel: '三連收傘橫掃',
      rightClickKey: '按住右鍵',
      rightClickLabel: '舉傘防禦 / 右鍵+左鍵重刺',
      escKey: 'ESC',
      escLabel: '開啟 / 關閉設定',
    },
    doorActions: {
      enter: '進入',
      exit: '離開',
      descend: '下行至',
      ascend: '登上',
      travel: '前往',
      sail: '登船前往',
    },
    mapMenuTitle: '霧鐘鎮 · 世界地圖傳送',
    mapMenuSubtitle: '首次抵達區域後解鎖傳送 · 戰鬥中無法使用',
    mapMenuCurrent: '目前位置',
    mapMenuLocked: '未探索',
    mapMenuDevNote: '開發者模式已啟用 · 全部 14 處區域已解鎖',
    mapMenuClose: '關閉',
    toastStageDiscovered: '已記錄新區域至世界地圖',
    toastCombatMapLocked: '戰鬥中無法使用地圖傳送',
    toastDevOn: '開發者模式已開啟（全地圖解鎖 · 無冷卻 · 無限生命）',
    toastDevOff: '開發者模式已關閉',
    enemyNames: {
      drowned_walker: '溺亡行者 · 暗潮水刃刺客',
    },
    enemyStunnedTag: '破勢暈眩',
    issenCallout: '一閃 · 破勢',
    toastEnemyDefeated: '已斬殺 · 溺亡行者消散於雨霧之中',
    toastGlennFallen: '三枚銀懷錶悉數碎裂 · 重歸鎮口廣場',
    actGroups: {
      act1: '第一幕 · 霧鐘鎮外城',
      cathedral: '聖所大教堂 · 主殿與上層',
      basement: '大教堂地下建築群',
      summit: '至高聖壇與最深處',
    },
    stages: {
      map1_entry_plaza: { title: '鎮口積水廣場', subtitle: '永不停歇的溫熱暴雨籠罩著霧鐘鎮入口與舊碼頭' },
      map2_harbor_pier: { title: '霧隱舊港棧橋', subtitle: '海霧深處潮濕腐朽的舊碼頭與木棧道' },
      map3_flooded_avenue: { title: '積水石板街與舊宅區', subtitle: '廢棄的維多利亞連排公寓與濕滑石板大道' },
      map4_mariners_tenement: { title: '舊水手公寓', subtitle: '窗外暴雨綿綿 · 室內餘燼微明' },
      map5_fish_market: { title: '下沉魚市與逆流排水廣場', subtitle: '石造引水渠與潮濕魚市向大教堂延伸' },
      map6_cathedral_steps: { title: '大教堂石階廣場', subtitle: '滿月風暴下的聖所大教堂宏偉正門' },
      map7_cathedral_nave: { title: '聖所大教堂 · 主殿', subtitle: '琥珀金彩窗映雨痕 · 通往鐘樓、聖物室與地窖的中樞大廳' },
      map8_bell_tower: { title: '鏽蝕鐘樓', subtitle: '高窗風暴低鳴 · 氧化青銅巨鐘懸於穹頂' },
      map9_crimson_reliquary: { title: '緋紅聖物室', subtitle: '隔絕風雨的無窗秘窟 · 塵封的聖器與早期檔案' },
      map10_b1_cistern: { title: 'B1 · 逆流蓄水池', subtitle: '大教堂地底無窗水庫 · 幽深石窟水聲低迴' },
      map11_b2_labs: { title: 'B2 · 煉金與人體實驗區', subtitle: '沸騰的蒸餾罐與冰冷的煉金手術廊' },
      map12_b3_vault: { title: 'B3 · 十月培養庫', subtitle: '排列著十月陳釀玻璃培養柱的幽暗地下長廊' },
      map13_high_altar: { title: '至高聖壇', subtitle: '碎裂穹頂直面滿月狂風驟雨 · 教皇王座屹立其上' },
      map14_b4_reservoir: { title: 'B4 · 深淵水庫', subtitle: '聖壇正下方的幽深海窟 · 巨型鐵鍊橫亙暗潮之上' },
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
      mapTravel: 'World Map Travel · Out of Combat',
    },
    soundMaster: 'Master Volume',
    soundSfx: 'SFX Volume',
    soundRain: 'Ambience & Music',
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
      mapTravel: 'World Map Travel',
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
      sail: 'Board Ship —',
    },
    mapMenuTitle: 'FOGBELL TOWN · WORLD MAP',
    mapMenuSubtitle: 'Visit a region once to unlock fast travel · Unavailable during combat',
    mapMenuCurrent: 'Current',
    mapMenuLocked: 'Locked',
    mapMenuDevNote: 'Developer Mode Active · All 14 Regions Unlocked',
    mapMenuClose: 'Close',
    toastStageDiscovered: 'New region recorded on your World Map',
    toastCombatMapLocked: 'Cannot use Map Travel during combat',
    toastDevOn: 'Developer Mode Enabled (All Maps · 0s CD · Infinite HP)',
    toastDevOff: 'Developer Mode Disabled',
    enemyNames: {
      drowned_walker: 'THE DROWNED WALKER',
    },
    enemyStunnedTag: 'STUNNED',
    issenCallout: 'ISSEN · STUNNED',
    toastEnemyDefeated: 'The Drowned Walker dissolves into the rain',
    toastGlennFallen: 'All 3 Silver Pocket-Watches Shattered · Returning to Entry Plaza',
    actGroups: {
      act1: 'Act I · Exterior Fogbell Town',
      cathedral: 'Sanctum Cathedral · Hub & Upper Wings',
      basement: 'Cathedral Basement Complex',
      summit: 'Summit & Abyssal Depths',
    },
    stages: {
      map1_entry_plaza: { title: 'Town Entry & Flooded Plaza', subtitle: 'Thirty Years of Endless Warm Rain & Old Harbor Quay' },
      map2_harbor_pier: { title: 'Harbor Pier', subtitle: 'Rain-Soaked Timber Docks Shrouded in Sea Mist' },
      map3_flooded_avenue: { title: 'Flooded Avenue & Tenements', subtitle: 'Drenched Cobblestone Street & Abandoned Lodgings' },
      map4_mariners_tenement: { title: "Mariners' Tenement", subtitle: 'Muffled Storm Outside & Dying Hearth Embers' },
      map5_fish_market: { title: 'Sunken Fish Market & Reverse Drains', subtitle: 'Weathered Stone Aqueducts & Flooded Market Bays' },
      map6_cathedral_steps: { title: 'Cathedral Grand Steps', subtitle: 'Tempestuous Moonlit Approach to Sanctum Cathedral' },
      map7_cathedral_nave: { title: 'Cathedral Main Nave', subtitle: 'Amber Stained Glass in Muffled Rain · Central Hub Hall' },
      map8_bell_tower: { title: 'Rusted Bell Tower', subtitle: 'Storm-Lashed Belfry & Silent Oxidized Bronze Fogbell' },
      map9_crimson_reliquary: { title: 'Crimson Reliquary', subtitle: 'Windowless Vault of Crimson Drapes & Early Archives' },
      map10_b1_cistern: { title: 'B1: Inverted Cistern', subtitle: 'Windowless Subterranean Vault & Echoing Stone Cascades' },
      map11_b2_labs: { title: 'B2: Distillation & Experimentation Labs', subtitle: 'Alchemical Distillation Vats & Forgotten Surgical Wards' },
      map12_b3_vault: { title: 'B3: Ten-Month Incubation Vault', subtitle: 'Arched Crypt Lined with Aging Glass Cylinders' },
      map13_high_altar: { title: 'High Altar', subtitle: 'Shattered Vault Open to the Stormy Full Moon' },
      map14_b4_reservoir: { title: 'B4: Abyssal Reservoir', subtitle: 'Subterranean Sea Cavern & Giant Chains Beneath the Altar' },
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
