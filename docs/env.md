<!-- purpose: 环境与依赖说明 -->
创建时间: 2026-06-05 20:44:23
更新时间: 2026-06-05 20:44:23

# 环境

- Python：conda `base`（后续如需隔离再建 `jsws` env）。执行面：local MacBook-M4。
- 模型客户端：`pip install -e ~/Documents/00-Tian/AI/modules/ai_model_client`（已装）
- 配置：项目根 `models.yaml` + `.env`（key 仅在 .env，已 gitignore）；运行需 cwd=backend/（含 backend/models.yaml、backend/.env 副本）
- 数据库：`backend/data/jsws.db`（SQLite）；原始语料 `backend/data/all.txt`
- 模型角色：fast=deepseek-chat（批量抽取/对话），reasoning=claude-opus-4-7（性格深析）

## 必填密钥（backend/.env）
- `DEEPSEEK_API_KEY`：运行期 LLM（角色对话 / 世界问答 / 查询扩写）。
- `JSWS_SECRET`（**必填，强随机 64 hex**）：社区鉴权 token 的 HMAC 签名密钥。
  - 缺省会回落到硬编码默认值，攻击者可用公开默认密钥**离线伪造任意 user_id（含 admin）token**，绕过鉴权（security.py 启动时会打 stderr 告警）。
  - 生成：`python -c "import secrets;print(secrets.token_hex(32))"`，写入 `backend/.env` 的 `JSWS_SECRET=...`。
  - **轮换会使所有已签发 token 失效**（用户需重新登录，密码不变）。

## 社区层 schema 与迁移
- 鉴权/评论/纠错/通知表的规范 DDL：`backend/jsws/store/community_schema.sql`（IF NOT EXISTS）。
- 幂等迁移（应用到现有 jsws.db + 补列级增量）：`python backend/data/migrate_community.py`。

## 本地 Embedding 可行性
- 资产 sjdata-285K：双 5090 32G（GPU1 空闲），跑 bge-m3/bge-large-zh 向量化 863 万字分钟级，0 API 成本。
- 退路：本机 MacBook 用 bge-small-zh CPU 也可跑（慢但够 demo）。
- 结论：embedding + 向量检索全程本地，无需买 API；仅生成式环节（抽取/性格/对话）用 DS/Claude。
