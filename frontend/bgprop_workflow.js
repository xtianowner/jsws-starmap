export const meta = {
  name: 'jsws-bg-propagate',
  description: '把 SpaceBackdrop 深空背景接入各主版块，融入系统',
  phases: [{ title: 'wire', detail: '每 agent 给 2 个视图接背景' }],
}

const FE = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/frontend/src'

const RET = {
  type: 'object',
  properties: { views: { type: 'array', items: { type: 'string' } },
    status: { type: 'string', enum: ['ok', 'partial', 'failed'] } },
  required: ['views', 'status'],
}

const BATCHES = [
  ['Wiki', 'Codex'],
  ['Factions', 'Observatory'],
  ['Timeline', 'Arcs'],
  ['Search', 'PathFinder'],
]

function prompt(views) {
  return `给"绝世无双·赛博世界"前端这些视图接入深空背景组件，让背景图融入系统：${views.join(', ')}。React+Vite。

已有可复用组件 ${FE}/SpaceBackdrop.jsx（默认导出，<SpaceBackdrop /> 渲染一个 absolute inset:0、screen 混合、低透明度的星系背景层）。

对每个视图 ${views.map(v => `${FE}/views/${v}.jsx`).join('、')}：
1. Read 该 .jsx，找到其最外层根 div（如 className 含 -root / -page / 类似）。
2. import SpaceBackdrop from '../SpaceBackdrop.jsx'。
3. 在根 div 内【最前面】插入 <SpaceBackdrop />（作为第一个子元素，置于最底层）。若该视图已有 <Starfield />，把 <SpaceBackdrop /> 放在 <Starfield /> 之前。
4. 确保根容器是定位上下文：若根 div 对应的 CSS 没有 position: relative，给根 div 加内联 style={{ position: 'relative' }}（或确认已有）。内容/卡片本就在其上层，无需动。
5. 不要破坏现有结构、loading/error 态、QA 已修逻辑。只做"加背景层"这一件事。

注意：背景要在内容【下方】（zIndex 0），内容可读性不受影响。改完别跑 npm build（主控统一构建+截图）。
返回 {views:[已接入的], status}。`
}

phase('wire')
const res = await parallel(
  BATCHES.map((b) => () => agent(prompt(b), { label: `bg:${b[0]}`, phase: 'wire', model: 'sonnet', schema: RET }))
)
return res.filter(Boolean)
