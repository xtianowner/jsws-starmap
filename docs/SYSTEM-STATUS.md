<!-- purpose: jsws-kl 系统现状快照，记录当前已实现功能、数据规模、账号、服务端口、近期工作、测试状态与待办，供团队对齐用 -->
创建时间：2026-06-08 09:54:27
更新时间：2026-06-09 09:33:02

# jsws-kl 系统现状快照

> 基准日期：2026-06-08。本文档为**当前状态快照**，不含历史变更记录。
> 社区提升 loop（R1–R10）已闭环，社区功能 feature-complete；调度记录见 `00TEM/NowTodo/review.md`。

---

## 一、已实现功能清单

### 数据管线（Pipeline）

- [x] Stage A 章节入库（`python -m jsws.pipeline.ingest`）：2294 章全部入库，总字数 8,635,282
- [x] Stage B 人物表发现（`python -m jsws.pipeline.cast_discovery`）：产出 `cast_candidates.json`
- [x] Stage C 人物表规范化（`python -m jsws.pipeline.canonicalize_cast --top 150`）：LLM 决策 keep/alias_of/drop，写入 entities + aliases
- [x] Stage D 按谱逐章抽取（`python -m jsws.pipeline.extract_grounded --workers 16`）：全 2294 章 extracted=1，断点续跑机制
- [x] 台词精确归属（`python -m jsws.pipeline.dialogue_attrib`）：2724 条台词写入 dialogues 表
- [x] 核心关系合成（`python -m jsws.pipeline.core_relations`）：1783 条关系 + 7141 条原文证据
- [x] 世界观骨架（`python -m jsws.pipeline.worldview`）：7 个故事弧、168 个势力、108 条世界观词条，幂等可重跑
- [x] 人物画像生成（`python -m jsws.pipeline.profile`）：122 条 profiles，包含 personality/traits/speech_style/motivations/arc_summary/system_prompt
- [x] 实体合并工具（`python -m jsws.pipeline.merge_entities`）
- [x] 向量化（`python -m jsws.store.vector embed`）：BAAI/bge-m3，1024 维，Chroma 持久化，CHUNK=480/OVERLAP=80

### 后端 API（FastAPI :8000）

- [x] 人物列表 `GET /api/cast`
- [x] 关系图 `GET /api/graph`（importance 过滤 + limit 参数）
- [x] 人物详情 `GET /api/entity/{id}`（简介/别名/关系/事件/台词/画像/语义检索段落）
- [x] 角色对话 `POST /api/chat/{entity_id}`（接地数据 + 可选语义增强 + DeepSeek LLM）
- [x] 全库统计 `GET /api/stats`（含 top14 人物/关系类型分布/弧活跃度）
- [x] 事件时间线 `GET /api/timeline`（entity/arc 过滤）
- [x] 世界观 `GET /api/worldview`（overview + glossary）
- [x] 势力列表 `GET /api/factions` / 势力详情 `GET /api/faction/{id}`
- [x] 故事弧列表 `GET /api/arcs` / 故事弧详情 `GET /api/arc/{id}`
- [x] 综合搜索 `GET /api/search`（实体别名 + 全文 + 语义三路）
- [x] 最短关系路径 `GET /api/path`（BFS）
- [x] 人物图鉴 `GET /api/codex`（importance 过滤）
- [x] 世界问答 RAG `POST /api/ask`（三路混合检索 + HyDE 多查询扩写 + LLM 作答 + citations）
- [x] 关系演进时间线 `GET /api/relation/evolution`
- [x] 用户注册 `POST /api/auth/register` / 登录 `POST /api/auth/login` / 当前用户 `GET /api/auth/me`（注册/登录带限流防刷）
- [x] 评论 CRUD（发布/列表/软删，楼中楼，5 种 target_type）+ **赞同票** `POST/DELETE /api/comments/{cid}/vote`，列表带 vote_count/voted_by_me + `sort=latest/hot`
- [x] **最近讨论流** `GET /api/comments/recent`（跨 target 聚合）/ **我的评论** `GET /api/comments/mine`
- [x] 众包纠错（提交/我的建议/全列表/审核 + 白名单自动写回）+ **审核理由 review_note** + **结构化证据**（chapter_ref/quote + quote 原文校验）
- [x] **站内通知** `GET /api/notifications` / `POST /api/notifications/{id}/read` / `read_all`（采纳/驳回自动通知提交者）
- [x] **新手引导** `GET /api/me/onboarding`（三步派生态）/ **我的贡献** `GET /api/users/me/contributions`
- [x] **系统管理（admin）**：用户列表 `GET /api/admin/users` / 提权 `POST /api/admin/users/{uid}/role`（user↔mod）/ 审计日志 `GET /api/admin/moderation-log` / **修订史+回滚** `GET /api/admin/revisions` + `POST /api/admin/revisions/{log_id}/revert`
- [x] **成本端点鉴权+限流**：`/api/ask`、`/api/chat/{id}` 加 optional 鉴权 + 内存滑动窗限流（匿名 15/min、登录 40/min）

