export const meta = {
  name: 'jsws-docs-and-tidy',
  description: '并行勘察 jsws 各子系统 → 产出用户手册/开发文档/系统现状三份文档',
  phases: [
    { title: 'survey', detail: '6 agent 并行勘察子系统' },
    { title: 'write', detail: '3 agent 并行写文档' },
  ],
}

const ROOT = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl'
const BE = ROOT + '/backend'
const FE = ROOT + '/frontend'

const SURVEY_RET = {
  type: 'object',
  properties: {
    area: { type: 'string' },
    summary: { type: 'string', description: '该子系统的详尽 markdown 说明(结构化,可直接进文档)' },
    facts: { type: 'array', items: { type: 'string' }, description: '具体事实清单:端口/命令/端点/表名/文件路径等,务必精确' },
    key_files: { type: 'array', items: { type: 'string' } },
  },
  required: ['area', 'summary', 'facts'],
}

const COMMON = `你在勘察电竞小说知识平台【jsws(绝世无双·赛博世界)】的真实代码，为写文档收集事实。
项目根=${ROOT}，后端=${BE}（Python/FastAPI/SQLite），前端=${FE}（React/Vite）。
**只写你在代码里真实读到的，路径/端口/命令/端点/表名必须精确，不确定的标注"待确认"，绝不编造。**
用 Read 读文件、Bash 跑命令(如 \`cd ${BE} && conda run -n base python -c "..."\` 查库)。`

const SURVEYS = [
  { k: 'backend', t: `后端 API 与服务层。读 ${BE}/jsws/api/ 下所有 .py(app.py 装载哪些 router；ask/auth/comments/relation_evo/suggestions/world/security 各自的端点：方法+路径+作用+是否需登录/权限)。读 ${BE}/jsws/api/security.py 搞清鉴权模型(密码哈希/token/角色依赖)。产出完整端点清单 + 鉴权模型说明。` },
  { k: 'data', t: `数据层与 DB。读 ${BE}/jsws/store/db.py；用 sqlite_master 列出所有表+列+用途，并查每张表行数(entities/relations/events/profiles/chapters/users/comments/suggestions 等)。说明数据是怎么来的(抽取管线/脚本，找 ${BE}/jsws 与 ${BE}/data 下相关脚本)。产出 DB schema 全表 + 数据规模 + 管线概述。` },
  { k: 'rag', t: `RAG/向量检索与角色对话。读 ${BE}/jsws/api/ask.py(混合检索逻辑:多查询/关系证据/共现/完整性prompt)、向量服务(vec_service 或 retrieval，端口8001/conda jsws-vec)、${BE}/jsws/agent.py(角色对话 chat 如何用 profile 当人设)。产出 RAG 工作原理 + 角色对话机制 + 涉及的服务/环境。` },
  { k: 'frontend', t: `前端。读 ${FE}/src/App.jsx(路由+导航+角色门)、${FE}/src/views/ 下每个 .jsx(逐个列：页面名/路由/作用)、关键组件(AuthBar/Comments/CorrectionButton/Graph/Dossier/SpaceBackdrop)。读 package.json 看构建/依赖。描述 星图(StarMap/Graph)、人物图鉴(Codex)、问答、社区页 的交互。产出 页面清单 + 组件清单 + 构建方式 + 关键UX。` },
  { k: 'ops', t: `运行与运维。搞清如何启动整个系统：各端口(后端8000/向量8001/前端5173)、conda 环境(base/jsws-vec)、环境变量(JSWS_SECRET 等)、ai_model_client 接入(${ROOT}/models.yaml 与 .env，jsws 用 ChatClient 角色 reasoning/fast)。读 ${ROOT}/start.sh、progress.sh。读 ${BE}/data/char_deepdive_workflow.js(角色深挖工作流是什么、怎么复用)。${BE}/tests/smoke_test.py(测试怎么跑)。产出 完整 runbook(从零启动到验证)。` },
  { k: 'community', t: `社区与账号。梳理 用户体系(注册/登录/会话/角色 user|mod|admin)、评论、众包纠错+审核、新的"纠错反馈"页(${FE}/src/views/MyFeedback.jsx)。查 users 表现有账号(\`cd ${BE} && conda run -n base python -c "from jsws.store.db import connect;[print(dict(r)) for r in connect().execute('SELECT id,username,display_name,role FROM users')]"\`)——只列 用户名/昵称/角色(不要密码哈希)。说明各角色能干什么、纠错从提交到写回的全流程、审核卡现在展示哪些信息(context)。产出 社区功能图 + 账号清单 + 角色权限矩阵 + 纠错流程。` },
]

