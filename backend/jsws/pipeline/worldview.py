"""世界观骨架（Stage F）：从已抽取的结构化真相源派生「卷篇 arcs」与「势力 factions」。

契约见 docs/design/contracts.md 第 6 节：
- 卷篇：扫 chapters.title 含"篇"的标记 + 章节区间推断 arcs（写 arcs 表，回填 chapters.arc_id）。
  本作正文为纵切长篇，"篇"标记稀疏（仅个位数），故以显式"篇"标记为边界种子，
  其余按剧情粗分为占位 arc（每段标 [占位] 于 summary），保证 arcs 表非空且可用。
- 势力：type='org' 的实体 + 标题/正文"战队/俱乐部/电竞社/公会/联盟"线索 → factions 骨架，
  并把对应 org 实体的 entities.faction_id 回填到所属 faction。

纯本地派生，不调用 LLM（确定性、可重跑、免费）。幂等：重跑前清空 arcs / factions 并重置外键。

    python -m jsws.pipeline.worldview
"""
from __future__ import annotations

from jsws.store.db import connect

# ── 势力识别线索 ────────────────────────────────────────────────────────────
# 标题/正文出现这些词时，相关 org 实体视为势力（战队/社团/赛事阵营骨架）
FACTION_KEYWORDS = ("战队", "俱乐部", "电竞社", "公会", "联盟", "联赛", "赛区", "战院", "社")

# org 实体名命中这些后缀/子串 → 推断 faction.type
FACTION_TYPE_RULES = (
    ("战队", "战队"),
    ("俱乐部", "战队"),
    ("电竞社", "社团"),
    ("社", "社团"),
    ("大学", "学校"),
    ("学", "学校"),
    ("寝室", "宿舍"),
    ("便利店", "商铺"),
    ("会", "阵营"),
)

# 占位 arc 的粗分段：以剧情阶段命名（纵切电竞成长线），覆盖全章节区间。
# (相对起点比例, 相对终点比例, 标题) —— 实际边界按章节 id min/max 缩放，并被显式"篇"标记修正。
PLACEHOLDER_PHASES = (
    "高中电竞起步篇",
    "校园战队成型篇",
    "大学赛场进阶篇",
    "职业联赛争锋篇",
    "巅峰对决终章篇",
)


def _clear(conn) -> None:
    """幂等重跑：先解绑外键再清表，避免 FK 约束阻塞。"""
    conn.execute("UPDATE chapters SET arc_id = NULL")
    conn.execute("UPDATE entities SET faction_id = NULL")
    conn.execute("DELETE FROM arcs")
    conn.execute("DELETE FROM factions")


# ── 卷篇 arcs ────────────────────────────────────────────────────────────────
def _explicit_arc_boundaries(conn) -> list[dict]:
    """扫 chapters.title 含"篇"的标记，作为显式 arc 起点。"""
    rows = conn.execute(
        "SELECT id, title FROM chapters WHERE title LIKE '%篇%' ORDER BY id"
    ).fetchall()
    return [{"start": r["id"], "title": (r["title"] or "").strip()} for r in rows]


def build_arcs(conn) -> int:
    """构建 arcs 并回填 chapters.arc_id。返回写入的 arc 行数。

    策略：取全部章节 id（升序）。先按 PLACEHOLDER_PHASES 把章节区间均分为若干占位段，
    再把显式"篇"标记作为额外边界插入（标记所在章起，开一个新 arc，沿用标记标题）。
    最终每个 arc 写 start/end_chapter，并把落在区间内的章节回填 arc_id。
    """
    ch_ids = [r["id"] for r in conn.execute("SELECT id FROM chapters ORDER BY id").fetchall()]
    if not ch_ids:
        return 0

    explicit = _explicit_arc_boundaries(conn)
    explicit_starts = {e["start"]: e["title"] for e in explicit}

    n = len(ch_ids)
    n_phases = max(1, min(len(PLACEHOLDER_PHASES), n))
    # 占位段的起点（在 ch_ids 索引上均分）
    phase_start_idx = [round(i * n / n_phases) for i in range(n_phases)]

    # 汇总所有边界起点 chapter id：占位段起点 + 显式"篇"标记起点
    boundary_starts: dict[int, str | None] = {}
    for k, idx in enumerate(phase_start_idx):
        cid = ch_ids[idx]
        boundary_starts.setdefault(cid, PLACEHOLDER_PHASES[k])
    for cid, title in explicit_starts.items():
        # 显式标记优先用其真实标题
        boundary_starts[cid] = title

    ordered = sorted(boundary_starts.items())  # [(start_cid, title)]
    arcs: list[dict] = []
    for i, (start_cid, title) in enumerate(ordered):
        end_cid = (ordered[i + 1][0] - 1) if i + 1 < len(ordered) else ch_ids[-1]
        # end 应落在真实存在的章节上：取 <= end_cid 的最大章节
        is_placeholder = start_cid not in explicit_starts
        if title is None:
            title = f"第{i + 1}卷"
            is_placeholder = True
        arcs.append({
            "title": title,
            "start": start_cid,
            "end": end_cid,
            "placeholder": is_placeholder,
        })

    written = 0
    for a in arcs:
        if a["placeholder"]:
            summary = (f"[占位] 剧情粗分卷篇（章 {a['start']}–{a['end']}）。"
                       f"原文纵切长篇，显式「篇」标记稀疏，故按故事阶段占位划分，供概览用。")
        else:
            summary = (f"显式「篇」标记卷篇（章 {a['start']} 起，至 {a['end']}），"
                       f"标题取自正文章节标记。")
        cur = conn.execute(
            "INSERT INTO arcs(title, start_chapter, end_chapter, summary) VALUES (?,?,?,?)",
            (a["title"], a["start"], a["end"], summary),
        )
        arc_id = cur.lastrowid
        conn.execute(
            "UPDATE chapters SET arc_id=? WHERE id BETWEEN ? AND ?",
            (arc_id, a["start"], a["end"]),
        )
        written += 1
    return written


