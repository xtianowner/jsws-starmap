<!-- purpose: 用户可视化任务面板 -->
更新时间: 2026-06-14 12:46:15

> ✅ **项目收尾（2026-06-14）**：本地三服务 + 5 个 demo 已全部关闭；项目整理后开源至 GitHub（public · 含全本正文 · 开箱即用）。密钥 / 4.3G 模型权重 / 318M 向量库已排除。

权威设计: docs/design/0605-2057-架构重设计.md

| 里程碑 | 状态 | 说明 |
|---|---|---|
| M0 切章入库 | done | 2328 章/863万字 |
| A 识谱(本地) | done | 对话归属→1292候选 |
| B 归谱(LLM) | done | 29 干净规范实体，主角别名已合并 |
| C 按谱抽取 | next | 带已知实体上下文逐章抽，纵切优先 |
| D 混合检索+本地embed | todo | 结构化+图谱+语义三路 |
| E 角色画像+Agent | todo | 画像→system_prompt→RAG对话 |
| F 后端 API | todo | FastAPI |
| G 赛博前端 | todo | 关系星图首屏(Phase1) |
| H 横向铺全书 | todo | P5 loop 持续推进 |
| I 世界观聚合 | todo | 势力/赛事/时间线 |

## 社区提升 loop（2026-06-08 起，自主迭代，~10min 一轮）
目标：把已通但「冷+浅」的社区做成友好环境。学习优秀社区经验 → 落地改进 → 提升体验与系统管理。

| 轮次 | 状态 | 产出 |
|---|---|---|
| R1 学习+审计+backlog | done | 21 项 backlog + r1_set=C1/C4/C5/C6/C13 |
| R2 落地 r1_set | done | C13 密钥安全 / C5 审核理由 / C6 站内通知 / C1 评论扩点(arc/faction/relation) / C4 三字段纠错全通。后端 smoke 47/0、前端 build 通过 |
| R2 对抗式验收 | done | 16 原始→7 真实问题；HIGH/MED 全修（init_db 单一入口+列对账、迁移 ordering）+ LOW（通知时区/注释）。新库/旧库迁移三场景 PASS、smoke 47/0 |
| R3 破冷启动 | done | C3 最近讨论流 + C9 新手引导：后端端点 + Hub 集成（最近讨论卡 + 新人三步引导卡）。smoke 55/0、build 绿 |
| R4 留存/身份 | done | C7 我的足迹：贡献统计条 + 我的纠错/我的评论双列表（MyFeedback 升级为「我的足迹」）。smoke 61/0、build 绿 |
| R5 系统管理 | done | C11 审核日志 moderation_log（采纳写回前快照/驳回/删评论/提权留痕）+ C10 admin 提权端点(user↔mod) + Moderation 管理员区(用户提权 + 审计日志查看)。smoke 73/0、build 绿 |
| R6 聚合/参与 | done | C8 社区聚合页 /community（公开入口，聚合最近讨论 + 我的贡献 + 提交纠错入口 + 待审数）。NAV 加「社区」。build 绿、smoke 维持 73/0 |
| R7 信任安全 | done | C14 内存滑动窗限流(security.py) + C12 /ask /chat optional鉴权+限流(匿名15/min·登录40/min)；写端点/鉴权宽松限流。smoke 76/0(+3单测)、HTTP 429 实证 |
| R8 参与/共建 | done | C2 评论点赞：comment_votes 表 + vote/unvote 端点 + GET 带 vote_count/voted_by_me/sort(latest/hot) + Comments 赞同按钮&最新/最热切换。smoke 86/0、build 绿 |
| R9 证据共建 | done | C16 结构化纠错输入：suggestions 加 chapter_ref+quote 列 + quote_verified 原文校验(查 chapters.content 子串)；CorrectionButton/MyFeedback 加证据字段；Moderation 高亮证据+命中标记。smoke 93/0、build 绿 |
| R10 可回溯 | done | C17 修订史回滚：GET /admin/revisions（复用 moderation_log 快照）+ POST 一键还原（写回旧值+revert 留痕+重复拦截）+ Moderation 修订史 UI。smoke 104/0、build 绿。**治理闭环达成** |
| R11 消费/收口 | done | 回归 smoke 104/0 + build 绿；三份文档(USER-MANUAL/DEV-GUIDE §5.5/SYSTEM-STATUS)刷新反映 R2-R10，无书名幻觉、数字对库核验。**自动 loop 在此暂停，等用户定方向** |

== 通宵自主优化（2026-06-08 21:35 起 → 6.9 08:00 上海）==
用户指令：完全自主、不询问、不停下，美化(Phase-2 已确认) + 数据 双轨并行，自己找优化空间去做。
- UI 轨(Phase-2)：按 docs/design/phase2-community-polish-spec.md 精炼 R2-R10 社区组件（Cyberpunk 语言增强）。
- 数据轨：① 简介蒸馏(122 有画像无简介角色，summary-distill 工作流 running) ② 后续 faction_relations/relations证据/中频画像。
每轮守 smoke(104/0+) + build 绿；调度登记 review.md。

★最终状态(28轮收尾 @06-09 08:02，loop 已结束)：
- **UI Phase-2 全站完成**：14+视图(Codex/Timeline/Factions/Wiki/Search/Observatory/PathFinder/RelationEvo/Ask/StarMap/Arcs/Hub)+7社区组件+AuthBar+Dossier卷宗+ChatTerminal对话。焦点环/键盘可达/reduced-motion/ARIA/ESC + 全局a11y基线(:where兜底+reduced-motion重置+防溢出+skip-link) + 修2时区bug。
- **数据质量收官**：entity.summary 0→340全覆盖；**13批summary QA核验188简介(含全部148个mention≥10角色简介)修~31硬伤** + **122画像profile QA修21臆造** + **多轮QA互补抓出~22处profile假阴性级联修(arc/personality/system_prompt)**。简介+图鉴+对话三大数据源全面fact-check可靠。含错率30%→7%收敛。relation_evidence补完+深化；一致性体检全清。
- 全程 smoke 104/0 + build 绿；文档(SYSTEM-STATUS/review/tasks)同步、无书名幻觉。
剩余(非阻塞)：低频(mention<10)简介可后续抽检；数据缺口 faction_relations 39偏低(扩展需复杂LLM,暂缓)。
技术债：CORS 收敛白名单（生产）
技术债：CORS allow_origins=["*"]+allow_credentials=True 不规范（生产需收敛白名单，暂不改以免破坏前端代理）

backlog 全量见 R1 产出（21 项，C1-C21）。priority=normal（探索/优化型）
