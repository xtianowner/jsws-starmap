// 深空星空色板：type 决定星色，importance 决定星等(大小/辉光/星芒)
// 冷色深空为主 + 金色主角恒星点缀，强关系暖色"跳"出来（星座主星观感）

// 沉稳内敛的深空星色：降饱和、偏冷、克制
const TYPE_COLOR = {
  person:  '#8aa9cf', // 钢蓝
  org:     '#c98ca0', // 黯玫
  place:   '#cda980', // 暗金沙
  item:    '#78b5a6', // 黯青
  concept: '#9a8fc0', // 黯紫
}
const PROTAGONIST = '#d9b46a' // 沉金 — 主角=星图主星（不刺眼）
const FALLBACK = '#8090a8'    // 银灰暗星

const RANK = { protagonist: 4, major: 3, minor: 2, mentioned: 1 }

export function nodeColor(node) {
  if (node.importance === 'protagonist') return PROTAGONIST
  return TYPE_COLOR[node.type] || FALLBACK
}

// 星核色：不用纯白热核（太亮），用偏冷的柔白微调
export function coreColor(node) {
  return node.importance === 'protagonist' ? '#f3e2b4' : '#dfe9fb'
}

// 星核半径 ∝ sqrt(台词数)，按星等加权，封顶避免遮挡
export function nodeRadius(node) {
  const sc = node.speak_count || 0
  const imp = RANK[node.importance] || 1
  const r = Math.sqrt(sc) * 0.62 + imp * 1.6
  return Math.max(2.4, Math.min(20, r))
}

// 辉光强度系数（回升绚丽度，星等差异保留）
export function nodeGlow(node) {
  return 0.42 + (RANK[node.importance] || 1) * 0.12
}

// 是否画十字星芒（主角/主要/高台词，丰富一些）
export function isBrightStar(node) {
  return node.importance === 'protagonist' || node.importance === 'major' || (node.speak_count || 0) > 120
}

// 关系类型 → 星座连线颜色（破"单一"，按关系语义上色）
const REL_COLOR = {
  恋人: '#ff6b9d', 情感: '#ff85b3', 暧昧: '#ff9ec7', 情敌: '#c084fc',
  亲属: '#ffd86b', 师徒: '#a78bfa', 师生: '#9d8cf0',
  室友: '#5fe3c0', 队友: '#4ade80', 朋友: '#60a5fa', 同学: '#7dd3fc',
  对手: '#fb923c', 敌对: '#ef4444', 冲突: '#f97316',
  隶属: '#7c9bd6', 上下级: '#9aa7c0', 主仆: '#8b97b3', 主从: '#8b97b3', 其它: '#54637e',
}
export function relColor(type) {
  return REL_COLOR[type] || REL_COLOR['其它']
}

export const REL_LEGEND = [
  { label: '恋人', color: REL_COLOR.恋人 }, { label: '情敌', color: REL_COLOR.情敌 },
  { label: '亲属', color: REL_COLOR.亲属 }, { label: '师徒', color: REL_COLOR.师徒 },
  { label: '室友', color: REL_COLOR.室友 }, { label: '队友', color: REL_COLOR.队友 },
  { label: '朋友', color: REL_COLOR.朋友 }, { label: '同学', color: REL_COLOR.同学 },
  { label: '对手', color: REL_COLOR.对手 }, { label: '敌对', color: REL_COLOR.敌对 },
  { label: '隶属', color: REL_COLOR.隶属 },
]

// hex -> rgba
export function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

export const LEGEND = [
  { label: '主角 protagonist', color: PROTAGONIST },
  { label: '人物 person', color: TYPE_COLOR.person },
  { label: '势力 org', color: TYPE_COLOR.org },
  { label: '地点 place', color: TYPE_COLOR.place },
  { label: '物品 item', color: TYPE_COLOR.item },
  { label: '概念 concept', color: TYPE_COLOR.concept },
]
