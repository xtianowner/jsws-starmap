<!-- purpose: backend/data 目录说明，区分运行时数据/构建脚本/中间产物，让杂乱目录可导航 -->
创建时间：2026-06-08 10:07:00
更新时间：2026-06-08 10:07:00

# backend/data 目录说明

本目录混放了三类东西，**整理原则：不删不移（多被绝对路径引用），用本文档让其可导航**。

## 一、运行时数据（应用依赖，勿动）
| 路径 | 说明 |
|---|---|
| `jsws.db` (+`-wal`/`-shm`) | **主知识库** SQLite：entities/relations/events/profiles/chapters/dialogues/factions/worldview + users/comments/suggestions。后端直接读写 |
| `all.txt` | 原始语料：《绝世无双》全文（约 22.7MB / 863 万字 / 2294 章），抽取与 RAG verbatim 取窗口的源头 |
| `chroma/` | bge-m3 向量库（Chroma 持久化，1024 维），语义检索用 |
| `models/bge-m3/` | bge-m3 本地模型文件，向量微服务(:8001/jsws-vec)加载 |
| `novel.db` | 早期/原始抽取库（疑似已被 `jsws.db` 取代）；**确认无引用前先不动** |

## 二、构建工作流脚本（可复用工具，Claude Workflow）
均为 build 期由 Claude subagent 并行执行的批处理脚本（model sonnet）。改参数可复用，不参与运行期。

| 脚本 | 作用 |
|---|---|
| `char_deepdive_workflow.js` | **角色深挖**（改 `CHAR` 复用）：4 agent 原文取证 → 合成立体画像。当前主力 |
| `docs_workflow.js` | 生成 USER-MANUAL/DEV-GUIDE/SYSTEM-STATUS 三文档 |
| `worldview_workflow.js` | 世界观骨架（故事弧/势力/词条） |
| `fac_workflow.js` / `facrel_workflow.js` | 势力抽取 / 势力间关系 |
| `arc_workflow.js` | 故事弧划分 |
| `glossary_workflow.js` | 术语词条 |
| `emotion_evidence_workflow.js` | 关系情感证据 |
| `mem_workflow.js` | 记忆/事件相关 |
| `community_workflow.js` | 社区平台脚手架 |
| `reaudit_workflow.js` | 复审 |
| `wanwan_workflow.js` | 早期单角色(夏婠婠)深挖原型 |

落库中转：`deepdive_apply.json` —— 角色深挖结果落 profiles 表的临时中转文件（每次覆盖）。

## 三、构建中间产物（可归档）
以下为各 workflow 的输入/输出中间件，结果已写入 `jsws.db`，**确认后可移至 `../../ARCHIVED/`**：

- 输出目录：`arcs_out/` `worldview_out/` `fac_out/` `facrel_out/` `gloss_out/` `emotion_out/` `mem_out/` `reaudit_out/` `wanwan_out/` `audit/`
- 输入/批次：`profiles_in/` `rel_in/` `batches/`
- 临时 JSON：`fac_ids.json` `fac2_ids.json` `fac_ref.json` `facrel_ref.json` `mem_ids.json`

---
归档建议（确认无脚本引用后再执行，属可选清理）：
```bash
# 仅示例，执行前请确认
mkdir -p ../../ARCHIVED/build-artifacts
# mv *_out/ profiles_in/ rel_in/ batches/ ../../ARCHIVED/build-artifacts/
```
