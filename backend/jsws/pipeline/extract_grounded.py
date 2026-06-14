"""按谱抽取（Stage C）：逐章抽取，带已知规范人物表上下文。并发加速。

并发模型：线程池并发跑 LLM 调用(网络瓶颈)，完成的结果在主线程串行落库
(amap/DB 只在主线程改 → 无锁、无竞争)。断点续跑(chapters.extracted)。

    python -m jsws.pipeline.extract_grounded --range 1-100
    python -m jsws.pipeline.extract_grounded --workers 16     # 全部未抽，16 并发
"""
from __future__ import annotations

import argparse
import json
from concurrent.futures import ThreadPoolExecutor, as_completed

from ai_model_client import ChatClient, Message

from jsws.pipeline.resolve import known_cast, load_alias_map
from jsws.store.db import connect

SYS = """你是中文小说信息抽取引擎。给定一章正文与"已知人物表"，抽取信息，只输出 JSON：
{
 "entities":[{"name":"规范名","type":"person|place|org|item|concept"}],
 "events":[{"title":"短标题","summary":"一句话","type":"比赛|冲突|情感|转折|日常","importance":"high|minor","participants":["人名"]}],
 "relations":[{"src":"人名","dst":"人名","type":"队友|敌对|恋人|亲属|师徒|朋友|对手|隶属|其它","desc":"证据(原文依据一句话)"}]
}
铁律：
- 已知人物表里出现过的人，必须用其"规范名"，不要用别名或新造名。
- entities 列出本章登场的所有有信息量实体；relations 的 src/dst 必须在 entities 中。
- 只抽有信息量的，宁缺毋滥；relations 尽量给具体 type，不要全填"其它"。"""


def _llm(client, cast_str, ch):
    """仅做 LLM 调用 + 解析（线程安全，可并发）。"""
    resp = client.chat([
        Message(role="system", content=SYS),
        Message(role="user", content=f"已知人物表：{cast_str}\n\n第{ch['id']}章 {ch['title']}\n\n{ch['content'][:5500]}"),
    ], response_format={"type": "json_object"})
    try:
        return json.loads(resp.content)
    except (json.JSONDecodeError, TypeError):
        return None


def _resolve_or_create(conn, amap, name, type_, chap):
    eid = amap.get(name)
    if eid:
        return eid
    conn.execute(
        "INSERT OR IGNORE INTO entities(canonical_name,type,importance,first_chapter) VALUES (?,?,?,?)",
        (name, type_ or "person", "minor", chap))
    eid = conn.execute("SELECT id FROM entities WHERE canonical_name=?", (name,)).fetchone()["id"]
    conn.execute("INSERT OR IGNORE INTO aliases(entity_id,alias,source) VALUES (?,?, 'llm')", (eid, name))
    amap[name] = eid
    return eid


def _persist(conn, amap, ch, data):
    """落库（仅主线程调用，串行，无需锁）。"""
    present = {}
    for e in data.get("entities", []):
        nm = (e.get("name") or "").strip()
        if not nm:
            continue
        eid = _resolve_or_create(conn, amap, nm, e.get("type"), ch["id"])
        present[nm] = eid
        conn.execute("INSERT INTO mentions(entity_id,chapter_id,snippet) VALUES (?,?,?)", (eid, ch["id"], ""))
        conn.execute("UPDATE entities SET mention_count=mention_count+1, last_chapter=? WHERE id=?",
                     (ch["id"], eid))

    for ev in data.get("events", []):
        cur = conn.execute(
            "INSERT INTO events(chapter_id,seq,title,summary,type,importance) VALUES (?,?,?,?,?,?)",
            (ch["id"], ch["id"], ev.get("title", "")[:60], ev.get("summary", ""),
             ev.get("type"), ev.get("importance", "minor")))
        evid = cur.lastrowid
        for p in ev.get("participants", []):
            pid = present.get(p) or amap.get(p)
            if pid:
                conn.execute("INSERT OR IGNORE INTO event_participants(event_id,entity_id,role)"
                             " VALUES (?,?, '参与')", (evid, pid))

    for r in data.get("relations", []):
        s = present.get(r.get("src")) or amap.get(r.get("src"))
        d = present.get(r.get("dst")) or amap.get(r.get("dst"))
        if not s or not d or s == d:
            continue
        rt = r.get("type", "其它")
        conn.execute(
            "INSERT INTO relations(src_id,dst_id,rel_type,description,weight,first_chapter)"
            " VALUES (?,?,?,?,1,?) ON CONFLICT(src_id,dst_id,rel_type) DO UPDATE SET weight=weight+1",
            (s, d, rt, r.get("desc", ""), ch["id"]))
        rid = conn.execute("SELECT id FROM relations WHERE src_id=? AND dst_id=? AND rel_type=?",
                           (s, d, rt)).fetchone()["id"]
        if r.get("desc"):
            conn.execute("INSERT INTO relation_evidence(relation_id,chapter_id,snippet) VALUES (?,?,?)",
                         (rid, ch["id"], r["desc"]))

    conn.execute("UPDATE chapters SET extracted=1 WHERE id=?", (ch["id"],))


def run(rng: str | None, workers: int = 12) -> None:
    client = ChatClient(role="fast")
    conn = connect()
    cast = known_cast(conn)
    cast_str = "，".join(c["name"] + (f"(别名:{'/'.join(c['aliases'])})" if c["aliases"] else "")
                        for c in cast)
    amap = load_alias_map(conn)

    q = "SELECT * FROM chapters WHERE extracted=0"
    if rng:
        a, b = rng.split("-")
        q += f" AND id BETWEEN {int(a)} AND {int(b)}"
    q += " ORDER BY id"
    rows = conn.execute(q).fetchall()
    total = len(rows)
    print(f"按谱抽取 {total} 章，已知人物 {len(cast)}，并发 {workers}")

    done = 0
    with ThreadPoolExecutor(max_workers=workers) as ex:
        futs = {ex.submit(_llm, client, cast_str, ch): ch for ch in rows}
        for fut in as_completed(futs):
            ch = futs[fut]
            try:
                data = fut.result()
                if data:
                    with conn:
                        _persist(conn, amap, ch, data)
            except Exception as e:  # noqa: BLE001  单章失败不阻断
                print(f"  ! 第{ch['id']}章 {e}")
            done += 1
            if done % 25 == 0:
                print(f"  {done}/{total}")
    conn.close()
    print("本轮完成")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--range", default=None)
    ap.add_argument("--workers", type=int, default=12)
    run(ap.parse_args().range, ap.parse_args().workers)
