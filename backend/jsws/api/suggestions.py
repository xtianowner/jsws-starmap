"""众包纠错模块：提建议 → 审核 → 采纳即写回数据。

端点：
  POST /api/suggestions                    提交建议（登录）
  GET  /api/suggestions?status=pending     列建议（可匿名）
  GET  /api/suggestions/mine               我的建议（登录）
  POST /api/suggestions/{sid}/review       审核（mod/admin）
"""
from __future__ import annotations

import re
import time

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from jsws.store.db import connect
from jsws.api.security import get_current_user, get_optional_user, require_role, rate_limit
from jsws.api.modlog import log_moderation

router = APIRouter(prefix="/api")

# ---------------------------------------------------------------- 白名单写回规则
# (target_type, field) -> SQL
_WRITEBACK: dict[tuple[str, str], str] = {
    ("relation", "rel_type"):     "UPDATE relations SET rel_type=? WHERE id=?",
    ("entity",   "summary"):      "UPDATE entities SET summary=? WHERE id=?",
    ("profile",  "personality"):  "UPDATE profiles SET personality=? WHERE entity_id=?",
}
# 写回前抓旧值快照（供审计/回滚）。镜像 _WRITEBACK 的目标字段。
_SNAPSHOT_SELECT: dict[tuple[str, str], str] = {
    ("relation", "rel_type"):     "SELECT rel_type   AS v FROM relations WHERE id=?",
    ("entity",   "summary"):      "SELECT summary    AS v FROM entities  WHERE id=?",
    ("profile",  "personality"):  "SELECT personality AS v FROM profiles WHERE entity_id=?",
}

# ---------------------------------------------------------------- 人类可读上下文
_TYPE_LABELS = {"relation": "人物关系", "entity": "角色", "profile": "角色性格", "general": "通用反馈"}
_FIELD_LABELS = {
    "rel_type": "关系类型", "summary": "简介",
    "personality": "性格", "description": "关系说明",
}
# (target_type, field) -> 采纳后会影响哪些展示
_IMPACT = {
    ("relation", "rel_type"):    ["星图中两人的连线标签", "人物图鉴·关系列表", "关系演进时间线", "路径查找"],
    ("entity",   "summary"):     ["人物图鉴/卷宗·简介", "搜索结果摘要", "首页角色卡"],
    ("profile",  "personality"): ["人物图鉴·性格画像", "角色对话(AI)的人设依据"],
}


def _entity_name(conn, eid):
    if eid is None:
        return None
    r = conn.execute("SELECT canonical_name FROM entities WHERE id=?", (eid,)).fetchone()
    return r["canonical_name"] if r else None


def _chapter_num(chapter_ref):
    """从 chapter_ref（如 "1207" / "第1207章"）抽出章节数字。"""
    if not chapter_ref:
        return None
    m = re.search(r"\d+", str(chapter_ref))
    return int(m.group()) if m else None


def _verify_quote(conn, chapter_ref, quote):
    """quote 是否为该章原文子串（忽略空白）。命中 True / 不命中 False / 无法判定 None。"""
    if not quote or not quote.strip():
        return None
    ch = _chapter_num(chapter_ref)
    if ch is None:
        return None
    r = conn.execute("SELECT content FROM chapters WHERE id=?", (ch,)).fetchone()
    if not r or not r["content"]:
        return None
    return re.sub(r"\s+", "", quote) in re.sub(r"\s+", "", r["content"])


def _with_context(conn, d: dict) -> dict:
    """给一条建议附加 context：主体名 / 字段中文 / 真实现值 / 是否仍存在 / 能否自动写回 / 影响范围 / 原文证据。"""
    tt, tid, field = d.get("target_type"), d.get("target_id"), d.get("field")
    ctx = {
        "type_label":  _TYPE_LABELS.get(tt, tt or "反馈"),
        "field_label": _FIELD_LABELS.get(field, field or ""),
        "subject":     None,                          # 人类可读主体，如「舒月舞 → 陆明」
        "live_value":  d.get("current_value"),         # 库里当前真实值（可能已与提交时不同）
        "exists":      tid is None,                    # 无 target 的通用反馈视为不需校验存在
        "writeback":   (tt, field) in _WRITEBACK,      # 采纳后能否自动写回数据
        "impact":      _IMPACT.get((tt, field), []),
        # 原文证据（C16）：审核据此判定，呼应"剧情结论必须带原文证据"
        "chapter_ref":    d.get("chapter_ref"),
        "quote":          d.get("quote"),
        "quote_verified": _verify_quote(conn, d.get("chapter_ref"), d.get("quote")),
    }
    if tt == "relation" and tid is not None:
        r = conn.execute(
            "SELECT src_id, dst_id, rel_type FROM relations WHERE id=?", (tid,)
        ).fetchone()
        if r:
            ctx["exists"] = True
            ctx["subject"] = f"{_entity_name(conn, r['src_id']) or '?'} → {_entity_name(conn, r['dst_id']) or '?'}"
            ctx["live_value"] = r["rel_type"]
    elif tt in ("entity", "profile") and tid is not None:
        nm = _entity_name(conn, tid)
        if nm:
            ctx["exists"] = True
            ctx["subject"] = nm
            if tt == "entity" and field == "summary":
                r = conn.execute("SELECT summary FROM entities WHERE id=?", (tid,)).fetchone()
                if r and r["summary"]:
                    ctx["live_value"] = r["summary"]
            elif tt == "profile" and field == "personality":
                r = conn.execute("SELECT personality FROM profiles WHERE entity_id=?", (tid,)).fetchone()
                if r and r["personality"]:
                    ctx["live_value"] = r["personality"]
    d["context"] = ctx
    return d


