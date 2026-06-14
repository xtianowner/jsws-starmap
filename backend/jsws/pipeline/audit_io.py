"""审核分片导出 + 回收修正落库。配合 Claude 审核 workflow。

导出：python -m jsws.pipeline.audit_io export [--size 15]
      → backend/data/audit/in_NNN.json（每片 [{chapter,title,content,events:[{event_id,title,summary,type,participants}]}]）
应用：python -m jsws.pipeline.audit_io apply
      → 读 backend/data/audit/out_*.jsonl（每行一条修正）写回 DB
修正行格式：{event_id, issue, new_title?, new_summary?, add_participants:[名], remove_participants:[名]}
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from jsws.pipeline.resolve import load_alias_map
from jsws.store.db import connect

AUDIT_DIR = Path(__file__).resolve().parents[2] / "data" / "audit"


def export(size: int) -> None:
    conn = connect()
    chs = conn.execute("SELECT id,title,content FROM chapters ORDER BY id").fetchall()
    AUDIT_DIR.mkdir(parents=True, exist_ok=True)
    for f in AUDIT_DIR.glob("in_*.json"):
        f.unlink()
    n = 0
    for i in range(0, len(chs), size):
        batch = []
        for ch in chs[i:i + size]:
            evs = []
            for e in conn.execute(
                    "SELECT id,title,summary,type FROM events WHERE chapter_id=? ORDER BY id", (ch["id"],)):
                parts = [x["canonical_name"] for x in conn.execute(
                    "SELECT en.canonical_name FROM event_participants ep "
                    "JOIN entities en ON en.id=ep.entity_id WHERE ep.event_id=?", (e["id"],))]
                evs.append({"event_id": e["id"], "title": e["title"], "summary": e["summary"],
                            "type": e["type"], "participants": parts})
            batch.append({"chapter": ch["id"], "title": ch["title"],
                          "content": ch["content"], "events": evs})
        (AUDIT_DIR / f"in_{n:03d}.json").write_text(
            json.dumps(batch, ensure_ascii=False), encoding="utf-8")
        n += 1
    conn.close()
    print(f"导出 {len(chs)} 章 → {n} 片（每片≤{size}）于 {AUDIT_DIR}")


def apply() -> None:
    conn = connect()
    amap = load_alias_map(conn)
    fixed = parts_add = parts_del = 0
    for f in sorted(AUDIT_DIR.glob("out_*.jsonl")):
        for line in f.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line:
                continue
            try:
                d = json.loads(line)
                eid = int(d["event_id"])
            except Exception:  # noqa: BLE001
                continue
            with conn:
                if d.get("new_title"):
                    conn.execute("UPDATE events SET title=? WHERE id=?", (d["new_title"][:80], eid))
                    fixed += 1
                if d.get("new_summary"):
                    conn.execute("UPDATE events SET summary=? WHERE id=?", (d["new_summary"], eid))
                for nm in d.get("add_participants", []):
                    pid = amap.get(nm)
                    if pid:
                        conn.execute("INSERT OR IGNORE INTO event_participants(event_id,entity_id,role)"
                                     " VALUES (?,?, '参与')", (eid, pid)); parts_add += 1
                for nm in d.get("remove_participants", []):
                    pid = amap.get(nm)
                    if pid:
                        conn.execute("DELETE FROM event_participants WHERE event_id=? AND entity_id=?",
                                     (eid, pid)); parts_del += 1
    conn.close()
    print(f"应用修正：标题/摘要 {fixed}，参与者 +{parts_add}/-{parts_del}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["export", "apply"])
    ap.add_argument("--size", type=int, default=15)
    a = ap.parse_args()
    export(a.size) if a.cmd == "export" else apply()
