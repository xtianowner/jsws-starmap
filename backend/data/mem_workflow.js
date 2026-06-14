export const meta = {
  name: 'jsws-faction-membership',
  description: '把角色分配到主属势力(set faction_id)，写 mem_out/out_<n>.jsonl',
  phases: [{ title: 'mem', detail: '4 agent 各归属一批角色' }],
}

const DIR = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend/data/mem_out'
const BE = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend'

const RET = {
  type: 'object',
  properties: { batch: { type: 'number' }, assigned: { type: 'number' },
    status: { type: 'string', enum: ['ok', 'failed'] } },
  required: ['batch', 'status'],
}

function prompt(n) {
  const off = n * 22
  return `你为"绝世无双"(电竞校园小说)给角色分配【主属势力】。每个角色只设一个最主要的归属(faction_id)。

1) Read ${BE}/data/fac_ref.json —— 可选势力 [{id,name,type}]（战队/学校/社团/家族/阵营，166个）。
2) 取你这批 22 个角色(cwd=${BE})：
   conda run -n base python -c "
   import json
   from jsws.store.db import connect
   c=connect()
   rows=c.execute('SELECT id,canonical_name FROM entities WHERE type=\"person\" AND mention_count>=20 ORDER BY mention_count DESC LIMIT 22 OFFSET ${off}').fetchall()
   out=[]
   for r in rows:
       rels=[dict(x) for x in c.execute('SELECT rel_type,description,COALESCE(d.canonical_name,s.canonical_name) n FROM relations rr LEFT JOIN entities d ON rr.dst_id=d.id AND rr.src_id=? LEFT JOIN entities s ON rr.src_id=s.id AND rr.dst_id=? WHERE rr.src_id=? OR rr.dst_id=? ORDER BY rr.weight DESC LIMIT 12',(r['id'],r['id'],r['id'],r['id'])) if x['n']]
       out.append({'id':r['id'],'name':r['canonical_name'],'rels':rels})
   print(json.dumps(out,ensure_ascii=False))
   "
3) 对每个角色，结合其关系(队友/隶属/亲属指向)和你对剧情的理解，判定其【最主要归属】是哪个势力(从 fac_ref 选 id)：
   - 优先具体：战队/家族/神秘组织 > 学校 > 泛阵营。例：夏新/张峰/曾俊/吴子文/祝晓松→江南大学(电竞校队)；夏婠婠/夏剑星/傲因/祸斗/商羊/修蛇→弑神会或夏家；冷家人→冷家。
   - grep 原文佐证可选：grep -m6 '角色名' ${BE}/data/all.txt
   - 实在判不准就不分配(跳过)。
4) Write 到 ${DIR}/out_${n}.jsonl，每行 {"entity_id":角色id,"faction_id":势力id}。只写能确定的。

返回 {batch:${n}, assigned:分配数, status}。`
}

phase('mem')
const res = await parallel(
  [0, 1, 2, 3].map((n) => () => agent(prompt(n), { label: `mem:${n}`, phase: 'mem', model: 'sonnet', schema: RET }))
)
return res.filter(Boolean)
