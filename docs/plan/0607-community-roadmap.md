<!-- purpose: 社区平台化路线图 -->
创建时间: 2026-06-07 20:05:00
更新时间: 2026-06-07 20:05:00

# 绝世无双·赛博世界 — 社区平台化路线图

## 决策（已与用户确认 2026-06-07）
- 部署：**先本地做完再上线**（功能+社区先本地开发完善，部署留最后）。
- 顺序：**功能 + 社区一起并行**。
- DB：本地开发沿用 SQLite；社区表 schema 设计为可移植，**部署时迁移 PostgreSQL**（多用户并发）。

## 架构地基（已建）
- 社区表：`users` / `comments` / `suggestions`（含楼中楼、众包纠错审核队列）。
- 鉴权内核 `jsws/api/security.py`：pbkdf2 密码哈希 + hmac 签名 token（纯标准库），依赖 `get_current_user` / `get_optional_user` / `require_role`。
- 各模块 = 独立 router，主程序 app.py 统一 include（避免并行冲突）。

## 模块分解
**社区**
- C1 auth：register / login / me（`auth.py`）
- C2 comments：挂人物/事件/关系/卷篇/势力上的评论 + 楼中楼（`comments.py`）
- C3 suggestions：众包纠错（提建议→审核队列→采纳/驳回，采纳即写回数据）（`suggestions.py`）

**功能**
- F1 世界问答 RAG：`/api/ask` 语义检索全书 + LLM 答 + 原文引用（`ask.py`）
- F2 关系演进时间线：`/api/relation/evolution` 某对关系随章节的 facet 演变（`world.py` 扩展或新模块）
- F3 角色 Agent 深化：多角色群聊 + 回答引用原文（后续 wave）
- F4 内容深化纠错：事件去重/纠错/摘要质量（数据 workflow，后续 wave）

## 进度
- [x] 地基：社区表 + security.py + AuthContext + api.js 认证
- [x] Wave1 后端：auth / comments / suggestions / ask / relation-evolution（已测通）
- [x] Wave2 前端：AuthBar / 世界问答页 / 关系演进 / 评论组件 / 纠错+审核（已接线构建）
- [x] 附带：图鉴统一（Codex 显示故事线/事件/台词/原文，与星图卷宗一致）
- [ ] Wave3：群聊 + agent引用原文 + 内容纠错数据 pass + 评论/纠错嵌入更多版块(事件/关系/卷宗)
- [ ] 打磨：relevo 默认自动加载 / Moderation 权限引导 / 各处 Comments 接入
- [ ] 部署：Postgres 迁移 + 服务器 + 反代/HTTPS
