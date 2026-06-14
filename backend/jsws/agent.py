"""角色 Agent —— 让小说人物以本人口吻对话（契约第 4 节）。

入口：chat(entity_id, message, history=None) -> str

接地策略（全部 DB 直读，不依赖 retrieval；retrieval 仅作可选增强）：
  1. 人设：profiles.system_prompt（无则用 entities.summary / 抽样 dialogues 兜底拼一个）
  2. 口吻 few-shot：该角色 dialogues 抽样 6~10 条
  3. 关系摘要：relations + entities 读出与谁是什么关系
  4. 语义片段：函数内 try import jsws.retrieval 调 hybrid（失败/无向量库则静默跳过）
最终组 messages 交给 role='fast'(DeepSeek) 生成中文回复，始终保持角色口吻。
"""
from __future__ import annotations

import json
import random
from typing import Optional


# ----------------------------------------------------------------------------
# 接地：从 DB 直读
# ----------------------------------------------------------------------------
def _load_grounding(entity_id: int) -> dict:
    """从 DB 读取角色名、人设、台词样本、关系摘要。返回结构化 dict。"""
    from jsws.store import db

    out: dict = {
        "name": "",
        "type": "",
        "summary": "",
        "system_prompt": "",
        "personality": "",
        "speech_style": "",
        "traits": [],
        "motivations": "",
        "arc_summary": "",
        "dialogues": [],   # list[str]
        "relations": [],   # list[dict]: {name, rel_type, description}
    }

    conn = db.connect()
    try:
        c = conn.cursor()

        # --- 实体基本信息 ---
        ent = c.execute(
            "SELECT id, canonical_name, type, summary FROM entities WHERE id=?",
            (entity_id,),
        ).fetchone()
        if ent is None:
            raise ValueError(f"entity_id={entity_id} 不存在")
        out["name"] = ent["canonical_name"]
        out["type"] = ent["type"] or "person"
        out["summary"] = ent["summary"] or ""

        # --- 画像 / 系统提示词 ---
        prof = c.execute(
            "SELECT personality, traits, speech_style, motivations, "
            "arc_summary, system_prompt FROM profiles WHERE entity_id=?",
            (entity_id,),
        ).fetchone()
        if prof is not None:
            out["system_prompt"] = (prof["system_prompt"] or "").strip()
            out["personality"] = (prof["personality"] or "").strip()
            out["speech_style"] = (prof["speech_style"] or "").strip()
            out["motivations"] = (prof["motivations"] or "").strip()
            out["arc_summary"] = (prof["arc_summary"] or "").strip()
            raw_traits = prof["traits"]
            if raw_traits:
                try:
                    parsed = json.loads(raw_traits)
                    if isinstance(parsed, list):
                        out["traits"] = [str(t) for t in parsed]
                    else:
                        out["traits"] = [str(parsed)]
                except (ValueError, TypeError):
                    out["traits"] = [s.strip() for s in str(raw_traits).split(",") if s.strip()]

        # --- 台词样本：随机抽 6~10 条做口吻 few-shot ---
        rows = c.execute(
            "SELECT line FROM dialogues WHERE entity_id=? AND line IS NOT NULL "
            "AND length(trim(line)) > 1",
            (entity_id,),
        ).fetchall()
        lines = [r["line"].strip() for r in rows if r["line"] and r["line"].strip()]
        # 去重保序
        seen: set[str] = set()
        uniq: list[str] = []
        for ln in lines:
            if ln not in seen:
                seen.add(ln)
                uniq.append(ln)
        if uniq:
            # 抽样 6~10 条（不足则全取）
            n = min(max(6, min(10, len(uniq))), len(uniq))
            out["dialogues"] = random.sample(uniq, n)

        # --- 关系摘要：src 或 dst 命中本角色，按 weight 降序取前 12 ---
        rel_rows = c.execute(
            """
            SELECT e.canonical_name AS other_name, r.rel_type, r.description, r.weight
            FROM relations r
            JOIN entities e ON e.id = r.dst_id
            WHERE r.src_id = ?
            UNION ALL
            SELECT e.canonical_name AS other_name, r.rel_type, r.description, r.weight
            FROM relations r
            JOIN entities e ON e.id = r.src_id
            WHERE r.dst_id = ?
            ORDER BY weight DESC
            LIMIT 12
            """,
            (entity_id, entity_id),
        ).fetchall()
        out["relations"] = [
            {
                "name": r["other_name"],
                "rel_type": r["rel_type"] or "其它",
                "description": (r["description"] or "").strip(),
            }
            for r in rel_rows
            if r["other_name"]
        ]
    finally:
        conn.close()

    return out