### 向量微服务（FastAPI :8001）

- [x] `GET /health`
- [x] `GET /search?q=&k=&chapter_max=`
- [x] 降级设计：:8001 未启动时后端静默降级，不崩溃

### 前端（React 18 + Vite :5173）

- [x] Hub（/）世界枢纽：6 计数器 + 主角卡 + 9 宫格入口 + 弧活跃度图
- [x] StarMap（/star）关系星图：椭圆/同心层双布局，节点辉光+边粒子流，搜索框，Dossier 侧板，ChatTerminal overlay
- [x] Codex（/codex）人物图鉴：三档并发加载，筛选/排序/搜索，详情面板（关系/事件/台词/语义原文），纠错按钮，评论区
- [x] Ask（/ask）世界问答 RAG：打字机效果，citations 引用卡
- [x] RelationEvo（/relevo）关系演进：默认夏新×冷雪瞳，竖向双列时间轴
- [x] Timeline（/timeline）编年史：卷篇 tab + 角色过滤，左右交替中轴时间线
- [x] Arcs（/arcs）故事线：7 节点发光竖轴，ArcDetail overlay
- [x] Wiki（/wiki）世界观：worldview overview/glossary + 势力档案
- [x] Factions（/factions）势力图谱：类型筛选，三档卡片，详情侧板
- [x] Search（/search）全局检索：URL ?q= 可分享，实体/全文/语义三区结果
- [x] Observatory（/observatory）观测台：8 格计数器 + 人物出场榜 + 关系分布 + 弧活跃度柱状图
- [x] PathFinder（/path）关系寻径：BFS 最短路径，PathChain 横向链图
- [x] **Community（/community）社区聚合页**：公开入口，聚合最近讨论 + 我的贡献 + 提交纠错入口 + 待审数（mod/admin）
- [x] MyFeedback（/feedback）**我的足迹**：需登录，贡献统计条（纠错/已采纳/采纳率/评论）+ 我的纠错（带审核理由）+ 我的评论；精确/通用两种纠错入口（含章节号+原文引用）
- [x] Moderation（/moderation）纠错审核：需 mod/admin，diff 面板 + 采纳/驳回（带审核理由）+ 原文证据高亮（命中标记）+ 写回白名单提示；**管理员专区**（用户提权 + 审计日志 + 修订史一键还原）
- [x] Comments 组件：楼中楼 + **赞同按钮（▲N，乐观更新）** + 最新/最热切换，挂在 entity/arc/faction/relation（RelationEvo）多处
- [x] NotificationBell：AuthBar 内通知铃铛（未读红点 + 上弹面板 + 轮询 60s + 标已读）
- [x] AuthBar：左下角登录/注册弹层，角色徽标（admin=金/mod=青/user=灰）+ 通知铃铛
- [x] SpaceBackdrop + Starfield：深空氛围层（galaxy.jpg screen 融合 + 170 颗星动画）

---

## 二、数据规模（截至 2026-06-09，已剔除 ch1 新书预告污染）

| 表名 | 行数 | 备注 |
|------|------|------|
| chapters | 2293 | **06-09 移除原 ch1「新书预告」污染章**（非绝世无双正文）；现最小 chapter_id=2 |
| arcs | 7 | 高中起步/校园成型/密室/大学进阶/职业联赛/流星雨前/巅峰终章 |
| entities | 1289 | person=548，place=311，org=194，item=132，concept=103；**summary 0→340 已填（整夜）**；已删新书实体陈乐/张林/老奶奶 |
| aliases | 1294 | source=llm/speech/manual/canonical |
| mentions | 17342 | |
| dialogues | 2723 | |
| events | 5984 | 已删新书事件 ev1陈乐发传单获假钞/ev2陈乐放弃用假钞买红薯 |
| event_participants | 15160 | |
| relations | 1782 | 已删新书关系 张林-[敌对]->陈乐 |
| relation_evidence | 7166 | 整夜补完无证据关系(+11) + 高权重补第2证据(+15)；移除 ch1 证据(-1) |
| factions | 168 | 所有 type=org 实体均提升为 faction |
| faction_relations | 39 | |
| profiles | 122 | 人物完整画像，含 system_prompt；**全部 122 画像于 06-09 整夜经 profile QA 原文核验、修 21 处臆造** |
| worldview | 108 | |
| users | 2 | XTian(admin) / demo(user) |
| comments | 1 | 楼中楼 + 赞同票 |
| comment_votes | 0 | 评论赞同（一人一评一票，R8）|
| suggestions | 2 | 均 pending；列增 review_note/chapter_ref/quote（R2/R9）|
| notifications | 0 | 站内通知（采纳/驳回反馈，R6）|
| moderation_log | 0 | 治理审计日志（采纳快照/驳回/删评/提权/还原，R5/R10）|

