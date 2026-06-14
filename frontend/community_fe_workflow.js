export const meta = {
  name: 'jsws-community-frontend',
  description: '并行建社区+功能前端(登录/问答/关系演进/评论/纠错)，各独立文件',
  phases: [{ title: 'fe', detail: '每 agent 一个组件/视图文件' }],
}

const SRC = '/Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/frontend/src'

const RET = {
  type: 'object',
  properties: { file: { type: 'string' }, done: { type: 'array', items: { type: 'string' } },
    status: { type: 'string', enum: ['ok', 'partial', 'failed'] } },
  required: ['file', 'status'],
}

const COMMON = `项目：React+Vite，"绝世无双·赛博世界"，深空赛博暗色风(配色用 CSS 变量 var(--cyan)#6ae0ff / var(--magenta)#e879f9 / var(--gold) / var(--bg-panel) / var(--line) / var(--text) / var(--text-dim)；字体 var(--mono)/var(--display))。
已有 ${SRC}/api.js 导出(直接 import)：
  login(u,p) register(u,p,d) getMe() —— 返回 {token,user}/{...}
  getComments(target_type,target_id) postComment({target_type,target_id,parent_id?,body}) deleteComment(id)
  postSuggestion({target_type,target_id,field?,current_value?,proposed_value,reason?}) getSuggestions(status) getMySuggestions() reviewSuggestion(id,'accept'|'reject')
  ask(question,k) —— 返回 {answer,citations:[{chapter,text}]}
  getRelationEvolution(a_id,b_id) —— 返回 {summary:{a_name,b_name,types,span},timeline:[{chapter,type,snippet}]}
  getCast() getCodex() —— 人物列表(含 id,name)
登录态：import { useAuth } from '${SRC}/AuthContext.jsx' → { user, login, register, logout, loading }。user 为 null 即未登录。
规则：① 只建/改你负责的文件 ② 【不要碰 App.jsx / Codex.jsx / Dossier.jsx】(主控统一接线) ③ 组件自包含、深色风、含 loading/error/空态 ④ 不要跑 npm build。`

const TASKS = [
  { key: 'authbar', file: 'AuthBar.jsx', prompt: `${COMMON}

建 ${SRC}/AuthBar.jsx —— 登录/注册小部件(将放进左侧导航底部)。
- 用 useAuth：未登录显示"登录/注册"按钮 → 点开一个小弹层(modal)含 登录 + 注册两个 tab(用户名/密码[/昵称])，调 login/register，成功关弹层；失败显示错误。
- 已登录显示 用户名/昵称 + "登出"。
- 深色紧凑风，适配 168px 宽侧栏底部。默认导出 <AuthBar />。返回 {file:'AuthBar.jsx', done:[...], status}。` },

  { key: 'ask', file: 'views/Ask.jsx', prompt: `${COMMON}

建 ${SRC}/views/Ask.jsx —— 世界问答 RAG 页(版块)。
- 大输入框问关于《绝世无双》的任意问题，回车/按钮提交 → 调 ask(question)；展示 answer(醒目) + citations 列表(每条"第X章"+原文片段，灰底引用块)。
- loading(检索+生成中…) / error / 空闲示例问题(如"夏新和冷雪瞳怎么认识的？""弑神会是什么")。
- 赛博风、居中、舒展。默认导出。返回 {file:'Ask.jsx', done:[...], status}。` },

  { key: 'relevo', file: 'views/RelationEvo.jsx', prompt: `${COMMON}

建 ${SRC}/views/RelationEvo.jsx —— 关系演进时间线页。
- 两个人物选择器(getCast() 加载，可输入过滤)选 a/b → 调 getRelationEvolution(a_id,b_id)。
- 展示 summary(两人名、关系类型总览 chips、章节跨度) + timeline：按章节顺序的关系演变(每点"第X章 · [类型]" + snippet)，用竖向时间轴；不同关系类型用不同颜色(可 import { relColor } from '../colors.js')。直观体现"室友→暧昧→恋人"。
- 默认 a=夏新 b=冷雪瞳(从 cast 里找)。loading/error/空态。默认导出。返回 {file:'RelationEvo.jsx', done:[...], status}。` },

  { key: 'comments', file: 'Comments.jsx', prompt: `${COMMON}

建 ${SRC}/Comments.jsx —— 可复用评论区组件，props { targetType, targetId }。
- 加载 getComments(targetType,targetId) 显示评论(楼中楼：顶层+replies)，每条显示 昵称/用户名 + 时间 + 内容；作者本人/mod 可删(deleteComment)。
- useAuth：登录用户可发评论(postComment)、回复(parent_id)；未登录提示"登录后参与讨论"。
- 紧凑深色，适合嵌在详情面板底部。默认导出 <Comments targetType=.. targetId=.. />。返回 {file:'Comments.jsx', done:[...], status}。` },

  { key: 'correction', file: 'CorrectionButton.jsx + views/Moderation.jsx', prompt: `${COMMON}

建两个文件：
1) ${SRC}/CorrectionButton.jsx —— 纠错按钮+弹层，props { targetType, targetId, field?, currentValue? }。
   未登录提示登录；登录后点"✎ 纠错/提建议"开弹层：填 proposed_value + reason(鼓励附原文)，调 postSuggestion 提交，成功提示"已提交，待审核"。默认导出。
2) ${SRC}/views/Moderation.jsx —— 审核队列页(mod/admin 用)。
   useAuth：非 mod/admin 显示"需要管理员权限"。是则 getSuggestions('pending') 列出建议(提交人/目标/字段/现值→建议值/理由)，每条"采纳/驳回"按钮调 reviewSuggestion(id,action)，操作后刷新。默认导出。
返回 {file:'CorrectionButton+Moderation', done:[...], status}。` },
]

phase('fe')
const res = await parallel(
  TASKS.map((t) => () => agent(t.prompt, { label: `fe:${t.key}`, phase: 'fe', model: 'sonnet', schema: RET }))
)
return res.filter(Boolean)
