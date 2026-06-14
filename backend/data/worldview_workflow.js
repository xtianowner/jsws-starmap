export const meta = {
  name: 'jsws-worldview',
  description: '完善世界观：总览 + 术语表 + 势力清洗，写 worldview_out/*.json',
  phases: [{ title: 'world', detail: '3 路：overview / glossary / factions' }],
}

const DIR = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend/data/worldview_out'
const BE = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend'

const RET = {
  type: 'object',
  properties: { task: { type: 'string' }, count: { type: 'number' },
    status: { type: 'string', enum: ['ok', 'failed'] } },
  required: ['task', 'status'],
}

const PRE = `你在为"绝世无双"(LOL电竞题材网络小说, 880万字/2294章)构建世界观资料。
后端 cwd=${BE}，用 \`conda run -n base python\` 查数据库(jsws.store.db.connect())。可查表：
entities(canonical_name,type,importance,mention_count) · arcs(title,start_chapter,end_chapter,summary)
factions(id,name,type,summary) · events · dialogues。写出合法 JSON(引号用中文「」或转义)。`

const TASKS = [
  { key: 'overview', prompt: `${PRE}

【任务】世界观总览。读 arcs(7卷已有丰富摘要) + 主要 entities + factions，梳理出这部小说的世界观设定，写成 4-6 个板块。
查询示例：conda run -n base python -c "from jsws.store.db import connect;c=connect();import json;print(json.dumps({'arcs':[dict(r) for r in c.execute('SELECT title,summary FROM arcs ORDER BY start_chapter')],'factions':[dict(r) for r in c.execute('SELECT name,type FROM factions ORDER BY (SELECT COUNT(*) FROM entities e WHERE e.faction_id=factions.id) DESC LIMIT 30')]},ensure_ascii=False))"
板块建议：① 世界基调(校园→职业的电竞江湖+暗线势力) ② 电竞体系(校园赛/职业联赛/战队) ③ 暗线势力(弑神会等神秘组织) ④ 家族/阵营 ⑤ 主线脉络(从草根到巅峰)。每板块 100-180 字，具体、成体系。
Write 到 ${DIR}/overview.json：{"sections":[{"title":"板块名","content":"内容"}, ...]}。返回 {task:"overview",count:板块数,status}。` },

  { key: 'glossary', prompt: `${PRE}

【任务】术语表。提炼这部电竞小说的关键术语，分类整理。
来源：concept/item 类 entities + 高频 org/势力 + 你对 LOL 电竞的常识(英雄/位置/术语) + 原文。
查询：conda run -n base python -c "from jsws.store.db import connect;c=connect();import json;print(json.dumps([dict(r) for r in c.execute('SELECT canonical_name,type FROM entities WHERE type IN (\"concept\",\"item\",\"org\") ORDER BY mention_count DESC LIMIT 40')],ensure_ascii=False))"
产出 24-40 条术语，分类(如：电竞术语/英雄/战队/势力/赛事/关键道具)。每条一句话解释，贴合本书语境。
Write 到 ${DIR}/glossary.json：{"terms":[{"term":"词","category":"类别","desc":"解释"}, ...]}。返回 {task:"glossary",count:词条数,status}。` },

  { key: 'factions', prompt: `${PRE}

【任务】势力清洗。当前 198 个 factions 含噪声(如"家长委员会""校刊部"等非真实势力)。审一遍给出处置。
查询全部：conda run -n base python -c "from jsws.store.db import connect;c=connect();import json;print(json.dumps([{'id':r['id'],'name':r['name'],'type':r['type'],'members':c.execute('SELECT COUNT(*) FROM entities e WHERE e.faction_id=?',(r['id'],)).fetchone()[0]} for r in c.execute('SELECT id,name,type FROM factions')],ensure_ascii=False))"
判断每个：keep(真实战队/俱乐部/学校/家族/神秘组织/重要阵营) 还是 drop(明显非势力的噪声/泛化词/无意义)。
Write 到 ${DIR}/factions.json：{"drop_ids":[要删除的 faction id 列表], "note":"清洗说明"}。保守些：拿不准的保留。返回 {task:"factions",count:drop数,status}。` },
]

phase('world')
const res = await parallel(
  TASKS.map((t) => () => agent(t.prompt, { label: `world:${t.key}`, phase: 'world', model: 'sonnet', schema: RET }))
)
return res.filter(Boolean).map((r) => ({ task: r.task, count: r.count, status: r.status }))
