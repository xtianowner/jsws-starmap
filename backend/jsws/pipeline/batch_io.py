"""分片导出未抽取章节 + 回收 jsonl 落库。配合 Claude workflow 抽取。

导出：python -m jsws.pipeline.batch_io export [--size 15]
      → backend/data/batches/in_000.json ...（每片 [{id,title,content}]）
落库：python -m jsws.pipeline.batch_io persist
      → 读 backend/data/batches/out_*.jsonl（每行 {id,entities,events,relations}）写入 DB
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from jsws.pipeline.extract_grounded import _persist
from jsws.pipeline.resolve import known_cast, load_alias_map
from jsws.store.db import connect

BATCH_DIR = Path(__file__).resolve().parents[2] / "data" / "batches"


def export(size: int) -> None:
    conn = connect()
    rows = conn.execute(
        "SELECT id,title,content FROM chapters WHERE extracted=0 ORDER BY id").fetchall()
    BATCH_DIR.mkdir(parents=True, exist_ok=True)
    for f in BATCH_DIR.glob("in_*.json"):
        f.unlink()
    n = 0
    for i in range(0, len(rows), size):
        batch = [{"id": r["id"], "title": r["title"], "content": r["content"][:5500]}
                 for r in rows[i:i + size]]
        (BATCH_DIR / f"in_{n:03d}.json").write_text(
            json.dumps(batch, ensure_ascii=False), encoding="utf-8")
        n += 1
    # 同时导出已知人物表字符串，供 agent 接地
    cast = known_cast(conn)
    cast_str = "，".join(c["name"] + (f"(别名:{'/'.join(c['aliases'])})" if c["aliases"] else "")
                        for c in cast)
    (BATCH_DIR / "cast.txt").write_text(cast_str, encoding="utf-8")
    conn.close()
    print(f"导出 {len(rows)} 章 → {n} 片（每片≤{size}）于 {BATCH_DIR}")


def persist() -> None:
    conn = connect()
    amap = load_alias_map(conn)
    files = sorted(BATCH_DIR.glob("out_*.jsonl"))
    ch_done, ok = 0, 0
    for f in files:
        for line in f.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line:
                continue
            ch_done += 1
            try:
                d = json.loads(line)
                cid = int(d["id"])
                with conn:
                    _persist(conn, amap, {"id": cid}, d)
                ok += 1
            except Exception as e:  # noqa: BLE001
                print(f"  ! 落库失败 in {f.name}: {e}")
    conn.close()
    print(f"落库完成：{ok}/{ch_done} 章")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["export", "persist"])
    ap.add_argument("--size", type=int, default=15)
    a = ap.parse_args()
    export(a.size) if a.cmd == "export" else persist()
