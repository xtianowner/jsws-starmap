"""评论模块：支持 entity/event/relation/arc/faction 上的楼中楼评论。

端点：
  POST   /api/comments              — 发布评论（需登录）
  GET    /api/comments              — 获取评论列表（匿名可访问）
  DELETE /api/comments/{cid}        — 软删评论（作者本人或 mod/admin）
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, field_validator

from jsws.api.security import get_current_user, get_optional_user, rate_limit
from jsws.api.modlog import log_moderation
from jsws.store.db import connect

router = APIRouter(prefix="/api")


# ----------------------------------------------------------------- 请求体
class CommentIn(BaseModel):
    target_type: str
    target_id: int
    parent_id: int | None = None
    body: str

    @field_validator("target_type")
    @classmethod
    def check_target_type(cls, v: str) -> str:
        allowed = {"entity", "event", "relation", "arc", "faction"}
        if v not in allowed:
            raise ValueError(f"target_type 必须是 {allowed} 之一")
        return v

    @field_validator("body")
    @classmethod
    def check_body(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("评论内容不能为空")
        if len(v) > 2000:
            raise ValueError("评论内容不能超过 2000 字符")
        return v


# ----------------------------------------------------------------- 辅助
def _row_to_comment(r) -> dict:
    keys = r.keys()
    return {
        "id": r["id"],
        "user_id": r["user_id"],
        "username": r["username"],
        "display_name": r["display_name"],
        "target_type": r["target_type"],
        "target_id": r["target_id"],
        "parent_id": r["parent_id"],
        "body": r["body"],
        "created_at": r["created_at"],
        "vote_count": (r["vote_count"] if "vote_count" in keys else 0),
        "voted_by_me": (bool(r["voted_by_me"]) if "voted_by_me" in keys else False),
    }


def _resolve_target_label(conn, target_type: str, target_id: int) -> str:
    """把 (target_type, target_id) 解析成人类可读名；解析不到回退占位串。

    N+1 查询可接受（recent 端点 limit≤50）。
    """
    fallback = f"{target_type} #{target_id}"
    try:
        if target_type == "entity":
            r = conn.execute(
                "SELECT canonical_name FROM entities WHERE id=?", (target_id,)
            ).fetchone()
            return r["canonical_name"] if r else fallback
        if target_type == "arc":
            r = conn.execute(
                "SELECT title FROM arcs WHERE id=?", (target_id,)
            ).fetchone()
            return r["title"] if r else fallback
        if target_type == "faction":
            r = conn.execute(
                "SELECT name FROM factions WHERE id=?", (target_id,)
            ).fetchone()
            return r["name"] if r else fallback
        if target_type == "event":
            r = conn.execute(
                "SELECT title FROM events WHERE id=?", (target_id,)
            ).fetchone()
            return r["title"] if r else fallback
        if target_type == "relation":
            rel = conn.execute(
                "SELECT src_id, dst_id FROM relations WHERE id=?", (target_id,)
            ).fetchone()
            if not rel:
                return fallback
            src = conn.execute(
                "SELECT canonical_name FROM entities WHERE id=?", (rel["src_id"],)
            ).fetchone()
            dst = conn.execute(
                "SELECT canonical_name FROM entities WHERE id=?", (rel["dst_id"],)
            ).fetchone()
            src_name = src["canonical_name"] if src else f"#{rel['src_id']}"
            dst_name = dst["canonical_name"] if dst else f"#{rel['dst_id']}"
            return f"{src_name}→{dst_name}"
    except Exception:
        return fallback
    return fallback


def _make_snippet(body: str) -> str:
    """body 去换行后取前 80 字符，超出加省略号。"""
    flat = " ".join((body or "").split())
    if len(flat) > 80:
        return flat[:80] + "…"
    return flat


# ----------------------------------------------------------------- POST /api/comments
@router.post("/comments", status_code=201)
def create_comment(
    payload: CommentIn,
    user: dict = Depends(get_current_user),
    _rl: None = Depends(rate_limit("comment_write", limit=30, window=60)),
) -> dict:
    conn = connect()
    try:
        # 校验 parent_id 存在且属于同一 target（防止跨目标串楼）
        if payload.parent_id is not None:
            parent = conn.execute(
                "SELECT id, target_type, target_id, deleted FROM comments WHERE id=?",
                (payload.parent_id,),
            ).fetchone()
            if not parent or parent["deleted"]:
                raise HTTPException(status_code=404, detail="父评论不存在或已删除")
            if parent["target_type"] != payload.target_type or parent["target_id"] != payload.target_id:
                raise HTTPException(status_code=400, detail="parent_id 与 target 不一致")

        with conn:
            cur = conn.execute(
                "INSERT INTO comments (user_id, target_type, target_id, parent_id, body) "
                "VALUES (?, ?, ?, ?, ?)",
                (user["id"], payload.target_type, payload.target_id,
                 payload.parent_id, payload.body),
            )
            cid = cur.lastrowid

        row = conn.execute(
            "SELECT c.id, c.user_id, u.username, u.display_name, "
            "c.target_type, c.target_id, c.parent_id, c.body, c.created_at "
            "FROM comments c JOIN users u ON u.id=c.user_id "
            "WHERE c.id=?",
            (cid,),
        ).fetchone()
    finally:
        conn.close()

    return _row_to_comment(row)


# ----------------------------------------------------------------- GET /api/comments
@router.get("/comments")
def list_comments(
    target_type: str,
    target_id: int,
    sort: str = "latest",          # latest（新→旧）/ hot（按赞同票）
    _user: dict | None = Depends(get_optional_user),
) -> dict:
    allowed = {"entity", "event", "relation", "arc", "faction"}
    if target_type not in allowed:
        raise HTTPException(status_code=400, detail=f"target_type 必须是 {allowed} 之一")

    uid = _user["id"] if _user else -1
    conn = connect()
    try:
        rows = conn.execute(
            "SELECT c.id, c.user_id, u.username, u.display_name, "
            "c.target_type, c.target_id, c.parent_id, c.body, c.created_at, "
            "(SELECT COUNT(*) FROM comment_votes v WHERE v.comment_id=c.id) AS vote_count, "
            "(SELECT COUNT(*) FROM comment_votes v WHERE v.comment_id=c.id AND v.user_id=?) AS voted_by_me "
            "FROM comments c JOIN users u ON u.id=c.user_id "
            "WHERE c.target_type=? AND c.target_id=? AND c.deleted=0 "
            "ORDER BY c.created_at ASC",
            (uid, target_type, target_id),
        ).fetchall()
    finally:
        conn.close()

    # 组织楼中楼：顶层 + 各自 replies（replies 始终按时间正序，保上下文）
    top: list[dict] = []
    replies: dict[int, list[dict]] = {}

    for r in rows:
        comment = _row_to_comment(r)
        comment["replies"] = []
        pid = comment["parent_id"]
        if pid is None:
            top.append(comment)
        else:
            replies.setdefault(pid, []).append(comment)

    for c in top:
        c["replies"] = replies.get(c["id"], [])

    # 顶层排序：hot=赞同票降序(同票早者在前) / latest=新→旧
    if sort == "hot":
        top.sort(key=lambda c: (-c["vote_count"], c["created_at"]))
    else:
        top.sort(key=lambda c: c["created_at"], reverse=True)

    return {"comments": top, "total": len(rows), "sort": sort}


# ----------------------------------------------------------------- POST/DELETE /api/comments/{cid}/vote
@router.post("/comments/{cid}/vote", status_code=200)
def vote_comment(
    cid: int,
    user: dict = Depends(get_current_user),
    _rl: None = Depends(rate_limit("comment_vote", limit=60, window=60)),
) -> dict:
    conn = connect()
    try:
        c = conn.execute("SELECT id, deleted FROM comments WHERE id=?", (cid,)).fetchone()
        if not c or c["deleted"]:
            raise HTTPException(status_code=404, detail="评论不存在或已删除")
        with conn:
            conn.execute(
                "INSERT OR IGNORE INTO comment_votes (comment_id, user_id) VALUES (?, ?)",
                (cid, user["id"]),
            )
        n = conn.execute("SELECT COUNT(*) FROM comment_votes WHERE comment_id=?", (cid,)).fetchone()[0]
    finally:
        conn.close()
    return {"id": cid, "vote_count": n, "voted_by_me": True}


@router.delete("/comments/{cid}/vote", status_code=200)
def unvote_comment(
    cid: int,
    user: dict = Depends(get_current_user),
) -> dict:
    conn = connect()
    try:
        with conn:
            conn.execute(
                "DELETE FROM comment_votes WHERE comment_id=? AND user_id=?",
                (cid, user["id"]),
            )
        n = conn.execute("SELECT COUNT(*) FROM comment_votes WHERE comment_id=?", (cid,)).fetchone()[0]
    finally:
        conn.close()
    return {"id": cid, "vote_count": n, "voted_by_me": False}


# ----------------------------------------------------------------- GET /api/comments/recent
@router.get("/comments/recent")
def recent_comments(
    limit: int = Query(20, ge=1, le=50),
    _user: dict | None = Depends(get_optional_user),
) -> dict:
    conn = connect()
    try:
        rows = conn.execute(
            "SELECT c.id, c.user_id, u.username, u.display_name, "
            "c.target_type, c.target_id, c.body, c.created_at "
            "FROM comments c JOIN users u ON u.id=c.user_id "
            "WHERE c.deleted=0 "
            "ORDER BY c.created_at DESC "
            "LIMIT ?",
            (limit,),
        ).fetchall()

        items: list[dict] = []
        for r in rows:
            items.append({
                "id": r["id"],
                "user_id": r["user_id"],
                "username": r["username"],
                "display_name": r["display_name"],
                "target_type": r["target_type"],
                "target_id": r["target_id"],
                "target_label": _resolve_target_label(
                    conn, r["target_type"], r["target_id"]
                ),
                "body_snippet": _make_snippet(r["body"]),
                "created_at": r["created_at"],
            })
    finally:
        conn.close()

    return {"items": items}


# ----------------------------------------------------------------- GET /api/comments/mine
@router.get("/comments/mine")
def my_comments(
    user: dict = Depends(get_current_user),
) -> dict:
    conn = connect()
    try:
        rows = conn.execute(
            "SELECT c.id, c.target_type, c.target_id, c.body, c.created_at "
            "FROM comments c "
            "WHERE c.user_id=? AND c.deleted=0 "
            "ORDER BY c.created_at DESC",
            (user["id"],),
        ).fetchall()

        items: list[dict] = []
        for r in rows:
            items.append({
                "id": r["id"],
                "target_type": r["target_type"],
                "target_id": r["target_id"],
                "target_label": _resolve_target_label(
                    conn, r["target_type"], r["target_id"]
                ),
                "body_snippet": _make_snippet(r["body"]),
                "created_at": r["created_at"],
            })
    finally:
        conn.close()

    return {"items": items}


# ----------------------------------------------------------------- DELETE /api/comments/{cid}
@router.delete("/comments/{cid}", status_code=200)
def delete_comment(
    cid: int,
    user: dict = Depends(get_current_user),
) -> dict:
    conn = connect()
    try:
        row = conn.execute(
            "SELECT id, user_id, deleted, target_type, target_id, body FROM comments WHERE id=?", (cid,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="评论不存在")
        if row["deleted"]:
            raise HTTPException(status_code=410, detail="评论已删除")

        # 权限：作者本人 or mod/admin
        if row["user_id"] != user["id"] and user["role"] not in ("mod", "admin"):
            raise HTTPException(status_code=403, detail="无权删除此评论")

        with conn:
            conn.execute("UPDATE comments SET deleted=1 WHERE id=?", (cid,))
            # 审计日志（留被删评论的快照，含原作者；区分本人删 vs mod 代删）
            log_moderation(
                conn, action="comment_delete", target_kind="comment", target_id=cid,
                actor_id=user["id"],
                reason=("作者本人删除" if row["user_id"] == user["id"] else f"{user['role']} 代删"),
                snapshot_before={
                    "user_id": row["user_id"], "body": row["body"],
                    "target_type": row["target_type"], "target_id": row["target_id"],
                },
            )
    finally:
        conn.close()

    return {"ok": True, "id": cid}
