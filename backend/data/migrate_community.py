"""社区层幂等迁移（薄包装）：委托给 jsws.store.db.init_db（单一初始化/迁移真相源）。

用法（任意 cwd）：python backend/data/migrate_community.py
- 新库：一次建全部表（基础 schema.sql + 社区 community_schema.sql）。
- 旧库：CREATE IF NOT EXISTS 无副作用 + reconcile_columns 补齐缺列（review_note/deleted/role…）。
可重复执行（幂等）。校验社区表/关键列齐备，缺失则非零退出。
"""
from __future__ import annotations

import sys
from pathlib import Path

# 让脚本在任意 cwd 都能 import jsws.*（backend/ 加入 sys.path）
BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from jsws.store.db import init_db, connect, DB_PATH  # noqa: E402

_REQUIRED_TABLES = ("users", "comments", "suggestions", "notifications", "moderation_log", "comment_votes")
_REQUIRED_COLUMNS = {
    "users": {"display_name", "role", "created_at"},
    "comments": {"parent_id", "deleted", "created_at"},
    "suggestions": {"status", "reviewer_id", "review_note", "reviewed_at", "created_at"},
}


def main() -> None:
    added = init_db()
    print(f"迁移完成（init_db 已应用）：{DB_PATH}")
    print("  补齐缺列：" + (", ".join(added) if added else "无（schema 已最新）"))

    # 硬校验：表存在性 + 关键列齐备
    conn = connect()
    try:
        tables = {r[0] for r in conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table'"
        ).fetchall()}
        problems: list[str] = []
        for t in _REQUIRED_TABLES:
            if t not in tables:
                problems.append(f"缺表 {t}")
        for t, need in _REQUIRED_COLUMNS.items():
            if t in tables:
                have = {r[1] for r in conn.execute(f"PRAGMA table_info({t})").fetchall()}
                miss = need - have
                if miss:
                    problems.append(f"{t} 缺列 {sorted(miss)}")
    finally:
        conn.close()

    if problems:
        print("校验失败：")
        for p in problems:
            print("  -", p)
        sys.exit(1)
    print("校验：社区表 + 关键列齐备 OK")


if __name__ == "__main__":
    main()
