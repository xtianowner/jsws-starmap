"""人物画像 + 角色 Agent 系统提示词生成（Stage E）。

综合：台词语料(口吻) + 关系网(社交) + 参与事件(经历) → 性格分析 + system_prompt。
高价值人物用 reasoning(Claude) 深析。

    python -m jsws.pipeline.profile 夏新
    python -m jsws.pipeline.profile --top 6      # 为前 6 主角生成
"""
from __future__ import annotations

import argparse
import json
from datetime import datetime

from ai_model_client import ChatClient, Message

from jsws.store.db import connect

SYS = """你是人物分析与角色扮演设定师。基于给定人物的【真实台词】【关系网】【经历事件】，
输出该人物的性格画像与一份可直接驱动角色扮演 Agent 的系统提示词。只输出 JSON：
{
 "personality": "性格分析(150字内)",
 "traits": ["标签1","标签2","..."],
 "speech_style": "说话风格/口头禅/语气(从台词归纳)",
 "motivations": "核心动机/价值观",
 "arc_summary": "人物弧光(若可见)",
 "system_prompt": "第二人称写给该角色的扮演指令：你是谁、性格、说话风格、关系、立场，要求始终以该角色口吻中文回应，不出戏，不知道的就按角色性格合理反应"
}
要求：system_prompt 要能让模型'声音像这个人'，引用其真实口吻特征，不要泛泛而谈。"""


def gather(conn, name):
    e = conn.execute("SELECT * FROM entities WHERE canonical_name=?", (name,)).fetchone()
    if not e:
        return None
    eid = e["id"]
    dlg = [r["line"] for r in conn.execute(
        "SELECT line FROM dialogues WHERE entity_id=? LIMIT 40", (eid,)).fetchall()]
    rels = conn.execute(
        "SELECT d.canonical_name n, r.rel_type t, r.description desc FROM relations r "
        "JOIN entities d ON r.dst_id=d.id WHERE r.src_id=? ORDER BY r.weight DESC LIMIT 12", (eid,)
    ).fetchall()
    evs = conn.execute(
        "SELECT ev.title, ev.summary FROM events ev JOIN event_participants ep ON ep.event_id=ev.id "
        "WHERE ep.entity_id=? ORDER BY ev.seq LIMIT 15", (eid,)).fetchall()
    return e, dlg, rels, evs


def build_payload(e, dlg, rels, evs):
    rel_s = "；".join(f"{r['t']}:{r['n']}" for r in rels) or "（暂无）"
    ev_s = "；".join(r["title"] for r in evs) or "（暂无）"
    dlg_s = "\n".join(f"- {d}" for d in dlg[:30]) or "（暂无）"
    return (f"人物：{e['canonical_name']}（重要度 {e['importance']}）\n"
            f"关系网：{rel_s}\n经历事件：{ev_s}\n真实台词：\n{dlg_s}")


def gen(conn, client, name):
    g = gather(conn, name)
    if not g:
        print(f"  未找到 {name}")
        return
    e, dlg, rels, evs = g
    resp = client.chat([
        Message(role="system", content=SYS),
        Message(role="user", content=build_payload(e, dlg, rels, evs)),
    ], response_format={"type": "json_object"})
    try:
        d = json.loads(resp.content)
    except (json.JSONDecodeError, TypeError):
        print(f"  {name} 解析失败")
        return
    conn.execute(
        "INSERT INTO profiles(entity_id,personality,traits,speech_style,motivations,arc_summary,system_prompt,updated_at)"
        " VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(entity_id) DO UPDATE SET "
        "personality=excluded.personality,traits=excluded.traits,speech_style=excluded.speech_style,"
        "motivations=excluded.motivations,arc_summary=excluded.arc_summary,"
        "system_prompt=excluded.system_prompt,updated_at=excluded.updated_at",
        (e["id"], d.get("personality"), json.dumps(d.get("traits", []), ensure_ascii=False),
         d.get("speech_style"), d.get("motivations"), d.get("arc_summary"),
         d.get("system_prompt"), datetime.now().isoformat(timespec="seconds")))
    conn.commit()
    print(f"  ✓ {name}: {d.get('personality','')[:50]}")


def run(names=None, top=None):
    client = ChatClient(role="reasoning")
    conn = connect()
    if top:
        names = [r["canonical_name"] for r in conn.execute(
            "SELECT canonical_name FROM entities WHERE importance IN ('protagonist','major') "
            "ORDER BY speak_count DESC LIMIT ?", (top,)).fetchall()]
    for nm in names or []:
        gen(conn, client, nm)
    conn.close()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("names", nargs="*")
    ap.add_argument("--top", type=int, default=None)
    a = ap.parse_args()
    run(a.names or None, a.top)
