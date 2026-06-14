"""核心人物关系合成：解决"全是主角放射状"。

对核心人物两两找共现章节 → 抽同时提到两人的原文句子 → LLM 判定关系(带证据)。
只做核心(mention_count>=阈值)、共现>=阈值的对，避免边缘人物噪声。

    python -m jsws.pipeline.core_relations
"""
from __future__ import annotations

import itertools
import json
import re
from collections import defaultdict

from ai_model_client import ChatClient, Message

from jsws.store.db import connect

CORE_MENTION_MIN = 10
COOCCUR_MIN = 5
MAX_SNIPPETS = 8
MAX_CHAP_SCAN = 16

SYS = """给定中文电竞小说里【两个人物 A、B】和若干【同时提到两人的原文句子】，判定二者最主要的关系。
只输出 JSON：{"relation":"恋人|暧昧|朋友|队友|室友|同学|对手|敌对|亲属|师徒|上下级|其它|无",
"desc":"一句话说明(基于原文)","direction":"mutual|A2B|B2A"}
要求：关系尽量具体（优先 队友/室友/恋人/对手/亲属 等，少用"其它"）；确实看不出关系填"无"。"""


def _name_lists(conn):
    m = defaultdict(list)
    for r in conn.execute("SELECT entity_id,alias FROM aliases"):
        m[r["entity_id"]].append(r["alias"])
    return m


def _presence(conn):
    pres = defaultdict(set)
    for q in ("SELECT entity_id eid,chapter_id cid FROM mentions",
              "SELECT entity_id eid,chapter_id cid FROM dialogues",
              "SELECT ep.entity_id eid, ev.chapter_id cid FROM event_participants ep "
              "JOIN events ev ON ev.id=ep.event_id"):
        for r in conn.execute(q):
            pres[r["eid"]].add(r["cid"])
    return pres


def _snippets(conn, an, bn, chapters):
    out = []
    for cid in sorted(chapters)[:MAX_CHAP_SCAN]:
        row = conn.execute("SELECT content FROM chapters WHERE id=?", (cid,)).fetchone()
        if not row:
            continue
        for sent in re.split(r"[。！？!?\n]", row["content"]):
            if any(a in sent for a in an) and any(b in sent for b in bn):
                s = sent.strip()
                if 6 <= len(s) <= 120:
                    out.append(f"第{cid}章：{s}")
                    if len(out) >= MAX_SNIPPETS:
                        return out
    return out


def run():
    conn = connect()
    client = ChatClient(role="fast")
    core = [dict(r) for r in conn.execute(
        "SELECT id,canonical_name FROM entities WHERE importance IN ('protagonist','major') "
        "AND mention_count>=? ORDER BY mention_count DESC", (CORE_MENTION_MIN,))]
    names, pres = _name_lists(conn), _presence(conn)
    pairs = [(a, b, pres[a["id"]] & pres[b["id"]])
             for a, b in itertools.combinations(core, 2)
             if len(pres[a["id"]] & pres[b["id"]]) >= COOCCUR_MIN]
    print(f"核心 {len(core)} 人，候选关系对 {len(pairs)}")

    added = 0
    for a, b, sh in pairs:
        snip = _snippets(conn, names[a["id"]], names[b["id"]], sh)
        if len(snip) < 2:
            continue
        payload = (f"A={a['canonical_name']}  B={b['canonical_name']}\n共现原文：\n"
                   + "\n".join("- " + s for s in snip))
        try:
            resp = client.chat([Message(role="system", content=SYS),
                                Message(role="user", content=payload)],
                               response_format={"type": "json_object"})
            d = json.loads(resp.content)
        except Exception:  # noqa: BLE001
            continue
        rel = d.get("relation", "无")
        if rel in ("无", ""):
            continue
        src, dst = (a, b) if d.get("direction") != "B2A" else (b, a)
        with conn:
            conn.execute(
                "INSERT INTO relations(src_id,dst_id,rel_type,description,weight,first_chapter)"
                " VALUES (?,?,?,?,?,?) ON CONFLICT(src_id,dst_id,rel_type) DO UPDATE SET"
                " description=excluded.description, weight=MAX(relations.weight,excluded.weight)",
                (src["id"], dst["id"], rel, d.get("desc", ""), len(sh), min(sh)))
        added += 1
        print(f"  {a['canonical_name']}-[{rel}]-{b['canonical_name']}: {d.get('desc','')[:34]}")
    conn.close()
    print(f"合成核心关系 {added} 条")


if __name__ == "__main__":
    run()
