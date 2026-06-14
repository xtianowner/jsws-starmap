export const meta = {
  name: 'jsws-graph-template-demos',
  description: '并行搭建 5 个图谱库的关系图模板 demo（ECharts/G6/Sigma/Cytoscape/3D），供用户分端口对比挑选',
  phases: [{ title: 'build', detail: '5 个库各建一个 demo' }],
}

const DIR = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/demos'

const COMMON = `你为"绝世无双"小说关系图谱搭建一个【单页 demo】用于让用户对比挑选可视化模板。
数据文件已在你的目录下：demo_data.json，结构：
  { "nodes":[{"id":int,"name":"中文名","type":"person|org|place|item|concept","importance":"protagonist|major|minor","value":台词数int,"mentions":int}],
    "links":[{"source":id,"target":id,"type":"关系类型(中文,如 恋人/室友/队友/对手/亲属/朋友/同学/其它)","desc":"一句话","weight":int}] }
共 11 个核心人物、25 条关系。主角是"夏新"(importance=protagonist)。

【硬性要求】
1. 单个自包含 index.html（库走 CDN，<script src=...>），用 fetch('./demo_data.json') 读数据。直接用浏览器打开即可运行，无构建步骤。
2. 视觉基调：沉稳内敛、帅气、暗色高级感（不是霓虹炫光）。深色底。中文字体要正常显示（font-family 含 "PingFang SC","Microsoft YaHei",sans-serif）。
3. 关系图表达：
   - 节点大小 ∝ value(台词数, 用 sqrt 缩放)；颜色按 type 区分；主角"夏新"要明显突出(更大/描边/特殊色)。
   - 节点显示中文名标签。
   - 边按 weight 调粗细；【必须能看到关系类型 type】——边标签或 hover tooltip 显示"关系类型 + desc"。
   - 力导向/合适布局，节点要散开不堆叠。
   - 点击或悬停节点：显示该人信息(名/类型/台词数/它的关系列表)。
4. 顶部小标题：库名 + "绝世无双 · 核心关系图谱"。配一个极简图例(类型→颜色)。
5. 用该库【最擅长、最好看】的方式做，充分展示这个库的风格特点（这是模板对比，要出彩）。

【纪律】只在你负责的目录写 index.html，不碰别的目录、不碰 demo_data.json。
【自检】用 \`curl -sI <每个CDN URL>\` 确认返回 200/可达；通读 HTML 确认无语法错、字段名与上面数据结构一致、fetch 路径是 './demo_data.json'。`

const RET = {
  type: 'object',
  properties: {
    lib: { type: 'string' },
    status: { type: 'string', enum: ['ok', 'partial', 'failed'] },
    file: { type: 'string' },
    cdn_ok: { type: 'boolean', description: 'CDN 是否 curl 可达' },
    notes: { type: 'string' },
  },
  required: ['lib', 'status', 'file', 'cdn_ok'],
}

const LIBS = [
  {
    key: 'echarts',
    prompt: `${COMMON}\n\n【你的库】Apache ECharts 5（graph series, force layout）。目录 ${DIR}/echarts/ ，写 index.html。
CDN: https://cdn.jsdelivr.net/npm/echarts@5/dist/echarts.min.js
要点：series type:'graph', layout:'force', roam:true, 节点 symbolSize 按 sqrt(value), categories 按 type 分色, label.show 显示 name,
edgeLabel/emphasis 或 tooltip 显示关系 type+desc, lineStyle width 按 weight, force.repulsion 调大让节点散开。深色 backgroundColor。`,
  },
  {
    key: 'g6',
    prompt: `${COMMON}\n\n【你的库】AntV G6 v4（关系图谱专长，最出彩）。目录 ${DIR}/g6/ ，写 index.html。
CDN: https://gw.alipayobjects.com/os/lib/antv/g6/4.8.24/dist/g6.min.js
要点：new G6.Graph，layout type:'force' 或 'gForce'(linkDistance/nodeStrength 调散), 节点 size 按 sqrt(value), 主角用不同 style,
节点 label=name, 边 label 或 tooltip 显示 type, 边 lineWidth 按 weight, 开启 tooltip 插件显示节点信息, modes drag-canvas/zoom-canvas/drag-node。深色画布。`,
  },
  {
    key: 'sigma',
    prompt: `${COMMON}\n\n【你的库】Sigma.js v2 + graphology + ForceAtlas2（WebGL, 学术节点-链接美感）。目录 ${DIR}/sigma/ ，写 index.html。
CDN:
  https://cdn.jsdelivr.net/npm/graphology@0.25.4/dist/graphology.umd.min.js
  https://cdn.jsdelivr.net/npm/graphology-library@0.7.0/dist/graphology-library.min.js
  https://cdn.jsdelivr.net/npm/sigma@2.4.0/build/sigma.min.js
要点：构建 graphology.Graph，节点 x/y 先随机再跑 forceAtlas2(graphologyLibrary.layoutForceAtlas2 或 .layout) 迭代若干轮散开,
size 按 sqrt(value), color 按 type, 主角突出, label=name, 边 size 按 weight。用 sigma 的 hover/clickNode 事件弹出信息面板(自写 div)显示关系。深色 container 背景。
注意核对 graphology-library 暴露的全局名(graphologyLibrary)与 forceAtlas2 调用方式，确保能跑。`,
  },
  {
    key: 'cytoscape',
    prompt: `${COMMON}\n\n【你的库】Cytoscape.js（经典图论可视化，强样式系统）。目录 ${DIR}/cytoscape/ ，写 index.html。
CDN: https://cdn.jsdelivr.net/npm/cytoscape@3.30.2/dist/cytoscape.min.js
要点：cytoscape({elements...}), layout 用内置 'cose'(参数调 nodeRepulsion/idealEdgeLength 让其散开), style 表达：node width/height 按 sqrt(value)*映射, background-color 按 type(用 selector 或 mapData), label name, 主角加粗描边,
edge width 按 weight(mapData), edge label 显示 type(或 tooltip 自写), tap 节点弹信息。深色背景 + 高级感配色。`,
  },
  {
    key: 'force3d',
    prompt: `${COMMON}\n\n【你的库】3d-force-graph（three.js 3D 力导向 + bloom 银河感, "wow"选项）。目录 ${DIR}/force3d/ ，写 index.html。
CDN: https://cdn.jsdelivr.net/npm/3d-force-graph
要点：ForceGraph3D()(elem).graphData({nodes,links}), nodeVal 按 value, nodeColor 按 type, 主角特殊色, nodeLabel=name(中文),
linkWidth 按 weight, linkLabel=type, 加 UnrealBloomPass 辉光(graph.postProcessingComposer() 或 bloomPass)做沉稳银河感(bloom strength 别太高), 深空背景色 backgroundColor('#05060f')。
点击节点 onNodeClick 弹信息。注意 3d-force-graph 的 bloom：可用 import 的 three 已内置，按其文档 .nodeThreeObject 或直接用默认+bloom。若 bloom 复杂就先保证基础 3D 图能跑+好看。`,
  },
]

phase('build')
log('并行搭建 5 个图谱库 demo')
const built = await parallel(
  LIBS.map((l) => () => agent(l.prompt, { label: l.key, phase: 'build', schema: RET }))
)
return built.filter(Boolean)
