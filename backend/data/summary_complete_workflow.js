export const meta = {
  name: 'summary-complete',
  description: '数据轨R6：补完剩余实体简介（100个，含人物/组织/地点/物品/概念/游戏英雄，10批并行）',
  phases: [{ title: 'Summarize', detail: '10 agent 查DB取名→grep原文→忠实简介' }],
}

const DB = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend/data/jsws.db'
const ALLTXT = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend/data/all.txt'
const IDS = [1163,146,337,672,937,1224,39,109,587,608,802,979,1086,1123,229,338,350,429,534,676,843,953,955,1092,1093,1128,1181,191,478,536,596,598,626,832,872,936,967,1196,1214,112,280,289,319,335,358,385,462,479,481,511,535,537,678,688,721,787,846,931,1124,1226,810,1012,1186,111,153,322,436,452,803,50,51,502,503,513,1146,171,407,410,584,619,785,871,878,884,974,1129,1153,1189,168,363,471,487,490,641,648,801,948,1079,1122,1198]

const N = 10
const batches = Array.from({ length: N }, () => [])
IDS.forEach((id, i) => batches[i % N].push(id))

const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['results'],
  properties: { results: { type: 'array', items: {
    type: 'object', additionalProperties: false, required: ['id', 'summary'],
    properties: { id: { type: 'integer' }, summary: { type: 'string', description: '简介 1-2句 ≤80字 第三人称 原文取证不臆造' } },
  } } },
}

phase('Summarize')
const results = await parallel(batches.map((ids, bi) => () =>
  agent(
    `你是《绝世无双》知识库的实体简介撰写工。为下面这批实体（可能是人物/组织/地点/物品/概念/游戏英雄）各写一条简介，**必须原文取证、忠实不臆造**（读者会 fact-check）。\n\n` +
    `# 步骤\n1) 查这批实体的名字与类型：\n` +
    `\`\`\`bash\npython3 -c "import sqlite3,json; c=sqlite3.connect('${DB}'); c.row_factory=sqlite3.Row; ids=${JSON.stringify(ids)}; q='SELECT id,canonical_name,type FROM entities WHERE id IN ('+','.join('?'*len(ids))+')'; print(json.dumps([dict(r) for r in c.execute(q,ids).fetchall()], ensure_ascii=False))"\n\`\`\`\n` +
    `2) 对每个实体 grep 原文取上下文：\`grep -m 6 -F "名字" ${ALLTXT}\`。\n` +
    `3) 据原文判断它是什么（人物→身份/定位/关系；组织→性质/归属；地点→所在/作用；物品→是什么/谁用；游戏英雄→LoL英雄+定位）+在故事里的作用。\n` +
    `4) 写简介：1-2句、**≤80字**、第三人称、中文。只写原文支撑内容；信息少就只写能确定的（如"老王：夏新的同学/队友之一"），不编造。\n` +
    `5) 返回 results=[{id, summary}]，覆盖这批全部 ${ids.length} 个。\n\n这批 id：${JSON.stringify(ids)}`,
    { label: `sumc:b${bi + 1}`, phase: 'Summarize', schema: SCHEMA }
  )
))

const merged = []
for (const r of results.filter(Boolean)) if (r.results) merged.push(...r.results)
return { count: merged.length, summaries: merged }
