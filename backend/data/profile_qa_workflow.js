export const meta = {
  name: 'profile-qa',
  description: '数据QA：核验top20主要角色画像 arc_summary 的原文符合性，修臆造(画像喂简介+角色对话,fact-check重灾区)',
  phases: [{ title: 'Verify', detail: '5 agent 各核验4个画像：grep原文比对弧光断言' }],
}

const DB = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend/data/jsws.db'
const ALLTXT = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend/data/all.txt'
const IDS = [419, 669, 58, 150, 595, 821, 880, 1205, 151, 336, 396, 930, 35, 130, 221, 402, 494, 582, 929, 952, 499, 994]

const N = 5
const batches = Array.from({ length: N }, () => [])
IDS.forEach((id, i) => batches[i % N].push(id))

const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['results'],
  properties: { results: { type: 'array', items: {
    type: 'object', additionalProperties: false,
    required: ['id', 'name', 'verdict', 'issue', 'corrected_arc_summary'],
    properties: {
      id: { type: 'integer' }, name: { type: 'string' },
      verdict: { type: 'string', enum: ['ok', 'minor', 'wrong'], description: 'ok=原文支撑/minor=轻度解读保留/wrong=有臆造或与原文矛盾需改' },
      issue: { type: 'string', description: 'verdict非ok时:逐条指出哪些断言无原文支撑/矛盾(引证); ok写"原文支撑"' },
      corrected_arc_summary: { type: 'string', description: 'wrong时:剔除臆造、改正后的弧光(忠实原文,长度与原相近,≤400字);否则空串' },
    },
  } } },
}

phase('Verify')
const results = await parallel(batches.map((ids, bi) => () =>
  agent(
    `你是《绝世无双》角色画像质检员。核验下面这批主要角色的画像 arc_summary(人物弧光) 是否**句句有原文支撑**——画像同时驱动"简介"和"角色对话(system_prompt)"，臆造会被读者 fact-check。已知此前发现的臆造样例：把"家里有权"夸成"省长父亲"、把小主播写成"走红主播Phoenix"、给被杀角色编"以命换诅咒"、给例行公事编"受人游说护航"。请严查类似夸张/编造。\n\n` +
    `# 步骤\n1) 查这批画像：\n` +
    `\`\`\`bash\npython3 -c "import sqlite3,json; c=sqlite3.connect('${DB}'); c.row_factory=sqlite3.Row; ids=${JSON.stringify(ids)}; print(json.dumps([dict(r) for r in c.execute('SELECT e.id,e.canonical_name,p.personality,p.arc_summary FROM profiles p JOIN entities e ON e.id=p.entity_id WHERE e.id IN ('+','.join('?'*len(ids))+')',ids).fetchall()],ensure_ascii=False))"\n\`\`\`\n` +
    `2) 对每个：\`grep -m 10 -F "名字" ${ALLTXT}\`（必要时 grep 关键情节词）核对 arc_summary 的关键断言(身份/关系/结局/能力/数字)。\n` +
    `3) 判 verdict：ok / minor(轻度解读、不误导、保留) / wrong(含臆造或与原文矛盾)。wrong 时产出 corrected_arc_summary——在原弧光基础上**只剔除/修正无据部分**，保留有据内容，忠实原文，长度相近。\n` +
    `4) issue 要具体引证(如"原文X章无'省长'字样")。返回 results 覆盖这批全部 ${ids.length} 个。严谨,不确定倾向 minor。`,
    { label: `pqa:b${bi + 1}`, phase: 'Verify', schema: SCHEMA }
  )
))

const merged = []
for (const r of results.filter(Boolean)) if (r.results) merged.push(...r.results)
return {
  total: merged.length,
  ok: merged.filter((x) => x.verdict === 'ok').length,
  minor: merged.filter((x) => x.verdict === 'minor').length,
  wrong: merged.filter((x) => x.verdict === 'wrong'),
}
