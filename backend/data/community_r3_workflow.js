export const meta = {
  name: 'community-r3-coldstart',
  description: 'R3 破冷启动后端基础：C3 最近讨论流端点 + C9 新手引导端点 + api.js 接口（互不重叠文件并行）',
  phases: [{ title: 'Impl', detail: '3 个 view/router 文件并行实现后端契约' }],
}

const CTX = `
# jsws 社区 R3：破冷启动。后端 FastAPI :8000 / SQLite backend/data/jsws.db / 路由 prefix '/api'。
# 现有表：users(id,username,display_name,role,created_at)；
#   comments(id,user_id,target_type∈{entity,event,relation,arc,faction},target_id,parent_id,body,created_at,deleted)；
#   suggestions(id,user_id,target_type,target_id,field,...,status,created_at)；
#   entities(id,canonical_name)、arcs(id,title)、factions(id,name)、events(id,title)、relations(id,src_id,dst_id,rel_type)。
# 鉴权依赖：from jsws.api.security import get_current_user, get_optional_user（见 security.py）。
# DB：from jsws.store.db import connect。连接用 try/finally conn.close()。
# 约束：只改分配给你的文件；文案中文；返回 JSON 字段名严格按规格（前端按此对接）；不破坏现有 smoke 47/0。
`

const IMPL_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['file', 'status', 'summary', 'endpoint_or_export', 'return_shape'],
  properties: {
    file: { type: 'string' },
    status: { type: 'string', enum: ['done', 'error'] },
    summary: { type: 'string' },
    endpoint_or_export: { type: 'string', description: '新增的端点路径或前端导出函数名' },
    return_shape: { type: 'string', description: '实际返回 JSON 的字段结构（供前端对接）' },
  },
}

const ROOT = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl'

const TASKS = [
  {
    key: 'recent', file: `${ROOT}/backend/jsws/api/comments.py`,
    job: `任务(C3)：在 comments.py 新增 GET /api/comments/recent（匿名可访问，用 get_optional_user）。
返回最近 N 条【未删除】评论，跨所有 target，按 created_at DESC。query：limit（默认 20，cap 50）。
每条返回：{id, user_id, username, display_name, target_type, target_id, target_label, body_snippet, created_at}。
- target_label：按 target_type 解析人类可读名——entity→entities.canonical_name；arc→arcs.title；faction→factions.name；event→events.title；relation→"A名→B名"(relations.src_id/dst_id 经 entities)。解析不到则回退为 "{target_type} #{target_id}"。写个小 helper，注意 N+1 可接受（limit≤50）。
- body_snippet：body 去换行后前 80 字符（超出加 …）。
返回 {"items": [...]}。沿用文件现有风格（router=APIRouter(prefix="/api")、try/finally）。不要动现有端点。`,
  },
  {
    key: 'onboarding', file: `${ROOT}/backend/jsws/api/auth.py`,
    job: `任务(C9)：在 auth.py 复用现有 router 新增 GET /api/me/onboarding（需登录 get_current_user，无需改 app.py）。
返回当前用户的新手三步完成态，全部由现有表派生：
  step1 key="profile" 标题"完善昵称"：done = users.display_name 非空且 != username（已自定义昵称）。
  step2 key="interact" 标题"参与一次讨论"：done = 该用户有 >=1 条未删除 comments。
  step3 key="contribute" 标题"提交一条纠错"：done = 该用户有 >=1 条 suggestions。
返回 {"steps":[{"key","label","done","hint"}], "all_done": bool}。hint 给一句中文引导（如"去任意角色页写句评论"）。
import 现有 get_current_user / connect 即可。不要动 register/login。`,
  },
  {
    key: 'apijs', file: `${ROOT}/frontend/src/api.js`,
    job: `任务(C3+C9 前端接口)：在 api.js 末尾(社区段)新增两个导出，对接上面两个端点：
  export const getRecentComments = (limit = 20) => getJSON(\`/comments/recent?limit=\${limit}\`)
    （/comments/recent 匿名可访问，用现有 getJSON 即可；若你判断需带 token 用 authGetJSON 亦可，但端点是 optional auth，用 getJSON 更稳）
  export const getOnboarding = () => authGetJSON('/me/onboarding')
复用文件里已有的 getJSON / authGetJSON helper，不要重复定义。只加这两行，不动其它导出。`,
  },
]

phase('Impl')
const results = await parallel(TASKS.map((t) => () =>
  agent(
    `你是后端/接口实现工，只允许编辑：${t.file}\n${CTX}\n\n# 你的任务\n${t.job}\n\n` +
    `先 Read 文件理解现有风格，再 Edit 精确新增。完成后用 python -c 或读文件自检语法（前端文件可跳过运行）。返回结构化结果（return_shape 要写清实际字段）。`,
    { label: `r3:${t.key}`, phase: 'Impl', schema: IMPL_SCHEMA }
  )
))

return { impl: results.filter(Boolean) }
