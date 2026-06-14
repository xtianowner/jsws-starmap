export const meta = {
  name: 'community-r2-review',
  description: 'R2 改动对抗式验收：多维审查 → 每条发现再对抗确认，只回真实问题',
  phases: [
    { title: 'Review', detail: '5 维并行审查 R2 改动' },
    { title: 'Verify', detail: '每条发现对抗式确认真伪' },
  ],
}

const CONTEXT = `
# 背景：jsws 社区提升 R2 刚落地，现做对抗式验收。后端已 smoke 47/0、前端 build 通过。
你要找的是**这些断言没覆盖到的真实问题**（逻辑 bug / 安全 / 回归 / 集成不一致 / 体验断点），不是风格挑剔。

# R2 改了什么
- C13 安全：backend/.env 写入强随机 JSWS_SECRET；security.py 默认值时打 stderr 告警。
- C5 审核理由：suggestions 加 review_note 列；suggestions.py review 端点 ReviewIn.note 写入、list/mine 带出；前端 Moderation 审核 textarea、MyFeedback 展示。
- C6 通知：新建 notifications 表 + notifications.py(GET 列表/POST {id}/read/read_all，均 get_current_user + 本人校验)；
  suggestions.py review 后 _notify_submitter() 在同一 with conn 事务内 INSERT 通知；前端 NotificationBell（轮询60s+红点+面板）挂在 AuthBar。
- C1/C4 挂载：Arcs.jsx 挂 Comments(arc)、Factions.jsx 挂 Comments(faction)、Dossier.jsx 挂 CorrectionButton(profile,personality, e.id)、
  RelationEvo.jsx 挂 Comments(relation)+CorrectionButton(relation,rel_type)（用新暴露的 summary.primary_relation_id）。
- relation_evo.py：/relation/evolution 的 summary 新增 primary_relation_id + 每个 type 的 relation_id。
- 迁移：community_schema.sql（社区表规范 DDL）+ migrate_community.py（幂等：executescript + 探测加 review_note 列）。

# 硬约束（审查时校验是否被违反）
- 凭据不入库（除 .env）；通知只能本人读；新端点要鉴权。
- SQLite 单文件 + WAL；FK 开启（notifications.user_id REFERENCES users）。删用户前要先删 notifications（smoke 已修，但别处是否有删 user 的路径？）。
- 前端 Phase-1：只挂现有组件；不破坏既有视图。
- 文案中文；不臆造剧情。
`

const FINDINGS_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['dimension', 'findings'],
  properties: {
    dimension: { type: 'string' },
    findings: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: ['title', 'file', 'severity', 'detail', 'suggested_fix'],
        properties: {
          title: { type: 'string' },
          file: { type: 'string', description: '文件:行 或文件名' },
          severity: { type: 'string', enum: ['high', 'med', 'low'] },
          detail: { type: 'string', description: '具体问题 + 触发条件' },
          suggested_fix: { type: 'string' },
        },
      },
    },
  },
}

const VERDICT_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['title', 'is_real', 'severity', 'reason', 'fix'],
  properties: {
    title: { type: 'string' },
    is_real: { type: 'boolean', description: '独立复核后确认是真问题吗（存疑默认 false）' },
    severity: { type: 'string', enum: ['high', 'med', 'low'] },
    reason: { type: 'string' },
    fix: { type: 'string', description: '若 is_real，给最小修复方案' },
  },
}

const ROOT = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl'
const DIMS = [
  { key: 'backend-correctness', prompt: `后端逻辑正确性：读 ${ROOT}/backend/jsws/api/suggestions.py、notifications.py、relation_evo.py。重点：_notify_submitter 在 general(target_id 空)/target 已删/profile 等各分支是否都正确；通知事务原子性；relation_evo 的 primary_relation_id 在无关系/多类型/双向行时是否正确；list/mine 带出 review_note 的 dict-key 是否与前端一致。` },
  { key: 'security', prompt: `安全：读 ${ROOT}/backend/jsws/api/notifications.py、security.py、suggestions.py。重点：通知能否被非本人读取/标记（越权）；新端点鉴权是否齐；JSWS_SECRET 是否仅在 .env、有无被打印/泄露到日志或返回体；review 端点权限。也指出仍存在但 R2 未触及的高危（如 /ask /chat 仍无鉴权 C12、全站无限流 C14）作为 low（提示非本轮）。` },
  { key: 'frontend-integration', prompt: `前端集成与正确性：读 ${ROOT}/frontend/src/NotificationBell.jsx、AuthBar.jsx、views/Moderation.jsx、views/MyFeedback.jsx、api.js。重点：NotificationBell 的 interval 清理/卸载、未登录不请求、错误静默是否合理、z-index 与 auth-modal 冲突；api.js 的 getNotifications/markRead/reviewSuggestion(note) 签名与后端契约是否一致（字段名 items/unread/read、review_note）；Moderation note 空驳回二次确认逻辑。` },
  { key: 'mount-regression', prompt: `挂载回归：读 ${ROOT}/frontend/src/views/Arcs.jsx、views/Factions.jsx、Dossier.jsx、views/RelationEvo.jsx。重点：Comments/CorrectionButton 的 targetId 是否真的是对的数字 id（不是把实体 id 当关系 id）；primary_relation_id 为 null 时是否安全不渲染；新挂载是否破坏原详情布局/滚动；import 路径正确性。` },
  { key: 'migration-data', prompt: `迁移与数据完整性：读 ${ROOT}/backend/jsws/store/community_schema.sql、${ROOT}/backend/data/migrate_community.py、${ROOT}/backend/tests/smoke_test.py。重点：迁移幂等性（重复跑是否安全）；community_schema.sql 与现有库实际 DDL 是否冲突（IF NOT EXISTS 不会改已存在表→review_note 仅靠 ALTER 探测，新库 fresh init 是否也能拿到 review_note？）；smoke 清理 FK 顺序是否还有遗漏路径。` },
]

phase('Review')
const reviewed = await pipeline(
  DIMS,
  (d) => agent(
    `${CONTEXT}\n\n# 你的审查维度：${d.key}\n${d.prompt}\n\n实际读文件核对，只报真实问题（没有就返回空 findings）。`,
    { label: `review:${d.key}`, phase: 'Review', schema: FINDINGS_SCHEMA }
  ),
  // 每条发现对抗式确认（存疑默认非真）
  (review) => parallel((review?.findings || []).map((f) => () =>
    agent(
      `${CONTEXT}\n\n# 独立复核以下被报告的问题，倾向证伪（不确定就判 is_real=false）：\n` +
      `标题：${f.title}\n文件：${f.file}\n描述：${f.detail}\n建议修复：${f.suggested_fix}\n\n` +
      `亲自读相关文件验证。只有你能明确复现/确认才判 is_real=true。`,
      { label: `verify:${(f.file || f.title).slice(0, 24)}`, phase: 'Verify', schema: VERDICT_SCHEMA }
    )
  ))
)

const confirmed = reviewed.flat().filter(Boolean).filter((v) => v.is_real)
return {
  total_raw: reviewed.flat().filter(Boolean).length,
  confirmed_count: confirmed.length,
  confirmed: confirmed.sort((a, b) => ({ high: 0, med: 1, low: 2 }[a.severity] - { high: 0, med: 1, low: 2 }[b.severity])),
}
