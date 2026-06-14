export const meta = {
  name: 'jsws-faction-relations',
  description: '识别势力之间的关系(对抗/联盟/同源/隶属)，写 facrel_out/out.jsonl',
  phases: [{ title: 'facrel', detail: '2 agent 识别势力间关系' }],
}

const DIR = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend/data/facrel_out'
const BE = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend'

const RET = {
  type: 'object',
  properties: { batch: { type: 'number' }, count: { type: 'number' },
    status: { type: 'string', enum: ['ok', 'failed'] } },
  required: ['batch', 'status'],
}

const FOCUS = [
  { n: 0, f: '电竞战队/学校校队之间的【对抗】关系(赛场对手、宿敌)，如江南大学 vs 各对手校队/战队' },
  { n: 1, f: '家族/暗线组织之间的【联盟/敌对/同源/隶属】关系，如夏家与弑神会(同源)、各大家族之间的格局' },
]

function prompt(t) {
  return `你为"绝世无双"(电竞小说)识别【势力之间的关系】。聚焦：${t.f}。cwd=${BE}。

1) Read ${BE}/data/facrel_ref.json —— 有成员的势力 [{id,name,type}]（30个）。
2) 结合你对剧情的理解 + grep 原文佐证(${BE}/data/all.txt)，找出这些势力【两两之间】明确的关系：
   类型用：对抗 / 宿敌 / 联盟 / 同源 / 隶属 / 敌对。只列【有据可查、明确】的，别臆造。
3) Write 到 ${DIR}/out_${t.n}.jsonl，每行 {"src":"势力名","dst":"势力名","type":"关系类型","desc":"一句话依据"}。
   src/dst 用 facrel_ref 里的确切 name。引号转义。
返回 {batch:${t.n}, count:条数, status}。`
}

phase('facrel')
const res = await parallel(
  FOCUS.map((t) => () => agent(prompt(t), { label: `facrel:${t.n}`, phase: 'facrel', model: 'sonnet', schema: RET }))
)
return res.filter(Boolean)
