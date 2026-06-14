export const meta = {
  name: 'community-uplift-r1',
  description: 'jsws 社区提升第1轮：学习优秀社区范式 → 审计当前差距 → 综合可落地 backlog',
  phases: [
    { title: 'Research', detail: '6 个优秀社区范式并行拆解' },
    { title: 'Audit', detail: '6 个维度并行审计当前实现' },
    { title: 'Synthesize', detail: '合并为优先级 backlog + R1 落地集' },
  ],
}

// ---- 接地事实：当前 jsws 社区真实实现（喂给 agent，避免空想）----
const FACTS = `
# jsws（绝世无双·赛博世界）项目背景
从 863 万字电竞小说《绝世无双》构建的「可检索/可视化/可对话/可共建」电子小说世界。
读者社区围绕「人物/关系/事件/势力/故事弧」的知识共建 + 讨论 + 纠错。

# 当前社区后端（FastAPI :8000，SQLite backend/data/jsws.db）
- auth.py：注册(username/password/display_name，role 硬编码 'user')、登录、/auth/me。HMAC token 30天。
  缺：邮箱、找回密码、用户主页、头像、个人简介。
- comments.py：POST/GET/DELETE 评论。target_type ∈ {entity,event,relation,arc,faction}。
  楼中楼仅一层视觉缩进（parent_id）。软删除。
  缺：点赞/投票、编辑、置顶、排序、分页、举报、@提及。
- suggestions.py：提交/我的/列表(按status)/审核。白名单自动写回仅 3 种字段
  (relation,rel_type)/(entity,summary)/(profile,personality)。审核卡已带 context
  (subject/live_value/exists/writeback/impact)。status: pending/accepted/rejected。
  缺：采纳后通知提交者、申诉、建议下的讨论串、贡献激励。
- security.py：pbkdf2 + hmac token，角色 user/mod/admin，require_role。缺：限流、防滥用。

# 当前社区前端（React+Vite :5173）
- AuthBar：登录/注册弹窗 + 角色徽章(管理员金/协管青/用户暗)。
- Comments.jsx：内联样式，楼中楼，刷新/回复/删除/骨架屏/空状态「来抢沙发」。
- MyFeedback.jsx（/feedback，登录可见）：方式一精确纠错引导 + 方式二通用报错表单 + 我的纠错列表。
- Moderation.jsx（/moderation，mod/admin 可见）：审核队列 context 卡 + stale 警告 + 影响范围 chips。
- CorrectionButton.jsx：字段级纠错触发。
- 导航按角色门控：/feedback(user)、/moderation(mod)。

# 数据现状（冷启动）
users=2(XTian admin / demo user)、comments=1、suggestions=2 pending。功能完整但社区是冷的、空的。

# 硬约束（agent 必须遵守）
- 面向用户的文案用中文。
- 前端双闸门：Phase 1 只做功能链路（复用现有技术栈 + 默认样式，不投入精细视觉），
  Phase 2 美化需用户显式确认。每个改进项必须标 phase1_safe（true=只动功能/不需要精细 UI）。
- 不臆造剧情/人物事实（涉及种子内容时必须可由原文支撑或用中性占位）。
- 运行期 LLM 走 ai_model_client(DeepSeek)；构建期批处理走 Claude subagent。
- SQLite 单文件，schema 变更要给可逆迁移；不破坏现有 40/0 smoke test。
`

const RESEARCH_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['paradigm', 'core_principles', 'applicable_to_jsws', 'feature_ideas'],
  properties: {
    paradigm: { type: 'string' },
    core_principles: { type: 'array', items: { type: 'string' }, description: '该社区为何成功的底层机制（3-6条）' },
    applicable_to_jsws: { type: 'array', items: { type: 'string' }, description: '哪些机制适配 jsws 这种「小说知识共建」社区（含为何适配/为何不适配）' },
    feature_ideas: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'what', 'why', 'fits_because'],
        properties: {
          name: { type: 'string' },
          what: { type: 'string', description: '具体做什么（落到 jsws 的 comments/suggestions/users 等）' },
          why: { type: 'string', description: '解决什么冷启动/友好度/留存/质量问题' },
          fits_because: { type: 'string' },
        },
      },
    },
  },
}

