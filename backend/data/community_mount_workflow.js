export const meta = {
  name: 'community-mount-c1c4',
  description: 'R2 落地 C1/C4：把 Comments / CorrectionButton 挂到 5 个 view（互不重叠文件，并行）',
  phases: [{ title: 'Mount', detail: '5 个 view 各挂讨论区/纠错入口；无干净 id 则 skip' }],
}

const FE_FACTS = `
# 组件 API（务必按此用法）
- Comments：\`import Comments from '../Comments.jsx'\`（views/ 下相对路径）。
  用法：\`<Comments targetType="entity|event|relation|arc|faction" targetId={<数字id>} />\`
  自带评论区（楼中楼 + 登录态输入框 + 空状态）。后端 5 类 target 全支持。
- CorrectionButton：\`import CorrectionButton from '../CorrectionButton.jsx'\`。
  props：\`targetType, targetId, field, currentValue\`。可自动写回的合法 (targetType,field)：
  (entity,summary) / (relation,rel_type) / (profile,personality)。
  性格纠错必须用：\`<CorrectionButton targetType="profile" field="personality" targetId={<实体数字id>} currentValue={<现性格文本>} />\`

# 既有先例（镜像它）
views/Codex.jsx 已挂：
  \`<CorrectionButton targetType="entity" targetId={charId} field="summary" currentValue={entity.summary} />\`
  \`<Comments targetType="entity" targetId={charId} />\`

# Phase-1 硬约束（必须遵守）
- 只做"挂载现有组件 + 最小包裹标签"，复用现有 CSS class / 默认样式，**不投入新视觉设计、不写精细 style**。
- 挂在"单条对象详情区"（展示单个 arc/faction/event/角色 的地方），用该对象的数字 id。
- **关键正确性**：只有当你能从现有代码/state 拿到正确的数字 target id 才挂。
  若该 view 没有单对象详情、或拿不到干净 id（例如关系纠错需要 relations.id 而当前只有 a_id/b_id 实体对），
  **不要瞎编 id**——返回 status='skipped' 并说明原因。错误的 targetId 会污染审核队列。
- 保证 JSX 合法、import 路径对（views/ 下用 '../Xxx.jsx'）。文案/标签用中文。
- 不要动其它文件，只动分配给你的文件。
`

const MOUNT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['file', 'status', 'summary'],
  properties: {
    file: { type: 'string' },
    status: { type: 'string', enum: ['edited', 'skipped', 'error'] },
    summary: { type: 'string', description: '做了什么 / 为何 skip（中文一句话）' },
    target_id_source: { type: 'string', description: '从哪个变量/state 拿到的 target id；skip 则写 none' },
    mounted: { type: 'array', items: { type: 'string' }, description: '挂了哪些组件，如 ["Comments(arc)","CorrectionButton(relation,rel_type)"]' },
  },
}

const ROOT = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/frontend/src'

const TASKS = [
  {
    key: 'arcs', file: `${ROOT}/views/Arcs.jsx`,
    job: `任务(C1)：在 Arcs.jsx 的"单个故事弧详情区"（选中某 arc 后展示其详情的地方）底部挂 <Comments targetType="arc" targetId={<该 arc 的数字 id>} />。先读文件找到选中 arc 对象及其 id 字段。`,
  },
  {
    key: 'factions', file: `${ROOT}/views/Factions.jsx`,
    job: `任务(C1)：在 Factions.jsx 的"单个势力详情区"底部挂 <Comments targetType="faction" targetId={<该 faction 的数字 id>} />。先读文件找到选中 faction 对象及其 id。`,
  },
  {
    key: 'timeline', file: `${ROOT}/views/Timeline.jsx`,
    job: `任务(C1)：Timeline.jsx 展示事件。若存在"单个事件详情/展开区"且能拿到事件数字 id，挂 <Comments targetType="event" targetId={<事件id>} />。若事件只是平铺列表、没有适合承载评论串的单事件容器，则 skip 并说明（不要给每个列表项硬塞评论区，避免 N 个组件拖垮性能）。`,
  },
  {
    key: 'relationevo', file: `${ROOT}/views/RelationEvo.jsx`,
    job: `任务(C1+C4)：RelationEvo.jsx 展示两实体间关系演进。先调研：当前能否拿到单一 relations.id（看它调用的 getRelationEvolution 返回结构 / state）。
- 若能拿到 relations.id：挂 <Comments targetType="relation" targetId={relId} /> 和 <CorrectionButton targetType="relation" field="rel_type" targetId={relId} currentValue={<当前关系类型>} />。
- 若只有 a_id/b_id 实体对、拿不到单一 relations.id：两者都 skip，并在 summary 明确"需后端在 /relation/evolution 暴露 relation id 才能挂关系纠错/评论"。不要用实体 id 冒充关系 id。`,
  },
  {
    key: 'profile', file: `${ROOT}/views/Codex.jsx + Dossier.jsx`,
    job: `任务(C4 性格纠错)：在展示角色"性格/画像(personality)"的地方挂 <CorrectionButton targetType="profile" field="personality" targetId={<实体数字id>} currentValue={<personality 文本>} />。
请在 ${ROOT}/views/Codex.jsx 与 ${ROOT}/Dossier.jsx 中选"能干净拿到实体数字 id 且展示了 personality"的那个文件挂（Codex 有 charId；Dossier 的 data.entity 是否含 id 需读代码确认）。只改你选中的那一个文件。`,
  },
]

phase('Mount')
const results = await parallel(TASKS.map((t) => () =>
  agent(
    `你是前端 Phase-1 挂载工。只允许编辑：${t.file}\n${FE_FACTS}\n\n# 你的任务\n${t.job}\n\n` +
    `先 Read 目标文件理解结构，再用 Edit 精确插入（含 import）。完成后返回结构化结果。`,
    { label: `mount:${t.key}`, phase: 'Mount', schema: MOUNT_SCHEMA }
  )
))

return { mounts: results.filter(Boolean) }
