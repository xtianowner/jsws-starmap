"""站内通知模块：采纳/驳回反馈闭环（未来可扩 comment_reply / mention 等）。

端点：
  GET  /api/notifications              — 当前用户通知列表（新→旧）+ 未读数（需登录）
  POST /api/notifications/{nid}/read   — 标记单条已读（本人）
  POST /api/notifications/read_all     — 全部标记已读（本人）
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from jsws.api.security import get_current_user
from jsws.store.db import connect

router = APIRouter(prefix="/api")


def _row(r) -> dict:
    return {
        "id": r["id"],
        "type": r["type"],
        "ref_type": r["ref_type"],
        "ref_id": r["ref_id"],
        "title": r["title"],
        "body": r["body"],
        "read": bool(r["read"]),
        "created_at": r["created_at"],
    }


# ----------------------------------------------------------------- GET /api/notifications
@router.get("/notifications")
def list_notifications(
    only_unread: bool = False,
    limit: int = 50,
    user: dict = Depends(get_current_user),
) -> dict:
    limit = max(1, min(limit, 200))
    conn = connect()
    try:
        q = "SELECT * FROM notifications WHERE user_id=?"
        args: list = [user["id"]]
        if only_unread:
            q += " AND read=0"
        q += " ORDER BY created_at DESC, id DESC LIMIT ?"
        args.append(limit)
        rows = conn.execute(q, args).fetchall()
        unread = conn.execute(
            "SELECT COUNT(*) FROM notifications WHERE user_id=? AND read=0",
            (user["id"],),
        ).fetchone()[0]
    finally:
        conn.close()
    return {"items": [_row(r) for r in rows], "unread": unread}


# ----------------------------------------------------------------- POST /api/notifications/{nid}/read
@router.post("/notifications/{nid}/read")
def mark_read(nid: int, user: dict = Depends(get_current_user)) -> dict:
    conn = connect()
    try:
        row = conn.execute(
            "SELECT id, user_id FROM notifications WHERE id=?", (nid,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="通知不存在")
        if row["user_id"] != user["id"]:
            raise HTTPException(status_code=403, detail="无权操作此通知")
        with conn:
            conn.execute("UPDATE notifications SET read=1 WHERE id=?", (nid,))
    finally:
        conn.close()
    return {"ok": True, "id": nid}


# ----------------------------------------------------------------- POST /api/notifications/read_all
@router.post("/notifications/read_all")
def mark_all_read(user: dict = Depends(get_current_user)) -> dict:
    conn = connect()
    try:
        with conn:
            cur = conn.execute(
                "UPDATE notifications SET read=1 WHERE user_id=? AND read=0",
                (user["id"],),
            )
            marked = cur.rowcount
    finally:
        conn.close()
    return {"ok": True, "marked": marked}