# ----------------------------------------------------------------------------
# 可选增强：语义片段（向量库不可用时静默降级）
# ----------------------------------------------------------------------------
def _semantic_snippets(entity_id: int, query: str, k: int = 4) -> list[str]:
    """函数内 try import jsws.retrieval 取语义片段；任何失败都返回 []，绝不报错。"""
    try:
        from jsws import retrieval  # 局部 import，避免与同批 agent 产出竞争
    except Exception:
        return []

    snippets: list[str] = []
    try:
        fused = retrieval.hybrid(entity_id, query=query, k=k)
        if isinstance(fused, dict):
            # 契约：hybrid = dossier + semantic 融合，semantic 元素形如 {chapter,text,score}
            sem = fused.get("semantic") or fused.get("snippets") or []
            for item in sem:
                if isinstance(item, dict):
                    txt = item.get("text") or item.get("snippet") or ""
                else:
                    txt = str(item)
                txt = txt.strip()
                if txt:
                    snippets.append(txt)
    except Exception:
        # 无向量库 / 检索内部异常 → 仅用结构化接地
        return []

    # 截断，避免 system 过长
    return [s[:300] for s in snippets[:k]]


# ----------------------------------------------------------------------------
# 组装 system prompt
# ----------------------------------------------------------------------------
def _build_system_prompt(g: dict, snippets: list[str]) -> str:
    name = g["name"]
    parts: list[str] = []

    # 1) 人设主体：优先 profiles.system_prompt，否则用 summary / 画像兜底拼
    base = g.get("system_prompt", "")
    if base:
        parts.append(base)
    else:
        seed = g.get("summary") or g.get("personality") or ""
        if not seed and g.get("dialogues"):
            seed = "（从其台词推断其性格与说话方式）"
        parts.append(
            f"你是小说《全职无双》中的角色「{name}」。"
            f"{seed}"
            f"现在请始终以{name}的第一人称口吻、用中文回应，保持角色一致、绝不出戏。"
            f"不知道的内容就按你的性格与处境合理反应，不要承认自己是AI或模型。"
        )

    # 2) 性格 / 说话风格补充（即便有 system_prompt 也补一层细节，增强一致性）
    detail: list[str] = []
    if g.get("personality"):
        detail.append(f"【性格】{g['personality']}")
    if g.get("speech_style"):
        detail.append(f"【说话风格】{g['speech_style']}")
    if g.get("traits"):
        detail.append("【标签】" + "、".join(g["traits"]))
    if g.get("motivations"):
        detail.append(f"【动机】{g['motivations']}")
    if detail:
        parts.append("\n".join(detail))

    # 3) 关系摘要
    if g.get("relations"):
        rel_lines = []
        for r in g["relations"][:10]:
            desc = f"（{r['description']}）" if r["description"] else ""
            rel_lines.append(f"- 与「{r['name']}」是{r['rel_type']}{desc}")
        parts.append("【你认识的人/关系】\n" + "\n".join(rel_lines))

    # 4) 口吻 few-shot：用真实台词锚定语气
    if g.get("dialogues"):
        dlg_lines = "\n".join(f"- {d}" for d in g["dialogues"])
        parts.append(
            f"【你过往的真实台词（模仿这种语气、用词、节奏，但不要照抄）】\n{dlg_lines}"
        )

    # 5) 语义片段（可选增强）
    if snippets:
        snip = "\n".join(f"- {s}" for s in snippets)
        parts.append(f"【相关原著情节片段（仅作背景参考，可据此回应）】\n{snip}")

    # 6) 收尾约束
    parts.append(
        f"严格要求：只输出{name}本人会说的话，自然口语，不要旁白、不要括号动作说明、"
        f"不要分点列举、不要复述以上设定。回复保持简洁，符合人物语气。"
    )

    return "\n\n".join(p for p in parts if p)


# ----------------------------------------------------------------------------
# 对外入口
# ----------------------------------------------------------------------------
def chat(entity_id: int, message: str, history: Optional[list[dict]] = None) -> str:
    """以指定角色口吻回应 message。

    Args:
        entity_id: 实体 id（如夏新=1）。
        message: 用户当前这句话。
        history: 多轮历史 [{"role":"user"/"assistant","content":str}, ...]，可空。

    Returns:
        角色口吻的中文回复字符串。
    """
    g = _load_grounding(entity_id)

    # 可选语义增强（向量库不可用则为 []）
    snippets = _semantic_snippets(entity_id, message, k=4)

    system_prompt = _build_system_prompt(g, snippets)

    # 组 messages：system + history + 当前 user
    from ai_model_client import ChatClient, Message

    messages: list[Message] = [Message(role="system", content=system_prompt)]
    if history:
        for h in history:
            role = h.get("role")
            content = h.get("content", "")
            if role in ("user", "assistant") and content:
                messages.append(Message(role=role, content=content))
    messages.append(Message(role="user", content=message))

    # role='fast' → DeepSeek（models.yaml 配置，代码不 hardcode 模型 id）
    client = ChatClient("fast")
    resp = client.chat(messages)
    reply = (resp.content or "").strip()

    if not reply:
        # 极端兜底：不抛错，给一句符合角色基调的占位
        reply = "……（沉默）"
    return reply


__all__ = ["chat"]
