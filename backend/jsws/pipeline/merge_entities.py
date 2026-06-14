"""实体合并：把"别名被拆成独立实体"的情况并回规范实体。可复用。

    python -m jsws.pipeline.merge_entities 夏夜 夜夜 [更多别名实体...]

把后面的 loser 实体并入第一个 survivor：迁移 relations/mentions/dialogues/
event_participants，loser 名转为 survivor 的别名，累加计数，删除 loser。
处理唯一约束冲突（去重）与自环。
"""
from __future__ import annotations

import sys

from jsws.store.db import connect


def merge(conn, survivor: str, loser: str) -> str:
    s = conn.execute("SELECT id FROM entities WHERE canonical_name=?", (survivor,)).fetchone()
    l = conn.execute("SELECT id,speak_count,mention_count FROM entities WHERE canonical_name=?", (loser,)).fetchone()
    if not s:
        return f"survivor {survivor} 不存在，跳过"
    if not l:
        return f"loser {loser} 不存在，跳过"
    sid, lid = s["id"], l["id"]
    if sid == lid:
        return f"{survivor}=={loser} 同一实体，跳过"

    # 关系：先把 loser 端改到 survivor，去重(唯一约束)与自环靠 IGNORE+清理
    conn.execute("UPDATE OR IGNORE relations SET src_id=? WHERE src_id=?", (sid, lid))
    conn.execute("UPDATE OR IGNORE relations SET dst_id=? WHERE dst_id=?", (sid, lid))
    # 删残留/自环关系前，先删其证据(避免 FK 约束失败)
    conn.execute("DELETE FROM relation_evidence WHERE relation_id IN "
                 "(SELECT id FROM relations WHERE src_id=? OR dst_id=? OR src_id=dst_id)", (lid, lid))
    conn.execute("DELETE FROM relations WHERE src_id=? OR dst_id=?", (lid, lid))   # 残留冲突行
    conn.execute("DELETE FROM relations WHERE src_id=dst_id")                       # 自环

    # 提及 / 台词 / 事件参与者
    conn.execute("UPDATE mentions SET entity_id=? WHERE entity_id=?", (sid, lid))
    conn.execute("UPDATE dialogues SET entity_id=? WHERE entity_id=?", (sid, lid))
    conn.execute("UPDATE OR IGNORE event_participants SET entity_id=? WHERE entity_id=?", (sid, lid))
    conn.execute("DELETE FROM event_participants WHERE entity_id=?", (lid,))

    # 别名：loser 的别名 + loser 名 → survivor
    conn.execute("UPDATE OR IGNORE aliases SET entity_id=? WHERE entity_id=?", (sid, lid))
    conn.execute("DELETE FROM aliases WHERE entity_id=?", (lid,))
    conn.execute("INSERT OR IGNORE INTO aliases(entity_id,alias,source) VALUES (?,?, 'manual')", (sid, loser))

    # 计数累加 + 删除 loser
    conn.execute("UPDATE entities SET speak_count=speak_count+?, mention_count=mention_count+? WHERE id=?",
                 (l["speak_count"], l["mention_count"], sid))
    conn.execute("DELETE FROM profiles WHERE entity_id=?", (lid,))
    conn.execute("DELETE FROM entities WHERE id=?", (lid,))
    return f"✓ {loser}(id{lid}) 已并入 {survivor}(id{sid})"


def run(survivor: str, losers: list[str]) -> None:
    conn = connect()
    with conn:
        for lo in losers:
            print(merge(conn, survivor, lo))
    conn.close()


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("用法: python -m jsws.pipeline.merge_entities <规范名> <别名实体1> [别名实体2...]")
        sys.exit(1)
    run(sys.argv[1], sys.argv[2:])
