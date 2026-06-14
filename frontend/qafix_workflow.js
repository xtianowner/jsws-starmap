export const meta = {
  name: 'jsws-qa-fix',
  description: '按 QA 清单并行修复各视图中低优先级瑕疵',
  phases: [{ title: 'fix', detail: '3 agent 各修一组视图的 QA 问题' }],
}

const FE = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/frontend/src'

const RET = {
  type: 'object',
  properties: { agent: { type: 'string' }, fixed: { type: 'array', items: { type: 'string' } },
    status: { type: 'string', enum: ['ok', 'partial', 'failed'] } },
  required: ['agent', 'fixed', 'status'],
}

const PRE = `你修复"绝世无双·赛博世界"前端的 QA 瑕疵。React+Vite，视图在 ${FE}/views/。后端 http://localhost:8000(可curl核对)。
原则：精确小修，别破坏现有功能/样式；只改点名的文件；改完确保 JSX 合法(可 node --check 抽出的JS)。不要跑 npm build(主控统一构建)。`

const TASKS = [
  { key: 'obs-search', prompt: `${PRE}

修复这些(读对应 .jsx 再改)：
1) ${FE}/views/Observatory.jsx · F-04：CharBar 的 IMP_COLOR 用了 var(--x) 但 hexA() 只吃 hex，导致主角/主要/次要进度条全渲染成同一蓝。改 IMP_COLOR 为 hex 字面量：protagonist:'#d9b46a', major:'#6ae0ff', minor:'#8090a8'(其它沿用)。
2) ${FE}/views/Observatory.jsx · F-09：卷篇活跃度柱状图底部坐标轴(3标签 vs 7柱)错位。去掉该坐标轴标签行，或改成在最高柱上方标注最大值。
3) ${FE}/views/Search.jsx · F-05：实体结果卡 有 cursor:pointer 但无 onClick(可点欺骗)。加点击跳转：import { useNavigate } from 'react-router-dom'，卡片 onClick 跳 '/codex'（或带 entity 参数）。
4) ${FE}/views/Search.jsx · F-08：语义空态文案"语义检索待上线·向量库构建中"已过时(语义已上线)。改为"暂无语义相关片段"。
返回 {agent:'obs-search', fixed:[...], status}。` },

  { key: 'path-fac', prompt: `${PRE}

修复：
1) ${FE}/views/PathFinder.jsx · F-07：人物下拉只 getCodex('major',60)(仅45人)。改为加载更多：getCodex('minor',300) 或 getCast()(全部人物)，让次要人物也能选。
2) ${FE}/views/PathFinder.jsx · F-10：起点=终点时"寻径"按钮 disabled 但无提示。给按钮加 title="起点与终点不能相同"(或内联提示)。
3) ${FE}/views/Factions.jsx · F-06：约132个势力 summary 是占位文本("势力骨架：org实体兜底…")。前端检测 summary 以"势力骨架"开头时，渲染为"暂无简介"占位，别显示占位元数据；其章节范围标签同理隐藏。
返回 {agent:'path-fac', fixed:[...], status}。` },

  { key: 'codex-timeline', prompt: `${PRE}

修复：
1) ${FE}/views/Codex.jsx · F-03(中)：数据加载失败(getCodex reject)时无任何用户可见错误，永远卡在 loading 或空白。加 error 状态：catch 后 setError，UI 显示错误提示而非一直 loading。
2) ${FE}/views/Timeline.jsx · BUG-03(中)：初始双重加载(useEffect 依赖导致首屏请求两次)。检查 useEffect 依赖数组，去掉导致重复 fetch 的冗余依赖，避免首屏重复请求。
3) ${FE}/colors.js · REL_LEGEND(低)：图例缺若干关系类型。可酌情补 1-2 个常见的(如 隶属)，但别太长。
仅在确有问题时改；拿不准的保守跳过。返回 {agent:'codex-timeline', fixed:[...], status}。` },
]

phase('fix')
const res = await parallel(
  TASKS.map((t) => () => agent(t.prompt, { label: `qafix:${t.key}`, phase: 'fix', model: 'sonnet', schema: RET }))
)
return res.filter(Boolean)
