<!-- purpose: 项目总览 -->
创建时间: 2026-06-05 20:44:23
更新时间: 2026-07-11 12:42:24

# 绝世无双 · 赛博世界（jsws）

从 863 万字电竞小说《绝世无双》构建的**可检索、可视化、可对话、可共建**的电子小说世界：
全文抽取 → 关系图谱 → 性格画像 → 角色 Agent → 世界观可视化（赛博暗色风）→ 社区共建纠错。

## 🖼 界面预览

**关系星图**——551 个人物、1783 条关系落在一张可交互星图上：

![关系星图](docs/screenshots/star.png)

| 世界枢纽 | 人物图鉴（可直连角色对话） |
|---|---|
| ![世界枢纽](docs/screenshots/hub.png) | ![人物图鉴](docs/screenshots/codex.png) |

| 编年史 | 势力图谱 |
|---|---|
| ![编年史](docs/screenshots/timeline.png) | ![势力图谱](docs/screenshots/factions.png) |

**世界观总览**——全书设定、主线脉络、情感网络与 102 条术语表：

![世界观](docs/screenshots/worldview.png)

## 📖 文档导航
| 文档 | 面向 | 内容 |
|---|---|---|
| [用户使用手册](docs/USER-MANUAL.md) | 终端用户 | 每个页面怎么用、账号、社区玩法、FAQ |
| [开发文档](docs/DEV-GUIDE.md) | 后续开发者 | 架构/启动runbook/API/DB/RAG/前端/扩展指南 |
| [系统现状快照](docs/SYSTEM-STATUS.md) | 团队对齐 | 已实现功能/数据规模/账号/服务/待办 |

## 数据底座（截至 2026-06-08）
| 章节 | 实体 | 人物 | 关系 | 事件 | 势力 | 势力关系 | 画像 | 术语 | 卷篇 | 语义块 |
|---|---|---|---|---|---|---|---|---|---|---|
| 2294 | 1292 | 551 | 1783 | 5986 | 168 | 39 | 122 | 102 | 7 | 22628 |

全文 100% 抽取 + 全量审核 + 多轮 loop 优化。关系已分类着色；其中**主角 + 44 个主要角色已逐个原文取证深挖重写立体画像**（含 system_prompt，可驱动准确口吻的角色对话）。

## 一键启动
```bash
bash start.sh          # 起 后端:8000(base) + 向量:8001(jsws-vec) + 前端:5173
# 浏览器开 http://localhost:5173
```

## 克隆与从零运行（GitHub）
本仓已含全量知识库 `backend/data/jsws.db`（2293 章正文 + 全部图谱/画像/关系/事件/势力）与原始语料 `backend/data/all.txt`，**结构化 + 全文检索开箱即用**。

```bash
# 1) 后端 API（建议 conda / venv 隔离）
cd backend
pip install -r requirements.txt
pip install -e vendor/ai_model_client        # 运行期 LLM 客户端（角色对话 / 世界问答）
cp ../.env.example ../.env                    # 填入 DEEPSEEK_API_KEY 与 JSWS_SECRET(强随机 64hex)
uvicorn jsws.api.app:app --port 8000

# 2) 前端
cd ../frontend && npm install && npm run dev  # http://localhost:5173
```

> **语义向量检索（可选）**：bge-m3 权重(4.3G)与 Chroma 向量库(318M)超 GitHub 体积上限，未随仓发布。需要时按 `docs/env.md` 下载 bge-m3、重建向量库后再起 `vec_service`(:8001)；未启动时后端**静默降级**为结构化+全文两路，不影响其余功能。
> 角色对话 / 世界问答需在 `.env` 配置可用 LLM key（默认 DeepSeek，可在 `models.yaml` 切换任意 provider）。

## 三层架构
- **后端 API**（`backend/jsws/api`，:8000，conda base）：图谱/卷宗/对话/编年史/势力/卷篇/三路检索/寻径/看板/世界观 + **世界问答RAG/关系演进/鉴权/评论/众包纠错**。
- **向量检索微服务**（`backend/jsws/vec_service.py`，:8001，conda jsws-vec）：bge-m3 全书嵌入(Chroma)，供语义检索；未启动时后端静默降级。
- **前端**（`frontend/`，React+Vite，:5173）：14 版块 —— 枢纽 · 关系星图(双布局) · 人物图鉴(可直连对话) · 世界问答 · 关系演进 · 编年史 · 故事线 · 世界观 · 势力图谱 · 全局检索 · 观测台 · 关系寻径 · **纠错反馈** · **纠错审核**。

## 核心能力
- **角色复生**：立体画像 → 语义接地的角色扮演对话（星图/图鉴均可发起）。
- **世界问答 RAG**：多查询扩写 + 关系证据 + 共现 三路混合检索 + 完整性约束作答，带原文引用。
- **三路检索**：实体名 + 全文关键词 + bge-m3 语义。
- **社区共建**：注册/登录(user/mod/admin) · 评论楼中楼 · 众包纠错(字段级精确纠错 + 通用报错) → 审核采纳自动写回知识库。

## 构建方式
系统构建 + 全量抽取/审核/画像/势力/角色深挖等批处理均由 **Claude subagent（workflow 并行，model sonnet）** 完成（脚本见 `backend/data/*_workflow.js`）；
embedding + 语义 RAG 走本地 bge-m3；运行期 LLM（角色对话 / 问答 / 查询扩写）走 **ai_model_client**（`models.yaml` 角色名 → 当前 DeepSeek，`backend/.env`）。

- 规划：`docs/plan/`　设计：`docs/design/`　环境：`docs/env.md`　模块：`docs/modules.md`　教训：`docs/LESSONS.md`　操作：`00TEM/NowTodo/todo.md`　data 目录说明：`backend/data/README.md`

---
## 版权 / Copyright
《绝世无双》小说正文 © 原作者本人，保留所有权利。本仓库是作者构建的**衍生分析 / 可视化系统**；正文及衍生数据未经许可请勿转载或商用，系统代码供学习交流。
