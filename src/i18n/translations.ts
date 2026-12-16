import { DoorwayActionKind, KeybindAction, Language } from '../types/game';

export interface TranslationPack {
  gameTitle: string;
  protagonistName: string;
  settingsTitle: string;
  tabLanguage: string;
  tabSound: string;
  tabKeybinds: string;
  languageDesc: string;
  soundMaster: string;
  soundRain: string;
  soundSfx: string;
  soundMute: string;
  soundTestWhip: string;
  soundTestStomp: string;
  keybindsDesc: string;
  pressAnyKey: string;
  restoreDefaults: string;
  closeSettings: string;
  openSettingsHint: string;
  skillReady: string;
  skills: Record<'dodge' | 'skiff' | 'timeStop' | 'phantom', string>;
  keybindLabels: Record<KeybindAction, string>;
  doorActions: Record<DoorwayActionKind, string>;
  places: Record<string, { title: string; subtitle: string }>;
  doorTargets: Record<string, string>;
}

export const TRANSLATIONS: Record<Language, TranslationPack> = {
  'zh-CN': {
    gameTitle: '雾钟镇：深渊挽歌',
    protagonistName: '格伦·温斯顿',
    settingsTitle: '设置',
    tabLanguage: '语言',
    tabSound: '声音',
    tabKeybinds: '按键绑定',
    languageDesc: '选择界面显示语言（仅显示单一语言）',
    soundMaster: '主音量',
    soundRain: '雨声与环境音',
    soundSfx: '战斗与动作音效',
    soundMute: '全部静音',
    soundTestWhip: '试听挥伞音',
    soundTestStomp: '试听震地音',
    keybindsDesc: '点击任意按键栏后按下新按键即可重新绑定',
    pressAnyKey: '请按下按键…',
    restoreDefaults: '恢复默认',
    closeSettings: '返回城镇',
    openSettingsHint: '设置',
    skillReady: '就绪',
    skills: {
      dodge: '穿水闪避',
      skiff: '乘伞突进',
      timeStop: '敲伞时停',
      phantom: '化水虚影',
    },
    keybindLabels: {
      moveLeft: '向左移动',
      moveRight: '向右移动',
      jump: '跳跃 / 开伞缓降',
      dodge: '穿水闪避',
      skiff: '乘伞突进',
      timeStop: '敲伞时停',
      phantom: '化水虚影',
      interact: '进入 / 交互',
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
  'zh-TW': {
    gameTitle: '霧鐘鎮：深淵輓歌',
    protagonistName: '格倫·溫斯頓',
    settingsTitle: '設定',
    tabLanguage: '語言',
    tabSound: '聲音',
    tabKeybinds: '按鍵綁定',
    languageDesc: '選擇介面顯示語言（僅顯示單一語言）',
    soundMaster: '主音量',
    soundRain: '雨聲與環境音',
    soundSfx: '戰鬥與動作音效',
    soundMute: '全部靜音',
    soundTestWhip: '試聽揮傘音',
    soundTestStomp: '試聽震地音',
    keybindsDesc: '點擊任意按鍵欄後按下新按鍵即可重新綁定',
    pressAnyKey: '請按下按鍵…',
    restoreDefaults: '恢復預設',
    closeSettings: '返回城鎮',
    openSettingsHint: '設定',
    skillReady: '就緒',
    skills: {
      dodge: '穿水閃避',
      skiff: '乘傘突進',
      timeStop: '敲傘時停',
      phantom: '化水虛影',
    },
    keybindLabels: {
      moveLeft: '向左移動',
      moveRight: '向右移動',
      jump: '跳躍 / 開傘緩降',
      dodge: '穿水閃避',
      skiff: '乘傘突進',
      timeStop: '敲傘時停',
      phantom: '化水虛影',
      interact: '進入 / 互動',
    },
    doorActions: {
      enter: '進入',
      exit: '離開',
      descend: '潛入',
      ascend: '返回地面',
    },
    places: {
      harbor: { title: '霧隱舊港與棧橋', subtitle: '海霧瀰漫的潮濕木棧與舊港石堤' },
      avenue: { title: '積水石板街與舊城區', subtitle: '三十年未曾停歇的溫熱暴雨' },
      gazebo_walk: { title: '水岸長街與青銅涼亭', subtitle: '滿月運河畔的氧化青銅噴泉穹頂' },
      cathedral_plaza: { title: '聖所大教堂廣場', subtitle: '風雨教會正門與琥珀金彩繪玻璃' },
      aqueduct_row: { title: '逆流暗渠與煉金通道', subtitle: '違背重力向上奔湧的雨渠與地窖鐵門' },
      bell_tower: { title: '鏽蝕鐘樓與水車庭院', subtitle: '雨動水車與沉默的青銅霧鐘' },
      abyssal_cliff: { title: '深淵海崖觀潮台', subtitle: '滿月暴風之下的無盡深淵海' },
      tenement_interior: { title: '廢棄舊宅室內', subtitle: '高窗外雨聲低沉 · 爐火餘燼未熄' },
      cathedral_nave: { title: '聖所大教堂 · 中殿', subtitle: '琥珀金彩窗映雨痕 · 聖壇靜默無聲' },
      alchemical_lab: { title: '地下煉金實驗室', subtitle: '無窗深層地窖 · 隔絕風雨僅聞滴水' },
      bell_tower_interior: { title: '鏽蝕鐘樓內部', subtitle: '高窗風暴低鳴 · 古鐘靜懸高穹' },
    },
    doorTargets: {
      tenement: '廢棄舊宅',
      cathedral: '聖所大教堂',
      lab: '地下煉金實驗室',
      belltower: '鏽蝕鐘樓',
      avenue: '積水石板街',
      plaza: '聖所大教堂廣場',
      aqueduct: '逆流暗渠',
      courtyard: '鐘樓庭院',
    },
  },
  en: {
    gameTitle: 'Fogbell Town: Elegy of the Deep',
    protagonistName: 'Glenn Winston',
    settingsTitle: 'Settings',
    tabLanguage: 'Language',
    tabSound: 'Sound',
    tabKeybinds: 'Keybinds',
    languageDesc: 'Choose interface display language',
    soundMaster: 'Master Volume',
    soundRain: 'Rain & Ambience',
    soundSfx: 'Combat & Actions',
    soundMute: 'Mute All Audio',
    soundTestWhip: 'Test Whip SFX',
    soundTestStomp: 'Test Stomp SFX',
    keybindsDesc: 'Click any binding slot, then press a new key to rebind',
    pressAnyKey: 'Press a key…',
    restoreDefaults: 'Restore Defaults',
    closeSettings: 'Return to Town',
    openSettingsHint: 'Settings',
    skillReady: 'Ready',
    skills: {
      dodge: 'Water-Shift',
      skiff: 'Skiff Dash',
      timeStop: 'Time Stop',
      phantom: 'Phantom',
    },
    keybindLabels: {
      moveLeft: 'Move Left',
      moveRight: 'Move Right',
      jump: 'Jump / Glide',
      dodge: 'Water-Shift Dodge',
      skiff: 'Umbrella Skiff',
      timeStop: 'Cane-Tap Time Stop',
      phantom: 'Aqueous Phantom',
      interact: 'Enter / Interact',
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
      cathedral_plaza: { title: 'Sanctum Cathedral Plaza', subtitle: 'Wind & Rain Church · Amber Stained Glass' },
      aqueduct_row: { title: 'Reverse-Flow Aqueduct', subtitle: 'Upward-Rushing Canals & Cellar Hatch' },
      bell_tower: { title: 'Rusted Bell Tower', subtitle: 'Rain-Driven Waterwheel & Bronze Fogbell' },
      abyssal_cliff: { title: 'Abyssal Cliff Overlook', subtitle: 'Tempestuous Sea Beneath the Full Moon' },
      tenement_interior: { title: 'Abandoned Tenement', subtitle: 'Muffled Storm Outside · Dying Hearth Embers' },
      cathedral_nave: { title: 'Sanctum Cathedral Nave', subtitle: 'Amber Stained Glass in Muffled Rain · Silent Altar' },
      alchemical_lab: { title: 'Subterranean Alchemical Lab', subtitle: 'Windowless Vault · Silent of Rain' },
      bell_tower_interior: { title: 'Rusted Bell Tower Belfry', subtitle: 'Muffled Storm Wind · Silent Bronze Bell' },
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
