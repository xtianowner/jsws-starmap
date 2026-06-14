-- jsws 知识库 schema v2（结构化真相源 → 同步 Neo4j + 向量库）
-- 设计核心：规范实体（canonical）+ 别名归并 + 事件链 + 关系证据 + 台词语料
-- 解决 v1 痛点：跨章同名碎片、噪声实体、泛化"其它"关系、无台词语音建模

-- 章节
CREATE TABLE IF NOT EXISTS chapters (
    id         INTEGER PRIMARY KEY,
    title      TEXT NOT NULL,
    content    TEXT NOT NULL,
    char_count INTEGER NOT NULL,
    arc_id     INTEGER REFERENCES arcs(id),
    extracted  INTEGER NOT NULL DEFAULT 0   -- 断点续跑标记
);

-- 故事卷/篇（赛季/篇章）
CREATE TABLE IF NOT EXISTS arcs (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    title         TEXT NOT NULL,
    start_chapter INTEGER,
    end_chapter   INTEGER,
    summary       TEXT
);

-- 规范实体（唯一真相）：人物/地点/组织/物品/概念
CREATE TABLE IF NOT EXISTS entities (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    canonical_name TEXT NOT NULL UNIQUE,
    type           TEXT NOT NULL,                 -- person|place|org|item|concept
    importance     TEXT NOT NULL DEFAULT 'minor', -- protagonist|major|minor|extra
    summary        TEXT,                          -- 滚动聚合简介
    first_chapter  INTEGER,
    last_chapter   INTEGER,
    mention_count  INTEGER NOT NULL DEFAULT 0,
    speak_count    INTEGER NOT NULL DEFAULT 0,
    faction_id     INTEGER REFERENCES factions(id)
);
CREATE INDEX IF NOT EXISTS idx_entities_type ON entities(type);
CREATE INDEX IF NOT EXISTS idx_entities_importance ON entities(importance);

-- 别名 → 规范实体（提及消解的查找表，是"按谱抽取"的关键）
CREATE TABLE IF NOT EXISTS aliases (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_id INTEGER NOT NULL REFERENCES entities(id),
    alias     TEXT NOT NULL UNIQUE,
    source    TEXT NOT NULL DEFAULT 'llm'         -- speech|llm|manual
);
CREATE INDEX IF NOT EXISTS idx_aliases_entity ON aliases(entity_id);

-- 提及：某实体在某章出现（"某人全部内容"的结构化原子）
CREATE TABLE IF NOT EXISTS mentions (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_id  INTEGER NOT NULL REFERENCES entities(id),
    chapter_id INTEGER NOT NULL REFERENCES chapters(id),
    snippet    TEXT
);
CREATE INDEX IF NOT EXISTS idx_mentions_entity ON mentions(entity_id);

-- 台词：人物真实对白（角色 Agent 语音建模语料，本地抽取，免费）
CREATE TABLE IF NOT EXISTS dialogues (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_id  INTEGER NOT NULL REFERENCES entities(id),
    chapter_id INTEGER NOT NULL REFERENCES chapters(id),
    line       TEXT NOT NULL,
    manner     TEXT                                -- 神态：冷笑/苦笑/怒…
);
CREATE INDEX IF NOT EXISTS idx_dialogues_entity ON dialogues(entity_id);

-- 事件：结构化故事事件（故事链/时间线的节点）
CREATE TABLE IF NOT EXISTS events (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    chapter_id INTEGER NOT NULL REFERENCES chapters(id),
    seq        INTEGER,                            -- 故事顺序（= 章序）
    title      TEXT NOT NULL,
    summary    TEXT,
    type       TEXT,                               -- 比赛|冲突|情感|转折|日常…
    importance TEXT DEFAULT 'minor'
);
CREATE INDEX IF NOT EXISTS idx_events_chapter ON events(chapter_id);

-- 事件参与者
CREATE TABLE IF NOT EXISTS event_participants (
    event_id  INTEGER NOT NULL REFERENCES events(id),
    entity_id INTEGER NOT NULL REFERENCES entities(id),
    role      TEXT,                                -- 主导|参与|对象|在场
    PRIMARY KEY (event_id, entity_id)
);

-- 关系：规范实体间的关联线索（赛博星图的边）
CREATE TABLE IF NOT EXISTS relations (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    src_id        INTEGER NOT NULL REFERENCES entities(id),
    dst_id        INTEGER NOT NULL REFERENCES entities(id),
    rel_type      TEXT NOT NULL,                   -- 师徒|队友|敌对|恋人|亲属|隶属…
    description   TEXT,
    weight        INTEGER NOT NULL DEFAULT 1,
    first_chapter INTEGER,
    UNIQUE (src_id, dst_id, rel_type)
);
CREATE INDEX IF NOT EXISTS idx_relations_src ON relations(src_id);
CREATE INDEX IF NOT EXISTS idx_relations_dst ON relations(dst_id);

-- 关系证据：点击关联线索时可下钻到原文
CREATE TABLE IF NOT EXISTS relation_evidence (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    relation_id INTEGER NOT NULL REFERENCES relations(id),
    chapter_id  INTEGER NOT NULL REFERENCES chapters(id),
    snippet     TEXT
);
CREATE INDEX IF NOT EXISTS idx_relevidence_rel ON relation_evidence(relation_id);

-- 势力/组织（战队/赛事阵营，世界观骨架）
CREATE TABLE IF NOT EXISTS factions (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    name    TEXT NOT NULL UNIQUE,
    type    TEXT,                                  -- 战队|战队|学校|赛事|阵营
    summary TEXT
);

-- 人物画像 + 角色 Agent 系统提示词
CREATE TABLE IF NOT EXISTS profiles (
    entity_id     INTEGER PRIMARY KEY REFERENCES entities(id),
    personality   TEXT,
    traits        TEXT,                            -- JSON：标签/价值观/口头禅
    speech_style  TEXT,                            -- 说话风格（从 dialogues 归纳）
    motivations   TEXT,
    arc_summary   TEXT,                            -- 人物弧光
    system_prompt TEXT,                            -- 角色 Agent 系统提示词
    updated_at    TEXT
);
