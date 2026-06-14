export const meta = {
  name: 'jsws-faction-enrich',
  description: 'Claude 深化关键势力摘要(读名+grep原文)，写 fac_out/out_<n>.jsonl',
  phases: [{ title: 'fac', detail: '3 agent 各深化一批势力' }],
}

const DIR = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend/data/fac_out'
const BE = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend'

const RET = {
  type: 'object',
  properties: { batch: { type: 'number' }, count: { type: 'number' },
    status: { type: 'string', enum: ['ok', 'failed'] } },
  required: ['batch', 'status'],
}

function prompt(n) {
  const off = n * 7
  return `你为"绝世无双"(电竞校园小说)深化【势力档案摘要】。当前摘要是占位垃圾("势力骨架…")，要换成基于原文的真实简介。

1) 取你这批势力(cwd=${BE}，conda run -n base python)：
   conda run -n base python -c "
   import json
   from jsws.store.db import connect
   c=connect()
   rows=c.execute('SELECT id,name,type FROM factions WHERE EXISTS(SELECT 1 FROM entities e WHERE e.faction_id=factions.id) AND (summary IS NULL OR summary LIKE \"势力骨架%\") ORDER BY id LIMIT 7 OFFSET ${off}').fetchall()
   members=lambda fid:[x[\"canonical_name\"] for x in c.execute(\"SELECT canonical_name FROM entities WHERE faction_id=?\",(fid,))]
   print(json.dumps([{**dict(r),\"members\":members(r[\"id\"])} for r in rows],ensure_ascii=False))
   "
2) 对每个势力，grep 原文了解它是什么(战队/学校/家族/组织)、有何特点、关键人物：
   grep -m 8 '势力名' ${BE}/data/all.txt
   弑神会=神秘暗杀组织; 各"家"=家族; 各学院/大学=电竞校队; 电竞社=校内电竞社团。
3) 为每个写一段 **50-90 字** 的真实简介(它是什么、在故事里的角色/特点、关键成员或对立面)。
4) Write 到 ${DIR}/out_${n}.jsonl，每行 {"id":势力id,"summary":"真实简介"}。引号用中文「」或转义，确保合法 JSON。

返回 {batch:${n}, count:写出条数, status}。`
}

phase('fac')
const res = await parallel(
  [0, 1, 2].map((n) => () => agent(prompt(n), { label: `fac:${n}`, phase: 'fac', model: 'sonnet', schema: RET }))
)
return res.filter(Boolean)
