export const meta = {
  name: 'jsws-community-backend',
  description: '并行建社区+功能后端模块(auth/comments/suggestions/ask/relation-evo)，各独立router',
  phases: [{ title: 'backend', detail: '每 agent 一个 router 模块' }],
}

const BE = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend'
const API = BE + '/jsws/api'

const RET = {
  type: 'object',
  properties: { module: { type: 'string' }, endpoints: { type: 'array', items: { type: 'string' } },
    status: { type: 'string', enum: ['ok', 'partial', 'failed'] } },
  required: ['module', 'status'],
}

const COMMON = `项目后端：FastAPI，模块在 ${API}/，conda env=base。
DB：from jsws.store.db import connect → sqlite 连接(c.execute(...).fetchone()/.fetchall() 行可 dict(row) 或 row['col'])。with conn: 包裹写操作。
鉴权(已建)：from jsws.api.security import get_current_user, get_optional_user, require_role —— FastAPI 依赖，get_current_user 要求登录(否则401)返回 {id,username,display_name,role}。
已建表：users(id,username,pw_hash,display_name,role,created_at) / comments(id,user_id,target_type,target_id,parent_id,body,created_at,deleted) / suggestions(id,user_id,target_type,target_id,field,current_value,proposed_value,reason,status,reviewer_id,reviewed_at,created_at)。
规则：① 每个模块导出 router = APIRouter(prefix="/api")。② 【不要改 app.py】(主控统一 include_router)。③ 不要启动服务器。④ 端点函数内 import 重依赖(降级友好)。⑤ 写完用 python -c "import ast; ast.parse(open('文件').read())" 自查语法。cwd=${BE}。`

const TASKS = [
  { key: 'auth', file: 'auth.py', prompt: `${COMMON}

建 ${API}/auth.py —— 用户鉴权端点，用 jsws.api.security 的 hash_password/verify_password/create_token/get_current_user。
- POST /api/auth/register  body{username,password,display_name?} → 校验 username 未占用、password>=6位 → 存 users(pw_hash=hash_password) → 返回 {token:create_token(uid), user:{id,username,display_name,role}}
- POST /api/auth/login     body{username,password} → 查 user、verify_password → 返回 {token, user}；失败 401
- GET  /api/auth/me        依赖 get_current_user → 返回当前用户
用 pydantic BaseModel 或 dict body 均可。返回 {module:'auth', endpoints:[...], status}。` },

  { key: 'comments', file: 'comments.py', prompt: `${COMMON}

建 ${API}/comments.py —— 评论(挂在 entity/event/relation/arc/faction 上，支持楼中楼)。
- POST /api/comments  依赖 get_current_user，body{target_type,target_id,parent_id?,body} → 插 comments → 返回新评论(含 user display_name)
- GET  /api/comments?target_type=&target_id=  依赖 get_optional_user(匿名可看) → 返回该目标的评论列表(JOIN users 拿 username/display_name)，按 created_at 升序，组织成楼中楼(顶层 + 各自 replies)，过滤 deleted=1
- DELETE /api/comments/{cid}  依赖 get_current_user → 仅作者本人或 role in(mod,admin) 可删(软删 deleted=1)，否则 403
返回 {module:'comments', endpoints:[...], status}。` },

  { key: 'suggestions', file: 'suggestions.py', prompt: `${COMMON}

建 ${API}/suggestions.py —— 众包纠错(提建议→审核→采纳即写回数据)。
- POST /api/suggestions  依赖 get_current_user，body{target_type,target_id?,field?,current_value?,proposed_value,reason?} → 插 suggestions(status=pending)
- GET  /api/suggestions?status=pending  依赖 get_optional_user → 列建议(JOIN users 拿提交者名)，按 created_at 降序
- GET  /api/suggestions/mine  依赖 get_current_user → 我提交的
- POST /api/suggestions/{sid}/review  依赖 require_role('mod','admin')，body{action:'accept'|'reject'} →
    更新 status/reviewer_id/reviewed_at；若 accept，【安全地】把 proposed_value 写回目标：仅白名单 (target_type,field)：
    ('relation','rel_type')→UPDATE relations SET rel_type=? WHERE id=target_id；
    ('entity','summary')→UPDATE entities SET summary=? WHERE id=target_id；
    ('profile','personality')→UPDATE profiles SET personality=? WHERE entity_id=target_id；
    其它组合暂不自动写回(只标 accepted)。
返回 {module:'suggestions', endpoints:[...], status}。` },

  { key: 'ask', file: 'ask.py', prompt: `${COMMON}

建 ${API}/ask.py —— 世界问答 RAG：问任意关于《绝世无双》的问题 → 语义检索全书 + LLM 答 + 原文引用。
- 先 Read ${BE}/jsws/agent.py 看它如何调用 LLM(DeepSeek，load_dotenv + openai 兼容客户端)，复用同样的调用方式。
- 先 Read ${BE}/jsws/retrieval.py 确认 semantic(query,k) 用法(返回 [{chapter,text,score}])。
- POST /api/ask  body{question, k?=6} → 端点内：passages = retrieval.semantic(question, k)；拼 context(各段带"第X章")；调 LLM(system:你是绝世无双知识助手，仅依据提供的原文片段回答，引用章节，不知道就说不知道)；返回 {answer, citations:[{chapter,text}]}。
- 向量服务不可用(semantic异常)时降级：返回 {answer:'向量检索暂不可用', citations:[]}，别 500。
返回 {module:'ask', endpoints:[...], status}。` },

  { key: 'relation-evo', file: 'relation_evo.py', prompt: `${COMMON}

建 ${API}/relation_evo.py —— 关系演进时间线：某对人物的关系如何随章节演变。
- GET /api/relation/evolution?a_id=&b_id=  → 取这两人之间所有 relations 行(双向)，每行连 relation_evidence(章节+snippet)；把所有(类型,章节,snippet)按章节排序，形成时间线 timeline:[{chapter,type,snippet}]；并返回 summary:{a_name,b_name, types:[{type,total_weight}], span:[最早章,最晚章]}。
  这样前端能展示"室友(早期)→暧昧(中期)→恋人(后期)"的演进。
- 关系类型配色由前端处理，后端只给数据。
返回 {module:'relation-evo', endpoints:[...], status}。` },
]

phase('backend')
const res = await parallel(
  TASKS.map((t) => () => agent(t.prompt, { label: `be:${t.key}`, phase: 'backend', model: 'sonnet', schema: RET }))
)
return res.filter(Boolean)
