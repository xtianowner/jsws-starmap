"""赛博世界扩展接口：stats / timeline / factions / arcs / search / path / codex。

挂在主 app 上（app.include_router(world.router)）。检索类端点函数内 import，
向量库不可用时自动降级，不影响 app 启动。
"""
from __future__ import annotations

import json
from collections import deque

from fastapi import APIRouter, HTTPException

from jsws.store.db import connect

router = APIRouter(prefix="/api")


# ----------------------------------------------------------------- /api/stats
@router.get("/stats")
def stats() -> dict:
    conn = connect()
    try:
        def scalar(q, *a):
            return conn.execute(q, a).fetchone()[0]
        counts = {
            "chapters": scalar("SELECT COUNT(*) FROM chapters"),
            "extracted": scalar("SELECT COUNT(*) FROM chapters WHERE extracted=1"),
            "entities": scalar("SELECT COUNT(*) FROM entities"),
            "persons": scalar("SELECT COUNT(*) FROM entities WHERE type='person'"),
            "relations": scalar("SELECT COUNT(*) FROM relations"),
            "events": scalar("SELECT COUNT(*) FROM events"),
            "dialogues": scalar("SELECT COUNT(*) FROM dialogues"),
            "factions": scalar("SELECT COUNT(*) FROM factions"),
            "arcs": scalar("SELECT COUNT(*) FROM arcs"),
        }
        top_chars = [
            {"id": r["id"], "name": r["canonical_name"], "mentions": r["mention_count"],
             "speak": r["speak_count"], "importance": r["importance"]}
            for r in conn.execute(
                "SELECT id,canonical_name,mention_count,speak_count,importance FROM entities "
                "WHERE type='person' ORDER BY mention_count DESC LIMIT 14")]
        rel_dist = [
            {"type": r["rel_type"], "count": r["c"]}
            for r in conn.execute(
                "SELECT rel_type, COUNT(*) c FROM relations GROUP BY rel_type ORDER BY c DESC LIMIT 14")]
        arc_activity = [
            {"arc": r["title"], "events": r["c"]}
            for r in conn.execute(
                "SELECT a.title, COUNT(e.id) c FROM arcs a "
                "LEFT JOIN events e ON e.chapter_id BETWEEN a.start_chapter AND a.end_chapter "
                "GROUP BY a.id ORDER BY a.start_chapter")]
    finally:
        conn.close()
    return {"counts": counts, "top_chars": top_chars, "rel_dist": rel_dist, "arc_activity": arc_activity}


# -------------------------------------------------------------- /api/timeline
@router.get("/timeline")
def timeline(entity: int | None = None, arc: int | None = None, limit: int = 200) -> dict:
    conn = connect()
    try:
        q = ("SELECT DISTINCT e.id,e.chapter_id,e.title,e.summary,e.type,e.importance "
             "FROM events e")
        cond, args = [], []
        if entity:
            q += " JOIN event_participants ep ON ep.event_id=e.id"
            cond.append("ep.entity_id=?"); args.append(entity)
        if arc:
            a = conn.execute("SELECT start_chapter,end_chapter FROM arcs WHERE id=?", (arc,)).fetchone()
            if a:
                cond.append("e.chapter_id BETWEEN ? AND ?")
                args += [a["start_chapter"], a["end_chapter"]]
        if cond:
            q += " WHERE " + " AND ".join(cond)
        q += " ORDER BY e.seq, e.chapter_id LIMIT ?"; args.append(limit)
        rows = conn.execute(q, args).fetchall()
        out = []
        for e in rows:
            parts = [r["canonical_name"] for r in conn.execute(
                "SELECT en.canonical_name FROM event_participants ep "
                "JOIN entities en ON en.id=ep.entity_id WHERE ep.event_id=? LIMIT 6", (e["id"],))]
            out.append({"id": e["id"], "chapter": e["chapter_id"], "title": e["title"],
                        "summary": e["summary"] or "", "type": e["type"] or "",
                        "importance": e["importance"], "participants": parts})
    finally:
        conn.close()
    return {"events": out}


