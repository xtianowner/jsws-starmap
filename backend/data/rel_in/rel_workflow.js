export const meta = {
  name: 'jsws-rel-refine',
  description: 'Claude 并行把"其它"关系按证据重判为具体类型，写 out_<n>.jsonl',
  phases: [{ title: 'refine', detail: '每片一个 agent 重判关系类型' }],
}

const DIR = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend/data/rel_in'
const N = 7

const RET = {
  type: 'object',
  properties: { batch: { type: 'string' }, refined: { type: 'number' },
    status: { type: 'string', enum: ['ok', 'failed'] } },
  required: ['batch', 'status'],
}

function prompt(idx) {
  const pad = String(idx).padStart(3, '0')
  return `你为"绝世无双"(电竞小说)细化人物关系类型。当前这些关系都被粗标成"其它"，请按证据描述重判为更具体的类型。

1) Read ${DIR}/in_${pad}.json —— [{id,a,b,desc}]，a/b 是两个人物，desc 是这条关系的原文依据。
2) 对每条，依据 desc 判断 a 与 b 的关系，归到最贴切的一类：
   恋人 / 暧昧 / 情敌 / 亲属 / 室友 / 队友 / 同学 / 朋友 / 对手 / 敌对 / 师徒 / 上下级 / 隶属
   规则：只有能从 desc 明确判断时才改；判不准、或确实只是泛泛互动(如路人、临时交集)就保持"其它"(不输出该条)。
   例：「为X代练账号，X支付报酬」→ 上下级/隶属(雇佣)；「偷看被砸」→ 暧昧 或 其它(看语境)；「鼓励上场打AD」→ 队友/朋友。
3) Write ${DIR}/out_${pad}.jsonl —— 【只写需要改的】，每行 {"id":关系id,"type":"新类型"}。保持其它的不写。

返回 {batch:"${pad}", refined:改写条数, status}。`
}

phase('refine')
const res = await parallel(
  Array.from({ length: N }, (_, i) => i).map((i) => () =>
    agent(prompt(i), { label: `refine:${String(i).padStart(3, '0')}`, phase: 'refine', model: 'sonnet', schema: RET }))
)
const ok = res.filter(Boolean)
return { batches: ok.length, refined: ok.reduce((s, r) => s + (r.refined || 0), 0) }
