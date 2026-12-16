import {
  createExternalRequestFields, externalRequestSnapshot, isRequestInterval, isRequestUrl, patchExternalRequestFields,
  readExternalRequest, writeExternalRequest, DEFAULT_REQUEST_INTERVAL
} from "./externalRequest.js";
import { clockPreviews, customAppPreview } from "./clockPreviews.js";
import { APP_BUILD_NUMBER } from "./appVersion.js";
import { wireDesktopUpdateUi } from "./desktopUpdateUi.js";
import { setTemplateThumbnail } from "./templateThumbnail.js";
import {
  LANGUAGE_OPTIONS,
  DEFAULT_LANGUAGE_ENUM,
  resolveInitialLanguageEnum,
  normalizeLanguageEnum,
  setLanguage,
  getLanguage,
  getLocaleCode,
  t
} from "../i18n/index.js";
import {
  listWatchfaces,
  visibleOnDevice,
  cacheDeviceDesigns,
  upsert,
  removeWatchface,
  getWatchface,
  setLastActiveId,
  getLastActiveId,
  newWatchfaceId,
  BUNDLED_STARTER_WATCHFACE_ID
} from "./localWatchfacesStore.js";
import * as tf from "./clockSettings.js";
import {grips,hitGrip,transformBox} from "./canvasTransform.js";
import { fontCatalog, defaultTextFont, invalidFontLayer } from "./deviceFonts.js";
import { mountSettings, preview as drawSettingPreview, showIssues } from "./clockSettingsUi.js";
import { resolveCdnFetchUrl } from "./cdnAssets.js";
import { isDevSyncApiAvailable, saveClassifyCacheViaApi } from "./devSyncApi.js";
import { createDivoomChinaStoreJson } from "./divoomCloudApi.js";
import { buildDivoomLanEnvelope } from "./divoomLanJson.js";
import { clockReviewStatusKey, deviceClockId, isReviewClockId, reviewClocks, reviewMessages } from "./clockReview.js";
import {
  downloadSelectedFontsToLocal,
  scanPendingFontsFromStore
} from "./fontCloudSync.js";
import {
  countPendingFontItems,
  loadPendingFontCacheFromStorage,
  reconcilePendingFontItems,
  savePendingFontCacheToStorage
} from "./pendingFontCache.js";
import {
  countPendingTemplateItems,
  loadPendingTemplateCacheFromStorage,
  reconcilePendingClassifyRows,
  savePendingTemplateCacheToStorage
} from "./pendingTemplateCache.js";
import {
  downloadSingleTemplateToLocal,
  mergeClassifyCatalogSnapshots,
  pickSyncLanguage,
  scanPendingTemplatesFromDevice
} from "./templateSync.js";

const BASE_URL = (import.meta.env.BASE_URL || "/").replace(/\/?$/, "/");
const withBase = (rel) => BASE_URL + String(rel || "").replace(/^\//, "");

const APP_BUILD_TAG = `TimeFrame build ${APP_BUILD_NUMBER}`;

/** 本地「管理员模式」开关（仅前端展示/后续功能入口；勿作安全边界）。 */
const ADMIN_UNLOCK_STORAGE_KEY = "divoom_editor_admin_unlocked_v1";
/** 与产品约定一致；仅用于本机浏览器内验证。 */
const ADMIN_GATE_PASSWORD = "Divoom~!@#";

const LAN_DEVICE_HARDWARE_WHITELIST = new Set([500, 510, 511, 512]);
const HARDWARE_WITHOUT_LYRICS = new Set([510, 511, 512]);
const LAN_DEVICE_HTTP_PORT = 9000;
const USER_CREATIONS_CLASSIFY_ID = 62;
/** 与固件 /create_local_clock、/patch_local_clock 第二段约定一致（参见 LAN Quick Reference：tarball 内 clock_bg.*）。 */
const LAN_MULTIPART_DIAL_FILENAME = "clock_bg.jpg";
/** 第二段为 gzip tar（内含 clock_bg.* 与 ItemList image_addr 叶子），与 `DialAssets: bundle` 对应。 */
const LAN_MULTIPART_BUNDLE_FILENAME = "clock_bg.tar.gz";
/** 设为 1 或在地址栏加 ?lanDebug=1 后刷新：日志区输出 multipart JSON 片段等详细信息。 */
const LAN_DEBUG_STORAGE_VERBOSE = "divoom_lan_verbose";
const LAN_DEBUG_HISTORY_MAX = 12;
/** 本地文件选择大小上限（字节）。 */
const LOCAL_FILE_PICK_MAX_BYTES = 500 * 1024;

  const DISP_NAME_MAP = Object.freeze({
    1: "SECOND",
    2: "MIN",
    3: "HOUR",
    4: "HOUR_MIN",
    5: "HOUR_MIN_SEC",
    6: "ENG_WEEK",
    7: "YEAR",
    8: "DAY",
    9: "MON",
    12: "CHINA_WEEK",
    13: "NET_PIC",
    14: "APP_PIC_DATA",
    15: "TIME_AM_PM",
    16: "APP_ITEM_DATA1",
    17: "APP_ITEM_NAME1",
    18: "WEATHER_GIF16",
    19: "NOISE",
    20: "CHINA_DAY",
    21: "CHINA_YEAR",
    22: "CHINA_MON",
    23: "CHINA_JIEQI",
    24: "CHINA_GOOD",
    25: "CHINA_BAD",
    26: "CHINA_CONST",
    27: "ENG_MON",
    31: "ENG_WEEK_ALL",
    32: "TEMP_DIGIT",
    33: "NOISE_DIGIT",
    34: "NOISE_IMAGE",
    35: "APP_TITLE",
    36: "MON_YEAR",
    37: "ENG_WEEK_THREE",
    38: "APP_ITEM_DATA2",
    39: "ENG_MONTH_DOT_DAY",
    40: "APP_ITEM_DATA3",
    41: "APP_ITEM_DATA4",
    42: "APP_CON_DATA",
    45: "APP_PICTURE",
    46: "LEFT16_PICTURE",
    47: "RIGHT16_PICTURE",
    48: "MID32_PICTURE",
    49: "TEXT_MESSAGE",
    50: "EQ_EFFECT",
    51: "COUNT_DOWN_DAY",
    53: "DATE_WEEK_YEAR",
    54: "WEATHER_WORD",
    55: "WEATHER_GIF32",
    56: "MUL_TEXT_MESSAGE",
    57: "HOUR_IMAGE",
    58: "MIN_IMAGE",
    59: "HOUR_DECADE_IMAGE",
    60: "HOUR_UNIT_IMAGE",
    61: "MIN_DECADE_IMAGE",
    62: "MIN_UNIT_IMAGE",
    63: "WEATHER_GIF64",
    64: "WEATHER_GIF8",
    66: "WEEK_GIF",
    67: "HOUR_ACTIVE_GIF",
    68: "SECOND_GIF",
    69: "MON_DECADE_IMAGE",
    70: "MON_UNIT_IMAGE",
    71: "MDAY_DECADE_IMAGE",
    72: "MDAY_UNIT_IMAGE",
    73: "AM_PM_IMAGE",
    74: "WIFI_SIGNAL_IMAGE",
    75: "SINGLE_WORLD_TIME_HOUR",
    76: "SINGLE_WORLD_TIME_MIN",
    77: "SINGLE_WORLD_TIME_CITY",
    78: "USER_HEAD_IMG",
    79: "MON_ALL_IMAGE",
    80: "TOMMOROW_WEEK_TWO",
    81: "TOMMOROW_WEATHER",
    82: "TOMMOROW_MAX_TEMP",
    83: "TOMMOROW_MIN_TEMP",
    84: "AFTER_TOM_WEEK_TWO",
    85: "AFTER_TOM_WEATHER",
    86: "AFTER_TOM_MAX_TEMP",
    87: "AFTER_TOM_MIN_TEMP",
    88: "THREE_DAY_WEEK_TWO",
    89: "THREE_DAY_WEATHER",
    90: "THREE_DAY_MAX_TEMP",
    91: "THREE_DAY_MIN_TEMP",
    92: "FOUR_DAY_WEEK_TWO",
    93: "FOUR_DAY_WEATHER",
    94: "FOUR_DAY_MIN_TEMP",
    95: "FOUR_DAY_MAX_TEMP",
    96: "TODAY_MAX_TEMP",
    97: "TODAY_MIN_TEMP",
    98: "SPOTIFY_EQ_INFO",
    99: "APP_ITEM_DATA5",
    100: "APP_ITEM_DATA6",
    104: "RSS_NEWS_INFO",
    105: "DAY_NIGHT_FLAG",
    107: "HOUR_ACTIVE_GIF_NO_TIME",
    108: "FIVE_MIN_ACTIVE_GIF",
    110: "QR_CODE_PIC",
    111: "WEATHER_LOCAL_GIF",
    112: "APP_ITEM_DATA7",
    113: "APP_ITEM_DATA8",
    114: "APP_ITEM_DATA9",
    115: "APP_ITEM_DATA10",
    116: "APP_ITEM_DATA11",
    117: "APP_ITEM_DATA12",
    118: "APP_NET_DATA1",
    119: "APP_NET_DATA2",
    120: "APP_NET_DATA3",
    121: "APP_NET_DATA4",
    122: "APP_NET_DATA5",
    123: "APP_NET_DATA6",
    124: "WEATHER_GIF_CUSTOM",
    125: "NET5_PIC",
    126: "NET6_PIC",
    127: "NET7_PIC",
    128: "NET8_PIC",
    129: "NET9_PIC",
    130: "NET10_PIC",
    131: "HOUR_POINT_IMAGE",
    132: "MIN_POINT_IMAGE",
    133: "PIXEL_EQ_DIAL",
    134: "PIXEL_CLOUD1_DIAL",
    147: "WIND_SPEED",
    148: "VISIBILITY",
    149: "NOISE_HUMI_OUT",
    153: "YEAR_MON_DAY",
    154: "NET_TEXT_MESSAGE",
    155: "USER_TEXT_MESSAGE",
    156: "MON_DAY",
    157: "LOWEST_TO_HIGHEST_TEMP",
    166: "NOISE_DB",
    169: "FIRST_DAY_WEEK",
    170: "SMALL_WEEK_DAT",
    171: "WEEK_GIF_CUSTOM",
    172: "TEMP_PIC",
    173: "NET2_PIC",
    174: "NET3_PIC",
    175: "NET4_PIC",
    176: "SUNRISE_TIME",
    177: "SUNSET_TIME",
    178: "CALENDAR_EVENT_NAME",
    179: "CALENDAR_EVENT_TIME",
    180: "ENG_MON_ALL",
    182: "ALARM_ICON",
    183: "HOUR_GIF",
    184: "MIN_GIF",
    190: "PIXEL_VARIABLE_DIAL",
    191: "TIDAL_MOMENT",
    192: "DAY_NIGHT_FLAG2",
    193: "MONTH_DAY_YEAR",
    194: "MONTH_ABBREVIATIONS",
    195: "WEEK_ABBREVIATIONS",
    196: "YEAR_TWO_DIGITS",
    198: "DAYS_OF_LOVE",
    199: "HOUR_OF_LOVE",
    200: "MIN_OF_LOVE",
    201: "SEC_OF_LOVE",
    204: "SUNRISE_SUNSET_TIME",
    205: "SUNRISE_SUNSET_COUNTDOWN",
    206: "SUNRISE_SUNSET_PIC",
    207: "PHASE_MOON",
    208: "PHASE_MOON_NAME",
    209: "PHASE_MOON2",
    210: "PHASE_MOON3",
    211: "PHASE_MOON_NAME2",
    212: "PHASE_MOON_NAME3",
    217: "PHASE_MOON_NAME1",
    218: "SUNRISE_SUNSET_PIC2",
    219: "MUSIC_TITLE",
    220: "MUSIC_WORD",
    232: "DIVOOM_APP_ANIMATION",
    233: "SECOND_POINT_IMAGE",
    234: "PHOTO_ALBUM",
    238: "TODAY_MAX_TEMP_H",
    239: "TODAY_MIN_TEMP_L",
    240: "WEBP_WEATHER",
    241: "CALENDAR_DATES",
    242: "HOUR_MIN_COLOR",
    245: "CALENDAR_WATCH",
    246: "APP_ITEM_DATA13",
    247: "APP_ITEM_DATA14",
    248: "APP_ITEM_DATA15",
    254: "TEMP_DIGIT2",
    339: "TEMP_DIGIT3",
    342: "HUMI_ONLY_NUM",
    348: "ROT_IMG_EFFECT_1",
    349: "ROT_IMG_EFFECT_2",
    350: "ROT_IMG_EFFECT_3",
    352: "ROT_IMG_EFFECT_4",
    260: "WEBP_FULL_WEATHER",
    261: "DIAL_COMPONENT_START",
    279: "DIAL_COMPONENT_END",
    406: "HOUR_DECADE",
    407: "HOUR_UNIT",
    408: "MIN_DECADE",
    409: "MIN_UNIT"
  });

  const DISP_COMMENT_ZH_MAP = Object.freeze({
    1: "时间秒",
    2: "时间分",
    3: "时间小时",
    4: "小时：分钟",
    5: "小时:分钟:钞",
    6: "星期英文",
    7: "年　（数字）",
    8: "日（数字）",
    9: "月（数字）",
    12: "星期中文",
    13: "网络图库",
    14: "app图片加数据",
    15: "此标记只有在１２小时制才能显示,上下午标记",
    16: "app单元项数据",
    17: "app单元项标题",
    18: "天气16的图",
    19: "噪音",
    20: "农历日 天干地支",
    21: "农历年　天干地支",
    22: "农历月　　天干地支",
    23: "农历节气",
    24: "农历宜做",
    25: "农历忌",
    26: "星座",
    27: "英文    jan",
    31: "星期英文(全字母)",
    32: "温度数字显示",
    33: "噪音数字显示",
    34: "噪音图像显示",
    35: "app显示主题,人名或者文章标题",
    36: "月－年（数字）",
    37: "星期英文三个字母缩写)",
    38: "app单元项数据",
    39: "英文月点数字日",
    40: "app单元项数据",
    41: "app单元项数据",
    42: "app显示数据轮播",
    45: "app显示图片信息",
    46: "显示图片信息　对应config里面的LeftPic              id = 0",
    47: "显示图片信息        对应config里面的RightPic       id = 1",
    48: "显示图片３２信息          对应config里面的MidPic       id = 2",
    49: "文字提醒框           对应config里面的UserMessage",
    50: "EQ效果",
    51: "倒计时天数据显示           对应config里面的CountDownDate",
    53: "数字日期-三位英文月份-年份",
    54: "天气文字",
    55: "天气32的图",
    56: "多行文字提醒框           对应config里面的UserMessage",
    57: "时间小时图像       id = 3",
    58: "时间分钟图像",
    59: "时间小时十位图像",
    60: "时间小时个位图像",
    61: "时间分钟十位图像",
    62: "时间分钟个位图像",
    63: "天气64的图",
    64: "天气8的图",
    66: "星期用图形表示",
    67: "整点报时",
    68: "时间秒图像",
    69: "时间月十位图像",
    70: "时间月个位图像",
    71: "时间日十位图像",
    72: "时间日个位图像",
    73: "ＡＭ-ＰＭ显示图像",
    74: "wifi信号强度",
    75: "某个世界时间小时",
    76: "某个世界时间分钟",
    77: "某个世界时间城市名",
    78: "用户头像",
    79: "日期月的图像",
    80: "明天的星期二英文字母",
    81: "明天的天气",
    82: "明天的最高气温",
    83: "明天的最低气温",
    84: "后天星期两字母",
    85: "后天的天气",
    86: "后天最高温度",
    87: "后天最低温度",
    88: "大后天星期两字母",
    89: "大后天的天气",
    90: "大后天最高温度",
    91: "大后天最低温度",
    92: "后后天星期两字母",
    93: "后后天的天气",
    94: "后后天的最低温度",
    95: "后后天的最高温度",
    96: "当天最高气温",
    97: "当天最低气温",
    98: "spotify音乐ＥＱ",
    99: "app单元项数据",
    100: "app单元项数据",
    104: "RSS新闻显示",
    105: "白天黑夜模式",
    107: "整点报时, 不显示时间",
    108: "五分钟间隔显示",
    110: "二维码显示",
    111: "本地天气GIF",
    112: "app单元项数据7",
    113: "app单元项数据8",
    114: "app单元项数据9",
    115: "app单元项数据10",
    116: "app单元项数据11",
    117: "app单元项数据12",
    118: "app网络数据1",
    119: "app网络数据2",
    120: "app网络数据3",
    121: "app网络数据4",
    122: "app网络数据5",
    123: "app网络数据6",
    124: "用户天气表盘",
    125: "网络图库5",
    126: "网络图库6",
    127: "网络图库7",
    128: "网络图库8",
    129: "网络图库9",
    130: "网络图库10",
    131: "时间小时指针：须使用正方形指针图（像素比 1:1）；与分针 disp132、秒针 disp233 三者共用同一组正方形布局框（x/y/w/h 完全一致且 w=h）。绕框几何中心 (x+w/2,y+h/2) 旋转；素材在未旋转时应让尖端朝向画布正上方（12 点基准）。层级 hier：时针最小、秒针最大（惯例 hier 1/2/3）。",
    132: "时间分钟指针：规则与 disp131 相同——正方形指针图、与时针 disp131、秒针 disp233 共用同一正方形 x/y/w/h（w=h）、绕框中心旋转、12 点方向为尖端朝上；hier 介于时针与秒针之间。",
    133: "eq律动表盘",
    134: "云图推荐1表盘",
    147: "风速",
    148: "可见度",
    149: "室外湿度",
    153: "年/月/日",
    154: "用户网络数据",
    155: "用户自定义数据",
    156: "月/日",
    157: "当日最低温度到最高温度 12C-23C",
    166: "噪音数字+db",
    169: "今天",
    170: "星期大小写",
    171: "用户星期显示",
    172: "摄氏度/华氏度图片",
    173: "网络图库2",
    174: "网络图库3",
    175: "网络图库4",
    178: "日历活动标题",
    179: "日历活动时间",
    180: "月份全拼",
    182: "闹钟图标显示",
    183: "时间小时图像  不适配底图     id = 3",
    184: "时间分钟图像 不适配底图",
    190: "边框表盘中的像素艺术位置",
    191: "潮汐曲线",
    192: "白天黑夜模式",
    193: "月日年（年两位数字）",
    194: "月份大小写缩写",
    195: "星期大小写两位",
    196: "年份两位数字",
    198: "恋爱天数",
    199: "恋爱小时",
    200: "恋爱分钟",
    201: "恋爱秒",
    204: "日出日落时间，日出时间到立马显示日落时间，反之亦然",
    205: "日出日落倒计时",
    206: "日出日落显示图",
    207: "月相图",
    208: "月相名称",
    209: "明天月相图",
    210: "后天月相图",
    211: "明天月相名称",
    212: "后天月相名称",
    217: "今天月相名称",
    218: "日出日落显示图2",
    219: "歌名",
    220: "歌词",
    232: "DIVOOM APP发过来的动画",
    233: "时间秒钟指针：规则与 disp131 相同——正方形指针图、与时针分针共用同一正方形 x/y/w/h（w=h）、绕框中心旋转、12 点方向为尖端朝上；hier 设为三张指针中最大，使秒针绘在最上层。",
    234: "相册显示",
    238: "当天最高气温H",
    239: "当天最低气温L",
    240: "webp天气图",
    241: "日历号数 1~17",
    242: "小时/冒号/分钟单独调色",
    245: "日历表1显示(370*230、不带星期)",
    246: "app单元项数据13",
    247: "app单元项数据14",
    248: "app单元项数据15",
    254: "温度数字显示(只带°)",
    339: "温度数字显示(带℃/℉)",
    342: "湿度纯数字显示（%在底图）",
    348: "图像旋转效果1（单图 ROT_IMG / mul_flag=0）",
    349: "图像旋转效果2（单图 ROT_IMG / mul_flag=0）",
    350: "图像旋转效果3（单图 ROT_IMG / mul_flag=0）",
    352: "图像旋转效果4（单图 ROT_IMG / mul_flag=0）",
    260: "webp全屏天气，10张图",
    261: "子表盘组件开始ID",
    279: "子表盘组件结束ID",
    406: "时间小时十位（数字 0~2，仅取小时高位）",
    407: "时间小时个位（数字 0~9，仅取小时低位）",
    408: "时间分钟十位（数字 0~5，仅取分钟高位）",
    409: "时间分钟个位（数字 0~9，仅取分钟低位）"
  });

  const IMAGE_DISP_IDS = new Set([
    13, 14, 18, 34, 45, 46, 47, 48, 55, 57, 58, 59, 60, 61, 62, 63, 64, 66, 67, 68, 69, 70, 71, 72, 73, 74, 78, 79,
    81, 85, 89, 93, 98, 105, 107, 108, 110, 111, 124, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137,
    138, 139, 140, 141, 142, 143, 144, 145, 146, 150, 151, 152, 171, 172, 173, 174, 175, 182, 183, 184, 185, 186, 187,
    188, 189, 190, 206, 207, 208, 209, 210, 211, 212, 217, 218, 221, 222, 223, 224, 225, 226, 227, 228, 229, 230, 231,
    232, 233, 234, 240, 245, 260, 348, 349, 350, 352,
    394, 395, 396, 429, 430, 431, 432, 433, 434, 435, 436, 437, 438, 439, 440, 441, 442, 443, 444, 446, 447, 465
  ]);

  /** DIVOOM_CLOCK_DISP_SUPPORT_ROTAETE_IMAGE1..4 —— divoom_disp_clock.c / dial_menu ROTATE_IMAGE（mul_flag=0） */
  const ROTATE_SINGLE_IMAGE_DISP_IDS = new Set([348, 349, 350, 352]);

  const POINTER_DISP_IDS = new Set([131, 132, 233]);
  /** Editor preview: DIVOOM_CLOCK_DISP_SUPPORT_PHOTO_ALBUM*, PHOTO_ALBUMID*, CUSTOM_CLOUD_PHOTO — demo strip from public/pic */
  const PHOTO_ALBUM_PREVIEW_DISP_IDS = new Set([
    234,
    394,
    395,
    396,
    429,
    430,
    431,
    432,
    433,
    434,
    435,
    436,
    437,
    438,
    439,
    440,
    441,
    442,
    443,
    444,
    446,
    447,
    465
  ]);
  const PHOTO_ALBUM_PREVIEW_ROTATE_MS = 3000;

  const NETWORK_TEXT_DISP_IDS = new Set([118, 119, 120, 121, 122, 123, 154, 155]);
  const MULTI_LINE_DISP_IDS = new Set([56, 154, 155, 104, 220]);
  const APP_DATA_DISP_IDS = new Set([16, 38, 40, 41, 42, 99, 100, 112, 113, 114, 115, 116, 117, 246, 247, 248]);
  const PREVIEW_TICK_MS = 100;
  const TEMPLATE_IMAGE_SLOT_COUNT = 128;
  const TEMPLATE_SCAN_CONCURRENCY = 16;
  const TEMPLATE_NAME_SCAN_CONCURRENCY = 8;
  const TEMPLATE_SCAN_MIN_ID = 1;
  const TEMPLATE_SCAN_DEFAULT_MAX_ID = 2000;
  const TEMPLATE_CONFIG_DIR = withBase("template/config/");
  const TEMPLATE_DIR_15 = withBase("template/15/");
  const TEMPLATE_DIR_29 = withBase("template/29/");
  /** template/33 预览缩略图文件名：ClockId + 1（与 template/15 底图等资源命名规则一致）。 */
  const TEMPLATE_PREVIEW_DIR_33 = withBase("template/33/");
  const TEMPLATE_ORGANIZE_REPORT_PATH = withBase("template/organize-report.json");
  const TEMPLATE_CLASSIFY_CACHE_PATH = withBase("template/classify-cache.json");
  let bundledTemplateCatalog = { ClockList: [] };

  function bundledTemplateRow(clockId) {
    return bundledTemplateCatalog.ClockList.find(row => Number(row.ClockId) === Number(clockId));
  }

  function bundledTemplateAssetPath(clockId, address) {
    const assets = bundledTemplateRow(clockId)?.assets || {};
    const relative = assets[address] || Object.values(assets).find(relative => basename(relative) === address);
    return relative ? withBase(relative) : "";
  }

  async function loadBundledTemplateAsset(clockId, address) {
    const assetPath = bundledTemplateAssetPath(clockId, address);
    if (!assetPath) return { asset: null, path: "" };
    try { return { asset: await loadLocalAssetFromUrl(assetPath), path: assetPath }; }
    catch { return { asset: null, path: assetPath }; }
  }

  function templateThumbnailSourcesForId(clockId) {
    const meta = templateState.metaById.get(Number(clockId));
    return [...new Set([meta?.DevPreviewSmallImgUrl, meta?.DevicePreviewImageUrl, meta?.AppImageUrl, meta?.DeviceImageUrl]
      .map(address => bundledTemplateAssetPath(clockId, address)).filter(Boolean))];
  }
  const TEMPLATE_BG_EXT_CANDIDATES = [".bin", ".png", ".jpg", ".jpeg", ".webp", ".gif"];
  const TEMPLATE_IMG_EXT_CANDIDATES = [".bin", ".png", ".webp", ".gif", ".jpg", ".jpeg"];
  const TEMPLATE_CLASSIFY_FALLBACK = Object.freeze({ ReturnCode: 0, ClassifyList: [] });

  /** 设备同步后写入 public/template/classify-cache.json，优先于内置快照。 */
  let templateClassifyDataRuntime = null;

  function getTemplateClassifyData() {
    return templateClassifyDataRuntime || TEMPLATE_CLASSIFY_FALLBACK;
  }

  function setTemplateClassifyDataRuntime(data) {
    if (!data || typeof data !== "object" || !Array.isArray(data.ClassifyList)) return;
    templateClassifyDataRuntime = Object.freeze({
      ReturnCode: 0,
      ReturnMessage: "",
      ClassifyList: data.ClassifyList.map((row) => ({
        ClassifyId: toNum(row?.ClassifyId, 0),
        ClassifyName: String(row?.ClassifyName || "").trim(),
        ClassifyNameEn: String(row?.ClassifyNameEn || row?.ClassifyName || "").trim(),
        clockid: normalizeTemplateClassifyClockIds(row?.clockid)
      }))
    });
  }

  // 固件映射：disp -> slot offset（来源 src/middle/divoom_clock_manage.c 的 gdivoom_disp_image_item_table）
  const TEMPLATE_DISP_OFFSET_TABLE = Object.freeze({
    13: 29,
    18: 11,
    46: 0,
    47: 1,
    48: 2,
    55: 10,
    57: 3,
    58: 4,
    59: 5,
    60: 6,
    61: 7,
    62: 8,
    63: 9,
    64: 12,
    66: 13,
    67: 14,
    68: 16,
    69: 17,
    70: 18,
    71: 19,
    72: 20,
    73: 21,
    74: 22,
    78: 23,
    79: 24,
    81: 25,
    85: 26,
    89: 27,
    93: 28,
    98: 30,
    105: 31,
    107: 32,
    108: 33,
    124: 34,
    125: 39,
    126: 40,
    127: 41,
    128: 42,
    129: 43,
    130: 44,
    131: 46,
    132: 47,
    171: 35,
    172: 72,
    173: 36,
    174: 37,
    175: 38,
    182: 58,
    206: 48,
    207: 49,
    208: 50,
    209: 51,
    210: 52,
    211: 53,
    212: 54,
    217: 55,
    218: 56,
    233: 45,
    234: 79,
    240: 57,
    260: 59,
    281: 60,
    282: 61,
    283: 62,
    284: 63,
    285: 64,
    286: 65,
    287: 66,
    288: 67,
    289: 68,
    290: 69,
    297: 70,
    298: 71,
    310: 73,
    348: 74,
    349: 75,
    350: 76,
    352: 77,
    359: 78,
    364: 82,
    390: 80,
    391: 81,
    394: 86,
    395: 87,
    396: 88,
    403: 83,
    421: 84,
    423: 85,
    429: 92,
    430: 93,
    431: 94,
    432: 95,
    433: 96,
    434: 97,
    435: 98,
    436: 99,
    437: 100,
    438: 101,
    439: 102,
    440: 103,
    441: 104,
    442: 105,
    443: 106,
    444: 107,
    445: 89,
    446: 90,
    447: 91,
    454: 109,
    455: 108,
    456: 110,
    459: 111,
    461: 112,
    462: 113,
    463: 114,
    464: 115,
    470: 117,
    471: 116,
    472: 119,
    473: 118,
    475: 120
  });

  const LOCAL_ASSET_DISP_RULES = new Map([
    [13, { mode: "any" }],
    [55, { mode: "multiple", value: 10 }],
    [57, { mode: "multiple", value: 12 }],
    [58, { mode: "multiple", value: 12 }],
    [59, { mode: "multiple", value: 10 }],
    [60, { mode: "multiple", value: 10 }],
    [61, { mode: "multiple", value: 10 }],
    [62, { mode: "multiple", value: 10 }],
    [63, { mode: "multiple", value: 10 }],
    [64, { mode: "multiple", value: 10 }],
    [66, { mode: "multiple", value: 7 }],
    [67, { mode: "any" }],
    [68, { mode: "exact", value: 60 }],
    [69, { mode: "multiple", value: 10 }],
    [70, { mode: "multiple", value: 10 }],
    [71, { mode: "multiple", value: 10 }],
    [72, { mode: "multiple", value: 10 }],
    [73, { mode: "multiple", value: 2 }],
    [79, { mode: "multiple", value: 12 }],
    [105, { mode: "multiple", value: 2 }],
    [124, { mode: "multiple", value: 10 }],
    [125, { mode: "any" }],
    [126, { mode: "any" }],
    [127, { mode: "any" }],
    [128, { mode: "any" }],
    [129, { mode: "any" }],
    [130, { mode: "any" }],
    [131, { mode: "pointer", value: 1 }],
    [132, { mode: "pointer", value: 1 }],
    [233, { mode: "pointer", value: 1 }],
    [172, { mode: "multiple", value: 2 }],
    [173, { mode: "any" }],
    [174, { mode: "any" }],
    [175, { mode: "any" }],
    [182, { mode: "multiple", value: 2 }],
    [206, { mode: "multiple", value: 2 }],
    [207, { mode: "multiple", value: 30 }],
    [209, { mode: "multiple", value: 30 }],
    [210, { mode: "multiple", value: 30 }],
    [218, { mode: "multiple", value: 2 }],
    [240, { mode: "multiple", value: 20 }],
    [260, { mode: "exact", value: 10 }],
    [348, { mode: "any" }],
    [349, { mode: "any" }],
    [350, { mode: "any" }],
    [352, { mode: "any" }]
  ]);

  const DEFAULT_ITEM = Object.freeze({
    size: 64,
    disp: 4,
    font: 126,
    color_1: "#ffffff",
    color_2: "#000000",
    image_id: 0,
    image_addr: "",
    sep: 0,
    x: 100,
    y: 500,
    w: 600,
    h: 120,
    alig: 3,
    angle: 0,
    hier: 0,
    transp: 100,
    animation: 0
  });

  function byId(id) {
    return document.getElementById(id);
  }

  function toNum(value, fallback = 0) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function ensureColorHex(value, fallback = "#ffffff") {
    if (typeof value !== "string") return fallback;
    const v = value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(v)) return v;
    if (/^#[0-9a-fA-F]{3}$/.test(v)) {
      return "#" + v.slice(1).split("").map((c) => c + c).join("");
    }
    return fallback;
  }

  function colorToRgba(hex, alpha = 1) {
    const c = ensureColorHex(hex, "#ffffff");
    const r = parseInt(c.slice(1, 3), 16);
    const g = parseInt(c.slice(3, 5), 16);
    const b = parseInt(c.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${clamp(alpha, 0, 1)})`;
  }

  function normalizeCharSpacing(value, fallback = 0) {
    return clamp(Math.round(toNum(value, fallback)), -20, 200);
  }

  /** 解析 Item 的字体 ID：font 常为 0 占位，真实 ID 可能在 Font / font_id 等字段（无法用 ?? 从 0 回退）。 */
  function resolveItemFontId(item) {
    if (!item || typeof item !== "object") return 0;
    const firstPositive = (...vals) => {
      for (const v of vals) {
        const n = toNum(v, NaN);
        if (Number.isFinite(n) && n > 0) return n;
      }
      return NaN;
    };
    const prefer = firstPositive(item.font, item.Font, item.font_id, item.FontId);
    if (Number.isFinite(prefer)) return prefer;
    return toNum(item.font ?? item.Font ?? item.font_id ?? item.FontId, 0);
  }

  function measureTextWithSpacing(ctx, text, spacingPx = 0) {
    const chars = [...String(text ?? "")];
    if (!chars.length) return 0;
    let width = 0;
    for (const ch of chars) width += ctx.measureText(ch).width;
    if (chars.length > 1) width += spacingPx * (chars.length - 1);
    return width;
  }

  function drawTextWithSpacing(ctx, text, startX, y, spacingPx = 0) {
    const chars = [...String(text ?? "")];
    let x = startX;
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      ctx.fillText(ch, x, y);
      const w = ctx.measureText(ch).width;
      if (i < chars.length - 1) x += w + spacingPx;
      else x += w;
    }
    return x - startX;
  }

  function basename(pathLike) {
    if (!pathLike || typeof pathLike !== "string") return "";
    const p = pathLike.replace(/\\/g, "/");
    const idx = p.lastIndexOf("/");
    return idx >= 0 ? p.slice(idx + 1) : p;
  }

  function stripExt(name) {
    if (!name) return "";
    const i = name.lastIndexOf(".");
    return i > 0 ? name.slice(0, i) : name;
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function formatDate(now) {
    return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  }

  function formatBytes(bytes) {
    const n = Math.max(0, toNum(bytes, 0));
    if (n < 1024) return `${Math.round(n)} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function getLocalAssetRule(disp) {
    return LOCAL_ASSET_DISP_RULES.get(toNum(disp, 0)) || null;
  }

  function isLocalAssetDisp(disp) {
    return !!getLocalAssetRule(disp);
  }

  function getRuleText(rule) {
    if (!rule) return "";
    if (rule.mode === "any") return t("editor.asset.ruleAny");
    if (rule.mode === "multiple") return t("editor.asset.ruleMultiple", { n: rule.value });
    if (rule.mode === "exact") return t("editor.asset.ruleExact", { n: rule.value });
    if (rule.mode === "pointer") return t("editor.asset.rulePointer");
    return "";
  }

  function getRuleExpectText(rule) {
    if (!rule) return "-";
    if (rule.mode === "any") return "any";
    if (rule.mode === "multiple") return `${rule.value}n`;
    if (rule.mode === "exact") return String(rule.value);
    if (rule.mode === "pointer") return "1";
    return "-";
  }

  /**
   * 由 MIME 推断栅格资源类别（与文件名后缀无关）。
   * `localPick: true` 时仅限用户本机选用的 JPG / WEBP / GIF（与设备常用下发格式一致）。
   */
  function inferRasterFormatFromMime(mimeType, opts = {}) {
    const localPick = opts.localPick === true;
    const m = String(mimeType || "").split(";")[0].trim().toLowerCase();
    if (m === "image/gif") return "gif";
    if (m === "image/webp") return "webp";
    if (m === "image/jpeg" || m === "image/jpg") return "jpeg";
    if (!localPick && m === "image/png") return "png";
    return "";
  }

  function readAscii(bytes, start, len) {
    let s = "";
    for (let i = 0; i < len; i++) s += String.fromCharCode(bytes[start + i] || 0);
    return s;
  }

  function parseGifFrameCount(buf) {
    const bytes = new Uint8Array(buf);
    if (bytes.length < 14) return null;
    const sig = readAscii(bytes, 0, 6);
    if (sig !== "GIF87a" && sig !== "GIF89a") return null;
    let pos = 13;
    const packed = bytes[10] || 0;
    if (packed & 0x80) {
      const tableSize = 3 * (1 << ((packed & 0x07) + 1));
      pos += tableSize;
    }
    let frameCount = 0;
    while (pos < bytes.length) {
      const blockId = bytes[pos++];
      if (blockId === 0x3B) break;
      if (blockId === 0x2C) {
        if (pos + 9 > bytes.length) break;
        const localPacked = bytes[pos + 8] || 0;
        pos += 9;
        if (localPacked & 0x80) {
          const localSize = 3 * (1 << ((localPacked & 0x07) + 1));
          pos += localSize;
        }
        if (pos >= bytes.length) break;
        pos += 1; // LZW min code size
        while (pos < bytes.length) {
          const size = bytes[pos++];
          if (size === 0) break;
          pos += size;
        }
        frameCount += 1;
        continue;
      }
      if (blockId === 0x21) {
        if (pos >= bytes.length) break;
        pos += 1; // extension label
        while (pos < bytes.length) {
          const size = bytes[pos++];
          if (size === 0) break;
          pos += size;
        }
        continue;
      }
      break;
    }
    if (!Number.isFinite(frameCount) || frameCount <= 0) return 1;
    return frameCount;
  }

  function parseWebpFrameCount(buf) {
    const bytes = new Uint8Array(buf);
    const view = new DataView(buf);
    if (bytes.length < 16) return null;
    if (readAscii(bytes, 0, 4) !== "RIFF" || readAscii(bytes, 8, 4) !== "WEBP") return null;
    let pos = 12;
    let anmfCount = 0;
    while (pos + 8 <= bytes.length) {
      const chunkTag = readAscii(bytes, pos, 4);
      const chunkSize = view.getUint32(pos + 4, true);
      if (chunkTag === "ANMF") anmfCount += 1;
      pos += 8 + chunkSize + (chunkSize % 2);
      if (chunkSize < 0) break;
    }
    return anmfCount > 0 ? anmfCount : 1;
  }

  function inferImageMimeFromBuffer(buf, fileName = "", mimeHint = "") {
    const bytes = new Uint8Array(buf);
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
    if (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    ) {
      return "image/png";
    }
    const sig6 = bytes.length >= 6 ? readAscii(bytes, 0, 6) : "";
    if (sig6 === "GIF87a" || sig6 === "GIF89a") return "image/gif";
    if (bytes.length >= 12 && readAscii(bytes, 0, 4) === "RIFF" && readAscii(bytes, 8, 4) === "WEBP") return "image/webp";
    if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) return "image/bmp";

    const mime = String(mimeHint || "").split(";")[0].trim().toLowerCase();
    if (mime.startsWith("image/")) return mime;

    return "application/octet-stream";
  }

  function loadImageByObjectUrl(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("image decode failed"));
      img.src = url;
    });
  }

  /** @returns {boolean} true 表示超过上限并已弹出提示（调用方应清空 input 并中止加载）。 */
  function alertIfLocalPickFileTooLarge(file) {
    const size = toNum(file?.size, 0);
    if (size <= LOCAL_FILE_PICK_MAX_BYTES) return false;
    alert(t("alert.localFileTooLarge"));
    return true;
  }

  async function loadLocalAssetFromFile(file) {
    const buf = await file.arrayBuffer();
    const mimeType = inferImageMimeFromBuffer(buf, file?.name || "", file?.type || "");
    const fmt = inferRasterFormatFromMime(mimeType, { localPick: true });
    if (!fmt) throw new Error(t("editor.asset.formatError"));
    const normalizedMime = mimeType.startsWith("image/")
      ? mimeType
      : `image/${fmt === "jpeg" ? "jpeg" : fmt}`;
    let frameCount = null;
    try {
      if (fmt === "gif") frameCount = parseGifFrameCount(buf);
      else if (fmt === "webp") frameCount = parseWebpFrameCount(buf);
      else if (fmt === "jpeg") frameCount = 1;
    } catch (e) {
      frameCount = null;
    }
    const objectUrl = URL.createObjectURL(new Blob([buf], { type: normalizedMime }));
    try {
      const image = await loadImageByObjectUrl(objectUrl);
      const decodedFrames = await tryDecodeAnimationFrames(buf, normalizedMime);
      const finalFrameCount = Number.isFinite(frameCount)
        ? frameCount
        : (decodedFrames.length
          ? decodedFrames.length
          : fmt === "gif" || fmt === "webp"
            ? null
            : 1);
      return {
        name: String(file.name || ""),
        fromLocalPick: true,
        sourceUrl: "",
        size: toNum(file.size, 0),
        mimeType: normalizedMime,
        format: fmt,
        frameCount: finalFrameCount,
        frames: decodedFrames,
        objectUrl,
        image
      };
    } catch (e) {
      URL.revokeObjectURL(objectUrl);
      throw e;
    }
  }

  function releaseStandaloneAsset(asset) {
    if (!asset) return;
    if (Array.isArray(asset.frames)) {
      for (const frame of asset.frames) {
        if (frame && typeof frame.close === "function") {
          try {
            frame.close();
          } catch (e) {
            // ignore
          }
        }
      }
    }
    if (asset.objectUrl) {
      try {
        URL.revokeObjectURL(asset.objectUrl);
      } catch (e) {
        // ignore
      }
    }
  }

  async function loadLocalAssetFromUrl(url, displayName = "") {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const mimeHint = String(res.headers.get("content-type") || "");
    const buf = await res.arrayBuffer();
    const parsedName = displayName || (() => {
      try {
        const u = new URL(url, window.location.href);
        return basename(u.pathname || "");
      } catch (e) {
        return basename(url);
      }
    })();
    const mimeType = inferImageMimeFromBuffer(buf, parsedName, mimeHint);
    const format = inferRasterFormatFromMime(mimeType, { localPick: false });
    const blob = mimeType === "application/octet-stream"
      ? new Blob([buf])
      : new Blob([buf], { type: mimeType });
    const objectUrl = URL.createObjectURL(blob);
    try {
      const image = await loadImageByObjectUrl(objectUrl);
      let frameCount = null;
      if (format === "gif") frameCount = parseGifFrameCount(buf);
      else if (format === "webp") frameCount = parseWebpFrameCount(buf);
      else if (format === "jpeg" || format === "png") frameCount = 1;
      const decodedFrames = await tryDecodeAnimationFrames(buf, mimeType);
      const finalFrameCount = Number.isFinite(frameCount)
        ? frameCount
        : (decodedFrames.length ? decodedFrames.length : 1);
      return {
        name: parsedName || basename(url),
        fromLocalPick: false,
        sourceUrl: absoluteUrlFromResolvedPath(url),
        size: toNum(buf.byteLength, 0),
        mimeType,
        format,
        frameCount: finalFrameCount,
        frames: decodedFrames,
        objectUrl,
        image
      };
    } catch (e) {
      URL.revokeObjectURL(objectUrl);
      throw e;
    }
  }

  async function loadFirstTemplateAsset(baseDir, baseName, extCandidates) {
    const base = ensureSlash(baseDir);
    const tried = [];
    for (const ext of extCandidates) {
      const rel = `${base}${baseName}${ext}`;
      tried.push(rel);
      try {
        const asset = await loadLocalAssetFromUrl(rel, `${baseName}${ext}`);
        return { asset, path: rel, tried };
      } catch (e) {
        // try next extension
      }
    }
    return { asset: null, path: "", tried };
  }

  function validateLocalAssetRule(rule, frameCount) {
    if (!rule) return { level: "ok", text: t("editor.asset.validationAny") };
    if (rule.mode === "any") return { level: "ok", text: t("editor.asset.validationAny") };
    if (!Number.isFinite(frameCount) || frameCount <= 0) {
      return { level: "warn", text: t("editor.asset.validationUnknown") };
    }
    const frames = toNum(frameCount, 0);
    if (rule.mode === "pointer") {
      if (frames === 1) return { level: "ok", text: t("editor.asset.validationPass") };
      return {
        level: "bad",
        text: t("editor.asset.validationFail", { rule: getRuleExpectText(rule), actual: frames })
      };
    }
    if (rule.mode === "exact") {
      if (frames === toNum(rule.value, 0)) return { level: "ok", text: t("editor.asset.validationPass") };
      return {
        level: "bad",
        text: t("editor.asset.validationFail", { rule: getRuleExpectText(rule), actual: frames })
      };
    }
    if (rule.mode === "multiple") {
      const base = Math.max(1, toNum(rule.value, 1));
      if (frames % base === 0) return { level: "ok", text: t("editor.asset.validationPass") };
      return {
        level: "bad",
        text: t("editor.asset.validationFail", { rule: getRuleExpectText(rule), actual: frames })
      };
    }
    return { level: "warn", text: t("editor.asset.validationUnknown") };
  }

  async function tryDecodeAnimationFrames(buf, mimeType) {
    if (typeof ImageDecoder === "undefined") return [];
    const type = String(mimeType || "").toLowerCase();
    if (!type.includes("gif") && !type.includes("webp")) return [];
    let decoder = null;
    try {
      decoder = new ImageDecoder({ data: buf, type: mimeType });
      await decoder.tracks.ready;
      const track = decoder.tracks.selectedTrack;
      const frameCount = Math.max(1, toNum(track?.frameCount, 1));
      if (frameCount <= 1 || frameCount > 240) return [];
      const frames = [];
      for (let i = 0; i < frameCount; i++) {
        const result = await decoder.decode({ frameIndex: i });
        if (result?.image) frames.push(result.image);
      }
      return frames;
    } catch (e) {
      return [];
    } finally {
      if (decoder) {
        try {
          decoder.close();
        } catch (e) {
          // ignore
        }
      }
    }
  }

  function getDispFrameSlot(disp, now = new Date()) {
    const mon = now.getMonth() + 1;
    const day = now.getDate();
    switch (toNum(disp, 0)) {
      case 55:
      case 63:
      case 64:
      case 124:
      case 260:
        return Math.floor(now.getSeconds() / 6) % 10;
      case 57:
        return now.getHours() % 12;
      case 58:
        return Math.floor(now.getMinutes() / 5) % 12;
      case 59:
        return Math.floor(now.getHours() / 10);
      case 60:
        return now.getHours() % 10;
      case 61:
        return Math.floor(now.getMinutes() / 10);
      case 62:
        return now.getMinutes() % 10;
      case 66:
        return now.getDay();
      case 68:
        return now.getSeconds();
      case 69:
        return Math.floor(mon / 10);
      case 70:
        return mon % 10;
      case 71:
        return Math.floor(day / 10);
      case 72:
        return day % 10;
      case 73:
        return now.getHours() >= 12 ? 1 : 0;
      case 79:
        return now.getMonth();
      case 105:
      case 206:
      case 218:
        return now.getHours() >= 6 && now.getHours() < 18 ? 0 : 1;
      case 182:
        return now.getSeconds() % 2;
      case 172:
        return now.getSeconds() % 2;
      case 207:
      case 209:
      case 210:
        return (day - 1) % 30;
      case 240:
        return now.getSeconds() % 20;
      default:
        return -1;
    }
  }

  function resolveFrameIndexForDisp(disp, frameCount, now = new Date()) {
    const rule = getLocalAssetRule(disp);
    if (!rule || !Number.isFinite(frameCount) || frameCount <= 1) return 0;
    const total = Math.max(1, Math.floor(frameCount));
    const slot = getDispFrameSlot(disp, now);
    if (slot < 0) return Math.floor((Date.now() / 120) % total);

    if (rule.mode === "exact") {
      return clamp(slot, 0, total - 1);
    }
    if (rule.mode === "multiple") {
      const base = Math.max(1, toNum(rule.value, 1));
      const slotNorm = ((slot % base) + base) % base;
      const step = total / base;
      const idx = Math.floor(slotNorm * step);
      return clamp(idx, 0, total - 1);
    }
    if (rule.mode === "pointer") {
      return 0;
    }
    return Math.floor((Date.now() / 120) % total);
  }

  function downloadTextFile(fileName, text, mimeType) {
    const blob = new Blob([text], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function readFileAsJson(file) {
    const txt = await file.text();
    return parseJsonText(txt);
  }

  function parseJsonText(txt) {
    const cleaned = String(txt ?? "").replace(/^\uFEFF/, "").trim();
    try {
      return JSON.parse(cleaned);
    } catch (e) {
      // 兼容部分环境下只提供 `"FontList":[...]` 片段的情况
      if (!cleaned.startsWith("{") && /"FontList"\s*:/.test(cleaned)) {
        return JSON.parse(`{${cleaned}}`);
      }
      throw e;
    }
  }

  async function fetchJson(path) {
    const res = await fetch(path, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    if (ct.includes("text/html")) throw new Error("unexpected HTML (SPA fallback?)");
    const txt = await res.text();
    return parseJsonText(txt);
  }

  async function fetchText(path) {
    const res = await fetch(path, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
  }

  async function loadJsonByIframe(path, timeoutMs = 4500) {
    return new Promise((resolve, reject) => {
      const iframe = document.createElement("iframe");
      iframe.style.display = "none";
      iframe.referrerPolicy = "no-referrer";
      let done = false;
      const finish = (ok, payload) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        iframe.remove();
        if (ok) resolve(payload);
        else reject(payload instanceof Error ? payload : new Error(String(payload)));
      };

      const timer = setTimeout(() => {
        finish(false, new Error("iframe load timeout"));
      }, timeoutMs);

      iframe.onload = () => {
        try {
          const doc = iframe.contentDocument;
          const text = doc?.body?.textContent || doc?.documentElement?.textContent || "";
          if (!text.trim()) {
            finish(false, new Error("iframe empty"));
            return;
          }
          finish(true, parseJsonText(text));
        } catch (e) {
          finish(false, e);
        }
      };

      iframe.onerror = () => {
        finish(false, new Error("iframe load error"));
      };

      document.body.appendChild(iframe);
      iframe.src = path;
    });
  }

  async function loadFirstJson(paths) {
    for (const p of paths) {
      try {
        return await fetchJson(p);
      } catch (e) {
        // try next strategy
      }
    }
    for (const p of paths) {
      try {
        return await loadJsonByIframe(p);
      } catch (e) {
        // continue
      }
    }
    return null;
  }

  function errorToText(err) {
    if (!err) return "unknown error";
    if (typeof err === "string") return err;
    if (err instanceof Error) return err.message || String(err);
    try {
      return JSON.stringify(err);
    } catch (e) {
      return String(err);
    }
  }

  function ensureSlash(pathLike) {
    const p = String(pathLike || "");
    if (!p) return "";
    return p.endsWith("/") ? p : `${p}/`;
  }

  function absoluteUrlFromResolvedPath(resolvedPath) {
    const s = String(resolvedPath || "").trim();
    if (!s) return "";
    try {
      return new URL(s, window.location.href).href;
    } catch (e) {
      return s;
    }
  }

  function refreshBackgroundSourceLabel() {
    syncTemplateDomRefs();
    if (!dom.txtBgSourcePath) return;
    dom.txtBgSourcePath.value = state.backgroundSourceLabel || "";
    dom.txtBgSourcePath.title = state.backgroundSourceLabel || "";
    const preview = byId("bg-resource-preview");
    if (preview) {
      const src = state.backgroundObjectUrl || state.backgroundImage?.src || "";
      if (src) preview.src = src;
      else preview.removeAttribute("src");
      preview.hidden = !src;
    }
  }

  function fontBaseFromCfgPath(cfgPath) {
    const raw = String(cfgPath || "");
    if (!raw) return "";
    const marker = "font_info.cfg";
    const idx = raw.toLowerCase().lastIndexOf(marker);
    if (idx < 0) return "";
    return ensureSlash(raw.slice(0, idx));
  }

  async function loadFirstJsonWithTrace(paths, onTrace) {
    const trace = typeof onTrace === "function" ? onTrace : () => {};
    for (const p of paths) {
      try {
        const data = await fetchJson(p);
        trace(`fetch 成功: ${p}`);
        return { data, path: p, via: "fetch" };
      } catch (e) {
        trace(`fetch 失败: ${p} -> ${errorToText(e)}`);
      }
    }
    for (const p of paths) {
      try {
        const data = await loadJsonByIframe(p);
        trace(`iframe 成功: ${p}`);
        return { data, path: p, via: "iframe" };
      } catch (e) {
        trace(`iframe 失败: ${p} -> ${errorToText(e)}`);
      }
    }
    return { data: null, path: "", via: "" };
  }

  /** 将 `alig` 转为 canvas `textAlign` 语义；设备值为 `3/4/5`，兼容旧编辑器 `1/2/3`。 */
  function guessAlign(value) {
    const v = toNum(value, 0);
    if (v === 4 || v === 1 || v === 0) return "left";
    if (v === 5 || v === 2) return "right";
    if (v === 3) return "center";
    return "left";
  }

  /**
   * 设备 AlignType：`3` 居中，`4` 左对齐，`5` 右对齐。
   * 旧版编辑器使用 `1` 左、`2` 右、`3` 中 —— 加载时升级为 `4/5/3`。
   */
  function normalizeAligToDevice(v) {
    const n = toNum(v, NaN);
    if (!Number.isFinite(n)) return DEFAULT_ITEM.alig;
    if (n === 3 || n === 4 || n === 5) return n;
    if (n === 1 || n === 0) return 4;
    if (n === 2) return 5;
    return DEFAULT_ITEM.alig;
  }

  function dispName(disp) {
    return DISP_NAME_MAP[disp] || `DISP_${disp}`;
  }

  const ZH_COMMENT_EN_REPLACERS = [
    ["整点报时", "hourly chime"],
    ["潮汐曲线", "tidal curve"],
    ["恋爱天数", "days in love"],
    ["星座", "zodiac"],
    ["单元项", "item"],
    ["标题", "title"],
    ["数据轮播", "data carousel"],
    ["最高气温", "max temperature"],
    ["最低气温", "min temperature"],
    ["白天黑夜模式", "day/night mode"],
    ["全字母", "full letters"],
    ["三个字母缩写", "three-letter abbreviation"],
    ["两字母", "two letters"],
    ["小时制", "hour mode"],
    ["上下午", "AM/PM"],
    ["分钟", "minute"],
    ["小时", "hour"],
    ["秒钟", "second"],
    ["十位", "tens digit"],
    ["个位", "units digit"],
    ["高位", "high digit"],
    ["低位", "low digit"],
    ["仅取", "uses only"],
    ["时间", "time "],
    ["秒", "second"],
    ["数字", "number"],
    ["中文", "Chinese"],
    ["英文", "English"],
    ["天气", "weather"],
    ["图像", "image"],
    ["图片", "image"],
    ["图", "icon"],
    ["指针", "pointer"],
    ["网络图库", "online gallery"],
    ["网络", "network"],
    ["用户", "user"],
    ["显示", "display"],
    ["月相", "moon phase"],
    ["星期", "week"],
    ["月", "month"],
    ["日", "day"],
    ["年", "year"],
    ["农历", "lunar"],
    ["最高气温", "max temperature"],
    ["最低气温", "min temperature"],
    ["温度", "temperature"],
    ["闹钟", "alarm"],
    ["日历", "calendar"],
    ["歌曲", "song"],
    ["歌名", "song title"],
    ["歌词", "lyrics"],
    ["白天黑夜模式", "day/night mode"],
    ["倒计时", "countdown"],
    ["相册", "album"],
    ["子表盘组件开始ID", "sub-dial component start ID"],
    ["子表盘组件结束ID", "sub-dial component end ID"],
    ["子表盘", "sub-dial"],
    ["组件", "component"],
    ["开始", "start"],
    ["结束", "end"],
    ["表盘", "watchface"],
    ["噪音", "noise"],
    ["风速", "wind speed"],
    ["可见度", "visibility"],
    ["湿度", "humidity"],
    ["英文字母", "english letters"],
    ["大后天", "in three days"],
    ["后后天", "in four days"],
    ["后天", "tomorrow+1"],
    ["明天", "tomorrow"],
    ["当天", "today"],
    ["今天", "today"],
    ["本地", "local"],
    ["二维码", "QR code"],
    ["号", "date"],
    ["月份", "month"],
    ["星期", "week"],
    ["日期", "date"],
    ["农历", "lunar"],
    ["显示", "display"],
    ["主题", "theme"],
    ["提醒框", "reminder box"],
    ["倒计时", "countdown"],
    ["间隔", "interval"],
    ["强度", "strength"],
    ["头像", "avatar"],
    ["用户", "user"],
    ["网络", "network"],
    ["世界", "world"],
    ["城市", "city"],
    ["可见度", "visibility"],
    ["湿度", "humidity"],
    ["风速", "wind speed"],
    ["闹钟", "alarm"],
    ["日出", "sunrise"],
    ["日落", "sunset"],
    ["月相", "moon phase"],
    ["名称", "name"],
    ["歌名", "song title"],
    ["歌词", "lyrics"],
    ["动画", "animation"],
    ["相册", "album"],
    ["适配底图", "fits background"],
    ["不适配底图", "not fit background"],
    ["边框表盘中的像素艺术位置", "pixel art position in framed watchface"],
    ["年", "year"],
    ["月", "month"],
    ["日", "day"],
    ["分", "minute"],
    ["制", "mode"]
  ];

  function translateZhCommentToEnglish(zhComment, id) {
    let out = String(zhComment || "");
    out = out
      .replace(/[０-９]/g, (ch) => String(ch.charCodeAt(0) - 65248))
      .replace(/（/g, "(")
      .replace(/）/g, ")")
      .replace(/，/g, ",")
      .replace(/：/g, ":");
    for (const [from, to] of ZH_COMMENT_EN_REPLACERS) {
      out = out.split(from).join(to);
    }
    out = out
      .replace(/[\u4e00-\u9fa5]/g, " ")
      .replace(/[，。；、【】《》“”‘’]/g, " ")
      .replace(/\s+/g, " ")
      .replace(/\s*([,:;()\-])\s*/g, "$1 ")
      .trim();
    if (!out) return `Element ${id}`;
    return out.replace(/^./, (c) => c.toUpperCase());
  }

  function dispComment(disp) {
    if (tf.definition(Number(disp))) return tf.displayLabel(disp);
    const id = toNum(disp, NaN);
    if (!Number.isFinite(id)) return "";
    const zhText = String(DISP_COMMENT_ZH_MAP[id] || "").trim();
    const locale = String(getLocaleCode() || "").toLowerCase();
    if (locale.startsWith("zh")) {
      return zhText || `显示元素 ${id}`;
    }
    if (!zhText) return `Element ${id}`;
    return translateZhCommentToEnglish(zhText, id);
  }

  function formatDispOptionText(disp) {
    const id = toNum(disp, 0);
    return `${id} | ${dispComment(id)}`;
  }

  const DISP_CATEGORY_ORDER = [
    "disp.cat.timeDate",
    "disp.cat.weather",
    "disp.cat.lunar",
    "disp.cat.audio",
    "disp.cat.appNet",
    "disp.cat.image",
    "disp.cat.pointerComponent",
    "disp.cat.text",
    "disp.cat.album",
    "tf.components",
    "disp.cat.other"
  ];

  function dispCategoryKey(disp, name) {
    const upper = String(name || "").toUpperCase();
    if (disp >= 261 && disp <= 279) return "disp.cat.pointerComponent";
    if (POINTER_DISP_IDS.has(disp) || /POINT|DIAL|COMPONENT|CALENDAR_WATCH/.test(upper)) return "disp.cat.pointerComponent";
    if (/CHINA_|JIEQI|CONST|GOOD|BAD|LUNAR/.test(upper)) return "disp.cat.lunar";
    // DIVOOM_CLOCK_DISP_SUPPORT_TEMP_PIC：摄氏/华氏双图资源，归为图像类而非天气文本
    if (disp === 172) return "disp.cat.image";
    if (/WEATHER|TEMP|WIND|VISIBILITY|HUMI|DAY_NIGHT|SUNRISE|SUNSET|TIDAL|PHASE_MOON/.test(upper)) return "disp.cat.weather";
    if (/MUSIC|SPOTIFY|EQ|ALARM|NOISE/.test(upper)) return "disp.cat.audio";
    if (/APP_ITEM|APP_NET|APP_CON|APP_PIC|APP_TITLE|NET\d+_|NET_PIC|NET_TEXT|USER_TEXT|CALENDAR_EVENT|QR_CODE/.test(upper)) {
      return "disp.cat.appNet";
    }
    if (IMAGE_DISP_IDS.has(disp) || /IMAGE|GIF|PIC|PHOTO|ALBUM|HEAD_IMG/.test(upper)) return "disp.cat.image";
    if (/TEXT|WORD|NEWS|TITLE|COUNT_DOWN|DAYS_OF_LOVE/.test(upper)) return "disp.cat.text";
    if (/HOUR|MIN|SECOND|WEEK|YEAR|MON|DAY|DATE|TIME|AM_PM/.test(upper)) return "disp.cat.timeDate";
    return "disp.cat.other";
  }

  class FontStore {
    constructor(onStatus, onChanged) {
      this.onStatus = onStatus;
      this.onChanged = onChanged;
      this.fontMeta = new Map();
      this.fontFilesByName = new Map();
      this.fontFileById = new Map();
      this.ttfFamilies = new Map();
      this.imageBuffers = new Map();
      this.imageGlyphCache = new Map();
      this.imageGlyphPending = new Map();
      this.fetchAttempted = new Set();
      this.logs = [];
    }

    log(msg) {
      const t = `[${new Date().toLocaleTimeString()}] ${msg}`;
      this.logs.push(t);
      if (this.logs.length > 90) this.logs.shift();
      if (this.onStatus) this.onStatus(this.logs.join("\n"));
    }

    getMeta(id) {
      const n = toNum(id, NaN);
      if (!Number.isFinite(n)) return null;
      return this.fontMeta.get(n) || this.fontMeta.get(String(n)) || null;
    }

    getAllMetas() {
      return [...this.fontMeta.values()].sort((a, b) => a.id - b.id);
    }

    getFamily(id) {
      this.ensureOnDemandFetch(id);
      return this.ttfFamilies.get(id) || "";
    }

    parseFontListLike(raw) {
      const list = Array.isArray(raw?.font_list)
        ? raw.font_list
        : Array.isArray(raw?.FontList)
          ? raw.FontList
          : Array.isArray(raw)
            ? raw
            : [];
      if (!list.length) return 0;

      let count = 0;
      for (const item of list) {
        const id = toNum(item.id ?? item.ID, NaN);
        if (!Number.isFinite(id)) continue;
        const prev = this.fontMeta.get(id) || { id };
        const merged = {
          id,
          type: toNum(item.type ?? item.Type, prev.type ?? 1),
          url: String(item.url ?? item.Url ?? prev.url ?? ""),
          charset: String(item.charset ?? item.Charset ?? prev.charset ?? ""),
          name: String(item.name ?? item.Name ?? item.NameEn ?? item.NameCn ?? prev.name ?? "")
        };
        this.fontMeta.set(id, merged);
        count++;
      }
      this.log(`已合并字体元数据 ${count} 条。`);
      this.bindFilesToMetas();
      this.onChanged?.();
      return count;
    }

    parseFontNamesLike(raw) {
      const list = Array.isArray(raw?.font_list) ? raw.font_list : [];
      if (!list.length) return 0;
      let c = 0;
      for (const row of list) {
        const id = toNum(row.id ?? row.ID, NaN);
        if (!Number.isFinite(id)) continue;
        const meta = this.fontMeta.get(id) || { id, type: 1, url: "", charset: "" };
        meta.name = String(row.name ?? row.Name ?? meta.name ?? "");
        this.fontMeta.set(id, meta);
        c++;
      }
      this.log(`已合并字体名称 ${c} 条。`);
      this.onChanged?.();
      return c;
    }

    putFile(file) {
      const lower = file.name.toLowerCase();
      this.fontFilesByName.set(lower, file);
      const base = stripExt(lower);
      const match = base.match(/(^|[_\-])(\d{1,5})(?=$|[_\-])/);
      if (match) {
        const fileNum = toNum(match[2], NaN);
        // 当前规则：文件名 = 字体ID + 1，例如 289.bin -> font id 288
        const mappedId = fileNum - 1;
        if (Number.isFinite(mappedId) && mappedId >= 0 && !this.fontFileById.has(mappedId)) {
          this.fontFileById.set(mappedId, file);
        }
      }
    }

    async addFiles(fileList) {
      const files = [...fileList];
      files.forEach((f) => this.putFile(f));
      this.log(`已读入文件 ${files.length} 个。`);
      await this.bindFilesToMetas();
      this.onChanged?.();
    }

    async bindFilesToMetas() {
      for (const meta of this.fontMeta.values()) {
        if (!this.fontFileById.has(meta.id)) {
          const fileId = toNum(meta.id, NaN) + 1;
          const candidates = Number.isFinite(fileId) && fileId >= 0
            ? [`${fileId}.bin`, `${fileId}.BIN`]
            : [];
          let found = null;
          for (const n of candidates) {
            if (!n) continue;
            found = this.fontFilesByName.get(n.toLowerCase());
            if (found) break;
          }
          if (found) this.fontFileById.set(meta.id, found);
        }

        if (this.fontFileById.has(meta.id)) {
          const file = this.fontFileById.get(meta.id);
          if (toNum(meta.type, 1) === 1) {
            await this.ensureTtfFamily(meta.id, file);
          } else {
            await this.ensureImageBuffer(meta.id, file);
          }
        }
      }
      this.onChanged?.();
    }

    async ensureTtfFamily(id, file) {
      if (this.ttfFamilies.has(id)) return this.ttfFamilies.get(id);
      try {
        const ab = await file.arrayBuffer();
        const family = `wf-font-${id}`;
        const face = new FontFace(family, ab);
        await face.load();
        document.fonts.add(face);
        this.ttfFamilies.set(id, family);
        this.log(`TTF 字体可用: id=${id}, file=${file.name}`);
        return family;
      } catch (e) {
        const reason = e && e.message ? e.message : String(e);
        this.log(`TTF 字体加载失败: id=${id}, file=${file.name}, reason=${reason}`);
        return "";
      }
    }

    async ensureImageBuffer(id, file) {
      if (this.imageBuffers.has(id)) return this.imageBuffers.get(id);
      try {
        const ab = await file.arrayBuffer();
        this.imageBuffers.set(id, ab);
        this.log(`图像字体缓冲已加载: id=${id}, file=${file.name}, size=${ab.byteLength}`);
        return ab;
      } catch (e) {
        this.log(`图像字体缓冲加载失败: id=${id}, file=${file.name}`);
        return null;
      }
    }

    ensureOnDemandFetch(id) {
      const fontId = toNum(id, NaN);
      if (!Number.isFinite(fontId)) return;
      if (this.fontFileById.has(fontId)) return;
      if (this.fetchAttempted.has(fontId)) return;
      const meta = this.getMeta(fontId);
      if (!meta) return;

      this.fetchAttempted.add(fontId);
      const candidates = [];
      const seen = new Set();
      const add = (name) => {
        if (!name) return;
        const n = String(name).trim();
        if (!n) return;
        const key = n.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        candidates.push(n);
      };
      const localFileId = fontId + 1;
      add(`${localFileId}.bin`);
      add(`${localFileId}.BIN`);
      if (!candidates.length) return;

      (async () => {
        let basePaths = Array.isArray(runtime.fontBasePaths) && runtime.fontBasePaths.length
          ? runtime.fontBasePaths
          : [withBase("font/")];
        if (bundledTemplateCatalog.fontOverrides?.[fontId]) basePaths = [withBase("template/demo/fonts/"), ...basePaths];
        for (const local of candidates) {
          for (const base of basePaths) {
            try {
              const url = `${ensureSlash(base)}${local}`;
              const res = await fetch(url, { cache: "no-store" });
              if (!res.ok) continue;
              const blob = await res.blob();
              const file = new File([blob], local, { type: blob.type || "application/octet-stream" });
              this.putFile(file);
              this.fontFileById.set(fontId, file);
              if (toNum(meta.type, 1) === 1) await this.ensureTtfFamily(fontId, file);
              else await this.ensureImageBuffer(fontId, file);
              this.log(`按需读取字体成功: id=${fontId}, file=${local}, base=${base}`);
              this.onChanged?.();
              return;
            } catch (e) {
              // keep trying other base paths
            }
          }
        }
        this.log(`按需读取字体失败: id=${fontId}（已按 ID+1.BIN 规则尝试）`);
      })();
    }

    isImageFont(id) {
      const n = toNum(id, NaN);
      if (!Number.isFinite(n)) return false;
      const meta = this.getMeta(n);
      if (meta) {
        if (toNum(meta.type, 1) === 0) return true;
        const url = String(meta.url || "").toLowerCase();
        // 设备 font_info 中图像资源多为 .bin；防止 type 字段异常时编辑区与画布不一致
        if (url.endsWith(".bin")) return true;
      }
      if (this.imageBuffers.has(n)) return true;
      return false;
    }

    async ensureGlyph(meta, char) {
      const key = `${meta.id}:${char}`;
      if (this.imageGlyphCache.has(key)) return this.imageGlyphCache.get(key);
      if (this.imageGlyphPending.has(key)) return null;
      const pending = (async () => {
        try {
          const buffer = this.imageBuffers.get(meta.id);
          if (!buffer) return null;
          if (!meta.charset) return null;
          const pos = meta.charset.indexOf(char);
          if (pos < 0) return null;

          const tableOff = 2 + pos * 4;
          if (tableOff + 4 > buffer.byteLength) return null;
          const dv = new DataView(buffer);
          const start = dv.getUint32(tableOff, true);
          let end = buffer.byteLength;
          if (pos < meta.charset.length - 1) {
            if (tableOff + 8 > buffer.byteLength) return null;
            end = dv.getUint32(tableOff + 4, true);
          }
          if (start >= end || end > buffer.byteLength) return null;

          const blob = new Blob([buffer.slice(start, end)], { type: "image/webp" });
          const url = URL.createObjectURL(blob);
          const img = new Image();
          await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = reject;
            img.src = url;
          });
          URL.revokeObjectURL(url);
          this.imageGlyphCache.set(key, img);
          return img;
        } catch (e) {
          return null;
        } finally {
          this.imageGlyphPending.delete(key);
        }
      })();
      this.imageGlyphPending.set(key, pending);
      return null;
    }

    drawImageFontText(ctx, text, item, rect, fontIdOverride) {
      const fontId = toNum(fontIdOverride != null ? fontIdOverride : item.font, 0);
      const meta = this.getMeta(fontId);
      if (!meta || !this.isImageFont(fontId)) return false;
      if (!meta.charset) return false;
      if (!this.imageBuffers.has(fontId)) {
        this.ensureOnDemandFetch(fontId);
        return false;
      }

      const chars = [...String(text ?? "")];
      if (!chars.length) return true;

      const spacingPx = normalizeCharSpacing(item.sep, 0);
      const glyphs = chars.map((ch) => {
        const g = this.imageGlyphCache.get(`${fontId}:${ch}`) || null;
        if (!g) this.ensureGlyph(meta, ch);
        return g;
      });
      let maxGlyphH = 0;
      let sumGlyphW = 0;
      let loadedGlyphCount = 0;
      for (const glyph of glyphs) {
        if (!glyph) continue;
        const glyphW = Math.max(1, glyph.width);
        const glyphH = Math.max(1, glyph.height);
        sumGlyphW += glyphW;
        maxGlyphH = Math.max(maxGlyphH, glyphH);
        loadedGlyphCount++;
      }
      const fallbackH = maxGlyphH > 0
        ? maxGlyphH
        : Math.max(10, Math.round(Math.max(12, rect.h * 0.8)));
      const estimatedW = loadedGlyphCount > 0
        ? Math.max(8, Math.round(sumGlyphW / loadedGlyphCount))
        : Math.max(8, Math.round(fallbackH * 0.62));
      let totalW = 0;
      for (let i = 0; i < glyphs.length; i++) {
        const g = glyphs[i];
        if (g) {
          totalW += Math.max(1, g.width);
        } else {
          totalW += estimatedW;
        }
        if (i < glyphs.length - 1) totalW += spacingPx;
      }

      let x = rect.x + 2;
      const align = guessAlign(item.alig ?? item.align);
      if (align === "center") x = rect.x + Math.max(0, (rect.w - totalW) / 2);
      if (align === "right") x = rect.x + Math.max(0, rect.w - totalW - 2);
      const lineH = Math.max(maxGlyphH, fallbackH);
      const lineTop = rect.y + (rect.h - lineH) / 2;

      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i];
        const img = glyphs[i];
        if (img) {
          const glyphW = Math.max(1, img.width);
          const glyphH = Math.max(1, img.height);
          const glyphY = lineTop + (lineH - glyphH) / 2;
          ctx.drawImage(img, x, glyphY, glyphW, glyphH);
          x += glyphW;
        } else {
          // Keep logical advance width while glyph is missing/not ready, no color fallback.
          x += estimatedW;
        }
        if (i < chars.length - 1) x += spacingPx;
      }
      return true;
    }
  }

  const dom = {
    selectLang: byId("select-lang"),
    appTitle: byId("app-title"),
    appSubtitle: byId("app-subtitle"),
    lblLang: byId("lbl-lang"),
    lblLanDevice: byId("lbl-lan-device"),
    selectLanDevice: byId("select-lan-device"),
    btnRefreshLanDevices: byId("btn-refresh-lan-devices"),
    btnLanCopyDebug: byId("btn-lan-copy-debug"),
    mainLayout: byId("main-layout"),
    rightEditorPanel: byId("right-editor-panel"),
    appModeStrip: byId("app-mode-strip"),
    appModeLocal: byId("app-mode-local"),
    appModeTemplate: byId("app-mode-template"),
    panelLocalShell: byId("panel-local-shell"),
    panelTemplateShell: byId("panel-template-shell"),
    topbarShellLocalOnly: byId("topbar-shell-local-only"),
    btnApplyTemplate: byId("btn-apply-template"),
    btnViewPendingTemplates: byId("btn-view-pending-templates"),
    btnSyncTemplates: byId("btn-sync-templates"),
    btnViewPendingFonts: byId("btn-view-pending-fonts"),
    btnSyncFonts: byId("btn-sync-fonts"),
    fontPendingDialog: byId("font-pending-dialog"),
    fontPendingTitle: byId("font-pending-title"),
    fontPendingHint: byId("font-pending-hint"),
    fontPendingToolbar: byId("font-pending-toolbar"),
    fontPendingSelection: byId("font-pending-selection"),
    fontPendingList: byId("font-pending-list"),
    btnFontPendingSelectAll: byId("btn-font-pending-select-all"),
    btnFontPendingSelectNone: byId("btn-font-pending-select-none"),
    btnFontPendingCancel: byId("btn-font-pending-cancel"),
    btnFontPendingDownload: byId("btn-font-pending-download"),
    fontDownloadProgress: byId("font-download-progress"),
    fontDownloadStatus: byId("font-download-status"),
    fontDownloadCount: byId("font-download-count"),
    templateSyncStatus: byId("template-sync-status"),
    templateBrowseCard: byId("template-browse-card"),
    templatePendingCard: byId("template-pending-card"),
    lblTemplatePending: byId("lbl-template-pending"),
    templatePendingHint: byId("template-pending-hint"),
    btnTemplatePendingBack: byId("btn-template-pending-back"),
    templatePendingCategoryRail: byId("template-pending-category-rail"),
    templatePendingList: byId("template-pending-list"),
    templateDownloadDialog: byId("template-download-dialog"),
    templateDownloadTitle: byId("template-download-title"),
    templateDownloadProgress: byId("template-download-progress"),
    templateDownloadStatus: byId("template-download-status"),
    browseTemplateToolbarHint: byId("browse-template-toolbar-hint"),
    btnNewWatchface: byId("btn-new-watchface"),
    btnImportWatchface: byId("btn-import-watchface"),
    inputImportWatchfaceJson: byId("input-import-watchface-json"),
    localWatchHint: byId("local-watch-hint"),
    localWatchfaceList: byId("local-watchface-list"),
    secCanvasTitle: byId("sec-canvas-title"),
    requestUrl: byId("txt-request-url"),
    requestTime: byId("txt-request-time"),
    requestHelp: byId("request-help-dialog"),
    secBackgroundTitle: byId("sec-background-title"),
    secItemlistTitle: byId("sec-itemlist-title"),
    secEditorTitle: byId("sec-editor-title"),
    lblTemplateCategory: byId("lbl-template-category"),
    lblInputZoom: byId("lbl-input-zoom"),
    lblInputBgFile: byId("lbl-input-bg-file"),
    lblBgSourcePath: byId("lbl-bg-source-path"),
    lblCurrentClock: byId("lbl-current-clock"),
    lblClockId: byId("lbl-clock-id"),
    lblItemCount: byId("lbl-item-count"),
    legendImage: byId("legend-image"),
    legendText: byId("legend-text"),
    legendPointer: byId("legend-pointer"),
    selectTemplateCategory: byId("select-template-category"),
    templateCategoryRail: byId("template-category-rail"),
    templateHint: byId("template-hint"),
    templateList: byId("template-list"),
    inputZoom: byId("input-zoom"),
    txtZoom: byId("txt-zoom"),
    inputBgFile: byId("input-bg-file"),
    txtBgSourcePath: byId("txt-bg-source-path"),
    btnClearBg: byId("btn-clear-bg"),
    btnLanApplyWatchfaceConfig: byId("btn-lan-apply-config"),
    btnLanShowCurrentClockOnDevice: byId("btn-lan-show-current-clock"),
    btnLanCreateOnDevice: byId("btn-lan-create-on-device"),
    lanCreateDialog: byId("lan-create-dialog"),
    lanCreateForm: byId("lan-create-form"),
    lanCreateBody: byId("lan-create-body"),
    lanCreateCancel: byId("lan-create-cancel"),
    lanCreateSubmit: byId("lan-create-submit"),
    lanCreateTitle: byId("lan-create-title"),
    lanShareOption: byId("lan-share-option"),
    lanSharePublic: byId("lan-share-public"),
    lanSharePublicLabel: byId("lan-share-public-label"),
    lanShareNote: byId("lan-share-note"),
    lanSharePreviewField: byId("lan-share-preview-field"),
    lanSharePreviewLabel: byId("lan-share-preview-label"),
    lanPreviewReset: byId("lan-preview-reset"),
    lanPreviewResetField: byId("lan-preview-reset-field"),
    lanSharePreview: byId("lan-share-preview"),
    lanSharePreviewNote: byId("lan-share-preview-note"),
    lanShareMessageField: byId("lan-share-message-field"),
    lanShareMessage: byId("lan-share-message"),
    lanShareMessageLabel: byId("lan-share-message-label"),
    lanShareError: byId("lan-share-error"),
    btnLanReviewHistory: byId("btn-lan-review-history"),
    lanReviewDialog: byId("lan-review-dialog"),
    lanReviewTitle: byId("lan-review-title"),
    lanReviewClock: byId("lan-review-clock"),
    lanReviewClockLabel: byId("lan-review-clock-label"),
    lanReviewStatusLabel: byId("lan-review-status-label"),
    lanReviewStatus: byId("lan-review-status"),
    lanReviewRecords: byId("lan-review-records"),
    lanReviewFeedback: byId("lan-review-feedback"),
    lanReviewRefresh: byId("lan-review-refresh"),
    lanReviewEdit: byId("lan-review-edit"),
    lanReviewClose: byId("lan-review-close"),
    lanMessageDialog: byId("lan-message-dialog"),
    lanMessageDialogBody: byId("lan-message-dialog-body"),
    lanMessageDialogOk: byId("lan-message-dialog-ok"),
    lanMessageDialogCopy: byId("lan-message-dialog-copy"),
    localSaveNamedDialog: byId("local-save-named-dialog"),
    localSaveNamedTitle: byId("local-save-named-title"),
    localSaveNamedBody: byId("local-save-named-body"),
    localSaveNamedLabel: byId("local-save-named-label"),
    localSaveNamedInput: byId("local-save-named-input"),
    localSaveNamedLater: byId("local-save-named-later"),
    localSaveNamedDiscard: byId("local-save-named-discard"),
    localSaveNamedCancel: byId("local-save-named-cancel"),
    localSaveNamedSubmit: byId("local-save-named-submit"),
    // Left font resource panel is removed, keep these optional for compatibility.
    inputFontFilter: byId("input-font-filter"),
    builtinFontList: byId("builtin-font-list"),
    selectFontPreview: byId("select-font-preview"),
    inputFontPreviewText: byId("input-font-preview-text"),
    fontPreviewCanvas: byId("font-preview-canvas"),
    fontStatus: byId("font-status"),
    txtClockTitle: byId("txt-clock-title"),
    txtClockId: byId("txt-clock-id"),
    txtItemCount: byId("txt-item-count"),
    canvas: byId("watchface-canvas"),
    previewStage: byId("preview-stage"),
    itemList: byId("item-list"),
    btnAddItem: byId("btn-add-item"),
    btnDupItem: byId("btn-dup-item"),
    btnDelItem: byId("btn-del-item"),
    btnItemUp: byId("btn-item-up"),
    btnItemDown: byId("btn-item-down"),
    itemEditor: byId("item-editor"),
    fileProtocolBanner: byId("file-protocol-banner"),
    fileBannerTitle: byId("file-banner-title"),
    fileBannerBody: byId("file-banner-body"),
    btnDismissFileBanner: byId("btn-dismiss-file-banner"),
    btnAbout: byId("btn-about"),
    aboutDialog: byId("about-dialog"),
    aboutTitle: byId("about-title"),
    aboutIntro: byId("about-intro"),
    aboutDblhint: byId("about-dblhint"),
    aboutVersionLine: byId("about-version-line"),
    aboutDoubleclickZone: byId("about-doubleclick-zone"),
    aboutClose: byId("about-close"),
    aboutAdminExit: byId("about-admin-exit"),
    adminModeBadge: byId("admin-mode-badge"),
    adminPasswordDialog: byId("admin-password-dialog"),
    adminPasswordTitle: byId("admin-password-title"),
    adminPasswordCaption: byId("admin-password-caption"),
    adminPasswordFieldRow: byId("admin-password-field-row"),
    adminPasswordLabelText: byId("admin-password-label-text"),
    adminPasswordInput: byId("admin-password-input"),
    adminPasswordStatus: byId("admin-password-status"),
    adminPasswordCancel: byId("admin-password-cancel"),
    adminPasswordSubmit: byId("admin-password-submit")
  };

  /** 模板列表依赖的节点：避免极少数环境下脚本早于节点插入导致 byId 为 null。 */
  function syncTemplateDomRefs() {
    const sel = byId("select-template-category");
    const rail = byId("template-category-rail");
    const hint = byId("template-hint");
    const list = byId("template-list");
    const bgPath = byId("txt-bg-source-path");
    const lblBgPath = byId("lbl-bg-source-path");
    if (sel) dom.selectTemplateCategory = sel;
    if (rail) dom.templateCategoryRail = rail;
    if (hint) dom.templateHint = hint;
    if (list) dom.templateList = list;
    if (bgPath) dom.txtBgSourcePath = bgPath;
    if (lblBgPath) dom.lblBgSourcePath = lblBgPath;
    const btnViewPending = byId("btn-view-pending-templates");
    const btnSync = byId("btn-sync-templates");
    const syncStatus = byId("template-sync-status");
    if (btnViewPending) dom.btnViewPendingTemplates = btnViewPending;
    if (btnSync) dom.btnSyncTemplates = btnSync;
    if (syncStatus) dom.templateSyncStatus = syncStatus;
  }

  const watchCtx = dom.canvas.getContext("2d");
  const warnings = document.createElement("div");
  warnings.className = "tf-errors";
  warnings.setAttribute("aria-live","polite");
  dom.itemEditor.before(warnings);

  function redrawSettings(index=state.selectedIndex, edited=true) {
    state.selectedIndex=index;
    syncItemIdList();
    refreshItemListUi();
    rebuildItemEditor();
    renderWatchface();
    if(edited) onLocalConfigEdited();
  }
  function checkDisplay(items = visibleItems()) {
    const issues = tf.problems({ ...state.config, ItemList: items }, state.width, state.height, dispComment);
    showIssues(warnings, items, issues, (index, edited) =>
      redrawSettings(state.config.ItemList.indexOf(items[index]), edited));
    return issues[0];
  }
  let deviceFonts;
  function editorFonts() {
    if (deviceFonts && deviceFonts.id === resolveSelectedLanDeviceId()) return deviceFonts.fonts;
    return fontCatalog(fontStore.getAllMetas());
  }
  function usesDisplayFont(item) {
    const d = Number(item.disp);
    return !tf.component(d) && !tf.album(d) && !IMAGE_DISP_IDS.has(d) &&
      !POINTER_DISP_IDS.has(d) && !isLocalAssetDisp(d);
  }
  async function readDeviceFonts() {
    const id = resolveSelectedLanDeviceId();
    if (!id) throw Error(t("lan.err.noDeviceId"));
    const data = await divoomJson("Device/GetLocalFontList", {}, AbortSignal.timeout(8000));
    if (id !== resolveSelectedLanDeviceId()) throw Error("设备已切换，请重新提交。");
    const fonts = fontCatalog(data.FontList);
    if (!fonts.size) throw Error("设备字体列表为空，请刷新设备后重试。");
    deviceFonts = {id, fonts};
    return fonts;
  }
  function refreshFontChoices() {
    // Update only the font menu, preserving unsaved text and active catalog downloads.
    readDeviceFonts().then(() => {
      const field = document.querySelector('select[data-key="font"]');
      const item = state.config.ItemList[state.selectedIndex];
      if (!field || !item) return;
      const next = buildFontSelectForEditor(resolveItemFontId(item));
      field.replaceChildren(...next.options);
      field.disabled = next.disabled;
      field.value = String(resolveItemFontId(item));
    }).catch(e => fontStore.log(errorToText(e)));
  }
  async function checkBeforeSend() {
    const items = visibleItems();
    const first = checkDisplay(items);
    if (first) {
      redrawSettings(state.config.ItemList.indexOf(items[first.index]), false);
      warnings.scrollIntoView({block:"nearest"});
      throw Error(first.message);
    }
    if (items.some(usesDisplayFont)) {
      const fonts = await readDeviceFonts();
      const index = invalidFontLayer(items, fonts, usesDisplayFont);
      if (index >= 0) {
        redrawSettings(state.config.ItemList.indexOf(items[index]), false);
        throw Error(`${tf.layerLabel(index, dispComment(items[index].disp))} 的字体 #${items[index].font} 不在设备字体列表中，请重新选择字体。建议使用 #${defaultTextFont(fonts)}。`);
      }
    }
    if (!tf.settings(state.config).length) return;
    const caps=await divoomJson("Device/GetLanCapabilities",{},AbortSignal.timeout(6000));
    if(!caps.SupportsClockAppConfig) throw Error("当前设备不支持这些显示设置，请升级固件。");
    if(state.config.ItemList.filter(i=>tf.component(i.disp)).length>Number(caps.MaxClockComponents || 19))
      throw Error("组件数量超过设备容量。");
  }
  let drag;
  dom.canvas.style.touchAction="none";
  function canvasHit(e) {
    if(sidebarBrowseMode!=="local") return null;
    const canvas=dom.canvas,box=canvas.getBoundingClientRect();
    const sx=state.width/canvas.clientWidth,sy=state.height/canvas.clientHeight;
    const point={x:(e.clientX-box.left-canvas.clientLeft)*sx,y:(e.clientY-box.top-canvas.clientTop)*sy};
    const list=state.config.ItemList;
    const selected=list[state.selectedIndex];
    if(selected && isVisibleDisp(selected.disp) && !tf.component(selected.disp)){
      const edge=hitGrip(outlineBoxForCanvasItem(selected,selected.disp),point,sx);
      if(edge) return {idx:state.selectedIndex,edge,sx,sy};
    }
    // 列表中手动选中的元素优先，否则优先选小元素，面积相同时选最后绘制的元素。
    let hit = null;
    let minArea = Infinity;
    for (const { item, idx } of paintOrder(list)) {
      if (!isVisibleDisp(item.disp)) continue;
      const { x, y, w, h } = outlineBoxForCanvasItem(item, item.disp);
      if (point.x < x || point.x > x + w || point.y < y || point.y > y + h) continue;
      if (item === state.listSelectedItem) return { idx, edge: "", sx, sy };
      if (w * h <= minArea) {
        minArea = w * h;
        hit = { idx, edge: "", sx, sy };
      }
    }
    return hit;
  }
  dom.canvas.addEventListener("pointerdown",e=>{
    if(drag || e.button!==0) return;
    const hit=canvasHit(e);
    if(!hit) return;
    e.preventDefault();
    const item=state.config.ItemList[hit.idx];
    const original={x:item.x,y:item.y,w:item.w,h:item.h,angle:item.angle};
    const minSize=outlineBoxForCanvasItem({...item,w:0},item.disp).w;
    drag={...hit,item,original,minSize,id:e.pointerId,x:e.clientX,y:e.clientY};
    dom.canvas.setPointerCapture(e.pointerId);
    if(hit.idx!==state.selectedIndex) redrawSettings(hit.idx,false);
  });
  function updateDrag(e){
    const d=drag;
    if(!d || d.id!==e.pointerId || state.config.ItemList[d.idx]!==d.item) return;
    const dx=e.clientX-d.x,dy=e.clientY-d.y;
    if(!d.changed && Math.hypot(dx,dy)<2) return;
    const next=transformBox(d.original,d.edge,dx*d.sx,dy*d.sy,state.width,state.height,d.minSize);
    d.changed=true;
    Object.assign(d.item,next);
    for(const key of Object.keys(next)){
      const input=dom.itemEditor.querySelector('input[data-key="'+key+'"]');
      if(input) input.value=next[key];
    }
    renderWatchface();
  }
  dom.canvas.addEventListener("pointermove",e=>{
    if(drag) return updateDrag(e);
    const hit=canvasHit(e);
    dom.canvas.style.cursor=hit ? (hit.edge ? hit.edge+"-resize" : "move") : "";
  });
  function finishDrag(e) {
    const d=drag;
    if(!d || d.id!==e.pointerId) return;
    if(e.type==="pointerup") updateDrag(e);
    drag=null;
    dom.canvas.style.cursor="";
    if(!d.changed || state.config.ItemList[d.idx]!==d.item) return;
    const cancel=e.type==="pointercancel";
    if(cancel) Object.assign(d.item,d.original);
    redrawSettings(d.idx,!cancel);
  }
  for(const type of ["pointerup","pointercancel","lostpointercapture"]) dom.canvas.addEventListener(type,finishDrag);
  const fontPreviewCtx = dom.fontPreviewCanvas?.getContext("2d") || null;
  let currentLanguageEnum = DEFAULT_LANGUAGE_ENUM;

  const state = {
    width: 800,
    height: 1280,
    zoom: 55,
    config: {
      ClockId: 0,
      NameCn: "Untitled",
      ItemList: [],
      ItemIdList: []
    },
    selectedIndex: -1,
    listSelectedItem: null,
    previewTextOverrides: new Map(),
    backgroundImage: null,
    backgroundName: "",
    backgroundObjectUrl: "",
    /** 模板底图等：只读框展示的绝对 URL 或本地上传说明（浏览器无法取得真实磁盘路径） */
    backgroundSourceLabel: "",
    tickHandle: null
  };

  let photoAlbumDemoImages = [];
  const photoAlbumPreviewItemState = new WeakMap();

  let lanBaselineSignature = "";
  let lanBaselineBackground = null;
  let nextLanBackgroundKey = 0;
  const lanBackgroundKeys = new WeakMap();

  /**
   * 设备 PATCH（`wf_apply_item_patch` in `divoom_watchface_local_api.c`）允许按字段级补丁的列表。
   * 这里只列固件实际识别的字段；其它字段（如 `frameCount`）不会被设备读取，避免误发。
   */
  const LAN_PATCH_NUMBER_FIELDS = Object.freeze([
    "size",
    "x",
    "y",
    "w",
    "h",
    "disp",
    "alig",
    "sep",
    "font",
    "image_id",
    "angle",
    "hier",
    "transp",
    "animation"
  ]);
  const LAN_PATCH_HEX_COLOR_FIELDS = Object.freeze(["color_1", "color_2"]);

  /** 「我的设计」当前条目 id（空 = 未绑定已命名保存） */
  let activeLocalWatchfaceId = "";
  let activeDeviceClockIds = {};
  let designSyncGeneration = 0;
  let designSyncHint = "";
  let syncedExternalRequests = {};
  let unboundLegacyClockId = 0;
  let lanSubmitBusy = false;
  let lanSubmission = null;
  let lanReviewView = null;
  let lanReviewRevision = null;
  /** 判断相对上次保存/加载是否有修改（含未命名草稿） */
  let workspaceBaselineSig = "";
  let namingPromptDismissed = false;
  let autosaveTimer = 0;
  let namingDebounceTimer = 0;
  let saveNamedDialogResolver = null;
  /** 左侧：`local`=可编辑本地；`template`=仅浏览内置模板预览 */
  let sidebarBrowseMode = "local";
  let templateListNavTimer = 0;
  /** 模板模式下按预览区尺寸自动缩放画布 */
  let previewStageResizeObs = null;

  function syncWorkspaceBaseline() {
    workspaceBaselineSig = getLanDirtySnapshot();
  }

  function isWorkspaceDirtyVsBaseline() {
    if (!workspaceBaselineSig) return false;
    return getLanDirtySnapshot() !== workspaceBaselineSig;
  }

  function isWorkspaceDirtyUnsaved() {
    return isWorkspaceDirtyVsBaseline() && !activeLocalWatchfaceId;
  }

  const templateState = {
    ids: [],
    metaById: new Map(),
    classifyRows: [],
    selectedClassifyId: null,
    activeClockId: null,
    loading: false,
    error: "",
    source: "",
    loadToken: 0
  };

  const runtime = {
    fontCfgPath: "",
    fontBasePaths: [
      withBase("font/"),
      "./font/",
      "font/",
      "./html/font/",
      "../font/",
      "../html/font/",
      "/font/",
      "/html/font/"
    ]
  };

  const localDispAssets = new Map();

  function getLocalDispAsset(item) {
    return item ? (localDispAssets.get(item) || null) : null;
  }

  function clearLocalDispAsset(item) {
    if (!item) return;
    const old = localDispAssets.get(item);
    if (Array.isArray(old?.frames)) {
      for (const frame of old.frames) {
        if (frame && typeof frame.close === "function") {
          try {
            frame.close();
          } catch (e) {
            // ignore
          }
        }
      }
    }
    if (old?.objectUrl) {
      try {
        URL.revokeObjectURL(old.objectUrl);
      } catch (e) {
        // ignore
      }
    }
    localDispAssets.delete(item);
  }

  function setLocalDispAsset(item, asset) {
    if (!item) return;
    clearLocalDispAsset(item);
    if (asset) localDispAssets.set(item, asset);
  }

  function clearAllLocalDispAssets() {
    for (const asset of localDispAssets.values()) {
      if (Array.isArray(asset?.frames)) {
        for (const frame of asset.frames) {
          if (frame && typeof frame.close === "function") {
            try {
              frame.close();
            } catch (e) {
              // ignore
            }
          }
        }
      }
      if (asset?.objectUrl) {
        try {
          URL.revokeObjectURL(asset.objectUrl);
        } catch (e) {
          // ignore
        }
      }
    }
    localDispAssets.clear();
  }

  function clearBackgroundObjectUrl() {
    if (!state.backgroundObjectUrl) return;
    try {
      URL.revokeObjectURL(state.backgroundObjectUrl);
    } catch (e) {
      // ignore
    }
    state.backgroundObjectUrl = "";
  }

  function setBackgroundFromAsset(asset) {
    clearBackgroundObjectUrl();
    if (!asset?.image) {
      state.backgroundImage = null;
      state.backgroundName = "";
      return;
    }
    state.backgroundImage = asset.image;
    state.backgroundName = asset.name || "";
    state.backgroundObjectUrl = String(asset.objectUrl || "");
  }

  function isTemplateImageItem(item) {
    const disp = toNum(item?.disp, 0);
    return (
      POINTER_DISP_IDS.has(disp) ||
      IMAGE_DISP_IDS.has(disp) ||
      isLocalAssetDisp(disp) ||
      toNum(item?.image_id, 0) > 0 ||
      !!String(item?.image_addr || "")
    );
  }

  function getTemplateSlotByItem(clockId, item) {
    const disp = toNum(item?.disp, 0);
    const offset = TEMPLATE_DISP_OFFSET_TABLE[disp];
    if (Number.isFinite(offset) && offset >= 0) {
      return clockId * TEMPLATE_IMAGE_SLOT_COUNT + offset + 1;
    }
    const imageId = toNum(item?.image_id, 0);
    if (imageId > 0 && imageId <= TEMPLATE_IMAGE_SLOT_COUNT) {
      // image_id 在部分配置中可能直接是 1..128 槽位编号。
      return clockId * TEMPLATE_IMAGE_SLOT_COUNT + imageId;
    }
    if (imageId > TEMPLATE_IMAGE_SLOT_COUNT) {
      return imageId;
    }
    return null;
  }

  function parseTemplateIdsFromDirectoryText(text) {
    const src = String(text || "");
    const set = new Set();
    const re = /(\d+)\.cfg/ig;
    let m = null;
    while ((m = re.exec(src)) !== null) {
      const id = toNum(m[1], NaN);
      if (Number.isFinite(id) && id >= 0) set.add(id);
    }
    return [...set].sort((a, b) => a - b);
  }

  function collectTemplateCandidateIdsFromReport(report) {
    const set = new Set();
    const stats = report?.stats || {};
    const push = (v) => {
      const id = toNum(v, NaN);
      if (Number.isFinite(id) && id >= 0) set.add(id);
    };
    for (const id of Array.isArray(stats.configMissing) ? stats.configMissing : []) push(id);
    for (const row of Array.isArray(stats.dir15Missing) ? stats.dir15Missing : []) push(row?.id);
    for (const row of Array.isArray(stats.dir29MissingById) ? stats.dir29MissingById : []) push(row?.id);
    return [...set];
  }

  /** 内置模板分类表中的 clockId，用于扩充探测上界（report 里只有「缺失」id 时不得作为探测下界）。 */
  function collectClassifyCatalogClockIds() {
    const set = new Set();
    const classifyList = Array.isArray(getTemplateClassifyData()?.ClassifyList) ? getTemplateClassifyData().ClassifyList : [];
    for (const row of classifyList) {
      for (const id of Array.isArray(row.clockid) ? row.clockid : []) {
        const n = toNum(id, NaN);
        if (Number.isFinite(n) && n > 0) set.add(n);
      }
    }
    return [...set];
  }

  const fontStore = new FontStore(
    (txt) => {
      if (dom.fontStatus) dom.fontStatus.textContent = txt || "";
    },
    () => {
      refreshFontPreviewSelect();
      refreshItemListUi();
      rebuildItemEditor();
      renderWatchface();
      renderFontPreview();
    }
  );

  const editorFields = [
    { key: "item_id", type: "text", labelKey: "editor.itemId", full: true },
    { key: "disp", type: "disp-select", labelKey: "editor.disp" },
    { key: "font", type: "font-select", labelKey: "editor.font" },
    { key: "__preview_text__", type: "text", labelKey: "editor.previewText", full: true },
    { key: "size", type: "number", labelKey: "editor.size" },
    { key: "x", type: "number", labelKey: "editor.x" },
    { key: "y", type: "number", labelKey: "editor.y" },
    { key: "w", type: "number", labelKey: "editor.w" },
    { key: "h", type: "number", labelKey: "editor.h" },
    {
      key: "hier",
      type: "hier-tier",
      labelKey: "editor.hierTier"
    },
    { key: "alig", type: "align-select", labelKey: "editor.align" },
    { key: "sep", type: "number", labelKey: "editor.sep" },
    { key: "transp", type: "number", labelKey: "editor.transp" },
    { key: "color_1", type: "color-palette", labelKey: "editor.color1" },
    { key: "color_2", type: "color-palette", labelKey: "editor.color2" }
  ];

  const PRESET_COLORS = [
    "#ffffff", "#000000", "#ff0000", "#00ff00", "#0000ff", "#ffff00",
    "#ff00ff", "#00ffff", "#ff8c00", "#8a2be2", "#00bcd4", "#8fd2ff",
    "#90ee90", "#ffd700", "#ffa7c4", "#7f8c8d", "#2c3e50", "#e74c3c"
  ];
  const IMAGE_EDITOR_HIDDEN_FIELDS = new Set(["font", "size", "sep", "alig", "color_1", "color_2", "transp"]);
  /** 图像字体仅使用排版矩形与对齐；其余样式项在设备侧无效，编辑面板中隐藏。 */
  const IMAGE_FONT_EDITOR_VISIBLE_KEYS = new Set([
    "item_id",
    "disp",
    "font",
    "__preview_text__",
    "x",
    "y",
    "w",
    "h",
    "hier",
    "alig"
  ]);

  function setNodeText(node, value) {
    if (!node) return;
    node.textContent = String(value ?? "");
  }

  /** 「我的设计」且 ClockId=0 时不展示 “ClockId: 0”，改为未上传提示（模板浏览仍显示 ID）。 */
  function refreshToolbarClockIdUi() {
    if (dom.txtClockId && dom.lblClockId) {
      const cid = toNum(state.config?.ClockId, 0);
      if (sidebarBrowseMode === "local" && cid === 0) {
        dom.lblClockId.hidden = true;
        dom.txtClockId.textContent = t("ui.toolbar.clockIdNotUploaded");
      } else {
        dom.lblClockId.hidden = false;
        dom.lblClockId.textContent = t("ui.toolbar.clockId");
        dom.txtClockId.textContent = String(cid);
      }
    }
    refreshLanActionButtons();
  }

  function readAdminUnlockFromStorage() {
    try {
      return localStorage.getItem(ADMIN_UNLOCK_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  }

  function persistAdminUnlock(enabled) {
    try {
      if (enabled) localStorage.setItem(ADMIN_UNLOCK_STORAGE_KEY, "1");
      else localStorage.removeItem(ADMIN_UNLOCK_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }

  function configureAdminGateDialog(openUnlockedVariant) {
    if (!dom.adminPasswordDialog) return;
    const unlocked = Boolean(openUnlockedVariant);
    if (dom.adminPasswordTitle)
      setNodeText(dom.adminPasswordTitle, unlocked ? t("about.adminAlreadyTitle") : t("about.adminPwdTitle"));
    if (dom.adminPasswordCaption)
      setNodeText(
        dom.adminPasswordCaption,
        unlocked ? t("about.adminAlreadyBody") : t("about.adminPwdCaption")
      );
    if (dom.adminPasswordLabelText) setNodeText(dom.adminPasswordLabelText, t("about.adminPwdLabel"));
    if (dom.adminPasswordFieldRow) dom.adminPasswordFieldRow.hidden = unlocked;
    if (dom.adminPasswordInput) {
      dom.adminPasswordInput.value = "";
      dom.adminPasswordInput.disabled = unlocked;
      dom.adminPasswordInput.required = !unlocked;
    }
    if (dom.adminPasswordStatus) dom.adminPasswordStatus.textContent = "";
    if (dom.adminPasswordCancel) setNodeText(dom.adminPasswordCancel, t("lan.dialog.cancel"));
    if (dom.adminPasswordSubmit)
      setNodeText(dom.adminPasswordSubmit, unlocked ? t("about.adminPwdOk") : t("about.adminPwdSubmit"));
  }

  function syncAdminUnlockUi() {
    const on = readAdminUnlockFromStorage();
    document.documentElement.classList.toggle("editor-admin-mode", on);
    if (dom.adminModeBadge) {
      dom.adminModeBadge.hidden = !on;
      if (on) setNodeText(dom.adminModeBadge, t("about.adminBadge"));
    }
    if (dom.aboutAdminExit) {
      dom.aboutAdminExit.hidden = !on;
      setNodeText(dom.aboutAdminExit, t("about.adminExit"));
    }
    if (!dom.adminPasswordDialog?.open)
      configureAdminGateDialog(readAdminUnlockFromStorage());
    refreshTemplateSyncUi();
    refreshSidebarBrowseChrome();
  }

  let refreshDesktopUpdateUi = () => {};

  function refreshAboutDialogsI18n() {
    refreshDesktopUpdateUi();
    if (dom.aboutTitle) setNodeText(dom.aboutTitle, t("about.title"));
    if (dom.aboutIntro) setNodeText(dom.aboutIntro, t("about.intro"));
    if (dom.aboutDblhint) setNodeText(dom.aboutDblhint, t("about.dblhint"));
    if (dom.aboutVersionLine) setNodeText(dom.aboutVersionLine, t("about.versionLine", { tag: APP_BUILD_TAG }));
    if (dom.aboutDoubleclickZone)
      dom.aboutDoubleclickZone.setAttribute("aria-label", t("about.dblAria"));
    if (dom.btnAbout) setNodeText(dom.btnAbout, t("about.open"));
    if (dom.aboutClose) setNodeText(dom.aboutClose, t("about.close"));
    syncAdminUnlockUi();
    configureAdminGateDialog(readAdminUnlockFromStorage());
  }

  function wireAboutAdminUi() {
    if (dom.btnAbout && dom.aboutDialog?.showModal) {
      dom.btnAbout.addEventListener("click", () => {
        refreshAboutDialogsI18n();
        dom.aboutDialog.showModal();
      });
    }
    if (dom.aboutClose && dom.aboutDialog) dom.aboutClose.addEventListener("click", () => dom.aboutDialog.close());
    if (dom.aboutAdminExit) {
      dom.aboutAdminExit.addEventListener("click", () => {
        persistAdminUnlock(false);
        syncAdminUnlockUi();
        fontStore.log(t("about.adminLoggedOut"));
      });
    }
    const openGate = () => {
      configureAdminGateDialog(readAdminUnlockFromStorage());
      if (dom.adminPasswordDialog?.showModal) dom.adminPasswordDialog.showModal();
    };
    if (dom.aboutDoubleclickZone)
      dom.aboutDoubleclickZone.addEventListener("dblclick", (e) => {
        e.preventDefault();
        openGate();
      });

    const closeGate = () => {
      dom.adminPasswordDialog?.close?.();
      if (dom.adminPasswordInput) dom.adminPasswordInput.value = "";
      if (dom.adminPasswordStatus) dom.adminPasswordStatus.textContent = "";
    };

    if (dom.adminPasswordCancel) dom.adminPasswordCancel.addEventListener("click", closeGate);

    if (dom.adminPasswordSubmit && dom.adminPasswordDialog) {
      dom.adminPasswordSubmit.addEventListener("click", () => {
        if (readAdminUnlockFromStorage()) {
          closeGate();
          return;
        }
        const raw = dom.adminPasswordInput ? String(dom.adminPasswordInput.value || "") : "";
        if (raw === ADMIN_GATE_PASSWORD) {
          persistAdminUnlock(true);
          syncAdminUnlockUi();
          refreshTemplateSyncUi();
          if (dom.adminPasswordStatus)
            dom.adminPasswordStatus.textContent = t("about.adminPwdSuccess");
          fontStore.log(t("about.adminUnlocked"));
          window.setTimeout(() => closeGate(), 450);
          return;
        }
        if (dom.adminPasswordStatus)
          dom.adminPasswordStatus.textContent = t("about.adminPwdWrong");
      });
    }

    if (dom.adminPasswordInput && dom.adminPasswordSubmit) {
      dom.adminPasswordInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          dom.adminPasswordSubmit.click();
        }
      });
    }
  }

  function applyStaticI18n() {
    document.documentElement.lang = getLocaleCode();
    document.title = t("ui.appTitle");
    setNodeText(dom.appTitle, t("ui.appTitle"));
    setNodeText(dom.appSubtitle, t("ui.appSubtitle"));
    setNodeText(dom.lblLang, t("ui.language"));
    if (dom.lblLanDevice) setNodeText(dom.lblLanDevice, t("ui.label.lanDevice"));
    if (dom.btnRefreshLanDevices) setNodeText(dom.btnRefreshLanDevices, t("ui.btn.refreshLanDevices"));
    if (dom.btnLanCopyDebug) {
      setNodeText(dom.btnLanCopyDebug, t("ui.btn.lanCopyDebug"));
      dom.btnLanCopyDebug.title = t("ui.btn.lanCopyDebugTitle");
    }
    if (dom.selectLanDevice?.options?.length && dom.selectLanDevice.options[0].value === "") {
      dom.selectLanDevice.options[0].textContent = t("lan.device.placeholder");
    }

    if (dom.appModeLocal) setNodeText(dom.appModeLocal, t("ui.tab.localWatchfaces"));
    if (dom.appModeTemplate) setNodeText(dom.appModeTemplate, t("ui.tab.templateWatchfaces"));
    if (dom.btnApplyTemplate) setNodeText(dom.btnApplyTemplate, t("ui.btn.applyTemplate"));
    if (dom.btnViewPendingTemplates) {
      const pendingCount = countPendingTemplateItems(pendingTemplateState.classifyRows);
      setNodeText(dom.btnViewPendingTemplates, t("template.btn.viewPending", { count: pendingCount }));
      dom.btnViewPendingTemplates.title = t("template.btn.viewPendingTitle");
    }
    if (dom.btnSyncTemplates) {
      setNodeText(dom.btnSyncTemplates, t("template.btn.sync"));
      dom.btnSyncTemplates.title = t("template.btn.syncTitle");
    }
    if (dom.btnViewPendingFonts) {
      const fontPendingCount = countPendingFontItems(pendingFontState.items);
      setNodeText(dom.btnViewPendingFonts, t("font.btn.viewPending", { count: fontPendingCount }));
      dom.btnViewPendingFonts.title = t("font.btn.viewPendingTitle");
    }
    if (dom.btnSyncFonts) {
      setNodeText(dom.btnSyncFonts, t("font.btn.sync"));
      dom.btnSyncFonts.title = t("font.btn.syncTitle");
    }
    if (dom.fontPendingTitle) setNodeText(dom.fontPendingTitle, t("font.pending.title"));
    if (dom.btnFontPendingSelectAll) setNodeText(dom.btnFontPendingSelectAll, t("font.pending.selectAll"));
    if (dom.btnFontPendingSelectNone) setNodeText(dom.btnFontPendingSelectNone, t("font.pending.selectNone"));
    if (dom.btnFontPendingCancel) setNodeText(dom.btnFontPendingCancel, t("font.pending.cancel"));
    if (dom.btnFontPendingDownload) setNodeText(dom.btnFontPendingDownload, t("font.pending.downloadSelected"));
    if (dom.lblTemplatePending) setNodeText(dom.lblTemplatePending, t("template.pending.title"));
    if (dom.btnTemplatePendingBack) setNodeText(dom.btnTemplatePendingBack, t("template.pending.back"));
    if (dom.templateDownloadTitle && !pendingTemplateState.downloading) {
      setNodeText(dom.templateDownloadTitle, t("template.pending.downloadingTitle", { name: "" }));
    }

    setNodeText(byId("sec-local-watch-title"), t("ui.sec.localWatch"));
    setNodeText(dom.secCanvasTitle, t("ui.sec.canvas"));
    setNodeText(byId("sec-external-request"), t("ui.sec.externalRequest"));
    setNodeText(byId("lbl-request-url"), t("ui.label.requestUrl"));
    setNodeText(byId("lbl-request-time"), t("ui.label.requestTime"));
    setNodeText(byId("btn-request-help"), t("request.help.open"));
    setNodeText(byId("request-help-title"), t("ui.sec.externalRequest"));
    setNodeText(byId("request-help-http"), t("request.help.http"));
    setNodeText(byId("request-help-local"), t("request.help.local"));
    setNodeText(byId("btn-request-help-close"), t("request.help.close"));
    setNodeText(dom.secBackgroundTitle, t("ui.sec.background"));
    setNodeText(dom.secItemlistTitle, t("ui.sec.items"));
    setNodeText(dom.secEditorTitle, t("ui.sec.editor"));

    if (dom.btnNewWatchface) setNodeText(dom.btnNewWatchface, t("ui.btn.newWatchface"));
    setNodeText(dom.btnImportWatchface, t("ui.btn.importWatchface"));
    setNodeText(dom.lblTemplateCategory, t("ui.sec.templateCategory"));
    if (dom.appModeStrip) dom.appModeStrip.setAttribute("aria-label", t("ui.aria.appModeTabs"));
    if (dom.templateCategoryRail) dom.templateCategoryRail.setAttribute("aria-label", t("ui.aria.templateCategoryRail"));
    setNodeText(dom.lblInputZoom, t("ui.label.zoom"));
    setNodeText(dom.lblInputBgFile, t("ui.label.bgFile"));
    if (dom.lblBgSourcePath) setNodeText(dom.lblBgSourcePath, t("ui.label.bgSourcePath"));
    setNodeText(dom.btnClearBg, t("ui.btn.clearBg"));
    if (dom.btnLanApplyWatchfaceConfig)
      setNodeText(dom.btnLanApplyWatchfaceConfig, t("ui.btn.lanApplyWatchfaceConfig"));
    if (dom.btnLanShowCurrentClockOnDevice)
      setNodeText(dom.btnLanShowCurrentClockOnDevice, t("ui.btn.lanShowCurrentClockOnDevice"));
    if (dom.btnLanCreateOnDevice) setNodeText(dom.btnLanCreateOnDevice, t("ui.btn.lanCreate"));
    setNodeText(dom.btnLanReviewHistory, t("ui.btn.lanReviewHistory"));
    setNodeText(dom.lanSharePublicLabel, t("lan.share.checkbox"));
    setNodeText(dom.lanShareMessageLabel, t("lan.share.message"));
    setNodeText(dom.lanSharePreviewLabel, t("lan.share.preview"));
    setNodeText(byId("lan-preview-reset-label"), t("lan.share.previewReset"));
    setNodeText(dom.lanReviewTitle, t("lan.review.title"));
    setNodeText(dom.lanReviewClockLabel, t("lan.review.clock"));
    setNodeText(dom.lanReviewStatusLabel, t("lan.review.status"));
    setNodeText(dom.lanReviewRefresh, t("lan.review.refresh"));
    setNodeText(dom.lanReviewEdit, t("lan.review.edit"));
    setNodeText(dom.lanReviewClose, t("lan.review.close"));
    if (dom.lanCreateTitle) setNodeText(dom.lanCreateTitle, t("lan.dialog.confirmCreateTitle"));
    if (dom.lanCreateCancel) setNodeText(dom.lanCreateCancel, t("lan.dialog.cancel"));
    if (dom.lanCreateSubmit) setNodeText(dom.lanCreateSubmit, t("lan.dialog.submit"));
    if (dom.lanMessageDialogOk) setNodeText(dom.lanMessageDialogOk, t("lan.dialog.ok"));
    setNodeText(dom.lanMessageDialogCopy, t("lan.assets.copy"));

    setNodeText(dom.btnAddItem, t("ui.btn.add"));
    setNodeText(dom.btnDupItem, t("ui.btn.dup"));
    setNodeText(dom.btnDelItem, t("ui.btn.del"));
    setNodeText(dom.btnItemUp, t("ui.btn.up"));
    setNodeText(dom.btnItemDown, t("ui.btn.down"));

    setNodeText(dom.lblCurrentClock, t("ui.toolbar.currentClock"));
    setNodeText(dom.lblItemCount, t("ui.toolbar.itemCount"));
    setNodeText(dom.legendImage, t("ui.legend.image"));
    setNodeText(dom.legendText, t("ui.legend.text"));
    setNodeText(dom.legendPointer, t("ui.legend.pointer"));

    setNodeText(dom.fileBannerTitle, t("ui.fileProtocol.title"));
    setNodeText(dom.fileBannerBody, t("ui.fileProtocol.body"));
    setNodeText(dom.btnDismissFileBanner, t("ui.fileProtocol.dismiss"));

    refreshAboutDialogsI18n();
    if (!state.config?.ItemList?.length) setNodeText(dom.txtClockTitle, t("ui.default.clockNotLoaded"));
    else setNodeText(dom.txtClockTitle, getClockDisplayName(state.config));
    refreshToolbarClockIdUi();
  }

  function rebuildLanguageSelector() {
    if (!dom.selectLang) return;
    const old = normalizeLanguageEnum(dom.selectLang.value) || currentLanguageEnum;
    dom.selectLang.innerHTML = "";
    for (const row of LANGUAGE_OPTIONS) {
      const opt = document.createElement("option");
      opt.value = row.value;
      opt.textContent = row.label;
      dom.selectLang.appendChild(opt);
    }
    dom.selectLang.value = normalizeLanguageEnum(old) || DEFAULT_LANGUAGE_ENUM;
  }

  function applyLanguage(nextLanguageEnum, shouldPersist = true) {
    const normalized = normalizeLanguageEnum(nextLanguageEnum) || DEFAULT_LANGUAGE_ENUM;
    currentLanguageEnum = setLanguage(normalized, shouldPersist);
    rebuildLanguageSelector();
    applyStaticI18n();
    refreshFontPreviewSelect();
    refreshBuiltinFontList();
    refreshItemListUi();
    refreshTemplateCategorySelectorUi();
    refreshTemplateListUi();
    rebuildItemEditor();
    renderWatchface();
    renderFontPreview();
    refreshLanActionButtons();
    refreshLocalWatchfaceListUi();
    refreshSidebarBrowseChrome();
  }

  function createDefaultItem(index) {
    const fontId = defaultTextFont(editorFonts());
    return {
      ...DEFAULT_ITEM,
      font: fontId,
      hier: 0,
      item_id: `item_${index + 1}`
    };
  }

  function normalizeItem(raw, index) {
    const item = { ...createDefaultItem(index), ...(raw || {}) };
    if (item.item_id === undefined || item.item_id === null) item.item_id = `item_${index + 1}`;
    item.color_1 = ensureColorHex(item.color_1, "#ffffff");
    item.color_2 = ensureColorHex(item.color_2, "#000000");
    item.disp = toNum(item.disp ?? item.type, item.disp ?? 4);
    item.font = resolveItemFontId(item);
    item.size = toNum(item.size ?? item.font_size, toNum(item.size, 32));
    item.x = toNum(item.x, 0);
    item.y = toNum(item.y, 0);
    item.w = toNum(item.w, 100);
    item.h = toNum(item.h, 40);
    item.alig = normalizeAligToDevice(item.alig ?? item.align);
    item.sep = toNum(item.sep, 0);
    item.angle = toNum(item.angle, 0);
    item.hier = toNum(item.hier, 0);
    item.transp = toNum(item.transp, 100);
    item.animation = toNum(item.animation, 0);
    item.image_id = toNum(item.image_id, 0);
    item.image_addr = String(item.image_addr || "");
    return item;
  }

  /**
   * 设备固件 `divoom_watchface_local_api.c` 第 1534 行：`NEED_STR("item_id")` —— 每条 ItemList
   * 的 `item_id` 必须是**非空字符串**，否则 CreateLocalClock / PatchLocalClockInfo 直接报
   * `ItemList[i]: missing or empty string "item_id"`。模板里常见空串需在下发前补默认值。
   */
  function itemIdListEntryForLan(it, idx) {
    const raw = it?.item_id;
    const s = raw === undefined || raw === null ? "" : String(raw);
    return s.length > 0 ? s : `item_${idx + 1}`;
  }

  function normalizeConfig(raw) {
    let base;
    if (Array.isArray(raw)) {
      base = { ItemList: raw };
    } else if (raw && typeof raw === "object") {
      if (Array.isArray(raw.ItemList)) base = { ...raw };
      else if (Array.isArray(raw.CmdData?.ItemList)) base = { ...raw.CmdData };
      else if (Array.isArray(raw.data?.ItemList)) base = { ...raw.data };
      else base = { ...raw, ItemList: [] };
    } else {
      base = { ItemList: [] };
    }

    const itemList = (Array.isArray(base.ItemList) ? base.ItemList : []).map((it, idx) => normalizeItem(it, idx));
    const itemIdList = itemList.map((it, idx) => itemIdListEntryForLan(it, idx));
    const tplAsset = toNum(base.TemplateAssetClockId, 0);
    const merged = {
      ...base,
      NameCn: String(base.NameCn ?? base.NameEn ?? "Untitled"),
      NameEn: String(base.NameEn ?? base.NameCn ?? "Untitled"),
      ClockId: toNum(base.ClockId, 0),
      ItemList: itemList,
      ItemIdList: itemIdList
    };
    const request = readExternalRequest(base);
    if (request.url !== undefined) writeExternalRequest(merged, request.url, request.seconds);
    if (tplAsset > 0) merged.TemplateAssetClockId = tplAsset;
    else delete merged.TemplateAssetClockId;
    return merged;
  }

  /** 解析 template/15、template/29 等资源包用的 ClockId：`ClockId` 为设备/未下发 0 时仍用复制的模板锚点加载内置文件。 */
  function resolveTemplate29PackClockId(cfg = state.config) {
    const pack = cfg && typeof cfg === "object" ? toNum(cfg.TemplateAssetClockId, 0) : 0;
    if (pack > 0) return pack;
    return cfg && typeof cfg === "object" ? toNum(cfg.ClockId, 0) : 0;
  }

  /**
   * 同时回写 ItemList[].item_id：固件不仅校验顶层 ItemIdList 数组，还会按位置读取每个 ItemList
   * 条目自身的 `item_id` 字段，两者均必须非空。
   */
  function syncItemIdList() {
    const ids = state.config.ItemList.map((it, idx) => itemIdListEntryForLan(it, idx));
    state.config.ItemIdList = ids;
    state.config.ItemList.forEach((it, idx) => {
      if (!it) return;
      const want = ids[idx];
      const cur = it.item_id;
      const curStr = cur === undefined || cur === null ? "" : String(cur);
      if (curStr.length === 0) it.item_id = want;
    });
  }

  /** UI 为简体中文时读取中文名；其余语言（含繁体、英语等）模板/表盘名称统一以英文为主。 */
  function isUiZhCnLocale() {
    return String(getLocaleCode() || "").toLowerCase() === "zh-cn";
  }

  /** 成对的中/英名称：仅 zh-CN 界面用中文优先，否则英文优先。 */
  function localizedDualName(nameCn, nameEn, fallback = "") {
    const cn = String(nameCn ?? "").trim();
    const en = String(nameEn ?? "").trim();
    if (isUiZhCnLocale()) return cn || en || fallback;
    return en || cn || fallback;
  }

  function getClockDisplayName(config) {
    if (!config) return t("ui.default.untitled");
    const fb = t("ui.default.untitled");
    return localizedDualName(config.NameCn, config.NameEn, fb);
  }

  function normalizeTemplateClassifyClockIds(rawIds) {
    const set = new Set();
    for (const v of Array.isArray(rawIds) ? rawIds : []) {
      const id = toNum(v, NaN);
      if (Number.isFinite(id) && id > 0) set.add(id);
    }
    return [...set];
  }

  function buildTemplateClassifyRowsByAvailableIds(availableTemplateIds) {
    const availableSet = new Set();
    for (const id of Array.isArray(availableTemplateIds) ? availableTemplateIds : []) {
      const normalized = toNum(id, NaN);
      if (Number.isFinite(normalized) && normalized > 0) availableSet.add(normalized);
    }

    const rows = [];
    const classifyList = Array.isArray(getTemplateClassifyData()?.ClassifyList) ? getTemplateClassifyData().ClassifyList : [];
    for (const row of classifyList) {
      const classifyId = toNum(row?.ClassifyId, NaN);
      if (!Number.isFinite(classifyId)) continue;
      const allClockIds = normalizeTemplateClassifyClockIds(row?.clockid);
      rows.push({
        ClassifyId: classifyId,
        ClassifyName: String(row?.ClassifyName || "").trim(),
        ClassifyNameEn: String(row?.ClassifyNameEn || "").trim(),
        clockid: allClockIds,
        availableIds: allClockIds.filter((id) => availableSet.has(id))
      });
    }
    return rows;
  }

  function getTemplateClassifyDisplayName(row) {
    const nameCn = String(row?.ClassifyName || "").trim();
    const nameEn = String(row?.ClassifyNameEn || "").trim();
    const fallbackId = toNum(row?.ClassifyId, 0);
    const fallback = fallbackId > 0 ? `Classify ${fallbackId}` : t("ui.default.untitled");
    return localizedDualName(nameCn, nameEn, fallback);
  }

  function getSelectedTemplateClassifyRow() {
    if (!templateState.classifyRows.length) return null;
    const selected = toNum(templateState.selectedClassifyId, NaN);
    if (Number.isFinite(selected)) {
      const row = templateState.classifyRows.find((item) => item.ClassifyId === selected);
      if (row) return row;
    }
    return templateState.classifyRows[0] || null;
  }

  function refreshTemplateCategorySelectorUi() {
    syncTemplateDomRefs();
    const previousSelected = toNum(templateState.selectedClassifyId, NaN);
    if (dom.selectTemplateCategory) dom.selectTemplateCategory.innerHTML = "";
    if (dom.templateCategoryRail) dom.templateCategoryRail.innerHTML = "";

    if (!templateState.classifyRows.length) {
      if (dom.selectTemplateCategory) {
        const emptyOpt = document.createElement("option");
        emptyOpt.value = "";
        emptyOpt.textContent = t("template.hint.empty");
        dom.selectTemplateCategory.appendChild(emptyOpt);
        dom.selectTemplateCategory.disabled = true;
      }
      if (dom.templateCategoryRail) {
        const empty = document.createElement("div");
        empty.className = "template-category-empty";
        empty.textContent = t("template.hint.empty");
        dom.templateCategoryRail.appendChild(empty);
      }
      templateState.selectedClassifyId = null;
      return;
    }

    const hasPrevious = templateState.classifyRows.some((row) => row.ClassifyId === previousSelected);
    templateState.selectedClassifyId = hasPrevious
      ? previousSelected
      : templateState.classifyRows[0].ClassifyId;

    for (const row of templateState.classifyRows) {
      const label = getTemplateClassifyDisplayName(row);
      const active = row.ClassifyId === templateState.selectedClassifyId;
      if (dom.selectTemplateCategory) {
        const opt = document.createElement("option");
        opt.value = String(row.ClassifyId);
        opt.textContent = `${label} (${row.availableIds.length})`;
        dom.selectTemplateCategory.appendChild(opt);
      }
      if (dom.templateCategoryRail) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "template-category-card";
        btn.classList.toggle("active", active);
        btn.setAttribute("role", "tab");
        btn.setAttribute("aria-selected", String(active));
        btn.dataset.classifyId = String(row.ClassifyId);

        const firstId = toNum(row.availableIds?.[0], NaN);
        if (Number.isFinite(firstId)) {
          const img = document.createElement("img");
          img.alt = "";
          img.decoding = "async";
          img.loading = "lazy";
          img.src = `${TEMPLATE_PREVIEW_DIR_33}${firstId + 1}.png`;
          btn.appendChild(img);
        }

        const text = document.createElement("span");
        text.className = "template-category-card-text";
        text.textContent = label;
        const count = document.createElement("span");
        count.className = "template-category-card-count";
        count.textContent = String(row.availableIds.length);
        btn.append(text, count);
        btn.addEventListener("click", () => {
          void selectTemplateClassify(row.ClassifyId, { previewFirst: true });
        });
        dom.templateCategoryRail.appendChild(btn);
      }
    }

    if (dom.selectTemplateCategory) {
      dom.selectTemplateCategory.value = String(templateState.selectedClassifyId);
      dom.selectTemplateCategory.disabled = false;
    }
  }

  async function selectTemplateClassify(classifyId, opts = {}) {
    const nextClassifyId = toNum(classifyId, NaN);
    templateState.selectedClassifyId = Number.isFinite(nextClassifyId) ? nextClassifyId : null;
    if (dom.selectTemplateCategory) dom.selectTemplateCategory.value = String(templateState.selectedClassifyId ?? "");
    const row = getSelectedTemplateClassifyRow();
    const firstId = toNum(row?.availableIds?.[0], NaN);
    if (Number.isFinite(firstId) && opts.previewFirst) {
      templateState.activeClockId = firstId;
    } else if (row && !row.availableIds.some((id) => Number(id) === Number(templateState.activeClockId))) {
      templateState.activeClockId = null;
    }
    refreshTemplateCategorySelectorUi();
    refreshTemplateListUi();
    if (Number.isFinite(firstId) && opts.previewFirst) {
      await previewTemplateWatchface(firstId);
    }
  }

  function rebuildTemplateClassifyRows() {
    templateState.classifyRows = buildTemplateClassifyRowsByAvailableIds(templateState.ids);
    const selected = toNum(templateState.selectedClassifyId, NaN);
    const hasSelected = templateState.classifyRows.some((row) => row.ClassifyId === selected);
    if (!hasSelected) {
      templateState.selectedClassifyId = templateState.classifyRows[0]?.ClassifyId ?? null;
    }
    refreshTemplateCategorySelectorUi();
  }

  function normalizeTemplateNameMeta(raw, id) {
    const fallbackId = toNum(id, 0);
    return {
      NameCn: String(raw?.NameCn ?? "").trim(),
      NameEn: String(raw?.NameEn ?? "").trim(),
      AppImageUrl: String(raw?.AppImageUrl || ""),
      DeviceImageUrl: String(raw?.DeviceImageUrl || ""),
      DevicePreviewImageUrl: String(raw?.DevicePreviewImageUrl || ""),
      DevPreviewSmallImgUrl: String(raw?.DevPreviewSmallImgUrl || ""),
      ClockId: toNum(raw?.ClockId, fallbackId)
    };
  }

  function getTemplateListItemName(id) {
    const meta = templateState.metaById.get(id) || normalizeTemplateNameMeta(null, id);
    const nameCn = String(meta.NameCn || "").trim();
    const nameEn = String(meta.NameEn || "").trim();
    const fallbackClockId = toNum(meta.ClockId, toNum(id, 0));
    const fallback = fallbackClockId > 0
      ? `ClockId ${fallbackClockId}`
      : (toNum(id, 0) > 0 ? String(toNum(id, 0)) : t("ui.default.untitled"));
    return localizedDualName(nameCn, nameEn, fallback);
  }

  async function loadTemplateNameMetaByIds(ids, concurrency = TEMPLATE_NAME_SCAN_CONCURRENCY) {
    const idList = Array.isArray(ids) ? ids : [];
    const map = new Map();
    let cursor = 0;
    const workerCount = Math.max(1, Math.min(idList.length || 1, toNum(concurrency, TEMPLATE_NAME_SCAN_CONCURRENCY)));
    const workers = [];
    for (let i = 0; i < workerCount; i++) {
      workers.push((async () => {
        while (true) {
          const index = cursor;
          cursor += 1;
          if (index >= idList.length) break;
          const id = toNum(idList[index], NaN);
          if (!Number.isFinite(id)) continue;
          let raw = null;
          try {
            raw = await loadTemplateConfigByClockId(id);
          } catch (e) {
            raw = null;
          }
          map.set(id, normalizeTemplateNameMeta(raw, id));
        }
      })());
    }
    await Promise.all(workers);
    return map;
  }

  function getLanDirtySnapshot() {
    try {
      syncItemIdList();
      const previewOverrides = Object.fromEntries(
        [...state.previewTextOverrides.entries()].sort((a, b) => a[0] - b[0])
      );
      const cfg = {
        ...state.config,
        ItemList: state.config.ItemList.map((item) => ({ ...item })),
        ItemIdList: [...state.config.ItemIdList]
      };
      const background = state.backgroundImage;
      if (background && !lanBackgroundKeys.has(background)) lanBackgroundKeys.set(background, ++nextLanBackgroundKey);
      return JSON.stringify({
        cfg,
        previewW: state.width,
        previewH: state.height,
        bgKey: background ? lanBackgroundKeys.get(background) : 0,
        previewOverrides
      });
    } catch {
      return "";
    }
  }

  function captureLanBaseline() {
    lanBaselineSignature = getLanDirtySnapshot();
    lanBaselineBackground = state.backgroundImage;
    refreshLanActionButtons();
  }

  function captureExternalRequestSync() {
    const device = resolveSelectedLanDeviceId();
    if (device) syncedExternalRequests[device] = externalRequestSnapshot(state.config);
  }

  function isLanBackgroundDirtyAgainstBaseline() {
    return state.backgroundImage !== lanBaselineBackground;
  }

  /** 顶部下拉是否已选具体设备（`value=""` 占位符视为未选）。 */
  function isLanDeviceSelectedInUi() {
    return Boolean(dom.selectLanDevice && String(dom.selectLanDevice.value || "").trim());
  }

  function refreshLanActionButtons() {
    const applyBtn = dom.btnLanApplyWatchfaceConfig;
    const createBtn = dom.btnLanCreateOnDevice;
    const showClockBtn = dom.btnLanShowCurrentClockOnDevice;
    const hasClockId = toNum(state.config?.ClockId, 0) > 0;
    const hasLanDevice = isLanDeviceSelectedInUi() && !lanSubmitBusy;
    const revising = Boolean(currentLanReviewRevision());
    if (dom.btnLanReviewHistory) {
      dom.btnLanReviewHistory.disabled = !hasLanDevice || sidebarBrowseMode === "template" ||
        !isReviewClockId(deviceClockId(activeDeviceClockIds, resolveSelectedLanDeviceId()));
    }
    setNodeText(applyBtn, t(revising ? "lan.review.submit" : "ui.btn.lanApplyWatchfaceConfig"));
    if (sidebarBrowseMode === "template") {
      if (applyBtn) applyBtn.disabled = true;
      if (createBtn) createBtn.disabled = true;
      if (showClockBtn) showClockBtn.hidden = true;
      return;
    }
    if (!hasLanDevice) {
      if (applyBtn) applyBtn.disabled = true;
      if (createBtn) createBtn.disabled = true;
      if (showClockBtn) {
        showClockBtn.hidden = !hasClockId;
        showClockBtn.disabled = true;
      }
      return;
    }
    const dirty = getLanDirtySnapshot() !== lanBaselineSignature;
    const request = externalRequestSnapshot(state.config);
    const requestPending = request !== null && request !== syncedExternalRequests[resolveSelectedLanDeviceId()];
    // The preview picker is inside the submission dialog, so a cover-only edit starts here.
    if (applyBtn) applyBtn.disabled = !hasClockId || (!isReviewClockId(state.config.ClockId) && !dirty && !revising && !requestPending);
    if (createBtn) createBtn.disabled = hasClockId;
    if (showClockBtn) {
      showClockBtn.hidden = !hasClockId;
      showClockBtn.disabled = false;
    }
  }

  function refreshSidebarBrowseChrome() {
    const templateTabActive = sidebarBrowseMode === "template";

    const main = dom.mainLayout;
    if (main) {
      main.classList.toggle("layout-mode-local", !templateTabActive);
      main.classList.toggle("layout-mode-template", templateTabActive);
    }

    dom.appModeLocal?.classList.toggle("app-mode-strip__btn-active", !templateTabActive);
    dom.appModeTemplate?.classList.toggle("app-mode-strip__btn-active", templateTabActive);
    dom.appModeLocal?.setAttribute("aria-selected", String(!templateTabActive));
    dom.appModeTemplate?.setAttribute("aria-selected", String(templateTabActive));

    if (dom.panelLocalShell) dom.panelLocalShell.hidden = templateTabActive;
    if (dom.panelTemplateShell) dom.panelTemplateShell.hidden = !templateTabActive;
    /* 模板/待下载页也需选择 LAN 设备以更新模板库 */
    if (dom.topbarShellLocalOnly) dom.topbarShellLocalOnly.hidden = false;

    dom.rightEditorPanel?.toggleAttribute("inert", templateTabActive);

    const hintEl = dom.browseTemplateToolbarHint;
    if (hintEl) {
      hintEl.hidden = !templateTabActive;
      if (templateTabActive) setNodeText(hintEl, t("browseTemplate.toolbarHint"));
    }

    const btnApply = dom.btnApplyTemplate;
    if (btnApply) {
      const idSel = pendingTemplateState.active
        ? toNum(pendingTemplateState.activeClockId, NaN)
        : toNum(templateState.activeClockId, NaN);
      btnApply.disabled =
        pendingTemplateState.active ||
        !templateTabActive ||
        !Number.isFinite(idSel) ||
        templateState.loading;
    }

    if (templateTabActive && pendingTemplateState.active && dom.browseTemplateToolbarHint) {
      setNodeText(dom.browseTemplateToolbarHint, t("template.pending.toolbarHint"));
    }

    refreshToolbarClockIdUi();
    refreshTemplateSyncUi();
  }

  function onLocalConfigEdited() {
    tf.syncSettings(state.config);
    checkDisplay();
    refreshLanActionButtons();
    scheduleWorkspaceAutosave();
    scheduleDeferredNamingPrompt();
  }

  function scheduleWorkspaceAutosave() {
    if (!activeLocalWatchfaceId) return;
    window.clearTimeout(autosaveTimer);
    autosaveTimer = window.setTimeout(() => {
      void flushPersistActiveWorkspace();
    }, 550);
  }

  function scheduleDeferredNamingPrompt() {
    window.clearTimeout(namingDebounceTimer);
    namingDebounceTimer = window.setTimeout(() => {
      void maybeOpenFirstEditNamingDialog();
    }, 480);
  }

  function finishLocalSaveNamedDialog(result) {
    try {
      dom.localSaveNamedDialog?.close();
    } catch (e) {
      /* ignore */
    }
    const fn = saveNamedDialogResolver;
    saveNamedDialogResolver = null;
    if (fn) fn(result);
  }

  function openLocalSaveNamedDialog({ mode, context }) {
    return new Promise((resolve) => {
      saveNamedDialogResolver = resolve;
      const blocking = mode === "blocking";
      const applyTpl = mode === "apply_template";
      const newWatchface = mode === "new_watchface";
      const duplicateWatchface = mode === "duplicate_watchface";
      const importing = mode === "import_watchface";
      const canCancel = blocking || applyTpl || newWatchface || duplicateWatchface || importing;

      if (dom.localSaveNamedLater) dom.localSaveNamedLater.hidden = canCancel;
      if (dom.localSaveNamedDiscard) dom.localSaveNamedDiscard.hidden = !blocking;
      if (dom.localSaveNamedCancel) dom.localSaveNamedCancel.hidden = !canCancel;

      if (blocking) {
        setNodeText(dom.localSaveNamedTitle, t("localWatch.dialog.titleBlocking"));
        const bodyKey =
          context === "template"
            ? "localWatch.dialog.bodyBlockingTemplate"
            : context === "tab_template"
              ? "localWatch.dialog.bodyBlockingTabTemplate"
              : "localWatch.dialog.bodyBlockingLeave";
        setNodeText(dom.localSaveNamedBody, t(bodyKey));
      } else if (applyTpl) {
        setNodeText(dom.localSaveNamedTitle, t("localWatch.dialog.titleApplyTemplate"));
        setNodeText(dom.localSaveNamedBody, t("localWatch.dialog.bodyApplyTemplate"));
      } else if (newWatchface) {
        setNodeText(dom.localSaveNamedTitle, t("localWatch.dialog.titleNew"));
        setNodeText(dom.localSaveNamedBody, t("localWatch.dialog.bodyNew"));
      } else if (duplicateWatchface) {
        setNodeText(dom.localSaveNamedTitle, t("localWatch.dialog.titleDuplicate"));
        const srcNm = context?.sourceName ? String(context.sourceName) : "";
        setNodeText(dom.localSaveNamedBody, t("localWatch.dialog.bodyDuplicate", { name: srcNm }));
      } else if (importing) {
        setNodeText(dom.localSaveNamedTitle, t("localWatch.dialog.titleImport"));
        setNodeText(dom.localSaveNamedBody, t("localWatch.dialog.bodyImport"));
      } else {
        setNodeText(dom.localSaveNamedTitle, t("localWatch.dialog.titleFirst"));
        setNodeText(dom.localSaveNamedBody, t("localWatch.dialog.bodyFirst"));
      }
      setNodeText(dom.localSaveNamedLabel, t("localWatch.dialog.nameLabel"));
      setNodeText(dom.localSaveNamedLater, t("localWatch.dialog.later"));
      setNodeText(dom.localSaveNamedDiscard, t("localWatch.dialog.discard"));
      setNodeText(dom.localSaveNamedCancel, t("lan.dialog.cancel"));
      setNodeText(
        dom.localSaveNamedSubmit,
        newWatchface
          ? t("localWatch.dialog.create")
          : duplicateWatchface
            ? t("localWatch.dialog.duplicateConfirm")
            : t("localWatch.dialog.save")
      );

      if (dom.localSaveNamedInput) {
        dom.localSaveNamedInput.value =
          context?.defaultName ?? (newWatchface || duplicateWatchface ? "" : getClockDisplayName(state.config));
      }
      dom.localSaveNamedDialog?.showModal();
      window.requestAnimationFrame(() => {
        dom.localSaveNamedInput?.focus();
        dom.localSaveNamedInput?.select?.();
      });
    });
  }

  async function maybeOpenFirstEditNamingDialog() {
    if (sidebarBrowseMode === "template") return;
    if (activeLocalWatchfaceId) return;
    if (namingPromptDismissed) return;
    if (!isWorkspaceDirtyVsBaseline()) return;
    if (dom.localSaveNamedDialog?.open) return;

    const r = await openLocalSaveNamedDialog({ mode: "first_edit" });
    if (r.action === "save") {
      const nm = String(r.name || "").trim();
      if (!nm) {
        alert(t("lan.err.emptyName"));
        return;
      }
      await persistNewNamedWatchface(nm);
    } else if (r.action === "later") {
      namingPromptDismissed = true;
    }
  }

  async function imageToDataUrlForPersist(img) {
    if (!img || !img.complete || img.naturalWidth <= 0) return null;
    try {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0);
      return c.toDataURL("image/jpeg", 0.9);
    } catch {
      return null;
    }
  }

  async function loadBundledThumbDataUrl(packClockId) {
    try {
      const id = toNum(packClockId, 0);
      if (id <= 0) return "";
      const thumbUrl = templateThumbnailSourcesForId(id)[0];
      if (!thumbUrl) return "";
      const img = await new Promise((resolve, reject) => {
        const im = new Image();
        im.decoding = "async";
        im.onload = () => resolve(im);
        im.onerror = () => reject(new Error("thumb"));
        im.src = thumbUrl;
      });
      return (await imageToDataUrlForPersist(img)) || "";
    } catch {
      return "";
    }
  }

  /** When the user has no saved 「我的设计」, install the shipped preset once and make it active. */
  async function ensureBundledStarterWatchfaceIfLibraryEmpty() {
    if (listWatchfaces().length > 0) return;
    let raw;
    try {
      const res = await fetch(withBase("defaults/starter-watchface.json"), { cache: "force-cache" });
      if (!res.ok) return;
      raw = await res.json();
    } catch {
      return;
    }
    const packClock = toNum(raw?.ClockId, 0);
    if (!bundledTemplateRow(packClock)) return;
    const nmCn = String(raw?.NameCn || "").trim();
    const nmEn = String(raw?.NameEn || "").trim();
    const rowName = nmCn || nmEn || getTemplateListItemName(packClock);
    const bgData = await loadBundledThumbDataUrl(packClock);
    upsert({
      id: BUNDLED_STARTER_WATCHFACE_ID,
      name: rowName,
      updatedAt: Date.now(),
      config: raw,
      backgroundDataUrl: bgData,
      backgroundName: "",
      backgroundSourceLabel: "",
      width: 800,
      height: 1280,
      zoom: 55,
      previewOverrides: {},
      templateActiveClockId: null
    });
    setLastActiveId(BUNDLED_STARTER_WATCHFACE_ID);
    fontStore.log(t("log.bundledStarterSeeded", { name: rowName }));
  }

  async function flushPersistActiveWorkspace() {
    if (!activeLocalWatchfaceId) return;
    const existing = getWatchface(activeLocalWatchfaceId);
    const nm = String(
      getClockDisplayName(state.config) || existing?.name || t("ui.default.untitled")
    ).trim();
    const config = state.config;
    const bgUrl = await imageToDataUrlForPersist(state.backgroundImage);
    if (config !== state.config) return false;
    syncItemIdList();
    const previewOverrides = Object.fromEntries(state.previewTextOverrides);
    const rec = {
      id: activeLocalWatchfaceId,
      name: nm,
      updatedAt: Date.now(),
      config: JSON.parse(JSON.stringify(state.config)),
      deviceClockIds: { ...activeDeviceClockIds },
      ...(existing?.downloadedDeviceId && !Object.keys(activeDeviceClockIds).length &&
        { downloadedDeviceId: existing.downloadedDeviceId }),
      syncedExternalRequests: { ...syncedExternalRequests },
      unboundLegacyClockId,
      cloudAssets: existing?.cloudAssets || false,
      ...(existing?.importedAssets && { importedAssets: true }),
      backgroundDataUrl: bgUrl,
      thumbnailDataUrl: captureWorkspaceThumbnail() || existing?.thumbnailDataUrl || "",
      backgroundName: state.backgroundName || "",
      backgroundSourceLabel: state.backgroundSourceLabel || "",
      width: state.width,
      height: state.height,
      zoom: state.zoom,
      previewOverrides,
      templateActiveClockId: templateState.activeClockId
    };
    try {
      upsert(rec);
      workspaceBaselineSig = getLanDirtySnapshot();
      refreshLocalWatchfaceListUi();
      return true;
    } catch (e) {
      alert(t("localWatch.errQuota", { message: errorToText(e) }));
    }
  }

  async function persistNewNamedWatchface(name, opts = {}) {
    const nm = String(name || "").trim();
    if (!nm) return;
    const tplAnchor = toNum(opts.assetPackClockId, 0);
    const curClock = toNum(state.config.ClockId, 0);
    const existingPack = toNum(state.config.TemplateAssetClockId, 0);
    if (tplAnchor > 0) {
      state.config.TemplateAssetClockId = tplAnchor;
    } else if (curClock > 0 && existingPack <= 0) {
      state.config.TemplateAssetClockId = curClock;
    }
    const id = newWatchfaceId();
    activeLocalWatchfaceId = id;
    activeDeviceClockIds = {};
    syncedExternalRequests = {};
    unboundLegacyClockId = 0;
    lanReviewRevision = null;
    state.config.ClockId = 0;
    state.config.NameCn = nm;
    state.config.NameEn = nm;
    dom.txtClockTitle.textContent = nm;
    refreshToolbarClockIdUi();
    rebuildItemEditor();
    await flushPersistActiveWorkspace();
    setLastActiveId(id);
    captureLanBaseline();
    syncWorkspaceBaseline();
    refreshLocalWatchfaceListUi();
    fontStore.log(t("localWatch.savedAs", { name: nm }));
  }

  async function activateSidebarTemplateBrowse() {
    if (sidebarBrowseMode === "template") return;

    syncTemplateDomRefs();
    const ok = await ensureWorkspaceHandledBeforeSwitch("tab_template");
    if (!ok) return;

    sidebarBrowseMode = "template";
    refreshSidebarBrowseChrome();

    const filtered = [...templateState.ids];

    if (!filtered.length) {
      templateState.activeClockId = null;
      refreshSidebarBrowseChrome();
      refreshTemplateListUi();
      return;
    }

    let idToPreview = toNum(templateState.activeClockId, NaN);
    const inList = filtered.some((x) => Number(x) === Number(idToPreview));

    if (!Number.isFinite(idToPreview) || !inList) {
      idToPreview = toNum(filtered[0], NaN);
    }

    await previewTemplateWatchface(idToPreview);
  }

  function visibleLocalRecord(id) {
    const row = getWatchface(id);
    return visibleOnDevice(row, resolveSelectedLanDeviceId()) ? row : null;
  }

  function preferredLocalRecord(id) {
    return visibleLocalRecord(id) || listWatchfaces().find(row => visibleOnDevice(row, resolveSelectedLanDeviceId()));
  }

  async function reconcileLocalDevice() {
    if (sidebarBrowseMode !== "local") return;
    const device = resolveSelectedLanDeviceId();
    if (dom.lanReviewDialog?.open && lanReviewView?.deviceId !== device) dom.lanReviewDialog.close();
    if (activeLocalWatchfaceId && !visibleLocalRecord(activeLocalWatchfaceId)) {
      window.clearTimeout(autosaveTimer);
      const oldId = activeLocalWatchfaceId;
      const previous = Object.keys(activeDeviceClockIds)[0];
      if (isWorkspaceDirtyVsBaseline()) {
        const controls = [dom.mainLayout, dom.selectLanDevice, dom.btnRefreshLanDevices].filter(Boolean);
        const inert = controls.map(control => control.inert);
        controls.forEach(control => { control.inert = true; });
        try {
          const saved = await flushPersistActiveWorkspace();
          if (!saved && previous && lanDeviceRowsById.has(previous)) {
            dom.selectLanDevice.value = previous;
            persistLanDeviceRow(lanDeviceRowsById.get(previous));
            return;
          }
        } finally {
          controls.forEach((control, index) => { control.inert = inert[index]; });
        }
      }
      if (device !== resolveSelectedLanDeviceId() || oldId !== activeLocalWatchfaceId) return;
      await activateSidebarLocalEdit(true);
    } else if (!activeLocalWatchfaceId && device && !isWorkspaceDirtyVsBaseline() && visibleLocalRecord(getLastActiveId())) {
      await activateSidebarLocalEdit(true);
    }
    refreshLocalWatchfaceListUi();
  }

  async function activateSidebarLocalEdit(deviceSwitch = false) {
    if (sidebarBrowseMode === "local" && deviceSwitch !== true) return;

    sidebarBrowseMode = "local";
    refreshSidebarBrowseChrome();

    ++templateState.loadToken;
    templateState.activeClockId = null;
    refreshTemplateListUi();

    const rec = preferredLocalRecord(activeLocalWatchfaceId || getLastActiveId());
    if (rec) {
      activeLocalWatchfaceId = rec.id;
      await restoreWorkspaceFromRecord(rec);
      namingPromptDismissed = true;
    } else {
      activeLocalWatchfaceId = "";
      clearBackgroundObjectUrl();
      state.backgroundImage = null;
      state.backgroundName = "";
      state.backgroundSourceLabel = "";
      if (dom.inputBgFile) dom.inputBgFile.value = "";
      refreshBackgroundSourceLabel();
      applyConfig(
        {
          ClockId: 0,
          NameCn: t("ui.default.untitled"),
          NameEn: "Untitled",
          ItemList: [createDefaultItem(0)]
        },
        t("source.init")
      );
      namingPromptDismissed = false;
      syncWorkspaceBaseline();
      captureLanBaseline();
    }

    refreshLocalWatchfaceListUi();
  }

  async function applyTemplateDraftToNamedLocalWatchface(prefTplIdOpt) {
    if (sidebarBrowseMode !== "template") return;
    const tplId = toNum(prefTplIdOpt ?? templateState.activeClockId, NaN);
    if (!Number.isFinite(tplId)) {
      alert(t("template.err.noneSelected"));
      return;
    }

    await previewTemplateWatchface(tplId);

    const r = await openLocalSaveNamedDialog({ mode: "apply_template" });
    if (r.action === "cancel" || r.action === "later") return;
    if (r.action !== "save") return;

    const nm = String(r.name || "").trim();
    if (!nm) {
      alert(t("lan.err.emptyName"));
      return;
    }

    templateState.activeClockId = null;
    sidebarBrowseMode = "local";
    refreshSidebarBrowseChrome();
    refreshTemplateListUi();

    await persistNewNamedWatchface(nm, { assetPackClockId: tplId });
    refreshLocalWatchfaceListUi();
    fontStore.log(t("browseTemplate.savedFromTemplate", { name: nm, templateId: tplId }));
  }

  async function ensureWorkspaceHandledBeforeSwitch(context) {
    window.clearTimeout(namingDebounceTimer);
    if (!isWorkspaceDirtyVsBaseline()) return true;
    if (activeLocalWatchfaceId) {
      await flushPersistActiveWorkspace();
      return true;
    }
    const r = await openLocalSaveNamedDialog({ mode: "blocking", context });
    if (r.action === "cancel") return false;
    if (r.action === "discard") {
      namingPromptDismissed = false;
      return true;
    }
    if (r.action === "later") return false;
    if (r.action === "save") {
      const nm = String(r.name || "").trim();
      if (!nm) {
        alert(t("lan.err.emptyName"));
        return false;
      }
      await persistNewNamedWatchface(nm);
      return true;
    }
    return false;
  }

  function captureWorkspaceThumbnail() {
    const selected = state.selectedIndex;
    try {
      state.selectedIndex = -1;
      renderWatchface();
      const thumbnail = document.createElement("canvas");
      thumbnail.width = 160;
      thumbnail.height = Math.round(160 * state.height / state.width);
      thumbnail.getContext("2d").drawImage(dom.canvas, 0, 0, thumbnail.width, thumbnail.height);
      return thumbnail.toDataURL("image/png");
    } catch {
      return "";
    } finally {
      state.selectedIndex = selected;
      renderWatchface();
    }
  }

  function refreshLocalWatchfaceListUi({ selectionOnly = false } = {}) {
    const ul = dom.localWatchfaceList;
    if (!ul) return;
    const device = resolveSelectedLanDeviceId();
    const rows = listWatchfaces().filter(row => visibleOnDevice(row, device));
    if (dom.localWatchHint) {
      dom.localWatchHint.textContent =
        designSyncHint ? t(designSyncHint) : t(rows.length ? "localWatch.listHint" : "localWatch.listEmpty");
      dom.localWatchHint.title = dom.localWatchHint.textContent;
    }
    if (selectionOnly && rows.length === ul.children.length &&
        rows.every((row, i) => ul.children[i].dataset.watchfaceId === row.id)) {
      rows.forEach((row, i) => ul.children[i].classList.toggle("active", row.id === activeLocalWatchfaceId));
      return;
    }
    ul.innerHTML = "";
    for (const row of rows) {
      const li = document.createElement("li");
      li.dataset.watchfaceId = row.id;
      if (row.id === activeLocalWatchfaceId) li.classList.add("active");
      const main = document.createElement("button");
      main.type = "button";
      main.className = "local-watch-row-main";
      const thumb = document.createElement("span");
      thumb.className = "local-watch-thumb";
      const packId = toNum(row.config?.TemplateAssetClockId || row.templateActiveClockId || row.config?.ClockId, 0);
      const sources = [row.thumbnailDataUrl, row.appPreviewDataUrl, row.backgroundDataUrl];
      if (isServerWatchfaceAsset(row.previewFileId)) {
        sources.push(resolveCdnFetchUrl(row.previewFileId, { origin: location.origin, useProxy: shouldUseLanProxyTunnel() }));
      }
      if (packId > 0 && !row.downloadedDeviceId) {
        sources.push(...templateThumbnailSourcesForId(packId));
      }
      const available = sources.filter(Boolean);
      thumb.textContent = (row.width || 800) + " × " + (row.height || 1280);
      if (available.length) {
        const img = document.createElement("img");
        img.alt = "";
        img.loading = "lazy";
        let index = 0;
        img.onerror = () => {
          if (++index < available.length) img.src = available[index];
          else img.remove();
        };
        img.src = available[0];
        thumb.replaceChildren(img);
      }
      const meta = document.createElement("span");
      meta.className = "local-watch-meta";
      const title = document.createElement("span");
      title.className = "template-id";
      title.textContent = row.name || row.id;
      title.title = title.textContent;
      main.title = title.textContent;
      const badge = document.createElement("span");
      badge.className = "local-watch-status";
      const boundId = deviceClockId(row.deviceClockIds, device);
      badge.textContent = boundId ? t("localWatch.status.onDevice") + " #" + boundId
        : t(Object.keys(row.deviceClockIds || {}).length ? "localWatch.status.onDevice" : "localWatch.status.local");
      meta.append(title, badge);
      if (Number(row.updatedAt) > 0) {
        const date = document.createElement("span");
        date.className = "local-watch-date";
        date.textContent = new Date(row.updatedAt).toLocaleString(getLocaleCode(), {
          year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit"
        });
        meta.appendChild(date);
      }
      main.append(thumb, meta);
      main.addEventListener("click", () => {
        void loadLocalWatchfaceById(row.id);
      });
      const actions = document.createElement("div");
      actions.className = "local-watch-row-actions";
      const clockIdOnRecord = toNum(row.config?.ClockId, 0);
      if (clockIdOnRecord > 0) {
        const dup = document.createElement("button");
        dup.type = "button";
        dup.className = "btn-ghost btn-compact local-watch-duplicate";
        dup.setAttribute("aria-label", t("localWatch.duplicateAria"));
        dup.textContent = t("localWatch.duplicateBtn");
        dup.addEventListener("click", (ev) => {
          ev.stopPropagation();
          void duplicateLocalWatchfaceFromRow(row.id);
        });
        actions.appendChild(dup);
      }
      const del = document.createElement("button");
      del.type = "button";
      del.className = "btn-ghost btn-compact local-watch-delete";
      del.setAttribute("aria-label", t("localWatch.deleteAria"));
      del.textContent = "×";
      del.addEventListener("click", (ev) => {
        ev.stopPropagation();
        void deleteLocalWatchface(row.id);
      });
      actions.appendChild(del);
      li.appendChild(main);
      if (isReviewClockId(boundId)) {
        const review = document.createElement("button");
        review.type = "button";
        review.className = "btn-ghost btn-compact local-watch-review";
        review.textContent = t("ui.btn.lanReviewHistory");
        review.addEventListener("click", async () => {
          if (activeLocalWatchfaceId !== row.id) await loadLocalWatchfaceById(row.id);
          if (activeLocalWatchfaceId === row.id && visibleLocalRecord(row.id)) dom.btnLanReviewHistory?.click();
        });
        li.appendChild(review);
      }
      li.appendChild(actions);
      ul.appendChild(li);
    }
  }

  async function restoreWorkspaceFromRecord(rec) {
    applyConfig(rec.config, t("localWatch.loaded", { name: rec.name }));
    const config = state.config;
    activeDeviceClockIds = { ...(rec.deviceClockIds || {}) };
    syncedExternalRequests = { ...(rec.syncedExternalRequests || {}) };
    unboundLegacyClockId = Object.keys(activeDeviceClockIds).length
      ? 0
      : toNum(rec.unboundLegacyClockId || rec.config?.ClockId, 0);
    syncLanClockBinding();
    let packId = resolveTemplate29PackClockId(state.config);
    if (packId <= 0 && rec.templateActiveClockId != null) {
      const fid = toNum(rec.templateActiveClockId, 0);
      if (fid > 0) {
        state.config.TemplateAssetClockId = fid;
        packId = fid;
      }
    }
    state.previewTextOverrides = new Map(Object.entries(rec.previewOverrides || {}));
    state.width = clamp(toNum(rec.width, 800), 64, 4000);
    state.height = clamp(toNum(rec.height, 1280), 64, 4000);
    state.zoom = clamp(toNum(rec.zoom, 55), 20, 220);
    if (dom.inputZoom) dom.inputZoom.value = String(state.zoom);
    if (dom.txtZoom) dom.txtZoom.textContent = `${Math.round(state.zoom)}%`;
    templateState.activeClockId =
      rec.templateActiveClockId != null ? rec.templateActiveClockId : null;
    refreshTemplateListUi();

    if (rec.backgroundDataUrl) {
      try {
        await new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => {
            if (state.config !== config) return resolve();
            clearBackgroundObjectUrl();
            state.backgroundImage = img;
            state.backgroundName = rec.backgroundName || "";
            state.backgroundSourceLabel = rec.backgroundSourceLabel || "";
            resolve();
          };
          img.onerror = () => reject(new Error("bg"));
          img.src = rec.backgroundDataUrl;
        });
      } catch {
        if (state.config !== config) return [];
        clearBackgroundObjectUrl();
        state.backgroundImage = null;
        state.backgroundName = "";
        state.backgroundSourceLabel = "";
      }
    } else {
      clearBackgroundObjectUrl();
      state.backgroundImage = null;
      state.backgroundName = "";
      state.backgroundSourceLabel = "";
    }
    if (state.config !== config) return [];
    refreshBackgroundSourceLabel();

    if (packId > 0) {
      const token = ++templateState.loadToken;
      await applyTemplateImageAssetsByClockId(packId, token);
      if (state.config !== config) return [];
      if (!rec.backgroundDataUrl && !state.backgroundImage) {
        const bgResult = await loadTemplateBackgroundByClockId(packId);
        if (token === templateState.loadToken && bgResult?.asset) {
          setBackgroundFromAsset(bgResult.asset);
          state.backgroundSourceLabel = bgResult.path
            ? absoluteUrlFromResolvedPath(String(bgResult.path).trim())
            : "";
          refreshBackgroundSourceLabel();
        } else if (bgResult?.asset) {
          releaseStandaloneAsset(bgResult.asset);
        }
      }
    }

    if (state.config !== config) return [];
    if (rec.cloudAssets) await restoreCloudReviewAssets();
    if (state.config !== config) return [];
    const missingAssets = rec.importedAssets ? await restoreImportedWatchfaceAssets(config) : [];
    if (state.config !== config) return [];
    rebuildItemEditor();
    renderWatchface();
    applyCanvasZoom();
    captureLanBaseline();
    syncWorkspaceBaseline();
    return missingAssets;
  }

  async function loadLocalWatchfaceById(id) {
    if (!id) return;
    const ok = await ensureWorkspaceHandledBeforeSwitch("pick_other");
    if (!ok) return;
    const rec = visibleLocalRecord(id);
    if (!rec) return;
    activeLocalWatchfaceId = id;
    setLastActiveId(id);
    await restoreWorkspaceFromRecord(rec);
    namingPromptDismissed = true;
    refreshLocalWatchfaceListUi({ selectionOnly: true });
  }

  async function deleteLocalWatchface(id) {
    if (!id || lanSubmitBusy) return;
    const row = visibleLocalRecord(id);
    if (!row) return;
    const name = row.name || id;
    // A template's config.ClockId is not a device binding. Never send the delete-all sentinel.
    const deviceId = Number(resolveSelectedLanDeviceId());
    const clockId = deviceClockId(row.deviceClockIds, deviceId);
    if (Object.keys(row.deviceClockIds || {}).length) {
      if (!Number.isSafeInteger(deviceId) || deviceId <= 0 || !clockId) {
        showLanCenteredMessage(t("localWatch.selectDeleteDevice", { name }));
        return;
      }
      if (!confirm(t("localWatch.confirmDeleteDevice", { name, deviceId, clockId }))) return;
      const release = acquireLanSubmission();
      try {
        const result = await divoomStoreJson("Channel/DelDeviceClockInfo", { DeviceId: deviceId, ClockId: clockId });
        if (result.ReturnCode !== 0 && result.ReturnCode !== "0") throw new Error(t("lan.review.invalidResponse"));
        // A sync started before deletion may still have the old list.
        if (deviceId === Number(resolveSelectedLanDeviceId()) && designSyncHint === "localWatch.syncing") {
          ++designSyncGeneration;
          designSyncHint = "";
        }
      } catch (error) {
        showLanCenteredMessage(t("localWatch.deleteFailed", { name, message: errorToText(error) }));
        return;
      } finally {
        release();
      }
    } else if (!confirm(t("localWatch.confirmDelete", { name }))) return;
    removeWatchface(id);
    if (getLastActiveId() === id) setLastActiveId("");
    if (activeLocalWatchfaceId === id) {
      window.clearTimeout(autosaveTimer);
      activeLocalWatchfaceId = "";
      templateState.activeClockId = null;
      refreshTemplateListUi();
      clearBackgroundObjectUrl();
      state.backgroundImage = null;
      state.backgroundName = "";
      state.backgroundSourceLabel = "";
      if (dom.inputBgFile) dom.inputBgFile.value = "";
      refreshBackgroundSourceLabel();
      applyConfig(
        {
          ClockId: 0,
          NameCn: t("ui.default.untitled"),
          NameEn: "Untitled",
          ItemList: [createDefaultItem(0)]
        },
        t("localWatch.deletedReset")
      );
      namingPromptDismissed = false;
      syncWorkspaceBaseline();
    }
    refreshLocalWatchfaceListUi();
  }

  async function duplicateLocalWatchfaceFromRow(sourceId) {
    if (!sourceId) return;
    const src = visibleLocalRecord(sourceId);
    if (!src) return;
    if (toNum(src.config?.ClockId, 0) <= 0) return;

    const ok = await ensureWorkspaceHandledBeforeSwitch("duplicate");
    if (!ok) return;

    const sourceLabel = String(src.name || getClockDisplayName(src.config) || "").trim() || sourceId;
    const r = await openLocalSaveNamedDialog({
      mode: "duplicate_watchface",
      context: { sourceName: sourceLabel }
    });
    if (r.action !== "save") return;

    const nm = String(r.name || "").trim();
    if (!nm) {
      alert(t("lan.err.emptyName"));
      return;
    }

    const newId = newWatchfaceId();
    const newConfig = JSON.parse(JSON.stringify(src.config));
    newConfig.ClockId = 0;
    newConfig.NameCn = nm;
    newConfig.NameEn = nm;

    const rec = {
      id: newId,
      name: nm,
      updatedAt: Date.now(),
      config: newConfig,
      ...(src.importedAssets && { importedAssets: true }),
      backgroundDataUrl: src.backgroundDataUrl || "",
      thumbnailDataUrl: src.thumbnailDataUrl || "",
      backgroundName: src.backgroundName || "",
      backgroundSourceLabel: src.backgroundSourceLabel || "",
      width: src.width ?? 800,
      height: src.height ?? 1280,
      zoom: src.zoom ?? 55,
      previewOverrides: src.previewOverrides ? JSON.parse(JSON.stringify(src.previewOverrides)) : {},
      templateActiveClockId: src.templateActiveClockId != null ? src.templateActiveClockId : null
    };
    upsert(rec);
    activeLocalWatchfaceId = newId;
    setLastActiveId(newId);
    await restoreWorkspaceFromRecord(rec);
    namingPromptDismissed = true;
    refreshLocalWatchfaceListUi();
    fontStore.log(t("localWatch.duplicatedAs", { name: nm }));
  }

  async function loadImportedWatchfaceAsset(address) {
    const leaf = basename(address);
    const bundled = bundledTemplateCatalog.ClockList
      .map(row => Object.hasOwn(row.assets || {}, address) ? row.assets[address] : "")
      .find(Boolean);
    const paths = bundled ? [bundled] : [];
    if (leaf && leaf !== "." && leaf !== ".." && !/^[\w+.-]+:|^[/\\]{2}/.test(address)) {
      const file = encodeURIComponent(leaf);
      paths.push(file, `assets/${file}`, `template/15/${file}`, `template/29/${file}`,
        `template/33/${file}`, `template/demo/assets/${file}`);
    }
    for (const path of paths) {
      try {
        return await loadLocalAssetFromUrl(withBase(path), leaf);
      } catch {
        // Try the next bundled location.
      }
    }
    return null;
  }

  async function restoreImportedWatchfaceAssets(config) {
    const missing = new Set();
    const background = String(config.DeviceImageUrl || "").trim();
    if (!state.backgroundImage && background) {
      const asset = await loadImportedWatchfaceAsset(background);
      if (state.config !== config) {
        releaseStandaloneAsset(asset);
        return [];
      }
      if (state.backgroundImage || String(config.DeviceImageUrl || "").trim() !== background) {
        releaseStandaloneAsset(asset);
      } else if (asset) {
        setBackgroundFromAsset(asset);
        state.backgroundSourceLabel = asset.sourceUrl;
        refreshBackgroundSourceLabel();
      } else missing.add(background);
    }
    for (const item of config.ItemList) {
      const address = item.image_addr.trim();
      if (!address) continue;
      const asset = await loadImportedWatchfaceAsset(address);
      if (state.config !== config || item.image_addr.trim() !== address ||
          !config.ItemList.includes(item) || getLocalDispAsset(item)) {
        releaseStandaloneAsset(asset);
        if (state.config !== config) break;
        continue;
      }
      if (asset) {
        asset.fromLocalPick = !isServerWatchfaceAsset(address);
        setLocalDispAsset(item, asset);
      } else missing.add(address);
    }
    return [...missing];
  }

  async function importWatchfaceFromFile(file) {
    const text = await file.text();
    if (sidebarBrowseMode === "template" || dom.localSaveNamedDialog?.open) return;
    let raw;
    try {
      raw = JSON.parse(text);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
    if (!Array.isArray(raw?.ItemList)) {
      showLanCenteredMessage(t("localWatch.import.invalid"));
      return;
    }
    const result = await openLocalSaveNamedDialog({
      mode: "import_watchface",
      context: { defaultName: localizedDualName(raw.NameCn, raw.NameEn, stripExt(file.name)) }
    });
    if (result.action !== "save" || !await ensureWorkspaceHandledBeforeSwitch("import")) return;

    const name = result.name;
    const config = { ...raw, ClockId: 0, NameCn: name, NameEn: name };
    delete config.TemplateAssetClockId;
    const rec = {
      id: newWatchfaceId(), name, config, importedAssets: true,
      width: 800, height: 1280, zoom: state.zoom
    };
    upsert(rec);
    window.clearTimeout(autosaveTimer);
    activeLocalWatchfaceId = rec.id;
    setLastActiveId(rec.id);
    namingPromptDismissed = true;
    dom.inputBgFile.value = "";
    const missing = await restoreWorkspaceFromRecord(rec);
    if (activeLocalWatchfaceId !== rec.id || sidebarBrowseMode !== "local") return;
    await flushPersistActiveWorkspace();
    fontStore.log(t("localWatch.savedAs", { name }));
    if (missing.length) {
      showLanCenteredMessage(t("localWatch.import.missing", { name, assets: missing.join(", ") }));
    }
  }

  async function startNewBlankWatchface() {
    if (sidebarBrowseMode === "template") return;
    const ok = await ensureWorkspaceHandledBeforeSwitch("new");
    if (!ok) return;

    const r = await openLocalSaveNamedDialog({ mode: "new_watchface" });
    if (r.action !== "save") return;

    const nm = String(r.name || "").trim();
    if (!nm) {
      alert(t("lan.err.emptyName"));
      return;
    }

    namingPromptDismissed = true;
    activeLocalWatchfaceId = "";
    templateState.activeClockId = null;
    refreshTemplateListUi();
    clearBackgroundObjectUrl();
    state.backgroundImage = null;
    state.backgroundName = "";
    state.backgroundSourceLabel = "";
    if (dom.inputBgFile) dom.inputBgFile.value = "";
    refreshBackgroundSourceLabel();
    applyConfig(
      {
        ClockId: 0,
        NameCn: t("ui.default.untitled"),
        NameEn: "Untitled",
        ItemList: [createDefaultItem(0)]
      },
      t("localWatch.newBlank")
    );

    await persistNewNamedWatchface(nm);
    refreshLocalWatchfaceListUi();
  }

  function wireLocalWatchDialogs() {
    dom.localSaveNamedLater?.addEventListener("click", () => {
      finishLocalSaveNamedDialog({ action: "later" });
    });
    dom.localSaveNamedDiscard?.addEventListener("click", () => {
      finishLocalSaveNamedDialog({ action: "discard" });
    });
    dom.localSaveNamedCancel?.addEventListener("click", () => {
      finishLocalSaveNamedDialog({ action: "cancel" });
    });
    dom.localSaveNamedSubmit?.addEventListener("click", () => {
      const nm = String(dom.localSaveNamedInput?.value || "").trim();
      if (!nm) {
        alert(t("lan.err.emptyName"));
        return;
      }
      finishLocalSaveNamedDialog({ action: "save", name: nm });
    });
    dom.localSaveNamedDialog?.addEventListener("cancel", (e) => {
      e.preventDefault();
      finishLocalSaveNamedDialog({ action: "cancel" });
    });
  }

  let lanDeviceRowsById = new Map();
  let hideLyrics = false;
  let refreshDispPicker;

  function isVisibleDisp(disp) {
    return !hideLyrics || Number(disp) !== 220; // MUSIC_WORD
  }

  // 保留原设计和图层索引，仅筛选当前设备可编辑、预览和下发的元素。
  function visibleItems() {
    const items = state.config.ItemList;
    return hideLyrics ? items.filter(item => isVisibleDisp(item.disp)) : items;
  }

  function refreshDeviceDisplay() {
    const row = lanDeviceRowsById.get(dom.selectLanDevice.value);
    const next = HARDWARE_WITHOUT_LYRICS.has(Number(row?.Hardware));
    if (hideLyrics === next) return;
    hideLyrics = next;
    const previous = state.selectedIndex;
    refreshItemListUi();
    if (previous !== state.selectedIndex) rebuildItemEditor();
    else {
      refreshDispPicker?.();
      if (sidebarBrowseMode === "local") checkDisplay();
    }
    renderWatchface();
  }

  function getLanTargetBase() {
    try {
      const deviceBase = localStorage.getItem("divoom_lan_device_base")?.trim();
      if (deviceBase) return deviceBase;
      return localStorage.getItem("divoom_lan_direct_base")?.trim() || "";
    } catch {
      return "";
    }
  }

  function resolveSameLanDeviceListUrl() {
    if (import.meta.env.DEV || location.protocol === "timeframe:") {
      return `${location.origin}/divoom-cloud-proxy/Device/ReturnSameLANDevice`;
    }
    if (location.protocol === "file:") {
      return "https://app.divoom-gz.com/Device/ReturnSameLANDevice";
    }
    const host = location.hostname;
    if (host === "localhost" || host === "127.0.0.1") {
      return `${location.origin}/divoom-cloud-proxy/Device/ReturnSameLANDevice`;
    }
    return "https://app.divoom-gz.com/Device/ReturnSameLANDevice";
  }

  function shouldUseLanProxyTunnel() {
    if (import.meta.env.DEV || location.protocol === "timeframe:") return true;
    const host = location.hostname;
    if (host === "localhost" || host === "127.0.0.1") return true;
    return location.port === "4173";
  }

  function buildLanFetchOptions(init = {}) {
    const headers = new Headers(init.headers || {});
    const base = getLanTargetBase();
    if (shouldUseLanProxyTunnel() && base) {
      headers.set("X-Divoom-Lan-Target", base.replace(/\/$/, ""));
    }
    return { ...init, headers };
  }

  function resolveDivoomUrl(apiPath) {
    const p = apiPath.startsWith("/") ? apiPath : `/${apiPath}`;
    const base = getLanTargetBase();
    if (shouldUseLanProxyTunnel() && base) {
      return `/divoom-proxy${p}`;
    }
    if (base && import.meta.env.PROD) {
      return `${base.replace(/\/$/, "")}${p}`;
    }
    return `/divoom-proxy${p}`;
  }

  function resolveSelectedLanDeviceId() {
    const id = dom.selectLanDevice?.value;
    if (!id) return 0;
    const row = lanDeviceRowsById.get(String(id));
    return row?.DeviceId ?? 0;
  }

  /** 表盘商店 API 用 DeviceId（来自 LAN 选择或本地记录，不要求设备 HTTP 可达）。 */
  function resolveStoreApiDeviceId() {
    const fromUi = resolveSelectedLanDeviceId();
    if (fromUi > 0) return fromUi;
    try {
      const saved = Number(localStorage.getItem("divoom_lan_selected_device_id"));
      if (Number.isFinite(saved) && saved > 0) return saved;
    } catch {
      /* ignore */
    }
    return Number(TEMPLATE_CLASSIFY_FALLBACK.DeviceId) || 0;
  }

  const divoomStoreJson = createDivoomChinaStoreJson(resolveStoreApiDeviceId);

  async function divoomJson(command, payload = {}, signal) {
    const envelope = buildDivoomLanEnvelope(command, payload, resolveSelectedLanDeviceId);
    if (!envelope.DeviceId) {
      throw new Error(t("lan.err.noDeviceId"));
    }
    const url = resolveDivoomUrl("/divoom_api");
    const body = JSON.stringify(envelope);
    let res;
    try {
      res = await fetch(url, buildLanFetchOptions({
        method: "POST",
        headers: { "Content-Type": "application/json;charset=UTF-8" },
        body,
        signal
      }));
    } catch (e) {
      throw new Error(t("lan.err.network", { message: errorToText(e) }));
    }
    const text = await res.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {
      /* ignore */
    }
    if (!res.ok) {
      throw new Error(t("lan.err.http", { status: res.status, text: text.slice(0, 240) }));
    }
    if (data && data.ReturnCode !== undefined && Number(data.ReturnCode) !== 0) {
      throw new Error(String(data.ReturnMessage || t("lan.err.returnCode", { code: data.ReturnCode })));
    }
    return data;
  }

  const templateSyncState = {
    scanning: false,
    message: "",
    error: ""
  };

  const pendingTemplateState = {
    active: false,
    scanning: false,
    downloading: false,
    error: "",
    scanMessage: "",
    classifyRows: [],
    selectedClassifyId: null,
    activeClockId: null,
    catalogSource: "",
    savedAt: ""
  };

  function formatPendingCacheSavedAt(isoText) {
    const raw = String(isoText || "").trim();
    if (!raw) return "";
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return raw;
    try {
      return d.toLocaleString(getLocaleCode());
    } catch {
      return d.toISOString();
    }
  }

  function savePendingTemplateCacheNow() {
    savePendingTemplateCacheToStorage({
      classifyRows: pendingTemplateState.classifyRows,
      selectedClassifyId: pendingTemplateState.selectedClassifyId,
      activeClockId: pendingTemplateState.activeClockId,
      catalogSource: pendingTemplateState.catalogSource
    });
    refreshViewPendingButtonUi();
  }

  async function restorePendingTemplateFromStorage() {
    const cached = loadPendingTemplateCacheFromStorage();
    if (!cached) return false;
    const { classifyRows } = await reconcilePendingClassifyRows(
      cached.classifyRows,
      loadTemplateConfigByClockId
    );
    if (!classifyRows.length) {
      savePendingTemplateCacheToStorage({ classifyRows: [] });
      pendingTemplateState.classifyRows = [];
      pendingTemplateState.savedAt = "";
      return false;
    }
    pendingTemplateState.classifyRows = classifyRows;
    pendingTemplateState.catalogSource = cached.catalogSource || "";
    pendingTemplateState.savedAt = cached.savedAt || "";
    pendingTemplateState.error = "";
    const prevSel = toNum(cached.selectedClassifyId, NaN);
    pendingTemplateState.selectedClassifyId = classifyRows.some((r) => r.ClassifyId === prevSel)
      ? prevSel
      : (classifyRows[0]?.ClassifyId ?? null);
    const prevActive = toNum(cached.activeClockId, NaN);
    pendingTemplateState.activeClockId = Number.isFinite(prevActive) ? prevActive : null;
    savePendingTemplateCacheNow();
    return true;
  }

  function refreshViewPendingButtonUi() {
    syncTemplateDomRefs();
    const btn = dom.btnViewPendingTemplates;
    if (!btn) return;
    const count = countPendingTemplateItems(pendingTemplateState.classifyRows);
    btn.hidden = pendingTemplateState.active || count <= 0;
    const busy =
      templateSyncState.scanning || pendingTemplateState.scanning || pendingTemplateState.downloading;
    btn.disabled = busy;
    setNodeText(btn, t("template.btn.viewPending", { count }));
    btn.title = t("template.btn.viewPendingTitle");
  }

  function countClassifyCatalogClockIds(data) {
    return (Array.isArray(data?.ClassifyList) ? data.ClassifyList : []).reduce(
      (n, row) => n + normalizeTemplateClassifyClockIds(row?.clockid).length,
      0
    );
  }

  async function loadTemplateClassifyCache() {
    try {
      const data = await fetchJson(TEMPLATE_CLASSIFY_CACHE_PATH);
      const merged = mergeClassifyCatalogSnapshots(TEMPLATE_CLASSIFY_FALLBACK, data);
      setTemplateClassifyDataRuntime(merged);
      if (
        countClassifyCatalogClockIds(data) <
        countClassifyCatalogClockIds(TEMPLATE_CLASSIFY_FALLBACK) * 0.9
      ) {
        try {
          if (await isDevSyncApiAvailable()) {
            await saveClassifyCacheViaApi(merged);
          }
        } catch {
          /* 非 dev 或写入失败时仍保留内存中的合并结果 */
        }
      }
    } catch {
      /* 使用内置 TEMPLATE_CLASSIFY_FALLBACK */
    }
  }

  function setTemplateSyncStatusText(text, tone = "") {
    syncTemplateDomRefs();
    const el = dom.templateSyncStatus;
    if (!el) return;
    const msg = String(text || "").trim();
    el.hidden = !msg;
    el.textContent = msg;
    el.classList.remove("is-error", "is-ok");
    if (tone === "error") el.classList.add("is-error");
    if (tone === "ok") el.classList.add("is-ok");
  }

  function refreshTemplateSyncUi() {
    syncTemplateDomRefs();
    const btn = dom.btnSyncTemplates;
    if (!btn) {
      refreshFontSyncButtonUi();
      return;
    }
    btn.hidden = pendingTemplateState.active;
    btn.title = t("template.btn.syncTitle");
    setNodeText(btn, t("template.btn.sync"));
    const hasStoreDeviceId = resolveStoreApiDeviceId() > 0;
    const busy = templateSyncState.scanning || pendingTemplateState.scanning || pendingTemplateState.downloading;
    btn.disabled = busy || !hasStoreDeviceId;
    refreshViewPendingButtonUi();
    if (templateSyncState.scanning || pendingTemplateState.scanning) {
      setTemplateSyncStatusText(
        t("template.sync.scanning", { message: templateSyncState.message || pendingTemplateState.scanMessage || "…" })
      );
    } else if (templateSyncState.error) {
      setTemplateSyncStatusText(templateSyncState.error, "error");
    } else if (!pendingTemplateState.active) {
      setTemplateSyncStatusText("");
    }
    refreshFontSyncButtonUi();
  }

  function setTemplatePendingPanelVisible(on) {
    syncTemplateDomRefs();
    pendingTemplateState.active = Boolean(on);
    if (dom.templateBrowseCard) dom.templateBrowseCard.hidden = on;
    if (dom.templatePendingCard) dom.templatePendingCard.hidden = !on;
    if (dom.btnApplyTemplate) dom.btnApplyTemplate.hidden = on;
    refreshTemplateSyncUi();
    refreshSidebarBrowseChrome();
  }

  function getSelectedPendingClassifyRow() {
    if (!pendingTemplateState.classifyRows.length) return null;
    const selected = toNum(pendingTemplateState.selectedClassifyId, NaN);
    if (Number.isFinite(selected)) {
      const row = pendingTemplateState.classifyRows.find((item) => item.ClassifyId === selected);
      if (row) return row;
    }
    return pendingTemplateState.classifyRows[0] || null;
  }

  function getPendingItemByClockId(clockId) {
    const id = toNum(clockId, NaN);
    if (!Number.isFinite(id)) return null;
    for (const row of pendingTemplateState.classifyRows) {
      for (const item of row.items || []) {
        if (Number(item.clockId) === id) return item;
      }
    }
    return null;
  }

  function refreshPendingTemplateCategoryUi() {
    syncTemplateDomRefs();
    const rail = dom.templatePendingCategoryRail;
    if (!rail) return;
    rail.innerHTML = "";
    if (!pendingTemplateState.classifyRows.length) {
      const empty = document.createElement("div");
      empty.className = "template-category-empty";
      empty.textContent = t("template.pending.empty");
      rail.appendChild(empty);
      pendingTemplateState.selectedClassifyId = null;
      return;
    }
    const prev = toNum(pendingTemplateState.selectedClassifyId, NaN);
    const hasPrev = pendingTemplateState.classifyRows.some((r) => r.ClassifyId === prev);
    pendingTemplateState.selectedClassifyId = hasPrev
      ? prev
      : pendingTemplateState.classifyRows[0].ClassifyId;

    for (const row of pendingTemplateState.classifyRows) {
      const pendingCount = (row.items || []).filter((it) => it.status !== "installed").length;
      const label = localizedDualName(row.ClassifyName, row.ClassifyNameEn, `Classify ${row.ClassifyId}`);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "template-category-chip";
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(row.ClassifyId === pendingTemplateState.selectedClassifyId));
      if (row.ClassifyId === pendingTemplateState.selectedClassifyId) btn.classList.add("active");
      btn.textContent = `${label} (${pendingCount})`;
      btn.addEventListener("click", () => {
        pendingTemplateState.selectedClassifyId = row.ClassifyId;
        savePendingTemplateCacheNow();
        refreshPendingTemplateCategoryUi();
        refreshPendingTemplateListUi();
      });
      rail.appendChild(btn);
    }
  }

  function pendingReasonLabel(reason) {
    if (reason === "outdated") return t("template.pending.reasonOutdated");
    return t("template.pending.reasonMissing");
  }

  function refreshPendingTemplateListUi() {
    syncTemplateDomRefs();
    const list = dom.templatePendingList;
    const hint = dom.templatePendingHint;
    if (!list || !hint) return;

    const row = getSelectedPendingClassifyRow();
    const items = row ? (row.items || []).filter((it) => it.status !== "installed") : [];

    list.innerHTML = "";
    if (pendingTemplateState.scanning) {
      hint.textContent = t("template.pending.scanning", {
        message: pendingTemplateState.scanMessage || "…"
      });
      const li = document.createElement("li");
      li.className = "template-list-empty";
      li.textContent = t("template.hint.loading");
      list.appendChild(li);
      return;
    }
    if (pendingTemplateState.error) {
      hint.textContent = t("template.pending.scanFailed", { message: pendingTemplateState.error });
      return;
    }
    if (!items.length) {
      hint.textContent = row ? t("template.pending.categoryEmpty") : t("template.pending.empty");
      const li = document.createElement("li");
      li.className = "template-list-empty";
      li.textContent = t("template.pending.empty");
      list.appendChild(li);
      return;
    }

    const savedLabel = formatPendingCacheSavedAt(pendingTemplateState.savedAt);
    hint.textContent = savedLabel
      ? t("template.pending.restored", { time: savedLabel })
      : t("template.pending.hint", { count: items.length });

    for (const item of items) {
      const id = Number(item.clockId);
      const li = document.createElement("li");
      if (pendingTemplateState.activeClockId === id) li.classList.add("active");
      if (item.status === "installed") li.classList.add("template-pending-installed");

      const rowEl = document.createElement("div");
      rowEl.className = "template-row-thumb";

      const img = document.createElement("img");
      img.className = "template-thumb-preview";
      img.alt = "";
      img.decoding = "async";
      img.loading = "lazy";
      if (item.imagePixelId) {
        img.src = resolveCdnFetchUrl(item.imagePixelId, { useProxy: true, origin: location.origin });
      } else {
        img.src = `${TEMPLATE_PREVIEW_DIR_33}${id + 1}.png`;
      }
      img.onerror = () => {
        img.src = `${TEMPLATE_PREVIEW_DIR_33}${id + 1}.png`;
      };

      const textWrap = document.createElement("div");
      textWrap.className = "template-thumb-text";
      const nameSpan = document.createElement("span");
      nameSpan.className = "template-id";
      nameSpan.textContent = item.clockName || `Clock ${id}`;
      const sub = document.createElement("span");
      sub.className = "template-thumb-sub";
      sub.textContent = t("template.item.file", { id });
      textWrap.append(nameSpan, sub);
      rowEl.append(img, textWrap);

      const actions = document.createElement("div");
      actions.className = "template-pending-actions";

      const badge = document.createElement("span");
      badge.className = `template-pending-badge is-${item.reason === "outdated" ? "outdated" : "missing"}`;
      badge.textContent = pendingReasonLabel(item.reason);

      const dlBtn = document.createElement("button");
      dlBtn.type = "button";
      dlBtn.className = "btn-primary btn-download-template";
      dlBtn.textContent = t("template.pending.download");
      const installed = item.status === "installed";
      const busy = pendingTemplateState.downloading;
      dlBtn.disabled = installed || busy;
      if (installed) dlBtn.textContent = t("template.pending.installed");

      dlBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        void downloadPendingTemplateItem(id);
      });

      actions.append(badge, dlBtn);
      li.append(rowEl, actions);

      rowEl.addEventListener("click", () => {
        pendingTemplateState.activeClockId = id;
        savePendingTemplateCacheNow();
        refreshPendingTemplateListUi();
        void previewPendingTemplateIfAvailable(id);
      });

      list.appendChild(li);
    }
    refreshSidebarBrowseChrome();
  }

  async function previewPendingTemplateIfAvailable(clockId) {
    const id = toNum(clockId, NaN);
    if (!Number.isFinite(id)) return;
    try {
      const raw = await loadTemplateConfigByClockId(id);
      if (raw) await previewTemplateWatchface(id);
      else if (dom.browseTemplateToolbarHint) {
        setNodeText(dom.browseTemplateToolbarHint, t("template.pending.previewNeedDownload"));
      }
    } catch {
      /* ignore */
    }
  }

  async function loadClassifyCacheJsonForSync() {
    try {
      return await fetchJson(TEMPLATE_CLASSIFY_CACHE_PATH);
    } catch {
      return null;
    }
  }

  function openTemplateDownloadProgressDialog(titleText) {
    syncTemplateDomRefs();
    if (!dom.templateDownloadDialog) return;
    if (dom.templateDownloadTitle) setNodeText(dom.templateDownloadTitle, titleText);
    if (dom.templateDownloadProgress) dom.templateDownloadProgress.value = 0;
    if (dom.templateDownloadStatus) dom.templateDownloadStatus.textContent = "";
    if (typeof dom.templateDownloadDialog.showModal === "function") {
      dom.templateDownloadDialog.showModal();
    }
  }

  function updateTemplateDownloadProgressDialog(percent, message) {
    if (dom.templateDownloadProgress) {
      dom.templateDownloadProgress.value = Math.max(0, Math.min(100, Number(percent) || 0));
    }
    if (dom.templateDownloadStatus) {
      dom.templateDownloadStatus.textContent = String(message || "");
    }
  }

  function closeTemplateDownloadProgressDialog() {
    dom.templateDownloadDialog?.close?.();
  }

  async function downloadPendingTemplateItem(clockId) {
    const id = toNum(clockId, NaN);
    if (!Number.isFinite(id) || pendingTemplateState.downloading) return;
    const item = getPendingItemByClockId(id);
    if (!item || item.status === "installed") return;

    if (!getLanTargetBase() || !isLanDeviceSelectedInUi()) {
      alert(t("template.sync.needDevice"));
      return;
    }
    const apiOk = await isDevSyncApiAvailable();
    if (!apiOk) {
      alert(t("template.sync.needDevServer"));
      return;
    }

    pendingTemplateState.downloading = true;
    refreshPendingTemplateListUi();
    refreshTemplateSyncUi();

    const title = item.clockName || t("template.item.file", { id });
    openTemplateDownloadProgressDialog(t("template.pending.downloadingTitle", { name: title }));

    try {
      const result = await downloadSingleTemplateToLocal({
        storeJson: divoomStoreJson,
        divoomJson,
        clockId: id,
        classifyId: item.classifyId,
        getSlotByItem: getTemplateSlotByItem,
        isImageItem: isTemplateImageItem,
        loadFontInfo: loadFontInfoJsonForSync,
        checkFontFileExists: checkLocalFontBinExists,
        loadClassifyCache: loadClassifyCacheJsonForSync,
        getBaseClassifyData: getTemplateClassifyData,
        fallbackClassifyData: TEMPLATE_CLASSIFY_FALLBACK,
        origin: location.origin,
        onProgress: (patch) => {
          updateTemplateDownloadProgressDialog(
            patch?.percent ?? 0,
            patch?.message || ""
          );
        }
      });

      item.status = "installed";
      setTemplateClassifyDataRuntime(result.classifyCache);
      await loadTemplateClassifyCache();
      await loadTemplateConfigIds();
      await loadDefaultFontConfigs();
      pendingTemplateState.activeClockId = id;
      savePendingTemplateCacheNow();
      await previewTemplateWatchface(id);
      fontStore.log(t("template.pending.downloadDone", { id, name: title }));
    } catch (e) {
      const msg = t("template.pending.downloadFailed", { message: errorToText(e) });
      alert(msg);
      fontStore.log(msg);
    } finally {
      pendingTemplateState.downloading = false;
      closeTemplateDownloadProgressDialog();
      refreshPendingTemplateListUi();
      refreshPendingTemplateCategoryUi();
      refreshTemplateSyncUi();
    }
  }

  async function openPendingTemplatePanel({ rescan = false } = {}) {
    if (rescan) {
      if (!resolveStoreApiDeviceId()) {
        alert(t("template.sync.needDeviceId"));
        refreshTemplateSyncUi();
        return;
      }
      const apiOk = await isDevSyncApiAvailable();
      if (!apiOk) {
        alert(t("template.sync.needDevServer"));
        return;
      }
    }

    if (sidebarBrowseMode !== "template") {
      await activateSidebarTemplateBrowse();
    }
    setTemplatePendingPanelVisible(true);

    if (!rescan) {
      if (!pendingTemplateState.classifyRows.length) {
        const restored = await restorePendingTemplateFromStorage();
        if (!restored) {
          refreshPendingTemplateCategoryUi();
          refreshPendingTemplateListUi();
          refreshTemplateSyncUi();
          return;
        }
      }
      refreshPendingTemplateCategoryUi();
      refreshPendingTemplateListUi();
      refreshTemplateSyncUi();
      return;
    }

    templateSyncState.scanning = true;
    templateSyncState.error = "";
    templateSyncState.message = "";
    pendingTemplateState.scanning = true;
    pendingTemplateState.error = "";
    pendingTemplateState.scanMessage = "";
    refreshPendingTemplateCategoryUi();
    refreshPendingTemplateListUi();
    refreshTemplateSyncUi();

    try {
      const { classifyRows, totalPending, catalogSource } = await scanPendingTemplatesFromDevice({
        storeJson: divoomStoreJson,
        loadExistingCfg: loadTemplateConfigByClockId,
        language: pickSyncLanguage(getLocaleCode()),
        onProgress: (patch) => {
          const msg = String(patch?.message || patch?.phase || "");
          templateSyncState.message = msg;
          pendingTemplateState.scanMessage = msg;
          refreshPendingTemplateListUi();
          refreshTemplateSyncUi();
        }
      });

      if (!totalPending) {
        pendingTemplateState.classifyRows = [];
        pendingTemplateState.savedAt = "";
        pendingTemplateState.catalogSource = "";
        savePendingTemplateCacheToStorage({ classifyRows: [] });
        setTemplatePendingPanelVisible(false);
        setTemplateSyncStatusText(t("template.pending.noneUpToDate"), "ok");
        fontStore.log(t("template.pending.noneUpToDate"));
        refreshViewPendingButtonUi();
        return;
      }

      pendingTemplateState.classifyRows = classifyRows;
      pendingTemplateState.catalogSource = String(catalogSource || "");
      pendingTemplateState.savedAt = new Date().toISOString();
      pendingTemplateState.selectedClassifyId = classifyRows[0]?.ClassifyId ?? null;
      pendingTemplateState.activeClockId = null;
      savePendingTemplateCacheNow();
      const firstRow = getSelectedPendingClassifyRow();
      const firstItem = firstRow?.items?.find((it) => it.status !== "installed");
      if (firstItem) {
        pendingTemplateState.activeClockId = firstItem.clockId;
        void previewPendingTemplateIfAvailable(firstItem.clockId);
      }
      refreshPendingTemplateCategoryUi();
      refreshPendingTemplateListUi();
    } catch (e) {
      pendingTemplateState.error = errorToText(e);
      const msg = t("template.pending.scanFailed", { message: pendingTemplateState.error });
      templateSyncState.error = msg;
      setTemplateSyncStatusText(msg, "error");
      fontStore.log(msg);
    } finally {
      templateSyncState.scanning = false;
      pendingTemplateState.scanning = false;
      refreshTemplateSyncUi();
      refreshPendingTemplateListUi();
    }
  }

  async function initPendingTemplateOnStartup() {
    const restored = await restorePendingTemplateFromStorage();
    refreshViewPendingButtonUi();
    if (!restored || countPendingTemplateItems(pendingTemplateState.classifyRows) <= 0) return;

    await activateSidebarTemplateBrowse();
    setTemplatePendingPanelVisible(true);
    refreshPendingTemplateCategoryUi();
    refreshPendingTemplateListUi();
    const firstRow = getSelectedPendingClassifyRow();
    const firstItem = firstRow?.items?.find((it) => it.status !== "installed");
    if (firstItem) {
      pendingTemplateState.activeClockId = firstItem.clockId;
      void previewPendingTemplateIfAvailable(firstItem.clockId);
    }
  }

  function closeTemplatePendingPanel() {
    savePendingTemplateCacheNow();
    pendingTemplateState.error = "";
    setTemplatePendingPanelVisible(false);
    refreshTemplateListUi();
    refreshViewPendingButtonUi();
  }

  const pendingFontState = {
    scanning: false,
    downloading: false,
    error: "",
    scanMessage: "",
    items: [],
    savedAt: ""
  };

  function savePendingFontCacheNow() {
    savePendingFontCacheToStorage({
      items: pendingFontState.items,
      savedAt: pendingFontState.savedAt || new Date().toISOString()
    });
    refreshViewPendingFontButtonUi();
  }

  async function restorePendingFontFromStorage() {
    const cached = loadPendingFontCacheFromStorage();
    if (!cached) return false;
    const { items } = await reconcilePendingFontItems(cached.items, {
      loadFontInfo: loadFontInfoJsonForSync,
      checkFontFileExists: checkLocalFontBinExists
    });
    if (!items.length) {
      savePendingFontCacheToStorage({ items: [] });
      pendingFontState.items = [];
      pendingFontState.savedAt = "";
      return false;
    }
    pendingFontState.items = items;
    pendingFontState.savedAt = cached.savedAt || "";
    pendingFontState.error = "";
    savePendingFontCacheNow();
    return true;
  }

  function refreshViewPendingFontButtonUi() {
    const btn = dom.btnViewPendingFonts;
    if (!btn) return;
    const count = countPendingFontItems(pendingFontState.items);
    btn.hidden = count <= 0;
    const busy = pendingFontState.scanning || pendingFontState.downloading;
    btn.disabled = busy;
    setNodeText(btn, t("font.btn.viewPending", { count }));
    btn.title = t("font.btn.viewPendingTitle");
  }

  function refreshFontSyncButtonUi() {
    const btn = dom.btnSyncFonts;
    if (!btn) return;
    const hasStoreDeviceId = resolveStoreApiDeviceId() > 0;
    const busy = pendingFontState.scanning || pendingFontState.downloading;
    btn.disabled = busy || !hasStoreDeviceId;
    setNodeText(btn, t("font.btn.sync"));
    btn.title = t("font.btn.syncTitle");
    refreshViewPendingFontButtonUi();
  }

  function pendingFontReasonLabel(reason) {
    if (reason === "file_missing") return t("font.pending.reasonFileMissing");
    if (reason === "outdated") return t("font.pending.reasonOutdated");
    return t("font.pending.reasonMissing");
  }

  function getSelectedPendingFontItems() {
    return (pendingFontState.items || []).filter(
      (it) => it.status !== "installed" && it.selected !== false
    );
  }

  function refreshPendingFontActions(total) {
    const count = total ? getSelectedPendingFontItems().length : 0;
    const busy = pendingFontState.downloading;
    dom.fontPendingToolbar.hidden = !total;
    dom.fontPendingSelection.textContent = t("font.pending.selection", { count, total });
    dom.btnFontPendingSelectAll.disabled = busy || count === total;
    dom.btnFontPendingSelectNone.disabled = busy || !count;
    dom.btnFontPendingCancel.disabled = busy;
    dom.btnFontPendingDownload.disabled = busy || !count;
    dom.btnFontPendingDownload.setAttribute("aria-busy", String(busy));
    dom.btnFontPendingDownload.textContent = t(busy ? "font.pending.downloading" : "font.pending.downloadSelected");
  }

  function refreshPendingFontDialogUi() {
    if (!dom.fontPendingList || !dom.fontPendingHint) return;
    const list = dom.fontPendingList;
    list.innerHTML = "";
    const visible = pendingFontState.scanning || pendingFontState.error
      ? []
      : pendingFontState.items.filter((it) => it.status !== "installed");
    refreshPendingFontActions(visible.length);

    if (pendingFontState.scanning) {
      dom.fontPendingHint.textContent = t("font.pending.scanning", {
        message: pendingFontState.scanMessage || "…"
      });
      return;
    }
    if (pendingFontState.error) {
      dom.fontPendingHint.textContent = t("font.pending.scanFailed", {
        message: pendingFontState.error
      });
      return;
    }

    if (!visible.length) {
      dom.fontPendingHint.textContent = t("font.pending.empty");
      return;
    }

    const savedLabel = formatPendingCacheSavedAt(pendingFontState.savedAt);
    dom.fontPendingHint.textContent = savedLabel
      ? t("font.pending.restored", { time: savedLabel })
      : t("font.pending.hint", { count: visible.length });

    for (const item of visible) {
      const li = document.createElement("li");
      const label = document.createElement("label");
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = item.selected !== false;
      cb.disabled = pendingFontState.downloading;
      cb.addEventListener("change", () => {
        item.selected = cb.checked;
        savePendingFontCacheNow();
        refreshPendingFontActions(visible.length);
      });

      const details = document.createElement("span");
      const nameEl = document.createElement("span");
      nameEl.className = "font-pending-name";
      nameEl.textContent = item.name || `Font ${item.id}`;
      nameEl.title = nameEl.textContent;

      const metaEl = document.createElement("span");
      metaEl.className = "font-pending-meta";
      const typeTag = toNum(item.type, 1) === 0 ? "[IMG]" : "[TTF]";
      metaEl.textContent = `${typeTag} #${item.id}`;
      details.append(nameEl, metaEl);

      const badge = document.createElement("span");
      badge.className = `font-pending-badge is-${item.reason || "missing"}`;
      badge.textContent = pendingFontReasonLabel(item.reason);

      label.append(cb, details, badge);
      li.append(label);
      list.appendChild(li);
    }
  }

  function openFontPendingDialog() {
    const dlg = dom.fontPendingDialog;
    if (!dlg) return;
    refreshPendingFontDialogUi();
    if (dlg.open) return;
    dom.fontDownloadStatus.textContent = "";
    if (typeof dlg.showModal === "function") {
      try {
        dlg.showModal();
      } catch (e) {
        fontStore.log(`font pending dialog: ${errorToText(e)}`);
      }
    }
  }

  function closeFontPendingDialog() {
    savePendingFontCacheNow();
    if (dom.fontDownloadProgress) dom.fontDownloadProgress.hidden = true;
    if (dom.fontDownloadStatus) dom.fontDownloadStatus.textContent = "";
    dom.fontPendingDialog?.close?.();
  }

  function notifyFontLibraryUpToDate() {
    closeFontPendingDialog();
    showLanCenteredMessage(t("font.pending.noneUpToDate"));
    fontStore.log(t("font.pending.noneUpToDate"));
    refreshFontSyncButtonUi();
  }

  async function openPendingFontPanel({ rescan = false } = {}) {
    if (rescan) {
      if (!resolveStoreApiDeviceId()) {
        alert(t("template.sync.needDeviceId"));
        refreshFontSyncButtonUi();
        return;
      }
    }

    if (!rescan) {
      if (!pendingFontState.items.length) {
        const restored = await restorePendingFontFromStorage();
        if (!restored) {
          notifyFontLibraryUpToDate();
          return;
        }
      }
      if (!countPendingFontItems(pendingFontState.items)) {
        notifyFontLibraryUpToDate();
        return;
      }
      openFontPendingDialog();
      return;
    }

    pendingFontState.scanning = true;
    pendingFontState.error = "";
    pendingFontState.scanMessage = t("font.btn.sync");
    refreshFontSyncButtonUi();

    try {
      const { items } = await scanPendingFontsFromStore({
        storeJson: divoomStoreJson,
        loadFontInfo: loadFontInfoJsonForSync,
        checkFontFileExists: checkLocalFontBinExists
      });
      if (!items.length) {
        pendingFontState.items = [];
        pendingFontState.savedAt = "";
        savePendingFontCacheToStorage({ items: [] });
        notifyFontLibraryUpToDate();
        return;
      }
      pendingFontState.items = items;
      pendingFontState.savedAt = new Date().toISOString();
      savePendingFontCacheNow();
      openFontPendingDialog();
      refreshPendingFontDialogUi();
    } catch (e) {
      pendingFontState.error = errorToText(e);
      fontStore.log(t("font.pending.scanFailed", { message: pendingFontState.error }));
      openFontPendingDialog();
      refreshPendingFontDialogUi();
    } finally {
      pendingFontState.scanning = false;
      pendingFontState.scanMessage = "";
      refreshFontSyncButtonUi();
      refreshPendingFontDialogUi();
    }
  }

  async function downloadSelectedPendingFonts() {
    const selected = getSelectedPendingFontItems();
    if (!selected.length) {
      alert(t("font.pending.noneSelected"));
      return;
    }
    const apiOk = await isDevSyncApiAvailable();
    if (!apiOk) {
      alert(t("font.pending.needDevServer"));
      return;
    }

    pendingFontState.downloading = true;
    refreshPendingFontDialogUi();
    refreshFontSyncButtonUi();
    if (dom.fontDownloadProgress) {
      dom.fontDownloadProgress.hidden = false;
      dom.fontDownloadProgress.value = 0;
    }
    if (dom.fontDownloadStatus) dom.fontDownloadStatus.textContent = t("font.pending.downloading");
    dom.fontDownloadCount.textContent = `0 / ${selected.length}`;

    try {
      const result = await downloadSelectedFontsToLocal({
        items: selected,
        loadFontInfo: loadFontInfoJsonForSync,
        origin: location.origin,
        onProgress: (patch) => {
          const total = Number(patch?.total) || selected.length;
          const index = Number(patch?.index) || 0;
          const pct = total > 0 ? Math.floor((100 * index) / total) : 0;
          if (dom.fontDownloadProgress) dom.fontDownloadProgress.value = pct;
          dom.fontDownloadCount.textContent = `${index} / ${total}`;
          dom.fontDownloadStatus.textContent = t("font.pending.current", { name: patch.name });
        }
      });

      const installedIds = new Set(selected.map((it) => Number(it.id)));
      pendingFontState.items = pendingFontState.items
        .map((it) => (installedIds.has(Number(it.id)) ? { ...it, status: "installed" } : it))
        .filter((it) => it.status !== "installed");
      pendingFontState.savedAt = new Date().toISOString();
      savePendingFontCacheNow();
      await loadDefaultFontConfigs();
      refreshFontPreviewSelect();
      renderFontPreview();

      const msg = t("font.pending.downloadDone", {
        written: result.filesWritten,
        failed: result.filesFailed
      });
      if (dom.fontDownloadStatus) dom.fontDownloadStatus.textContent = msg;
      fontStore.log(msg);
      if (!pendingFontState.items.length) {
        notifyFontLibraryUpToDate();
      } else {
        refreshPendingFontDialogUi();
      }
    } catch (e) {
      const msg = t("font.pending.downloadFailed", { message: errorToText(e) });
      dom.fontDownloadStatus.textContent = msg;
      alert(msg);
      fontStore.log(msg);
    } finally {
      pendingFontState.downloading = false;
      dom.fontDownloadCount.textContent = "";
      if (dom.fontDownloadProgress) dom.fontDownloadProgress.hidden = true;
      refreshFontSyncButtonUi();
      refreshPendingFontDialogUi();
    }
  }

  async function initPendingFontsOnStartup() {
    await restorePendingFontFromStorage();
    refreshFontSyncButtonUi();
  }

  function wireFontSyncUi() {
    if (dom.btnViewPendingFonts) {
      dom.btnViewPendingFonts.addEventListener("click", () => {
        if (dom.btnViewPendingFonts.disabled || dom.btnViewPendingFonts.hidden) return;
        void openPendingFontPanel({ rescan: false });
      });
    }
    if (dom.btnSyncFonts) {
      dom.btnSyncFonts.addEventListener("click", () => {
        if (dom.btnSyncFonts.disabled) return;
        void openPendingFontPanel({ rescan: true });
      });
    }
    if (dom.btnFontPendingSelectAll) {
      dom.btnFontPendingSelectAll.addEventListener("click", () => {
        for (const item of pendingFontState.items) {
          if (item.status !== "installed") item.selected = true;
        }
        savePendingFontCacheNow();
        refreshPendingFontDialogUi();
      });
    }
    if (dom.btnFontPendingSelectNone) {
      dom.btnFontPendingSelectNone.addEventListener("click", () => {
        for (const item of pendingFontState.items) {
          if (item.status !== "installed") item.selected = false;
        }
        savePendingFontCacheNow();
        refreshPendingFontDialogUi();
      });
    }
    if (dom.btnFontPendingCancel) {
      dom.btnFontPendingCancel.addEventListener("click", () => {
        if (pendingFontState.downloading) return;
        closeFontPendingDialog();
      });
    }
    if (dom.btnFontPendingDownload) {
      dom.btnFontPendingDownload.addEventListener("click", () => {
        if (pendingFontState.downloading) return;
        void downloadSelectedPendingFonts();
      });
    }
    if (dom.fontPendingDialog) {
      dom.fontPendingDialog.addEventListener("cancel", (e) => {
        if (pendingFontState.downloading) e.preventDefault();
      });
    }
  }

  function wireTemplateSyncUi() {
    syncTemplateDomRefs();
    if (dom.btnViewPendingTemplates) {
      dom.btnViewPendingTemplates.addEventListener("click", () => {
        if (dom.btnViewPendingTemplates.disabled || dom.btnViewPendingTemplates.hidden) return;
        void openPendingTemplatePanel({ rescan: false });
      });
    }
    if (dom.btnSyncTemplates) {
      dom.btnSyncTemplates.addEventListener("click", () => {
        if (dom.btnSyncTemplates.disabled) return;
        void openPendingTemplatePanel({ rescan: true });
      });
    }
    if (dom.btnTemplatePendingBack) {
      dom.btnTemplatePendingBack.addEventListener("click", () => {
        if (pendingTemplateState.downloading) return;
        closeTemplatePendingPanel();
      });
    }
    if (dom.templateDownloadDialog) {
      dom.templateDownloadDialog.addEventListener("cancel", (e) => {
        if (pendingTemplateState.downloading) e.preventDefault();
      });
    }
  }

  function isLanHostedAsset(address) {
    return /^https?:\/\//i.test(address) || isServerWatchfaceAsset(address);
  }

  function mergeItemListImageAddrForLanPatch(editorItems, deviceItems, bundledLeaves) {
    const byId = new Map();
    for (const item of deviceItems) {
      const id = item.item_id;
      if (id) byId.set(id, byId.has(id) ? null : item);
    }
    const missing = [];
    const items = editorItems.map((item, index) => {
      const address = String(item.image_addr || "").trim();
      if (!address || isLanHostedAsset(address) || bundledLeaves.has(basename(address))) return item;
      const previous = byId.get(item.item_id);
      const deviceAddress = String(previous?.image_addr || "").trim();
      const sameSlot = (other) => toNum(other?.disp, -1) === toNum(item.disp, -2);
      if ((deviceAddress === "UserDefine" && sameSlot(previous)) ||
          (address === "UserDefine" && deviceItems.some((other) => other.image_addr === address && sameSlot(other)))) {
        return { ...item, image_addr: deviceAddress };
      }
      if (isLanHostedAsset(deviceAddress)) return { ...item, image_addr: deviceAddress };
      missing.push({ index, name: basename(address), reason: t("lan.assets.localMissing") });
      return item;
    });
    if (missing.length) throw new LanAssetCheckError(missing);
    return items;
  }

  async function fetchLanEditableClockOrThrow(clockPayload) {
    const data = await divoomJson("Device/GetLocalClockInfo", clockPayload);
    const items = resolveLanClockItemList(data);
    if (!items.length) {
      throw new Error(t("lan.err.precheckEmptyItemList"));
    }
    return { data, items };
  }

  async function buildLanPatchPayloadMergedForMultipart() {
    syncItemIdList();
    const clockId = toNum(state.config.ClockId, 0);
    const clockSel = clockId > 0 ? { ClockId: clockId } : { UseCurrentDisplayClock: true };
    const { items: deviceItems } = await fetchLanEditableClockOrThrow(clockSel);
    const mergedItemList = mergeItemListImageAddrForLanPatch(visibleItems(), deviceItems, collectLanBundlableDispAssetLeaves());
    return {
      ...clockSel,
      ItemList: mergedItemList.map((item) => ({ ...item })),
      ItemIdList: mergedItemList.map(itemIdListEntryForLan)
    };
  }

  /**
   * 把单个 hex 颜色规范化成 `#RRGGBB`（小写）以便与设备返回值做严格比较。
   * 设备 `wf_apply_item_patch` 用 `sscanf("#%x")` 解析，对大小写不敏感，但比较时统一规范化能避免 JSON
   * 里写成 `#FFffFF` 等导致误判为「已变更」。
   */
  function normalizeHexColorForLanPatch(hex) {
    const s = ensureColorHex(String(hex ?? ""), "#000000");
    return s.toLowerCase();
  }

  /**
   * 比较编辑器侧 `ItemList[i]` 与设备拉到的 `deviceItems[i]`，构造最小 `ItemPatchList[i].patch`。
   *
   * - 仅包含 `wf_apply_item_patch` 真实可识别的字段。
   * - `image_addr` 只在「编辑器持有该项字节」（即 `bundle_image` 同时设置）或编辑器把它改成新的明确字符串时才下发；
   *   纯模板叶子 vs 设备 http URL 的差异（仅渲染口味不同）不算变更，避免破坏设备已托管的图。
   * - **不下发 `item_id`**：设备侧 `item_id` 用于菜单 / config 关联（例如 `divoom_app_com_get_int_from_config`），
   *   误改会破坏 dial。编辑器的 `syncItemIdList` 仅为满足 CREATE 的 `NEED_STR` 校验生成默认值，
   *   不应该作为 PATCH 的覆盖依据。
   *
   * 返回 `null` 表示该项无任何字段差异（不需要 patch）。
   */
  function computeSingleItemPatch(editorItem, deviceItem, leafMap) {
    if (!editorItem) return null;
    const patch = {};

    for (const k of LAN_PATCH_NUMBER_FIELDS) {
      const eRaw = k === "disp" ? editorItem.disp ?? editorItem.type : editorItem[k];
      const dRaw = k === "disp" ? deviceItem?.disp ?? deviceItem?.type : deviceItem?.[k];
      const eVal = toNum(eRaw, 0);
      const dVal = toNum(dRaw, 0);
      if (eVal !== dVal) patch[k] = eVal;
    }

    for (const k of LAN_PATCH_HEX_COLOR_FIELDS) {
      const eVal = normalizeHexColorForLanPatch(editorItem[k]);
      const dVal = normalizeHexColorForLanPatch(deviceItem?.[k]);
      if (eVal !== dVal) patch[k] = eVal;
    }

    const edImg = String(editorItem.image_addr ?? "").trim();
    const devImg = String(deviceItem?.image_addr ?? deviceItem?.img_addr ?? "").trim();
    const edLeaf = edImg.length > 0 && !/^https?:\/\//i.test(edImg) ? basename(edImg) : "";
    const willBundleThisItem = !!(edLeaf && leafMap?.has?.(edLeaf));
    if (willBundleThisItem) {
      patch.bundle_image = edLeaf;
      patch.image_addr = edLeaf;
    } else {
      if (isLanHostedAsset(edImg) && edImg !== devImg) {
        patch.image_addr = edImg;
      } else if (edImg.length === 0 && devImg.length > 0) {
        patch.image_addr = "";
      }
    }

    return Object.keys(patch).length > 0 ? patch : null;
  }

  /**
   * 计算用于 `Device/PatchLocalClockInfo` 的 `ItemPatchList`。
   * 图层变化或顺序不一致时返回 `replaceItems=true`，外层整表替换。
   */
  function computeLanItemPatchList(editorItems, deviceItems, leafMap) {
    if (!Array.isArray(editorItems) || !Array.isArray(deviceItems)) {
      return { patches: [], replaceItems: true };
    }
    if (editorItems.length !== deviceItems.length ||
        editorItems.some((item, index) => item.item_id && deviceItems[index].item_id &&
          item.item_id !== deviceItems[index].item_id)) {
      return { patches: [], replaceItems: true };
    }
    const patches = [];
    for (let i = 0; i < editorItems.length; i++) {
      const patch = computeSingleItemPatch(editorItems[i], deviceItems[i], leafMap);
      if (patch) patches.push({ index: i, patch });
    }
    return { patches, replaceItems: false };
  }

  function buildCreateClockMetadata(clockName) {
    syncItemIdList();
    const name = String(clockName || "").trim();
    return {
      Command: "Device/CreateLocalClock",
      ReturnCode: 0,
      ClockName: name,
      NameCn: name,
      NameEn: name,
      ClockId: 0,
      ...createExternalRequestFields(state.config),
      ...tf.appFields(state.config),
      ItemIdList: visibleItems().map(itemIdListEntryForLan)
    };
  }

  function renderDialBackgroundJpegBlobAtQuality(quality) {
    const w = 800;
    const h = 1280;
    return new Promise((resolve, reject) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d");
      const img = state.backgroundImage;
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, 0, 0, w, h);
      } else {
        ctx.fillStyle = "#141c2b";
        ctx.fillRect(0, 0, w, h);
      }
      c.toBlob((b) => {
        if (b) resolve(b);
        else reject(new Error("JPEG blob failed"));
      }, "image/jpeg", quality);
    });
  }

  function renderDialBackgroundJpegBlob() {
    return renderDialBackgroundJpegBlobAtQuality(0.88);
  }

  /** 固件常见限制约 512000 字节（见 mcp-divoom-lan 文档）；超限时逐步降低 JPEG 质量。 */
  async function renderDialBackgroundJpegBlobForLanUpload() {
    const maxBytes = 512000;
    let quality = 0.88;
    for (let i = 0; i < 12; i++) {
      const blob = await renderDialBackgroundJpegBlobAtQuality(quality);
      if (blob.size <= maxBytes) return blob;
      quality = Math.max(0.32, quality * 0.86);
    }
    return renderDialBackgroundJpegBlobAtQuality(0.3);
  }

  /** 整表 PATCH 时收集编辑器持有的本地元素图，设备托管的引用由 PATCH 合并逻辑保留。 */
  function collectLanBundlableDispAssetLeaves() {
    const byLeaf = new Map();
    for (const item of visibleItems()) {
      const addr = String(item?.image_addr || "").trim();
      if (!addr) continue;
      if (/^https?:\/\//i.test(addr)) continue;
      const leaf = basename(addr);
      if (!leaf) continue;
      if (/^clock_bg\.(jpe?g|webp)$/i.test(leaf)) continue;
      const asset = getLocalDispAsset(item);
      if (!asset?.objectUrl || asset.fromCloud) continue;
      if (!byLeaf.has(leaf)) byLeaf.set(leaf, asset);
    }
    return byLeaf;
  }

  /**
   * PATCH 语义专用的元素图叶子收集器。与 CREATE 不同的是：设备此时已托管该 dial 的全部既有资源
   * （模板预载的 `.bin`/`.gif` 已经被设备分配 image_id，URL 也已落 cloud），所以**只对用户在编辑器里
   * 显式新选的资源**（`asset.fromLocalPick === true`）触发 tar.gz 上传；模板预载（`fromLocalPick=false`）
   * 跳过——避免无意义地把同一文件再传一遍并改写设备 img_addr 的 cloud URL。
   */
  function collectLanUserPickedDispAssetLeaves() {
    const byLeaf = new Map();
    for (const item of visibleItems()) {
      const addr = String(item?.image_addr || "").trim();
      if (!addr) continue;
      if (/^https?:\/\//i.test(addr)) continue;
      const leaf = basename(addr);
      if (!leaf) continue;
      if (/^clock_bg\.(jpe?g|webp)$/i.test(leaf)) continue;
      const asset = getLocalDispAsset(item);
      if (!asset?.objectUrl) continue;
      if (asset.fromLocalPick !== true) continue;
      if (!byLeaf.has(leaf)) byLeaf.set(leaf, asset);
    }
    return byLeaf;
  }

  function writeTarNumericField(header, offset, length, value) {
    const n = BigInt(Math.floor(Number(value)));
    let tmp = `${n.toString(8)}\0`;
    tmp = tmp.padStart(Number(length), "0");
    const te = new TextEncoder();
    const b = te.encode(tmp.slice(-length));
    header.fill(0, offset, offset + length);
    header.set(b.slice(-length), offset + length - b.length);
  }

  function buildTarArchiveBytes(files) {
    const te = new TextEncoder();
    const chunks = [];
    for (const { name, data } of files) {
      const hdr = new Uint8Array(512);
      hdr.fill(0);
      hdr.set(te.encode(String(name).slice(0, 100)), 0);
      writeTarNumericField(hdr, 100, 8, 0o644);
      writeTarNumericField(hdr, 108, 8, 0);
      writeTarNumericField(hdr, 116, 8, 0);
      writeTarNumericField(hdr, 124, 12, data.length);
      writeTarNumericField(hdr, 136, 12, Math.floor(Date.now() / 1000));
      hdr[156] = 48;
      hdr.set(te.encode("ustar"), 257);
      hdr[262] = 0;
      hdr.set(te.encode("00"), 263);
      hdr.fill(0x20, 148, 156);
      let sum = 0;
      for (let i = 0; i < 512; i++) sum += hdr[i];
      const chStr = `${sum.toString(8)}\0 `;
      hdr.set(te.encode(chStr.padStart(8)).slice(0, 8), 148);

      chunks.push(hdr, data);
      const pad = (512 - (data.length % 512)) % 512;
      if (pad) chunks.push(new Uint8Array(pad));
    }
    chunks.push(new Uint8Array(512), new Uint8Array(512));
    let total = 0;
    for (const c of chunks) total += c.length;
    const out = new Uint8Array(total);
    let o = 0;
    for (const c of chunks) {
      out.set(c, o);
      o += c.length;
    }
    return out;
  }

  /**
   * 设备 `wf_validate_bundle_slot_image_file` 接受的元素图魔数：
   * - JPEG：`FF D8`
   * - WEBP：`RIFF....WEBP`
   * - PNG：`89 50 4E 47 0D 0A 1A 0A`（仅元素槽位允许，背景图仍只接受 JPEG/WEBP）
   */
  function isBundleSlotSupportedBytes(u8) {
    if (!u8 || u8.length < 12) return false;
    if (u8[0] === 0xff && u8[1] === 0xd8) return true;
    if (
      u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46 &&
      u8[8] === 0x57 && u8[9] === 0x45 && u8[10] === 0x42 && u8[11] === 0x50
    ) {
      return true;
    }
    if (
      u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4e && u8[3] === 0x47 &&
      u8[4] === 0x0d && u8[5] === 0x0a && u8[6] === 0x1a && u8[7] === 0x0a
    ) {
      return true;
    }
    return false;
  }

  /**
   * 兜底：当字节流既不是 JPEG/WEBP 也不是 PNG（例如 BMP、TIFF、ICO 等）时，转码到 JPEG。
   * 透明像素以黑色填充背景（动画 GIF 会丢失帧，仅保留首帧）。
   */
  async function encodeBytesToJpegForBundle(srcBytes, mimeHint) {
    const type = (mimeHint && mimeHint.startsWith("image/")) ? mimeHint : "image/png";
    const blob = new Blob([srcBytes], { type });
    const url = URL.createObjectURL(blob);
    try {
      const img = await loadImageByObjectUrl(url);
      const w = Math.max(1, img.naturalWidth || img.width || 1);
      const h = Math.max(1, img.naturalHeight || img.height || 1);
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const out = await new Promise((resolve, reject) => {
        c.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/jpeg", 0.9);
      });
      const buf = await out.arrayBuffer();
      return new Uint8Array(buf);
    } finally {
      try { URL.revokeObjectURL(url); } catch { /* ignore */ }
    }
  }

  /**
   * 让 `clock_bg.tar.gz` 内每张元素图都被设备接受。固件 `wf_validate_bundle_slot_image_file`
   * 元素槽位允许 JPEG/WEBP/PNG（背景图另有 dial-bg 校验函数限定为 JPEG/WEBP）。
   * - JPEG/WEBP/PNG：原字节直通，保留原叶子名（与 ItemList.image_addr 对齐）。
   * - 其它格式（如 BMP/TIFF/ICO/GIF 等）才走 canvas 转码到 JPEG 兜底。
   */
  async function ensureBundleSlotBytesAreSupported(srcBytes, mimeType, leaf) {
    if (isBundleSlotSupportedBytes(srcBytes)) return srcBytes;
    const transcoded = await encodeBytesToJpegForBundle(srcBytes, mimeType);
    if (isLanVerboseDebug()) {
      fontStore.log(
        `[LAN bundle] transcoded ${leaf} → JPEG (was ${mimeType || "?"}, ${srcBytes.length}B → ${transcoded.length}B)`
      );
    }
    return transcoded;
  }

  async function gzipUint8Array(u8) {
    if (typeof CompressionStream === "undefined") {
      throw new Error(t("lan.err.bundleCompressionUnsupported"));
    }
    const blob = new Blob([u8]);
    const cs = new CompressionStream("gzip");
    return new Response(blob.stream().pipeThrough(cs)).blob();
  }

  class LanAssetCheckError extends Error {
    constructor(issues) {
      const rows = [...issues].sort((a, b) => (a.index ?? Number.MAX_SAFE_INTEGER) - (b.index ?? Number.MAX_SAFE_INTEGER))
        .map(({ index, name, reason }) => {
          const location = index === -1
            ? t("ui.sec.background")
            : index == null ? "" : `#${index} ${dispComment(visibleItems()[index]?.disp)}`;
          const file = t("lan.assets.fileIssue", { name, reason });
          return location ? `${location} · ${file}` : file;
        });
      const heading = t("lan.assets.incomplete", { watchface: getClockDisplayName(state.config), count: issues.length });
      super([heading, rows.join("\n"), t("lan.assets.fixHint")].join("\n\n"));
    }
  }

  async function readLanBundleElement(leaf, asset) {
    let response, raw;
    try {
      response = await fetch(asset.objectUrl || asset.sourceUrl, { signal: AbortSignal.timeout(15000) });
      if (response.ok) raw = new Uint8Array(await response.arrayBuffer());
    } catch (error) {
      throw new Error(t(asset.objectUrl ? "lan.assets.localMissing" : "lan.assets.downloadFailed"), { cause: error });
    }
    if (!response.ok) {
      const key = asset.objectUrl ? "lan.assets.localMissing"
        : (response.status === 404 || response.status === 410) ? "lan.assets.remoteMissing" : "lan.assets.httpError";
      throw new Error(t(key, { status: response.status }));
    }
    try {
      if (!raw.length) throw new Error("Empty image");
      const mimeType = asset.mimeType || response.headers.get("content-type") || "";
      const data = await ensureBundleSlotBytesAreSupported(raw, mimeType, leaf);
      return { name: leaf, data };
    } catch (error) {
      throw new Error(t("lan.assets.badImage"), { cause: error });
    }
  }

  async function checkLanBundleElements(leafMap, knownIssues) {
    const assets = [...leafMap];
    const results = await Promise.allSettled(assets.map(([leaf, asset]) => readLanBundleElement(leaf, asset)));
    const issues = [...knownIssues];
    const files = [];
    results.forEach((result, i) => {
      if (result.status === "fulfilled") {
        files.push(result.value);
        return;
      }
      const [leaf, asset] = assets[i];
      const indexes = asset.indexes ?? visibleItems().flatMap((item, index) =>
        basename(item.image_addr) === leaf ? [index] : []);
      const issue = { name: asset.name || leaf, reason: errorToText(result.reason) };
      if (indexes.length) indexes.forEach((index) => issues.push({ ...issue, index }));
      else issues.push(issue);
    });
    if (issues.length) throw new LanAssetCheckError(issues);
    return files;
  }

  /**
   * 设备 `/create_local_clock`、`/patch_local_clock` multipart 第二段约定（与固件侧一致）：
   * - `DialAssets: "image"`：单文件 `clock_bg.jpg`（画布 JPEG；无用户底图时为占位纯色画布）。
   * - `DialAssets: "bundle"`：`clock_bg.tar.gz`，内含 `clock_bg.jpg` + `ItemList.image_addr` 需上传的叶子（USTAR + gzip）。
   * - CREATE 提供全部新表盘元素图；PATCH 由调用方提供需要替换的元素图。
   */
  function logLanMultipartScenario(tag, dialPack, leafMap) {
    if (!isLanVerboseDebug()) return;
    const leaves = leafMap && leafMap.size ? [...leafMap.keys()].join(",") : "";
    const hasUserBg = !!(state.backgroundImage && state.backgroundImage.complete && state.backgroundImage.naturalWidth > 0);
    let caseLabel = "1_dial_only";
    if (leafMap?.size) caseLabel = hasUserBg ? "3_dial_and_element_images" : "2_elements_only_placeholder_dial";
    const line =
      `[LAN multipart debug:${tag}] case=${caseLabel} DialAssets=${dialPack.dialAssets} file=${dialPack.multipartFilename}` +
      ` bytes=${dialPack.blob?.size ?? 0} userBg=${hasUserBg} bundleLeaves=${leaves || "-"}`;
    try {
      console.info(line, { leafMap: leaves ? leaves.split(",") : [], dialPack });
    } catch {
      /* ignore */
    }
    try {
      fontStore.log(line);
    } catch {
      /* ignore */
    }
  }

  function logLanMultipartMetadata(tag, meta) {
    if (!isLanVerboseDebug()) return;
    const sample = (meta.ItemList || []).map((it, i) => `${i}:${String(it.image_addr || "").slice(0, 72)}`);
    try {
      console.info(`[LAN JSON debug:${tag}]`, {
        Command: meta.Command,
        DialAssets: meta.DialAssets,
        itemCount: meta.ItemList?.length,
        imageAddrSample: sample
      });
    } catch {
      /* ignore */
    }
    try {
      fontStore.log(
        `[LAN JSON debug:${tag}] Command=${meta.Command} DialAssets=${meta.DialAssets} items=${meta.ItemList?.length ?? 0}`
      );
    } catch {
      /* ignore */
    }
  }

  async function loadCurrentAppPreview(view) {
    const data = await divoomStoreJson("Device/GetClockInfoV3", {
      DeviceId: view.deviceId, ClockId: view.clockId, ParentItemId: 0, ParentClockId: 0
    });
    if (Number(data.ClockId) !== view.clockId) throw new Error("Clock mismatch");
    const path = data.AppImageUrl;
    if (!path || path === data.DeviceImageUrl || path === data.DevicePreviewImageUrl) return null;
    if (!isServerWatchfaceAsset(path)) throw new Error("Invalid app preview address");
    const url = resolveCdnFetchUrl(path, { origin: location.origin, useProxy: shouldUseLanProxyTunnel() });
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error("App preview download failed");
    return res.blob();
  }

  async function renderLanPreviewFromWatchface(file) {
    let custom = null;
    if (file) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const mime = inferImageMimeFromBuffer(bytes);
      const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
      try {
        custom = await customAppPreview(await loadImageByObjectUrl(url), bytes, mime);
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    const snapshot = document.createElement("canvas");
    snapshot.width = state.width;
    snapshot.height = state.height;
    renderWatchface({ selection: false });
    try {
      snapshot.getContext("2d").drawImage(dom.canvas, 0, 0);
    } finally {
      renderWatchface();
    }
    return clockPreviews(snapshot, custom);
  }

  async function resolveLanMultipartDialSecondPart(leafMap, { includeBackground = true, preview = null, knownIssues = [] } = {}) {
    const elements = await checkLanBundleElements(leafMap, knownIssues);
    if (!elements.length && !preview) {
      const blob = await renderDialBackgroundJpegBlobForLanUpload();
      const pack = {
        dialAssets: "image",
        blob,
        multipartFilename: LAN_MULTIPART_DIAL_FILENAME
      };
      logLanMultipartScenario("multipart", pack, leafMap);
      return pack;
    }
    const files = preview ? [...preview] : [];
    if (includeBackground) {
      const clockBlob = await renderDialBackgroundJpegBlobForLanUpload();
      files.push({ name: "clock_bg.jpg", data: new Uint8Array(await clockBlob.arrayBuffer()) });
    }
    files.push(...elements);
    const tarBytes = buildTarArchiveBytes(files);
    const gzBlob = await gzipUint8Array(tarBytes);
    if (isLanVerboseDebug()) {
      fontStore.log(
        t("lan.log.bundleMultipart", {
          leaves: leafMap.size,
          tarBytes: tarBytes.length,
          gzBytes: gzBlob.size
        })
      );
    }
    const pack = {
      dialAssets: "bundle",
      blob: gzBlob,
      multipartFilename: LAN_MULTIPART_BUNDLE_FILENAME
    };
    logLanMultipartScenario("multipart", pack, leafMap);
    return pack;
  }

  /** CREATE 固件会把每个非空 image_addr 当作 tar 内文件名，含已有设计的 CDN 地址。 */
  function prepareLanCreateAssets() {
    const leafMap = new Map();
    const leafByUrl = new Map();
    const cdnOptions = { useProxy: shouldUseLanProxyTunnel(), origin: location.origin };
    const knownIssues = [];
    const backgroundAddress = state.config.DeviceImageUrl;
    if (isLanHostedAsset(backgroundAddress) && !state.backgroundImage?.naturalWidth) {
      knownIssues.push({ index: -1, name: basename(backgroundAddress), reason: t("lan.assets.localMissing") });
    }
    const items = visibleItems().map((sourceItem, index) => {
      const { bundle_image, ...item } = sourceItem;
      const address = String(item.image_addr || bundle_image || "").trim();
      if (!address) return item;
      const asset = getLocalDispAsset(sourceItem);
      const sourceUrl = isLanHostedAsset(address) ? resolveCdnFetchUrl(address, cdnOptions) : "";
      const url = asset?.objectUrl || sourceUrl;
      const name = asset?.name || basename(address.split(/[?#]/, 1)[0]) || address;
      if (!url) {
        knownIssues.push({ index, name, reason: t("lan.assets.localMissing") });
        return item;
      }

      let leaf = leafByUrl.get(url);
      if (!leaf) {
        const extension = name.match(/\.(?:jpe?g|png|webp)$/i)?.[0] || ".bin";
        leaf = `element_${index + 1}${extension.toLowerCase()}`;
        leafByUrl.set(url, leaf);
        leafMap.set(leaf, { name, objectUrl: asset?.objectUrl, sourceUrl, mimeType: asset?.mimeType, indexes: [] });
      }
      leafMap.get(leaf).indexes.push(index);
      return { ...item, image_addr: leaf };
    });
    return { items, leafMap, knownIssues };
  }

  function assertNonEmptyDialImageBlob(blob) {
    if (!blob || blob.size < 256) {
      throw new Error(t("lan.err.invalidDialImage"));
    }
  }

  /** Divoom Frame 等设备在 LAN 上常对 `/create_local_clock` 直接返回此笼统错误（实测 multipart 与 patch 无关）。 */
  function isLikelyCreateLocalClockLanRejection(msg) {
    const s = String(msg || "");
    return /missing JSON part|missing file part|invalid image\/bundle|filename in multipart|size mismatch|empty ItemList stage/i.test(
      s
    );
  }

  function formatLanCreateFailureAlert(msg) {
    const raw = String(msg || "").trim();
    if (!raw) return t("lan.err.returnCode", { code: "?" });
    if (/^bundle element file missing$/i.test(raw)) return t("lan.assets.deviceMissing");
    if (isLikelyCreateLocalClockLanRejection(raw)) return t("lan.err.createLikelyUnsupported", { message: raw });
    return raw;
  }

  function resolveLanClockItemList(data) {
    if (!data || typeof data !== "object") return [];
    if (Array.isArray(data.ItemList)) return data.ItemList;
    if (Array.isArray(data.ReturnData?.ItemList)) return data.ReturnData.ItemList;
    if (Array.isArray(data.ReturnData?.DeviceClock?.ItemList)) return data.ReturnData.DeviceClock.ItemList;
    return [];
  }

  let lanDebugHistory = [];

  function isLanVerboseDebug() {
    try {
      if (localStorage.getItem(LAN_DEBUG_STORAGE_VERBOSE) === "1") return true;
    } catch {
      /* ignore */
    }
    return typeof location !== "undefined" && /[?&]lanDebug=1(?:&|$)/.test(location.search);
  }

  function pushLanDebugEntry(entry) {
    lanDebugHistory.push(entry);
    if (lanDebugHistory.length > LAN_DEBUG_HISTORY_MAX) lanDebugHistory.shift();
    try {
      window.__DIVOOM_LAN_DEBUG__ = {
        exportedAt: new Date().toISOString(),
        build: APP_BUILD_TAG,
        history: lanDebugHistory.slice()
      };
    } catch {
      /* ignore */
    }
  }

  /** 失败时自动排查：控制台 + 底部日志；剪贴板在仍处用户手势链内时尽量写入最近一条 JSON（无需再手点「LAN 诊断」）。 */
  function logLanAutoDebug(entry, tag) {
    const label = String(tag || "fail");
    try {
      console.warn(`[Divoom LAN auto-debug:${label}]`, entry);
    } catch {
      /* ignore */
    }
    try {
      const tail =
        (entry.ReturnMessage != null ? ` | ${String(entry.ReturnMessage).slice(0, 280)}` : "") +
        (entry.networkError ? ` | ${entry.networkError}` : "");
      fontStore.log(
        `[LAN auto:${label}] ${entry.pathSuffix} ${entry.command} | JSON ${entry.jsonUtf8Bytes}B img ${entry.imageBytes}B` +
          (entry.httpStatus != null ? ` | HTTP ${entry.httpStatus}` : "") +
          (entry.ReturnCode != null ? ` | RC ${entry.ReturnCode}` : "") +
          tail
      );
    } catch {
      /* ignore */
    }
    const clip = JSON.stringify({ autoDebugTag: label, ...entry }, null, 2);
    void writeLanDiagnosticsText(clip).catch((error) => {
      console.warn("[Divoom LAN auto-debug] Clipboard write failed", error);
    });
  }

  function buildLanDiagnosticsText() {
    const lines = [
      "=== Divoom watchface editor — LAN diagnostics ===",
      `build: ${APP_BUILD_TAG}`,
      `page: ${typeof location !== "undefined" ? location.href : ""}`,
      `verbose: ${isLanVerboseDebug() ? "on" : `off (set localStorage '${LAN_DEBUG_STORAGE_VERBOSE}'='1' or add ?lanDebug=1, reload)`}`,
      `editor ClockId: ${toNum(state.config?.ClockId, 0)} | ItemList len: ${state.config?.ItemList?.length ?? 0}`,
      `LAN device select value: ${dom.selectLanDevice?.value || ""}`,
      `records: ${lanDebugHistory.length}`,
      ""
    ];
    for (let i = 0; i < lanDebugHistory.length; i++) {
      lines.push(`--- record ${i + 1} @ ${lanDebugHistory[i].ts} ---`);
      lines.push(JSON.stringify(lanDebugHistory[i], null, 2));
      lines.push("");
    }
    return lines.join("\n");
  }

  async function writeLanDiagnosticsText(text) {
    if (window.desktopClipboard) return window.desktopClipboard.writeText(text);
    return navigator.clipboard.writeText(text);
  }

  async function copyLanDiagnosticsToClipboard() {
    const text = buildLanDiagnosticsText();
    try {
      await writeLanDiagnosticsText(text);
      fontStore.log(t("lan.debug.copiedLog"));
      alert(t("lan.debug.copied"));
    } catch (error) {
      console.warn("[Divoom LAN diagnostics] Clipboard write failed", error, "\n", text);
      fontStore.log(t("lan.debug.copyFailedLog"));
      alert(t("lan.debug.copyFailed"));
    }
  }

  const LAN_MULTIPART_ENDPOINT = Object.freeze({
    create: "/create_local_clock",
    patch: "/patch_local_clock"
  });

  const LAN_MULTIPART_COMMAND_BY_PATH = Object.freeze({
    [LAN_MULTIPART_ENDPOINT.create]: "Device/CreateLocalClock",
    [LAN_MULTIPART_ENDPOINT.patch]: "Device/PatchLocalClockInfo"
  });

  /**
   * 严格按设备固件 `divoom_http_server_create_local_clock_handler` /
   * `divoom_http_server_patch_local_clock_handler` 解析顺序构造（z:/.../divoom_app/src/app/divoom_http_server.c）：
   *
   *  1. **首段必须是 JSON**：`upload_do_first_data` 找 `\r` 取 boundary 行 → 找 `\r\n\r\n` →
   *     找 `{` → 找下个 boundary → 倒退到 `}` 抠出 JSON。
   *  2. **次段是文件**，header 必须含 `filename="…"` 与 `Content-Length: N`：`upload_get_file_info`
   *     用 `filename` 落到 `/userdata/app_pic/<file_name>`；`Content-Length` 决定 `cur_file_size`，
   *     COMPLETE 时校验 `file_len == cur_file_size`，否则 `missing file part / size mismatch`。
   *  3. boundary 在 `Content-Type` 中**不加引号**。
   *
   * 字节布局：jsonPart + meta + CRLF + filePart + image + closingBoundary。
   */
  const LAN_MULTIPART_BOUNDARY_MCP = Object.freeze({
    [LAN_MULTIPART_ENDPOINT.create]: "----DivoomMcpCreateClockBoundary7YA4YWxkTrZu0gW",
    [LAN_MULTIPART_ENDPOINT.patch]: "----DivoomMcpPatchClockBoundary7YA4YWxkTrZu0gW"
  });

  async function buildLanMultipartWireForDevice(jsonStr, imageBlob, pathSuffix, dialFileName) {
    assertNonEmptyDialImageBlob(imageBlob);
    const boundary = LAN_MULTIPART_BOUNDARY_MCP[pathSuffix];
    if (!boundary) {
      throw new Error(t("lan.err.multipartUnknownPath", { path: String(pathSuffix) }));
    }
    const enc = new TextEncoder();
    const metaJson = enc.encode(jsonStr);
    const img = new Uint8Array(await imageBlob.arrayBuffer());
    if (img.length !== imageBlob.size) {
      throw new Error(t("lan.err.invalidDialImage"));
    }
    const crlf = "\r\n";
    const filePartName = String(Date.now()).replace(/"/g, "");
    const safeFn = String(dialFileName || LAN_MULTIPART_DIAL_FILENAME).replace(/"/g, "");
    const headJson =
      `--${boundary}${crlf}` +
      `Content-Disposition: form-data; name="json"; filename="cmd.json"${crlf}` +
      `Content-Type: application/json${crlf}` +
      `Content-Length: ${metaJson.length}${crlf}` +
      crlf;
    const headFile =
      `--${boundary}${crlf}` +
      `Content-Disposition: form-data; name="${filePartName}"; filename="${safeFn}"${crlf}` +
      `Content-Type: application/octet-stream${crlf}` +
      `Content-Length: ${img.length}${crlf}` +
      crlf;
    const tail = `${crlf}--${boundary}--${crlf}`;
    const hJson = enc.encode(headJson);
    const hFile = enc.encode(headFile);
    const mid = enc.encode(crlf);
    const tailb = enc.encode(tail);
    const totalLen = hJson.length + metaJson.length + mid.length + hFile.length + img.length + tailb.length;
    const out = new Uint8Array(totalLen);
    let o = 0;
    out.set(hJson, o);
    o += hJson.length;
    out.set(metaJson, o);
    o += metaJson.length;
    out.set(mid, o);
    o += mid.length;
    out.set(hFile, o);
    o += hFile.length;
    out.set(img, o);
    o += img.length;
    out.set(tailb, o);
    return {
      bytes: out,
      contentType: `multipart/form-data; boundary=${boundary}`,
      filePartName,
      contentLength: totalLen
    };
  }

  async function postLanMultipartToDevice(
    pathSuffix,
    metadata,
    imageBlob,
    dialFileName = LAN_MULTIPART_DIAL_FILENAME
  ) {
    const expectedCommand = LAN_MULTIPART_COMMAND_BY_PATH[pathSuffix];
    if (!expectedCommand) {
      throw new Error(t("lan.err.multipartUnknownPath", { path: String(pathSuffix) }));
    }
    if (!metadata || metadata.Command !== expectedCommand) {
      throw new Error(
        t("lan.err.multipartCommandMismatch", {
          path: pathSuffix,
          expected: expectedCommand,
          actual: metadata?.Command != null ? String(metadata.Command) : "(none)"
        })
      );
    }
    const url = resolveDivoomUrl(pathSuffix);
    const jsonStr = JSON.stringify(metadata);
    const enc = new TextEncoder();
    const entry = {
      ts: new Date().toISOString(),
      phase: "multipart",
      pathSuffix,
      fetchUrl: url,
      pageHref: typeof location !== "undefined" ? location.href : "",
      viteDev: Boolean(import.meta.env?.DEV),
      useProxyTunnel: shouldUseLanProxyTunnel(),
      lanTargetBase: getLanTargetBase() || "",
      editorClockId: toNum(state.config?.ClockId, 0),
      command: metadata.Command,
      dialAssets: metadata.DialAssets,
      clockName: metadata.ClockName,
      payloadClockId: metadata.ClockId,
      useCurrentDisplayClock: metadata.UseCurrentDisplayClock === true,
      itemListLen: Array.isArray(metadata.ItemList) ? metadata.ItemList.length : 0,
      itemIdListLen: Array.isArray(metadata.ItemIdList) ? metadata.ItemIdList.length : 0,
      itemIdListHead: Array.isArray(metadata.ItemIdList) ? metadata.ItemIdList.slice(0, 48) : [],
      jsonUtf8Bytes: enc.encode(jsonStr).length,
      imageFileName: dialFileName,
      imageBytes: imageBlob?.size ?? 0,
      imageMime: imageBlob?.type || "",
      multipartWireNote: "Frame LAN multipart: part1 JSON(name=json,filename=cmd.json) + part2 file(name=ts,filename=...) both with Content-Length"
    };
    fontStore.log(t("lan.log.multipart", { path: pathSuffix, command: metadata.Command }));
    if (isLanVerboseDebug()) {
      fontStore.log(
        `[LAN verbose] ${pathSuffix} JSON ${entry.jsonUtf8Bytes} B | image ${entry.imageBytes} B\n${jsonStr.slice(0, Math.min(600, jsonStr.length))}${jsonStr.length > 600 ? "…" : ""}`
      );
    }
    const { bytes: multipartBytes, contentType: multipartCt, filePartName, contentLength: multipartContentLength } =
      await buildLanMultipartWireForDevice(jsonStr, imageBlob, pathSuffix, dialFileName);
    entry.multipartTotalBytes = multipartBytes.length;
    entry.multipartContentLength = multipartContentLength;
    entry.multipartBoundary =
      multipartCt.match(/\bboundary="([^"]+)"/i)?.[1] ??
      multipartCt.match(/\bboundary=([^;\s]+)/i)?.[1]?.replace(/^"+|"+$/g, "") ??
      "";
    entry.multipartFilePartName = filePartName;
    let res;
    let text = "";
    try {
      res = await fetch(
        url,
        buildLanFetchOptions({
          method: "POST",
          headers: {
            "Content-Type": multipartCt,
            "Content-Length": String(multipartContentLength)
          },
          body: multipartBytes
        })
      );
      text = await res.text();
    } catch (e) {
      entry.networkError = errorToText(e);
      pushLanDebugEntry(entry);
      logLanAutoDebug(entry, "network");
      throw new Error(t("lan.err.network", { message: entry.networkError }));
    }
    entry.httpStatus = res.status;
    entry.responseBytes = text.length;
    entry.responseHead = text.slice(0, 1500);
    let data = null;
    try {
      data = JSON.parse(text);
    } catch (pe) {
      entry.responseJsonError = errorToText(pe);
    }
    if (data && typeof data === "object") {
      entry.deviceEchoCommand = data.Command;
      entry.ReturnCode = data.ReturnCode;
      entry.ReturnMessage = data.ReturnMessage;
      entry.DeviceType = data.DeviceType;
    }
    pushLanDebugEntry(entry);
    if (isLanVerboseDebug()) {
      fontStore.log(
        `[LAN verbose] HTTP ${res.status} | echo.Command=${entry.deviceEchoCommand ?? "?"} ReturnCode=${entry.ReturnCode ?? "?"}`
      );
    }
    if (!res.ok) {
      logLanAutoDebug(entry, "http");
      throw new Error(t("lan.err.http", { status: res.status, text: text.slice(0, 240) }));
    }
    if (data && data.ReturnCode !== undefined && Number(data.ReturnCode) !== 0) {
      logLanAutoDebug(entry, "device");
      throw new Error(String(data.ReturnMessage || t("lan.err.returnCode", { code: data.ReturnCode })));
    }
    return data;
  }

  async function divoomCreateMultipart(metadata, imageBlob, dialFileName = LAN_MULTIPART_DIAL_FILENAME) {
    return postLanMultipartToDevice(LAN_MULTIPART_ENDPOINT.create, metadata, imageBlob, dialFileName);
  }

  async function divoomPatchLocalClockMultipart(metadata, imageBlob, dialFileName = LAN_MULTIPART_DIAL_FILENAME) {
    return postLanMultipartToDevice(LAN_MULTIPART_ENDPOINT.patch, metadata, imageBlob, dialFileName);
  }

  function extractLanResponseClockId(data) {
    if (!data || typeof data !== "object") return NaN;
    const tryNum = (v) => {
      const n = toNum(v, NaN);
      return Number.isFinite(n) && n > 0 ? n : NaN;
    };
    const immediate = [
      tryNum(data.ClockId),
      tryNum(data.clockId),
      tryNum(data.ClockID),
      tryNum(data.ReturnData?.ClockId),
      tryNum(data.ReturnData?.clockId),
      tryNum(data.returnData?.ClockId),
      tryNum(data.DeviceClock?.ClockId),
      tryNum(data.data?.ClockId)
    ].find(Number.isFinite);
    if (Number.isFinite(immediate)) return immediate;
    const nestedLists = [
      data.ClockIdList,
      data.ClockIds,
      data.ClockIDs,
      data.ReturnData?.ClockIdList,
      data.DeviceClockList
    ];
    for (const lst of nestedLists) {
      if (!Array.isArray(lst) || !lst.length) continue;
      const last = lst[lst.length - 1];
      const n = typeof last === "object" && last !== null ? tryNum(last.ClockId) : tryNum(last);
      if (Number.isFinite(n)) return n;
    }
    return NaN;
  }

  function resolveLanDeviceCreateClockName() {
    let nm = String(getClockDisplayName(state.config) || "").trim();
    if (nm) return nm;
    if (activeLocalWatchfaceId) {
      const rec = getWatchface(activeLocalWatchfaceId);
      nm = String(rec?.name || "").trim();
      if (nm) return nm;
    }
    return "";
  }

  function syncLanClockBinding() {
    if (sidebarBrowseMode === "template") return;
    const deviceId = resolveSelectedLanDeviceId();
    const clockId = deviceClockId(activeDeviceClockIds, deviceId);
    if (state.config.ClockId === clockId) return;
    state.config.ClockId = clockId;
    refreshToolbarClockIdUi();
  }

  function currentLanReviewRevision() {
    return lanReviewRevision?.deviceId === resolveSelectedLanDeviceId() &&
      lanReviewRevision.clockId === toNum(state.config.ClockId, 0) &&
      lanReviewRevision.localId === activeLocalWatchfaceId
      ? lanReviewRevision : null;
  }

  function refreshSubmissionOptions() {
    if (!lanSubmission) return;
    const { checking, preparing, support, mode, supportsPreview } = lanSubmission;
    const requiresMessage = mode === "review" || (support && dom.lanSharePublic.checked);
    dom.lanSharePreviewField.hidden = !supportsPreview;
    dom.lanPreviewResetField.hidden = !supportsPreview || !lanSubmission.hasCloudPreview;
    dom.lanPreviewReset.disabled = preparing || Boolean(dom.lanSharePreview.files?.length);
    dom.lanSharePreview.disabled = preparing || dom.lanPreviewReset.checked;
    setNodeText(dom.lanSharePreviewNote, t(!lanSubmission.hasCloudPreview || dom.lanPreviewReset.checked ? "lan.share.previewAuto" : "lan.share.previewKeep"));
    dom.lanSharePublic.disabled = checking || preparing || !support;
    dom.lanShareMessageField.hidden = !requiresMessage;
    dom.lanShareMessage.setAttribute("aria-required", String(requiresMessage));
    if (!requiresMessage) dom.lanShareMessage.removeAttribute("aria-invalid");
    dom.lanCreateSubmit.disabled = checking || preparing || (mode === "review" && !support);
    setNodeText(dom.lanShareNote, t(checking ? "lan.share.checking"
      : !support ? "lan.share.unsupported"
      : dom.lanSharePublic.checked ? "lan.share.publicNote" : "lan.share.privateNote"));
  }

  async function openLanSubmissionDialog(revision = null) {
    if (lanSubmitBusy || !resolveSelectedLanDeviceId() ||
        (!revision && toNum(state.config.ClockId, 0) > 0)) return;
    if (!dom.lanCreateDialog?.showModal) {
      alert(t("lan.dialog.missing"));
      return;
    }
    const name = resolveLanDeviceCreateClockName();
    if (!name) {
      alert(t("lan.err.emptyName"));
      return;
    }
    const view = {
      mode: revision ? (revision.watchface?.Status > 0 ? "review" : "update") : "create",
      hasCloudPreview: Boolean(revision?.watchface),
      deviceId: resolveSelectedLanDeviceId(),
      clockId: toNum(state.config.ClockId, 0),
      localId: activeLocalWatchfaceId,
      checking: true,
      preparing: false,
      support: false,
      supportsPreview: false
    };
    lanSubmission = view;
    dom.lanSharePublic.checked = revision?.watchface?.Status > 0;
    dom.lanShareMessage.value = "";
    dom.lanSharePreview.value = "";
    dom.lanPreviewReset.checked = false;
    dom.lanShareError.hidden = true;
    dom.lanShareMessage.removeAttribute("aria-invalid");
    setNodeText(dom.lanCreateTitle, t(revision ? "lan.share.resubmitTitle" : "lan.dialog.confirmCreateTitle"));
    setNodeText(dom.lanCreateBody, t(revision ? "lan.share.resubmitBody" : "lan.dialog.confirmCreateBody", { name }));
    setNodeText(dom.lanCreateSubmit, t(revision ? "lan.review.submit" : "lan.dialog.submit"));
    refreshSubmissionOptions();
    dom.lanCreateDialog.showModal();
    try {
      const capabilities = await divoomJson("Device/GetLanCapabilities", {}, AbortSignal.timeout(6000));
      view.support = capabilities?.SupportsClockShare === true;
      view.supportsPreview = capabilities?.SupportsClockPreview === true;
    } catch (error) {
      fontStore.log(errorToText(error));
    } finally {
      view.checking = false;
      if (lanSubmission === view) {
        if (!view.support) dom.lanSharePublic.checked = false;
        refreshSubmissionOptions();
      }
    }
  }

  async function submissionFields(view) {
    const showError = (key, control) => {
      setNodeText(dom.lanShareError, t(key));
      dom.lanShareError.hidden = false;
      control.setAttribute("aria-invalid", "true");
      control.focus();
      return null;
    };
    const share = view.support && dom.lanSharePublic.checked;
    const requiresMessage = view.mode === "review" || share;
    const message = requiresMessage ? dom.lanShareMessage.value.trim() : "";
    if (requiresMessage && !message) {
      const key = view.mode === "review" ? "lan.share.messageRequired" : "lan.share.createMessageRequired";
      return showError(key, dom.lanShareMessage);
    }
    let preview = null;
    if (view.supportsPreview) {
      let file = dom.lanSharePreview.files?.[0];
      if (!file && view.hasCloudPreview && !dom.lanPreviewReset.checked) {
        try {
          file = await loadCurrentAppPreview(view);
        } catch {
          return showError("lan.share.previewReadFailed", dom.lanSharePreview);
        }
      }
      try {
        preview = await renderLanPreviewFromWatchface(file);
      } catch {
        return showError("lan.share.previewInvalid", dom.lanSharePreview);
      }
    }
    if (!view.support) return { fields: {}, preview };
    const fields = { ShareToOthers: share, ClassifyId: share ? USER_CREATIONS_CLASSIFY_ID : 0 };
    if (message) fields.MessageInfo = message;
    const description = String(state.config.DescCn || state.config.DescEn || state.config.Desc || "").trim();
    if (description) fields.Desc = description.slice(0, 500);
    return { fields, preview };
  }

  function acquireLanSubmission() {
    lanSubmitBusy = true;
    refreshLanActionButtons();
    const controls = [dom.mainLayout, dom.selectLanDevice, dom.btnRefreshLanDevices,
      dom.appModeLocal, dom.appModeTemplate];
    const previous = controls.map((control) => control?.inert);
    controls.forEach((control) => { if (control) control.inert = true; });
    return () => {
      controls.forEach((control, index) => { if (control) control.inert = previous[index]; });
      lanSubmitBusy = false;
      refreshLanActionButtons();
    };
  }

  function lanQueueFeedback(response, share = false) {
    if (response?.CloudSyncError) return t("lan.share.syncFailed");
    if (response?.CloudSyncPending === true) {
      return t(share ? "lan.share.queuedPublic" : "lan.share.queuedPrivate");
    }
    return "";
  }

  function renderLanReview(view) {
    const select = dom.lanReviewClock;
    const rows = view.rows;
    const target = rows.find((row) => row.ClockId === view.clockId);
    const description = view.loadingClocks || view.loadingHistory ? t("lan.review.loading")
      : view.error ? t("lan.review.loadFailed", { message: view.error })
      : !rows.length ? t("lan.review.notAvailable")
      : !view.records.length ? t("lan.review.empty") : "";
    select.replaceChildren(...rows.map((row) =>
      new Option(row.Name ? `${row.Name} (${row.ClockId})` : String(row.ClockId), String(row.ClockId))));
    select.value = String(view.clockId || "");
    select.disabled = true;
    dom.lanReviewRefresh.disabled = view.loadingClocks || view.loadingHistory;
    dom.lanReviewEdit.disabled = view.loadingClocks || !target || target.missing || Boolean(view.statusError);
    setNodeText(dom.lanReviewFeedback, [description, view.statusError].filter(Boolean).join(" · "));
    setNodeText(dom.lanReviewStatus, target?.missing ? t("lan.review.statusNotListed")
      : target ? t(`lan.review.status.${clockReviewStatusKey(target.Status)}`) : "—");
    dom.lanReviewRecords.replaceChildren(...view.records.map((record) => {
      const row = document.createElement("li");
      const actor = document.createElement("strong");
      actor.textContent = t(record.isUser === 0 ? "lan.review.actorAdmin"
        : record.isUser === 1 ? "lan.review.actorUser" : "lan.review.actorUnknown");
      row.append(actor);
      const time = new Date(record.time);
      if (record.time && !Number.isNaN(time.getTime())) {
        const date = document.createElement("time");
        date.dateTime = time.toISOString();
        date.textContent = time.toLocaleString(getLocaleCode());
        row.append(date);
      }
      if (record.text) {
        const message = document.createElement("p");
        message.textContent = record.text;
        row.append(message);
      }
      return row;
    }));
  }

  async function loadLanReviewMessages(view, clockId) {
    view.clockId = clockId;
    view.records = [];
    view.error = "";
    const request = {};
    view.historyRequest = request;
    if (!clockId || clockId !== deviceClockId(activeDeviceClockIds, view.deviceId)) {
      view.loadingHistory = false;
      renderLanReview(view);
      return;
    }
    view.loadingHistory = true;
    renderLanReview(view);
    try {
      const result = await divoomStoreJson("Channel/GetUserClockReview", { DeviceId: view.deviceId, ClockId: clockId });
      if (lanReviewView !== view || view.historyRequest !== request) return;
      const records = reviewMessages(result);
      if (!records) throw new Error(t("lan.review.invalidResponse"));
      view.records = records;
    } catch (error) {
      if (lanReviewView !== view || view.historyRequest !== request) return;
      view.error = errorToText(error);
    } finally {
      if (lanReviewView === view && view.historyRequest === request) {
        view.loadingHistory = false;
        renderLanReview(view);
      }
    }
  }

  async function syncSelectedDeviceDesigns() {
    const generation = ++designSyncGeneration;
    const device = resolveSelectedLanDeviceId();
    const current = () => generation === designSyncGeneration && device === resolveSelectedLanDeviceId();
    designSyncHint = device ? "localWatch.syncing" : "";
    refreshLocalWatchfaceListUi();
    if (!device) return;
    let incomplete = false;
    try {
      const read = payload => divoomJson("Device/GetLocalClockInfo", payload, AbortSignal.timeout(3000))
        .catch(() => null);
      const [cloud, slot, active] = await Promise.all([
        fetchLanReviewClocks(device).catch(() => { incomplete = true; return []; }),
        read({ ClockId: 60000 }), read({ UseCurrentDisplayClock: true })
      ]);
      if (!current()) return;
      const clocks = new Map(cloud.map(row => [row.ClockId, row]));
      const local = new Map();
      for (const row of [slot, active]) {
        const id = Number(row?.ClockId);
        if ((id === 60000 || isReviewClockId(id)) && Array.isArray(row.ItemList)) {
          local.set(id, row);
          if (!clocks.has(id)) clocks.set(id, row);
        }
      }
      const records = [];
      for (const [id, row] of clocks) {
        let detail = local.get(id);
        if (!detail && (slot || active)) detail = await read({ ClockId: id });
        if (!current()) return;
        if (Number(detail?.ClockId) !== id || !Array.isArray(detail?.ItemList)) detail = null;
        const items = detail?.ItemList ?? row.ItemList;
        if (!Array.isArray(items)) { incomplete = true; continue; }
        const name = row.Name || detail?.NameCn || detail?.NameEn || String(id);
        const request = readExternalRequest(detail?.RequestUrlAddr !== undefined ? detail : row);
        records.push({
          id: newWatchfaceId(), name, width: 800, height: 1280, cloudAssets: true,
          previewFileId: row.PreviewImageUrl || row.DeviceImageId || "",
          deviceClockIds: { [device]: id },
          config: {
            ClockId: id, NameCn: name, NameEn: name, Desc: row.Desc,
            DeviceImageUrl: row.DeviceImageUrl || row.DeviceImageId || detail?.DeviceImageUrl || "",
            ...(request.url !== undefined && { RequestUrlAddr: request.url, RequestTime: request.seconds }),
            AppNum: detail?.AppNum ?? row.AppNum, AppList: detail?.AppList ?? row.AppList, ItemList: items
          }
        });
      }
      cacheDeviceDesigns(device, records, activeLocalWatchfaceId);
    } catch (error) {
      incomplete = true;
      console.warn("Device design sync", error);
    } finally {
      if (current()) {
        designSyncHint = incomplete ? "localWatch.syncFailed" : "";
        refreshLocalWatchfaceListUi();
      }
    }
  }

  async function fetchLanReviewClocks(deviceId) {
    const data = await divoomStoreJson("Channel/GetDeviceClockInfo", { DeviceId: deviceId });
    const rows = reviewClocks(data);
    if (!rows) throw new Error(t("lan.review.invalidResponse"));
    return rows;
  }

  async function applyOrReviewLanWatchface() {
    const revision = currentLanReviewRevision();
    if (revision) return openLanSubmissionDialog(revision);
    const clockId = toNum(state.config.ClockId, 0);
    if (!isReviewClockId(clockId)) return onLanApplyWatchfaceConfigClick();
    const deviceId = resolveSelectedLanDeviceId();
    const localId = activeLocalWatchfaceId;
    const release = acquireLanSubmission();
    let watchface;
    try {
      watchface = (await fetchLanReviewClocks(deviceId)).find((row) => row.ClockId === clockId);
      if (watchface && clockReviewStatusKey(watchface.Status) === "unknown") {
        throw new Error(t("lan.review.invalidResponse"));
      }
    } catch (error) {
      showLanCenteredMessage(t("lan.review.loadFailed", { message: errorToText(error) }));
      return;
    } finally {
      release();
    }
    if (deviceId !== resolveSelectedLanDeviceId() || clockId !== toNum(state.config.ClockId, 0) ||
        localId !== activeLocalWatchfaceId) return;
    return openLanSubmissionDialog({ watchface });
  }

  async function openLanReviewHistory() {
    const deviceId = resolveSelectedLanDeviceId();
    const clockId = deviceClockId(activeDeviceClockIds, deviceId);
    if (!deviceId || !isReviewClockId(clockId) || lanSubmitBusy || sidebarBrowseMode !== "local") return;
    const target = { ClockId: clockId, Name: getClockDisplayName(state.config) };
    const view = {
      deviceId, clockId, rows: [target], records: [], error: "", loadingClocks: true, loadingHistory: false
    };
    lanReviewView = view;
    if (!dom.lanReviewDialog.open) dom.lanReviewDialog.showModal();
    void loadLanReviewMessages(view, clockId);
    try {
      const rows = await fetchLanReviewClocks(deviceId);
      view.rows = [rows.find(row => row.ClockId === clockId) || { ...target, missing: true }];
    } catch (error) {
      view.statusError = errorToText(error);
    } finally {
      view.loadingClocks = false;
      if (lanReviewView === view) renderLanReview(view);
    }
  }

  function isServerWatchfaceAsset(value) {
    const address = String(value || "").trim();
    if (/^group\d+\/[\w./-]+$/i.test(address) && !address.includes("..")) return true;
    try {
      const url = new URL(address);
      return ["https:", "http:"].includes(url.protocol) && /(^|\.)divoom-gz\.com$/i.test(url.hostname);
    } catch {
      return false;
    }
  }

  async function restoreCloudReviewAssets() {
    const config = state.config;
    const showAsset = async (path, useAsset) => {
      if (!isServerWatchfaceAsset(path)) return;
      try {
        const url = resolveCdnFetchUrl(path, { origin: location.origin, useProxy: shouldUseLanProxyTunnel() });
        const asset = await loadLocalAssetFromUrl(url, basename(path));
        if (state.config !== config) releaseStandaloneAsset(asset);
        else useAsset(asset);
      } catch (error) {
        fontStore.log(errorToText(error));
      }
    };
    if (!state.backgroundImage) {
      await showAsset(config.DeviceImageUrl, (asset) => {
        setBackgroundFromAsset(asset);
        refreshBackgroundSourceLabel();
      });
    }
    for (const item of config.ItemList) {
      await showAsset(item.image_addr, (asset) => setLocalDispAsset(item, { ...asset, fromCloud: true }));
    }
  }

  async function editLanReviewWatchface() {
    const view = lanReviewView;
    const watchface = view?.rows.find((row) => row.ClockId === view.clockId);
    if (!watchface || view.deviceId !== resolveSelectedLanDeviceId() || lanSubmitBusy) return;
    const { deviceId } = view;
    const { ClockId: clockId } = watchface;
    dom.lanReviewDialog.close();
    try {
      if (clockId !== toNum(state.config.ClockId, 0)) {
        const found = listWatchfaces().find((record) => deviceClockId(record.deviceClockIds, deviceId) === clockId);
        if (found) {
          await loadLocalWatchfaceById(found.id);
        } else {
          if (!Array.isArray(watchface.ItemList) || !await ensureWorkspaceHandledBeforeSwitch("pick_other")) return;
          const name = watchface.Name || String(clockId);
          const workspaceId = activeLocalWatchfaceId;
          const workspaceSnapshot = getLanDirtySnapshot();
          let request = readExternalRequest(watchface);
          try {
            const deviceConfig = await divoomJson("Device/GetLocalClockInfo", { ClockId: clockId }, AbortSignal.timeout(6000));
            if(deviceConfig.AppList?.[0]?.ItemList) Object.assign(watchface,{AppList:deviceConfig.AppList,AppNum:deviceConfig.AppNum,ItemList:deviceConfig.ItemList});
            const deviceRequest = readExternalRequest(deviceConfig);
            if (deviceRequest.url !== undefined) request = deviceRequest;
          } catch {
            // Reviewed designs may not have been downloaded to the device yet.
          }
          if (deviceId !== resolveSelectedLanDeviceId() || workspaceId !== activeLocalWatchfaceId ||
              workspaceSnapshot !== getLanDirtySnapshot()) return;
          const record = {
            id: newWatchfaceId(), name, width: 800, height: 1280, cloudAssets: true,
            config: {
              ClockId: clockId, NameCn: name, NameEn: name, Desc: watchface.Desc,
              DeviceImageUrl: watchface.DeviceImageUrl || watchface.DeviceImageId || "",
              ...(request.url !== undefined && { RequestUrlAddr: request.url, RequestTime: request.seconds }),
              AppNum:watchface.AppNum, AppList:watchface.AppList,
              ItemList: watchface.ItemList
            },
            deviceClockIds: { [deviceId]: clockId }
          };
          upsert(record);
          activeLocalWatchfaceId = record.id;
          setLastActiveId(record.id);
          await restoreWorkspaceFromRecord(record);
          namingPromptDismissed = true;
          refreshLocalWatchfaceListUi();
        }
      }
      if (deviceId !== resolveSelectedLanDeviceId() || clockId !== toNum(state.config.ClockId, 0)) return;
      lanReviewRevision = { deviceId, clockId, localId: activeLocalWatchfaceId, watchface };
      refreshLanActionButtons();
      fontStore.log(t("lan.review.editing"));
      dom.btnLanApplyWatchfaceConfig?.focus();
    } catch (error) {
      showLanCenteredMessage(t("lan.review.editFailed", { message: errorToText(error) }));
    }
  }

  async function onLanShowCurrentClockOnDeviceClick() {
    const clockId = toNum(state.config.ClockId, 0);
    if (clockId <= 0) return;
    if (!getLanTargetBase()) {
      alert(t("lan.err.noLanTarget"));
      return;
    }
    const btn = dom.btnLanShowCurrentClockOnDevice;
    if (btn) btn.disabled = true;
    try {
      fontStore.log(t("lan.busy"));
      await divoomJson("Channel/SetClockSelectId", { ClockId: clockId });
      fontStore.log(t("lan.success.setClockSelectId", { id: clockId }));
      alert(t("lan.success.setClockSelectId", { id: clockId }));
    } catch (e) {
      alert(errorToText(e));
    } finally {
      refreshLanActionButtons();
    }
  }

  function showLanCenteredMessage(message, { report = false } = {}) {
    const dlg = dom.lanMessageDialog;
    const body = dom.lanMessageDialogBody;
    if (!dlg || !body) {
      alert(message);
      return;
    }
    dlg.classList.toggle("lan-message-dialog--report", report);
    if (report) body.tabIndex = 0;
    else body.removeAttribute("tabindex");
    if (dom.lanMessageDialogCopy) {
      dom.lanMessageDialogCopy.hidden = !report;
      setNodeText(dom.lanMessageDialogCopy, t("lan.assets.copy"));
    }
    body.textContent = message;
    if (!dlg.open) dlg.showModal();
    body.scrollTop = 0;
  }

  /**
   * 应用表盘配置（PATCH）。设备固件 `divoom_watchface_local_http_patch_local_clock_with_upload`
   * 同时支持「`ItemList` 整表替换 + `ItemIdList`」与「`ItemPatchList` 字段级补丁」两种语义。
   *
   * 这里优先走「最小补丁」路径以避免覆盖设备侧已有的 `item_id`、`image_addr` 等 metadata；
   * 仅在编辑器侧增删了项（长度不一致）时回退整表替换。
   *
   * 上传第二段（`/patch_local_clock` multipart）的规则：
   * 1) 任何元素 patch 含 `bundle_image` → 必须 `DialAssets:bundle`，第二段为 tar.gz。
   * 2) 否则用户改了 dial 底图 → `DialAssets:image`，第二段为单张 JPEG。
   * 3) 否则纯字段调整（字号/坐标/颜色等）走 `/divoom_api` JSON，无第二段。
   *    （对应固件 `else { divoom_watchface_local_http_patch_local_clock_with_upload(json, NULL, 0) }` 分支。）
   */
  async function requireExternalRequestSupport() {
    const capabilities = await divoomJson("Device/GetLanCapabilities", {}, AbortSignal.timeout(6000));
    if (capabilities?.SupportsClockExternalRequest !== true) {
      throw new Error(t("request.error.unsupported"));
    }
  }

  async function loadLanPatchClock(clockSel, resubmitting) {
    try {
      return await fetchLanEditableClockOrThrow(clockSel);
    } catch (error) {
      // A server design may have been imported before this device downloaded it.
      if (!resubmitting || !/no local sys clock file|no local sys clock/i.test(errorToText(error))) throw error;
      await divoomJson("Device/ResetLocalClockFromServer", clockSel);
      for (let attempt = 0; attempt < 8; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 750));
        try {
          return await fetchLanEditableClockOrThrow(clockSel);
        } catch (retryError) {
          if (!/no local sys clock file|no local sys clock/i.test(errorToText(retryError))) throw retryError;
        }
      }
      throw error;
    }
  }

  async function onLanApplyWatchfaceConfigClick(submission = null) {
    if (lanSubmitBusy || toNum(state.config.ClockId, 0) <= 0 || !syncRequestInputs(true)) return;
    const items = visibleItems();
    if (!items.length) {
      alert(t("lan.err.emptyItemList"));
      return;
    }
    const release = acquireLanSubmission();
    try {
      fontStore.log(t("lan.busy"));

      syncItemIdList();
      const clockId = toNum(state.config.ClockId, 0);
      const clockSel = clockId > 0 ? { ClockId: clockId } : { UseCurrentDisplayClock: true };
      const cloudFields = submission?.fields ?? (isReviewClockId(clockId)
        ? { ClassifyId: USER_CREATIONS_CLASSIFY_ID } : null);
      const preview = submission?.preview;
      await checkBeforeSend();
      const { data: deviceConfig, items: deviceItems } = await loadLanPatchClock(clockSel, Boolean(submission && !submission.fields.LocalOnly));
      const appChanges = tf.appFields(state.config, deviceConfig);
      const requestFields = patchExternalRequestFields(state.config, deviceConfig);
      const requestChanged = Object.hasOwn(requestFields, "RequestUrlAddr");
      if (requestChanged) await requireExternalRequestSupport();
      const userPickedLeafMap = collectLanUserPickedDispAssetLeaves();
      const cmp = computeLanItemPatchList(items, deviceItems, userPickedLeafMap);
      const bgDirty = isLanBackgroundDirtyAgainstBaseline();
      if (!Object.keys(appChanges).length && !cmp.replaceItems && !cmp.patches.length && !bgDirty && !submission && !requestChanged) {
        fontStore.log(t("lan.success.patch"));
        showLanCenteredMessage(t("lan.success.patch"));
        captureExternalRequestSync();
        captureLanBaseline();
        if (activeLocalWatchfaceId && externalRequestSnapshot(state.config) !== null) await flushPersistActiveWorkspace();
        return;
      }

      const meta = { Command: "Device/PatchLocalClockInfo", ReturnCode: 0, ...clockSel, ...cloudFields, ...requestFields, ...appChanges };
      let leafMap = new Map();
      if (cmp.replaceItems) {
        leafMap = collectLanBundlableDispAssetLeaves();
        meta.ItemList = mergeItemListImageAddrForLanPatch(items, deviceItems, leafMap);
        meta.ItemIdList = items.map(itemIdListEntryForLan);
        meta.ItemPatchList = meta.ItemList.flatMap((item, index) => {
          const leaf = basename(item.image_addr);
          return leafMap.has(leaf) && !isLanHostedAsset(item.image_addr)
            ? [{ index, patch: { bundle_image: leaf } }] : [];
        });
      } else {
        meta.ItemPatchList = cmp.patches;
        leafMap = new Map(cmp.patches.flatMap(({ patch }) =>
          patch.bundle_image ? [[patch.bundle_image, userPickedLeafMap.get(patch.bundle_image)]] : []));
      }

      let result;
      if (leafMap.size || bgDirty || preview) {
        const dialPack = await resolveLanMultipartDialSecondPart(leafMap, { includeBackground: bgDirty, preview });
        assertNonEmptyDialImageBlob(dialPack.blob);
        meta.DialAssets = dialPack.dialAssets;
        logLanMultipartMetadata("PatchLocalClockInfo (multipart)", meta);
        result = await divoomPatchLocalClockMultipart(meta, dialPack.blob, dialPack.multipartFilename);
      } else {
        logLanMultipartMetadata("PatchLocalClockInfo (json-only)", meta);
        result = await divoomJson("Device/PatchLocalClockInfo", meta);
      }
      const feedback = submission?.fields.LocalOnly ? "已保存到设备，未请求云端同步。" : submission
        ? lanQueueFeedback(result, submission.fields.ShareToOthers) || t("lan.share.syncFailed")
        : (result?.CloudSyncError ? t("lan.share.syncFailed") : t("lan.success.patch"));
      if (submission && result?.CloudSyncPending === true) lanReviewRevision = null;
      captureExternalRequestSync();
      fontStore.log(feedback);
      showLanCenteredMessage(feedback);
      captureLanBaseline();
      if (activeLocalWatchfaceId) await flushPersistActiveWorkspace();
    } catch (e) {
      if (e instanceof LanAssetCheckError) showLanCenteredMessage(e.message, { report: true });
      else alert(errorToText(e));
    } finally {
      release();
    }
  }

  async function lanSubmitDeviceCreateWithName(name, submission) {
    if (lanSubmitBusy || toNum(state.config.ClockId, 0) > 0 || !syncRequestInputs(true)) return;
    if (!visibleItems().length) {
      alert(t("lan.err.emptyItemList"));
      return;
    }
    const release = acquireLanSubmission();
    try {
      fontStore.log(t("lan.busy"));
      await checkBeforeSend();
      const baseMeta = buildCreateClockMetadata(name);
      if (baseMeta.AppList?.length) baseMeta.AppList[0].AppName = name;
      if (baseMeta.RequestUrlAddr) await requireExternalRequestSupport();
      const { items, leafMap, knownIssues } = prepareLanCreateAssets();
      const dialPack = await resolveLanMultipartDialSecondPart(leafMap, { preview: submission.preview, knownIssues });
      assertNonEmptyDialImageBlob(dialPack.blob);
      const meta = {
        ...baseMeta,
        ...submission.fields,
        ItemList: items,
        DialAssets: dialPack.dialAssets
      };
      logLanMultipartMetadata("CreateLocalClock", meta);
      const data = await divoomCreateMultipart(meta, dialPack.blob, dialPack.multipartFilename);
      const createdId = extractLanResponseClockId(data);
      let feedback = t("lan.success.create");
      if (Number.isFinite(createdId) && createdId > 0) {
        activeDeviceClockIds = { ...activeDeviceClockIds, [resolveSelectedLanDeviceId()]: createdId };
        state.config.ClockId = createdId;
        captureExternalRequestSync();
        refreshToolbarClockIdUi();
        rebuildItemEditor();
        feedback = t("lan.success.createClockIdApplied", { id: createdId });
      }
      const cloudFeedback = submission.fields.LocalOnly ? "仅保存在设备上。" : lanQueueFeedback(data, submission.fields.ShareToOthers);
      if (cloudFeedback) feedback += `\n${cloudFeedback}`;
      captureLanBaseline();
      if (activeLocalWatchfaceId) await flushPersistActiveWorkspace();
      refreshLocalWatchfaceListUi();
      fontStore.log(feedback);
      showLanCenteredMessage(feedback);
    } catch (e) {
      if (e instanceof LanAssetCheckError) showLanCenteredMessage(e.message, { report: true });
      else alert(`${formatLanCreateFailureAlert(errorToText(e))}\n\n${t("lan.debug.afterFailureHint")}`);
    } finally {
      release();
    }
  }

  function persistLanDeviceRow(row) {
    const ip = String(row.DevicePrivateIP || "").trim();
    if (!ip) return;
    const base = `http://${ip}:${LAN_DEVICE_HTTP_PORT}`;
    try {
      localStorage.setItem("divoom_lan_device_base", base);
      localStorage.setItem("divoom_lan_selected_device_id", String(row.DeviceId));
    } catch {
      /* ignore */
    }
  }

  function clearPersistedLanDeviceSelection() {
    try {
      localStorage.removeItem("divoom_lan_device_base");
      localStorage.removeItem("divoom_lan_selected_device_id");
    } catch {
      /* ignore */
    }
  }

  async function refreshLanDeviceListUi(opts = {}) {
    const silent = Boolean(opts.silent);
    const sel = dom.selectLanDevice;
    const btn = dom.btnRefreshLanDevices;
    if (!sel) return;
    if (btn) btn.disabled = true;
    try {
      const url = resolveSameLanDeviceListUrl();
      const res = await fetch(url, { method: "GET", credentials: "omit", cache: "no-store" });
      const text = await res.text();
      let data = null;
      try {
        data = JSON.parse(text);
      } catch {
        /* ignore */
      }
      if (!res.ok) {
        throw new Error(text.slice(0, 240) || String(res.status));
      }
      if (data && data.ReturnCode !== undefined && Number(data.ReturnCode) !== 0) {
        throw new Error(String(data.ReturnMessage || `ReturnCode ${data.ReturnCode}`));
      }
      const list = Array.isArray(data?.DeviceList) ? data.DeviceList : [];
      const filtered = list.filter((d) => LAN_DEVICE_HARDWARE_WHITELIST.has(Number(d.Hardware)));
      lanDeviceRowsById = new Map(filtered.map((d) => [String(d.DeviceId), d]));
      let savedId = "";
      try {
        savedId = localStorage.getItem("divoom_lan_selected_device_id") || "";
      } catch {
        savedId = "";
      }
      sel.innerHTML = "";
      const ph = document.createElement("option");
      ph.value = "";
      ph.textContent = t("lan.device.placeholder");
      sel.appendChild(ph);
      for (const d of filtered) {
        const id = String(d.DeviceId);
        const opt = document.createElement("option");
        opt.value = id;
        const name = String(d.DeviceName || id).trim() || id;
        opt.textContent = `${name} (${d.DevicePrivateIP})`;
        sel.appendChild(opt);
      }
      if (savedId && lanDeviceRowsById.has(savedId)) {
        sel.value = savedId;
        persistLanDeviceRow(lanDeviceRowsById.get(savedId));
        refreshFontChoices();
      } else {
        sel.value = "";
        clearPersistedLanDeviceSelection();
      }
      refreshDeviceDisplay();
      if (!filtered.length && !silent) {
        fontStore.log(t("lan.device.noneInList"));
      }
    } catch (e) {
      const msg = errorToText(e);
      if (!silent) alert(t("lan.device.listFailed", { message: msg }));
      if (!silent) fontStore.log(t("lan.device.listFailed", { message: msg }));
    } finally {
      if (btn) btn.disabled = false;
      await reconcileLocalDevice();
      syncLanClockBinding();
      void syncSelectedDeviceDesigns();
      refreshLanActionButtons();
      refreshTemplateSyncUi();
    }
  }

  function wireLanDeviceUi() {
    if (dom.btnRefreshLanDevices) {
      dom.btnRefreshLanDevices.addEventListener("click", () => {
        void refreshLanDeviceListUi({ silent: false });
      });
    }
    if (dom.btnLanCopyDebug) {
      dom.btnLanCopyDebug.addEventListener("click", () => {
        void copyLanDiagnosticsToClipboard();
      });
    }
    if (dom.selectLanDevice) {
      dom.selectLanDevice.addEventListener("change", async () => {
        await reconcileLocalDevice();
        refreshDeviceDisplay();
        const id = dom.selectLanDevice.value;
        if (!id) {
          clearPersistedLanDeviceSelection();
          syncLanClockBinding();
          void syncSelectedDeviceDesigns();
          refreshLanActionButtons();
          return;
        }
        const row = lanDeviceRowsById.get(id);
        if (row) persistLanDeviceRow(row);
        if (row) refreshFontChoices();
        syncLanClockBinding();
        void syncSelectedDeviceDesigns();
        refreshLanActionButtons();
        refreshTemplateSyncUi();
      });
    }
  }

  function wireLanUi() {
    const deviceActions = document.createElement("select");
    deviceActions.setAttribute("aria-label","本机调试");
    deviceActions.add(new Option("本机调试",""));
    deviceActions.add(new Option("仅保存到设备","write"));
    deviceActions.add(new Option("从设备读取副本","read"));
    dom.btnLanReviewHistory?.after(deviceActions);
    deviceActions.onchange = async () => {
      const mode=deviceActions.value;
      deviceActions.value="";
      const deviceId=resolveSelectedLanDeviceId();
      if(!mode || lanSubmitBusy) return;
      if(!deviceId || sidebarBrowseMode!=="local") return alert("请先选择设备并打开我的设计。");
      deviceActions.disabled=true;
      try {
        if(mode==="write"){
          const caps=await divoomJson("Device/GetLanCapabilities");
          if(!caps.SupportsLocalOnlyClock) throw Error("此固件不支持仅本地保存。");
          const submission={fields:{LocalOnly:true}};
          if (caps.SupportsClockPreview && !state.config.ClockId) {
            submission.preview = await renderLanPreviewFromWatchface();
          }
          if(deviceId!==resolveSelectedLanDeviceId()) return;
          if(state.config.ClockId>0) await onLanApplyWatchfaceConfigClick(submission);
          else await lanSubmitDeviceCreateWithName(resolveLanDeviceCreateClockName(),submission);
          return;
        }
        const value=prompt("输入设备上的表盘 ID",String(state.config.ClockId||""));
        if(value===null)return;
        if(!/^[1-9]\d*$/.test(value.trim())) throw Error("表盘 ID 必须是正整数");
        if(!await ensureWorkspaceHandledBeforeSwitch("pick_other"))return;
        const clockId=Number(value);
        const {data,items}=await fetchLanEditableClockOrThrow({ClockId:clockId});
        if(deviceId!==resolveSelectedLanDeviceId())return;
        const name=data.NameCn||data.NameEn||("设备表盘 "+clockId);
        const record={id:newWatchfaceId(),name,width:800,height:1280,deviceClockIds:{[deviceId]:clockId},
          config:{ClockId:clockId,NameCn:name,NameEn:data.NameEn||name,ItemList:items,
            AppNum:data.AppNum,AppList:data.AppList,RequestUrlAddr:data.RequestUrlAddr,RequestTime:data.RequestTime}};
        upsert(record);
        activeLocalWatchfaceId=record.id;
        setLastActiveId(record.id);
        await restoreWorkspaceFromRecord(record);
        refreshLocalWatchfaceListUi();
      } catch(e){showLanCenteredMessage(errorToText(e));}
      finally {deviceActions.disabled=false;}
    };
    if (dom.btnLanCreateOnDevice) {
      dom.btnLanCreateOnDevice.addEventListener("click", () => {
        if (dom.btnLanCreateOnDevice.disabled) return;
        void openLanSubmissionDialog();
      });
    }
    if (dom.btnLanApplyWatchfaceConfig) {
      dom.btnLanApplyWatchfaceConfig.addEventListener("click", () => {
        if (dom.btnLanApplyWatchfaceConfig.disabled) return;
        void applyOrReviewLanWatchface();
      });
    }
    if (dom.btnLanShowCurrentClockOnDevice) {
      dom.btnLanShowCurrentClockOnDevice.addEventListener("click", () => {
        if (dom.btnLanShowCurrentClockOnDevice.hidden || dom.btnLanShowCurrentClockOnDevice.disabled) return;
        void onLanShowCurrentClockOnDeviceClick();
      });
    }
    dom.btnLanReviewHistory?.addEventListener("click", () => void openLanReviewHistory());
    dom.lanReviewClock?.addEventListener("change", () => {
      if (lanReviewView) void loadLanReviewMessages(lanReviewView, Number(dom.lanReviewClock.value));
    });
    dom.lanReviewRefresh?.addEventListener("click", () => void openLanReviewHistory());
    dom.lanReviewEdit?.addEventListener("click", () => void editLanReviewWatchface());
    dom.lanReviewClose?.addEventListener("click", () => dom.lanReviewDialog.close());
    dom.lanReviewDialog?.addEventListener("close", () => { if (!dom.lanReviewDialog.open) lanReviewView = null; });
    dom.lanCreateDialog?.addEventListener("close", () => { if (!dom.lanCreateDialog.open) lanSubmission = null; });
    dom.lanSharePublic?.addEventListener("change", refreshSubmissionOptions);
    dom.lanSharePreview.addEventListener("change", refreshSubmissionOptions);
    dom.lanPreviewReset.addEventListener("change", refreshSubmissionOptions);
    for (const field of [dom.lanSharePublic, dom.lanShareMessage, dom.lanSharePreview]) {
      field?.addEventListener("input", () => {
        dom.lanShareError.hidden = true;
        field.removeAttribute("aria-invalid");
      });
    }
    if (dom.lanCreateCancel && dom.lanCreateDialog) {
      dom.lanCreateCancel.addEventListener("click", () => dom.lanCreateDialog.close());
    }
    if (dom.lanMessageDialogOk && dom.lanMessageDialog) {
      dom.lanMessageDialogOk.addEventListener("click", () => dom.lanMessageDialog.close());
    }
    dom.lanMessageDialogCopy?.addEventListener("click", async () => {
      const report = dom.lanMessageDialogBody.textContent;
      try {
        await writeLanDiagnosticsText(report);
        if (dom.lanMessageDialogBody.textContent === report) setNodeText(dom.lanMessageDialogCopy, t("lan.assets.copied"));
      } catch (error) {
        console.warn("[Divoom LAN asset check] Clipboard write failed", error);
        alert(t("lan.assets.copyFailed"));
      }
    });
    if (dom.lanCreateForm) {
      dom.lanCreateForm.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const view = lanSubmission;
        if (!view || dom.lanCreateSubmit.disabled || lanSubmitBusy) return;
        if (view.deviceId !== resolveSelectedLanDeviceId() ||
            view.clockId !== toNum(state.config.ClockId, 0) ||
            view.localId !== activeLocalWatchfaceId) {
          setNodeText(dom.lanShareError, t("lan.share.changedTarget"));
          dom.lanShareError.hidden = false;
          return;
        }
        view.preparing = true;
        refreshSubmissionOptions();
        const submission = await submissionFields(view);
        view.preparing = false;
        if (lanSubmission !== view || !dom.lanCreateDialog.open) return;
        refreshSubmissionOptions();
        if (!submission) return;
        if (view.deviceId !== resolveSelectedLanDeviceId() || view.clockId !== toNum(state.config.ClockId, 0) ||
            view.localId !== activeLocalWatchfaceId) {
          setNodeText(dom.lanShareError, t("lan.share.changedTarget"));
          dom.lanShareError.hidden = false;
          return;
        }
        dom.lanCreateDialog.close();
        if (view.mode !== "create") void onLanApplyWatchfaceConfigClick(submission);
        else void lanSubmitDeviceCreateWithName(resolveLanDeviceCreateClockName(), submission);
      });
    }
  }

  function applyConfig(raw, sourceLabel) {
    clearAllLocalDispAssets();
    activeDeviceClockIds = {};
    syncedExternalRequests = {};
    lanReviewRevision = null;
    state.config = normalizeConfig(raw);
    const request = readExternalRequest(state.config);
    dom.requestUrl.value = request.url ?? "";
    dom.requestTime.value = request.url || isRequestInterval(Number(state.config.RequestTime))
      ? String(request.seconds) : "";
    dom.requestUrl.setCustomValidity("");
    dom.requestTime.setCustomValidity("");
    unboundLegacyClockId = toNum(state.config.ClockId, 0);
    if (sidebarBrowseMode === "local") state.config.ClockId = 0;
    state.previewTextOverrides.clear();
    state.selectedIndex = state.config.ItemList.length ? 0 : -1;
    syncItemIdList();
    dom.txtClockTitle.textContent = getClockDisplayName(state.config);
    refreshToolbarClockIdUi();
    refreshItemListUi();
    rebuildItemEditor();
    renderWatchface();
    fontStore.log(t("log.configApplied", { source: sourceLabel }));
    captureLanBaseline();
  }

  function refreshTemplateListUi() {
    syncTemplateDomRefs();
    if (!dom.templateList || !dom.templateHint) return;
    const filtered = [...templateState.ids];

    dom.templateList.innerHTML = "";
    if (!filtered.length) {
      const li = document.createElement("li");
      li.className = "template-list-empty";
      li.textContent = templateState.loading ? t("template.hint.loading") : t("template.hint.empty");
      dom.templateList.appendChild(li);
    } else {
      for (const id of filtered) {
        const li = document.createElement("li");
        if (templateState.activeClockId === id) li.classList.add("active");
        const row = document.createElement("div");
        row.className = "template-row-thumb";

        const img = document.createElement("img");
        img.className = "template-thumb-preview";
        img.alt = "";
        img.decoding = "async";
        img.loading = "lazy";
        setTemplateThumbnail(img, templateThumbnailSourcesForId(id));

        const textWrap = document.createElement("div");
        textWrap.className = "template-thumb-text";

        const nameSpan = document.createElement("span");
        nameSpan.className = "template-id";
        nameSpan.textContent = getTemplateListItemName(id);

        const sub = document.createElement("span");
        sub.className = "template-thumb-sub";
        sub.textContent = t("template.item.file", { id });

        textWrap.append(nameSpan, sub);
        row.append(img, textWrap);
        li.append(row);

        li.addEventListener("click", () => {
          window.clearTimeout(templateListNavTimer);
          templateState.activeClockId = id;
          refreshSidebarBrowseChrome();
          templateListNavTimer = window.setTimeout(() => {
            void previewTemplateWatchface(id);
          }, 280);
        });
        li.addEventListener("dblclick", (ev) => {
          ev.preventDefault();
          window.clearTimeout(templateListNavTimer);
          templateState.activeClockId = id;
          refreshSidebarBrowseChrome();
          void applyTemplateDraftToNamedLocalWatchface(id);
        });

        dom.templateList.appendChild(li);
      }
    }

    if (templateState.loading) {
      dom.templateHint.textContent = t("template.hint.loading");
    } else if (templateState.error) {
      dom.templateHint.textContent = t("template.hint.error", { message: templateState.error });
    } else if (filtered.length) {
      dom.templateHint.textContent = t("template.hint.browse", { count: filtered.length });
    } else {
      dom.templateHint.textContent = t("template.hint.empty");
    }

    refreshSidebarBrowseChrome();
  }

  async function doesTemplateConfigExist(id) {
    try {
      const path = `${TEMPLATE_CONFIG_DIR}${id}.cfg`;
      const res = await fetch(path, { cache: "no-store" });
      if (!res.ok) return false;
      const ct = (res.headers.get("content-type") || "").toLowerCase();
      // Vite dev / preview：不存在的 public 文件会 200 返回 index.html，不能仅看 res.ok。
      if (ct.includes("text/html")) return false;
      const reader = res.body?.getReader?.();
      if (!reader) return false;
      const first = await reader.read();
      try {
        await reader.cancel();
      } catch (e) {
        // ignore
      }
      if (first.done || !first.value?.length) return false;
      let head = "";
      for (let i = 0; i < Math.min(first.value.length, 40); i++) {
        head += String.fromCharCode(first.value[i]);
      }
      return head.trimStart().startsWith("{");
    } catch (e) {
      return false;
    }
  }

  async function probeTemplateConfigIds(minId, maxId, concurrency = TEMPLATE_SCAN_CONCURRENCY) {
    const found = [];
    let cursor = Math.max(TEMPLATE_SCAN_MIN_ID, toNum(minId, TEMPLATE_SCAN_MIN_ID));
    const upper = Math.max(cursor, toNum(maxId, TEMPLATE_SCAN_DEFAULT_MAX_ID));
    const workers = [];
    const workerCount = Math.max(1, toNum(concurrency, TEMPLATE_SCAN_CONCURRENCY));

    for (let i = 0; i < workerCount; i++) {
      workers.push((async () => {
        while (true) {
          const id = cursor;
          cursor += 1;
          if (id > upper) break;
          if (await doesTemplateConfigExist(id)) found.push(id);
        }
      })());
    }
    await Promise.all(workers);
    found.sort((a, b) => a - b);
    return found;
  }

  async function resolveTemplateConfigIds() {
    const catalog = await fetchJson(withBase("template/demo-catalog.json"));
    if (catalog.product !== "TimeFrame" || catalog.deviceType !== "Frame" || catalog.source !== "Device/GetDemoClockList" || !catalog.ClockList?.length) {
      throw new Error("Invalid bundled TimeFrame template catalog");
    }
    bundledTemplateCatalog = catalog;
    return { ids: catalog.ClockList.map(row => Number(row.ClockId)), source: "Device/GetDemoClockList (bundled)" };
  }

  // Retained only for diagnostics of older installations; never used by the built-in library.
  async function resolveLegacyTemplateConfigIds() {
    const scanPaths = [
      withBase("template/config/"),
      "./template/config/",
      "template/config/",
      "./html/template/config/",
      "../html/template/config/",
      "/html/template/config/"
    ];

    for (const p of scanPaths) {
      try {
        const txt = await fetchText(p);
        const ids = parseTemplateIdsFromDirectoryText(txt);
        if (ids.length) return { ids, source: `${p} (dir)` };
      } catch (e) {
        // continue
      }
    }

    let report = null;
    try {
      report = await fetchJson(TEMPLATE_ORGANIZE_REPORT_PATH);
    } catch (e) {
      // ignore
    }
    const reportHints = collectTemplateCandidateIdsFromReport(report);
    const catalogIds = collectClassifyCatalogClockIds();
    const spanHints = [...new Set([...reportHints, ...catalogIds])];
    // 浏览器/Vite 下无法列出目录；若仅用 report 里「缺失」id 算 min，会漏掉 1..(min-1) 等真实存在的 cfg（例如 ClockId 17）。
    const minCandidate = TEMPLATE_SCAN_MIN_ID;
    const maxCandidate = spanHints.length
      ? Math.max(TEMPLATE_SCAN_DEFAULT_MAX_ID, ...spanHints)
      : TEMPLATE_SCAN_DEFAULT_MAX_ID;
    const probed = await probeTemplateConfigIds(minCandidate, maxCandidate, TEMPLATE_SCAN_CONCURRENCY);
    if (probed.length) return { ids: probed, source: "probe" };
    return { ids: [], source: "none" };
  }

  async function loadTemplateConfigIds() {
    syncTemplateDomRefs();
    templateState.loading = true;
    templateState.error = "";
    templateState.metaById = new Map();
    rebuildTemplateClassifyRows();
    refreshTemplateListUi();
    try {
      const result = await resolveTemplateConfigIds();
      templateState.ids = Array.isArray(result.ids) ? result.ids : [];
      templateState.source = result.source || "";
      templateState.metaById = await loadTemplateNameMetaByIds(templateState.ids);
      rebuildTemplateClassifyRows();
      fontStore.log(t("log.templateListLoaded", { count: templateState.ids.length, source: templateState.source || "unknown" }));
    } catch (err) {
      templateState.ids = [];
      templateState.metaById = new Map();
      templateState.source = "";
      templateState.error = errorToText(err);
      rebuildTemplateClassifyRows();
      fontStore.log(t("log.templateListFailed", { message: templateState.error }));
    } finally {
      templateState.loading = false;
      refreshTemplateListUi();
    }
  }

  async function loadTemplateConfigByClockId(clockId) {
    const id = toNum(clockId, NaN);
    if (!Number.isFinite(id)) return null;
    const paths = [
      `${TEMPLATE_CONFIG_DIR}${id}.cfg`,
      withBase(`template/config/${id}.cfg`),
      `template/config/${id}.cfg`,
      `./html/template/config/${id}.cfg`,
      `../html/template/config/${id}.cfg`,
      `/html/template/config/${id}.cfg`
    ];
    return loadFirstJson(paths);
  }

  async function loadTemplateBackgroundByClockId(clockId) {
    if (bundledTemplateRow(clockId)) {
      const cfg = await loadTemplateConfigByClockId(clockId);
      if (bundledTemplateRow(clockId).unavailableAssets?.includes(cfg.DeviceImageUrl)) return { asset: null, path: "", optional: true };
      return loadBundledTemplateAsset(clockId, cfg.DeviceImageUrl);
    }
    const bgFileId = toNum(clockId, 0) + 1;
    return loadFirstTemplateAsset(TEMPLATE_DIR_15, String(bgFileId), TEMPLATE_BG_EXT_CANDIDATES);
  }

  async function applyTemplateImageAssetsByClockId(clockId, token) {
    const id = toNum(clockId, 0);
    let total = 0;
    let loaded = 0;
    let missing = 0;
    let unmapped = 0;
    const list = state.config.ItemList || [];

    for (const item of list) {
      if (token !== templateState.loadToken) return { aborted: true, total, loaded, missing, unmapped };
      if (!isTemplateImageItem(item)) continue;
      total += 1;
      if (bundledTemplateRow(id)) {
        if (!String(item.image_addr || "").trim()) { total -= 1; continue; }
        const result = await loadBundledTemplateAsset(id, item.image_addr);
        if (token !== templateState.loadToken) {
          releaseStandaloneAsset(result.asset);
          return { aborted: true, total, loaded, missing, unmapped };
        }
        if (result.asset) {
          result.asset.fromLocalPick = true;
          setLocalDispAsset(item, result.asset);
          item.image_addr = result.asset.name;
          loaded += 1;
        } else missing += 1;
        continue;
      }
      const slot = getTemplateSlotByItem(id, item);
      if (!Number.isFinite(slot) || slot <= 0) {
        unmapped += 1;
        continue;
      }
      const result = await loadFirstTemplateAsset(TEMPLATE_DIR_29, String(slot), TEMPLATE_IMG_EXT_CANDIDATES);
      if (token !== templateState.loadToken) {
        releaseStandaloneAsset(result.asset);
        return { aborted: true, total, loaded, missing, unmapped };
      }
      if (result.asset) {
        setLocalDispAsset(item, result.asset);
        item.image_addr = result.asset.name || `${slot}.bin`;
        loaded += 1;
      } else {
        missing += 1;
      }
    }
    return { aborted: false, total, loaded, missing, unmapped };
  }

  async function previewTemplateWatchface(clockId) {
    const id = toNum(clockId, NaN);
    if (!Number.isFinite(id)) return;

    window.clearTimeout(namingDebounceTimer);

    const token = ++templateState.loadToken;
    templateState.activeClockId = id;
    activeLocalWatchfaceId = "";
    namingPromptDismissed = false;
    refreshSidebarBrowseChrome();
    refreshTemplateListUi();
    fontStore.log(t("log.templateApplying", { id }));

    let raw = null;
    try {
      raw = await loadTemplateConfigByClockId(id);
    } catch (e) {
      raw = null;
    }
    if (token !== templateState.loadToken) return;
    if (!raw) {
      templateState.activeClockId = null;
      refreshSidebarBrowseChrome();
      refreshTemplateListUi();
      state.backgroundSourceLabel = "";
      refreshBackgroundSourceLabel();
      fontStore.log(t("log.templateConfigLoadFailed", { id }));
      return;
    }

    clearBackgroundObjectUrl();
    state.backgroundImage = null;
    state.backgroundName = "";
    state.backgroundSourceLabel = "";
    refreshBackgroundSourceLabel();
    applyConfig(raw, t("source.templateConfig", { id }));

    const [bgResult, imageResult] = await Promise.all([
      loadTemplateBackgroundByClockId(id),
      applyTemplateImageAssetsByClockId(id, token)
    ]);
    if (token !== templateState.loadToken) {
      releaseStandaloneAsset(bgResult.asset);
      return;
    }

    const summaryParts = [];
    if (bgResult.asset) {
      setBackgroundFromAsset(bgResult.asset);
      const rel = String(bgResult.path || "").trim();
      state.backgroundSourceLabel = rel ? absoluteUrlFromResolvedPath(rel) : "";
    } else {
      state.backgroundSourceLabel = "";
      summaryParts.push(t("template.resource.bgMissing"));
    }
    refreshBackgroundSourceLabel();
    if (imageResult && !imageResult.aborted) {
      summaryParts.push(t("template.resource.imageSummary", { ok: imageResult.loaded, total: imageResult.total }));
      if (imageResult.missing > 0) {
        summaryParts.push(t("template.resource.imageMissing", { count: imageResult.missing }));
      }
      if (imageResult.unmapped > 0) {
        summaryParts.push(t("template.resource.imageUnmapped", { count: imageResult.unmapped }));
      }
    }

    renderWatchface();
    fontStore.log(t("log.templateApplied", { id, resourceSummary: summaryParts.join(" ") }));
    refreshTemplateListUi();
    captureLanBaseline();
    syncWorkspaceBaseline();
    refreshSidebarBrowseChrome();
  }

  function refreshItemListUi() {
    dom.itemList.innerHTML = "";
    const list = visibleItems();
    let selected = list.indexOf(state.config.ItemList[state.selectedIndex]);
    if (selected < 0 && list.length) {
      selected = 0;
      state.selectedIndex = state.config.ItemList.indexOf(list[0]);
    } else if (!list.length) {
      state.selectedIndex = -1;
    }
    if (list[selected] !== state.listSelectedItem) state.listSelectedItem = null;
    dom.txtItemCount.textContent = String(list.length);
    list.forEach((item, idx) => {
      const li = document.createElement("li");
      if (idx === selected) li.classList.add("active");
      const i = document.createElement("span");
      i.className = "idx";
      i.textContent = `#${idx}`;
      const label = document.createElement("div");
      label.className = "disp-label";
      label.textContent = dispComment(toNum(item.disp, 0));
      li.append(i, label);
      li.addEventListener("click", () => {
        state.selectedIndex = state.config.ItemList.indexOf(item);
        state.listSelectedItem = item;
        refreshItemListUi();
        rebuildItemEditor();
        renderWatchface();
      });
      dom.itemList.appendChild(li);
    });
    dom.btnDupItem.disabled = selected < 0 || tf.component(list[selected]?.disp);
    dom.btnDelItem.disabled = selected < 0;
    dom.btnItemUp.disabled = selected <= 0;
    dom.btnItemDown.disabled = selected < 0 || selected >= list.length - 1;
  }

  function buildFontSelectForEditor(currentFontId) {
    const select = document.createElement("select");
    select.dataset.key = "font";
    const currentId = toNum(currentFontId, 0);
    const metas = [...editorFonts().values()];
    if (!metas.length) {
      const opt = document.createElement("option");
      opt.value = String(currentId);
      opt.textContent = t("font.select.noMetaCurrent", { id: currentId });
      select.appendChild(opt);
      select.disabled = true;
      return select;
    }
    let hasCurrent = false;
    for (const meta of metas) {
      const opt = document.createElement("option");
      opt.value = String(meta.id);
      opt.textContent = `${meta.id} ${toNum(meta.type, 1) === 0 ? "[IMG]" : "[TTF]"} ${meta.name || `(${t("common.unnamed")})`}`;
      if (meta.id === currentId) hasCurrent = true;
      select.appendChild(opt);
    }
    if (!hasCurrent) {
      const opt = document.createElement("option");
      opt.value = String(currentId);
      opt.disabled = true;
      opt.textContent = t("font.select.unknownCurrent", { id: currentId }) + " · 请重新选择";
      select.appendChild(opt);
    }
    select.value = String(currentId);
    return select;
  }

  function buildDispSelectForEditor(currentDisp) {
    const currentId = toNum(currentDisp, 0);
    const groups = new Map();
    const dynamic = Array.from({length:465},(_,i)=>i+1).filter(d=>tf.definition(d)&&!tf.component(d));
    groups.set("tf.components",[tf.component(currentId) ? currentId : 261]);
    for (const id of dynamic) {
      const def = tf.definition(id);
      const key = tf.album(id) ? "disp.cat.album" : def.type === 0 ? "disp.cat.text" : "disp.cat.timeDate";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(id);
    }
    for (const [id, name] of Object.entries(DISP_NAME_MAP)) {
      const dispId = Number(id);
      if (tf.definition(dispId)) continue;
      const category = dispCategoryKey(dispId, name);
      if (!groups.has(category)) groups.set(category, []);
      groups.get(category).push(dispId);
    }
    if (!tf.component(currentId) && !dynamic.includes(currentId) && !Object.hasOwn(DISP_NAME_MAP, currentId)) groups.set("disp.cat.currentValue", [currentId]);
    const categories = [...DISP_CATEGORY_ORDER.filter(key => groups.has(key)),
      ...[...groups.keys()].filter(key => !DISP_CATEGORY_ORDER.includes(key))];
    const active = categories.find(key => groups.get(key).includes(currentId)) || categories[0];
    const row = document.createElement("div");
    row.className = "disp-picker-row";
    const categorySelect = document.createElement("select");
    categorySelect.className = "disp-picker-category";
    categorySelect.setAttribute("aria-label", t("editor.dispPickCategory"));
    for (const key of categories) {
      const option = document.createElement("option");
      option.value = key;
      categorySelect.appendChild(option);
    }
    categorySelect.value = active;
    const itemSelect = document.createElement("select");
    itemSelect.className = "disp-picker-item";
    itemSelect.dataset.key = "disp";
    itemSelect.setAttribute("aria-label", t("editor.dispPickItem"));
    const fillItems = () => {
      const ids = (groups.get(categorySelect.value) || []).filter(isVisibleDisp).sort((a, b) => a - b);
      itemSelect.replaceChildren();
      if (!ids.includes(currentId)) {
        const placeholder = document.createElement("option");
        placeholder.value = "";
        placeholder.disabled = true;
        placeholder.selected = true;
        placeholder.textContent = t("editor.dispPickItem");
        itemSelect.appendChild(placeholder);
      }
      for (const id of ids) {
        const option = document.createElement("option");
        option.value = String(id);
        const def=tf.definition(id);
        if (def) option.textContent = tf.displayLabel(id);
        else option.textContent = formatDispOptionText(id);
        if(tf.component(id) && !tf.component(currentId) && state.config.ItemList.filter(i=>tf.component(i.disp)).length>=20)
          {option.disabled=true;option.textContent+=" · "+t("tf.limit");}
        option.selected = id === currentId;
        itemSelect.appendChild(option);
      }
    };
    refreshDispPicker = () => {
      for (const option of categorySelect.options) {
        const key = option.value;
        option.textContent = ["tf.components","disp.cat.text","disp.cat.album"].includes(key)
          ? t(key) : t(key) + " (" + groups.get(key).filter(isVisibleDisp).length + ")";
      }
      fillItems();
    };
    refreshDispPicker();
    categorySelect.addEventListener("change", () => {
      const components = categorySelect.value === "tf.components";
      const classes = row.querySelector(".tf-component-category");
      if (classes) classes.hidden = !components;
      itemSelect.hidden = components;
      fillItems();
      if (components && !tf.component(currentId)) {
        itemSelect.value = "261";
        itemSelect.dispatchEvent(new Event("change"));
      }
    });
    row.append(categorySelect, itemSelect);
    return { node: row, input: itemSelect };
  }

  function buildAlignSelectForEditor(currentAlign) {
    const select = document.createElement("select");
    select.dataset.key = "alig";
    const currentId = toNum(currentAlign, 0);
    const options = [
      { value: 4, label: t("editor.align.left") },
      { value: 5, label: t("editor.align.right") },
      { value: 3, label: t("editor.align.center") }
    ];
    let hasCurrent = false;
    for (const row of options) {
      const opt = document.createElement("option");
      opt.value = String(row.value);
      opt.textContent = t("editor.align.option", { label: row.label, value: row.value });
      if (row.value === currentId) hasCurrent = true;
      select.appendChild(opt);
    }
    if (!hasCurrent) {
      const opt = document.createElement("option");
      opt.value = String(currentId);
      const guess =
        guessAlign(currentId) === "left"
          ? t("editor.align.left")
          : guessAlign(currentId) === "right"
            ? t("editor.align.right")
            : t("editor.align.center");
      opt.textContent = t("editor.align.current", { label: guess, value: currentId });
      select.appendChild(opt);
    }
    select.value = String(currentId);
    return select;
  }

  function buildSepControlForEditor(currentSep) {
    const value = normalizeCharSpacing(currentSep, 0);
    const box = document.createElement("div");
    box.className = "sep-control-editor";

    const numberInput = document.createElement("input");
    numberInput.type = "number";
    numberInput.dataset.key = "sep";
    numberInput.min = "-20";
    numberInput.max = "200";
    numberInput.step = "1";
    numberInput.value = String(value);

    const rangeInput = document.createElement("input");
    rangeInput.type = "range";
    rangeInput.className = "sep-control-slider";
    rangeInput.min = "-20";
    rangeInput.max = "200";
    rangeInput.step = "1";
    rangeInput.value = String(value);
    rangeInput.setAttribute("aria-label", t("editor.sep"));

    rangeInput.addEventListener("input", () => {
      numberInput.value = rangeInput.value;
      numberInput.dispatchEvent(new Event("input", { bubbles: true }));
    });
    numberInput.addEventListener("input", () => {
      const next = normalizeCharSpacing(numberInput.value, 0);
      rangeInput.value = String(next);
    });

    box.append(numberInput, rangeInput);
    return { node: box, input: numberInput };
  }

  function buildColorPaletteInputForEditor(currentColor) {
    const normalized = ensureColorHex(currentColor, "#ffffff");
    const box = document.createElement("div");
    box.className = "color-palette-editor";

    const pickerRow = document.createElement("div");
    pickerRow.className = "color-picker-row";

    const colorInput = document.createElement("input");
    colorInput.type = "color";
    colorInput.className = "color-picker";
    colorInput.value = normalized;

    const hexValue = document.createElement("span");
    hexValue.className = "color-hex-value";
    hexValue.textContent = normalized.toUpperCase();
    pickerRow.append(colorInput, hexValue);

    const swatches = document.createElement("div");
    swatches.className = "color-swatch-list";
    const swatchButtons = [];
    for (const color of PRESET_COLORS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "color-swatch-btn";
      btn.title = color.toUpperCase();
      btn.style.background = color;
      btn.addEventListener("click", () => {
        colorInput.value = color;
        colorInput.dispatchEvent(new Event("input", { bubbles: true }));
      });
      swatches.appendChild(btn);
      swatchButtons.push(btn);
    }

    const refreshSwatchActive = () => {
      const current = ensureColorHex(colorInput.value, normalized).toLowerCase();
      for (const btn of swatchButtons) {
        if (btn.title.toLowerCase() === current) btn.classList.add("active");
        else btn.classList.remove("active");
      }
    };
    colorInput.addEventListener("input", () => {
      const v = ensureColorHex(colorInput.value, normalized);
      hexValue.textContent = v.toUpperCase();
      refreshSwatchActive();
    });
    refreshSwatchActive();

    box.append(pickerRow, swatches);
    return { input: colorInput, node: box };
  }

  function buildLocalAssetEditor(item) {
    const disp = toNum(item?.disp, 0);
    const rule = getLocalAssetRule(disp);
    if (!rule) return null;

    const wrap = document.createElement("div");
    wrap.className = "editor-field full asset-file-editor";

    const head = document.createElement("div");
    head.className = "asset-file-head";

    const title = document.createElement("span");
    title.className = "k";
    title.textContent = `${t("editor.asset.title")} (${formatDispOptionText(disp)})`;

    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.textContent = t("editor.asset.clear");

    head.append(title, clearBtn);

    const pickHint = document.createElement("div");
    pickHint.className = "asset-pick-hint";
    pickHint.textContent = t("editor.asset.pickHint");

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/jpeg,image/jpg,image/gif,image/webp,.jpg,.jpeg,.jfif,.webp,.gif";

    const infoGrid = document.createElement("div");
    infoGrid.className = "asset-info-grid";

    const fileInfoBox = document.createElement("div");
    fileInfoBox.className = "asset-info-box";
    const fileInfoTitle = document.createElement("div");
    fileInfoTitle.className = "asset-info-title";
    fileInfoTitle.textContent = t("editor.asset.fileInfoTitle");
    const fileInfoBody = document.createElement("div");
    fileInfoBody.className = "asset-info-body";
    fileInfoBox.append(fileInfoTitle, fileInfoBody);

    const ruleInfoBox = document.createElement("div");
    ruleInfoBox.className = "asset-info-box";
    const ruleInfoTitle = document.createElement("div");
    ruleInfoTitle.className = "asset-info-title";
    ruleInfoTitle.textContent = t("editor.asset.ruleInfoTitle");
    const ruleInfoBody = document.createElement("div");
    ruleInfoBody.className = "asset-info-body";
    ruleInfoBox.append(ruleInfoTitle, ruleInfoBody);

    infoGrid.append(fileInfoBox, ruleInfoBox);

    const refresh = () => {
      const asset = getLocalDispAsset(item);
      const left = [];
      fileInfoBox.classList.remove("asset-status-ok", "asset-status-bad", "asset-status-warn");
      if (!asset) {
        left.push(t("editor.asset.empty"));
      } else {
        const pathText = String(asset.sourceUrl || "").trim()
          ? String(asset.sourceUrl).trim()
          : asset.fromLocalPick
            ? t("editor.asset.localUploadPathHint", { name: asset.name || "-" })
            : (asset.name || "-");
        left.push(t("editor.asset.filePath", { path: pathText }));
        left.push(t("editor.asset.fileSize", { size: formatBytes(asset.size) }));
        left.push(t("editor.asset.fileType", { type: asset.mimeType || asset.format || "-" }));
        if (Number.isFinite(asset.frameCount)) left.push(t("editor.asset.frameCount", { count: asset.frameCount }));
        else left.push(t("editor.asset.frameUnknown"));
        const status = validateLocalAssetRule(rule, asset.frameCount);
        left.push(status.text);
        if (status.level === "ok") fileInfoBox.classList.add("asset-status-ok");
        else if (status.level === "bad") fileInfoBox.classList.add("asset-status-bad");
        else fileInfoBox.classList.add("asset-status-warn");
      }
      fileInfoBody.textContent = left.join("\n");

      const right = [];
      right.push(t("editor.asset.support"));
      right.push(getRuleText(rule));
      if (rule.mode === "pointer") right.push(t("editor.asset.pointerHint"));
      else right.push(t("editor.asset.applyHint"));
      ruleInfoBody.textContent = right.join("\n");

      clearBtn.disabled = !asset;
    };

    fileInput.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (alertIfLocalPickFileTooLarge(file)) {
        fileInput.value = "";
        refresh();
        return;
      }
      try {
        const asset = await loadLocalAssetFromFile(file);
        setLocalDispAsset(item, asset);
        item.image_addr = file.name || "";
        refreshItemListUi();
        renderWatchface();
        onLocalConfigEdited();
      } catch (err) {
        alert(t("alert.localAssetLoadFailed", { message: errorToText(err) }));
      } finally {
        fileInput.value = "";
        refresh();
      }
    });

    clearBtn.addEventListener("click", () => {
      clearLocalDispAsset(item);
      item.image_addr = "";
      refreshItemListUi();
      renderWatchface();
      refresh();
      onLocalConfigEdited();
    });

    refresh();
    wrap.append(head, pickHint, fileInput, infoGrid);
    return wrap;
  }

  function rebuildItemEditor() {
    refreshDispPicker = null;
    dom.itemEditor.innerHTML = "";
    if(sidebarBrowseMode==="local") checkDisplay(); else warnings.replaceChildren();
    const item = state.config.ItemList[state.selectedIndex];
    if (!item) {
      const tip = document.createElement("div");
      tip.className = "hint";
      tip.textContent = t("editor.tipSelectItem");
      dom.itemEditor.appendChild(tip);
      return;
    }
    const currentDisp = toNum(item.disp, 0);
    const isImageLikeDisp = IMAGE_DISP_IDS.has(currentDisp) || POINTER_DISP_IDS.has(currentDisp) || isLocalAssetDisp(currentDisp);
    const fontId = resolveItemFontId(item);
    const isImageFont = fontStore.isImageFont(fontId);

    const rotateSingleImage = ROTATE_SINGLE_IMAGE_DISP_IDS.has(currentDisp);
    editorFields.forEach((field) => {
      if(tf.component(currentDisp) && !["disp","x","y","w","h"].includes(field.key))return;
      if(field.key==="font" && !usesDisplayFont(item)) return;
      if(tf.definition(currentDisp) && field.key==="__preview_text__")return;
      if (
        field.key === "hier" &&
        !(IMAGE_DISP_IDS.has(currentDisp) || PHOTO_ALBUM_PREVIEW_DISP_IDS.has(currentDisp))
      )
        return;
      const hideByImageDisp =
        isImageLikeDisp &&
        IMAGE_EDITOR_HIDDEN_FIELDS.has(field.key) &&
        !(rotateSingleImage && (field.key === "sep" || field.key === "size"));
      if (hideByImageDisp) return;
      if (isImageFont && !IMAGE_FONT_EDITOR_VISIBLE_KEYS.has(field.key)) return;
      const wrap = document.createElement("label");
      wrap.className = "editor-field";
      if (field.full || field.key === "disp") wrap.classList.add("full");
      const k = document.createElement("span");
      k.className = "k";
      let keyLabel = t(field.labelKey);
      if (field.key === "hier") k.title = t("editor.hierTierHint");
      if (field.key === "disp") keyLabel += ` (${dispComment(toNum(item.disp, 0))})`;
      if (field.key === "font") {
        const meta = fontStore.getMeta(fontId);
        keyLabel += meta ? ` (${meta.name || t("common.unnamed")} #${meta.id})` : ` (#${fontId})`;
      }
      k.textContent = keyLabel;
      let input;
      let controlNode;
      if (field.key === "disp") {
        const picker = buildDispSelectForEditor(item.disp);
        input = picker.input;
        controlNode = picker.node;
      } else if (field.key === "alig") {
        input = buildAlignSelectForEditor(item.alig);
        controlNode = input;
      } else if (field.key === "hier") {
        input = document.createElement("select");
        input.dataset.key = "hier";
        const v = toNum(item.hier, 0);
        const tiers = [
          [0, "editor.hierTier0"],
          [1, "editor.hierTier1"],
          [2, "editor.hierTier2"]
        ];
        for (const [val, lk] of tiers) {
          const o = document.createElement("option");
          o.value = String(val);
          o.textContent = t(lk);
          input.appendChild(o);
        }
        input.value = String([0, 1, 2].includes(v) ? v : 0);
        controlNode = input;
      } else if (field.key === "font") {
        input = buildFontSelectForEditor(fontId);
        controlNode = input;
      } else if (field.key === "sep" && !rotateSingleImage) {
        const spacing = buildSepControlForEditor(item.sep);
        input = spacing.input;
        controlNode = spacing.node;
      } else if (field.type === "color-palette") {
        const c = buildColorPaletteInputForEditor(item[field.key]);
        input = c.input;
        controlNode = c.node;
      } else {
        input = document.createElement("input");
        input.type = field.type;
        input.dataset.key = field.key;
        if (field.key === "__preview_text__") {
          input.value = state.previewTextOverrides.get(state.selectedIndex) || "";
          const disp = toNum(item.disp, 0);
          if (IMAGE_DISP_IDS.has(disp) || POINTER_DISP_IDS.has(disp)) {
            input.placeholder = t("editor.previewText.imageHint");
          } else {
            input.placeholder = t("editor.previewText.default", { text: getPlaceholderText(disp, item) });
          }
        } else {
          input.value = item[field.key] ?? "";
        }
        controlNode = input;
      }
      if(tf.component(currentDisp) && ["w","h"].includes(field.key)) input.disabled=true;
      const onFieldChange = () => {
        const current = state.config.ItemList[state.selectedIndex];
        if (!current) return;
        if (field.key === "__preview_text__") {
          const val = input.value.trim();
          if (val) state.previewTextOverrides.set(state.selectedIndex, val);
          else state.previewTextOverrides.delete(state.selectedIndex);
        } else if (field.key === "disp") {
          const next=toNum(input.value,current.disp);
          if(tf.component(next) && !tf.component(current.disp)){
            try {tf.assignSlot(state.config.ItemList,current);} catch(error){alert(error.message);rebuildItemEditor();return;}
            current.angle=0;
          } else if(tf.component(current.disp) && !tf.component(next)) {
            current.item_id="item_"+crypto.randomUUID().slice(0,8);
          }
          current.disp=next;
          if (usesDisplayFont(current)) {
            const fonts = editorFonts();
            if (!fonts.has(Number(current.font))) current.font = defaultTextFont(fonts);
          }
        } else if (field.key === "hier") {
          current[field.key] = toNum(input.value, 0);
        } else if (field.key === "font") {
          if (!editorFonts().has(Number(input.value))) { rebuildItemEditor(); return; }
          current[field.key] = Number(input.value);
        } else if (field.key === "alig") {
          current[field.key] = toNum(input.value, toNum(current[field.key], 0));
        } else if (field.type === "number") {
          current[field.key] = toNum(input.value, 0);
        } else {
          current[field.key] = input.value;
          if (field.key === "color_1" || field.key === "color_2") {
            current[field.key] = ensureColorHex(current[field.key], field.key === "color_1" ? "#ffffff" : "#000000");
          }
        }
        syncItemIdList();
        refreshItemListUi();
        renderWatchface();
        onLocalConfigEdited();
        // 连续输入时不要重建表单，否则会丢焦点导致“只能输入一次”。
        // 仅在切换需要重排编辑项的字段后重建。
        if (field.key === "disp" || field.key === "font") {
          rebuildItemEditor();
        }
      };
      input.addEventListener(
        field.key === "font" || field.key === "disp" || field.key === "alig" || field.key === "hier"
          ? "change"
          : "input",
        onFieldChange
      );
      wrap.append(k, controlNode || input);
      dom.itemEditor.appendChild(wrap);
    });

    mountSettings({root:dom.itemEditor,config:state.config,item,api:divoomStoreJson,deviceId:resolveStoreApiDeviceId(),changed:()=>redrawSettings()});
    if(tf.component(currentDisp)||tf.album(currentDisp))return;
    const localAssetEditor = buildLocalAssetEditor(item);
    if (localAssetEditor) dom.itemEditor.appendChild(localAssetEditor);
  }

  function getPlaceholderText(disp, item, allowIdentifier=true) {
    const now = new Date();
    const hour2 = pad2(now.getHours());
    const min2 = pad2(now.getMinutes());
    const weekdayEn = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
    const weekdayCn = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
    const monEn = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

    if (APP_DATA_DISP_IDS.has(disp)) return "42";
    if (NETWORK_TEXT_DISP_IDS.has(disp)) return "NET:OK";
    if (disp >= 261 && disp < 280) return "SUB DIAL";

    switch (disp) {
      case 1:
        return pad2(now.getSeconds());
      case 2:
        return min2;
      case 3:
        return hour2;
      case 4:
        return `${hour2}:${min2}`;
      case 5:
        return `${hour2}:${min2}:${pad2(now.getSeconds())}`;
      case 406:
        return hour2[0];
      case 407:
        return hour2[1];
      case 408:
        return min2[0];
      case 409:
        return min2[1];
      case 6:
      case 37:
      case 170:
      case 195:
      case 213:
      case 214:
        return weekdayEn[now.getDay()];
      case 12:
        return weekdayCn[now.getDay()];
      case 7:
      case 196:
        return String(now.getFullYear());
      case 8:
      case 215:
      case 216:
        return pad2(now.getDate());
      case 9:
        return pad2(now.getMonth() + 1);
      case 15:
        return now.getHours() >= 12 ? "PM" : "AM";
      case 19:
      case 33:
      case 166:
        return "45dB";
      case 20:
      case 29:
        return "初五";
      case 21:
      case 30:
        return "甲辰";
      case 22:
      case 28:
        return "三月";
      case 23:
        return "谷雨";
      case 24:
        return "宜 出行";
      case 25:
        return "忌 熬夜";
      case 26:
        return "天秤座";
      case 27:
      case 180:
      case 194:
        return monEn[now.getMonth()];
      case 31:
        return ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"][now.getDay()];
      // DIVOOM_CLOCK_DISP_SUPPORT_TEMP_DIGIT：固件为纯数字分段，不包含 °C/°F 等单位
      case 32:
        return "23";
      // TEMP_DIGIT2：数字 + °（无 C/F）
      case 254:
        return "23°";
      // TEMP_DIGIT3：数字 + ℃ 或 ℉（设备按设定二选一）；预览示例用 ℃ 字符
      case 339:
        return "23℃";
      // DIVOOM_CLOCK_DISP_SUPPORT_HUMI_ONLY_NUM：仅湿度数值；百分号画在背景图上
      case 342:
        return "50";
      case 82:
      case 83:
      case 86:
      case 87:
      case 90:
      case 91:
      case 94:
      case 95:
      case 96:
      case 97:
      case 147:
      case 148:
      case 149:
      case 157:
      case 238:
      case 239:
        return "23°C";
      case 35:
        return "Divoom";
      case 36:
      case 158:
        return `${pad2(now.getMonth() + 1)}-${now.getFullYear()}`;
      case 39:
        return `${monEn[now.getMonth()]}.${pad2(now.getDate())}`;
      case 49:
      case 56:
      case 104:
      case 154:
      case 155:
      case 219:
      case 220:
        return "HELLO DIVOOM";
      case 51:
      case 109:
      case 198:
      case 202:
      case 203:
        return "12";
      case 53:
        return `${pad2(now.getDate())} ${monEn[now.getMonth()]} ${now.getFullYear()}`;
      case 54:
      case 81:
      case 85:
      case 89:
      case 93:
      case 240:
        return "Sunny";
      case 75:
      case 76:
        return `${pad2((now.getHours() + 8) % 24)}:${pad2(now.getMinutes())}`;
      case 77:
        return "TOKYO";
      case 80:
      case 84:
      case 88:
      case 92:
      case 169:
        return "FRI";
      case 101:
        return "甲辰年 三月初五";
      case 102:
        return "宜运动 忌拖延";
      case 103:
        return "三月 初五";
      case 153:
        return formatDate(now);
      case 156:
        return `${pad2(now.getMonth() + 1)}/${pad2(now.getDate())}`;
      case 176:
        return "06:08";
      case 177:
        return "18:42";
      case 178:
        return "Team Sync";
      case 179:
        return "10:00";
      case 182:
        return "ALARM";
      case 191:
        return "TIDE";
      case 193:
        return `${pad2(now.getMonth() + 1)}/${pad2(now.getDate())}/${String(now.getFullYear()).slice(-2)}`;
      case 199:
        return String(now.getHours());
      case 200:
        return String(now.getMinutes());
      case 201:
        return String(now.getSeconds());
      case 204:
        return "06:08 / 18:42";
      case 205:
        return "01:25:10";
      case 208:
      case 211:
      case 212:
      case 217:
        return "Waxing";
      case 241:
        return String(now.getDate());
      case 343:
        return `${monEn[now.getMonth()]}-${pad2(now.getDate())}-${weekdayEn[now.getDay()]}`;
      default:
        if (!allowIdentifier) return null;
        return item.item_id ? String(item.item_id) : `DISP_${disp}`;
    }
  }

  function drawBackground(ctx) {
    ctx.clearRect(0, 0, state.width, state.height);
    const g = ctx.createLinearGradient(0, 0, state.width, state.height);
    g.addColorStop(0, "#05080f");
    g.addColorStop(1, "#0c1220");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, state.width, state.height);
    if (!state.backgroundImage) return;
    const img = state.backgroundImage;
    const sw = img.width || 1;
    const sh = img.height || 1;
    const scale = Math.max(state.width / sw, state.height / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    const dx = (state.width - dw) / 2;
    const dy = (state.height - dh) / 2;
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  /**
   * PC 预览近似 LVGL divoom_lvgl_dial_menu_add_rotate_image_handle（mul_flag=0）：
   * angle→摆动幅度或 360°整圈；sep→rotate_time 周期(ms)；size→rotate_flag（固件映射 font_size）。
   */
  function computeRotateSingleImageAngleDeg(item, nowMs = Date.now()) {
    const angleVal = toNum(item.angle, 0);
    const rotateFlag = toNum(item.size ?? item.font_size, 0) !== 0;
    const periodMs = Math.max(300, toNum(item.sep, 4000));

    if (!angleVal) return 0;

    if (angleVal >= 359.5 && angleVal <= 360.5) {
      const frac = (nowMs % periodMs) / periodMs;
      let deg = frac * 360;
      if (!rotateFlag) deg = 360 - deg;
      return deg;
    }

    const omega = (2 * Math.PI) / periodMs;
    let deg = angleVal * Math.sin(nowMs * omega);
    if (rotateFlag) deg = -deg;
    return deg;
  }

  function getPointerDegree(disp, now = new Date()) {
    let deg = 0;
    if (disp === 131) {
      deg = ((now.getHours() % 12) + now.getMinutes() / 60) * 30;
    } else if (disp === 132) {
      deg = (now.getMinutes() + now.getSeconds() / 60) * 6;
    } else {
      deg = now.getSeconds() * 6;
    }
    return deg;
  }

  function loadPhotoAlbumDemoImages() {
    const urls = [1, 2, 3, 4].map((n) => withBase(`pic/${n}@1x.webp`));
    void Promise.all(
      urls.map(
        (url) =>
          new Promise((resolve) => {
            const img = new Image();
            img.decoding = "async";
            img.onload = () => resolve(img);
            img.onerror = () => resolve(null);
            img.src = url;
          })
      )
    ).then((imgs) => {
      photoAlbumDemoImages = imgs.filter(Boolean);
      renderWatchface();
    });
  }

  function drawImageContain(ctx, img, boxX, boxY, boxW, boxH) {
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    if (!iw || !ih) return;
    const scale = Math.min(boxW / iw, boxH / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = boxX + (boxW - dw) / 2;
    const dy = boxY + (boxH - dh) / 2;
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  function drawPhotoAlbumDemoPreview(ctx, item, disp) {
    if (!PHOTO_ALBUM_PREVIEW_DISP_IDS.has(disp)) return false;
    const imgs = photoAlbumDemoImages;
    if (!imgs.length) return false;
    let st = photoAlbumPreviewItemState.get(item);
    const now = Date.now();
    if (!st) {
      st = { lastSwitch: now, idx: Math.floor(Math.random() * imgs.length) };
      photoAlbumPreviewItemState.set(item, st);
    } else if (now - st.lastSwitch >= PHOTO_ALBUM_PREVIEW_ROTATE_MS) {
      st.lastSwitch = now;
      let nxt;
      if (imgs.length <= 1) {
        nxt = 0;
      } else {
        do {
          nxt = Math.floor(Math.random() * imgs.length);
        } while (nxt === st.idx);
      }
      st.idx = nxt;
    }
    const img = imgs[st.idx];
    if (!img?.naturalWidth) return false;
    const x = toNum(item.x, 0);
    const y = toNum(item.y, 0);
    const w = Math.max(8, toNum(item.w, 50));
    const h = Math.max(8, toNum(item.h, 50));
    ctx.fillStyle = colorToRgba(item.color_2, 0.12);
    ctx.fillRect(x, y, w, h);
    drawImageContain(ctx, img, x, y, w, h);
    return true;
  }

  function drawPointer(ctx, item, disp) {
    const now = new Date();
    const x = toNum(item.x, 0);
    const y = toNum(item.y, 0);
    const w = Math.max(8, toNum(item.w, 50));
    const h = Math.max(8, toNum(item.h, 50));
    const cx = x + w / 2;
    const cy = y + h / 2;
    const radius = Math.min(w, h) / 2;
    const deg = getPointerDegree(disp, now);
    const rad = (deg - 90) * Math.PI / 180;
    const ex = cx + Math.cos(rad) * (radius * 0.9);
    const ey = cy + Math.sin(rad) * (radius * 0.9);

    ctx.strokeStyle = colorToRgba(item.color_1, 1);
    ctx.lineWidth = Math.max(2, Math.round(toNum(item.size, 18) / 12));
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    ctx.fillStyle = colorToRgba(item.color_2, 0.8);
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2, ctx.lineWidth), 0, Math.PI * 2);
    ctx.fill();
  }

  function drawLocalDispAsset(ctx, item, disp) {
    if (!isLocalAssetDisp(disp)) return false;
    const asset = getLocalDispAsset(item);
    if (!asset?.image) return false;
    const now = new Date();
    const frames = Array.isArray(asset.frames) && asset.frames.length ? asset.frames : null;
    const frameSource = frames
      ? (frames[resolveFrameIndexForDisp(disp, frames.length, now)] || frames[0] || asset.image)
      : asset.image;
    const x = toNum(item.x, 0);
    const y = toNum(item.y, 0);
    const w = Math.max(8, toNum(item.w, 50));
    const h = Math.max(8, toNum(item.h, 50));
    if (disp === 131 || disp === 132 || disp === 233) {
      const deg = getPointerDegree(disp, now);
      const cx = x + w / 2;
      const cy = y + h / 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(deg * Math.PI / 180);
      ctx.drawImage(frameSource, -w / 2, -h / 2, w, h);
      ctx.restore();
      return true;
    }
    if (ROTATE_SINGLE_IMAGE_DISP_IDS.has(disp)) {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const deg = computeRotateSingleImageAngleDeg(item, now.getTime());
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((deg * Math.PI) / 180);
      ctx.drawImage(frameSource, -w / 2, -h / 2, w, h);
      ctx.restore();
      return true;
    }
    ctx.drawImage(frameSource, x, y, w, h);
    return true;
  }

  function drawImagePlaceholder(ctx, item, disp, labelText) {
    const x = toNum(item.x, 0);
    const y = toNum(item.y, 0);
    const w = Math.max(12, toNum(item.w, 60));
    const h = Math.max(12, toNum(item.h, 60));
    ctx.fillStyle = colorToRgba(item.color_2, 0.28);
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(122,173,255,0.85)";
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.setLineDash([]);
    ctx.fillStyle = colorToRgba(item.color_1, 1);
    const title = labelText || `IMG ${disp}`;
    ctx.font = `${Math.max(10, Math.floor(Math.min(h * 0.28, 18)))}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(title, x + w / 2, y + h / 2);
    if (item.image_addr) {
      ctx.fillStyle = "rgba(210,226,255,0.85)";
      ctx.font = "11px monospace";
      ctx.fillText(basename(item.image_addr), x + w / 2, y + h - 10);
    }
  }

  function resolveTextBackgroundFill(item) {
    // Keep canvas preview closer to device behavior: text background is opt-in.
    const enabled = toNum(
      item.bg_fill ?? item.fill_bg ?? item.preview_bg_fill ?? item.previewFillBg,
      0
    ) === 1;
    if (!enabled) return null;
    const alpha = clamp(
      toNum(item.bg_alpha ?? item.fill_alpha ?? item.preview_bg_alpha, 22) / 100,
      0,
      1
    );
    if (alpha <= 0) return null;
    return {
      color: ensureColorHex(item.color_2, "#000000"),
      alpha
    };
  }

  function canPreviewLayer(layer) {
    const disp=Number(layer.disp);
    return PHOTO_ALBUM_PREVIEW_DISP_IDS.has(disp) || POINTER_DISP_IDS.has(disp) || (!IMAGE_DISP_IDS.has(disp) && !tf.component(disp) &&
      !!getPlaceholderText(disp,layer,false));
  }

  function drawComponentLayer(ctx, layer) {
    const disp = Number(layer.disp);
    ctx.save();
    ctx.globalAlpha *= clamp(toNum(layer.transp,100),0,100)/100;
    if (PHOTO_ALBUM_PREVIEW_DISP_IDS.has(disp)) drawPhotoAlbumDemoPreview(ctx,layer,disp);
    else if (POINTER_DISP_IDS.has(disp)) drawPointer(ctx,layer,disp);
    else if (!IMAGE_DISP_IDS.has(disp) && !tf.component(disp)) {
      const text=getPlaceholderText(disp,layer,false);
      if(text) drawTextItem(ctx,layer,disp,text);
    }
    ctx.restore();
  }

  function drawTextItem(ctx, item, disp, text) {
    const x = toNum(item.x, 0);
    const y = toNum(item.y, 0);
    const w = Math.max(8, toNum(item.w, 120));
    const h = Math.max(8, toNum(item.h, 40));
    const angle = toNum(item.angle, 0);
    const fontId = resolveItemFontId(item);
    const fontSize = Math.max(8, toNum(item.size ?? item.font_size, Math.min(60, Math.round(h * 0.8))));
    const isImageFont = fontStore.isImageFont(fontId);
    const spacingPx = normalizeCharSpacing(item.sep, 0);
    const color1 = ensureColorHex(item.color_1, "#ffffff");
    const textBackgroundFill = isImageFont ? null : resolveTextBackgroundFill(item);

    const drawMain = () => {
      if (isImageFont) {
        fontStore.drawImageFontText(ctx, text, item, { x, y, w, h }, fontId);
        return;
      }
      if (textBackgroundFill) {
        ctx.fillStyle = colorToRgba(textBackgroundFill.color, textBackgroundFill.alpha);
        ctx.fillRect(x, y, w, h);
      }

      const family = fontStore.getFamily(fontId);
      const align = guessAlign(item.alig ?? item.align);
      ctx.font = `${fontSize}px ${family ? `"${family}"` : "sans-serif"}`;
      ctx.fillStyle = colorToRgba(color1, 1);
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      let tx = x + 2;
      const ty = y + h / 2;

      if (MULTI_LINE_DISP_IDS.has(disp) && text.length > 12) {
        const lines = wrapTextByWidth(ctx, text, Math.max(12, w - 6), spacingPx);
        const lineH = Math.max(12, fontSize * 1.12);
        const startY = y + (h - lineH * lines.length) / 2 + lineH / 2;
        lines.forEach((line, i) => {
          const lw = spacingPx === 0 ? ctx.measureText(line).width : measureTextWithSpacing(ctx, line, spacingPx);
          let lineX = x + 2;
          if (align === "center") lineX = x + Math.max(0, (w - lw) / 2);
          if (align === "right") lineX = x + Math.max(0, w - lw - 2);
          if (spacingPx === 0) ctx.fillText(line, lineX, startY + i * lineH);
          else drawTextWithSpacing(ctx, line, lineX, startY + i * lineH, spacingPx);
        });
      } else {
        if (spacingPx === 0) {
          if (align === "center") tx = x + w / 2;
          if (align === "right") tx = x + w - 2;
          ctx.textAlign = align;
          ctx.fillText(text, tx, ty);
        } else {
          const lw = measureTextWithSpacing(ctx, text, spacingPx);
          if (align === "center") tx = x + Math.max(0, (w - lw) / 2);
          if (align === "right") tx = x + Math.max(0, w - lw - 2);
          drawTextWithSpacing(ctx, text, tx, ty, spacingPx);
        }
      }
    };

    if (angle !== 0) {
      const cx = x + w / 2;
      const cy = y + h / 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle * Math.PI / 180);
      ctx.translate(-cx, -cy);
      drawMain();
      ctx.restore();
    } else {
      drawMain();
    }
  }

  /** 画布选中高亮矩形（与各分支绘制用到的 x/y/w/h 一致）。 */
  function outlineBoxForCanvasItem(item, disp) {
    const x = toNum(item.x, 0);
    const y = toNum(item.y, 0);
    const d = toNum(disp, 0);
    if (POINTER_DISP_IDS.has(d)) {
      return {
        x,
        y,
        w: Math.max(8, toNum(item.w, 50)),
        h: Math.max(8, toNum(item.h, 50))
      };
    }
    if (IMAGE_DISP_IDS.has(d) || toNum(item.image_id, 0) > 0 || !!item.image_addr) {
      return {
        x,
        y,
        w: Math.max(12, toNum(item.w, 60)),
        h: Math.max(12, toNum(item.h, 60))
      };
    }
    return {
      x,
      y,
      w: Math.max(8, toNum(item.w, 120)),
      h: Math.max(8, toNum(item.h, 40))
    };
  }

  /**
   * 本地「我的设计」下选中项：更明显的高亮描边（不依赖元素半透明 transp）。
   */
  function drawCanvasItemSelectionHighlight(ctx, item, disp) {
    const pad = 5;
    const { x, y, w, h } = outlineBoxForCanvasItem(item, disp);
    const px = x - pad;
    const py = y - pad;
    const pw = w + pad * 2;
    const ph = h + pad * 2;

    ctx.save();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    ctx.fillStyle = "rgba(77,154,247,0.22)";
    ctx.fillRect(px, py, pw, ph);

    ctx.strokeStyle = "rgba(41,132,229,0.98)";
    ctx.lineWidth = 5;
    ctx.lineJoin = "round";
    ctx.strokeRect(px + 2.5, py + 2.5, pw - 5, ph - 5);

    ctx.strokeStyle = "rgba(240,251,255,0.95)";
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 8, py + 8, pw - 16, ph - 16);

    if(!tf.component(disp)){
      const scale=state.width/(dom.canvas.clientWidth||state.width);
      ctx.lineWidth=1.5*scale;
      ctx.fillStyle="#fff";
      ctx.strokeStyle="#1268bc";
      for(const grip of grips({x,y,w,h},scale)){
        ctx.beginPath();
        ctx.arc(grip.x,grip.y,4*scale,0,Math.PI*2);
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  function wrapTextByWidth(ctx, text, maxWidth, spacingPx = 0) {
    const chars = [...text];
    const lines = [];
    let cur = "";
    for (const ch of chars) {
      const next = cur + ch;
      const nextWidth = spacingPx === 0 ? ctx.measureText(next).width : measureTextWithSpacing(ctx, next, spacingPx);
      if (nextWidth > maxWidth && cur) {
        lines.push(cur);
        cur = ch;
      } else {
        cur = next;
      }
    }
    if (cur) lines.push(cur);
    return lines.slice(0, 6);
  }

  /** 画布叠加顺序（与分层字段 hier 对齐）：1 最底层 → 0 默认中层 → 2 最顶层；同层内保持 ItemList 顺序。 */
  function hierPaintSortKey(item, stableIdx) {
    const h = toNum(item?.hier, 0);
    let tier = 1;
    if (h === 1) tier = 0;
    else if (h === 2) tier = 2;
    return { tier, stableIdx };
  }

  function paintOrder(list) {
    return list.map((item, idx) => ({ item, idx })).sort((a, b) => {
      const ka = hierPaintSortKey(a.item, a.idx);
      const kb = hierPaintSortKey(b.item, b.idx);
      if (ka.tier !== kb.tier) return ka.tier - kb.tier;
      return ka.stableIdx - kb.stableIdx;
    });

  }

  function renderWatchface({ selection = true } = {}) {
    dom.canvas.width = state.width;
    dom.canvas.height = state.height;
    drawBackground(watchCtx);
    const list = state.config.ItemList || [];
    for (const { item, idx } of paintOrder(list)) {
      const disp = toNum(item.disp, 0);
      if (!isVisibleDisp(disp)) continue;
      const alpha = clamp(toNum(item.transp, 100) / 100, 0, 1);
      watchCtx.save();
      watchCtx.globalAlpha = alpha;
      const setting=tf.lookup(state.config,item);
      if ((tf.component(disp)||tf.album(disp)) && drawSettingPreview(watchCtx,item,setting,()=>renderWatchface(),drawComponentLayer,canPreviewLayer)) {
        // Selected catalog image is already drawn.
      } else if(tf.component(disp)) {
        drawImagePlaceholder(watchCtx,item,disp,"选择组件");
      } else if (POINTER_DISP_IDS.has(disp)) {
        if (!drawLocalDispAsset(watchCtx, item, disp)) drawPointer(watchCtx, item, disp);
      } else if (IMAGE_DISP_IDS.has(disp) || item.image_id > 0 || !!item.image_addr) {
        if (!(PHOTO_ALBUM_PREVIEW_DISP_IDS.has(disp) && drawPhotoAlbumDemoPreview(watchCtx, item, disp))) {
          if (!drawLocalDispAsset(watchCtx, item, disp)) {
            const lbl = item.image_addr ? `IMG ${disp}` : `PLACEHOLDER ${disp}`;
            drawImagePlaceholder(watchCtx, item, disp, lbl);
          }
        }
      } else {
        const txt = setting?.ItemType === 0 ? setting.ItemValue : state.previewTextOverrides.get(idx) || getPlaceholderText(disp, item);
        drawTextItem(watchCtx, item, disp, txt);
      }
      watchCtx.restore();
    }

    /** 选中框最后绘制，盖住所有元素（不受 hier 叠放顺序遮挡）。 */
    if (
      selection && sidebarBrowseMode === "local" &&
      state.selectedIndex >= 0 &&
      state.selectedIndex < list.length
    ) {
      const sel = list[state.selectedIndex];
      if (sel && isVisibleDisp(sel.disp)) {
        drawCanvasItemSelectionHighlight(watchCtx, sel, toNum(sel.disp, 0));
      }
    }

    applyCanvasZoom();
    renderFontPreview();
  }

  function ensurePreviewStageResizeObserver() {
    if (previewStageResizeObs || typeof ResizeObserver === "undefined" || !dom.previewStage) return;
    previewStageResizeObs = new ResizeObserver(() => {
      if (sidebarBrowseMode !== "template") return;
      requestAnimationFrame(() => {
        if (sidebarBrowseMode !== "template") return;
        applyCanvasZoom();
      });
    });
    previewStageResizeObs.observe(dom.previewStage);
  }

  function applyTemplatePreviewFit() {
    const stage = dom.previewStage;
    const canvas = dom.canvas;
    if (!stage || !canvas || !state.width || !state.height) return;
    const cs = window.getComputedStyle(stage);
    const padX =
      (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const padY =
      (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    const cr = stage.getBoundingClientRect();
    let availW = cr.width - padX;
    let availH = cr.height - padY;
    if (availW < 40 || availH < 40) {
      const zFallback = 22;
      canvas.style.width = `${Math.round(state.width * (zFallback / 100))}px`;
      canvas.style.height = `${Math.round(state.height * (zFallback / 100))}px`;
      return;
    }
    const zw = (availW / state.width) * 100;
    const zh = (availH / state.height) * 100;
    const z = clamp(Math.min(zw, zh), 10, 100);
    canvas.style.width = `${Math.round(state.width * (z / 100))}px`;
    canvas.style.height = `${Math.round(state.height * (z / 100))}px`;
  }

  function applyCanvasZoom() {
    if (sidebarBrowseMode === "template") {
      applyTemplatePreviewFit();
      return;
    }
    const z = clamp(toNum(state.zoom, 55), 20, 220);
    dom.canvas.style.width = `${Math.round(state.width * z / 100)}px`;
    dom.canvas.style.height = `${Math.round(state.height * z / 100)}px`;
    dom.txtZoom.textContent = `${Math.round(z)}%`;
  }

  function matchesFontFilter(meta, keyword) {
    if (!keyword) return true;
    const parts = keyword.toLowerCase().split(/\s+/).filter(Boolean);
    if (!parts.length) return true;
    const typeTag = toNum(meta.type, 1) === 0 ? "img type0" : "ttf type1";
    const haystack = [
      String(meta.id),
      String(meta.name || ""),
      String(meta.url || ""),
      String(meta.charset || ""),
      typeTag
    ].join(" ").toLowerCase();
    return parts.every((p) => haystack.includes(p));
  }

  function refreshBuiltinFontList() {
    if (!dom.builtinFontList || !dom.selectFontPreview) return;
    const all = fontStore.getAllMetas();
    const keyword = String(dom.inputFontFilter?.value || "").trim();
    const filtered = all.filter((meta) => matchesFontFilter(meta, keyword));
    const activeId = String(dom.selectFontPreview.value || "");
    dom.builtinFontList.innerHTML = "";
    if (!filtered.length) {
      const empty = document.createElement("div");
      empty.className = "builtin-font-empty";
      empty.textContent = all.length ? t("font.empty.filtered") : t("font.empty.meta");
      dom.builtinFontList.appendChild(empty);
      return;
    }
    for (const meta of filtered) {
      const row = document.createElement("div");
      row.className = "builtin-font-row";
      if (String(meta.id) === activeId) row.classList.add("active");
      const loaded = fontStore.fontFileById.has(meta.id) ? "✔" : "…";
      const idEl = document.createElement("span");
      idEl.className = "builtin-font-id";
      idEl.textContent = `#${meta.id}`;
      const metaEl = document.createElement("span");
      metaEl.className = "builtin-font-meta";
      metaEl.textContent = `${toNum(meta.type, 1) === 0 ? "[IMG]" : "[TTF]"} ${meta.name || `(${t("common.unnamed")})`} ${loaded}`;
      row.append(idEl, metaEl);
      row.addEventListener("click", () => {
        dom.selectFontPreview.value = String(meta.id);
        refreshBuiltinFontList();
        renderFontPreview();
      });
      dom.builtinFontList.appendChild(row);
    }
  }

  function refreshFontPreviewSelect() {
    if (!dom.selectFontPreview) return;
    const old = dom.selectFontPreview.value;
    dom.selectFontPreview.innerHTML = "";
    const list = fontStore.getAllMetas();
    if (!list.length) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = t("font.select.noMeta");
      dom.selectFontPreview.appendChild(opt);
      refreshBuiltinFontList();
      return;
    }
    for (const meta of list) {
      const opt = document.createElement("option");
      opt.value = String(meta.id);
      const loaded = fontStore.fontFileById.has(meta.id);
      opt.textContent = `${meta.id} ${meta.type === 0 ? "[IMG]" : "[TTF]"} ${meta.name || ""} ${loaded ? "✔" : "…"}`;
      dom.selectFontPreview.appendChild(opt);
    }
    if ([...dom.selectFontPreview.options].some((o) => o.value === old)) {
      dom.selectFontPreview.value = old;
    } else if (dom.selectFontPreview.options.length > 0) {
      dom.selectFontPreview.selectedIndex = 0;
    }
    refreshBuiltinFontList();
  }

  function renderFontPreview() {
    if (!fontPreviewCtx || !dom.fontPreviewCanvas || !dom.selectFontPreview || !dom.inputFontPreviewText) return;
    const ctx = fontPreviewCtx;
    const w = dom.fontPreviewCanvas.width;
    const h = dom.fontPreviewCanvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#0a111f";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#2e3f61";
    ctx.strokeRect(0.5, 0.5, w - 1, h - 1);

    const id = toNum(dom.selectFontPreview.value, NaN);
    const text = dom.inputFontPreviewText.value || "0123456789";
    if (!Number.isFinite(id)) {
      ctx.fillStyle = "#8fa5ce";
      ctx.font = "14px sans-serif";
      ctx.fillText(t("font.preview.waitCfg"), 12, 26);
      return;
    }

    const meta = fontStore.getMeta(id);
    if (!meta) {
      ctx.fillStyle = "#ff9aa8";
      ctx.font = "14px sans-serif";
      ctx.fillText(t("font.preview.metaMissing"), 12, 26);
      return;
    }

    const item = {
      font: id,
      size: 44,
      alig: 4,
      color_1: "#ffffff",
      color_2: "#000000",
      transp: 100
    };
    const isImageFontPreview = toNum(meta.type, 1) === 0;
    if (isImageFontPreview) {
      fontStore.drawImageFontText(ctx, text, item, { x: 12, y: 36, w: w - 24, h: 64 });
    } else {
      const family = fontStore.getFamily(id);
      ctx.font = `44px ${family ? `"${family}"` : "sans-serif"}`;
      ctx.fillStyle = "#f2f7ff";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(text, 12, 70);
    }

    ctx.fillStyle = "#9fb2d8";
    ctx.font = "12px monospace";
    const charset = meta.charset ? `charset=${meta.charset}` : "charset=<none>";
    ctx.fillText(`id=${meta.id} type=${meta.type} ${charset}`, 12, 110);
  }

  async function loadFontInfoJsonForSync() {
    const paths = [withBase("font/font_info.cfg"), "font/font_info.cfg"];
    try {
      return await loadFirstJson(paths);
    } catch {
      return null;
    }
  }

  async function checkLocalFontBinExists(fontId) {
    const fileNum = toNum(fontId, NaN) + 1;
    if (!Number.isFinite(fileNum) || fileNum <= 0) return false;
    const bases =
      Array.isArray(runtime.fontBasePaths) && runtime.fontBasePaths.length
        ? runtime.fontBasePaths
        : [withBase("font/")];
    for (const base of bases) {
      for (const name of [`${fileNum}.bin`, `${fileNum}.BIN`]) {
        try {
          const url = `${ensureSlash(base)}${name}`;
          const res = await fetch(url, { method: "HEAD", cache: "no-store" });
          if (res.ok) return true;
        } catch {
          /* try next */
        }
      }
    }
    return false;
  }

  async function loadDefaultFontConfigs() {
    try {
      const cfgCandidates = [];
      const pushUnique = (list, value) => {
        if (!value) return;
        if (!list.includes(value)) list.push(value);
      };
      const staticCfg = [
        withBase("font/font_info.cfg"),
        "./font/font_info.cfg",
        "font/font_info.cfg",
        "./html/font/font_info.cfg",
        "../font/font_info.cfg",
        "../html/font/font_info.cfg",
        "/font/font_info.cfg",
        "/html/font/font_info.cfg"
      ];
      staticCfg.forEach((p) => pushUnique(cfgCandidates, p));
      try {
        pushUnique(cfgCandidates, new URL(withBase("font/font_info.cfg"), window.location.origin + BASE_URL).toString());
        pushUnique(cfgCandidates, new URL("./font/font_info.cfg", window.location.href).toString());
        pushUnique(cfgCandidates, new URL("./html/font/font_info.cfg", window.location.href).toString());
        pushUnique(cfgCandidates, new URL("../font/font_info.cfg", window.location.href).toString());
        pushUnique(cfgCandidates, new URL("../html/font/font_info.cfg", window.location.href).toString());
      } catch (e) {
        // ignore url build errors
      }

      let appScript = null;
      try {
        appScript = Array.from(document.scripts || []).find((s) => /\/(main|app)\.js(\?|$)/.test(s.src || ""));
      } catch (e) {
        fontStore.log(`读取 document.scripts 失败: ${errorToText(e)}`);
      }
      if (appScript?.src) {
        const base = appScript.src.replace(/\/(main|app)\.js(\?.*)?$/, "/");
        pushUnique(cfgCandidates, `${base}font/font_info.cfg`);
        pushUnique(cfgCandidates, `${base}../font/font_info.cfg`);
      }

      fontStore.log(`字体配置调试: location=${window.location.href}`);
      fontStore.log(`[font_info] 候选路径数量: ${cfgCandidates.length}`);
      const result = await loadFirstJsonWithTrace(cfgCandidates, (line) => fontStore.log(`[font_info] ${line}`));

      let loaded = false;
      let count = 0;
      if (result.data) {
        try {
          count = fontStore.parseFontListLike(result.data);
          loaded = count > 0;
        } catch (e) {
          fontStore.log(`font_info.cfg 解析失败: ${errorToText(e)}`);
        }
      }

      if (loaded) {
        runtime.fontCfgPath = result.path;
        const baseFromCfg = fontBaseFromCfgPath(result.path);
        if (baseFromCfg) {
          runtime.fontBasePaths = [baseFromCfg, ...runtime.fontBasePaths.filter((p) => p !== baseFromCfg)];
          fontStore.log(`字体文件基路径: ${baseFromCfg}`);
        }
        fontStore.log(`已读取字体配置(${count}条): ${result.path} [${result.via}]（字体文件按 ID+1.BIN 规则映射）`);
      } else {
        if (result.data) {
          fontStore.log("font_info.cfg 已读取，但未找到有效 FontList 数组。");
        }
        if (window.location.protocol === "file:") {
          fontStore.log("当前是 file:// 协议，浏览器通常会拦截跨文件读取；请改用本地 HTTP 打开页面。");
        }
        fontStore.log("未读取到 html/font/font_info.cfg。请优先用本地 HTTP 打开页面，或确认预览环境可访问该文件。");
      }
    } catch (e) {
      fontStore.log(`loadDefaultFontConfigs 异常中断: ${errorToText(e)}`);
    }
  }

  function onAddItem() {
    const idx = state.config.ItemList.length;
    state.config.ItemList.push(createDefaultItem(idx));
    syncItemIdList();
    state.selectedIndex = idx;
    refreshItemListUi();
    rebuildItemEditor();
    renderWatchface();
    onLocalConfigEdited();
  }

  function onDupItem() {
    if (state.selectedIndex < 0) return;
    const src = state.config.ItemList[state.selectedIndex];
    if (!src || tf.component(src.disp)) return;
    const clone = normalizeItem({ ...src, item_id: `${src.item_id || "item"}_copy` }, state.config.ItemList.length);
    clone.y += 20;
    state.config.ItemList.push(clone);
    syncItemIdList();
    state.selectedIndex = state.config.ItemList.length - 1;
    refreshItemListUi();
    rebuildItemEditor();
    renderWatchface();
    onLocalConfigEdited();
  }

  function onDeleteItem() {
    if (state.selectedIndex < 0) return;
    const deleted = state.config.ItemList[state.selectedIndex];
    if (deleted) clearLocalDispAsset(deleted);
    state.config.ItemList.splice(state.selectedIndex, 1);
    state.previewTextOverrides.delete(state.selectedIndex);
    const remap = new Map();
    for (const [k, v] of state.previewTextOverrides.entries()) {
      remap.set(k > state.selectedIndex ? k - 1 : k, v);
    }
    state.previewTextOverrides = remap;
    state.selectedIndex = Math.min(state.selectedIndex, state.config.ItemList.length - 1);
    syncItemIdList();
    refreshItemListUi();
    rebuildItemEditor();
    renderWatchface();
    onLocalConfigEdited();
  }

  function moveItem(step) {
    const idx = state.selectedIndex;
    const list = state.config.ItemList;
    if (idx < 0 || idx >= list.length) return;
    const visible = visibleItems();
    const target = list.indexOf(visible[visible.indexOf(list[idx]) + step]);
    if (target < 0 || target >= list.length) return;
    const tmp = list[idx];
    list[idx] = list[target];
    list[target] = tmp;
    state.selectedIndex = target;
    syncItemIdList();
    refreshItemListUi();
    rebuildItemEditor();
    renderWatchface();
    onLocalConfigEdited();
  }

  function syncRequestInputs(report = false) {
    const url = dom.requestUrl.value.trim();
    const raw = dom.requestTime.value.trim();
    const seconds = raw ? Number(raw) : DEFAULT_REQUEST_INTERVAL;
    const validUrl = isRequestUrl(url);
    const validTime = !raw || (/^[0-9]+$/.test(raw) && isRequestInterval(seconds));
    dom.requestUrl.setCustomValidity(validUrl ? "" : t("request.error.url"));
    dom.requestTime.setCustomValidity(validTime ? "" : t("request.error.time"));
    if (!validUrl || !validTime) {
      if (report) (validUrl ? dom.requestTime : dom.requestUrl).reportValidity();
      return false;
    }

    const previous = readExternalRequest(state.config);
    if (url || previous.url !== undefined) {
      if (previous.url !== url || previous.seconds !== seconds) {
        writeExternalRequest(state.config, url, seconds);
        onLocalConfigEdited();
      }
    } else if (raw && state.config.RequestTime !== seconds) {
      state.config.RequestTime = seconds;
      onLocalConfigEdited();
    } else if (!raw && Object.hasOwn(state.config, "RequestTime")) {
      delete state.config.RequestTime;
      onLocalConfigEdited();
    }
    return true;
  }

  function bindEvents() {
    wireLocalWatchDialogs();
    refreshDesktopUpdateUi = wireDesktopUpdateUi({
      t, editorPanels: [dom.mainLayout, document.querySelector(".topbar")],
      prepareInstall: async () => {
        if (lanSubmitBusy || isWorkspaceDirtyUnsaved()) return false;
        if (isWorkspaceDirtyVsBaseline()) await flushPersistActiveWorkspace();
        return !isWorkspaceDirtyVsBaseline();
      }
    });
    wireAboutAdminUi();

    for (const input of [dom.requestUrl, dom.requestTime]) {
      input.addEventListener("input", () => syncRequestInputs());
      input.addEventListener("change", () => syncRequestInputs(true));
    }
    byId("btn-request-help").addEventListener("click", () => {
      const sample = {
        AppName: "Environment",
        DispData: [{ AppTitle: "Temperature", AppData: "23°C" }]
      };
      setNodeText(byId("request-help-http-example"), JSON.stringify(sample, null, 2));
      setNodeText(byId("request-help-local-example"), JSON.stringify({
        Command: "Device/UpdatePCParaInfo", ReturnCode: 0,
        DeviceId: 123456789, ClockId: 60001, ...sample
      }, null, 2));
      dom.requestHelp.showModal();
    });

    if (dom.appModeLocal) {
      dom.appModeLocal.addEventListener("click", () => {
        void activateSidebarLocalEdit();
      });
    }
    if (dom.appModeTemplate) {
      dom.appModeTemplate.addEventListener("click", () => {
        void activateSidebarTemplateBrowse();
      });
    }
    if (dom.btnApplyTemplate) {
      dom.btnApplyTemplate.addEventListener("click", () => {
        void applyTemplateDraftToNamedLocalWatchface();
      });
    }

    if (dom.btnNewWatchface) {
      dom.btnNewWatchface.addEventListener("click", () => {
        void startNewBlankWatchface();
      });
    }
    dom.btnImportWatchface?.addEventListener("click", () => dom.inputImportWatchfaceJson?.click());
    dom.inputImportWatchfaceJson?.addEventListener("change", async (event) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file || dom.btnImportWatchface.disabled) return;
      dom.btnImportWatchface.disabled = true;
      try {
        await importWatchfaceFromFile(file);
      } catch (error) {
        showLanCenteredMessage(t("localWatch.import.failed", { message: errorToText(error) }));
      } finally {
        dom.btnImportWatchface.disabled = false;
      }
    });

    if (dom.selectTemplateCategory) {
      dom.selectTemplateCategory.addEventListener("change", () => {
        const nextClassifyId = toNum(dom.selectTemplateCategory.value, NaN);
        void selectTemplateClassify(nextClassifyId, { previewFirst: true });
      });
    }

    dom.inputZoom.addEventListener("input", () => {
      state.zoom = clamp(toNum(dom.inputZoom.value, 55), 20, 220);
      applyCanvasZoom();
    });

    dom.inputBgFile.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (alertIfLocalPickFileTooLarge(file)) {
        if (dom.inputBgFile) dom.inputBgFile.value = "";
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          clearBackgroundObjectUrl();
          state.backgroundImage = img;
          state.backgroundName = file.name;
          state.backgroundSourceLabel = t("ui.bg.localFileHint", { name: file.name });
          refreshBackgroundSourceLabel();
          renderWatchface();
          fontStore.log(t("log.backgroundLoaded", { name: file.name }));
          onLocalConfigEdited();
        };
        img.onerror = () => alert(t("alert.backgroundLoadFailed"));
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });

    dom.btnClearBg.addEventListener("click", () => {
      clearBackgroundObjectUrl();
      state.backgroundImage = null;
      state.backgroundName = "";
      state.backgroundSourceLabel = "";
      delete state.config.DeviceImageUrl;
      if (dom.inputBgFile) dom.inputBgFile.value = "";
      refreshBackgroundSourceLabel();
      renderWatchface();
      onLocalConfigEdited();
    });

    if (dom.inputFontFilter) {
      dom.inputFontFilter.addEventListener("input", refreshBuiltinFontList);
    }
    if (dom.selectFontPreview) {
      dom.selectFontPreview.addEventListener("change", () => {
        refreshBuiltinFontList();
        renderFontPreview();
      });
    }
    if (dom.inputFontPreviewText) {
      dom.inputFontPreviewText.addEventListener("input", renderFontPreview);
    }

    if (dom.selectLang) {
      dom.selectLang.addEventListener("change", () => {
        applyLanguage(dom.selectLang.value, true);
      });
    }

    dom.btnAddItem.addEventListener("click", onAddItem);
    dom.btnDupItem.addEventListener("click", onDupItem);
    dom.btnDelItem.addEventListener("click", onDeleteItem);
    dom.btnItemUp.addEventListener("click", () => moveItem(-1));
    dom.btnItemDown.addEventListener("click", () => moveItem(1));

    if (dom.btnDismissFileBanner && dom.fileProtocolBanner) {
      dom.btnDismissFileBanner.addEventListener("click", () => {
        dom.fileProtocolBanner.hidden = true;
      });
    }

    wireLanDeviceUi();
    wireLanUi();
    wireTemplateSyncUi();
    wireFontSyncUi();
  }

  async function warnIfFileProtocolBlocked() {
    if (location.protocol !== "file:") return;
    try {
      const u = withBase("font/font_info.cfg");
      const r = await fetch(u, { cache: "no-store" });
      if (!r.ok) throw new Error("bad");
      const ct = (r.headers.get("content-type") || "").toLowerCase();
      if (ct.includes("text/html")) throw new Error("html");
      try {
        if (r.body?.cancel) await r.body.cancel();
      } catch (e) {
        /* ignore */
      }
    } catch (e) {
      if (dom.fileProtocolBanner) dom.fileProtocolBanner.hidden = false;
    }
  }

  async function init() {
    syncTemplateDomRefs();
    currentLanguageEnum = resolveInitialLanguageEnum();
    setLanguage(currentLanguageEnum, false);
    currentLanguageEnum = getLanguage();
    rebuildLanguageSelector();
    applyStaticI18n();
    rebuildTemplateClassifyRows();

    bindEvents();
    ensurePreviewStageResizeObserver();
    void refreshLanDeviceListUi({ silent: true });
    applyCanvasZoom();
    refreshFontPreviewSelect();
    refreshTemplateListUi();
    fontStore.log(t("log.uiBuildVersion", { tag: APP_BUILD_TAG }));
    refreshBackgroundSourceLabel();
    loadPhotoAlbumDemoImages();
    loadDefaultFontConfigs();
    await loadTemplateConfigIds();

    await ensureBundledStarterWatchfaceIfLibraryEmpty();

    const rec = preferredLocalRecord(getLastActiveId());
    if (rec) {
      activeLocalWatchfaceId = rec.id;
      await restoreWorkspaceFromRecord(rec);
      namingPromptDismissed = true;
    } else {
      activeLocalWatchfaceId = "";
      applyConfig(
        {
          ClockId: 0,
          NameCn: t("ui.default.untitled"),
          NameEn: "Untitled",
          ItemList: [createDefaultItem(0)]
        },
        t("source.init")
      );
      namingPromptDismissed = false;
      syncWorkspaceBaseline();
    }
    refreshLocalWatchfaceListUi();
    sidebarBrowseMode = "local";
    refreshSidebarBrowseChrome();

    if (state.tickHandle) clearInterval(state.tickHandle);
    state.tickHandle = setInterval(() => renderWatchface(), PREVIEW_TICK_MS);
    window.addEventListener("beforeunload", (e) => {
      if (isWorkspaceDirtyUnsaved()) {
        e.preventDefault();
        e.returnValue = "";
      }
    });
    window.addEventListener(
      "beforeunload",
      () => {
        clearAllLocalDispAssets();
        clearBackgroundObjectUrl();
      },
      { once: true }
    );
    await initPendingFontsOnStartup();
    refreshTemplateSyncUi();
    void warnIfFileProtocolBlocked();
  }

function boot() {
  void init().catch((err) => {
    console.error("[watchface-editor] init failed:", err);
    try {
      syncTemplateDomRefs();
      const hint = dom.templateHint || byId("template-hint");
      if (hint) {
        hint.textContent = String(err?.message || err || "init failed");
      }
    } catch (e) {
      /* ignore */
    }
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}
