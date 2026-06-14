<!-- purpose: 用户操作步骤沉淀 -->
创建时间: 2026-06-05 20:44:23
更新时间: 2026-06-14 12:46:15

# jsws 操作清单

## 已完成
- [x] DS key 已写入 .env / backend/.env
- [x] 切章入库（2328 章）
- [x] 抽取链路验证（3 章）

## 已收尾（2026-06-14）
- [x] 全量抽取：2293 章全书完成
- [x] 本地 embedding：bge-m3 全书向量化（Chroma）完成
- [x] 图存储：维持 SQLite（图查询够用，未引入 Neo4j）
- [x] **本地服务全部关闭**（API:8000 / 向量:8001 / 前端:5173 / 5 个 demo）
- [x] **整理并开源至 GitHub**（public · 含全本 · 开箱即用；密钥/权重/向量库已排除）

## 命令速查（在 backend/ 下，conda base）
- 切章：`python -m jsws.pipeline.ingest`
- 试抽：`python -m jsws.pipeline.extract --limit 50`
- 全量：`python -m jsws.pipeline.extract`