const AUDIT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['dimension', 'current_state', 'gaps', 'quick_wins'],
  properties: {
    dimension: { type: 'string' },
    current_state: { type: 'string', description: '基于 FACTS/真实代码，当前这一维度做到什么程度' },
    gaps: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['gap', 'severity', 'evidence'],
        properties: {
          gap: { type: 'string' },
          severity: { type: 'string', enum: ['high', 'med', 'low'] },
          evidence: { type: 'string', description: '指向具体文件/端点/数据现状的证据' },
        },
      },
    },
    quick_wins: { type: 'array', items: { type: 'string' }, description: '低风险高收益、Phase1 可做的速赢' },
  },
}

const BACKLOG_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['backlog', 'r1_set', 'rationale'],
  properties: {
    backlog: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'title', 'category', 'what', 'why', 'backend_changes', 'frontend_changes', 'phase1_safe', 'effort', 'risk', 'priority'],
        properties: {
          id: { type: 'string', description: '如 C1/C2' },
          title: { type: 'string' },
          category: { type: 'string', description: 'engagement/contribution/moderation/trust-safety/onboarding/discovery/profile/system-admin 之一' },
          what: { type: 'string' },
          why: { type: 'string' },
          backend_changes: { type: 'string', description: '具体到文件/端点/表；无则写 none' },
          frontend_changes: { type: 'string', description: '具体到组件/视图；无则写 none' },
          phase1_safe: { type: 'boolean' },
          effort: { type: 'string', enum: ['S', 'M', 'L'] },
          risk: { type: 'string', enum: ['low', 'med', 'high'] },
          priority: { type: 'integer', minimum: 1, maximum: 5, description: '5=最高' },
          depends_on: { type: 'string', description: '依赖的其它项 id，无则 none' },
        },
      },
    },
    r1_set: {
      type: 'array',
      items: { type: 'string' },
      description: '建议本轮(R1)立即落地的 3-6 个 backlog id：优先 phase1_safe + low risk + 高优先 + 直接提升友好度/冷启动',
    },
    rationale: { type: 'string', description: '为何这样排序与选 R1 集（一段话）' },
  },
}

// ---------------- Phase A: Research ----------------
phase('Research')
const PARADIGMS = [
  { key: 'reddit', prompt: 'Reddit / 论坛范式：投票排序、楼中楼、karma、版块、热度衰减。重点拆解「投票+楼层」如何让优质讨论浮现，以及对小说人物/关系页讨论区的适配。' },
  { key: 'stackoverflow', prompt: 'Stack Overflow 范式：声望、徽章、编辑-复审、采纳答案、社区编辑权随声望解锁。重点拆解「贡献激励 + 渐进信任」如何驱动高质量知识共建，映射到 jsws 的 suggestions 纠错与审核。' },
  { key: 'wiki', prompt: '维基/Fandom Wiki 范式：编辑历史、Talk 讨论页、版本回滚、引用来源要求、协作编辑。重点拆解「可追溯 + 来源约束」如何保证知识准确，映射到 jsws「不臆造剧情、需原文证据」的硬约束。' },
  { key: 'discord-fandom', prompt: 'Discord / 粉丝社群范式：身份/角色、欢迎引导、轻量互动(表情回应)、活动/话题。重点拆解「归属感 + 低门槛互动 + 新人引导」如何破冷启动，映射到 jsws 当前 2 用户的冷社区。' },
  { key: 'notion-linear', prompt: 'Notion / Linear 范式：极简清爽 UX、清晰空状态引导、键盘优先、即时反馈。重点拆解「低摩擦 + 优秀空状态」如何让新用户第一分钟就上手，映射到 jsws 的评论区/纠错页空状态与首次体验。' },
  { key: 'moderation-trust', prompt: '现代审核与信任安全范式（Reddit/SO/Discord 的 mod 工具 + 透明度）：审核日志、申诉、举报分流、限流防滥用、影子封禁、社区准则。重点拆解「透明 + 可申诉 + 防滥用」如何让审核既高效又被信任，映射到 jsws 的 review 流程。' },
]
const research = await parallel(PARADIGMS.map((p) => () =>
  agent(
    `你在为 jsws 小说知识共建社区做范式研究。\n${FACTS}\n\n# 你的范式\n${p.prompt}\n\n` +
    `要求：拆解该社区成功的核心机制；判断哪些机制适配 jsws（小说知识共建+讨论+纠错，当前冷启动 2 用户），哪些不适配并说明；产出落到 jsws 现有 comments/suggestions/users/角色页 的具体 feature 想法。只输出结构化结果，文案中文。`,
    { label: `research:${p.key}`, phase: 'Research', schema: RESEARCH_SCHEMA }
  )
))
const researchOk = research.filter(Boolean)
log(`Research 完成：${researchOk.length}/${PARADIGMS.length} 个范式`)