# ---------------------------------------------------------------- Pydantic 模型
class SuggestionIn(BaseModel):
    target_type:    str
    target_id:      int | None = None
    field:          str | None = None
    current_value:  str | None = None
    proposed_value: str
    reason:         str | None = None
    chapter_ref:    str | None = None   # 证据章节号（呼应"剧情结论必须带原文证据"）
    quote:          str | None = None   # 原文引用片段


class ReviewIn(BaseModel):
    action: str               # 'accept' | 'reject'
    note: str | None = None   # 审核理由（驳回/采纳说明，回传给提交者）


def _notify_submitter(conn, sug, new_status: str, writeback_done: bool,
                      review_note: str | None, created_at: str | None = None) -> None:
    """审核后给提交者写一条站内通知（采纳/驳回都通知，闭合贡献反馈环）。

    created_at 显式传入上海时区串(+08:00)，与 suggestions 时间口径一致，避免前端按本地时区误解析。
    """
    tt, tid, field = sug["target_type"], sug["target_id"], sug["field"]
    type_label = _TYPE_LABELS.get(tt, tt or "反馈")
    field_label = _FIELD_LABELS.get(field, field or "")

    subject = None
    if tt == "relation" and tid is not None:
        r = conn.execute("SELECT src_id, dst_id FROM relations WHERE id=?", (tid,)).fetchone()
        if r:
            subject = f"{_entity_name(conn, r['src_id']) or '?'} → {_entity_name(conn, r['dst_id']) or '?'}"
    elif tt in ("entity", "profile") and tid is not None:
        subject = _entity_name(conn, tid)
    subj_txt = subject or type_label
    if field_label:
        subj_txt += f"·{field_label}"

    if new_status == "accepted":
        title = "你的纠错已采纳"
        body = f"「{subj_txt}」的纠错已被采纳。"
        if writeback_done:
            impact = _IMPACT.get((tt, field), [])
            if impact:
                body += "已更新，影响：" + "、".join(impact) + "。"
        else:
            body += "（已标记采纳；该字段暂不支持自动写回，将由维护者手动处理。）"
    else:
        title = "你的纠错未通过"
        body = f"「{subj_txt}」的纠错未通过本次审核。"
    if review_note:
        body += f" 审核说明：{review_note}"

    if created_at:
        conn.execute(
            "INSERT INTO notifications (user_id, type, ref_type, ref_id, title, body, created_at) "
            "VALUES (?,?,?,?,?,?,?)",
            (sug["user_id"], "suggestion_reviewed", "suggestion", sug["id"], title, body, created_at),
        )
    else:
        conn.execute(
            "INSERT INTO notifications (user_id, type, ref_type, ref_id, title, body) "
            "VALUES (?,?,?,?,?,?)",
            (sug["user_id"], "suggestion_reviewed", "suggestion", sug["id"], title, body),
        )


# ---------------------------------------------------------------- POST /api/suggestions
@router.post("/suggestions", status_code=201)
def submit_suggestion(
    body: SuggestionIn,
    user: dict = Depends(get_current_user),
    _rl: None = Depends(rate_limit("suggestion_write", limit=20, window=60)),
) -> dict:
    """登录用户提交纠错建议，写入 suggestions 表，status=pending。"""
    conn = connect()
    try:
        with conn:
            cur = conn.execute(
                """INSERT INTO suggestions
                   (user_id, target_type, target_id, field,
                    current_value, proposed_value, reason, chapter_ref, quote, status, created_at)
                   VALUES (?,?,?,?,?,?,?,?,?,'pending',?)""",
                (
                    user["id"],
                    body.target_type,
                    body.target_id,
                    body.field,
                    body.current_value,
                    body.proposed_value,
                    body.reason,
                    (body.chapter_ref or None),
                    (body.quote or None),
                    time.strftime("%Y-%m-%dT%H:%M:%S+08:00",
                                  time.localtime(time.time())),
                ),
            )
            sid = cur.lastrowid
    finally:
        conn.close()
    return {"id": sid, "status": "pending"}


