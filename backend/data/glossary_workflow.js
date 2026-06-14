export const meta = {
  name: 'jsws-glossary-expand',
  description: '扩充世界观术语表(避开已有)，写 gloss_out/out_<n>.jsonl',
  phases: [{ title: 'gloss', detail: '2 agent 各扩一组术语' }],
}

const DIR = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend/data/gloss_out'
const BE = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend'

const RET = {
  type: 'object',
  properties: { batch: { type: 'number' }, count: { type: 'number' },
    status: { type: 'string', enum: ['ok', 'failed'] } },
  required: ['batch', 'status'],
}

const TOPICS = [
  { n: 0, focus: '英雄联盟相关：英雄(劫/薇恩/卡特/锤石等本书提到的)、位置(ADC/打野/中单/辅助)、核心机制(五杀/solo/补刀/野区/大龙)' },
  { n: 1, focus: '本书专有：战队/俱乐部、电竞赛事体系(校园赛/职业联赛/全国赛)、暗线组织(弑神会等)、关键道具/称号/势力黑话' },
]

function prompt(t) {
  return `你为"绝世无双"(LOL电竞小说)扩充【世界观术语表】。聚焦：${t.focus}。

1) 先看已有术语避免重复：
   conda run -n base python -c "from jsws.store.db import connect;print([r['title'] for r in connect().execute(\"SELECT title FROM worldview WHERE section='glossary'\")])"
2) 结合你对 LOL 电竞的常识 + 本书语境，产出 25-35 条【新】术语(不与已有重复)，每条：term(词)、category(类别)、desc(一句话解释，贴合本书)。
3) Write 到 ${DIR}/out_${t.n}.jsonl，每行 {"term":"词","category":"类别","desc":"解释"}。引号转义或用中文「」，确保合法 JSON。
返回 {batch:${t.n}, count:词条数, status}。cwd 用 ${BE}。`
}

phase('gloss')
const res = await parallel(
  TOPICS.map((t) => () => agent(prompt(t), { label: `gloss:${t.n}`, phase: 'gloss', model: 'sonnet', schema: RET }))
)
return res.filter(Boolean)