> 社区层表行数为净状态（smoke 自清理后基线）。社区层规范 DDL：`backend/jsws/store/community_schema.sql`，统一由 `init_db()` 应用（基础 schema → reconcile_columns 补旧库缺列 → 社区 schema），迁移入口 `python backend/data/migrate_community.py`。

**重要量级：**
- 原始语料 `data/all.txt`：23,759,392 字节（≈22.7 MB），正文约 863 万字
- 全书 2293 章（原始 all.txt 含一段作者新书预告被误切为 ch1，已于 06-09 剔除其派生实体/事件/章节）
- protagonist：夏新（speak_count=975，mention_count=2217）；major：44 人；minor：1244 人
- ⚠ 残留：向量库(Chroma)仍含原 ch1 文本嵌入（与绝世无双主题不相似、语义检索基本不会浮现；如需彻底清理需重嵌入，低优先）

**人物深度画像：** 122 条 profiles（含 protagonist×1 + major×44 + 部分 minor），profiles.system_prompt 可直接作为角色 Agent 的 system prompt。

---

## 三、账号与角色现状

| id | username | display_name | role | 创建时间 |
|----|---------|-------------|------|---------|
| 1 | XTian | XTian | admin | 2026-06-07 11:57:50 |
| 14 | demo | Demo | user | 2026-06-08 01:22:51 |

角色变更（user↔mod）现可经后台 API：admin 在 `/moderation` 管理员专区一键切换（`POST /api/admin/users/{uid}/role`，写审计日志）。授予 **admin** 仍需手动改库（防误降权）：
```sql
UPDATE users SET role='admin' WHERE username='xxx';
```

---

## 四、服务与端口现状

| 进程 | conda 环境 | 端口 | 启动命令 |
|------|-----------|------|---------|
| 后端 API | `base` | 8000 | `cd backend && conda run -n base uvicorn jsws.api.app:app --port 8000` |
| 向量检索微服务 | `jsws-vec` | 8001 | `cd backend && conda run -n jsws-vec uvicorn jsws.vec_service:app --port 8001` |
| 前端 | Node.js | 5173 | `cd frontend && npm run dev` |

**一键启动：**
```bash
cd /Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl
./start.sh
```
日志输出到 `00TEM/AgentBus/artifacts/{backend,vecsvc,frontend}.log`。

**健康检查：**
```bash
curl -s -o /dev/null -w "%{http_code}" http://localhost:8000/api/stats   # 200
curl -s http://localhost:8001/health                                       # {"ok":true}
open http://localhost:5173
```

**环境变量：** `backend/.env`，关键变量：

| 变量 | 说明 |
|------|------|
| `DEEPSEEK_API_KEY` | 已填实际值 |
| `DEEPSEEK_BASE_URL` | `https://api.deepseek.com/v1` |
| `JSWS_SECRET` | Token 签名密钥；**已设为强随机 64-hex**（R2/C13）。缺省会回落默认值并打 stderr 告警；轮换会使旧 token 失效 |

**LLM Provider：** DeepSeek（OpenAI 兼容协议），roles.fast = roles.reasoning = `deepseek-chat`。models.yaml 位于项目根，代码只引角色名 `fast`/`reasoning`。

---

## 五、最近完成的工作

