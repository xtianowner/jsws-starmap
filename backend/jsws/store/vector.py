"""本地向量库：bge-small-zh + Chroma。章节切块向量化 + 语义检索。

    python -m jsws.store.vector embed         # 全量章节向量化
    python -m jsws.store.vector search "夏新 五杀 solo"
"""
from __future__ import annotations

import sys
from pathlib import Path

CHROMA_DIR = Path(__file__).resolve().parents[2] / "data" / "chroma"
MODEL_NAME = "BAAI/bge-m3"   # 多语言检索专用·顶级中文·8192长上下文·1024维
QUERY_PREFIX = ""            # bge-m3 dense 检索无需指令前缀
CHUNK = 480
OVERLAP = 80

_model = None
_coll = None


LOCAL_MODEL_DIR = Path(__file__).resolve().parents[2] / "data" / "models" / "bge-m3"


def _get_model():
    global _model
    if _model is None:
        from sentence_transformers import SentenceTransformer
        if (LOCAL_MODEL_DIR / "config.json").exists():   # 优先用本地已下好的模型
            path = str(LOCAL_MODEL_DIR)
        else:
            path = MODEL_NAME
            try:  # 退路：ModelScope(魔搭) 拉模型
                from modelscope import snapshot_download
                path = snapshot_download(MODEL_NAME)
            except Exception:  # noqa: BLE001
                pass
        _model = SentenceTransformer(path)
    return _model


def _get_coll():
    global _coll
    if _coll is None:
        import chromadb
        client = chromadb.PersistentClient(path=str(CHROMA_DIR))
        _coll = client.get_or_create_collection("chapters", metadata={"hnsw:space": "cosine"})
    return _coll


def _chunks(text: str):
    text = text.replace("\n", " ").strip()
    i = 0
    while i < len(text):
        yield text[i:i + CHUNK]
        i += CHUNK - OVERLAP


def embed_chapters(rng: tuple[int, int] | None = None, batch: int = 256) -> int:
    from jsws.store.db import connect
    conn = connect()
    q = "SELECT id,title,content FROM chapters"
    if rng:
        q += f" WHERE id BETWEEN {rng[0]} AND {rng[1]}"
    rows = conn.execute(q + " ORDER BY id").fetchall()
    conn.close()
    model, coll = _get_model(), _get_coll()
    ids, docs, metas = [], [], []
    n = 0

    def flush():
        nonlocal ids, docs, metas, n
        if not ids:
            return
        emb = model.encode(docs, normalize_embeddings=True, show_progress_bar=False).tolist()
        coll.upsert(ids=ids, documents=docs, embeddings=emb, metadatas=metas)
        n += len(ids)
        ids, docs, metas = [], [], []

    for r in rows:
        for j, ch in enumerate(_chunks(r["content"])):
            if len(ch) < 20:
                continue
            ids.append(f"{r['id']}_{j}")
            docs.append(ch)
            metas.append({"chapter": r["id"], "title": r["title"]})
            if len(ids) >= batch:
                flush()
                if n % 2048 == 0:
                    print(f"  已向量化 {n} 块")
    flush()
    print(f"向量化完成：{n} 块 / {len(rows)} 章")
    return n


def search(query: str, k: int = 8, chapter_max: int | None = None) -> list[dict]:
    try:
        model, coll = _get_model(), _get_coll()
        emb = model.encode([QUERY_PREFIX + query], normalize_embeddings=True).tolist()
        where = {"chapter": {"$lte": chapter_max}} if chapter_max else None
        res = coll.query(query_embeddings=emb, n_results=k, where=where)
        out = []
        for doc, meta, dist in zip(res["documents"][0], res["metadatas"][0], res["distances"][0]):
            out.append({"chapter": meta["chapter"], "text": doc, "score": round(1 - dist, 4)})
        return out
    except Exception:  # noqa: BLE001  无库/未装时静默降级
        return []


if __name__ == "__main__":
    if len(sys.argv) >= 2 and sys.argv[1] == "embed":
        embed_chapters()
    elif len(sys.argv) >= 3 and sys.argv[1] == "search":
        for h in search(sys.argv[2]):
            print(f"  第{h['chapter']}章 ({h['score']}): {h['text'][:60]}")
    else:
        print("用法: embed | search <query>")
