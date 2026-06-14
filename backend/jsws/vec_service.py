"""向量检索微服务：跑在 jsws-vec(py3.11) 环境，:8001。

base 后端通过 HTTP 调用它做语义检索（解耦——base 无需装 torch/sentence-transformers）。

    conda run -n jsws-vec uvicorn jsws.vec_service:app --port 8001
"""
from __future__ import annotations

from fastapi import FastAPI

from jsws.store import vector

app = FastAPI(title="jsws vector service")


@app.get("/health")
def health() -> dict:
    return {"ok": True}


@app.get("/search")
def search(q: str, k: int = 8, chapter_max: int | None = None) -> dict:
    return {"results": vector.search(q, k=k, chapter_max=chapter_max)}
