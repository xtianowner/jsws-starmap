"""抽取校验 pass：用原文 ground-truth 剔除 LLM 瞎猜的归属。

规则（保守）：
- event_participants：参与者的名/别名若【完全不在】该事件所在章原文 → 删除该参与链接。
- relations：两端实体若在【全书任何章节都未同章出现】(按名/别名) → 删除该关系(及证据)。
仅基于"名字是否在原文出现"——能抓住"给未指名角色乱安名"这类错(如忆莎不在第3章)。
注：指代(他/她/昵称)可能漏杀，故只删"完全无出现"的强信号错误。

    python -m jsws.pipeline.verify_extraction          # 试运行(只统计)
    python -m jsws.pipeline.verify_extraction --apply  # 实际删除
"""
from __future__ import annotations

import argparse
from collections import defaultdict

from jsws.store.db import connect


def run(apply: bool) -> None:
    conn = connect()
    chapters = {r["id"]: r["content"] for r in conn.execute("SELECT id,content FROM chapters")}
    names = defaultdict(set)
    for r in conn.execute("SELECT entity_id,alias FROM aliases"):
        names[r["entity_id"]].add(r["alias"])
    for r in conn.execute("SELECT id,canonical_name FROM entities"):
        names[r["id"]].add(r["canonical_name"])

    def appears(eid, cid):
        c = chapters.get(cid, "")
        return any(n and n in c for n in names.get(eid, ()))

    # 1) event_participants：参与者不在该章原文
    bad_ep = []
    for r in conn.execute(
            "SELECT ep.event_id, ep.entity_id, e.chapter_id FROM event_participants ep "
            "JOIN events e ON e.id=ep.event_id"):
        if not appears(r["entity_id"], r["chapter_id"]):
            bad_ep.append((r["event_id"], r["entity_id"]))

    # 2) relations：两端全书从不同章出现 → 名字层面零共现
    rels = list(conn.execute("SELECT id,src_id,dst_id FROM relations"))
    rel_ents = {x for r in rels for x in (r["src_id"], r["dst_id"])}
    presence = {eid: set() for eid in rel_ents}
    for cid, content in chapters.items():
        for eid in rel_ents:
            if any(n and n in content for n in names.get(eid, ())):
                presence[eid].add(cid)
    bad_rel = [r["id"] for r in rels if not (presence[r["src_id"]] & presence[r["dst_id"]])]

    tot_ep = conn.execute("SELECT COUNT(*) FROM event_participants").fetchone()[0]
    tot_rel = len(rels)
    print(f"event_participants 存疑 {len(bad_ep)}/{tot_ep}  ({len(bad_ep)*100//max(tot_ep,1)}%)")
    print(f"relations 存疑(零共现) {len(bad_rel)}/{tot_rel}  ({len(bad_rel)*100//max(tot_rel,1)}%)")

    if apply:
        with conn:
            for ev, en in bad_ep:
                conn.execute("DELETE FROM event_participants WHERE event_id=? AND entity_id=?", (ev, en))
            for rid in bad_rel:
                conn.execute("DELETE FROM relation_evidence WHERE relation_id=?", (rid,))
                conn.execute("DELETE FROM relations WHERE id=?", (rid,))
        print(f"已删除：参与链接 {len(bad_ep)}，关系 {len(bad_rel)}")
    else:
        print("（试运行，未删除。加 --apply 实际清理）")
    conn.close()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply", action="store_true")
    run(ap.parse_args().apply)
