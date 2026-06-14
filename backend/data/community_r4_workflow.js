export const meta = {
  name: 'community-r4-profile',
  description: 'R4 留存/身份：C7 我的贡献足迹后端（contributions + comments/mine + api.js，互不重叠并行）',
  phases: [{ title: 'Impl', detail: '3 个文件并行实现贡献聚合/我的评论端点 + 前端接口' }],
}

const CTX = `
# jsws 社区 R4：把零散贡献沉淀成可见身份，给种子用户回访理由。FastAPI :8000 / SQLite / 路由 prefix '/api'。
# 表：users(id,username,display_name,role,created_at)；
#   comments(id,user_id,target_type,target_id,parent_id,body,created_at,deleted)；
#   suggestions(id,user_id,target_type,target_id,field,...,status∈{pending,accepted,rejected},review_note,reviewed_at,created_at)。
# comments.py 已有 helper _resolve_target_label(conn, target_type, target_id) 与 _make_snippet(body)（R3 新增）——复用别重写。
# 鉴权：from jsws.api.security import get_current_user。DB：from jsws.store.db import connect，try/finally 关闭。
# 约束：只改分配文件；中文；返回字段名严格按规格；不破坏 smoke（现 55/0）。
`

const IMPL_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['file', 'status', 'summary', 'endpoint_or_export', 'return_shape'],
  properties: {
    file: { type: 'string' },
    status: { type: 'string', enum: ['done', 'error'] },
    summary: { type: 'string' },
    endpoint_or_export: { type: 'string' },
    return_shape: { type: 'string' },
  },
}

const ROOT = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl'
const TASKS = [
  {
    key: 'contrib', file: `${ROOT}/backend/jsws/api/auth.py`,
    job: `任务(C7a)：在现有 router 新增 GET /api/users/me/contributions（需登录 get_current_user，不改 app.py）。
聚合当前用户贡献，全部 COUNT/GROUP BY 现有表：
  suggestions: {total, accepted, pending, rejected, acceptance_rate}（acceptance_rate=accepted/(accepted+rejected)，分母0时为0，保留2位小数 float）。
  comments: {total}（仅 deleted=0）。
  joined_at: users.created_at。
返回 {"suggestions": {...}, "comments": {...}, "joined_at": str|null}。不要改 register/login/me/onboarding。`,
  },
  {
    key: 'mine', file: `${ROOT}/backend/jsws/api/comments.py`,
    job: `任务(C7b)：在 comments.py 新增 GET /api/comments/mine（需登录 get_current_user）。
返回当前用户【未删除】评论，按 created_at DESC。每条：{id, target_type, target_id, target_label, body_snippet, created_at}。
target_label 用现有 _resolve_target_label(conn, target_type, target_id)；body_snippet 用现有 _make_snippet(body)（都已存在，直接复用，勿重写）。
返回 {"items": [...]}。沿用现有 router/风格，不要动其它端点（含刚加的 /comments/recent）。`,
  },
  {
    key: 'apijs', file: `${ROOT}/frontend/src/api.js`,
    job: `任务(C7 前端接口)：在 api.js 社区段末尾新增两个导出，复用已有 authGetJSON helper（都需登录）：
  export const getMyContributions = () => authGetJSON('/users/me/contributions')
  export const getMyComments = () => authGetJSON('/comments/mine')
只加这两行，不重复定义 helper、不动其它导出。`,
  },
]

phase('Impl')
const results = await parallel(TASKS.map((t) => () =>
  agent(
    `你是后端/接口实现工，只允许编辑：${t.file}\n${CTX}\n\n# 你的任务\n${t.job}\n\n` +
    `先 Read 文件理解现有风格（尤其复用已有 helper），再 Edit 精确新增。完成后自检语法（py 用 ast/import，js 用 node --check）。返回结构化结果。`,
    { label: `r4:${t.key}`, phase: 'Impl', schema: IMPL_SCHEMA }
  )
))

return { impl: results.filter(Boolean) }
