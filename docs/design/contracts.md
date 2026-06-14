<!-- purpose: 并行建造的冻结接口契约（后端API/检索/向量/Agent/前端数据形状） -->
创建时间: 2026-06-05
更新时间: 2026-06-05

# 冻结契约 v1（并行建造各路必须遵守）

所有路径相对 backend/（cwd=backend，conda base，运行前 `load_dotenv('.env')`）。
DB：`jsws.store.db.connect()`。schema 见 store/schema.sql（勿改）。

## 1. 后端 API（FastAPI）—— `jsws/api/app.py`，`app = FastAPI()`
运行：`uvicorn jsws.api.app:app --port 8000`，全部前缀 `/api`，CORS 允许所有源。
- `GET /api/cast` →
  `[{"id":int,"name":str,"type":str,"importance":str,"speak_count":int,"mention_count":int}]`（按 speak_count 降序）
- `GET /api/graph?importance=major&limit=120` →
  `{"nodes":[{"id","name","type","importance","speak_count","mention_count"}],
    "edges":[{"src":int,"dst":int,"type":str,"weight":int,"desc":str}]}`
  （nodes 取 importance>=参数 或 top limit；edges 仅取两端都在 nodes 内的）
- `GET /api/entity/{id}` →
  `{"entity":{...同cast元素+summary},
    "aliases":[str],
    "relations":[{"dst_id","dst_name","type","weight","evidence":[{"chapter":int,"snippet":str}]}],
    "events":[{"id","chapter","title","summary","type"}],
    "dialogues":[{"chapter":int,"line":str}],   // 取前 30
    "profile":{"personality","traits":[str],"speech_style","motivations","arc_summary"} | null}`
- `POST /api/chat/{id}` body `{"message":str,"history":[{"role","content"}]}` →
  `{"reply":str}`（调用 `jsws.agent.chat`）

## 2. 检索 —— `jsws/retrieval.py`
- `dossier(entity_id:int) -> dict`：结构化卷宗（relations+evidence, events, dialogues, mentions 计数）
- `semantic(query:str, k:int=8, chapter_max:int|None=None) -> list[dict]`：
  向量检索章节片段 `[{"chapter":int,"text":str,"score":float}]`；无向量库时返回 []（不报错）
- `hybrid(entity_id:int, query:str|None=None, k:int=8) -> dict`：dossier + semantic 融合

## 3. 向量库 —— `jsws/store/vector.py`
本地 embedding：sentence-transformers `BAAI/bge-small-zh-v1.5`；Chroma 持久化 `data/chroma/`。
- `embed_chapters(rng:tuple[int,int]|None=None) -> int`：把章节切片向量化入库，返回条数
- `search(query:str, k:int=8, chapter_max:int|None=None) -> list[dict]`：同 semantic 返回形状
- 章节切分：每章按 ~500 字滑窗切块，metadata 含 chapter。

## 4. 角色 Agent —— `jsws/agent.py`
- `chat(entity_id:int, message:str, history:list[dict]|None=None) -> str`
  组装：profiles.system_prompt（无则用 entity.summary 兜底）+ 检索接地
  （该角色 dialogues 抽样做口吻 few-shot + relations 摘要 + hybrid 语义片段）→ role=fast(DeepSeek) 回复。
  向量库不可用时自动降级为仅结构化接地，不得报错。

## 5. 前端（React+Vite）—— `frontend/`
赛博暗色霓虹风。`npm run dev` 默认 5173；API base 走 `http://localhost:8000`（vite proxy `/api`）。
- 首屏：关系星图（react-force-graph-2d），节点=实体(大小∝speak_count，颜色∝type/importance)，
  边=关系(粗细∝weight)，点击节点→右侧实体卷宗面板。
- 卷宗面板：简介/别名/关系列表(可看证据)/参与事件/台词。
- 角色对话终端：选中人物→赛博终端风对话框→ POST /api/chat。
- Phase1：功能优先、默认样式可接受但要有暗色霓虹基调；不堆砌精细动效。

## 6. 世界观 —— `jsws/pipeline/worldview.py`
- 卷篇：从 chapters.title 含"篇"的标记 + 章节区间推断 arcs（写 arcs 表，回填 chapters.arc_id）
- 势力：type='org' 的实体 + 标题/正文"战队/俱乐部/电竞社"线索 → factions 骨架
- 入口：`python -m jsws.pipeline.worldview`
