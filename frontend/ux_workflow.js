export const meta = {
  name: 'jsws-ux-batch',
  description: '并行做多项UX优化(Esc关闭/卷宗点击聚焦/排序/筛选)，按文件分派互不冲突',
  phases: [{ title: 'ux', detail: '每 agent 负责不同文件的 UX 改进' }],
}

const FE = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/frontend/src'

const RET = {
  type: 'object',
  properties: { agent: { type: 'string' }, done: { type: 'array', items: { type: 'string' } },
    status: { type: 'string', enum: ['ok', 'partial', 'failed'] } },
  required: ['agent', 'done', 'status'],
}

const COMMON = `项目：React+Vite，"绝世无双·赛博世界"。views 在 ${FE}/views/，Dossier/ChatTerminal 在 ${FE}/。
导航用 useNavigate from 'react-router-dom'：navigate(\`/codex?entity=\${encodeURIComponent(名字)}\`)。配色 relColor/hexA from '../colors.js'(views) 或 './colors.js'(根)。
原则：精确小改、不破坏现有功能/loading/error/QA已修逻辑、JSX 合法。改完别跑 npm build(主控统一构建+截图)。`

const TASKS = [
  { key: 'codex', files: 'Codex.jsx', prompt: `${COMMON}

只改 ${FE}/views/Codex.jsx，做两件：
1) Esc 关闭：加 useEffect 监听 window keydown，Escape 时——若 chatOpen 则 setChatOpen(false)，否则若 selectedChar 则关闭详情面板(setSelected(null)+setChatOpen(false))。记得 cleanup removeEventListener，依赖含 chatOpen/selectedChar。
2) 排序：人物网格目前按默认(mentions)排。在顶部筛选区加一个小排序选择器(出场次数/台词数/名称)，用 useState sortBy 控制，对 displayed 列表排序后渲染(出场=mentions desc, 台词=speak desc, 名称=localeCompare)。样式跟现有筛选按钮一致即可。
返回 {agent:'codex', done:[...], status}。` },

  { key: 'fac-arc', files: 'Factions.jsx, Arcs.jsx', prompt: `${COMMON}

给这两个视图的详情面板加 Esc 关闭：
1) ${FE}/views/Factions.jsx：有详情侧板(selected 状态, closeDetail)。加 useEffect 监听 Escape → 若 selected 则 closeDetail()。
2) ${FE}/views/Arcs.jsx：先 Read 看它有没有展开的详情/选中态(如 selectedArc 之类)。若有，加 Esc 关闭；若没有可关闭的面板，则跳过该文件(在 done 里注明)。
cleanup + 正确依赖。返回 {agent:'fac-arc', done:[...], status}。` },

  { key: 'starmap', files: 'StarMap.jsx, Dossier.jsx', prompt: `${COMMON}

只改 ${FE}/views/StarMap.jsx 和 ${FE}/Dossier.jsx，做两件：
1) 卷宗关系点击聚焦：Dossier.jsx 的 Relation 组件里 dst_name 目前不可点。加一个可选 prop onSelectEntity(id)，点 dst_name 时调 onSelectEntity(rel.dst_id)(stopPropagation 避免触发展开证据)。在 StarMap.jsx 把 onSelectEntity 传进 Dossier——其值为"选中该实体节点"：即 setSelectedId(id)(若该 id 在当前 graph 节点中)，让星图聚焦该节点+联动卷宗；若不在当前图中，则 navigate 到 /codex?entity=对方名 兜底。Read StarMap.jsx 确认 setSelectedId/选中逻辑与 Dossier 用法后接线。
2) Esc 关闭：StarMap 加 useEffect 监听 Escape → 若 chatOpen 关 chat，否则若有选中(selectedId/dossier)则清空选中关闭卷宗。
cleanup + 依赖。返回 {agent:'starmap', done:[...], status}。` },

  { key: 'search', files: 'Search.jsx', prompt: `${COMMON}

只改 ${FE}/views/Search.jsx：给"实体命中"结果加类型筛选 chips。
实体结果每项有 ent.type(person/org/place/item/concept)。在实体结果区上方加一排小筛选 chip(全部/人物/势力/地点/…只显示实际出现的类型)，用 useState 控制，过滤 entities 列表后渲染。样式用现有 TYPE_LABEL 的颜色保持一致。不影响全文/语义区。
返回 {agent:'search', done:[...], status}。` },
]

phase('ux')
const res = await parallel(
  TASKS.map((t) => () => agent(t.prompt, { label: `ux:${t.key}`, phase: 'ux', model: 'sonnet', schema: RET }))
)
return res.filter(Boolean)
