"""混合检索：结构化卷宗(dossier) + 语义(semantic) + 融合(hybrid)。

"某人/某事件全部内容"靠三路融合：结构化精确全覆盖 + 图谱关系 + 向量语义补全。
"""
from __future__ import annotations

import json
import urllib.parse
import urllib.request

from jsws.store.db import connect

VEC_SERVICE = "http://localhost:8001"


def dossier(entity_id: int) -> dict:
    conn = connect()
    e = conn.execute("SELECT * FROM entities WHERE id=?", (entity_id,)).fetchone()
    if not e:
        conn.close()
        return {}
    rels = [dict(r) for r in conn.execute(
        "SELECT d.canonical_name AS dst, r.rel_type, r.description, r.weight "
        "FROM relations r JOIN entities d ON r.dst_id=d.id WHERE r.src_id=? "
        "UNION SELECT s.canonical_name AS dst, r.rel_type, r.description, r.weight "
        "FROM relations r JOIN entities s ON r.src_id=s.id WHERE r.dst_id=? "
        "ORDER BY weight DESC LIMIT 40", (entity_id, entity_id))]
    events = [dict(r) for r in conn.execute(
        "SELECT ev.chapter_id, ev.title, ev.summary, ev.type FROM events ev "
        "JOIN event_participants ep ON ep.event_id=ev.id WHERE ep.entity_id=? "
        "ORDER BY ev.seq LIMIT 60", (entity_id,))]
    dialogues = [r["line"] for r in conn.execute(
        "SELECT line FROM dialogues WHERE entity_id=? LIMIT 60", (entity_id,))]
    conn.close()
    return {"entity": dict(e), "relations": rels, "events": events, "dialogues": dialogues}


def semantic(query: str, k: int = 8, chapter_max: int | None = None) -> list[dict]:
    """HTTP 调向量微服务(:8001)；服务未起/未就绪则静默降级返回 []。"""
    try:
        params = {"q": query, "k": k}
        if chapter_max:
            params["chapter_max"] = chapter_max
        url = f"{VEC_SERVICE}/search?" + urllib.parse.urlencode(params)
        with urllib.request.urlopen(url, timeout=8) as r:
            return json.loads(r.read().decode()).get("results", [])
    except Exception:  # noqa: BLE001
        return []


def hybrid(entity_id: int, query: str | None = None, k: int = 8) -> dict:
    d = dossier(entity_id)
    name = d.get("entity", {}).get("canonical_name", "")
    q = query or name
    d["semantic"] = semantic(q, k=k)
    return d
