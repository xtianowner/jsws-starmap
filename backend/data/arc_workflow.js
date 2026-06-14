export const meta = {
  name: 'jsws-arc-enrich',
  description: 'Claude 并行深化 7 卷篇摘要(世界线)，写 out_arc_<id>.json',
  phases: [{ title: 'arcs', detail: '每卷一个 agent，读事件深写摘要' }],
}

const DIR = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend/data/arcs_out'
const ARC_IDS = [1, 2, 3, 4, 5, 6, 7]

const RET = {
  type: 'object',
  properties: { arc_id: { type: 'number' }, title: { type: 'string' },
    status: { type: 'string', enum: ['ok', 'failed'] } },
  required: ['arc_id', 'status'],
}

function prompt(aid) {
  return `你是"绝世无双"(电竞小说)的卷篇编纂者。把第 ${aid} 卷的摘要从干瘪扩写成有信息量、抓得住主线的卷篇导读。

1) 取该卷数据(在 ${DIR} 上一级的 backend 下用 conda run -n base python 跑)：
   conda run -n base python -c "
   import json
   from jsws.store.db import connect
   c=connect()
   a=c.execute('SELECT id,title,start_chapter,end_chapter,summary FROM arcs WHERE id=${aid}').fetchone()
   lo,hi=a['start_chapter'],a['end_chapter']
   evs=[dict(r) for r in c.execute('SELECT title,summary,type FROM events WHERE chapter_id BETWEEN ? AND ? AND importance=\"high\" ORDER BY seq LIMIT 50',(lo,hi))]
   chars=[r['canonical_name'] for r in c.execute('SELECT en.canonical_name FROM mentions m JOIN entities en ON en.id=m.entity_id WHERE m.chapter_id BETWEEN ? AND ? AND en.type=\"person\" GROUP BY en.id ORDER BY COUNT(*) DESC LIMIT 14',(lo,hi))]
   print(json.dumps({'arc':dict(a),'events':evs,'chars':chars},ensure_ascii=False))
   "
   解析它的 stdout(JSON)。
2) 综合关键事件流 + 登场人物，写一段 **150-220 字** 的卷篇摘要：交代这一卷的主线脉络(发生了什么、关键转折)、登场的核心人物、这一卷在整部世界线中的作用。要具体、有故事感，不空话。
3) Write 到 ${DIR}/out_arc_${aid}.json，一个 JSON 对象：{"arc_id":${aid},"summary":"丰满后的摘要"}。
   注意：summary 里若用引号请用中文「」或转义，确保是合法 JSON。

返回 {arc_id:${aid}, title:卷名, status}。`
}

phase('arcs')
log(`深化 ${ARC_IDS.length} 卷篇摘要`)
const res = await parallel(
  ARC_IDS.map((id) => () => agent(prompt(id), {
    label: `arc:${id}`, phase: 'arcs', model: 'sonnet', schema: RET,
  }))
)
return res.filter(Boolean).map((r) => ({ arc_id: r.arc_id, status: r.status }))
