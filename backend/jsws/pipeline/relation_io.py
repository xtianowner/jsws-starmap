"""'其它'关系细化导出/应用。配合 Claude workflow 按证据重判关系类型。

导出：python -m jsws.pipeline.relation_io export [--size 55]
      → data/rel_in/in_<n>.json（每片 [{id,a,b,desc}]）
应用：python -m jsws.pipeline.relation_io apply
      → 读 data/rel_in/out_*.jsonl（每行 {id,type}）→ UPDATE relations.rel_type
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from jsws.store.db import connect

RDIR = Path(__file__).resolve().parents[2] / "data" / "rel_in"
VALID = {"恋人", "暧昧", "情敌", "亲属", "室友", "队友", "朋友", "同学",
         "对手", "敌对", "师徒", "上下级", "隶属", "其它"}


def export(size: int) -> None:
    conn = connect()
    rows = conn.execute(
        "SELECT r.id, s.canonical_name a, d.canonical_name b, r.description "
        "FROM relations r JOIN entities s ON r.src_id=s.id JOIN entities d ON r.dst_id=d.id "
        "WHERE r.rel_type='其它' AND r.description IS NOT NULL AND r.description!='' ORDER BY r.id"
    ).fetchall()
    RDIR.mkdir(parents=True, exist_ok=True)
    for f in RDIR.glob("in_*.json"):
        f.unlink()
    n = 0
    for i in range(0, len(rows), size):
        batch = [{"id": r["id"], "a": r["a"], "b": r["b"], "desc": r["description"]}
                 for r in rows[i:i + size]]
        (RDIR / f"in_{n:03d}.json").write_text(json.dumps(batch, ensure_ascii=False), encoding="utf-8")
        n += 1
    conn.close()
    print(f"导出 {len(rows)} 条其它关系 → {n} 片")


def apply() -> None:
    conn = connect()
    n = 0
    for f in sorted(RDIR.glob("out_*.jsonl")):
        for line in f.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line:
                continue
            try:
                d = json.loads(line)
                rid, t = int(d["id"]), d["type"]
            except Exception:  # noqa: BLE001
                continue
            if t not in VALID or t == "其它":
                continue
            row = conn.execute("SELECT src_id,dst_id,weight FROM relations WHERE id=?", (rid,)).fetchone()
            if not row:
                continue
            dup = conn.execute(
                "SELECT id FROM relations WHERE src_id=? AND dst_id=? AND rel_type=? AND id!=?",
                (row["src_id"], row["dst_id"], t, rid)).fetchone()
            with conn:
                if dup:  # 同对已有该类型 → 合并：权重并入、证据迁移、删冗余
                    conn.execute("UPDATE relations SET weight=weight+? WHERE id=?", (row["weight"], dup["id"]))
                    conn.execute("UPDATE relation_evidence SET relation_id=? WHERE relation_id=?", (dup["id"], rid))
                    conn.execute("DELETE FROM relations WHERE id=?", (rid,))
                else:
                    conn.execute("UPDATE relations SET rel_type=? WHERE id=?", (t, rid))
            n += 1
    conn.commit()
    conn.close()
    print(f"细化关系 {n} 条")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["export", "apply"])
    ap.add_argument("--size", type=int, default=55)
    a = ap.parse_args()
    export(a.size) if a.cmd == "export" else apply()
