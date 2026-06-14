"""鉴权内核（纯标准库，零新依赖）：pbkdf2 密码哈希 + hmac 签名 token。

供 auth / comments / suggestions 等社区模块复用。
生产部署时把 JSWS_SECRET 换成强随机值（环境变量）。
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import os
import threading
import time
from collections import defaultdict, deque

from fastapi import Header, HTTPException, Request

from jsws.store.db import connect

_DEFAULT_SECRET = "jsws-dev-secret-change-me"
_SECRET_STR = os.environ.get("JSWS_SECRET", _DEFAULT_SECRET)
if _SECRET_STR == _DEFAULT_SECRET:
    import sys
    print(
        "[security] 警告：JSWS_SECRET 仍为默认值，token 可被离线伪造（含 admin）。"
        "请在 backend/.env 设置强随机值（python -c \"import secrets;print(secrets.token_hex(32))\"）。",
        file=sys.stderr,
    )
_SECRET = _SECRET_STR.encode()
_TOKEN_TTL = 30 * 24 * 3600  # 30 天


# ---------------------------------------------------------------- 密码哈希
def hash_password(pw: str) -> str:
    salt = os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, 120_000)
    return f"pbkdf2${base64.b64encode(salt).decode()}${base64.b64encode(dk).decode()}"


def verify_password(pw: str, stored: str) -> bool:
    try:
        _, salt_b64, dk_b64 = stored.split("$")
        salt = base64.b64decode(salt_b64)
        expected = base64.b64decode(dk_b64)
        dk = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, 120_000)
        return hmac.compare_digest(dk, expected)
    except Exception:  # noqa: BLE001
        return False


# ---------------------------------------------------------------- token
def create_token(user_id: int) -> str:
    exp = int(time.time()) + _TOKEN_TTL
    payload = f"{user_id}.{exp}"
    sig = hmac.new(_SECRET, payload.encode(), hashlib.sha256).hexdigest()[:32]
    return f"{payload}.{sig}"


def verify_token(token: str) -> int | None:
    try:
        uid, exp, sig = token.split(".")
        payload = f"{uid}.{exp}"
        good = hmac.new(_SECRET, payload.encode(), hashlib.sha256).hexdigest()[:32]
        if not hmac.compare_digest(sig, good):
            return None
        if int(exp) < int(time.time()):
            return None
        return int(uid)
    except Exception:  # noqa: BLE001
        return None


# ---------------------------------------------------------------- FastAPI 依赖
def _user_from_header(authorization: str | None):
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    uid = verify_token(authorization.split(" ", 1)[1])
    if uid is None:
        return None
    conn = connect()
    try:
        r = conn.execute(
            "SELECT id, username, display_name, role FROM users WHERE id=?", (uid,)
        ).fetchone()
        return dict(r) if r else None
    finally:
        conn.close()


def get_current_user(authorization: str | None = Header(default=None)) -> dict:
    """要求登录，否则 401。"""
    u = _user_from_header(authorization)
    if not u:
        raise HTTPException(status_code=401, detail="未登录或登录已失效")
    return u


def get_optional_user(authorization: str | None = Header(default=None)) -> dict | None:
    """可选登录（匿名也可访问，登录则带上用户）。"""
    return _user_from_header(authorization)


def require_role(*roles: str):
    """生成一个要求特定角色(如 mod/admin)的依赖。"""
    def dep(authorization: str | None = Header(default=None)) -> dict:
        u = get_current_user(authorization)
        if u["role"] not in roles:
            raise HTTPException(status_code=403, detail="权限不足")
        return u
    return dep


# ---------------------------------------------------------------- 轻量内存限流（纯标准库）
# key -> 时间戳 deque（滑动窗）。单 uvicorn worker；同步依赖跑在线程池，故用锁保护。
_BUCKETS: dict[str, deque] = defaultdict(deque)
_BUCKETS_LOCK = threading.Lock()


def _client_ip(request: Request) -> str:
    xff = request.headers.get("x-forwarded-for")
    if xff:
        return xff.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _identity(request: Request, authorization: str | None) -> tuple[str, bool]:
    """返回 (身份key, 是否登录)。登录用 user_id，否则客户端 IP。"""
    if authorization and authorization.lower().startswith("bearer "):
        uid = verify_token(authorization.split(" ", 1)[1])
        if uid is not None:
            return f"u{uid}", True
    return f"ip{_client_ip(request)}", False


def rate_limit(scope: str, limit: int, window: int = 60, anon_limit: int | None = None):
    """限流依赖工厂：同一身份在 window 秒内最多 limit 次（匿名用 anon_limit，默认同 limit）。

    超限返回 429 + 中文提示。登录用户与匿名 IP 分桶；不同 scope 互不影响。
    """
    def dep(request: Request, authorization: str | None = Header(default=None)) -> None:
        ident, is_auth = _identity(request, authorization)
        eff_limit = limit if is_auth else (anon_limit if anon_limit is not None else limit)
        key = f"{scope}:{ident}"
        now = time.time()
        cutoff = now - window
        with _BUCKETS_LOCK:
            q = _BUCKETS[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= eff_limit:
                retry = max(1, int(q[0] + window - now) + 1)
                raise HTTPException(
                    status_code=429,
                    detail=f"操作过于频繁，请约 {retry} 秒后再试" + ("" if is_auth else "（登录后配额更宽松）"),
                )
            q.append(now)
    return dep


def _reset_rate_limit() -> None:
    """测试用：清空所有限流桶。"""
    with _BUCKETS_LOCK:
        _BUCKETS.clear()