# -------------------------------------------------------------- /api/factions
@router.get("/worldview")
def worldview() -> dict:
    conn = connect()
    try:
        overview = [{"title": r["title"], "content": r["content"]} for r in conn.execute(
            "SELECT title,content FROM worldview WHERE section='overview' ORDER BY ord")]
        glossary = [{"term": r["title"], "desc": r["content"], "category": r["category"] or "其它"}
                    for r in conn.execute(
                "SELECT title,content,category FROM worldview WHERE section='glossary' ORDER BY ord")]
        return {"overview": overview, "glossary": glossary}
    finally:
        conn.close()


@router.get("/factions")
def factions() -> list[dict]:
    conn = connect()
    try:
        rows = conn.execute(
            "SELECT f.id,f.name,f.type,f.summary, COUNT(e.id) members FROM factions f "
            "LEFT JOIN entities e ON e.faction_id=f.id GROUP BY f.id ORDER BY members DESC, f.id").fetchall()
        return [{"id": r["id"], "name": r["name"], "type": r["type"] or "",
                 "summary": r["summary"] or "", "members": r["members"]} for r in rows]
    finally:
        conn.close()


@router.get("/faction/{fid}")
def faction(fid: int) -> dict:
    conn = connect()
    try:
        f = conn.execute("SELECT * FROM factions WHERE id=?", (fid,)).fetchone()
        if not f:
            raise HTTPException(404, "faction not found")
        members = [{"id": r["id"], "name": r["canonical_name"], "importance": r["importance"]}
                   for r in conn.execute(
                "SELECT id,canonical_name,importance FROM entities WHERE faction_id=? "
                "ORDER BY mention_count DESC", (fid,))]
        # 势力间关系
        relations = [{"name": r["n"], "type": r["rel_type"], "desc": r["description"] or ""}
                     for r in conn.execute(
                "SELECT fr.rel_type, fr.description, d.name n FROM faction_relations fr "
                "JOIN factions d ON fr.dst_id=d.id WHERE fr.src_id=? "
                "UNION SELECT fr.rel_type, fr.description, s.name n FROM faction_relations fr "
                "JOIN factions s ON fr.src_id=s.id WHERE fr.dst_id=?", (fid, fid))]
        return {"id": f["id"], "name": f["name"], "type": f["type"] or "",
                "summary": f["summary"] or "", "members": members, "relations": relations}
    finally:
        conn.close()


# ------------------------------------------------------------------ /api/arcs
@router.get("/arcs")
def arcs() -> list[dict]:
    conn = connect()
    try:
        return [dict(r) for r in conn.execute(
            "SELECT id,title,start_chapter,end_chapter,summary FROM arcs ORDER BY start_chapter")]
    finally:
        conn.close()


@router.get("/arc/{aid}")
def arc(aid: int) -> dict:
    conn = connect()
    try:
        a = conn.execute("SELECT * FROM arcs WHERE id=?", (aid,)).fetchone()
        if not a:
            raise HTTPException(404, "arc not found")
        lo, hi = a["start_chapter"], a["end_chapter"]
        events = [{"id": r["id"], "chapter": r["chapter_id"], "title": r["title"],
                   "summary": r["summary"] or "", "type": r["type"] or ""}
                  for r in conn.execute(
                "SELECT id,chapter_id,title,summary,type FROM events "
                "WHERE chapter_id BETWEEN ? AND ? AND importance='high' "
                "ORDER BY seq LIMIT 40", (lo, hi))]
        chars = [{"id": r["id"], "name": r["canonical_name"], "c": r["c"]}
                 for r in conn.execute(
                "SELECT en.id,en.canonical_name, COUNT(m.id) c FROM mentions m "
                "JOIN entities en ON en.id=m.entity_id WHERE m.chapter_id BETWEEN ? AND ? "
                "AND en.type='person' GROUP BY en.id ORDER BY c DESC LIMIT 12", (lo, hi))]
        return {"id": a["id"], "title": a["title"], "start": lo, "end": hi,
                "summary": a["summary"] or "", "events": events, "characters": chars}
    finally:
        conn.close()


