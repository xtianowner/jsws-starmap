"""管理员治理端点：用户列表 / 提权(user↔mod) / 审计日志。均限 admin。

解开"改 role 只能手改 SQL"的死结；提权写一条 moderation_log 留痕。
admin 角色仍只能手动授予（不允许通过本端点产生新 admin）。
"""
from __future__ import annotations

import json

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from jsws.api.security import require_role
from jsws.api.modlog import log_moderation
from jsws.api.suggestions import _WRITEBACK   # 单一来源复用白名单写回 SQL，避免重复定义
from jsws.store.db import connect

router = APIRouter(prefix="/api")

_ASSIGNABLE_ROLES = {"user", "mod"}   # admin 不可经端点授予


class RoleIn(BaseModel):
    role: str


# ---------------------------------------------------------------- GET /api/admin/users
@router.get("/admin/users")
def list_users(_admin: dict = Depends(require_role("admin"))) -> dict:
    conn = connect()
    try:
        rows = conn.execute(
            "SELECT id, username, display_name, role, created_at FROM users ORDER BY id"
        ).fetchall()
    finally:
        conn.close()
    return {"items": [dict(r) for r in rows]}


# ---------------------------------------------------------------- POST /api/admin/users/{uid}/role
@router.post("/admin/users/{uid}/role")
def set_user_role(
    uid: int,
    body: RoleIn,
    admin: dict = Depends(require_role("admin")),
) -> dict:
    new_role = (body.role or "").strip()
    if new_role not in _ASSIGNABLE_ROLES:
        raise HTTPException(status_code=422, detail=f"role 只能是 {sorted(_ASSIGNABLE_ROLES)} 之一（admin 需手动授予）")

    conn = connect()
    try:
        row = conn.execute("SELECT id, username, role FROM users WHERE id=?", (uid,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="用户不存在")
        old_role = row["role"]
        if old_role == "admin":
            raise HTTPException(status_code=403, detail="不能通过端点变更 admin 的角色（防误降权，需手动改库）")
        if old_role == new_role:
            return {"id": uid, "role": new_role, "changed": False}

        with conn:
            conn.execute("UPDATE users SET role=? WHERE id=?", (new_role, uid))
            log_moderation(
                conn, action="role_change", target_kind="user", target_id=uid,
                actor_id=admin["id"], reason=f"{old_role} → {new_role}",
                snapshot_before={"role": old_role, "username": row["username"]},
            )
    finally:
        conn.close()
    return {"id": uid, "role": new_role, "changed": True, "from": old_role}


# ---------------------------------------------------------------- GET /api/admin/moderation-log
@router.get("/admin/moderation-log")
def moderation_log(limit: int = 50, _admin: dict = Depends(require_role("admin"))) -> dict:
    limit = max(1, min(limit, 200))
    conn = connect()
    try:
        rows = conn.execute(
            "SELECT m.id, m.action, m.target_kind, m.target_id, m.actor_id, "
            "u.username AS actor_name, m.reason, m.snapshot_before, m.created_at "
            "FROM moderation_log m LEFT JOIN users u ON u.id = m.actor_id "
            "ORDER BY m.id DESC LIMIT ?",
            (limit,),
        ).fetchall()
    finally:
        conn.close()
    return {"items": [dict(r) for r in rows]}


# ---------------------------------------------------------------- 修订史 + 一键回滚（C17）
# 复用 C11 的 moderation_log.snapshot_before：采纳纠错写回前已存 {target_type,field,target_id,old_value,new_value}
@router.get("/admin/revisions")
def list_revisions(
    target_type: str | None = None,
    target_id: int | None = None,
    limit: int = 50,
    _u: dict = Depends(require_role("mod", "admin")),
) -> dict:
    limit = max(1, min(limit, 200))
    conn = connect()
    try:
        rows = conn.execute(
            "SELECT m.id, m.actor_id, u.username AS actor_name, m.reason, m.snapshot_before, m.created_at "
            "FROM moderation_log m LEFT JOIN users u ON u.id = m.actor_id "
            "WHERE m.action='suggestion_accept' AND m.snapshot_before IS NOT NULL "
            "ORDER BY m.id DESC LIMIT ?",
            (limit,),
        ).fetchall()
        reverted = {
            r["target_id"] for r in conn.execute(
                "SELECT target_id FROM moderation_log WHERE action='revert' AND target_kind='revision'"
            ).fetchall()
        }
    finally:
        conn.close()

    items = []
    for r in rows:
        try:
            snap = json.loads(r["snapshot_before"])
        except Exception:  # noqa: BLE001
            continue
        if target_type and snap.get("target_type") != target_type:
            continue
        if target_id is not None and str(snap.get("target_id")) != str(target_id):
            continue
        items.append({
            "log_id": r["id"],
            "target_type": snap.get("target_type"),
            "field": snap.get("field"),
            "target_id": snap.get("target_id"),
            "old_value": snap.get("old_value"),
            "new_value": snap.get("new_value"),
            "actor_name": r["actor_name"] or r["actor_id"],
            "created_at": r["created_at"],
            "reverted": r["id"] in reverted,
        })
    return {"items": items}


@router.post("/admin/revisions/{log_id}/revert")
def revert_revision(
    log_id: int,
    user: dict = Depends(require_role("mod", "admin")),
) -> dict:
    conn = connect()
    try:
        row = conn.execute(
            "SELECT id, action, snapshot_before FROM moderation_log WHERE id=?", (log_id,)
        ).fetchone()
        if not row or row["action"] != "suggestion_accept" or not row["snapshot_before"]:
            raise HTTPException(status_code=404, detail="修订记录不存在或不可回滚")

        already = conn.execute(
            "SELECT 1 FROM moderation_log WHERE action='revert' AND target_kind='revision' AND target_id=?",
            (log_id,),
        ).fetchone()
        if already:
            raise HTTPException(status_code=409, detail="该修订已被还原，请勿重复操作")

        snap = json.loads(row["snapshot_before"])
        key = (snap.get("target_type"), snap.get("field"))
        sql = _WRITEBACK.get(key)
        tid = snap.get("target_id")
        if not sql or tid is None:
            raise HTTPException(status_code=422, detail="该修订字段不支持自动还原")

        old_value = snap.get("old_value")
        with conn:
            affected = conn.execute(sql, (old_value, tid)).rowcount
            if affected == 0:
                raise HTTPException(status_code=404, detail="目标记录已不存在，未能还原")
            log_moderation(
                conn, action="revert", target_kind="revision", target_id=log_id,
                actor_id=user["id"],
                reason=f"还原 {snap.get('target_type')}.{snap.get('field')} #{tid}",
                snapshot_before={"restored_to": old_value, "reverted_from": snap.get("new_value")},
            )
    finally:
        conn.close()
    return {"ok": True, "log_id": log_id, "field": snap.get("field"), "restored_value": old_value}