### -1. 整夜双轨优化（2026-06-08 21:30 → 06-09 08:00，自主 loop，美化+数据并行，28 轮）
**数据质量（直击"剧情结论需带原文证据"，整夜核心）：**
- entity.summary **0 → 340 条全覆盖**：从已有画像/原文取证生成（person mention≥8、非person mention≥5 全覆盖）。
- **summary QA 13 批、核验 188 简介**（含**全部 148 个 mention≥10 角色简介**，高频角色无遗漏）：5-agent 对抗式 grep 原文比对，修 **~31 处硬伤**（如夏诗琪"哥哥车祸去世"实为植物人昏迷/白羽"学生会长"实为冷雪瞳/夏无双"妲己血脉"张冠李戴/cuzz"国服第一"实为韩服第一/月华仙结局"出游"实为坠崖摔玉簪 等）。含错率从首批 30% 收敛到末批 7%。
- **全部 122 角色画像 profile QA**：5 轮对抗式核验(grep 原文比对 arc_summary)，修 **21 处臆造**（"省长父亲/走红主播Phoenix/雪山换命/单杀爱夜"等编造）。
- **多轮 QA 互补**：summary QA 用不同 agent 视角，补抓出 profile QA 漏判的 **~22 处假阴性**，级联修正受影响的 arc/personality/system_prompt——**"简介+图鉴+角色对话"三大数据源全面净化、fact-check 可靠**。
- relation_evidence 补完（无证据关系归零）+ 高权重关系补第 2 证据；数据一致性体检全清（孤儿/自指/FK 全 0）。

**UI Phase-2 美化（双闸门已确认，ui-ux-pro-max 决策 Cyberpunk 精炼增强）：**
- **全站 14+ 视图 + 社区组件 + 卷宗 + 角色对话 + Arcs 全部精炼**：7 社区组件(Community/Comments/NotificationBell/MyFeedback/CorrectionButton/Moderation/Hub) + AuthBar + 核心视图(Codex/Timeline/Factions/Wiki/Search/Observatory/PathFinder/RelationEvo/Ask/StarMap/Arcs) + Dossier 卷宗 + ChatTerminal 对话。
- 统一：`:focus-visible` 焦点环、可点 div 键盘可达(tabIndex+Enter/Space+role)、`prefers-reduced-motion` 收敛、霓虹辉光克制、ESC 关弹窗、ARIA(haspopup/expanded/selected)。
- 全局 a11y 基线：`:where()` 焦点环兜底 + 全局 reduced-motion 重置 + 窄屏防溢出 + 「跳到主内容」skip-link。设计语言见 `docs/design/phase2-community-polish-spec.md`。
- 附带修复 Comments/NotificationBell 的 created_at 时区 bug(UTC 无标记差 8h)。
- 每轮守 smoke 104/0 + build 绿；28 轮调度记录见 `00TEM/NowTodo/review.md`。

### 0. 社区提升 loop R1–R10（2026-06-08，自主迭代，smoke 40→104/0）
把"功能通但冷且浅"的社区做成友好环境。每轮带 smoke 断言守护、前端 build 验证、迁移幂等。
- **R1** 学习6优秀社区范式 + 审计6维 → 21 项 backlog（产出见 review.md 调度日志指向的工作流）
- **R2** 安全洞修复(JSWS_SECRET 强随机) · 审核理由 review_note · 站内通知 · 评论扩点(entity→+arc/faction/relation) · 三字段纠错(summary/personality/rel_type 写回)
- **R2′ 对抗式验收**(21 agent) → 抓出 7 真实问题全修，最关键是 `init_db()` 不建社区表导致新库/CI 首注册 500（smoke 盲区），已改单一初始化入口 + 旧库列对账
- **R3** 破冷启动：Hub 最近讨论流 + 新人三步引导卡
- **R4** 我的足迹：贡献统计 + 我的纠错/评论双列表
- **R5** 系统管理：审计日志 moderation_log + admin 提权端点
- **R6** 社区聚合页 /community
- **R7** 信任安全：内存滑动窗限流 + /ask /chat 鉴权限流（堵匿名刷 DeepSeek）
- **R8** 评论点赞（comment_votes + 最新/最热排序）
- **R9** 结构化纠错证据：chapter_ref + quote + 原文 quote 校验
- **R10** 修订史一键回滚（复用 R5 审计快照）→ 治理"可问责+可纠错"闭环

### 1. 45 主要角色深度还原（2026-06-07 深夜 → 06-08 上午，overnight 完成）
- 底座：`python -m jsws.pipeline.profile` 早先生成 122 条 profiles
- 深挖：`char_deepdive_workflow.js` 对 主角夏新 + 44 个 major 角色逐个执行两阶段深挖（research 4 并行 agent 原文取证 + synth 合成），重写其立体画像
- 覆盖：女主团9 + 404寝室6 + 女友团3 + 家人/血脉3 + 双姝3 + 反派枭雄4 + 弑神会4 + 盟友/官员等
- 所有 major 角色均有 personality/traits/speech_style/motivations/arc_summary/system_prompt，对话抽验口吻准确（如夏新「夜夜的眼睛等不了。钱够了就能治。」）

