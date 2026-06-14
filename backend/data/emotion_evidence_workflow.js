export const meta = {
  name: 'jsws-emotion-evidence',
  description: '原文取证：夏新↔女主团队情感关系，只引用原文不臆断，写 emotion_out/*.json',
  phases: [{ title: 'evidence', detail: '每 agent 取证若干对' }],
}

const BE = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend'
const DIR = BE + '/data/emotion_out'

const RET = {
  type: 'object',
  properties: {
    batch: { type: 'number' },
    pairs: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          lead: { type: 'string' },
          current_type: { type: 'string' },
          supported_type: { type: 'string', description: '原文实际支持的关系类型(暧昧/恋人/情感/朋友/亲属/无明显情感线)' },
          confidence: { type: 'string', enum: ['高', '中', '低'] },
          quotes: { type: 'array', items: { type: 'string' }, description: '2-4 条verbatim原文片段' },
          note: { type: 'string', description: '一句话结论 + 是否建议改类型' },
        },
        required: ['lead', 'supported_type', 'confidence', 'quotes', 'note'],
      },
    },
    status: { type: 'string', enum: ['ok', 'failed'] },
  },
  required: ['batch', 'pairs', 'status'],
}

const BATCHES = [
  { n: 0, leads: '冷雪瞳(当前室友), 舒月舞(当前同学), 苏晓涵(当前同学)' },
  { n: 1, leads: '祝晓萱(当前其它), 殷香琴(当前其它), 忆莎(当前师生)' },
]

function prompt(b) {
  return `你为电竞小说"绝世无双"做【夏新与女主的情感关系原文取证】。这是 fact-check 性质工作：**只引用原文、不臆断、不编**。

待取证对（夏新 ↔ 各女主）：${b.leads}

对每一位：
1. grep 原文找夏新与她的互动场景：grep -n '她的名字' ${BE}/data/all.txt | head -40，再看上下文(sed -n 取附近行)。也可同时含"夏新"的行。
2. 判断【原文实际支持】的关系类型：暧昧 / 恋人 / 情感(有情愫但未明确) / 朋友 / 亲属 / 无明显情感线。
   —— 严格按原文：原文明确写了心动/亲密/告白/吃醋等才算情感线；只是同住/同学/师生而无情感描写，就如实说"无明显情感线"。分阶段的，说明。
3. 摘 2-4 条【verbatim 原文片段】(直接从 all.txt 复制，别改写)作证据。
4. confidence(高/中/低) + note(一句话结论 + 是否建议把库里类型改成情感向，还是保持现状)。

写到 ${DIR}/out_${b.n}.json (JSON对象，含 pairs 数组)。返回结构化结果。cwd=${BE}。
**底线：拿不准就低置信 + 如实说原文不足，绝不编造剧情。**`
}

phase('evidence')
const res = await parallel(
  BATCHES.map((b) => () => agent(prompt(b), { label: `emo:${b.n}`, phase: 'evidence', model: 'sonnet', schema: RET }))
)
return res.filter(Boolean)