// ---------------- Phase B: Audit ----------------
phase('Audit')
const DIMENSIONS = [
  { key: 'engagement', prompt: '互动与参与度：评论的发现入口、点赞/投票、排序、@提及、热度、是否能形成讨论。当前 comments.py 无投票无排序无编辑。' },
  { key: 'contribution', prompt: '贡献与共建：纠错提交体验、字段覆盖面(目前白名单仅3种)、采纳反馈、是否激励持续贡献。读 suggestions.py。' },
  { key: 'moderation', prompt: '审核与治理：审核效率、透明度(审核日志/理由)、申诉、批量处理、协管(mod)赋权路径。当前无审核日志、无申诉、admin/mod 提权仅靠手改 SQL。' },
  { key: 'trust-safety', prompt: '信任与安全：限流、防刷、举报、垃圾内容、软删可见性、密码强度。当前 security.py 无限流，无举报，注册仅校验密码≥6位。' },
  { key: 'onboarding-discovery', prompt: '新手引导与社区可发现性：注册后第一步、社区入口在导航哪、空状态引导、是否有「社区/活跃」聚合页让人看到讨论在哪。当前社区分散在各角色页评论区 + /feedback + /moderation，无聚合社区页。' },
  { key: 'profile-identity', prompt: '用户身份与主页：是否有个人主页(我的评论/我的纠错/贡献统计/徽章)、显示名/头像、贡献可见性。当前仅 display_name + 角色徽章，无主页(MyFeedback 只列纠错)。' },
]
const audit = await parallel(DIMENSIONS.map((d) => () =>
  agent(
    `你在审计 jsws 社区的某一维度，必须基于真实实现（可读 backend/jsws/api/*.py 与 frontend/src 下文件核对）。\n${FACTS}\n\n# 审计维度\n${d.prompt}\n\n` +
    `要求：客观描述当前做到的程度；列出 gap 并标 severity(high/med/low) + 指向文件/端点/数据的证据；给出 Phase1 可做的 quick_wins。只输出结构化结果，文案中文。`,
    { label: `audit:${d.key}`, phase: 'Audit', schema: AUDIT_SCHEMA }
  )
))
const auditOk = audit.filter(Boolean)
log(`Audit 完成：${auditOk.length}/${DIMENSIONS.length} 个维度`)

// ---------------- Phase C: Synthesize ----------------
phase('Synthesize')
const backlog = await agent(
  `你是 jsws 社区的产品负责人。下面是 6 份优秀社区范式研究 + 6 份当前实现审计。\n${FACTS}\n\n` +
  `# 范式研究结果\n${JSON.stringify(researchOk, null, 2)}\n\n` +
  `# 当前实现审计结果\n${JSON.stringify(auditOk, null, 2)}\n\n` +
  `任务：合并成一份「社区提升优先级 backlog」。每项给 backend_changes / frontend_changes（具体到文件/端点/表/组件）、phase1_safe、effort(S/M/L)、risk、priority(1-5)、depends_on。\n` +
  `然后选出 R1 立即落地集(r1_set)：3-6 个 phase1_safe=true + risk=low + 高优先、能直接提升「友好度/破冷启动/审核透明度/系统管理」的项。\n` +
  `排序原则：破冷启动 > 降低参与摩擦 > 审核透明与系统管理 > 长期激励。避免需要精细 UI(Phase2)或高风险 schema 重构的项进 R1。只输出结构化结果，文案中文。`,
  { label: 'synthesize:backlog', phase: 'Synthesize', schema: BACKLOG_SCHEMA }
)

return {
  research_count: researchOk.length,
  audit_count: auditOk.length,
  backlog: backlog.backlog,
  r1_set: backlog.r1_set,
  rationale: backlog.rationale,
}
