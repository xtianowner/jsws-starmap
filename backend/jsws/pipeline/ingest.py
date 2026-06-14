"""切章入库：把 all.txt 按 `第N章 标题` 切分写入 chapters 表。

无需 LLM，可立即运行验证管线第一段：
    python -m jsws.pipeline.ingest
"""
from __future__ import annotations

import re
from pathlib import Path

from jsws.store.db import connect, init_db

RAW_PATH = Path(__file__).resolve().parents[2] / "data" / "all.txt"

# 行首的 “第N章  标题”，N 支持阿拉伯数字与中文数字
CHAPTER_RE = re.compile(r"^\s*第([0-9一二三四五六七八九十百千零两]+)章\s*(.*)$")

_CN = {"零": 0, "一": 1, "二": 2, "两": 2, "三": 3, "四": 4, "五": 5,
       "六": 6, "七": 7, "八": 8, "九": 9}


def _cn2num(s: str) -> int:
    """中文数字转 int（覆盖到万级，章节够用）。纯阿拉伯数字直接 int。"""
    if s.isdigit():
        return int(s)
    total, unit, num = 0, 1, 0
    for ch in reversed(s):
        if ch in _CN:
            num = _CN[ch]
            total += num * unit
        elif ch == "十":
            unit = 10
            if total == 0:
                total = 10
        elif ch == "百":
            unit = 100
        elif ch == "千":
            unit = 1000
    return total or -1


def split_chapters(text: str):
    """yield (idx, title, content)。"""
    lines = text.splitlines()
    cur_idx, cur_title, buf = None, None, []
    for line in lines:
        m = CHAPTER_RE.match(line)
        if m:
            if cur_idx is not None:
                yield cur_idx, cur_title, "\n".join(buf).strip()
            cur_idx = _cn2num(m.group(1))
            cur_title = m.group(2).strip()
            buf = []
        elif cur_idx is not None:
            buf.append(line)
    if cur_idx is not None:
        yield cur_idx, cur_title, "\n".join(buf).strip()


def run() -> None:
    init_db()
    text = RAW_PATH.read_text(encoding="utf-8", errors="ignore")
    conn = connect()
    n = 0
    with conn:
        conn.execute("DELETE FROM chapters")
        for idx, title, content in split_chapters(text):
            if idx < 0 or not content:
                continue
            conn.execute(
                "INSERT OR REPLACE INTO chapters(id,title,content,char_count) "
                "VALUES (?,?,?,?)",
                (idx, title, content, len(content)),
            )
            n += 1
    total = conn.execute("SELECT COUNT(*), SUM(char_count) FROM chapters").fetchone()
    conn.close()
    print(f"入库章节: {n}  总字数: {total[1]:,}")


if __name__ == "__main__":
    run()
