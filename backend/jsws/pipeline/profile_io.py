"""人物画像导出 + 回收。配合 Claude 画像 workflow（不走 DeepSeek）。

导出：python -m jsws.pipeline.profile_io export [--top 30]
      → data/profiles_in/char_<id>.json（每人 卷宗：简介/台词样例/关系/事件）
应用：python -m jsws.pipeline.profile_io apply
      → 读 data/profiles_in/out_<id>.json → 写 profiles 表
out 格式：{entity_id,personality,traits:[..],speech_style,motivations,arc_summary,system_prompt}
"""
from __future__ import annotations

import argparse
import json
from datetime import datetime
from pathlib import Path

from jsws.store.db import connect

PDIR = Path(__file__).resolve().parents[2] / "data" / "profiles_in"


def export(top: int) -> None:
    conn = connect()
    PDIR.mkdir(parents=True, exist_ok=True)
    for f in PDIR.glob("char_*.json"):
        f.unlink()
    rows = conn.execute(
        "SELECT id,canonical_name,importance,mention_count,speak_count,summary FROM entities "
        "WHERE importance IN ('protagonist','major') AND type='person' "
        "ORDER BY mention_count DESC LIMIT ?", (top,)).fetchall()
    roster = []
    for e in rows:
        eid = e["id"]
        dialogues = [r["line"] for r in conn.execute(
            "SELECT line FROM dialogues WHERE entity_id=? ORDER BY chapter_id LIMIT 70", (eid,))]
        relations = [{"type": r["rel_type"], "name": r["n"], "desc": r["description"], "w": r["weight"]}
                     for r in conn.execute(
                "SELECT r.rel_type, r.description, r.weight, "
                "COALESCE(d.canonical_name, s.canonical_name) n FROM relations r "
                "LEFT JOIN entities d ON r.dst_id=d.id AND r.src_id=? "
                "LEFT JOIN entities s ON r.src_id=s.id AND r.dst_id=? "
                "WHERE r.src_id=? OR r.dst_id=? ORDER BY r.weight DESC LIMIT 25",
                (eid, eid, eid, eid)) if r["n"]]
        events = [{"chapter": r["chapter_id"], "title": r["title"], "summary": r["summary"]}
                  for r in conn.execute(
                "SELECT ev.chapter_id, ev.title, ev.summary FROM events ev "
                "JOIN event_participants ep ON ep.event_id=ev.id WHERE ep.entity_id=? "
                "ORDER BY ev.seq LIMIT 35", (eid,))]
        (PDIR / f"char_{eid}.json").write_text(json.dumps({
            "id": eid, "name": e["canonical_name"], "importance": e["importance"],
            "mention": e["mention_count"], "speak": e["speak_count"], "summary": e["summary"],
            "dialogues": dialogues, "relations": relations, "events": events,
        }, ensure_ascii=False), encoding="utf-8")
        roster.append(eid)
    (PDIR / "roster.json").write_text(json.dumps(roster), encoding="utf-8")
    conn.close()
    print(f"导出 {len(rows)} 人卷宗 → {PDIR}")


def apply() -> None:
    conn = connect()
    n = 0
    for f in PDIR.glob("out_*.json"):
        try:
            d = json.loads(f.read_text(encoding="utf-8"))
            eid = int(d["entity_id"])
        except Exception:  # noqa: BLE001
            continue
        conn.execute(
            "INSERT INTO profiles(entity_id,personality,traits,speech_style,motivations,arc_summary,system_prompt,updated_at)"
            " VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(entity_id) DO UPDATE SET "
            "personality=excluded.personality,traits=excluded.traits,speech_style=excluded.speech_style,"
            "motivations=excluded.motivations,arc_summary=excluded.arc_summary,"
            "system_prompt=excluded.system_prompt,updated_at=excluded.updated_at",
            (eid, d.get("personality"), json.dumps(d.get("traits", []), ensure_ascii=False),
             d.get("speech_style"), d.get("motivations"), d.get("arc_summary"),
             d.get("system_prompt"), datetime.now().isoformat(timespec="seconds")))
        n += 1
    conn.commit()
    conn.close()
    print(f"应用画像 {n} 人")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["export", "apply"])
    ap.add_argument("--top", type=int, default=30)
    a = ap.parse_args()
    export(a.top) if a.cmd == "export" else apply()
