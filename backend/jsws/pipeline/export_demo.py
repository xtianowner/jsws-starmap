"""导出核心人物子图为静态 JSON，供多模板 demo 使用。

    python -m jsws.pipeline.export_demo
→ ../demos/demo_data.json  {nodes:[...], links:[...]}
只含核心人物(mention_count>=阈值) + 两端都是核心的关系(每对取最佳)。
"""
from __future__ import annotations

import json
from pathlib import Path

from jsws.store.db import connect

OUT = Path(__file__).resolve().parents[3] / "demos" / "demo_data.json"
CORE_MIN = 10
PRIORITY = {"恋人": 9, "情敌": 8, "亲属": 8, "对手": 7, "敌对": 7, "室友": 6,
            "队友": 6, "师徒": 6, "暧昧": 5, "朋友": 4, "同学": 3, "上下级": 3, "其它": 1}


def run():
    conn = connect()
    core = [dict(r) for r in conn.execute(
        "SELECT id,canonical_name,type,importance,speak_count,mention_count FROM entities "
        "WHERE importance IN ('protagonist','major') AND mention_count>=? ", (CORE_MIN,))]
    ids = {c["id"] for c in core}
    nodes = [{"id": c["id"], "name": c["canonical_name"], "type": c["type"],
              "importance": c["importance"], "value": c["speak_count"],
              "mentions": c["mention_count"]} for c in core]

    # 两端都在核心的关系，按 (min,max) 去重取最佳
    best = {}
    for r in conn.execute("SELECT src_id,dst_id,rel_type,description,weight FROM relations"):
        if r["src_id"] not in ids or r["dst_id"] not in ids or r["src_id"] == r["dst_id"]:
            continue
        key = tuple(sorted((r["src_id"], r["dst_id"])))
        score = PRIORITY.get(r["rel_type"], 1) * 1000 + (r["weight"] or 1)
        if key not in best or score > best[key][0]:
            best[key] = (score, {"source": r["src_id"], "target": r["dst_id"],
                                 "type": r["rel_type"], "desc": r["description"] or "",
                                 "weight": r["weight"] or 1})
    links = [v[1] for v in best.values()]
    conn.close()

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"nodes": nodes, "links": links}, ensure_ascii=False, indent=2),
                   encoding="utf-8")
    print(f"导出 {len(nodes)} 节点 / {len(links)} 关系 → {OUT}")


if __name__ == "__main__":
    run()
