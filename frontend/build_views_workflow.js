export const meta = {
  name: 'jsws-build-views',
  description: '并行建造 9 个赛博世界版块视图（Hub/Codex/Timeline/Wiki/Factions/Arcs/Search/Observatory/PathFinder）',
  phases: [{ title: 'views', detail: '每版块一个 agent，覆盖占位视图' }],
}

const FE = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/frontend/src'

const COMMON = `你为"绝世无双"赛博小说世界建造【一个前端版块视图】(React + Vite)。
只覆盖你负责的 ${FE}/views/<Name>.jsx 这一个文件 + 同名 co-located CSS ${FE}/views/<Name>.css（在 jsx 里 import './<Name>.css'）。
【绝不】改其它文件（App.jsx/main.jsx/styles.css/api.js/colors.js/其它 views 都已完成）。

数据：从 '../api.js' 导入函数（后端已在 http://localhost:8000，可 curl /api/... 看真实返回形状）：
  getStats() · getCodex(importance,limit) · getTimeline({entity,arc,limit}) · getFactions() · getFaction(id)
  getArcs() · getArc(id) · search(q,k) · getPath(src,dst) · getEntity(id) · getCast()
设计 tokens（styles.css 已全局定义的 CSS 变量，直接 var(--x) 用）：
  --bg #05060f · --bg-panel #0a0f1e · --bg-elev #111a2c · --cyan #6ae0ff · --magenta #e879f9 · --gold #ffd86b
  --line #1c2740 · --text #d6e4ff · --text-dim #6b80a5 · --mono 'Fira Code' · --display 'Orbitron'
可从 '../colors.js' 导入 relColor(type)/REL_LEGEND/hexA(hex,a)/nodeColor(node)。可 import '../Starfield.jsx' 作氛围背景。
风格：沉稳深空暗色 + 霓虹冷调点缀(青/品红/金)，Orbitron 标题 + Fira Code 数据，信息密度高但不吵；克制优雅、关键处微辉光。
布局：视图根容器 height:100%; width:100%; overflow:auto; position:relative（它填充 .main 主区）。响应式、可滚动。
自检：确保 JSX 合法、import 路径对、default export 组件、字段名与 curl 到的真实数据一致。不要跑 npm build（主控统一构建）。`

const RET = {
  type: 'object',
  properties: { view: { type: 'string' }, status: { type: 'string', enum: ['ok', 'partial', 'failed'] },
    files: { type: 'array', items: { type: 'string' } }, notes: { type: 'string' } },
  required: ['view', 'status', 'files'],
}

