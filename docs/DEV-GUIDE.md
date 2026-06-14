<!-- purpose: jsws-kl 开发文档，面向后续开发者，覆盖架构/启动/API/DB/RAG/前端/扩展指南 -->
创建时间：2026-06-08 09:54:30
更新时间：2026-06-08 21:28:00（社区 R2–R10 增量见 §5.5）

# jsws-kl 开发文档

## 目录

1. [项目概述](#1-项目概述)
2. [技术栈总览](#2-技术栈总览)
3. [目录结构](#3-目录结构)
4. [本地启动 Runbook](#4-本地启动-runbook)
5. [后端模块与 API 端点](#5-后端模块与-api-端点)
6. [数据库 Schema](#6-数据库-schema)
7. [RAG 与世界问答原理](#7-rag-与世界问答原理)
8. [角色对话机制](#8-角色对话机制)
9. [前端页面与组件](#9-前端页面与组件)
10. [ai_model_client 接入](#10-ai_model_client-接入)
11. [数据抽取 Pipeline](#11-数据抽取-pipeline)
12. [角色深挖工作流](#12-角色深挖工作流)
13. [测试（smoke_test）](#13-测试smoke_test)
14. [开发约定](#14-开发约定)
15. [如何扩展](#15-如何扩展)
16. [已知技术债](#16-已知技术债)

---

## 1. 项目概述

jsws-kl 是电竞网络小说《绝世无双》（全书约 863 万字，2294 章）的知识图谱 + 互动 Web 应用。系统从原始 txt 语料出发，经多阶段 LLM 抽取 Pipeline 构建结构化知识库，再通过 FastAPI 后端 + React 前端对外提供：

- 人物/势力/事件/世界观知识图谱浏览
- 关系星图可视化（d3-force）
- 世界问答 RAG（多路混合检索 + LLM 作答）
- 角色扮演对话（基于人物画像 + 台词 few-shot 接地）
- 社区功能（评论楼中楼 + 众包纠错）

---

## 2. 技术栈总览

| 层次 | 技术 |
|------|------|
| 后端 API | Python，FastAPI，uvicorn，SQLite 3（WAL 模式） |
| 向量检索微服务 | FastAPI，sentence-transformers（BAAI/bge-m3），chromadb |
| LLM 客户端 | ai_model_client（内部模块），协议兼容 OpenAI/Anthropic，当前 provider = DeepSeek |
| 前端 | React 18.3.1，Vite 5.4.11，react-router-dom 7，react-force-graph-2d 1，d3-force 3 |
| Python 包管理 | conda（base 环境 = 后端，jsws-vec 环境 = 向量服务） |
| 前端包管理 | npm |

---

## 3. 目录结构

```
jsws-kl/
├── start.sh                   # 一键启动脚本（后端+向量服务+前端）
├── progress.sh                # 查看抽取进度（读 jsws.db）
├── models.yaml                # LLM 角色→模型映射（fast/reasoning → deepseek-chat）
├── backend/
│   ├── .env                   # 环境变量（DEEPSEEK_API_KEY / JSWS_SECRET 等）
│   ├── data/
│   │   ├── jsws.db            # 主 SQLite 数据库
│   │   ├── all.txt            # 原始语料（22.7MB，全书原文）
│   │   ├── chroma/            # Chroma 向量数据库（1024维 cosine）
│   │   ├── models/bge-m3/     # bge-m3 本地模型文件
│   │   └── *_workflow.js      # 批处理工作流脚本（arc/fac/facrel 等）
│   ├── jsws/
│   │   ├── api/
│   │   │   ├── app.py         # FastAPI 主应用（CORS/路由挂载/启动入口）
│   │   │   ├── security.py    # 密码哈希 + Token 签发/校验 + 依赖函数
│   │   │   ├── auth.py        # 注册/登录/me 路由
│   │   │   ├── world.py       # stats/timeline/worldview/factions/arcs/search/path/codex
│   │   │   ├── ask.py         # RAG 世界问答端点
│   │   │   ├── relation_evo.py # 关系演进时间线
│   │   │   ├── comments.py    # 评论楼中楼
│   │   │   └── suggestions.py # 众包纠错
│   │   ├── store/
│   │   │   ├── db.py          # SQLite 连接工厂（WAL/外键/busy_timeout）
│   │   │   ├── schema.sql     # 建表 DDL
│   │   │   └── vector.py      # Chroma 嵌入/查询（jsws-vec 环境专用）
│   │   ├── pipeline/
│   │   │   ├── ingest.py      # Stage A：切章入库
│   │   │   ├── cast_discovery.py  # Stage B：人物候选发现
│   │   │   ├── canonicalize_cast.py # Stage C：人物规范化（LLM）
│   │   │   ├── extract_grounded.py  # Stage D：按谱逐章抽取（LLM，并发）
│   │   │   ├── dialogue_attrib.py   # 台词精确归属（本地正则）
│   │   │   ├── core_relations.py    # 核心关系合成（LLM）
│   │   │   ├── worldview.py         # 世界观骨架（本地，幂等）
│   │   │   ├── profile.py           # 人物画像生成（LLM role=reasoning）
│   │   │   ├── merge_entities.py    # 手动合并实体工具
│   │   │   └── resolve.py           # 别名解析器（load_alias_map()）
│   │   ├── agent.py           # 角色扮演对话逻辑
│   │   ├── retrieval.py       # 检索层：semantic()/dossier()/hybrid()
│   │   └── vec_service.py     # 向量微服务 FastAPI 应用（端口 8001）
│   └── tests/
│       └── smoke_test.py      # 端到端烟雾测试
├── frontend/
│   ├── vite.config.js         # Vite 配置（/api proxy → :8000）
│   ├── package.json
│   └── src/
│       ├── main.jsx           # React 入口
│       ├── App.jsx            # 路由定义 + 导航门控（canSee）
│       ├── api.js             # 全部 API 调用集中出口（BASE='/api'）
│       ├── colors.js          # 节点/边颜色/半径工具函数
│       ├── AuthContext.jsx    # 全局认证状态（token 存 localStorage）
│       ├── AuthBar.jsx        # 侧边栏登录/注册/登出组件
│       ├── Graph.jsx          # ForceGraph2D 星图画布
│       ├── Dossier.jsx        # 星图右侧人物卷宗侧板
│       ├── Comments.jsx       # 嵌入式评论区（楼中楼）
│       ├── CorrectionButton.jsx # 字段级纠错按钮
│       ├── ChatTerminal.jsx   # 仿终端角色对话 overlay
│       ├── SpaceBackdrop.jsx  # /galaxy.jpg 背景层（screen 混合）
│       ├── Starfield.jsx      # Canvas 星空动画
│       └── views/             # 14 个页面（均 React.lazy 懒加载）
└── 00TEM/
    ├── NowTodo/               # todo.md / review.md（调度日志）
    └── AgentBus/
        └── artifacts/         # 临时中间件产物（日志/抽取中间结果等）
```

---

## 4. 本地启动 Runbook

### 4.1 前提条件

1. **conda 环境 `base`** 已安装：`fastapi`、`uvicorn`、`python-dotenv`、`ai_model_client`
   - `ai_model_client` 源码位于 `/Users/tian/Documents/00-Tian/AI/modules/ai_model_client/src/`，需在 base 环境可 import。
2. **conda 环境 `jsws-vec`**（Python 3.11）已安装：`fastapi`、`uvicorn`、`sentence-transformers`、`chromadb`
3. **本地模型文件存在**：`backend/data/models/bge-m3/config.json`
   - 缺失时向量服务启动会尝试联网从 ModelScope 下载（M4 网络条件下可能超时）。
4. **`backend/.env` 填写实际 Key**：

   ```dotenv
   DEEPSEEK_API_KEY=sk-xxx
   DEEPSEEK_BASE_URL=https://api.deepseek.com/v1
   JSWS_SECRET=<生产必须替换的随机字符串>
   ```

5. **数据库文件存在**：`backend/data/jsws.db`
   - 若不存在，先初始化：
     ```bash
     cd /Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend
     conda run -n base python -m jsws.store.db
     ```

### 4.2 一键启动（推荐）

```bash
cd /Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl
chmod +x start.sh
./start.sh
```

`start.sh` 依次执行：
1. 在 `backend/` 目录后台启动后端 API（base 环境）→ 日志写 `00TEM/AgentBus/artifacts/backend.log`
2. 在 `backend/` 目录后台启动向量微服务（jsws-vec 环境）→ 日志写 `00TEM/AgentBus/artifacts/vecsvc.log`
3. 在 `frontend/` 目录后台启动前端开发服务器 → 日志写 `00TEM/AgentBus/artifacts/frontend.log`
4. sleep 8 秒后自动健康检查三个端口

### 4.3 手动分步启动（调试/开发用）

```bash
# 终端 1 — 后端 API（必须在 backend/ 目录，.env 才能被 load_dotenv 找到）
cd /Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend
conda run -n base uvicorn jsws.api.app:app --port 8000

# 终端 2 — 向量检索微服务
cd /Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend
conda run -n jsws-vec uvicorn jsws.vec_service:app --port 8001

# 终端 3 — 前端
cd /Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/frontend
npm run dev
```

### 4.4 三进程端口总览

| 进程 | conda 环境 | 端口 | 访问地址 |
|------|-----------|------|---------|
| 后端 FastAPI | `base` | 8000 | http://localhost:8000 |
| 向量微服务 FastAPI | `jsws-vec` | 8001 | http://localhost:8001 |
| 前端 Vite Dev Server | Node.js | 5173 | http://localhost:5173 |

前端所有 `/api/*` 请求通过 `vite.config.js` 的 proxy 自动转发到 `:8000`，无需在浏览器直接访问后端。向量微服务由后端 `jsws/retrieval.py` 以 HTTP 调用，前端不直接访问。

### 4.5 健康验证

```bash
# 后端（预期 HTTP 200）
curl -s -o /dev/null -w "%{http_code}" http://localhost:8000/api/stats

# 向量微服务（预期 {"ok":true}）
curl -s http://localhost:8001/health

# 前端（预期 HTTP 200）
curl -s -o /dev/null -w "%{http_code}" http://localhost:5173/

# 浏览器打开
open http://localhost:5173
```

### 4.6 向量微服务降级说明

若 `:8001` 未启动，后端所有 `retrieval.semantic()` 和 `retrieval.hybrid()` 调用静默返回 `[]`，不影响其他 API 可用性。只有 RAG 世界问答（`/api/ask`）的语义检索路径和角色对话的语义增强会缺失。

---

## 5. 后端模块与 API 端点

### 5.1 应用入口（app.py）

```bash
# app.py 的职责：
# 1. load_dotenv(".env")（cwd 必须是 backend/）
# 2. 配置 CORS（allow_origins=["*"]）
# 3. 挂载各 router（统一前缀 /api）
# 4. 直接定义 /api/cast / /api/graph / /api/entity/{id} / /api/chat/{id}
```

### 5.2 鉴权模型（security.py）

**密码哈希**

- 算法：`pbkdf2_hmac("sha256")`，迭代 120,000 次，盐 16 字节随机
- 存储格式：`pbkdf2$<base64_salt>$<base64_dk>`，写入 `users.pw_hash`
- 比对：`hmac.compare_digest` 防时序攻击

**Token**

- 格式：`{user_id}.{exp_unix}.{hmac_sig前32位十六进制}`
- TTL：30 天（`_TOKEN_TTL = 30 * 24 * 3600`）
- 密钥：环境变量 `JSWS_SECRET`，默认 `jsws-dev-secret-change-me`（生产必须改）
- 传输：HTTP Header `Authorization: Bearer <token>`

**FastAPI 依赖函数**

| 依赖函数 | 说明 |
|---|---|
| `get_current_user` | 必须登录，否则 401 |
| `get_optional_user` | 匿名也可访问，登录则带上用户对象 |
| `require_role(*roles)` | 工厂函数，生成要求特定角色（如 `mod`/`admin`）的依赖，不符则 403 |

**角色体系**：`users.role` 字段，注册时固定写入 `"user"`；`mod`/`admin` 需手动改库。

### 5.3 完整 API 端点清单

所有端点挂在前缀 `/api` 下，后端监听 `:8000`。

#### app.py（直接定义）

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| GET | `/api/cast` | 全部人物列表（person 类型，按台词/提及数排序） | 无需 |
| GET | `/api/graph?importance=&limit=` | 关系图节点+边，`importance` 枚举：major/minor/mentioned | 无需 |
| GET | `/api/entity/{entity_id}` | 人物详情（简介/别名/关系/事件/台词前30/画像/语义段落） | 无需 |
| POST | `/api/chat/{entity_id}` | 角色扮演对话，body: `{message, history:[]}` | 无需（依赖未就绪返回 503） |

#### world.py（router prefix=/api）

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| GET | `/api/stats` | 全库统计 + top14 人物 + 关系类型分布 + 弧活跃度 | 无需 |
| GET | `/api/timeline?entity=&arc=&limit=` | 事件时间线 | 无需 |
| GET | `/api/worldview` | 世界观（overview + glossary） | 无需 |
| GET | `/api/factions` | 势力列表（含成员数） | 无需 |
| GET | `/api/faction/{fid}` | 势力详情（成员列表 + 势力间关系） | 无需 |
| GET | `/api/arcs` | 故事弧列表 | 无需 |
| GET | `/api/arc/{aid}` | 故事弧详情（高重要性事件最多40条 + 弧内top12人物） | 无需 |
| GET | `/api/search?q=&k=` | 综合搜索：实体别名 + 全文 + 语义（向量不可用时降级为空） | 无需 |
| GET | `/api/path?src=&dst=` | 两人物最短关系路径（BFS），参数为 entity id | 无需 |
| GET | `/api/codex?importance=&limit=` | 人物图鉴列表 | 无需 |

#### auth.py（router prefix=/api）

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| POST | `/api/auth/register` | 注册，body: `{username, password(≥6位), display_name?}` | 无需 |
| POST | `/api/auth/login` | 登录，body: `{username, password}` | 无需 |
| GET | `/api/auth/me` | 当前登录用户信息 | 需登录 |

#### comments.py（router prefix=/api）

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| POST | `/api/comments` | 发布评论，body: `{target_type, target_id, parent_id?, body(≤2000字)}` | 需登录 |
| GET | `/api/comments?target_type=&target_id=` | 评论列表（楼中楼结构） | 可匿名 |
| DELETE | `/api/comments/{cid}` | 软删评论（作者本人 or mod/admin） | 需登录 |

`target_type` 合法值：`entity / event / relation / arc / faction`

#### suggestions.py（router prefix=/api）

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| POST | `/api/suggestions` | 提交纠错建议，写入 status=pending | 需登录 |
| GET | `/api/suggestions?status=` | 全建议列表（可按 status 过滤） | 可匿名 |
| GET | `/api/suggestions/mine` | 我的建议列表 | 需登录 |
| POST | `/api/suggestions/{sid}/review` | 审核，body: `{action: accept\|reject}` | 需 mod/admin |

建议自动写回白名单：
- `(relation, rel_type)` → `UPDATE relations SET rel_type=?`
- `(entity, summary)` → `UPDATE entities SET summary=?`
- `(profile, personality)` → `UPDATE profiles SET personality=?`

#### ask.py（router prefix=/api）

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| POST | `/api/ask` | 世界问答 RAG，body: `{question, k?=6(1-20)}`，返回 `{answer, citations:[{chapter,text}]}` | 无需 |

#### relation_evo.py（router prefix=/api）

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| GET | `/api/relation/evolution?a_id=&b_id=` | 两人关系演进时间线，返回 `{summary:{a_name,b_name,types,span}, timeline:[{chapter,type,snippet}]}` | 无需 |

**端点统计**：全部 24 个，匿名可访问 16 个，需登录 6 个，需 mod/admin 2 个。

### 5.4 向量微服务端点（:8001）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/health` | 返回 `{"ok": true}` |
| GET | `/search?q=&k=8&chapter_max=` | 语义检索，返回 `{"results": [...]}` |

### 5.5 社区层端点与机制（R2–R10 增量）

> 由社区提升 loop R1–R10 加入。模块：`comments.py / suggestions.py / notifications.py / admin.py / auth.py / security.py`；调度记录见 `00TEM/NowTodo/review.md`。

**评论 + 点赞（comments.py）**

| 方法 | 路径 | 说明 |
|---|---|---|
| POST/DELETE | `/api/comments/{cid}/vote` | 赞同 / 撤赞（幂等 `INSERT OR IGNORE`，登录）|
| GET | `/api/comments?...&sort=latest\|hot` | 列表每条带 `vote_count` / `voted_by_me`；`hot` 按净票降序 |
| GET | `/api/comments/recent?limit=` | 跨 target 最近讨论（含 `target_label` 解析）|
| GET | `/api/comments/mine` | 我的评论（登录）|

**纠错 + 证据（suggestions.py）**

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/suggestions` | 提交，新增 `chapter_ref`/`quote` 字段（R9）|
| POST | `/api/suggestions/{sid}/review` | 审核，body 加 `note`（review_note，回传提交者）|
| GET | `/api/suggestions` `/mine` | context 含 `quote_verified`（quote 是否为该章 `chapters.content` 子串）|

**通知（notifications.py）**：`GET /api/notifications`、`POST /api/notifications/{id}/read`、`/read_all`。审核后由 `suggestions._notify_submitter` 同事务写入。

**系统管理 / 治理（admin.py，限 admin / mod）**

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/admin/users` | 用户列表（admin）|
| POST | `/api/admin/users/{uid}/role` | 提权 user↔mod（admin，admin 角色不可经端点授予）|
| GET | `/api/admin/moderation-log` | 审计日志（admin）|
| GET | `/api/admin/revisions` | 修订史（mod/admin，解析 `moderation_log.snapshot_before`）|
| POST | `/api/admin/revisions/{log_id}/revert` | 一键还原旧值 + revert 留痕 + 重复拦截 409 |

**审计日志机制（modlog.py + moderation_log 表）**：采纳/驳回/删评论/提权/还原均调 `log_moderation()` 在业务事务内写一行；采纳写回前先存 `snapshot_before={target_type,field,target_id,old_value,new_value}`，是 C17 回滚的数据来源。`_WRITEBACK` 单一定义于 suggestions.py，admin.py 直接 import 复用。

**限流（security.py，R7）**：`rate_limit(scope, limit, window, anon_limit)` 依赖工厂——纯标准库内存滑动窗（`dict[key]→deque`，threading.Lock 保护），key 优先 user_id 否则客户端 IP。已挂：`/ask` `/chat`（匿名 15/登录 40 每分钟）、写端点与 auth（30–40/min）。超限 429。
> ⚠ `app.py` 必须在 `load_dotenv(".env")` **之后**才 import security（security 模块级读取 `JSWS_SECRET`），否则密钥回落默认值。

---

## 6. 数据库 Schema

- **文件**：`backend/data/jsws.db`
- **引擎**：SQLite 3，WAL 模式（`PRAGMA journal_mode=WAL`），外键开启（`PRAGMA foreign_keys=ON`），`busy_timeout=30000ms`
- **连接入口**：`jsws/store/db.py`，`connect()` 返回 `sqlite3.Row` 工厂连接
- **Schema 文件**：基础 `jsws/store/schema.sql` + 社区层 `jsws/store/community_schema.sql`（users/comments/comment_votes/suggestions/notifications/moderation_log）。
  统一由 `init_db()` 一次应用：`schema.sql → reconcile_columns(补旧库缺列) → community_schema.sql`（幂等）。
  新库初始化或旧库迁移：`python -m jsws.store.db` 或 `python backend/data/migrate_community.py`（后者是前者的薄包装+硬校验）。

### 全表行数快照（2026-06-08）

| 表名 | 行数 | 用途 |
|---|---|---|
| `chapters` | 2294 | 原始章节（id/title/content/char_count/arc_id/extracted） |
| `arcs` | 7 | 故事卷（start_chapter/end_chapter/summary） |
| `entities` | 1292 | 规范实体（canonical_name UNIQUE/type/importance/summary/speak_count/mention_count/faction_id） |
| `aliases` | 1297 | 别名→实体映射（alias UNIQUE/source=llm/speech/manual/canonical） |
| `mentions` | 17345 | 实体在某章的提及记录 |
| `dialogues` | 2724 | 人物台词（entity_id/chapter_id/line/manner） |
| `events` | 5986 | 故事事件（title/summary/type/importance/seq） |
| `event_participants` | 15164 | 事件参与者（event_id/entity_id/role） |
| `relations` | 1783 | 实体间关系（src_id/dst_id/rel_type UNIQUE/weight/description/first_chapter） |
| `relation_evidence` | 7141 | 关系原文证据（relation_id/chapter_id/snippet） |
| `factions` | 168 | 势力（name UNIQUE/type/summary） |
| `faction_relations` | 39 | 势力间关系 |
| `profiles` | 122 | 人物画像+system_prompt（entity_id PK/personality/traits/speech_style/motivations/arc_summary/system_prompt/updated_at） |
| `worldview` | 108 | 世界观词条（section/title/content/category/ord） |
| `users` | 2 | 用户（username UNIQUE/pw_hash/role） |
| `comments` | 1 | 评论（楼中楼 parent_id/target_type/target_id/deleted） |
| `suggestions` | 2 | 纠错建议（target_type/field/current_value/proposed_value/status） |

### 实体分布

- 按 type：person=551，place=311，org=194，item=132，concept=103，event=1
- 按 importance：protagonist=1（夏新，speak_count=975，mention_count=2217），major=44，minor=1247

### 卷篇（arcs）划分

| id | 标题 | 章节区间 |
|---|---|---|
| 1 | 高中电竞起步篇 | 1–462 |
| 2 | 校园战队成型篇 | 463–837 |
| 3 | 密室篇 | 838–938 |
| 4 | 大学赛场进阶篇 | 939–1406 |
| 5 | 职业联赛争锋篇 | 1407–1422 |
| 6 | 流星雨前篇 | 1423–1871 |
| 7 | 巅峰对决终章篇 | 1872–2333 |

---

## 7. RAG 与世界问答原理

入口：`POST /api/ask`，实现文件：`jsws/api/ask.py`。

### 三路混合检索（优先级从高到低）

**检索层 1：关系证据里程碑（`_pair_evidence_passages`，最多 8 段）**

1. 从问题文本识别最多 2 个人物（查 `entities` 表，按 `mention_count DESC`，`length(canonical_name)>=2`）。
2. 查 `relation_evidence JOIN relations`，取两人之间所有证据 snippet。
3. 对每条 snippet 按里程碑关键词打分：

   | 关键词 | 分值 |
   |---|---|
   | 儿时 / 小时候 / 勾玉 / 青梅 | 6 |
   | 订下 / 订婚 / 誓言 | 5 |
   | 求婚 / 初见 / 相识 | 4 |
   | 告白 / 表白 / 约定 | 3 |

4. 选：高分里程碑章 + 最早 2 章（渊源）+ 最晚 5 章（结局/转折），去重，最多取 8 章。
5. 对每章用 `_best_window()` 从 `chapters.content` 取两人名字最近处约 220 字符 verbatim 原文。

**检索层 2：实体共现（`_cooccurrence_passages`，最多 5 段）**

对 `chapters` 表做 `content LIKE '%A%' AND content LIKE '%B%'`，`ORDER BY id ASC LIMIT 5`（早期章节优先）。同样用 `_best_window()` 取原文窗口。

**检索层 3：多查询语义检索**

1. `_expand_queries(question)` 调 LLM（role=`fast`）将问题改写为 3 条检索查询（HyDE/多查询增强）。
2. 对「原问题 + 3 条扩写」共 4 条，各调 `retrieval.semantic(q, k=req.k)` 做向量检索。
3. 向量微服务地址：`http://localhost:8001`，timeout=8s，服务不通返回 `[]`。
4. 结果按 `(chapter, text[:24])` 去重合并。

### 合并与 LLM 作答

- 优先级去重：关系证据 > 实体共现 > 语义检索，按章节 id 去重，最多保留 12 段。
- 若 0 段，直接返回 `"未检索到相关原文（向量服务可能未启动）"`，不调 LLM。
- LLM：`ChatClient("fast")` → DeepSeek `deepseek-chat`（max_tokens=2048，temperature=0.3）。
- System prompt 约束：按时间线给完整脉络（渊源→发展→高潮→结局），优先说明童年渊源，不因戏剧高潮断言死亡（需看后续存活证据），片段无信息才说"未找到"，不编造。
- 返回：`{answer: str, citations: [{chapter, text}]}`。

---

## 8. 角色对话机制

入口：`POST /api/chat/{entity_id}`，实现文件：`jsws/agent.py`。

### 接地数据加载（`_load_grounding`）

从 SQLite 直读，不依赖向量服务：

- `entities`：`canonical_name`、`type`、`summary`
- `profiles`：`personality`、`traits`（JSON 标签/口头禅）、`speech_style`、`motivations`、`arc_summary`、`system_prompt`
- `dialogues`：该角色所有台词，随机抽样 6~10 条做口吻 few-shot
- `relations`：双向关系（src 或 dst 命中本角色），`ORDER BY weight DESC LIMIT 12`

### 可选语义增强（`_semantic_snippets`）

局部 import `jsws.retrieval`，调 `retrieval.hybrid(entity_id, query=query, k=4)`，取语义字段，每条截断 300 字符，最多 4 条。向量服务不可用时静默返回 `[]`。

### System Prompt 组装顺序（`_build_system_prompt`）

1. 人设主体：优先用 `profiles.system_prompt`；无则用 `entities.summary / profiles.personality` 拼兜底。
2. 性格/风格细节：`【性格】`、`【说话风格】`、`【标签】`、`【动机】`（即便有 system_prompt 也额外追加）。
3. 关系摘要：`【你认识的人/关系】`，最多 10 条。
4. 口吻 few-shot：`【你过往的真实台词（模仿语气、用词、节奏，但不照抄）】`，6~10 条。
5. 语义片段（可选）：`【相关原著情节片段（仅作背景参考）】`。
6. 收尾约束：只输出角色本人会说的话，不要旁白/括号/分点/复述设定，不承认自己是 AI。

### LLM 调用

- `ChatClient("fast")` → DeepSeek `deepseek-chat`（max_tokens=2048，temperature=0.3）
- 消息结构：`[system] + [history...] + [user: message]`
- 极端兜底：LLM 返回空时输出 `"……（沉默）"`，不抛错

---

## 9. 前端页面与组件

### 9.1 路由清单（共 14 个）

| 路由 | 组件 | 中文名 | 访问门控 |
|---|---|---|---|
| `/` | Hub.jsx | 世界枢纽 | 公开 |
| `/star` | StarMap.jsx | 关系星图 | 公开 |
| `/codex` | Codex.jsx | 人物图鉴 | 公开 |
| `/ask` | Ask.jsx | 世界问答 | 公开 |
| `/relevo` | RelationEvo.jsx | 关系演进 | 公开 |
| `/timeline` | Timeline.jsx | 编年史 | 公开 |
| `/arcs` | Arcs.jsx | 故事线 | 公开 |
| `/wiki` | Wiki.jsx | 世界观 | 公开 |
| `/factions` | Factions.jsx | 势力图谱 | 公开 |
| `/search` | Search.jsx | 全局检索 | 公开 |
| `/observatory` | Observatory.jsx | 观测台 | 公开 |
| `/path` | PathFinder.jsx | 关系寻径 | 公开 |
| `/feedback` | MyFeedback.jsx | 纠错反馈 | 需登录（gate:'user'） |
| `/moderation` | Moderation.jsx | 纠错审核 | 需 mod/admin（gate:'mod'） |

所有页面均以 `React.lazy()` + `<Suspense>` 懒加载，按需加载 JS 包。

### 9.2 关键共用组件

| 组件 | 文件 | 作用 |
|---|---|---|
| AuthBar | src/AuthBar.jsx | 侧边栏底部登录/注册/登出，角色徽标（admin=金/mod=青/user=灰） |
| AuthContext | src/AuthContext.jsx | 全局认证状态，token 存 `localStorage('jsws_token')`，暴露 user/login/register/logout |
| Graph | src/Graph.jsx | ForceGraph2D 星图画布，自定义 Canvas 绘节点（辉光+星芒+标签）和边（渐变+粒子流） |
| Dossier | src/Dossier.jsx | 星图右侧人物卷宗侧板（简介/画像/别名/关系/事件/台词/语义原文） |
| Comments | src/Comments.jsx | 嵌入式评论区，楼中楼最多 3 级缩进，Ctrl+Enter 快捷发送 |
| CorrectionButton | src/CorrectionButton.jsx | 字段级纠错按钮，props: targetType/targetId/field/currentValue |
| ChatTerminal | src/ChatTerminal.jsx | 仿终端角色对话 overlay，调 `POST /api/chat/<entity_id>` |
| SpaceBackdrop | src/SpaceBackdrop.jsx | /galaxy.jpg 背景层（mixBlendMode='screen'，opacity=0.26） |
| Starfield | src/Starfield.jsx | Canvas 星空动画（170颗星+3个星云团），尊重 prefers-reduced-motion |

### 9.3 关系星图视觉参数

- 椭圆展开布局（默认）：forceX strength=0.008，forceY strength=0.072，charge strength=-(380+r*42)
- 同心层布局：protagonist环R=0，major环R=360，minor环R=720，forceX/Y strength=0.6
- 主角节点固定在原点（fx=0, fy=0），主角入射边 linkStrength=0.018（其他=0.22）
- 节点半径：`sqrt(speak_count)*0.62 + importance_rank*1.6`，范围 [2.4, 20]
- 节点色：主角=#d9b46a，person=#8aa9cf，org=#c98ca0，place=#cda980，item=#78b5a6，concept=#9a8fc0
- 关系边 11 种颜色：恋人=#ff6b9d，情敌=#c084fc，亲属=#ffd86b，师徒=#a78bfa，室友=#5fe3c0，队友=#4ade80，朋友=#60a5fa，同学=#7dd3fc，对手=#fb923c，敌对=#ef4444，隶属=#7c9bd6

### 9.4 视觉设计系统

- 主色调：深空暗色（--bg=#0a0e1a，--bg-panel=#0b1929，--line=#1e3a4a）
- 亮色：cyan=#6ae0ff（主交互色），magenta=#e879f9（次/警告），gold=#ffce6b（主角/高亮）
- 字体：--mono=Fira Code/SF Mono/monospace（数据/代码）
- 所有页面共享 Starfield canvas + SpaceBackdrop 氛围层
- 动画：CSS keyframe 内联注入，无外部动画库

### 9.5 API 调用集中管理

所有前端 API 调用集中在 `src/api.js`，BASE='/api'（通过 Vite proxy 转发到 :8000）。新增接口调用请统一在此文件添加函数，不要在页面组件中散写 fetch。

---

## 10. ai_model_client 接入

### 配置文件

`models.yaml`（项目根和 `backend/` 各有一份副本，后端代码读 `backend/models.yaml`）：

```yaml
roles:
  reasoning:
    provider: deepseek
    model: deepseek-chat
    max_tokens: 4096
    temperature: 0.7
  fast:
    provider: deepseek
    model: deepseek-chat
    max_tokens: 2048
    temperature: 0.3
```

切换模型只需改 `models.yaml`，代码层只引角色名，不硬编码模型 ID。

### 调用方式

```python
from ai_model_client import ChatClient, Message

client = ChatClient("fast")   # 或 "reasoning"
messages = [
    Message(role="system", content="..."),
    Message(role="user", content="..."),
]
resp = client.chat(messages)
reply = resp.content
```

### provider 配置

当前激活 provider：`deepseek`（OpenAI 兼容协议，`base_url=${DEEPSEEK_BASE_URL}`）。

切换到其他 provider（如 Anthropic）：
1. 在 `backend/.env` 填写对应 Key（如 `ANTHROPIC_API_KEY`）
2. 修改 `models.yaml` 中 `roles.*.provider` 和 `roles.*.model`

`ai_model_client` 源码：`/Users/tian/Documents/00-Tian/AI/modules/ai_model_client/src/ai_model_client/`

---

## 11. 数据抽取 Pipeline

pipeline 代码全在 `backend/jsws/pipeline/`，分 5 大阶段。已完成状态：全部 2294 章 `extracted=1`。

### Stage A — 章节入库（本地，免费）

```bash
cd backend
conda run -n base python -m jsws.pipeline.ingest
```

读 `data/all.txt`，按正则 `第N章 标题`（支持中文数字章号）切分，写入 `chapters` 表。

### Stage B — 人物候选发现（本地，免费）

```bash
conda run -n base python -m jsws.pipeline.cast_discovery
```

对话归属正则扫描（引号+说话动词），统计 `speak_count>=5` 的候选，产出 `00TEM/AgentBus/artifacts/cast_candidates.json`。

### Stage C — 人物规范化（LLM，role=fast）

```bash
conda run -n base python -m jsws.pipeline.canonicalize_cast --top 150
```

对 top-N 候选调 LLM，决策 keep/alias_of/drop，写入 `entities` + `aliases` 表。

### Stage D — 逐章抽取（LLM，role=fast，并发）

```bash
conda run -n base python -m jsws.pipeline.extract_grounded --workers 16
```

以已知规范人物表为上下文，线程池并发（默认 12 并发），每章抽取 entities/events/relations，主线程串行落库。断点续跑由 `chapters.extracted` 标记。

### 其他 Pipeline 命令

```bash
# 台词精确归属（本地正则+别名表）
conda run -n base python -m jsws.pipeline.dialogue_attrib

# 核心关系合成（LLM，共现阈值：提及≥10，共现章≥5）
conda run -n base python -m jsws.pipeline.core_relations

# 世界观骨架（纯本地，幂等，可重跑）
conda run -n base python -m jsws.pipeline.worldview

# 人物画像生成（LLM role=reasoning，推理模型）
conda run -n base python -m jsws.pipeline.profile --top 6

# 手动合并被错误拆分的实体
conda run -n base python -m jsws.pipeline.merge_entities <规范名> <别名实体1>

# 全量向量化（jsws-vec 环境）
cd backend
conda run -n jsws-vec python -m jsws.store.vector embed

# 测试语义检索
conda run -n jsws-vec python -m jsws.store.vector search "夏新 五杀 solo"
```

### 查看抽取进度

```bash
cd /Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl
./progress.sh
```

---

## 12. 角色深挖工作流

文件：`backend/data/char_deepdive_workflow.js`

单角色深挖，产出可直接写入 `profiles` 表的完整画像（personality/traits/speech_style/motivations/arc_summary/system_prompt）。

**使用方式**：修改文件顶部 `const CHAR = '角色名'`，其余不动即可复用。

**两阶段**：

1. **research（并行 4 个 agent）**：分别研究 identity（身份背景）、persona（性格+口吻）、relations（关系网）、arc（经历/弧光/结局）。从 `backend/data/all.txt` grep 原文取证（verbatim 带章行引用），同时查 SQLite 台词佐证。每个 agent 返回 `{aspect, findings, quotes, status}`。

2. **synth（1 个 agent）**：汇总 research 结果，合成 `{personality, traits, speech_style, motivations, arc_summary, system_prompt}`，system_prompt 用第二人称写给角色本人（声音像本人）。

**注意**：工作流使用 model `sonnet`（Claude），不走 DeepSeek。原文文件路径硬编码为 `/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend/data/all.txt`。人物死亡/重伤结论需看最末章才能确认。

---

## 13. 测试（smoke_test）

烟雾测试覆盖完整端到端链路，纯标准库（无第三方测试框架依赖）。

**前提**：后端 `:8000` 已在运行。

```bash
cd /Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend
conda run -n base python -m tests.smoke_test
```

**测试范围**：

1. **核心系统回归**（9 个端点，全部预期 200）：
   - `/api/stats`、`/api/graph?importance=major`、`/api/entity/1`、`/api/search?q=夏新`
   - `/api/codex?importance=major&limit=5`、`/api/worldview`、`/api/factions`
   - `/api/arcs`、`/api/timeline?limit=5`、`/api/path?src=1&dst=7`

2. **用户认证**：注册/登录/`/api/auth/me`、错密码 401、重名 409

3. **评论**：发布（201）、楼中楼回复、列表、admin 删帖

4. **众包纠错**：提建议（201）、普通用户审核 403、admin 采纳 200、验证数据写回，测后还原

5. **世界问答 RAG**：`POST /api/ask`，验证 answer 非空、citations 是数组、RAG 召回指定章（1207）

6. **关系演进**：`GET /api/relation/evolution?a_id=1&b_id=7`，验证 timeline 和 types 非空

测试结束输出 `通过 X / 失败 Y`。

---

## 14. 开发约定

### 后端

- **cwd 必须是 `backend/`** 才能让 `load_dotenv(".env")` 找到 env 文件；pipeline 脚本同理。
- **数据库 DB_PATH** 由 `store/db.py` 计算：`Path(__file__).resolve().parents[2] / "data" / "jsws.db"`，勿硬编码绝对路径。
- **模块间解耦**：主后端（base 环境）不安装 torch/sentence-transformers，向量能力由 `jsws-vec` 环境的微服务提供；`retrieval.py` 以 HTTP 调用，服务不通时静默降级。
- **所有 API 调用 LLM** 统一走 `ChatClient(role_name)`，role 名称在 `models.yaml` 定义，不在代码里写模型 ID。
- **别名解析统一入口**：`pipeline/resolve.py` 的 `load_alias_map()`，被 extract_grounded 和 dialogue_attrib 共用，新 pipeline 阶段需要别名解析时也应从这里引用。

### 前端

- **API 调用集中在 `src/api.js`**，不在页面组件散写 fetch。
- **路由门控在 `App.jsx` 的 `canSee(gate, user)` 函数**，新增需登录的页面要在路由定义处加 `gate` 属性。
- **颜色/节点大小**：统一在 `src/colors.js` 定义（`nodeColor`/`nodeRadius`/`relColor`/`REL_LEGEND`），修改视觉时从这里改。
- **新增实体类型或关系类型**：需要同步更新 `src/colors.js` 的对应 Map，否则未匹配的类型会用 fallback 颜色。

---

## 15. 如何扩展

### 15.1 新增后端 API 端点

1. 在 `backend/jsws/api/` 新建（或在已有文件追加）路由函数：

   ```python
   # backend/jsws/api/my_router.py
   from fastapi import APIRouter, Depends
   from jsws.api.security import get_current_user
   from jsws.store.db import connect

   router = APIRouter()

   @router.get("/my-endpoint")
   def my_endpoint():
       with connect() as db:
           ...
       return {"data": ...}
   ```

2. 在 `backend/jsws/api/app.py` 挂载 router：

   ```python
   from jsws.api.my_router import router as my_router
   app.include_router(my_router, prefix="/api")
   ```

3. 在 `frontend/src/api.js` 添加对应调用函数。

4. 如需注册需 mod/admin 才能访问的端点，使用 `require_role("mod", "admin")` 依赖：

   ```python
   from jsws.api.security import require_role

   @router.post("/protected")
   def protected(current=Depends(require_role("mod", "admin"))):
       ...
   ```

### 15.2 新增前端页面

1. 在 `frontend/src/views/` 新建 `MyPage.jsx`。

2. 在 `frontend/src/App.jsx` 添加路由和导航项：

   ```jsx
   const MyPage = React.lazy(() => import('./views/MyPage'));

   // 路由
   <Route path="/mypage" element={<Suspense fallback={<Loader/>}><MyPage/></Suspense>} />

   // 导航项（可选 gate）
   { path: '/mypage', label: 'MY PAGE', gate: undefined }
   ```

3. 若页面需要登录才能访问，将 `gate` 设为 `'user'`；需 mod/admin 则设为 `'mod'`。

### 15.3 新增纠错自动写回规则

在 `backend/jsws/api/suggestions.py` 的 `_WRITEBACK` 字典追加：

```python
_WRITEBACK = {
    ("relation", "rel_type"): "UPDATE relations SET rel_type=? WHERE id=?",
    ("entity", "summary"):    "UPDATE entities SET summary=? WHERE id=?",
    ("profile", "personality"): "UPDATE profiles SET personality=? WHERE entity_id=?",
    # 新增：
    ("entity", "importance"): "UPDATE entities SET importance=? WHERE id=?",
}
```

同步更新 `_IMPACT` 字典（描述采纳后影响哪些前端模块），和 `_with_context` 函数的 `field_label` 映射。

### 15.4 新增 LLM 角色

在 `models.yaml` 追加：

```yaml
roles:
  vision:
    provider: anthropic
    model: claude-opus-4-5
    max_tokens: 8096
    temperature: 0.5
```

代码中用 `ChatClient("vision")` 调用，同时在 `.env` 填写 `ANTHROPIC_API_KEY`。

---

## 16. 已知技术债

| 编号 | 问题 | 影响范围 |
|---|---|---|
| T1 | `JSWS_SECRET` 默认值 `jsws-dev-secret-change-me` 不安全，生产环境未替换则 token 可伪造 | 安全/auth |
| T2 | CORS 全开（`allow_origins=["*"]`），生产部署需收窄至实际域名 | 安全/API |
| T3 | `suggestions` 无分页，全量加载；数据量大后 Moderation 页会变慢 | 性能/社区 |
| T4 | `ChatTerminal` 当前为同步 JSON 请求（非 SSE），长回复无流式感 | 前端/UX |
| T5 | `profiles` 表已有 122 条，剩余 429 个 person 实体无画像，角色对话接地质量有限 | 数据/agent |
| T6 | 向量化（embed）需在 `jsws-vec` 环境单独运行，与主后端环境隔离，新进章节需手动触发增量向量化 | 运维/RAG |
| T7 | `faction_relations` 仅 39 条（由 data/facrel_out/ 批量写入），势力关系覆盖度有限 | 数据/世界观 |
| T8 | PathFinder 前端硬编码初始终点 `dstId=2`，若实体 id=2 不是预期角色会显示错误 | 前端/UX |
| T9 | ~~社区表由代码动态建~~（已修 2026-06-08）：社区四表(users/comments/suggestions/notifications)现归 `community_schema.sql`，`init_db()` 统一应用基础+社区 schema 并对旧库做 `reconcile_columns` 列对账（含 review_note/deleted 等），新库/CI 一步到位 | 运维/DB |
| T10 | `models.yaml` 中 `reasoning` 角色也指向 `deepseek-chat`（非专门推理模型），pipeline profile 阶段质量受限于该模型能力 | 数据/pipeline |
