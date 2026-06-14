export const meta = {
  name: 'summary-distill',
  description: '数据轨：从已有画像忠实蒸馏 entity.summary（122 个有画像无简介角色，6 批并行）',
  phases: [{ title: 'Distill', detail: '6 agent 各处理一批，查画像→蒸馏简介' }],
}

const DB = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend/data/jsws.db'
const ALL_IDS = [1,7,11,2,3,9,6,4,5,10,13,12,8,23,24,15,29,27,19,14,22,25,26,18,17,288,643,30,63,256,687,20,797,886,67,340,447,971,862,66,16,155,274,693,1073,186,250,28,275,334,59,393,970,76,341,696,826,263,227,671,686,951,674,724,890,1085,581,668,670,673,60,167,448,891,723,814,237,985,93,449,560,62,571,279,384,61,142,980,375,395,575,1024,1082,160,547,602,864,960,1054,255,419,669,58,150,595,821,880,1205,151,336,396,930,35,130,221,402,494,582,929,952,499,994]

// 切成 6 批
const N = 6
const batches = Array.from({ length: N }, () => [])
ALL_IDS.forEach((id, i) => batches[i % N].push(id))

const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['results'],
  properties: {
    results: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['id', 'summary'],
        properties: {
          id: { type: 'integer' },
          summary: { type: 'string', description: '该角色简介，1-2句、≤80字、第三人称、忠实画像不加新事实' },
        },
      },
    },
  },
}

phase('Distill')
const results = await parallel(batches.map((ids, bi) => () =>
  agent(
    `你是《绝世无双》知识库的简介蒸馏工。任务：为下面这批角色各写一条简介，**忠实蒸馏自其已有画像**（不引入画像里没有的新剧情/结论——本书读者会 fact-check）。\n\n` +
    `# 步骤\n` +
    `1) 用以下命令读这批角色的画像（canonical_name + personality + arc_summary + motivations + traits）：\n` +
    `\`\`\`bash\n` +
    `python3 -c "import sqlite3,json; c=sqlite3.connect('${DB}'); c.row_factory=sqlite3.Row; ids=${JSON.stringify(ids)}; q='SELECT e.id,e.canonical_name,p.personality,p.arc_summary,p.motivations,p.traits FROM entities e JOIN profiles p ON p.entity_id=e.id WHERE e.id IN ('+','.join('?'*len(ids))+')'; print(json.dumps([dict(r) for r in c.execute(q,ids).fetchall()], ensure_ascii=False))"\n` +
    `\`\`\`\n` +
    `2) 对每个角色蒸馏一条简介：1-2 句、**≤80 字**、第三人称、点明身份/定位/关键关系或弧光要点。只用画像里已有的信息，不臆造、不加未在画像出现的剧情转折。\n` +
    `3) 返回 results=[{id, summary}]，覆盖这批全部 ${ids.length} 个 id。\n\n` +
    `这批 id（共 ${ids.length} 个）：${JSON.stringify(ids)}`,
    { label: `distill:batch${bi + 1}`, phase: 'Distill', schema: SCHEMA }
  )
))

const merged = []
for (const r of results.filter(Boolean)) {
  if (r.results) merged.push(...r.results)
}
return { count: merged.length, summaries: merged }
