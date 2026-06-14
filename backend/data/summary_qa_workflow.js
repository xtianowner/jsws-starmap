export const meta = {
  name: 'summary-qa',
  description: '数据QA：抽检18条高曝光生成简介是否原文支撑，标记不准的（防用户fact-check意外）',
  phases: [{ title: 'Verify', detail: '5 agent 各核验一批：grep原文比对简介关键断言' }],
}

const DB = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend/data/jsws.db'
const ALLTXT = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend/data/all.txt'
const IDS = [402, 953, 979, 608, 229]

const N = 5
const batches = Array.from({ length: N }, () => [])
IDS.forEach((id, i) => batches[i % N].push(id))

const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['results'],
  properties: { results: { type: 'array', items: {
    type: 'object', additionalProperties: false, required: ['id', 'name', 'verdict', 'issue'],
    properties: {
      id: { type: 'integer' }, name: { type: 'string' },
      verdict: { type: 'string', enum: ['ok', 'minor', 'wrong'], description: 'ok=原文支撑/minor=小瑕疵可保留/wrong=明显与原文矛盾需改' },
      issue: { type: 'string', description: 'verdict非ok时说明哪里有问题；ok则写"原文支撑"' },
      fix: { type: 'string', description: 'wrong时给出更正后的简介(≤80字)；否则空串' },
    },
  } } },
}

phase('Verify')
const results = await parallel(batches.map((ids, bi) => () =>
  agent(
    `你是《绝世无双》知识库的简介质检员。核验下面这批实体的现有简介是否**与原文相符**（不臆造、无明显事实矛盾）。读者会 fact-check，宁可标记也别放过硬伤。\n\n` +
    `# 步骤\n1) 查这批的现有简介：\n` +
    `\`\`\`bash\npython3 -c "import sqlite3,json; c=sqlite3.connect('${DB}'); c.row_factory=sqlite3.Row; ids=${JSON.stringify(ids)}; print(json.dumps([dict(r) for r in c.execute('SELECT id,canonical_name,summary FROM entities WHERE id IN ('+','.join('?'*len(ids))+')',ids).fetchall()],ensure_ascii=False))"\n\`\`\`\n` +
    `2) 对每个：\`grep -m 8 -F "名字" ${ALLTXT}\` 取原文上下文，核对简介里的关键断言（身份/关系/结局/性质）是否有原文支撑或矛盾。\n` +
    `3) 判 verdict：ok(原文支撑)/minor(小瑕疵但不误导,保留)/wrong(明显与原文矛盾)。wrong 时给 fix(更正简介≤80字,原文取证)。\n` +
    `4) 返回 results 覆盖这批全部 ${ids.length} 个。客观严谨，不确定时倾向 minor 而非 wrong。`,
    { label: `qa:b${bi + 1}`, phase: 'Verify', schema: SCHEMA }
  )
))

const merged = []
for (const r of results.filter(Boolean)) if (r.results) merged.push(...r.results)
const flagged = merged.filter((x) => x.verdict !== 'ok')
return { total: merged.length, ok: merged.filter((x) => x.verdict === 'ok').length, flagged }
