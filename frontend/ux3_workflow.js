export const meta = {
  name: 'jsws-ux-batch3',
  description: '并行：星图节点搜索 + 路由懒加载性能 + 无障碍焦点环，按文件分派',
  phases: [{ title: 'ux3', detail: '每 agent 一个文件' }],
}

const FE = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/frontend/src'

const RET = {
  type: 'object',
  properties: { agent: { type: 'string' }, done: { type: 'array', items: { type: 'string' } },
    status: { type: 'string', enum: ['ok', 'partial', 'failed'] } },
  required: ['agent', 'done', 'status'],
}

const COMMON = `项目：React+Vite，"绝世无双·赛博世界"，深空赛博暗色风。原则：精确小改、不破坏现有功能/QA已修逻辑、JSX合法、风格一致。改完别跑 npm build(主控统一构建+截图)。`

const TASKS = [
  { key: 'starmap-search', prompt: `${COMMON}

只改 ${FE}/views/StarMap.jsx：加"节点搜索/定位"。
星图有 graph.nodes(每个 {id,name,...})，选中用 handleSelect(id) 会聚焦节点+开卷宗。
在 topbar 控制区加一个小搜索输入框：输入人物名 → 实时下拉匹配的节点(name 包含输入)，点选某项 → handleSelect(该node.id) 聚焦它；回车选第一个匹配。用 useState 管 query + 下拉显隐。样式跟 topbar 现有控件(.controls select 等)协调，深色。
先 Read StarMap.jsx 确认 graph/handleSelect/topbar 结构。返回 {agent:'starmap-search', done:[...], status}。` },

  { key: 'lazy', prompt: `${COMMON}

只改 ${FE}/App.jsx(路由所在文件，先 Read 确认)：做路由级代码分割，减小首屏 bundle。
把各版块视图的 import 改成 React.lazy(() => import('./views/Xxx.jsx'))，并用 <Suspense fallback={...}> 包住 <Routes>(fallback 用一个简单的深色 loading 文案，如 居中 "// 载入中…")。
注意：只 lazy 化"页面级"视图组件(StarMap/Codex/Timeline/Arcs/Wiki/Factions/Search/Observatory/PathFinder/Hub 等)，不要动小组件。保持现有路由路径不变。确保 import React 含 { Suspense } 或 import { lazy, Suspense }。
返回 {agent:'lazy', done:[...], status}。` },

  { key: 'a11y', prompt: `${COMMON}

只改 ${FE}/styles.css：加全局无障碍 + 动效友好(不动 JSX)。
1) 全局 :focus-visible 焦点环：给可聚焦元素(button, a, input, select, [tabindex]) 加清晰的 :focus-visible outline(青色 var(--cyan) 2px + 轻 offset)，并去掉默认 outline 仅在非 focus-visible 时。
2) prefers-reduced-motion：加 @media (prefers-reduced-motion: reduce) { *,*::before,*::after { animation-duration:.001ms!important; transition-duration:.001ms!important; } } 尊重减弱动效偏好。
追加到 styles.css 末尾即可，别破坏现有规则。返回 {agent:'a11y', done:[...], status}。` },
]

phase('ux3')
const res = await parallel(
  TASKS.map((t) => () => agent(t.prompt, { label: `ux3:${t.key}`, phase: 'ux3', model: 'sonnet', schema: RET }))
)
return res.filter(Boolean)
