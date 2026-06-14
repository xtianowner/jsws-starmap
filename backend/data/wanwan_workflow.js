export const meta = {
  name: 'jsws-wanwan-deepdive',
  description: '并行深挖夏婠婠(绾绾/婠婠)人物形象，严格原文取证、无误准确，写 wanwan_out/*.json',
  phases: [{ title: 'research', detail: '4 agent 各挖一维度' }],
}

const BE = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend'
const DIR = BE + '/data/wanwan_out'

const RET = {
  type: 'object',
  properties: {
    aspect: { type: 'string' },
    findings: { type: 'string', description: '该维度的结论(严格基于原文)' },
    quotes: { type: 'array', items: { type: 'string' }, description: '2-6 条verbatim原文(带章节/行号)' },
    status: { type: 'string', enum: ['ok', 'failed'] },
  },
  required: ['aspect', 'findings', 'quotes', 'status'],
}

const COMMON = `深挖电竞小说《绝世无双》里【夏婠婠】(自称"婠婠"，主角夏新称她…，是夏家相关人物)的人物形象。这是 fact-check 性质任务：**只采信原文、verbatim 引用、注明章/行、绝不臆断编造**。
工具：原文在 ${BE}/data/all.txt；grep -n '夏婠婠' / grep -n '婠婠' 定位，sed -n 看上下文；库里已有数据 cwd=${BE} conda run -n base python 查(实体/关系/事件/台词)。
写到 ${DIR}/out_<aspect>.json。`

const TASKS = [
  { key: 'identity', prompt: `${COMMON}

维度=身份背景：婠婠是谁？身份(大总管/女仆/护卫/弑神会成员?)、来历、与夏家/夏剑星/弑神会的归属、她在故事里的定位与重要性。grep 原文逐一坐实。
返回 {aspect:'identity', findings, quotes:[verbatim带章节], status}。` },

  { key: 'persona', prompt: `${COMMON}

维度=性格+口吻：她的性格多面/矛盾(忠诚/权谋/温柔/狠厉?)、价值观、说话风格/口头禅/自称(婠婠)。重点摘她的 verbatim 台词体现口吻。查库里台词：conda run -n base python -c "from jsws.store.db import connect;c=connect();e=c.execute(\"SELECT id FROM entities WHERE canonical_name='夏婠婠'\").fetchone();print([r['line'] for r in c.execute('SELECT line FROM dialogues WHERE entity_id=? LIMIT 40',(e['id'],))])"
返回 {aspect:'persona', findings, quotes:[verbatim台词], status}。` },

  { key: 'relations', prompt: `${COMMON}

维度=关系网：她与夏新(少主?情感?)、夏家、夏剑星、弑神会、其他女主/角色 的关系，逐条带原文佐证。她对夏新到底是仆从、长辈、还是有情愫？严格按原文判断，分阶段。
返回 {aspect:'relations', findings, quotes:[verbatim带章节], status}。` },

  { key: 'arc', prompt: `${COMMON}

维度=经历/弧光：她的关键出场、重要事件、剧情作用、有无成长/转变。按章节顺序梳理她的故事线。
查库里事件：conda run -n base python -c "from jsws.store.db import connect;c=connect();e=c.execute(\"SELECT id FROM entities WHERE canonical_name='夏婠婠'\").fetchone();[print(r['chapter_id'],r['title']) for r in c.execute('SELECT ev.chapter_id,ev.title FROM events ev JOIN event_participants ep ON ep.event_id=ev.id WHERE ep.entity_id=? ORDER BY ev.seq LIMIT 30',(e['id'],))]"
返回 {aspect:'arc', findings, quotes:[verbatim带章节], status}。` },
]

phase('research')
const res = await parallel(
  TASKS.map((t) => () => agent(t.prompt, { label: `wanwan:${t.key}`, phase: 'research', model: 'sonnet', schema: RET }))
)
return res.filter(Boolean)
