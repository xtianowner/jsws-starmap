"""台词归属（本地·免费·全书）：把对话归属到已知规范人物 → dialogues 表。

为角色 Agent 提供真实台词语料（口吻建模）。做法 = 别名锚定：用已知人物别名表
构造 `(别名)(神态)?(说话动词)“台词”` 与其反序模式，精确归属，避免正则误切人名。

    python -m jsws.pipeline.dialogue_attrib
"""
from __future__ import annotations

import re

from jsws.pipeline.resolve import load_alias_map
from jsws.store.db import connect

MANNER = (r"(?:微微|缓缓|淡淡|冷冷|嘿嘿|哈哈|呵呵|苦|干|冷|沉|轻|低|急|忙|怒|笑着|笑了笑|笑|"
          r"想了想|点头|摇头|皱眉|叹了口气|叹|沉吟|无奈|认真|郑重|好奇|疑惑|不解|淡然|不屑)*")
VERB = (r"(?:说道|问道|笑道|喊道|叫道|答道|回道|冷笑道|沉声道|轻声道|低声道|怒道|喝道|"
        r"嘟囔道|嘀咕道|解释道|开口道|继续道|心道|说|道)")


def _build_re(aliases: list[str]):
    alt = "|".join(re.escape(a) for a in sorted(aliases, key=len, reverse=True))
    pre = re.compile(rf"({alt})\s*{MANNER}\s*{VERB}[，。：、]?\s*[“\"]([^”\"]{{1,80}})[”\"]")
    post = re.compile(rf"[”\"]\s*({alt})\s*{MANNER}\s*{VERB}")
    return pre, post


def run() -> None:
    conn = connect()
    amap = load_alias_map(conn)
    pre, post = _build_re(list(amap.keys()))
    rows = conn.execute("SELECT id, content FROM chapters ORDER BY id").fetchall()
    n = 0
    with conn:
        conn.execute("DELETE FROM dialogues")
        for ch in rows:
            seen = set()
            for m in pre.finditer(ch["content"]):
                eid, line = amap.get(m.group(1)), m.group(2).strip()
                key = (eid, line)
                if eid and line and key not in seen:
                    seen.add(key)
                    conn.execute("INSERT INTO dialogues(entity_id,chapter_id,line) VALUES (?,?,?)",
                                 (eid, ch["id"], line))
                    n += 1
    by = conn.execute(
        "SELECT e.canonical_name, COUNT(*) c FROM dialogues d "
        "JOIN entities e ON e.id=d.entity_id GROUP BY d.entity_id ORDER BY c DESC LIMIT 12"
    ).fetchall()
    conn.close()
    print(f"归属台词: {n}")
    for r in by:
        print(f"  {r['c']:>4}  {r['canonical_name']}")


if __name__ == "__main__":
    run()
