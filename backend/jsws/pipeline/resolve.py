"""别名解析器：alias 字符串 → 规范 entity_id。按谱抽取 / 台词归属共用。"""
from __future__ import annotations

from jsws.store.db import connect


def load_alias_map(conn=None) -> dict[str, int]:
    own = conn is None
    conn = conn or connect()
    m = {r["alias"]: r["entity_id"]
         for r in conn.execute("SELECT alias, entity_id FROM aliases")}
    # canonical_name 本身也可作别名
    for r in conn.execute("SELECT id, canonical_name FROM entities"):
        m.setdefault(r["canonical_name"], r["id"])
    if own:
        conn.close()
    return m


def known_cast(conn, importance=("protagonist", "major")) -> list[dict]:
    """返回供 LLM 抽取参考的已知人物（带别名）。"""
    qs = ",".join("?" * len(importance))
    rows = conn.execute(
        f"SELECT id, canonical_name, type, importance FROM entities "
        f"WHERE importance IN ({qs}) ORDER BY speak_count DESC", importance).fetchall()
    out = []
    for r in rows:
        al = [a["alias"] for a in conn.execute(
            "SELECT alias FROM aliases WHERE entity_id=?", (r["id"],)).fetchall()]
        out.append({"id": r["id"], "name": r["canonical_name"], "type": r["type"],
                    "aliases": [a for a in al if a != r["canonical_name"]][:5]})
    return out
