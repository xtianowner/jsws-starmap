export const meta = {
  name: 'entity-summary-r2',
  description: '数据轨R2：为非person高频实体(org/place/item/concept)原文取证生成简介（31个，5批并行）',
  phases: [{ title: 'Summarize', detail: '5 agent grep all.txt 取证 → 忠实简介' }],
}

const ALLTXT = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend/data/all.txt'
const ENTS = [
  {id:767,name:"无影剑",type:"item"},{id:315,name:"浙江大学",type:"org"},{id:566,name:"千秋俱乐部",type:"org"},
  {id:1149,name:"天使部队",type:"org"},{id:1165,name:"龙组",type:"org"},{id:1276,name:"信息工程",type:"org"},
  {id:816,name:"洛杉矶",type:"place"},{id:529,name:"LOL排位赛",type:"concept"},{id:78,name:"锤石",type:"item"},
  {id:272,name:"黑色勾玉",type:"item"},{id:131,name:"京都大学",type:"org"},{id:183,name:"江南大学电竞社",type:"org"},
  {id:911,name:"升龙部队",type:"org"},{id:923,name:"鲨鱼直播",type:"org"},{id:1194,name:"联合国",type:"org"},
  {id:489,name:"沧州",type:"place"},{id:726,name:"江南",type:"place"},{id:958,name:"皇宫",type:"place"},
  {id:48,name:"风女",type:"item"},{id:712,name:"黑玉",type:"item"},{id:919,name:"鲨鱼俱乐部",type:"org"},
  {id:954,name:"皇室",type:"org"},{id:521,name:"金碧辉煌娱乐城",type:"place"},{id:649,name:"海边别墅",type:"place"},
  {id:729,name:"英国",type:"place"},{id:760,name:"五墨洞",type:"place"},{id:848,name:"钟楼",type:"place"},
  {id:874,name:"星月楼",type:"place"},{id:190,name:"爱夜夜夜夜夜",type:"concept"},{id:347,name:"主播赛",type:"concept"},
  {id:351,name:"攻擂赛",type:"concept"},{id:663,name:"全国总决赛",type:"concept"},{id:692,name:"人造天使",type:"concept"},
  {id:1164,name:"大灾变",type:"concept"},{id:52,name:"小鱼人",type:"item"},{id:701,name:"黑白白",type:"item"},
  {id:1004,name:"胜邪剑",type:"item"},{id:389,name:"地府战队",type:"org"},{id:473,name:"韩国队",type:"org"},
  {id:827,name:"迪士尼家族",type:"org"},{id:877,name:"法家",type:"org"},{id:1190,name:"X组织",type:"org"},
  {id:1193,name:"x组织",type:"org"},{id:394,name:"卧龙石窟",type:"place"},{id:406,name:"紫竹林网咖",type:"place"},
  {id:611,name:"美食街",type:"place"},{id:733,name:"大礼堂",type:"place"},{id:751,name:"学校",type:"place"},
]

const N = 8
const batches = Array.from({ length: N }, () => [])
ENTS.forEach((e, i) => batches[i % N].push(e))

const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['results'],
  properties: {
    results: { type: 'array', items: {
      type: 'object', additionalProperties: false, required: ['id', 'summary'],
      properties: { id: { type: 'integer' }, summary: { type: 'string', description: '该实体简介 1-2句 ≤80字 第三人称 原文取证不臆造' } },
    } },
  },
}

phase('Summarize')
const results = await parallel(batches.map((batch, bi) => () =>
  agent(
    `你是《绝世无双》知识库的实体简介撰写工。为下面这批【非人物实体】（学院/战队/家族/基因/地点/物品/概念）各写一条简介，**必须原文取证、忠实不臆造**（本书读者会 fact-check）。\n\n` +
    `# 步骤（对每个实体）\n` +
    `1) grep 原文取上下文（最多 8 条）：\`grep -m 8 -F "名字" ${ALLTXT}\`（-F 字面匹配；名字含特殊字符也安全）。必要时再 grep 1-2 个相关词。\n` +
    `2) 据原文判断这是什么（组织/战队/家族/学校/地点/基因/物品/游戏概念）+ 它在故事里的定位/归属/作用。\n` +
    `3) 写简介：1-2 句、**≤80 字**、第三人称、中文。只写原文支撑的内容；拿不准就只写能确定的（如"江南大学：夏新就读的大学"），不编造剧情。\n` +
    `4) 返回 results=[{id, summary}]，覆盖这批全部 ${batch.length} 个。\n\n` +
    `这批实体：${JSON.stringify(batch)}`,
    { label: `entsum:batch${bi + 1}`, phase: 'Summarize', schema: SCHEMA }
  )
))

const merged = []
for (const r of results.filter(Boolean)) if (r.results) merged.push(...r.results)
return { count: merged.length, summaries: merged }
