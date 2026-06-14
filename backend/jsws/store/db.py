"""SQLite 连接与初始化。结构化数据的真相源。"""
from __future__ import annotations

import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).resolve().parents[2] / "data" / "jsws.db"
SCHEMA_PATH = Path(__file__).resolve().parent / "schema.sql"
COMMUNITY_SCHEMA_PATH = Path(__file__).resolve().parent / "community_schema.sql"

# 既有社区表的期望列（用于对"早期 ad-hoc 建立"的旧表做幂等列对账）。
# 仅对【已存在】的表补缺列；表不存在时交给 community_schema.sql 全新建（CREATE 已含全列）。
# 注意：SQLite 的 ALTER ADD COLUMN 不支持非常量 DEFAULT，故 created_at 这类只补为可空列。
_EXPECTED_COLUMNS = {
    "users":       [("display_name", "TEXT", None), ("role", "TEXT", "'user'"), ("created_at", "TEXT", None)],
    "comments":    [("parent_id", "INTEGER", None), ("deleted", "INTEGER", "0"), ("created_at", "TEXT", None)],
    "suggestions": [("review_note", "TEXT", None), ("reviewer_id", "INTEGER", None),
                    ("reviewed_at", "TEXT", None), ("status", "TEXT", "'pending'"), ("created_at", "TEXT", None),
                    ("chapter_ref", "TEXT", None), ("quote", "TEXT", None)],
}


def connect(check_same_thread: bool = True) -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=check_same_thread, timeout=30)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")     # 并发写 + 读不互斥
    conn.execute("PRAGMA busy_timeout = 30000")   # 锁等待 30s，避免 database is locked
    return conn


def _table_exists(conn: sqlite3.Connection, table: str) -> bool:
    return conn.execute(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table,)
    ).fetchone() is not None


def reconcile_columns(conn: sqlite3.Connection) -> list[str]:
    """对既有社区表做幂等列对账，修复早期 ad-hoc 表的 schema 漂移。

    必须在 executescript(community_schema.sql) **之前**调用：
    community_schema.sql 会建 `idx_comments_target ON comments(...,deleted)`，
    若旧 comments 缺 deleted 列，executescript 会在该语句中止、其后的 notifications 表静默不建。
    先补齐缺列可避免此中止。只处理已存在的表，新库的表稍后由 CREATE 全新建（已含全列）。
    """
    added: list[str] = []
    for table, cols in _EXPECTED_COLUMNS.items():
        if not _table_exists(conn, table):
            continue
        have = {r[1] for r in conn.execute(f"PRAGMA table_info({table})").fetchall()}
        for col, typ, default in cols:
            if col not in have:
                ddl = f"ALTER TABLE {table} ADD COLUMN {col} {typ}"
                if default is not None:
                    ddl += f" DEFAULT {default}"
                conn.execute(ddl)
                added.append(f"{table}.{col}")
    return added


def init_db() -> list[str]:
    """单一初始化/迁移入口（幂等）：基础 schema → 旧表列对账 → 社区 schema。

    - 新库：两份 schema 的 CREATE ... IF NOT EXISTS 一次建全部表（含全列）。
    - 旧库：CREATE IF NOT EXISTS 对已存在表无副作用；reconcile_columns 补齐缺列。
    返回本次补齐的列名列表（无则空）。
    """
    conn = connect()
    with conn:
        conn.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))          # 基础表
        added = reconcile_columns(conn)                                      # 旧库列漂移（须在建社区索引前）
        conn.executescript(COMMUNITY_SCHEMA_PATH.read_text(encoding="utf-8"))  # 社区表（IF NOT EXISTS）
    conn.close()
    return added


if __name__ == "__main__":
    added = init_db()
    print(f"已初始化 {DB_PATH}")
    print("补齐缺列：" + (", ".join(added) if added else "无（schema 已最新）"))
