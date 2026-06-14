-- jsws 社区层 schema（鉴权 / 评论 / 众包纠错 / 通知）
-- 这些表早期 ad-hoc 建立、未纳入 schema.sql；此文件作为规范真相源 + 新库可复现路径。
-- 应用入口：jsws.store.db.init_db()（基础 schema.sql → reconcile_columns 补旧库缺列 → 本文件）。
-- 本文件的 CREATE 已含【全部列】（含 review_note）；新库走 CREATE 即可拿到完整列。
-- 但 CREATE TABLE IF NOT EXISTS 改不动【已存在】的旧表——旧库缺列由 db.reconcile_columns 的 ALTER 探测补齐
--   （SQLite 的 ALTER ADD COLUMN 无 IF NOT EXISTS，需 Python 探测 pragma）。
-- ⚠ 加列时两处需同步：本文件对应 CREATE 的内联列定义 + db.py 的 _EXPECTED_COLUMNS。

-- 用户
CREATE TABLE IF NOT EXISTS users (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    username     TEXT UNIQUE NOT NULL,
    pw_hash      TEXT NOT NULL,
    display_name TEXT,
    role         TEXT DEFAULT 'user',          -- user / mod / admin
    created_at   TEXT DEFAULT (datetime('now'))
);

-- 评论（楼中楼，挂在 entity/event/relation/arc/faction 上）
CREATE TABLE IF NOT EXISTS comments (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL REFERENCES users(id),
    target_type TEXT NOT NULL,                 -- entity / event / relation / arc / faction
    target_id   INTEGER NOT NULL,
    parent_id   INTEGER REFERENCES comments(id),
    body        TEXT NOT NULL,
    created_at  TEXT DEFAULT (datetime('now')),
    deleted     INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_comments_target ON comments(target_type, target_id, deleted);

-- 评论赞同票（只赞不踩，一人一评一票）[R8 新增]
CREATE TABLE IF NOT EXISTS comment_votes (
    comment_id INTEGER NOT NULL REFERENCES comments(id),
    user_id    INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT DEFAULT (datetime('now')),
    PRIMARY KEY (comment_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_comment_votes_comment ON comment_votes(comment_id);

-- 众包纠错建议（审核采纳后按白名单写回知识库）
CREATE TABLE IF NOT EXISTS suggestions (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id        INTEGER NOT NULL REFERENCES users(id),
    target_type    TEXT NOT NULL,              -- relation / profile / entity / event / general
    target_id      INTEGER,
    field          TEXT,                       -- rel_type / summary / personality ...
    current_value  TEXT,
    proposed_value TEXT NOT NULL,
    reason         TEXT,
    status         TEXT DEFAULT 'pending',     -- pending / accepted / rejected
    reviewer_id    INTEGER REFERENCES users(id),
    review_note    TEXT,                       -- 审核理由（驳回/采纳说明，回传给提交者）[R2 新增]
    chapter_ref    TEXT,                       -- 证据章节号（呼应"剧情结论必须带原文证据"）[R9 新增]
    quote          TEXT,                       -- 原文引用片段，审核据此判定 [R9 新增]
    reviewed_at    TEXT,
    created_at     TEXT DEFAULT (datetime('now'))
);

-- 站内通知（采纳/驳回反馈闭环；未来可扩 comment_reply / mention 等）[R2 新增]
CREATE TABLE IF NOT EXISTS notifications (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id),   -- 接收者
    type       TEXT NOT NULL,                            -- suggestion_reviewed | ...
    ref_type   TEXT,                                     -- suggestion / comment ...
    ref_id     INTEGER,
    title      TEXT NOT NULL,                            -- 已渲染中文标题
    body       TEXT,                                     -- 已渲染中文正文（含审核理由/影响）
    read       INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read);

-- 审核/治理审计日志（只追加，不覆写）：采纳写回前快照 + 驳回/删评论/提权留痕 [R5 新增]
CREATE TABLE IF NOT EXISTS moderation_log (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    action          TEXT NOT NULL,                  -- suggestion_accept / suggestion_reject / comment_delete / role_change
    target_kind     TEXT NOT NULL,                  -- suggestion / comment / user
    target_id       INTEGER,
    actor_id        INTEGER REFERENCES users(id),   -- 操作者（reviewer/admin）
    reason          TEXT,                           -- 审核理由 / 提权说明
    snapshot_before TEXT,                           -- 写回/删除前的旧值快照(JSON)，供回溯/回滚
    created_at      TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_modlog_target ON moderation_log(target_kind, target_id);
