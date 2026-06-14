"""用户鉴权端点：注册 / 登录 / 当前用户。"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from jsws.api.security import (
    create_token,
    get_current_user,
    hash_password,
    rate_limit,
    verify_password,
)
from jsws.store.db import connect

router = APIRouter(prefix="/api")


# ---------------------------------------------------------------- schemas
class RegisterBody(BaseModel):
    username: str
    password: str
    display_name: str = ""


class LoginBody(BaseModel):
    username: str
    password: str


# ---------------------------------------------------------------- helpers
def _user_row(uid: int) -> dict:
    conn = connect()
    try:
        row = conn.execute(
            "SELECT id, username, display_name, role FROM users WHERE id=?", (uid,)
        ).fetchone()
        return dict(row) if row else {}
    finally:
        conn.close()


# ---------------------------------------------------------------- endpoints
@router.post("/auth/register")
def register(
    body: RegisterBody,
    _rl: None = Depends(rate_limit("auth", limit=40, window=60)),
):
    if len(body.password) < 6:
        raise HTTPException(status_code=422, detail="密码至少 6 位")
    if not body.username.strip():
        raise HTTPException(status_code=422, detail="用户名不能为空")

    conn = connect()
    try:
        existing = conn.execute(
            "SELECT id FROM users WHERE username=?", (body.username,)
        ).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="用户名已被占用")

        pw_hash = hash_password(body.password)
        display = body.display_name.strip() or body.username
        with conn:
            cur = conn.execute(
                "INSERT INTO users (username, pw_hash, display_name, role) VALUES (?,?,?,?)",
                (body.username, pw_hash, display, "user"),
            )
            uid = cur.lastrowid
    finally:
        conn.close()

    user = _user_row(uid)
    return {"token": create_token(uid), "user": user}


@router.post("/auth/login")
def login(
    body: LoginBody,
    _rl: None = Depends(rate_limit("auth", limit=40, window=60)),
):
    conn = connect()
    try:
        row = conn.execute(
            "SELECT id, pw_hash FROM users WHERE username=?", (body.username,)
        ).fetchone()
    finally:
        conn.close()

    if not row or not verify_password(body.password, row["pw_hash"]):
        raise HTTPException(status_code=401, detail="用户名或密码错误")

    uid = row["id"]
    user = _user_row(uid)
    return {"token": create_token(uid), "user": user}


@router.get("/auth/me")
def me(current_user: dict = Depends(get_current_user)):
    return current_user


@router.get("/me/onboarding")
def onboarding(current_user: dict = Depends(get_current_user)):
    """新手三步完成态，全部由现有表派生（无需新建表/字段）。"""
    uid = current_user["id"]
    display = (current_user.get("display_name") or "").strip()
    username = current_user.get("username") or ""
    step1_done = bool(display) and display != username

    conn = connect()
    try:
        comment_cnt = conn.execute(
            "SELECT COUNT(*) AS c FROM comments WHERE user_id=? AND deleted=0",
            (uid,),
        ).fetchone()["c"]
        suggestion_cnt = conn.execute(
            "SELECT COUNT(*) AS c FROM suggestions WHERE user_id=?",
            (uid,),
        ).fetchone()["c"]
    finally:
        conn.close()

    steps = [
        {
            "key": "profile",
            "label": "完善昵称",
            "done": step1_done,
            "hint": "去设置里把昵称改成你喜欢的样子",
        },
        {
            "key": "interact",
            "label": "参与一次讨论",
            "done": comment_cnt >= 1,
            "hint": "去任意角色页写句评论",
        },
        {
            "key": "contribute",
            "label": "提交一条纠错",
            "done": suggestion_cnt >= 1,
            "hint": "发现资料有误时，点纠错提交你的修改建议",
        },
    ]
    return {"steps": steps, "all_done": all(s["done"] for s in steps)}


@router.get("/users/me/contributions")
def my_contributions(current_user: dict = Depends(get_current_user)):
    """聚合当前用户贡献：纠错统计 + 评论数 + 加入时间（全部派生自现有表）。"""
    uid = current_user["id"]

    conn = connect()
    try:
        # 纠错按 status 分组计数
        by_status = {"accepted": 0, "pending": 0, "rejected": 0}
        rows = conn.execute(
            "SELECT status, COUNT(*) AS c FROM suggestions WHERE user_id=? GROUP BY status",
            (uid,),
        ).fetchall()
        for r in rows:
            if r["status"] in by_status:
                by_status[r["status"]] = r["c"]
        sug_total = sum(by_status.values())

        comment_total = conn.execute(
            "SELECT COUNT(*) AS c FROM comments WHERE user_id=? AND deleted=0",
            (uid,),
        ).fetchone()["c"]

        joined_row = conn.execute(
            "SELECT created_at FROM users WHERE id=?", (uid,)
        ).fetchone()
        joined_at = joined_row["created_at"] if joined_row else None
    finally:
        conn.close()

    accepted = by_status["accepted"]
    rejected = by_status["rejected"]
    denom = accepted + rejected
    acceptance_rate = round(accepted / denom, 2) if denom else 0.0

    return {
        "suggestions": {
            "total": sug_total,
            "accepted": accepted,
            "pending": by_status["pending"],
            "rejected": rejected,
            "acceptance_rate": acceptance_rate,
        },
        "comments": {"total": comment_total},
        "joined_at": joined_at,
    }
