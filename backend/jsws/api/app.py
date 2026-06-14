"""FastAPI 后端：契约第1节全部端点。

模块级仅依赖 fastapi + jsws.store.db（绝不在模块级 import retrieval/agent，
以免依赖未就绪导致 app import 失败）。CORS 全开，前缀 /api。

运行：uvicorn jsws.api.app:app --port 8000
"""
from __future__ import annotations

from typing import Any

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from jsws.store.db import connect

load_dotenv(".env")  # 必须在 import security 之前：security 模块级读取 JSWS_SECRET

# 注意：security 依赖 JSWS_SECRET，故在 load_dotenv 之后再导入
from jsws.api.security import get_optional_user, rate_limit  # noqa: E402

app = FastAPI(title="jsws API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 赛博世界扩展接口（stats/timeline/factions/arcs/search/path/codex）
from jsws.api import world  # noqa: E402
app.include_router(world.router)

# 社区 + 功能模块
from jsws.api import auth, comments, suggestions, ask, relation_evo, notifications, admin  # noqa: E402
app.include_router(auth.router)
app.include_router(comments.router)
app.include_router(suggestions.router)
app.include_router(ask.router)
app.include_router(relation_evo.router)
app.include_router(notifications.router)
app.include_router(admin.router)

# importance 排序权重（用于 graph 的 >= 参数过滤）
_IMPORTANCE_RANK = {"protagonist": 3, "major": 2, "minor": 1, "extra": 0, "mentioned": 0}


def _entity_brief(row: Any) -> dict:
    """把 entities 行映射成契约里 cast 元素的形状。"""
    return {
        "id": row["id"],
        "name": row["canonical_name"],
        "type": row["type"],
        "importance": row["importance"],
        "speak_count": row["speak_count"],
        "mention_count": row["mention_count"],
    }


# ---------------------------------------------------------------- /api/cast
@app.get("/api/cast")
def get_cast() -> list[dict]:
    conn = connect()
    try:
        rows = conn.execute(
            "SELECT id, canonical_name, type, importance, speak_count, mention_count "
            "FROM entities WHERE type='person' "
            "ORDER BY speak_count DESC, mention_count DESC"
        ).fetchall()
    finally:
        conn.close()
    return [_entity_brief(r) for r in rows]


# --------------------------------------------------------------- /api/graph
@app.get("/api/graph")
def get_graph(importance: str = "major", limit: int = 120) -> dict:
    conn = connect()
    try:
        threshold = _IMPORTANCE_RANK.get(importance, 2)
        all_rows = conn.execute(
            "SELECT id, canonical_name, type, importance, speak_count, mention_count, faction_id "
            "FROM entities WHERE type='person' ORDER BY speak_count DESC, mention_count DESC"
        ).fetchall()

        # 真实按 importance>=参数 过滤（不再补满，让筛选器有效）
        selected = [
            r for r in all_rows
            if _IMPORTANCE_RANK.get(r["importance"], 0) >= threshold
        ][:limit]

        fac_names = {r["id"]: r["name"] for r in conn.execute("SELECT id,name FROM factions")}
        nodes = []
        for r in selected:
            nb = _entity_brief(r)
            nb["faction"] = fac_names.get(r["faction_id"]) if r["faction_id"] else None
            nodes.append(nb)
        node_ids = {n["id"] for n in nodes}

        edge_rows = conn.execute(
            "SELECT src_id, dst_id, rel_type, weight, description FROM relations"
        ).fetchall()
        edges = [
            {
                "src": e["src_id"],
                "dst": e["dst_id"],
                "type": e["rel_type"],
                "weight": e["weight"],
                "desc": e["description"] or "",
            }
            for e in edge_rows
            if e["src_id"] in node_ids and e["dst_id"] in node_ids
        ]
    finally:
        conn.close()
    return {"nodes": nodes, "edges": edges}


# ---------------------------------------------------------- /api/entity/{id}
@app.get("/api/entity/{entity_id}")
def get_entity(entity_id: int) -> dict:
    conn = connect()
    try:
        ent = conn.execute(
            "SELECT id, canonical_name, type, importance, speak_count, mention_count, summary "
            "FROM entities WHERE id=?",
            (entity_id,),
        ).fetchone()
        if ent is None:
            raise HTTPException(status_code=404, detail="entity not found")

        entity = _entity_brief(ent)
        entity["summary"] = ent["summary"]

        # 所属势力
        fac = conn.execute(
            "SELECT f.name FROM factions f JOIN entities e ON e.faction_id=f.id WHERE e.id=?",
            (entity_id,)).fetchone()
        entity["faction"] = fac["name"] if fac else None

        # aliases
        aliases = [
            r["alias"]
            for r in conn.execute(
                "SELECT alias FROM aliases WHERE entity_id=? ORDER BY id", (entity_id,)
            ).fetchall()
        ]

        # relations：按【对方】归类（同一个人多条/多类型/双向合并为一条）
        # 一人一条：主关系(最高权重) + 各关系类型 facet + 合并证据。
        rel_rows = conn.execute(
            "SELECT id, src_id, dst_id, rel_type, weight, description "
            "FROM relations WHERE src_id=? OR dst_id=?",
            (entity_id, entity_id),
        ).fetchall()
        by_person: dict[int, dict] = {}
        for r in rel_rows:
            other_id = r["dst_id"] if r["src_id"] == entity_id else r["src_id"]
            g = by_person.setdefault(other_id, {"types": {}, "rows": []})
            t = r["rel_type"]
            # 同类型跨方向取最大权重
            if t not in g["types"] or g["types"][t] < (r["weight"] or 0):
                g["types"][t] = r["weight"] or 0
            g["rows"].append(r)
        relations = []
        for other_id, g in by_person.items():
            other = conn.execute(
                "SELECT canonical_name FROM entities WHERE id=?", (other_id,)
            ).fetchone()
            if not other:
                continue
            types_sorted = sorted(g["types"].items(), key=lambda x: -x[1])
            # "其它" 无信息兜底：优先用【权重>=3 的具体类型】当主关系，避免被其它盖住；
            # 但也不让 w1-2 噪声类型充当主关系（那样比"其它"更误导）——没有够强的具体类型就诚实保持其它。
            strong = [(t, w) for t, w in types_sorted if t != "其它" and w >= 3]
            if strong:
                primary_type, primary_w = strong[0]
                display_types = [(t, w) for t, w in types_sorted if t != "其它"]
            else:
                primary_type, primary_w = types_sorted[0]
                display_types = types_sorted
            prim_row = max(
                (r for r in g["rows"] if r["rel_type"] == primary_type),
                key=lambda x: x["weight"] or 0,
                default=max(g["rows"], key=lambda x: x["weight"] or 0),
            )
            # 证据：按权重从各行汇总，最多 4 条
            ev: list[dict] = []
            for r in sorted(g["rows"], key=lambda x: -(x["weight"] or 0)):
                for e in conn.execute(
                    "SELECT chapter_id, snippet FROM relation_evidence "
                    "WHERE relation_id=? ORDER BY id LIMIT 2",
                    (r["id"],),
                ).fetchall():
                    ev.append({"chapter": e["chapter_id"], "snippet": e["snippet"] or ""})
                if len(ev) >= 4:
                    break
            relations.append(
                {
                    "dst_id": other_id,
                    "dst_name": other["canonical_name"],
                    "type": primary_type,
                    "weight": primary_w,
                    "types": [{"type": t, "weight": w} for t, w in display_types],
                    "desc": prim_row["description"] or "",
                    "evidence": ev[:4],
                }
            )
        relations.sort(key=lambda x: -x["weight"])

        # events（经 event_participants 关联）
        ev_rows = conn.execute(
            "SELECT e.id, e.chapter_id, e.title, e.summary, e.type "
            "FROM events e JOIN event_participants ep ON ep.event_id=e.id "
            "WHERE ep.entity_id=? ORDER BY e.seq, e.chapter_id, e.id",
            (entity_id,),
        ).fetchall()
        events = [
            {
                "id": e["id"],
                "chapter": e["chapter_id"],
                "title": e["title"],
                "summary": e["summary"] or "",
                "type": e["type"] or "",
            }
            for e in ev_rows
        ]

        # dialogues 前 30
        dlg_rows = conn.execute(
            "SELECT chapter_id, line FROM dialogues WHERE entity_id=? "
            "ORDER BY chapter_id, id LIMIT 30",
            (entity_id,),
        ).fetchall()
        dialogues = [
            {"chapter": d["chapter_id"], "line": d["line"]} for d in dlg_rows
        ]

        # profile
        prof = conn.execute(
            "SELECT personality, traits, speech_style, motivations, arc_summary "
            "FROM profiles WHERE entity_id=?",
            (entity_id,),
        ).fetchone()
        if prof is None:
            profile = None
        else:
            import json

            raw_traits = prof["traits"]
            traits: list[str]
            if raw_traits:
                try:
                    parsed = json.loads(raw_traits)
                    traits = parsed if isinstance(parsed, list) else [str(parsed)]
                except (ValueError, TypeError):
                    traits = [t.strip() for t in str(raw_traits).split(",") if t.strip()]
            else:
                traits = []
            profile = {
                "personality": prof["personality"] or "",
                "traits": traits,
                "speech_style": prof["speech_style"] or "",
                "motivations": prof["motivations"] or "",
                "arc_summary": prof["arc_summary"] or "",
            }
    finally:
        conn.close()

    # 简介为空时回退用画像性格（多数实体 summary 为空，但有画像）
    if not entity.get("summary") and profile and profile.get("personality"):
        entity["summary"] = profile["personality"]

    # 相关原文（语义检索该人物，向量服务不可用时为空）
    passages = []
    try:
        from jsws.retrieval import semantic
        passages = semantic(entity["name"], k=6)
    except Exception:  # noqa: BLE001
        passages = []

    return {
        "entity": entity,
        "aliases": aliases,
        "relations": relations,
        "events": events,
        "dialogues": dialogues,
        "profile": profile,
        "passages": passages,
    }


# ----------------------------------------------------------- /api/chat/{id}
class ChatTurn(BaseModel):
    role: str
    content: str


class ChatBody(BaseModel):
    message: str
    history: list[ChatTurn] | None = None


@app.post("/api/chat/{entity_id}")
def post_chat(
    entity_id: int,
    body: ChatBody,
    _user: dict | None = Depends(get_optional_user),
    _rl: None = Depends(rate_limit("chat", limit=40, window=60, anon_limit=15)),
) -> dict:
    # 端点内 import，避免模块级依赖未就绪导致 app import 失败
    try:
        from jsws.agent import chat
    except Exception as exc:  # 依赖未就绪 → 明确报错而非 500 崩栈
        raise HTTPException(
            status_code=503, detail=f"chat agent unavailable: {exc}"
        ) from exc

    history = [t.model_dump() for t in (body.history or [])]
    try:
        reply = chat(entity_id, body.message, history)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"chat failed: {exc}") from exc
    return {"reply": reply}
