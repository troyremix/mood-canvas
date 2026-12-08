/* Semantic Mood Engine — Restrained Cinema Palettes + Optional Gemini / OpenAI API */
window.MoodCanvas = window.MoodCanvas || {};

(function (MC) {
  const { hashString, createRNG, hexToRgb, rgbToHex } = MC.Noise;

  // 12 Curated Cinema Color Palettes (all ACES-graded, restrained & filmic)
  const PALETTES = [
    {
      id: 'midnight_tide',
      name: '幽蓝潮汐',
      desc: '深海青 · 暮蓝',
      bg: '#02060b', bg2: '#071521',
      colors: ['#1ba8b8', '#2c6f9e', '#4c5f96', '#6fa6b8'],
      accent: '#1ba8b8',
    },
    {
      id: 'nordic_jade',
      name: '北境翡翠',
      desc: '冰青 · 极光绿',
      bg: '#02090b', bg2: '#071b20',
      colors: ['#1f9d88', '#257f9e', '#3c568a', '#6eb8a8'],
      accent: '#1f9d88',
    },
    {
      id: 'dusk_amber',
      name: '暮色琥珀',
      desc: '焦糖暖金 · 玫瑰灰',
      bg: '#090608', bg2: '#1a1016',
      colors: ['#c47647', '#ab5a6b', '#5d4775', '#4c8694'],
      accent: '#c47647',
    },
    {
      id: 'obsidian_gold',
      name: '黑金流沙',
      desc: '曜石黑 · 鎏金',
      bg: '#070604', bg2: '#17130c',
      colors: ['#c79a4b', '#8f6d3d', '#d9be82', '#524739'],
      accent: '#c79a4b',
    },
    {
      id: 'wisteria_moon',
      name: '紫藤月影',
      desc: '暮紫 · 银蓝',
      bg: '#06040c', bg2: '#130e24',
      colors: ['#7d68b8', '#a678a8', '#46588c', '#98a4c4'],
      accent: '#7d68b8',
    },
    {
      id: 'kyoto_sakura',
      name: '夜樱微醺',
      desc: '烟粉 · 暗靛',
      bg: '#0a0508', bg2: '#1c0f17',
      colors: ['#c47c8e', '#8c5672', '#d4a3a8', '#4b4a6e'],
      accent: '#c47c8e',
    },
    {
      id: 'celadon_smoke',
      name: '松烟青瓷',
      desc: '青瓷 · 烟灰',
      bg: '#060809', bg2: '#0f1617',
      colors: ['#4b8279', '#8a9991', '#9e8863', '#395e5c'],
      accent: '#4b8279',
    },
    {
      id: 'glacier_silver',
      name: '冰川银白',
      desc: '月霜 · 冰蓝',
      bg: '#04070b', bg2: '#0d1722',
      colors: ['#7ea9c2', '#b6ccd9', '#446885', '#d4e4ed'],
      accent: '#7ea9c2',
    },
    {
      id: 'obsidian_ember',
      name: '暗烬绯红',
      desc: '绯红 · 焦铜',
      bg: '#090406', bg2: '#1a0a10',
      colors: ['#b83d4f', '#c26d3a', '#6c427a', '#8c324a'],
      accent: '#b83d4f',
    },
    {
      id: 'rainy_slate',
      name: '雾蓝雨夜',
      desc: '石板蓝 · 银雾',
      bg: '#03070d', bg2: '#0a1624',
      colors: ['#2b7b96', '#4a6b94', '#7590ab', '#2e5978'],
      accent: '#2b7b96',
    },
    {
      id: 'emerald_moss',
      name: '深林苔藓',
      desc: '森绿 · 萤光草',
      bg: '#030906', bg2: '#0a1c12',
      colors: ['#388f64', '#669c5c', '#225c54', '#9bb878'],
      accent: '#388f64',
    },
    {
      id: 'tokyo_indigo',
      name: '霓虹暗靛',
      desc: '深靛 · 暗紫青',
      bg: '#040510', bg2: '#0d1029',
      colors: ['#3b6de0', '#9948b8', '#249bb8', '#c45c8c'],
      accent: '#3b6de0',
    },
  ];

  // Carefully graded, low-saturation filmic palettes (ACES-friendly, never neon)
  const ARCHETYPES = [
    {
      id: 'midnight_biolum',
      keywords: ['星', '夜', '梦', '宇宙', '银河', '失眠', '月亮', '太空', '幻想', '漂浮', '微光', '孤独', '阿凡达', '潘多拉', '荧光', '草坪', '暗夜', 'star', 'night', 'dream', 'moon', 'avatar', 'pandora', 'glow'],
      recommendedStyle: 'biolum',
      moodLabel: '幽蓝 · 微光',
      palette: {
        bg: '#02060b',
        bg2: '#071521',
        colors: ['#1ba8b8', '#2c6f9e', '#4c5f96', '#6fa6b8'],
        accent: '#28a8b8',
      },
      params: { energy: 0.44, turbulence: 0.44, flowSpeed: 0.48, density: 0.8, glow: 0.85, warmth: 0.25 },
      music: { scale: 'major7', rootFreq: 220, tempo: 0.4, brightness: 0.52, rain: 0.1 },
      titles: ['暗夜流光', '深海微澜', '幽蓝潮汐', '月下光雾', '静夜栖光'],
      poems: [
        '在深邃的夜色里轻轻划过，光便如丝绸与潮汐般缓缓舒展。',
        '所有未能言说的心事，都在暗夜流动的水光里化作克制的微澜。',
        '不必追逐喧嚣，静静看着幽蓝光雾在指尖舒展、散落、归于宁静。',
      ],
      insights: [
        '以克制的深海青与冷暮蓝铺陈暗夜纵深，光随指尖轻轻晕开、绝不刺眼。',
        '真实流体涡旋勾勒出呼吸感，仿佛置身静谧的夜间沉浸艺术展厅。',
      ],
    },
    {
      id: 'rainy_melancholy',
      keywords: ['雨', '哭', '难过', '悲伤', '孤单', '想念', '遗憾', '阴天', '冷', '眼泪', '叹气', '失落', '窗', '怀旧', '水', '池', '泉', 'rain', 'sad', 'lonely', 'miss', 'blue', 'water'],
      recommendedStyle: 'water',
      moodLabel: '微凉 · 雾蓝',
      palette: {
        bg: '#03070d',
        bg2: '#0a1624',
        colors: ['#2b7b96', '#4a6b94', '#7590ab', '#2e5978'],
        accent: '#4a85a8',
      },
      params: { energy: 0.34, turbulence: 0.36, flowSpeed: 0.38, density: 0.72, glow: 0.74, warmth: 0.18 },
      music: { scale: 'dorian', rootFreq: 196, tempo: 0.34, brightness: 0.38, rain: 0.62 },
      titles: ['暮雨光雾', '青灰潮声', '窗前旧梦', '银蓝微凉', '雨落无声'],
      poems: [
        '雨雾把时间拉得很长，每一缕漂浮的微光都在替你轻轻呼吸。',
        '雾蓝不是冰冷，而是把未说出口的思念妥善安放。',
        '世界在雨幕后变得柔软，允许你暂时停下来听一听心跳。',
      ],
      insights: [
        '低饱和雾蓝与银灰光雾缓缓升腾，配以轻柔雨意声景，安放微微发凉的情绪。',
        '克制的冷调光影如隔着雨窗看见的远方灯火，安静而有余温。',
      ],
    },
    {
      id: 'zen_silk',
      keywords: ['山', '水', '云', '雾', '茶', '禅', '古', '松', '竹', '雪', '秋', '风', '安静', '平静', '宁静', '释怀', '散步', '书', '诗', '寺', 'ink', 'zen', 'calm', 'peace', 'tea', 'snow'],
      recommendedStyle: 'silk',
      moodLabel: '澄明 · 素雅',
      palette: {
        bg: '#060809',
        bg2: '#0f1617',
        colors: ['#4b8279', '#8a9991', '#9e8863', '#395e5c'],
        accent: '#63948a',
      },
      params: { energy: 0.3, turbulence: 0.3, flowSpeed: 0.34, density: 0.66, glow: 0.62, warmth: 0.48 },
      music: { scale: 'pentatonic', rootFreq: 220, tempo: 0.32, brightness: 0.46, rain: 0.16 },
      titles: ['松烟丝绒', '云水清音', '青瓷流影', '半日浮生', '山岚暗涌'],
      poems: [
        '青瓷般的微光在墨色里缓缓折叠，风过山谷万事皆轻。',
        '留白之处并非空无，而是给心留出的呼吸余地。',
        '慢慢来，连流云和丝光都在暗色里停下来陪你发呆。',
      ],
      insights: [
        '青瓷绿、松烟灰与暗雅金在液态丝绸光影中交叠，呈现东方克制的松弛质感。',
        '低粘滞度丝绒褶皱伴随五声音阶泛音，带来极度安静的沉浸感。',
      ],
    },
    {
      id: 'warm_dusk',
      keywords: ['开心', '快乐', '阳光', '喜欢', '幸福', '笑', '温暖', '夏天', '海风', '晴', '美好', '希望', '自由', '心动', '恋爱', '甜', '花', '春', '咖啡', 'happy', 'joy', 'sun', 'warm', 'love', 'sunset'],
      recommendedStyle: 'silk',
      moodLabel: '暮暖 · 微醺',
      palette: {
        bg: '#090608',
        bg2: '#1a1016',
        colors: ['#c47647', '#ab5a6b', '#5d4775', '#4c8694'],
        accent: '#c47647',
      },
      params: { energy: 0.58, turbulence: 0.4, flowSpeed: 0.56, density: 0.8, glow: 0.84, warmth: 0.88 },
      music: { scale: 'lydian', rootFreq: 261.63, tempo: 0.52, brightness: 0.72, rain: 0.0 },
      titles: ['暮色琥珀', '丝绒落日', '微醺晚风', '向光而行', '海面余晖'],
      poems: [
        '傍晚的光线刚刚好，像丝绸拂过海面，带着一点克制而温柔的暖意。',
        '值得珍藏的瞬间，总会发着低饱和的琥珀微光。',
        '把这份轻盈收进暗色丝绸里，以后阴天的时候拿出来看看。',
      ],
      insights: [
        '焦糖琥珀、灰调玫瑰与暮紫如落日丝绸般流动，温暖却不过分张扬。',
        '立体缎面高光随你的轨迹勾勒出柔和褶皱，宛如电影黄金时刻的慢镜头。',
      ],
    },
    {
      id: 'deep_ember',
      keywords: ['烦', '焦虑', '累', '压力', '崩溃', '生气', '愤怒', '加班', '熬夜', '赶工', '火', '燃', '冲', '狂', '闪电', '风暴', '吵', '乱', '星尘', '余烬', 'stressed', 'angry', 'tired', 'anxious', 'fire', 'storm', 'ember'],
      recommendedStyle: 'ember',
      moodLabel: '炽暗 · 涌动',
      palette: {
        bg: '#090406',
        bg2: '#1a0a10',
        colors: ['#b83d4f', '#c26d3a', '#6c427a', '#8c324a'],
        accent: '#b83d4f',
      },
      params: { energy: 0.82, turbulence: 0.78, flowSpeed: 0.78, density: 0.9, glow: 0.88, warmth: 0.76 },
      music: { scale: 'minor9', rootFreq: 174.61, tempo: 0.6, brightness: 0.5, rain: 0.14 },
      titles: ['暗烬流火', '赤潮涡旋', '夜焰微澜', '风暴之眼', '炽影归寂'],
      poems: [
        '喧嚣与焦灼在暗夜里翻涌成绸，最终都会在流动中慢慢归于平静。',
        '把紧绷的情绪倾倒进流体里，看它舒展成克制而深沉的暗焰。',
        '哪怕此刻思绪纷乱，能量本身也拥有重塑秩序的美感。',
      ],
      insights: [
        '绯红余烬与焦铜色在高涡度流体中舒展，快速滑动或轻点即可释放积压张力。',
        '经由电影级色调映射压住刺眼高光，让宣泄也保持深邃高级的质感。',
      ],
    },
    {
      id: 'nordic_aurora',
      keywords: ['海', '浪', '鲸', '冰', '极光', '森林', '绿', '草原', '呼吸', '治愈', '发呆', '清晨', '露水', 'ocean', 'sea', 'forest', 'aurora', 'fresh', 'green', 'heal'],
      recommendedStyle: 'mist',
      moodLabel: '空灵 · 冰青',
      palette: {
        bg: '#02090b',
        bg2: '#071b20',
        colors: ['#1f9d88', '#257f9e', '#3c568a', '#6eb8a8'],
        accent: '#1f9d88',
      },
      params: { energy: 0.44, turbulence: 0.34, flowSpeed: 0.44, density: 0.76, glow: 0.82, warmth: 0.34 },
      music: { scale: 'lydian', rootFreq: 246.94, tempo: 0.42, brightness: 0.62, rain: 0.18 },
      titles: ['极光雾境', '冰青呼吸', '深林潮息', '北境微光', '翡翠静海'],
      poems: [
        '像深吸一口带着松针与冰海气息的夜风，紧绷的心慢慢舒展开来。',
        '冰青色光雾在暗夜里缓缓升腾，把疲惫轻轻揉散。',
        '世界很大，而此刻只属于这一片安静流动的极光。',
      ],
      insights: [
        '冷翡翠与北境海青交织成缓缓上升的光雾，营造沉浸式深呼吸空间。',
        '柔和的空气透视与低频声景相融，适合在忙碌间隙放空片刻。',
      ],
    },
    {
      id: 'prism_dream',
      keywords: ['琉璃', '虹', '彩虹', '水晶', '玻璃', '宝石', '浪漫', '梦幻', '樱花', '紫', '星河', '奇迹', '魔法', 'prism', 'opal', 'crystal', 'magic', 'sakura', 'violet'],
      recommendedStyle: 'prism',
      moodLabel: '瑰丽 · 琉璃',
      palette: {
        bg: '#06040c',
        bg2: '#130e24',
        colors: ['#7d68b8', '#a678a8', '#46588c', '#98a4c4'],
        accent: '#7d68b8',
      },
      params: { energy: 0.52, turbulence: 0.48, flowSpeed: 0.5, density: 0.8, glow: 0.84, warmth: 0.52 },
      music: { scale: 'lydian', rootFreq: 246.94, tempo: 0.46, brightness: 0.68, rain: 0.05 },
      titles: ['琉璃虹影', '曜石生彩', '夜樱棱镜', '紫藤微光', '液态梦境'],
      poems: [
        '光线在暗色琉璃表面悄然折射，把心事折成一抹克制的虹彩。',
        '像握住一块微微发光的黑曜石，转动之间便看见整片温柔光谱。',
        '所有的浪漫都不必声张，只在流转的边缘泛起细碎微光。',
      ],
      insights: [
        '薄膜干涉虹彩叠加暗夜曜石基底，划过之处呈现液态水晶般的色散光泽。',
        '低饱和紫藤与银蓝交织，保留奇幻感却不显浮夸。',
      ],
    },
  ];

  const PRESETS = [
    {
      label: '🌌 暗夜流光',
      text: '独自走在深夜静谧的月光梦境里，每走过一步，暗夜荧光便泛起克制而温柔的幽蓝微光。',
    },
    {
      label: '💎 琉璃虹彩',
      text: '像在暗夜里凝望一块会流动的黑曜石水晶，指尖轻触就折射出温柔的紫藤琉璃虹彩。',
    },
    {
      label: '💧 墨影水波',
      text: '窗外下着细雨，池面泛起一圈圈清澈的月光水波，微凉却让人瞬间安静下来。',
    },
    {
      label: '🌅 暮色丝绸',
      text: '傍晚的海风吹过来，落日把天空染成温柔的琥珀与玫瑰灰，心情轻盈得像在慢镜头里。',
    },
    {
      label: '✨ 星尘余烬',
      text: '熬夜的思绪像万千细碎的星尘余烬，在暗夜涡旋里翻涌燃烧，最终慢慢归于辽阔与平静！',
    },
    {
      label: '🌿 极光雾境',
      text: '在北极圈的森林边缘看冰青色极光缓缓升腾，深吸一口冰凉清新的空气，彻底被治愈了。',
    },
  ];

  function shiftHexSlightly(hex, rng, amount = 10) {
    const rgb = hexToRgb(hex);
    return rgbToHex({
      r: rgb.r + (rng() - 0.5) * amount * 2,
      g: rgb.g + (rng() - 0.5) * amount * 2,
      b: rgb.b + (rng() - 0.5) * amount * 2,
    });
  }

  function analyzeLocally(rawText) {
    const text = (rawText || '').trim();
    const seed = hashString(text || 'mood-canvas-initial');
    const rng = createRNG(seed);

    if (!text) return getInitialBlueprint();

    const lower = text.toLowerCase();
    const scores = ARCHETYPES.map((arch) => {
      let score = 0;
      for (const kw of arch.keywords) {
        if (lower.includes(kw)) score += kw.length >= 2 ? 2.4 : 1.4;
      }
      score += rng() * 0.4;
      return { arch, score };
    });

    scores.sort((a, b) => b.score - a.score);
    const primary = scores[0].arch;
    const secondary = scores[1].arch;
    const hasStrongSecondary = scores[1].score > 1.8 && scores[0].score > 1.8;

    const exclamations = (text.match(/[!！]/g) || []).length;
    const ellipses = (text.match(/(\.\.\.|…|。)/g) || []).length;
    const energyDelta = Math.min(0.2, exclamations * 0.07) - Math.min(0.12, ellipses * 0.03);

    const baseColors = primary.palette.colors.map((c, idx) => {
      if (hasStrongSecondary && idx === 3) {
        return shiftHexSlightly(secondary.palette.colors[0], rng, 8);
      }
      return shiftHexSlightly(c, rng, 10);
    });

    const clamp01 = (v) => Math.max(0.14, Math.min(0.95, v));

    return {
      seed,
      source: 'local',
      inputText: text,
      title: primary.titles[Math.floor(rng() * primary.titles.length)],
      poem: primary.poems[Math.floor(rng() * primary.poems.length)],
      insight: primary.insights[Math.floor(rng() * primary.insights.length)],
      moodLabel: primary.moodLabel,
      recommendedStyle: primary.recommendedStyle,
      palette: {
        bg: primary.palette.bg,
        bg2: primary.palette.bg2,
        colors: baseColors,
        accent: baseColors[0],
      },
      params: {
        energy: clamp01(primary.params.energy + energyDelta + (rng() - 0.5) * 0.08),
        turbulence: clamp01(primary.params.turbulence + energyDelta * 0.6 + (rng() - 0.5) * 0.08),
        flowSpeed: clamp01(primary.params.flowSpeed + energyDelta * 0.5 + (rng() - 0.5) * 0.06),
        density: clamp01(primary.params.density),
        glow: clamp01(primary.params.glow),
        warmth: clamp01(primary.params.warmth),
      },
      music: {
        ...primary.music,
        rootFreq: primary.music.rootFreq * (0.95 + rng() * 0.1),
      },
    };
  }

  function getInitialBlueprint() {
    return {
      seed: 20261208,
      source: 'local',
      inputText: '',
      title: '暗夜流光',
      poem: '在深邃的夜色里轻轻划过，光便如丝绸与潮汐般缓缓舒展。',
      insight: '滑动即可拨动流体光雾，轻点任意处激起一圈克制的荧光涟漪。',
      moodLabel: '静谧 · 幽蓝',
      recommendedStyle: 'biolum',
      palette: {
        bg: '#02060b',
        bg2: '#071521',
        colors: ['#1ba8b8', '#2c6f9e', '#4c5f96', '#6fa6b8'],
        accent: '#1ba8b8',
      },
      params: {
        energy: 0.44,
        turbulence: 0.42,
        flowSpeed: 0.46,
        density: 0.8,
        glow: 0.85,
        warmth: 0.25,
      },
      music: {
        scale: 'major7',
        rootFreq: 220,
        tempo: 0.4,
        brightness: 0.52,
        rain: 0.1,
      },
    };
  }

  const LLM_SYSTEM_PROMPT = `你是「心象 MoodCanvas」的电影调色师与艺术策展人。审美追求克制、高级、低饱和的电影暗夜光影（如 TeamLab 展览与 Apple 壁纸质感），严禁刺眼高饱和荧光色。
请解读用户输入的心情、诗句或梦境，并**严格只输出一段合法 JSON**（不要 markdown 代码块，不要多余文字）：
{
  "title": "4个字的中文诗意画名",
  "poem": "一句20-36字的原创中文诗意题词，克制、细腻、有画面感",
  "insight": "一句25-45字的策展点评",
  "moodLabel": "两个2字中文情绪词，用 · 连接，例如 静谧 · 幽蓝",
  "recommendedStyle": "biolum / silk / mist / prism / water / ember 六选一",
  "palette": {
    "bg": "#极深电影暗底Hex(亮度极低，如#02060b)",
    "bg2": "#深色微亮副底Hex(如#071521)",
    "colors": ["#克制低饱和主色Hex", "#次色Hex", "#过渡暗色Hex", "#柔和点缀色Hex"]
  },
  "params": {
    "energy": 0.15到0.9的数值,
    "turbulence": 0.15到0.9的数值,
    "flowSpeed": 0.2到0.85的数值,
    "density": 0.5到0.9的数值,
    "glow": 0.4到0.9的数值,
    "warmth": 0.1到0.9的数值
  },
  "music": {
    "scale": "pentatonic 或 lydian 或 dorian 或 minor9 或 major7 五选一",
    "rootFreq": 174到293之间的数值,
    "tempo": 0.25到0.75的数值,
    "brightness": 0.3到0.8的数值,
    "rain": 0到0.7的数值
  }
}`;

  function extractJson(text) {
    const cleaned = (text || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end === -1) throw new Error('JSON not found in model response');
    return JSON.parse(cleaned.slice(start, end + 1));
  }

  function sanitizeBlueprint(raw, fallback, sourceLabel) {
    const validStyle = ['biolum', 'silk', 'mist', 'prism', 'water', 'ember'].includes(raw.recommendedStyle)
      ? raw.recommendedStyle
      : fallback.recommendedStyle;
    const validScale = ['pentatonic', 'lydian', 'dorian', 'minor9', 'major7'].includes(raw?.music?.scale)
      ? raw.music.scale
      : fallback.music.scale;
    const isHex = (c) => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c.trim());
    const safeColors = Array.isArray(raw?.palette?.colors) && raw.palette.colors.length >= 4 && raw.palette.colors.every(isHex)
      ? raw.palette.colors.slice(0, 4)
      : fallback.palette.colors;
    const num = (v, def, min, max) => (typeof v === 'number' && !Number.isNaN(v) ? Math.max(min, Math.min(max, v)) : def);

    return {
      seed: fallback.seed,
      source: sourceLabel,
      inputText: fallback.inputText,
      title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim().slice(0, 12) : fallback.title,
      poem: typeof raw.poem === 'string' && raw.poem.trim() ? raw.poem.trim().slice(0, 90) : fallback.poem,
      insight: typeof raw.insight === 'string' && raw.insight.trim() ? raw.insight.trim().slice(0, 110) : fallback.insight,
      moodLabel: typeof raw.moodLabel === 'string' && raw.moodLabel.trim() ? raw.moodLabel.trim().slice(0, 18) : fallback.moodLabel,
      recommendedStyle: validStyle,
      palette: {
        bg: isHex(raw?.palette?.bg) ? raw.palette.bg : fallback.palette.bg,
        bg2: isHex(raw?.palette?.bg2) ? raw.palette.bg2 : fallback.palette.bg2,
        colors: safeColors,
        accent: safeColors[0],
      },
      params: {
        energy: num(raw?.params?.energy, fallback.params.energy, 0.14, 0.92),
        turbulence: num(raw?.params?.turbulence, fallback.params.turbulence, 0.14, 0.92),
        flowSpeed: num(raw?.params?.flowSpeed, fallback.params.flowSpeed, 0.18, 0.9),
        density: num(raw?.params?.density, fallback.params.density, 0.4, 0.92),
        glow: num(raw?.params?.glow, fallback.params.glow, 0.35, 0.92),
        warmth: num(raw?.params?.warmth, fallback.params.warmth, 0.08, 0.92),
      },
      music: {
        scale: validScale,
        rootFreq: num(raw?.music?.rootFreq, fallback.music.rootFreq, 160, 310),
        tempo: num(raw?.music?.tempo, fallback.music.tempo, 0.22, 0.8),
        brightness: num(raw?.music?.brightness, fallback.music.brightness, 0.25, 0.85),
        rain: num(raw?.music?.rain, fallback.music.rain, 0, 0.75),
      },
    };
  }

  async function analyzeWithGemini(text, config, fallback) {
    const model = (config.model || 'gemini-2.5-flash').trim();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.apiKey.trim())}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: LLM_SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text }] }],
        generationConfig: { temperature: 0.85, responseMimeType: 'application/json' },
      }),
    });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = await res.json();
    const outText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return sanitizeBlueprint(extractJson(outText), fallback, 'gemini');
  }

  async function analyzeWithOpenAI(text, config, fallback) {
    const baseUrl = (config.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const model = (config.model || 'gpt-4o-mini').trim();
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.85,
        messages: [
          { role: 'system', content: LLM_SYSTEM_PROMPT },
          { role: 'user', content: text },
        ],
      }),
    });
    if (!res.ok) throw new Error(`API HTTP ${res.status}`);
    const data = await res.json();
    const outText = data?.choices?.[0]?.message?.content || '';
    return sanitizeBlueprint(extractJson(outText), fallback, 'openai');
  }

  async function analyzeMood(text, aiConfig) {
    const fallback = analyzeLocally(text);
    const provider = aiConfig?.provider || 'local';

    if (provider === 'local' || !aiConfig?.apiKey?.trim()) {
      return { blueprint: fallback, fallbackUsed: false };
    }

    try {
      if (provider === 'gemini') {
        const bp = await analyzeWithGemini(text, aiConfig, fallback);
        return { blueprint: bp, fallbackUsed: false };
      }
      if (provider === 'openai') {
        const bp = await analyzeWithOpenAI(text, aiConfig, fallback);
        return { blueprint: bp, fallbackUsed: false };
      }
    } catch (err) {
      console.warn('[MoodCanvas] External API failed, falling back to local engine:', err);
      return { blueprint: fallback, fallbackUsed: true, error: err.message };
    }
    return { blueprint: fallback, fallbackUsed: false };
  }

  MC.MoodEngine = {
    PALETTES,
    PRESETS,
    getInitialBlueprint,
    analyzeMood,
  };
})(window.MoodCanvas);
