#!/bin/bash
# jsws 赛博小说世界 —— 一键启动三服务
# 后端 API(:8000, base) + 向量检索微服务(:8001, jsws-vec) + 前端(:5173)
set -e
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOG="$ROOT/00TEM/AgentBus/artifacts"

echo "→ 启动后端 API :8000 (base)"
cd "$ROOT/backend"
nohup conda run -n base uvicorn jsws.api.app:app --port 8000 > "$LOG/backend.log" 2>&1 &

echo "→ 启动向量检索微服务 :8001 (jsws-vec)"
nohup conda run -n jsws-vec uvicorn jsws.vec_service:app --port 8001 > "$LOG/vecsvc.log" 2>&1 &

echo "→ 启动前端 :5173"
cd "$ROOT/frontend"
nohup npm run dev > "$LOG/frontend.log" 2>&1 &

sleep 8
echo "—— 健康检查 ——"
curl -s -o /dev/null -w "后端 :8000  %{http_code}\n" http://localhost:8000/api/stats
curl -s -o /dev/null -w "向量 :8001  %{http_code}\n" http://localhost:8001/health
curl -s -o /dev/null -w "前端 :5173  %{http_code}\n" http://localhost:5173/
echo "—— 打开 http://localhost:5173 ——"
