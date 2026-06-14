"""世界问答 RAG —— 任意《绝世无双》问题 → 语义检索 + LLM 答 + 原文引用。

POST /api/ask  body:{question, k?=6}
返回 {answer, citations:[{chapter,text}]}
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from jsws.api.security import get_optional_user, rate_limit

router = APIRouter(prefix="/api")


class AskRequest(BaseModel):
    question: str = Field(..., min_length=1, description="关于《绝世无双》的问题")
    k: int = Field(6, ge=1, le=20, description="检索段落数量")


class Citation(BaseModel):
    chapter: str | int | None
    text: str


class AskResponse(BaseModel):
    answer: str
    citations: list[Citation]


def _best_window(content: str, a: str, b: str | None, w: int = 220) -> str:
    """从章节正文里取一段窗口：若有两个名字，找它们靠得最近的一处。"""
    if b:
        start = 0
        while True:
            i = content.find(a, start)
            if i < 0:
                break
            j = content.find(b, max(0, i - w * 2))
            if j >= 0 and abs(j - i) < w * 2:
                lo = max(0, min(i, j) - 50)
                return content[lo:lo + w * 2].replace("\n", " ").strip()
            start = i + 1
    i = content.find(a)
    i = i if i >= 0 else 0
    return content[max(0, i - 50):i + w].replace("\n", " ").strip()


def _cooccurrence_passages(question: str, limit: int = 5) -> list[dict]:
    """识别问题里的人物名 → 取他们共现的(早期优先)章节窗口。高精度补召回。"""
    from jsws.store.db import connect

    conn = connect()
    try:
        names: list[str] = []
        for r in conn.execute(
            "SELECT canonical_name FROM entities WHERE type='person' "
            "AND length(canonical_name)>=2 ORDER BY mention_count DESC"
        ):
            nm = r["canonical_name"]
            if nm and nm in question and nm not in names:
                names.append(nm)
        if not names:
            return []
        names = sorted(names, key=len, reverse=True)[:2]  # 取最长的 1-2 个，避免短名误配
        a = names[0]
        b = names[1] if len(names) >= 2 else None
        if b:
            rows = conn.execute(
                "SELECT id, content FROM chapters WHERE content LIKE ? AND content LIKE ? "
                "ORDER BY id LIMIT ?", (f"%{a}%", f"%{b}%", limit)).fetchall()
        else:
            rows = conn.execute(
                "SELECT id, content FROM chapters WHERE content LIKE ? ORDER BY id LIMIT ?",
                (f"%{a}%", limit)).fetchall()
        return [{"chapter": r["id"], "text": _best_window(r["content"], a, b)} for r in rows]
    finally:
        conn.close()


def _expand_queries(question: str) -> list[str]:
    """让 LLM 把问题改写成几条含原文用词的检索查询（多查询/HyDE 增强召回）。"""
    try:
        from ai_model_client import ChatClient, Message

        c = ChatClient("fast")
        r = c.chat([
            Message(role="system", content=(
                "你帮助检索中文小说《绝世无双》的原文。把用户问题改写成 3 条不同的检索查询，"
                "尽量包含小说原文里可能出现的具体用词/同义表达/情节关键词（如人物名、事件、物件）。"
                "每行一条，不要编号、不要解释。")),
            Message(role="user", content=question),
        ])
        return [ln.strip() for ln in (r.content or "").splitlines() if ln.strip()][:3]
    except Exception:
        return []


# 关系里程碑标记，按特异度给权重（越稀有、越像"起源/重大节点"的分越高）
_MILESTONE_KW = {
    "儿时": 6, "小时候": 6, "勾玉": 6, "青梅": 6, "订下": 5, "订婚": 5, "誓言": 5,
    "求婚": 4, "初见": 4, "初次": 4, "相识": 4, "告白": 3, "表白": 3, "约定": 3,
}


def _pair_evidence_passages(question: str, limit: int = 8) -> list[dict]:
    """问题含两个人物时，取他们关系证据里的【里程碑】场景(已策划的精炼描述)。"""
    from jsws.store.db import connect

    conn = connect()
    try:
        ids: list[int] = []
        names: list[str] = []
        for r in conn.execute(
            "SELECT id, canonical_name FROM entities WHERE type='person' "
            "AND length(canonical_name)>=2 ORDER BY mention_count DESC"
        ):
            if r["canonical_name"] in question and r["id"] not in ids:
                ids.append(r["id"])
                names.append(r["canonical_name"])
            if len(ids) >= 2:
                break
        if len(ids) < 2:
            return []
        a_id, b_id, a_name, b_name = ids[0], ids[1], names[0], names[1]
        rows = conn.execute(
            "SELECT re.chapter_id ch, re.snippet sn FROM relation_evidence re "
            "JOIN relations rr ON re.relation_id=rr.id "
            "WHERE ((rr.src_id=? AND rr.dst_id=?) OR (rr.src_id=? AND rr.dst_id=?)) "
            "AND re.snippet IS NOT NULL ORDER BY re.chapter_id", (a_id, b_id, b_id, a_id)).fetchall()
        if not rows:
            return []
        # 用关系证据【只选章节】：里程碑(关键词分高=起源/重大节点) + 最早(背景) + 最晚(结局/转折)
        scored = sorted(
            ((sum(w for k, w in _MILESTONE_KW.items() if k in (r["sn"] or "")), r["ch"]) for r in rows),
            key=lambda x: (-x[0], x[1]))
        chapters: list = []
        for s, ch in scored:
            if s > 0 and ch not in chapters:
                chapters.append(ch)
            if len(chapters) >= limit - 4:
                break
        all_ch = [r["ch"] for r in rows]
        for ch in all_ch[:2] + all_ch[-5:]:  # 最早 2 + 最晚 5（充分覆盖结局/转折的完整弧）
            if ch not in chapters:
                chapters.append(ch)
        # 每章取【真实原文】窗口(两人靠近处)，而非证据摘要 —— 引用必须是 verbatim 原文
        out: list = []
        for ch in chapters[:limit]:
            cr = conn.execute("SELECT content FROM chapters WHERE id=?", (ch,)).fetchone()
            if cr and cr["content"]:
                out.append({"chapter": ch, "text": _best_window(cr["content"], a_name, b_name)})
        out.sort(key=lambda x: x["chapter"])
        return out
    finally:
        conn.close()


@router.post("/ask", response_model=AskResponse, summary="世界问答 RAG")
def ask(
    req: AskRequest,
    _user: dict | None = Depends(get_optional_user),
    _rl: None = Depends(rate_limit("ask", limit=40, window=60, anon_limit=15)),
):
    """多路混合检索（关系证据里程碑 + 实体共现 + 语义×查询扩展）+ LLM 作答。

    成本端点：匿名 15 次/分钟、登录 40 次/分钟（堵匿名刷 DeepSeek 烧 token）。
    """
    from jsws import retrieval

    # ── 多查询语义检索（原问题 + LLM 扩展的检索查询）──────────────────────────
    queries = [req.question] + _expand_queries(req.question)
    sem: list[dict] = []
    seen_key: set = set()
    for q in queries:
        try:
            for h in retrieval.semantic(q, k=req.k):
                key = (h.get("chapter") or h.get("chapter_id"), (h.get("text") or "")[:24])
                if key not in seen_key:
                    seen_key.add(key)
                    sem.append(h)
        except Exception:
            continue
    # ── 关系证据里程碑（最高精度）+ 实体共现（早期背景）──────────────────────
    try:
        pair_ev = _pair_evidence_passages(req.question, limit=8)
    except Exception:
        pair_ev = []
    try:
        cooc = _cooccurrence_passages(req.question, limit=3)
    except Exception:
        cooc = []

    # 合并：关系证据 > 共现 > 语义；按章节去重
    context_parts: list[str] = []
    citations: list[Citation] = []
    seen_ch: set = set()
    for p in pair_ev + cooc + sem:
        chapter = p.get("chapter") or p.get("chapter_id") or ""
        text = (p.get("text") or p.get("snippet") or "").strip()
        if not text or chapter in seen_ch:
            continue
        seen_ch.add(chapter)
        chapter_label = f"第{chapter}章" if chapter else "（章节未知）"
        context_parts.append(f"[{chapter_label}] {text}")
        citations.append(Citation(chapter=chapter, text=text))
        if len(context_parts) >= 12:
            break

    if not context_parts:
        return AskResponse(answer="未检索到相关原文（向量服务可能未启动）", citations=[])

    context_str = "\n\n".join(context_parts)

    # ── LLM 问答 ───────────────────────────────────────────────────────────────
    try:
        from ai_model_client import ChatClient, Message

        system_prompt = "\n".join([
            "你是《绝世无双》小说知识助手。请仅依据下方原文片段作答，引用注明章节（第X章）。",
            "【完整性要求，务必遵守】",
            "1. 综合【所有】片段按时间线给出完整脉络：渊源/起点 → 发展 → 高潮 → 【最终结局/转折】。",
            "2. 人物常有更早的渊源（童年、旧识、约定），多以回忆/闪回出现在靠后章节——若片段有，作为最根本事实优先说明。",
            "3. 切忌停在戏剧高潮就下结论。本书人物的'死亡/重伤/危机'常在后文被化解(治愈、存活、重生、误会澄清)——",
            "   除非有明确且最终的死亡确认，不要轻易断言某主要角色'死了'；若片段里既有危机场景又有其后正常生活/婚恋的场景，",
            "   应如实呈现这种'看似身亡实则存活'的全貌，把后续仍在世的证据讲清楚，而非只取悲情高潮下定论。",
            "4. 只有所有片段都确无相关信息时才说\"原文中未找到相关内容\"，绝不编造。",
            "回答准确、有条理，使用中文。",
        ])

        user_prompt = f"【原文片段】\n{context_str}\n\n【问题】\n{req.question}"

        messages: list[Message] = [
            Message(role="system", content=system_prompt),
            Message(role="user", content=user_prompt),
        ]

        client = ChatClient("fast")
        resp = client.chat(messages)
        answer = (resp.content or "").strip() or "LLM 未返回有效回答。"
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"LLM 调用失败：{exc}") from exc

    return AskResponse(answer=answer, citations=citations)


__all__ = ["router"]