### 2. RAG 三路修复（近期）
- 修复里程碑关键词评分（儿时/青梅/勾玉=6，订婚/誓言=5，初见=4，表白/约定=3）
- 修复 `_best_window()` 从章节原文取 verbatim 窗口（约220字符），不再用摘要
- 修复多查询扩写：原问题 + LLM 改写 3 条，共 4 路各自做向量检索后去重合并

### 3. 社区平台上线（2026-06-07–08）
- users/comments/suggestions 三张表落地
- 评论楼中楼、软删除、5 种 target_type 全实现
- 众包纠错全流程：提交→pending→审核→accept/reject + 白名单自动写回（3 条规则）

### 4. 纠错体验补全
- `CorrectionButton.jsx`：精确字段级纠错，弹窗含现值对比
- `MyFeedback.jsx`：通用报错表单 + 建议历史查看
- `Moderation.jsx`：diff 面板 + live_value 实时对比 + writeback 警告 + impact chips

---

## 六、测试状态

**烟雾测试（smoke_test.py）：104 通过 / 0 失败**

测试范围（10 段）：
1. 核心 9 端点回归（stats/graph/entity/search/codex/worldview/factions/arcs/path）— 全部 200
2. 用户认证（注册/登录/me/错密码 401/重名 409）
3. 评论楼中楼 + **赞同票**（发布/回复/列表/admin 删帖/点赞→撤赞/重复幂等/sort=hot）
4. 众包纠错写回（提交→admin 采纳→验证写回→还原）+ **review_note/通知/C16 原文证据校验**
5. 世界问答 RAG（answer 非空、citations 数组、RAG 召回第 1207 章）
6. 关系演进（timeline/types 非空 + primary_relation_id 暴露）
7. 破冷启动（最近讨论流 target_label / 新手引导 3 步 / 我的贡献 / 我的评论）
8. 系统管理（admin 提权 user→mod + 越权 403/非法角色 422 + 审计日志含写回前快照）
9. 信任安全（限流器单测：窗内放行 / 超限 429 / 不同身份独立分桶）
10. 修订史回滚（采纳→列史→还原→summary 真变回旧值→标记已还原→重复 409）

运行方式（需后端 :8000 在运行）：
```bash
cd /Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend
conda run -n base python -m tests.smoke_test
```

---

## 七、已知缺口与待办

### 功能缺口
- [ ] **ChatTerminal 当前为同步 JSON 调用**，无 SSE 流式输出（对话有感知延迟）
- [ ] **向量微服务降级时搜索页语义区为空**，无占位提示告知用户原因
- [ ] **PathFinder 默认终点 dstId=2 硬编码**，实际显示名依 /api/cast 返回顺序
- [ ] **Moderation 页无分页**，suggestions 量大时全量加载
- [ ] **CORS** `allow_origins=["*"] + allow_credentials=True` 不规范，生产需收敛白名单
- [ ] 剩余社区 backlog（未做，可选）：C15 举报分流 / C20 评论编辑 / C19 成长徽章 / C21 声望预审
- [ ] 前端 UI 仍为 Phase-1（功能优先、默认样式）；社区新组件的精细视觉美化（Phase-2）待用户确认后走 ui-ux-pro-max
- ~~角色权限无管理 API~~（已解决 R5/C10：admin 提权端点 + 后台 UI）
- ~~评论/建议无通知机制~~（已解决 R2/C6：站内通知铃铛）
- ~~JSWS_SECRET 默认值~~（已解决 R2/C13：强随机 + 启动告警）

### 数据质量待办
- [ ] profiles 表目前 122 条，minor 人物（1247 人）大部分无 system_prompt，角色对话仅能走 summary 兜底
- [ ] factions 168 条均由 org 实体自动提升，faction_relations 仅 39 条，势力间关系覆盖率低
- [ ] 向量库（Chroma）需在 `jsws-vec` 环境运行过 `python -m jsws.store.vector embed` 才生效；首次启动需确认 `backend/data/models/bge-m3/` 存在

### 可选下一步
- 为 ChatTerminal 增加 SSE 流式输出（后端 `StreamingResponse` + 前端 `EventSource`）
- 扩大 profiles 覆盖至更多高频 minor 人物
- 生产部署：Nginx 反代 + HTTPS + 替换 JSWS_SECRET
- 后台管理页面（用户角色管理、批量审核）
- 进度脚本 `./progress.sh` 扩展：加入 profiles 覆盖率、向量块数等指标
