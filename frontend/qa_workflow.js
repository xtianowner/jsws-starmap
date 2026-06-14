export const meta = {
  name: 'jsws-frontend-qa',
  description: '前端 12 视图 QA：审代码+测接口找瑕疵/UX问题，写 qa_out/*.md',
  phases: [{ title: 'qa', detail: '3 agent 各审一组视图' }],
}

const FE = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/frontend/src'
const OUT = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/00TEM/AgentBus/artifacts/qa_out'

const GROUPS = [
  { n: 0, views: ['Hub', 'StarMap', 'Graph', 'Dossier', 'ChatTerminal'] },
  { n: 1, views: ['Codex', 'Timeline', 'Arcs', 'Wiki'] },
  { n: 2, views: ['Factions', 'Search', 'Observatory', 'PathFinder'] },
]

const RET = {
  type: 'object',
  properties: { group: { type: 'number' }, findings: { type: 'number' },
    top: { type: 'array', items: { type: 'string' } },
    status: { type: 'string', enum: ['ok', 'failed'] } },
  required: ['group', 'findings', 'status'],
}

function prompt(g) {
  return `你是"绝世无双·赛博世界"前端的 QA 审查员。审查这组视图找出瑕疵：${g.views.join(', ')}。
项目：React+Vite，视图在 ${FE}/views/(或 ${FE}/ 下 Graph.jsx 等)。后端在 http://localhost:8000(可 curl 看真实数据)，前端 http://localhost:5173。

逐个视图：
1. Read 对应 .jsx (如 ${FE}/views/Codex.jsx；Graph.jsx/Dossier.jsx/ChatTerminal.jsx 在 ${FE}/)。
2. curl 它用到的接口，核对前端字段名/形状与后端是否一致(常见 bug：字段对不上→空白/报错)。
3. 找问题：① 数据对接 bug(字段错/未处理空态/报错) ② UX 问题(无 loading/无空态/不可点/信息缺失/可读性) ③ 与赛博暗色设计语言不一致 ④ 明显可补强的功能缺口。
重点找【真实可复现】的问题，别空泛。每条写清：视图 / 问题 / 严重度(高/中/低) / 建议修法。

Write 到 ${OUT}/group_${g.n}.md（markdown 列表）。返回 {group:${g.n}, findings:问题数, top:[最严重的3条一句话], status}。`
}

phase('qa')
const res = await parallel(
  GROUPS.map((g) => () => agent(prompt(g), { label: `qa:${g.n}`, phase: 'qa', model: 'sonnet', schema: RET }))
)
return res.filter(Boolean)
