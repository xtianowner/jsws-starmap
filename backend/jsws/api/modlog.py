"""审核/治理审计日志助手（只追加）。

供 suggestions(采纳/驳回) / comments(删除) / admin(提权) 复用。
在调用方的 `with conn:` 事务内调用，确保与业务操作原子落库。
"""
from __future__ import annotations

import json
import time


def _now() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%S+08:00", time.localtime(time.time()))


def log_moderation(
    conn,
    action: str,
    target_kind: str,
    target_id: int | None,
    actor_id: int | None,
    reason: str | None = None,
    snapshot_before=None,
    created_at: str | None = None,
) -> None:
    """写一条审计日志。snapshot_before 可为 dict/list（自动 JSON 序列化）或已序列化字符串/None。"""
    if snapshot_before is not None and not isinstance(snapshot_before, str):
        snapshot_before = json.dumps(snapshot_before, ensure_ascii=False)
    conn.execute(
        "INSERT INTO moderation_log (action, target_kind, target_id, actor_id, reason, snapshot_before, created_at) "
        "VALUES (?,?,?,?,?,?,?)",
        (action, target_kind, target_id, actor_id, reason, snapshot_before, created_at or _now()),
    )
