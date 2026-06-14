"""归谱：把 cast_discovery 的噪声候选，用一次性 LLM 归并成干净规范人物表。

只对 top-N 高频候选做（~150 个，3 次调用），不是 2328 章逐章——成本几分钱。
LLM 负责：合并别名碎片（夏新/夏新不知/夏新知→夏新）、剔除非人名（或者/淡淡/也就是）、
分类(person/place/org)、判重要度(protagonist/major/minor)。

    python -m jsws.pipeline.canonicalize_cast --top 150
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from ai_model_client import ChatClient, Message

from jsws.store.db import connect, init_db

ART = Path(__file__).resolve().parents[2].parent / "00TEM" / "AgentBus" / "artifacts"

SYS = """你在为一部中文电竞小说清洗"人物表候选"。候选来自对话归属的正则扫描，含噪声碎片。
给定 [候选名, 出现次数, 台词样例] 列表，对【每一个】候选给出一个决策，只输出 JSON：
{"items": [
  {"name": "原候选名(原文照抄)",
   "decision": "keep | alias_of | drop",
   "canonical": "当 decision=alias_of 时，指向的规范名(必须是另一个 keep 的候选)",
   "type": "person|place|org",
   "importance": "protagonist|major|minor"}
]}
铁律（防止把不同的人合并）：
- keep：这是一个独立实体（独立人名/地点/组织）。绝大多数真实人名都应 keep。
- alias_of：【仅当】该候选明显是另一候选的口语碎片或同一人的别称时（如"夏新心""夏新想"→"夏新"，
  即 候选 = 某规范名 + 说话动词/语气碎片）。**绝对不要**把两个不同的人名互相 alias（"宋倩""朱水水"是不同的人，各自 keep）。不确定就 keep，不要 alias。
- drop：明显非实体（连词/副词/代词/动词/句子碎片，如"或者""淡淡""也就是""谁知""盯着夏新"）。
- importance：参考出现次数，极高=protagonist，高=major，其余 minor。"""


def _call(client, batch):
    payload = "\n".join(f"{c['name']}\t{c['speak_count']}\t{(c['samples'][0] if c['samples'] else '')[:30]}"
                        for c in batch)
    resp = client.chat([
        Message(role="system", content=SYS),
        Message(role="user", content=payload),
    ], response_format={"type": "json_object"})
    try:
        return json.loads(resp.content).get("items", [])
    except (json.JSONDecodeError, TypeError):
        return []


def run(top: int) -> None:
    init_db()
    cand = json.loads((ART / "cast_candidates.json").read_text(encoding="utf-8"))[:top]
    count_map = {c["name"]: c["speak_count"] for c in cand}
    client = ChatClient(role="fast")

    items = []
    for i in range(0, len(cand), 60):
        items.extend(_call(client, cand[i:i + 60]))

    # 两阶段：先建所有 keep 实体，再挂 alias_of（绝不合并不同人名）
    keeps = {it["name"]: it for it in items if it.get("decision") == "keep" and it.get("name")}
    conn = connect()
    with conn:
        for name, it in keeps.items():
            conn.execute(
                "INSERT INTO entities(canonical_name,type,importance,speak_count) VALUES (?,?,?,?)"
                " ON CONFLICT(canonical_name) DO UPDATE SET speak_count=speak_count+excluded.speak_count",
                (name, it.get("type", "person"), it.get("importance", "minor"), count_map.get(name, 0)))
            eid = conn.execute("SELECT id FROM entities WHERE canonical_name=?", (name,)).fetchone()["id"]
            conn.execute("INSERT OR IGNORE INTO aliases(entity_id,alias,source) VALUES (?,?, 'canonical')",
                         (eid, name))
        for it in items:
            if it.get("decision") != "alias_of":
                continue
            target = (it.get("canonical") or "").strip()
            alias = (it.get("name") or "").strip()
            if not alias or target not in keeps:   # 目标必须是 keep 的实体，否则忽略(不乱挂)
                continue
            row = conn.execute("SELECT id FROM entities WHERE canonical_name=?", (target,)).fetchone()
            if not row:
                continue
            conn.execute("INSERT OR IGNORE INTO aliases(entity_id,alias,source) VALUES (?,?, 'speech')",
                         (row["id"], alias))
            conn.execute("UPDATE entities SET speak_count=speak_count+? WHERE id=?",
                         (count_map.get(alias, 0), row["id"]))
    n = conn.execute("SELECT COUNT(*) FROM entities").fetchone()[0]
    print(f"规范实体: {n}\n")
    for r in conn.execute(
            "SELECT canonical_name,type,importance,speak_count FROM entities "
            "ORDER BY speak_count DESC LIMIT 30"):
        al = [a["alias"] for a in conn.execute(
            "SELECT alias FROM aliases WHERE entity_id=(SELECT id FROM entities WHERE canonical_name=?)",
            (r["canonical_name"],)).fetchall()]
        extra = [a for a in al if a != r["canonical_name"]][:4]
        print(f"  {r['speak_count']:>5} [{r['importance'][:4]:<4}] {r['canonical_name']:<6} "
              f"{'别名:'+'/'.join(extra) if extra else ''}")
    conn.close()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--top", type=int, default=150)
    run(ap.parse_args().top)
