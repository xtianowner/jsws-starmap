export const meta = {
  name: 'jsws-claude-profiles',
  description: 'Claude subagent 并行为主力人物(含女主团队)生成立体画像 + 角色扮演提示词',
  phases: [{ title: 'profile', detail: '每人一个 agent，深析画像写 out json' }],
}

const DIR = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend/data/profiles_in'
const IDS = (args && args.ids) ||
  [58, 150, 595, 821, 880, 1205, 151, 336, 396, 930, 35, 130, 221, 402, 494, 582, 929, 952, 499, 994]

const RET = {
  type: 'object',
  properties: { id: { type: 'number' }, name: { type: 'string' },
    status: { type: 'string', enum: ['ok', 'failed'] } },
  required: ['id', 'status'],
}

function prompt(id) {
  return `你是"绝世无双"(电竞题材)小说的人物设定师。基于一个人物的真实卷宗，写出立体的人物画像 + 可驱动角色扮演 Agent 的系统提示词。

1) Read ${DIR}/char_${id}.json —— {id,name,importance,mention,speak,summary,dialogues:[真实台词],relations:[{type,name,desc}],events:[{chapter,title,summary}]}。
2) 综合【真实台词(口吻)+关系网(社交立场)+经历事件(弧光)】深度刻画。要点：
   - 抓住这个人区别于他人的【独特性】：性格的多面/矛盾、说话习惯、价值观、情感线。
   - 若是女性角色(本书女主团队众多：如冷雪瞳/忆莎/舒月舞/夏婠婠/祝晓萱/苏晓涵/夏诗琪/夏无双/夏初妍/洛水灵/殷香琴等)，
     尤其要写出她与主角夏新的情感关系定位、她在"女主团队"中的差异化人设，避免脸谱化、避免与他人雷同。
   - system_prompt 用第二人称写给该角色，使其"声音像这个人"：身份、性格、说话风格(引用其真实口吻)、与关键人物的关系立场、价值观，要求始终以该角色口吻中文回应、不出戏、不知道的按性格合理反应。
3) Write 到 ${DIR}/out_${id}.json，一个 JSON 对象：
   {"entity_id":${id},"personality":"性格分析(180字内,有层次)","traits":["标签",...6-10个],"speech_style":"说话风格/口头禅/语气(基于真实台词)","motivations":"核心动机/价值观","arc_summary":"人物弧光(从卷宗可见的成长/转变)","system_prompt":"角色扮演系统提示词(150-250字)"}
   只输出这个文件，确保是合法 JSON。

返回 {id:${id}, name:人物名, status}。`
}

phase('profile')
log(`并行生成 ${IDS.length} 人画像（含女主团队）`)
const res = await parallel(
  IDS.map((id) => () => agent(prompt(id), {
    label: `profile:${id}`, phase: 'profile', model: 'sonnet', schema: RET,
  }))
)
const ok = res.filter(Boolean)
log(`完成画像 ${ok.length}/${IDS.length}`)
return ok.map((r) => ({ id: r.id, name: r.name, status: r.status }))
