export const meta = {
  name: 'jsws-ux-batch2',
  description: '并行增强各版块交互/功能(可点导航/搜索筛选/featured)，按文件分派',
  phases: [{ title: 'ux2', detail: '每 agent 一个视图文件' }],
}

const FE = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/frontend/src'

const RET = {
  type: 'object',
  properties: { agent: { type: 'string' }, done: { type: 'array', items: { type: 'string' } },
    status: { type: 'string', enum: ['ok', 'partial', 'failed'] } },
  required: ['agent', 'done', 'status'],
}

const COMMON = `项目：React+Vite，"绝世无双·赛博世界"，深空赛博暗色风。views 在 ${FE}/views/。
跳人物档案用 useNavigate from 'react-router-dom'：navigate(\`/codex?entity=\${encodeURIComponent(名字)}\`)（Codex 已支持 ?entity= 自动打开该人物）。
跳其它版块直接 navigate('/factions') /timeline /star 等。配色 from '../colors.js'。
后端 http://localhost:8000 可 curl 核对字段。原则：精确小改、不破坏现有功能/loading/error/QA已修逻辑、JSX合法、风格一致。改完别跑 npm build(主控统一构建+截图)。`

const TASKS = [
  { key: 'observatory', prompt: `${COMMON}

只改 ${FE}/views/Observatory.jsx：让仪表盘可点探索。
1) 人物出场榜每一行(CharBar)：点击 → navigate 到该人物 /codex?entity=名字，加 cursor:pointer + hover 反馈。
2) 关系类型分布每一行：可选——点击 → navigate('/star')(去星图看)，或保持。若不易实现就跳过。
先 Read 看组件结构(CharBar 等)与数据字段(人物名在哪个字段)，再接 useNavigate。返回 {agent:'observatory', done:[...], status}。` },

  { key: 'pathfinder', prompt: `${COMMON}

只改 ${FE}/views/PathFinder.jsx：
1) 路径结果里的人物星体(PathNode)：点击 → navigate 到 /codex?entity=该节点名字，cursor:pointer + title。
2) 加一个"⇄ 互换起终点"小按钮(在起点/终点选择器之间或寻径按钮旁)，点击交换 srcId/dstId。
先 Read 确认 PathNode 拿不拿得到 node.name、srcId/dstId 状态。返回 {agent:'pathfinder', done:[...], status}。` },

  { key: 'wiki', prompt: `${COMMON}

只改 ${FE}/views/Wiki.jsx：术语表(glossary)有 102 条，加搜索/筛选。
1) 术语表区上方加一个搜索输入框(useState query)，按 term/desc 模糊过滤术语；
2) (可选)按 category 的 chip 筛选，点 chip 只看该类。
先 Read 看 glossary 数据结构({term,desc,category})与渲染。保持赛博暗色风(输入框样式参考项目现有 input)。返回 {agent:'wiki', done:[...], status}。` },

  { key: 'hub', prompt: `${COMMON}

只改 ${FE}/views/Hub.jsx：让首页更有功能。
1) 加一张"焦点人物"卡：从已加载数据里选一个主要人物(如 stats.top_chars 里除主角外的某个，可用基于现有数据的确定性选择，别用 Math.random——比如取 top_chars[1])，显示其名/简介，带两个按钮：「查看档案」→ /codex?entity=名字、「关系星图」→ /star。
2) 顶部的统计数字卡(章节/人物/关系…)：可点 → 跳对应版块(人物→/codex, 关系→/star, 势力→/factions, 事件→/timeline, 卷篇→/arcs)，cursor:pointer。
先 Read 看 Hub 现有结构(stats/top_chars/StatCard/PORTALS)。返回 {agent:'hub', done:[...], status}。` },

  { key: 'arcs', prompt: `${COMMON}

只改 ${FE}/views/Arcs.jsx：卷篇详情里的人物可点。
先 Read 看卷篇详情面板(selected/detail)里有没有"主要人物/characters"列表或事件参与者。若有：每个人物点击 → navigate /codex?entity=名字，cursor:pointer+title。若详情里没有人物列表，则跳过并在 done 注明。返回 {agent:'arcs', done:[...], status}。` },
]

phase('ux2')
const res = await parallel(
  TASKS.map((t) => () => agent(t.prompt, { label: `ux2:${t.key}`, phase: 'ux2', model: 'sonnet', schema: RET }))
)
return res.filter(Boolean)