phase('survey')
const facts = await parallel(
  SURVEYS.map((s) => () => agent(`${COMMON}\n\n【勘察范围=${s.k}】${s.t}\n返回 {area:'${s.k}', summary, facts, key_files}。`,
    { label: `survey:${s.k}`, phase: 'survey', model: 'sonnet', schema: SURVEY_RET }))
)
const ok = facts.filter(Boolean)
const combined = ok.map((r) => `# 子系统【${r.area}】\n${r.summary}\n\n关键事实：\n${(r.facts || []).map((f) => '- ' + f).join('\n')}\n关键文件：${(r.key_files || []).join(', ')}`).join('\n\n---\n\n')

log(`勘察完成 ${ok.length}/6 子系统，开始写文档`)

const DOC_RET = {
  type: 'object',
  properties: {
    file: { type: 'string' },
    written: { type: 'boolean' },
    sections: { type: 'array', items: { type: 'string' } },
    note: { type: 'string' },
  },
  required: ['file', 'written'],
}

const DOC_COMMON = `下面是对 jsws 项目各子系统的真实勘察结果(已基于真实代码核实)。据此写文档。
**严格依据勘察结果，不添加无依据内容；具体路径/命令/端口照抄勘察事实；中文。**
md 文件顶部按规范写：第一行 \`<!-- purpose: ... -->\`，随后 \`创建时间\`/\`更新时间\`(上海时区，用 \`TZ=Asia/Shanghai date "+%Y-%m-%d %H:%M:%S"\` 取)。
写完用 Write 工具落盘到指定路径，并返回 {file, written:true, sections, note}。

【勘察结果】
${combined}`

const DOCS = [
  { file: `${ROOT}/docs/USER-MANUAL.md`, spec: `产出《用户使用手册》，面向**终端用户**(看小说的读者/社区用户)。内容：平台是什么、各功能怎么用(世界枢纽/关系星图/人物图鉴/世界问答/关系演进/编年史/故事线/世界观/势力图谱/检索/观测台/关系寻径)、账号(注册登录、角色区别)、社区(评论、两种纠错方式、追踪状态)、常见问题。语气友好、面向非技术用户、配操作步骤。不要堆代码细节。` },
  { file: `${ROOT}/docs/DEV-GUIDE.md`, spec: `产出《开发文档》，面向**后续开发者**。内容：技术栈与架构总览、目录结构、如何本地启动(runbook:端口/conda环境/env/启动顺序)、后端模块与API端点清单、DB schema、RAG与角色对话原理、前端页面与组件、ai_model_client接入、角色深挖工作流、测试(smoke_test)、开发约定、如何扩展(加API/加页面)、已知技术债。要让新人照着能跑起来并改代码。` },
  { file: `${ROOT}/docs/SYSTEM-STATUS.md`, spec: `产出《系统现状快照》，记录**当前状态**。内容：当前已实现的功能清单(打勾)、数据规模(各表行数、角色深度画像数44)、账号现状(用户名/角色，不含密码)、服务与端口现状、最近完成的工作(44角色还原/RAG三修复/社区平台/纠错体验补全)、测试状态(smoke 40/0)、已知缺口与待办(下一步可做什么)。当作团队对齐用的现状基线。` },
]

phase('write')
const written = await parallel(
  DOCS.map((d) => () => agent(`${DOC_COMMON}\n\n【本次任务】${d.spec}\n落盘到：${d.file}`,
    { label: `write:${d.file.split('/').pop()}`, phase: 'write', model: 'sonnet', schema: DOC_RET }))
)

return { surveyed: ok.length, docs: written.filter(Boolean) }