# ── 势力 factions ────────────────────────────────────────────────────────────
def _infer_type(name: str) -> str:
    for sub, typ in FACTION_TYPE_RULES:
        if sub in name:
            return typ
    return "阵营"


def _title_keyword_orgs(conn) -> set[str]:
    """从含势力关键词的章节标题里捞 org 名（弱信号，主要靠 type='org' 实体）。"""
    hits: set[str] = set()
    rows = conn.execute("SELECT title FROM chapters WHERE title IS NOT NULL").fetchall()
    org_names = [r["canonical_name"] for r in
                 conn.execute("SELECT canonical_name FROM entities WHERE type='org'").fetchall()]
    for r in rows:
        t = r["title"]
        for nm in org_names:
            if nm and nm in t:
                hits.add(nm)
    return hits


def build_factions(conn) -> int:
    """把 type='org' 实体提升为 factions 骨架，并回填 entities.faction_id。返回 faction 行数。

    入选规则（任一即可）：
      a) 实体名命中势力关键词（战队/俱乐部/电竞社/公会/联盟…）；
      b) 实体在含势力关键词的章节标题中被点名；
      c) 兜底：所有 type='org' 实体都纳入（org 即组织，构成世界观阵营骨架）。
    """
    orgs = conn.execute(
        "SELECT id, canonical_name, summary, mention_count, first_chapter, last_chapter "
        "FROM entities WHERE type='org' ORDER BY mention_count DESC, id"
    ).fetchall()
    if not orgs:
        return 0

    title_hits = _title_keyword_orgs(conn)
    written = 0
    for o in orgs:
        name = o["canonical_name"]
        kw_hit = any(k in name for k in FACTION_KEYWORDS)
        title_hit = name in title_hits
        # 兜底纳入：org 即视为势力骨架
        ftype = _infer_type(name)
        flag = []
        if kw_hit:
            flag.append("关键词命中")
        if title_hit:
            flag.append("标题点名")
        if not flag:
            flag.append("org实体兜底")
        span = ""
        if o["first_chapter"] or o["last_chapter"]:
            span = f"（章 {o['first_chapter'] or '?'}–{o['last_chapter'] or '?'}，提及 {o['mention_count']}）"
        base = (o["summary"] or "").strip()
        summary = f"{base + '；' if base else ''}势力骨架：{ '/'.join(flag) }{span}。"
        cur = conn.execute(
            "INSERT OR IGNORE INTO factions(name, type, summary) VALUES (?,?,?)",
            (name, ftype, summary),
        )
        fid = cur.lastrowid
        if not fid:  # 已存在（理论上不会，重跑前已清空）
            row = conn.execute("SELECT id FROM factions WHERE name=?", (name,)).fetchone()
            fid = row["id"] if row else None
        if fid:
            # 回填该 org 实体自身归属
            conn.execute("UPDATE entities SET faction_id=? WHERE id=?", (fid, o["id"]))
            written += 1
    return written


def run() -> None:
    conn = connect()
    try:
        with conn:
            _clear(conn)
            n_arcs = build_arcs(conn)
            n_fac = build_factions(conn)
        # 自检统计
        arc_n = conn.execute("SELECT COUNT(*) n FROM arcs").fetchone()["n"]
        fac_n = conn.execute("SELECT COUNT(*) n FROM factions").fetchone()["n"]
        ch_bound = conn.execute(
            "SELECT COUNT(*) n FROM chapters WHERE arc_id IS NOT NULL"
        ).fetchone()["n"]
        ent_bound = conn.execute(
            "SELECT COUNT(*) n FROM entities WHERE faction_id IS NOT NULL"
        ).fetchone()["n"]
        print(f"arcs 写入 {n_arcs} 行（表内 {arc_n}），回填 chapters.arc_id {ch_bound} 章")
        print(f"factions 写入 {n_fac} 行（表内 {fac_n}），回填 entities.faction_id {ent_bound} 个")
        print("arcs 列表：")
        for a in conn.execute(
            "SELECT title, start_chapter, end_chapter FROM arcs ORDER BY start_chapter"
        ).fetchall():
            print(f"  [{a['start_chapter']:>4}-{a['end_chapter']:>4}] {a['title']}")
        print("factions 列表：")
        for f in conn.execute("SELECT name, type FROM factions ORDER BY id").fetchall():
            print(f"  ({f['type']}) {f['name']}")
    finally:
        conn.close()


if __name__ == "__main__":
    run()
