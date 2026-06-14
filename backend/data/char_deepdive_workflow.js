export const meta = {
  name: 'jsws-char-deepdive',
  description: '深挖单个角色(原文取证)→合成立体画像，严格准确。改 CHAR 复用。',
  phases: [{ title: 'research', detail: '4 agent 原文取证' }, { title: 'synth', detail: '合成画像' }],
}

const CHAR = '尹风华'   // ← 每次改这个角色名复用
const BE = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend'

const RES_RET = {
  type: 'object',
  properties: {
    aspect: { type: 'string' },
    findings: { type: 'string' },
    quotes: { type: 'array', items: { type: 'string' } },
    status: { type: 'string', enum: ['ok', 'failed'] },
  },
  required: ['aspect', 'findings', 'status'],
}

const PROFILE_RET = {
  type: 'object',
  properties: {
    personality: { type: 'string', description: '性格分析(200字内,有层次,基于原文)' },
    traits: { type: 'array', items: { type: 'string' }, description: '6-10个标签' },
    speech_style: { type: 'string', description: '说话风格/口头禅/自称(引真实台词)' },
    motivations: { type: 'string', description: '核心动机/价值观' },
    arc_summary: { type: 'string', description: '人物弧光/经历主线' },
    system_prompt: { type: 'string', description: '角色扮演系统提示词(180-260字,第二人称,声音像本人)' },
  },
  required: ['personality', 'traits', 'speech_style', 'motivations', 'arc_summary', 'system_prompt'],
}

const COMMON = `深挖电竞小说《绝世无双》里【${CHAR}】的人物形象。fact-check 性质：**只采信原文、verbatim 引用带章/行、绝不臆断编造**。
原文在 ${BE}/data/all.txt（grep -n '${CHAR}' 定位，sed -n 看上下文）；库数据 cwd=${BE} conda run -n base python 查。
注意：本书人物的"死亡/重伤"常在后文被化解，判断结局要看完整弧(含最末章)，不要被中段悲情误导。`

const ASPECTS = [
  { k: 'identity', t: '身份背景：她是谁、来历、身份定位、家世/势力归属、在故事里的重要性' },
  { k: 'persona', t: '性格+口吻：性格多面/矛盾、价值观、说话风格/口头禅/自称。查库台词佐证口吻' },
  { k: 'relations', t: '关系网：与夏新(情感定位,分阶段)、家人、其他女主/角色的关系，逐条原文佐证' },
  { k: 'arc', t: '经历/弧光/结局：关键出场、重大事件、成长转变、最终结局(看到最末章,别被中段死亡场景误导)' },
]

phase('research')
const research = await parallel(
  ASPECTS.map((a) => () => agent(
    `${COMMON}\n\n维度=${a.t}\n写出该维度结论(严格基于原文) + 2-6 条 verbatim 原文(带章/行)。返回 {aspect:'${a.k}',findings,quotes,status}。`,
    { label: `dd:${a.k}`, phase: 'research', model: 'sonnet', schema: RES_RET }))
)
const ok = research.filter(Boolean)

phase('synth')
const synthPrompt = `你是《绝世无双》的人物设定师。下面是对【${CHAR}】的多维度原文取证结果(严格基于原文)。请据此合成一份立体、准确的人物画像。
【取证结果】
${ok.map((r) => `## ${r.aspect}\n${r.findings}\n关键原文：${(r.quotes || []).slice(0, 4).join(' / ')}`).join('\n\n')}

要求：严格忠于上面的原文取证，不添加无依据的设定；抓住她区别于他人的独特性与矛盾；system_prompt 用第二人称写给该角色使其"声音像本人"(身份/性格/说话风格引真实口吻/与关键人物关系/价值观，要求始终以其口吻中文回应不出戏)。
返回 profile 对象。`
const profile = await agent(synthPrompt, { label: `synth:${CHAR}`, phase: 'synth', model: 'sonnet', schema: PROFILE_RET })

return { char: CHAR, profile }
