"""关系演进时间线：查询两人物之间关系随章节变化的演进。

端点：GET /api/relation/evolution?a_id=&b_id=
"""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query

from jsws.store.db import connect

router = APIRouter(prefix="/api")


@router.get("/relation/evolution")
def relation_evolution(
    a_id: int = Query(..., description="实体 A 的 id"),
    b_id: int = Query(..., description="实体 B 的 id"),
) -> dict:
    """返回两人之间所有关系行（双向）及关系证据，按章节排序形成时间线。

    返回结构：
    {
        "summary": {
            "a_name": str,
            "b_name": str,
            "types": [{"type": str, "total_weight": int}],
            "span": [最早章, 最晚章]   # 无证据时为 null
        },
        "timeline": [{"chapter": int, "type": str, "snippet": str | null}]
    }
    """
    conn = connect()

    # 查两人名称
    def get_name(eid: int) -> str | None:
        row = conn.execute(
            "SELECT canonical_name FROM entities WHERE id = ?", (eid,)
        ).fetchone()
        return row["canonical_name"] if row else None

    a_name = get_name(a_id)
    b_name = get_name(b_id)
    if a_name is None:
        raise HTTPException(status_code=404, detail=f"entity {a_id} not found")
    if b_name is None:
        raise HTTPException(status_code=404, detail=f"entity {b_id} not found")

    # 取双向 relations 行（(a→b) + (b→a)）
    relations = conn.execute(
        """
        SELECT id, rel_type, weight
        FROM relations
        WHERE (src_id = ? AND dst_id = ?)
           OR (src_id = ? AND dst_id = ?)
        """,
        (a_id, b_id, b_id, a_id),
    ).fetchall()

    if not relations:
        return {
            "summary": {
                "a_name": a_name,
                "b_name": b_name,
                "types": [],
                "span": None,
                "primary_relation_id": None,
            },
            "timeline": [],
        }

    rel_ids = [r["id"] for r in relations]

    # 关系类型汇总（去重合并权重）+ 每个 type 选一条代表 relations.id（最高权重行）
    type_weight: dict[str, int] = {}
    type_best_rel: dict[str, tuple[int, int]] = {}   # type -> (relation_id, weight)
    for r in relations:
        t = r["rel_type"]
        type_weight[t] = type_weight.get(t, 0) + r["weight"]
        if t not in type_best_rel or r["weight"] > type_best_rel[t][1]:
            type_best_rel[t] = (r["id"], r["weight"])
    types_summary = [
        {"type": t, "total_weight": w, "relation_id": type_best_rel[t][0]}
        for t, w in sorted(type_weight.items(), key=lambda x: -x[1])
    ]
    # 主关系 id（最高权重 type 的代表行）——供前端关系评论 / 关系类型纠错锚定
    primary_relation_id = types_summary[0]["relation_id"] if types_summary else None

    # 取所有 relation_evidence，JOIN rel_type
    placeholders = ",".join("?" * len(rel_ids))
    evidences = conn.execute(
        f"""
        SELECT re.chapter_id AS chapter, r.rel_type AS type, re.snippet
        FROM relation_evidence re
        JOIN relations r ON r.id = re.relation_id
        WHERE re.relation_id IN ({placeholders})
        ORDER BY re.chapter_id ASC
        """,
        rel_ids,
    ).fetchall()

    # 若证据为空，用 relations.first_chapter 填充一条时间线（无 snippet）
    if evidences:
        timeline = [
            {"chapter": e["chapter"], "type": e["type"], "snippet": e["snippet"]}
            for e in evidences
        ]
        chapters = [e["chapter"] for e in evidences]
        span = [min(chapters), max(chapters)]
    else:
        # fallback：用 first_chapter 拼时间线
        first_rows = conn.execute(
            f"""
            SELECT rel_type, first_chapter
            FROM relations
            WHERE id IN ({placeholders}) AND first_chapter IS NOT NULL
            ORDER BY first_chapter ASC
            """,
            rel_ids,
        ).fetchall()
        timeline = [
            {"chapter": fr["first_chapter"], "type": fr["rel_type"], "snippet": None}
            for fr in first_rows
        ]
        if timeline:
            fc_list = [t["chapter"] for t in timeline]
            span = [min(fc_list), max(fc_list)]
        else:
            span = None

    return {
        "summary": {
            "a_name": a_name,
            "b_name": b_name,
            "types": types_summary,
            "span": span,
            "primary_relation_id": primary_relation_id,
        },
        "timeline": timeline,
    }