const VIEWS = [
  { key: 'Hub', prompt: `${COMMON}

【版块】世界枢纽 Hub（赛博世界入口首页，路由 "/"）。文件 ${FE}/views/Hub.jsx。
- 背景：import '../Starfield.jsx' 铺满做氛围；上层内容居中。
- 顶部巨标题"绝世无双 · 赛博世界"(Orbitron) + 一句副标题。
- 关键数据计数器(getStats().counts)：章节/人物/关系/事件/势力/卷篇，做成发光数字卡片(大数字+标签)。
- 主角聚焦：夏新(getStats().top_chars[0] 或 getEntity(1)) 一张"主星"卡。
- 版块入口宫格：用 react-router 的 <Link>(import { Link } from 'react-router-dom') 链到 /star /codex /timeline /arcs /wiki /factions /search /observatory /path，每个卡片含中文名+英文+一句话+hover 辉光。
返回 {view:'Hub',...}` },

  { key: 'Codex', prompt: `${COMMON}

【版块】人物图鉴 Codex（路由 /codex）。文件 ${FE}/views/Codex.jsx。
- getCodex(importance,limit)：返回 [{id,name,importance,mentions,speak,personality}]。
- 顶部：标题 + importance 筛选(protagonist/major/minor) + 搜索框(本地按 name 过滤)。
- 人物卡网格：每卡 名字(大)+重要度徽标+台词/提及数+性格摘要(personality 截断)。主角夏新金色描边突出。卡片大小/发光按 mentions。
- 点击卡片 → 右侧滑出详情面板：getEntity(id) 显示 简介/别名/关系列表(含类型彩色,用 relColor)/部分台词。面板可关闭。
返回 {view:'Codex',...}` },

  { key: 'Timeline', prompt: `${COMMON}

【版块】编年史 Timeline（路由 /timeline）。文件 ${FE}/views/Timeline.jsx。
- getArcs() 拿 7 卷篇(分带)；getTimeline({arc,entity,limit}) 拿事件 [{id,chapter,title,summary,type,importance,participants}]。
- 顶部：卷篇切换(tabs/下拉) + 角色过滤(可选, 从 getCodex 取人名下拉, 选中传 entity=id)。
- 主体：竖向时间线(左侧章节号脊柱 + 节点 + 卡片)。卡片含 标题/摘要/类型徽标(按type上色)/参与者(小标签)。importance=high 的事件更醒目(辉光/更大)。按 chapter 升序。
- 卷篇之间用分带标题分隔。可滚动。
返回 {view:'Timeline',...}` },

  { key: 'Arcs', prompt: `${COMMON}

【版块】故事线 Arcs（路由 /arcs）。文件 ${FE}/views/Arcs.jsx。
- getArcs()：[{id,title,start_chapter,end_chapter,summary}]，7 个卷篇。
- 做成一条"星河旅程"：7 个卷篇节点沿一条发光主线排列(横向或斜向)，每节点=一颗卷篇之星(标题+章节区间)。
- 点击卷篇 → getArc(id)：弹/展开详情(summary + 关键事件列表 events + 登场人物 characters 小标签)。
- 当前/悬停卷篇辉光强化。沉稳但有"翻开篇章"的仪式感。
返回 {view:'Arcs',...}` },

  { key: 'Wiki', prompt: `${COMMON}

【版块】世界观百科 Wiki（路由 /wiki）。文件 ${FE}/views/Wiki.jsx。
- getFactions()：[{id,name,type,summary,members}]，198 条(战队/学校/社团/阵营等)。getStats() 拿总览。
- 左侧分类目录(按 faction.type 分组：战队/俱乐部/学校/社团/阵营/其它)，右侧条目列表(名称+类型徽标+成员数+summary)。
- 顶部世界观总览：一句世界观设定(电竞题材)+ 关键统计。
- 条目可点击展开 getFaction(id) 看成员。做成"百科/档案库"的感觉，密度高、可检索(本地过滤框)。
返回 {view:'Wiki',...}` },

  { key: 'Factions', prompt: `${COMMON}

【版块】势力图谱 Factions（路由 /factions）。文件 ${FE}/views/Factions.jsx。
- getFactions() 取有成员的势力(members>0 优先)；getFaction(id) 看成员。
- 主体：势力卡片网格(名称 Orbitron + 类型徽标 + 成员数徽章 + summary)，按成员数排序，成员多的卡更大更亮。
- 点击势力 → 详情面板：成员列表(名字+重要度，可链到 /codex 或显示)。
- 顶部可按 type 筛选(战队/学校/社团/阵营)。突出"阵营/战队"的对立感(冷暖色)。
返回 {view:'Factions',...}` },

  { key: 'Search', prompt: `${COMMON}

【版块】全局检索 Search（路由 /search）。文件 ${FE}/views/Search.jsx。
- 居中大搜索框(赛博风, 占位"搜人物 / 事件 / 关键词…")。输入回车 → search(q,k=10)：返回 {entities:[{id,name,type,importance}], semantic:[{chapter,text,score}]}。
- 结果两栏/两段：① 命中实体(卡片, 类型徽标, 可点) ② 语义片段(章节号+原文片段+score)。semantic 可能为空(向量库未上线)→ 显示"语义检索待上线"提示，不报错。
- 空状态给几个示例查询按钮(如 夏新/五杀/电竞社/solo)。
返回 {view:'Search',...}` },

  { key: 'Observatory', prompt: `${COMMON}

【版块】数据观测台 Observatory（路由 /observatory）。文件 ${FE}/views/Observatory.jsx。
- getStats()：{counts, top_chars:[{name,mentions,speak}], rel_dist:[{type,count}], arc_activity:[{arc,events}]}。
- 仪表盘布局(bento 网格)：① 顶部计数器条 ② 人物榜(top_chars 横向条形, 长度∝mentions, 用 CSS 渐变条, 不引图表库) ③ 关系类型分布(rel_dist, 用 relColor 上色的条形或环) ④ 卷篇活跃度(arc_activity 柱状)。
- 纯 CSS/SVG 画条形, 不依赖外部图表库。数字用 Fira Code, 标题 Orbitron。沉稳数据感 + 霓虹点缀。
返回 {view:'Observatory',...}` },

  { key: 'PathFinder', prompt: `${COMMON}

【版块】关系寻径 PathFinder（路由 /path）。文件 ${FE}/views/PathFinder.jsx。
- getCodex('major',60) 拿人物供两个下拉选择(A 起点 / B 终点)，默认可预选 夏新 与另一人。
- 点"寻径" → getPath(src,dst)：返回 {found, nodes:[{id,name}], links:[{from,to,type}]}。
- 把路径画成一条发光链：A ●—[关系类型]—● X —[…]—● B，节点是星、连线标关系类型(用 relColor 上色)，横向排列居中，有流动/辉光感。found=false 显示"未找到关联路径"。
- 顶部一句说明"看任意两人如何在关系网中相连"。
返回 {view:'PathFinder',...}` },
]

phase('views')
log('并行建造 9 个版块视图')
const res = await parallel(
  VIEWS.map((v) => () => agent(v.prompt, { label: `view:${v.key}`, phase: 'views', model: 'sonnet', schema: RET }))
)
return res.filter(Boolean).map((r) => ({ view: r.view, status: r.status }))