# ---------------------------------------------------------------- GET /api/suggestions/mine
@router.get("/suggestions/mine")
def my_suggestions(user: dict = Depends(get_current_user)) -> list[dict]:
    """返回当前用户提交的所有建议，按创建时间降序。"""
    conn = connect()
    try:
        rows = conn.execute(
            """SELECT s.id, s.target_type, s.target_id, s.field,
                      s.current_value, s.proposed_value, s.reason,
                      s.chapter_ref, s.quote,
                      s.status, s.review_note, s.reviewed_at, s.created_at
               FROM suggestions s
               WHERE s.user_id = ?
               ORDER BY s.created_at DESC""",
            (user["id"],),
        ).fetchall()
        return [_with_context(conn, dict(r)) for r in rows]
    finally:
        conn.close()


# ---------------------------------------------------------------- GET /api/suggestions
@router.get("/suggestions")
def list_suggestions(
    status: str | None = None,
    user: dict | None = Depends(get_optional_user),
) -> list[dict]:
    """列出建议，可按 status 过滤（pending/accepted/rejected）。JOIN users 拿提交者名。"""
    conn = connect()
    try:
        q = """SELECT s.id, s.target_type, s.target_id, s.field,
                      s.current_value, s.proposed_value, s.reason,
                      s.chapter_ref, s.quote,
                      s.status, s.review_note, s.reviewed_at, s.created_at,
                      u.display_name AS submitter_name, u.username AS submitter_username
               FROM suggestions s
               JOIN users u ON u.id = s.user_id"""
        args: list = []
        if status:
            q += " WHERE s.status = ?"
            args.append(status)
        q += " ORDER BY s.created_at DESC"
        rows = conn.execute(q, args).fetchall()
        return [_with_context(conn, dict(r)) for r in rows]
    finally:
        conn.close()


# ---------------------------------------------------------------- POST /api/suggestions/{sid}/review
@router.post("/suggestions/{sid}/review")
def review_suggestion(
    sid: int,
    body: ReviewIn,
    reviewer: dict = Depends(require_role("mod", "admin")),
) -> dict:
    """mod/admin 审核：accept 或 reject。accept 时尝试白名单写回。"""
    if body.action not in ("accept", "reject"):
        raise HTTPException(status_code=422, detail="action 只能是 accept 或 reject")

    conn = connect()
    try:
        row = conn.execute(
            "SELECT * FROM suggestions WHERE id=?", (sid,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="建议不存在")
        if row["status"] != "pending":
            raise HTTPException(status_code=409, detail=f"建议已处于 {row['status']} 状态，无法重复审核")

        new_status = "accepted" if body.action == "accept" else "rejected"
        now_str = time.strftime("%Y-%m-%dT%H:%M:%S+08:00", time.localtime(time.time()))
        review_note = (body.note or "").strip() or None

        writeback_done = False
        writeback_skip_reason: str | None = None

        with conn:
            # 更新 suggestions 表（含审核理由）
            conn.execute(
                """UPDATE suggestions
                   SET status=?, reviewer_id=?, reviewed_at=?, review_note=?
                   WHERE id=?""",
                (new_status, reviewer["id"], now_str, review_note, sid),
            )

            # 若采纳，尝试白名单写回（写回前抓旧值快照供审计/回滚）
            snapshot = None
            if new_status == "accepted":
                key = (row["target_type"], row["field"])
                sql = _WRITEBACK.get(key)
                if sql and row["target_id"] is not None:
                    sel = _SNAPSHOT_SELECT.get(key)
                    old_val = None
                    if sel:
                        r0 = conn.execute(sel, (row["target_id"],)).fetchone()
                        old_val = r0["v"] if r0 else None
                    affected = conn.execute(
                        sql, (row["proposed_value"], row["target_id"])
                    ).rowcount
                    if affected == 0:
                        writeback_skip_reason = "目标记录不存在，已标记 accepted 但未写回"
                    else:
                        writeback_done = True
                        snapshot = {
                            "target_type": row["target_type"], "field": row["field"],
                            "target_id": row["target_id"],
                            "old_value": old_val, "new_value": row["proposed_value"],
                        }
                else:
                    writeback_skip_reason = (
                        "target_id 为空" if row["target_id"] is None
                        else f"({row['target_type']}, {row['field']}) 不在自动写回白名单，已标记 accepted"
                    )

            # 审计日志（采纳带写回前快照，驳回留痕）
            log_moderation(
                conn,
                action=("suggestion_accept" if new_status == "accepted" else "suggestion_reject"),
                target_kind="suggestion", target_id=sid, actor_id=reviewer["id"],
                reason=review_note, snapshot_before=snapshot, created_at=now_str,
            )

            # 通知提交者（采纳/驳回都通知，闭合贡献反馈环）；created_at 用同口径 +08:00
            _notify_submitter(conn, row, new_status, writeback_done, review_note, now_str)

    finally:
        conn.close()

    result: dict = {"id": sid, "status": new_status, "writeback": writeback_done}
    if review_note:
        result["review_note"] = review_note
    if writeback_skip_reason:
        result["note"] = writeback_skip_reason
    return result
