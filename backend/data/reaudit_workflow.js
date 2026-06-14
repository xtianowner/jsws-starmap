export const meta = {
  name: 'jsws-reaudit',
  description: '复审近期改动：关系细化准确性 + 势力归属准确性，写 reaudit_out/*.jsonl',
  phases: [{ title: 'reaudit', detail: '2 agent 各审一类' }],
}

const DIR = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend/data/reaudit_out'
const BE = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend'

const RET = {
  type: 'object',
  properties: { task: { type: 'string' }, issues: { type: 'number' },
    status: { type: 'string', enum: ['ok', 'failed'] } },
  required: ['task', 'status'],
}

const TASKS = [
  { key: 'rel', prompt: `你复审"绝世无双"知识库里【关系类型】的准确性(此前把"其它"细化成了具体类型，要查有无误判)。cwd=${BE}。

1) 取一批已细化关系(非其它、有证据)：
   conda run -n base python -c "
   import json
   from jsws.store.db import connect
   c=connect()
   rows=c.execute('SELECT r.id,s.canonical_name a,d.canonical_name b,r.rel_type,r.description FROM relations r JOIN entities s ON r.src_id=s.id JOIN entities d ON r.dst_id=d.id WHERE r.rel_type NOT IN (\"其它\") AND r.description IS NOT NULL ORDER BY r.id LIMIT 80').fetchall()
   print(json.dumps([dict(r) for r in rows],ensure_ascii=False))
   "
2) 逐条看 description 是否支持 rel_type。明显不符的(如 desc 是敌对却标恋人)给修正。保守：拿不准/合理的不动。
3) Write 到 ${DIR}/out_rel.jsonl，每行 {"id":关系id,"type":"修正后类型"}(只写要改的)。返回 {task:"rel",issues:改写数,status}。` },

  { key: 'mem', prompt: `你复审"绝世无双"知识库里【势力归属】的准确性(此前给88角色分配了 faction_id)。cwd=${BE}。

1) 取已分配归属的角色：
   conda run -n base python -c "
   import json
   from jsws.store.db import connect
   c=connect()
   rows=c.execute('SELECT e.id,e.canonical_name name,f.name faction,f.id fid FROM entities e JOIN factions f ON e.faction_id=f.id WHERE e.type=\"person\" ORDER BY e.mention_count DESC').fetchall()
   print(json.dumps([dict(r) for r in rows],ensure_ascii=False))
   "
2) 判断每个角色归属是否合理(结合你对剧情理解 + grep 原文 ${BE}/data/all.txt 佐证)。明显错的(如把反派归到主角战队)给出处置：remove(取消归属) 或 reassign(改到正确势力id)。保守：合理的不动。
3) Write 到 ${DIR}/out_mem.jsonl，每行 {"entity_id":id,"action":"remove"} 或 {"entity_id":id,"action":"reassign","faction_id":新id}。只写要改的。返回 {task:"mem",issues:改动数,status}。` },
]

phase('reaudit')
const res = await parallel(
  TASKS.map((t) => () => agent(t.prompt, { label: `reaudit:${t.key}`, phase: 'reaudit', model: 'sonnet', schema: RET }))
)
return res.filter(Boolean)