# ---------------------------------------------------------------- /api/search
@router.get("/search")
def search(q: str, k: int = 10) -> dict:
    q = (q or "").strip()
    if not q:
        return {"entities": [], "fulltext": [], "semantic": []}
    conn = connect()
    try:
        # 实体命中（按别名）
        ents = [{"id": r["entity_id"], "name": n["canonical_name"], "type": n["type"],
                 "importance": n["importance"]}
                for r in conn.execute(
                "SELECT DISTINCT entity_id FROM aliases WHERE alias LIKE ? LIMIT 12", (f"%{q}%",))
                for n in [conn.execute("SELECT canonical_name,type,importance FROM entities WHERE id=?",
                                       (r["entity_id"],)).fetchone()] if n]
        # 全文检索：扫原文，定位含关键词的章节 + 片段（按命中次数排序）
        ft = []
        for r in conn.execute(
                "SELECT id,title,content FROM chapters WHERE content LIKE ? ", (f"%{q}%",)):
            content = r["content"]
            idx = content.find(q)
            snippet = content[max(0, idx - 28):idx + len(q) + 44].replace("\n", " ").strip()
            ft.append({"chapter": r["id"], "title": r["title"],
                       "text": ("…" + snippet + "…"), "count": content.count(q)})
        ft.sort(key=lambda x: -x["count"])
        ft = ft[:k]
    finally:
        conn.close()
    # 语义检索（向量库可用时）
    semantic = []
    try:
        from jsws.retrieval import semantic as sem
        semantic = sem(q, k=k)
    except Exception:  # noqa: BLE001
        semantic = []
    return {"entities": ents, "fulltext": ft, "semantic": semantic}


# ------------------------------------------------------------------ /api/path
@router.get("/path")
def path(src: int, dst: int) -> dict:
    conn = connect()
    try:
        adj: dict[int, list[tuple[int, str, int]]] = {}
        for r in conn.execute("SELECT src_id,dst_id,rel_type,weight FROM relations"):
            adj.setdefault(r["src_id"], []).append((r["dst_id"], r["rel_type"], r["weight"]))
            adj.setdefault(r["dst_id"], []).append((r["src_id"], r["rel_type"], r["weight"]))
        # BFS 最短路径
        prev: dict[int, tuple[int, str]] = {src: (-1, "")}
        dq = deque([src])
        while dq:
            u = dq.popleft()
            if u == dst:
                break
            for v, rt, _w in adj.get(u, []):
                if v not in prev:
                    prev[v] = (u, rt); dq.append(v)
        if dst not in prev:
            return {"found": False, "path": []}
        chain = []
        cur = dst
        while cur != -1:
            chain.append(cur); cur = prev[cur][0]
        chain.reverse()
        info = {r["id"]: (r["canonical_name"], r["importance"], r["type"]) for r in conn.execute(
            "SELECT id,canonical_name,importance,type FROM entities")}
        nodes = [{"id": i, "name": info.get(i, (str(i), "minor", "person"))[0],
                  "importance": info.get(i, (str(i), "minor", "person"))[1],
                  "type": info.get(i, (str(i), "minor", "person"))[2]} for i in chain]
        links = [{"from": chain[i], "to": chain[i + 1], "type": prev[chain[i + 1]][1]}
                 for i in range(len(chain) - 1)]
    finally:
        conn.close()
    return {"found": True, "nodes": nodes, "links": links}


# ----------------------------------------------------------------- /api/codex
@router.get("/codex")
def codex(importance: str = "major", limit: int = 60) -> list[dict]:
    conn = connect()
    try:
        rank = {"protagonist": 3, "major": 2, "minor": 1}.get(importance, 2)
        rows = conn.execute(
            "SELECT id,canonical_name,type,importance,speak_count,mention_count FROM entities "
            "WHERE type='person' ORDER BY mention_count DESC").fetchall()
        out = []
        for r in rows:
            if {"protagonist": 3, "major": 2, "minor": 1}.get(r["importance"], 0) < rank:
                continue
            p = conn.execute("SELECT personality FROM profiles WHERE entity_id=?", (r["id"],)).fetchone()
            out.append({"id": r["id"], "name": r["canonical_name"], "importance": r["importance"],
                        "mentions": r["mention_count"], "speak": r["speak_count"],
                        "personality": (p["personality"] if p else "") or ""})
            if len(out) >= limit:
                break
        return out
    finally:
        conn.close()
