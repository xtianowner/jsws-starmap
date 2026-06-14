<!-- purpose: 模块登记（名/契约/依赖/复用入口） -->
创建时间: 2026-06-05 20:44:23
更新时间: 2026-06-05 20:44:23

# 模块登记

| 模块 | 输入 | 输出 | 依赖 | 复用入口 |
|---|---|---|---|---|
| store.db | schema.sql | SQLite 连接/初始化 | sqlite3 | `connect()` / `init_db()` |
| pipeline.ingest | data/all.txt | chapters 表（2328 章） | store.db | `python -m jsws.pipeline.ingest` |
| pipeline.extract | chapters | entities/mentions/relations | ai_model_client(fast), store.db | `python -m jsws.pipeline.extract [--limit N]` |
| (待) pipeline.merge | entities | 归并去噪后的实体 | store.db | M2 |
| (待) pipeline.embed | mentions/chapters | 向量库 | 本地 embedding | M3 |
| (待) pipeline.profile | mentions | profiles.system_prompt | ai_model_client(reasoning) | M4 |
| (待) api | DB+向量库 | FastAPI 路由 | fastapi | M6 |

外部复用模块：`ai_model_client`（统一模型客户端，源在 ~/Documents/00-Tian/AI/modules/）

## v2 新增/变更模块
| 模块 | 输入 | 输出 | 入口 |
|---|---|---|---|
| pipeline.cast_discovery | chapters | 候选人物+台词(json) | python -m jsws.pipeline.cast_discovery |
| pipeline.canonicalize_cast | 候选json | entities+aliases | python -m jsws.pipeline.canonicalize_cast |
| pipeline.extract_grounded | chapters+entities | mentions/events/relations/dialogues | (待建) |
| store.schema v2 | - | 规范实体+事件链+证据+台词 | schema.sql |
| pipeline.merge_entities | 规范名+别名实体 | 合并拆分实体(迁移关系/台词/事件,转别名) | python -m jsws.pipeline.merge_entities <规范名> <别名...> |
