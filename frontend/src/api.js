// 统一 API 客户端，base 走 vite proxy '/api' -> http://localhost:8000
const BASE = '/api'

async function getJSON(path) {
  const res = await fetch(BASE + path)
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} @ ${path}`)
  return res.json()
}

export function getCast() {
  return getJSON('/cast')
}

export function getGraph({ importance, limit } = {}) {
  const params = new URLSearchParams()
  if (importance) params.set('importance', importance)
  if (limit) params.set('limit', String(limit))
  const qs = params.toString()
  return getJSON('/graph' + (qs ? `?${qs}` : ''))
}

export function getEntity(id) {
  return getJSON(`/entity/${id}`)
}

export async function postChat(id, message, history) {
  const res = await fetch(`${BASE}/chat/${id}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, history: history || [] }),
  })
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} @ chat`)
  return res.json() // { reply }
}

// ---- 赛博世界扩展接口 ----
export const getStats = () => getJSON('/stats')
export const getCodex = (importance = 'major', limit = 60) =>
  getJSON(`/codex?importance=${importance}&limit=${limit}`)
export const getTimeline = ({ entity, arc, limit = 200 } = {}) => {
  const p = new URLSearchParams()
  if (entity) p.set('entity', entity)
  if (arc) p.set('arc', arc)
  p.set('limit', String(limit))
  return getJSON('/timeline?' + p.toString())
}
export const getWorldview = () => getJSON('/worldview')
export const getFactions = () => getJSON('/factions')
export const getFaction = (id) => getJSON(`/faction/${id}`)
export const getArcs = () => getJSON('/arcs')
export const getArc = (id) => getJSON(`/arc/${id}`)
export const search = (q, k = 8) => getJSON(`/search?q=${encodeURIComponent(q)}&k=${k}`)
export const getPath = (src, dst) => getJSON(`/path?src=${src}&dst=${dst}`)

// ---- 社区 + 功能：认证 token ----
export function getToken() { return localStorage.getItem('jsws_token') || '' }
export function setToken(t) { t ? localStorage.setItem('jsws_token', t) : localStorage.removeItem('jsws_token') }
function authHeaders() { const t = getToken(); return t ? { Authorization: `Bearer ${t}` } : {} }

async function postJSON(path, body, auth = false) {
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(auth ? authHeaders() : {}) },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const e = await res.json().catch(() => ({}))
    throw new Error(e.detail || `${res.status} ${res.statusText}`)
  }
  return res.json()
}
async function authGetJSON(path) {
  const res = await fetch(BASE + path, { headers: authHeaders() })
  if (!res.ok) throw new Error(`${res.status} @ ${path}`)
  return res.json()
}

// 认证
export const register = (username, password, display_name) =>
  postJSON('/auth/register', { username, password, display_name })
export const login = (username, password) => postJSON('/auth/login', { username, password })
export const getMe = () => authGetJSON('/auth/me')
// 评论
export const getComments = (target_type, target_id, sort = 'latest') =>
  authGetJSON(`/comments?target_type=${target_type}&target_id=${target_id}&sort=${sort}`)
export const postComment = (c) => postJSON('/comments', c, true)
export const deleteComment = (id) =>
  fetch(`${BASE}/comments/${id}`, { method: 'DELETE', headers: authHeaders() }).then((r) => r.json())
export const voteComment = (id) => postJSON(`/comments/${id}/vote`, {}, true)
export const unvoteComment = (id) =>
  fetch(`${BASE}/comments/${id}/vote`, { method: 'DELETE', headers: authHeaders() }).then((r) => r.json())
// 众包纠错
export const postSuggestion = (s) => postJSON('/suggestions', s, true)
export const getSuggestions = (status = 'pending') => authGetJSON(`/suggestions?status=${status}`)
export const getMySuggestions = () => authGetJSON('/suggestions/mine')
export const reviewSuggestion = (id, action, note) =>
  postJSON(`/suggestions/${id}/review`, { action, ...(note ? { note } : {}) }, true)
// 站内通知
export const getNotifications = (onlyUnread = false) =>
  authGetJSON(`/notifications?only_unread=${onlyUnread ? 'true' : 'false'}`)
export const markNotificationRead = (id) => postJSON(`/notifications/${id}/read`, {}, true)
export const markAllNotificationsRead = () => postJSON('/notifications/read_all', {}, true)
// 功能
export const ask = (question, k = 6) => postJSON('/ask', { question, k })
export const getRelationEvolution = (a_id, b_id) =>
  getJSON(`/relation/evolution?a_id=${a_id}&b_id=${b_id}`)
// 破冷启动：最近评论 + 新手引导
export const getRecentComments = (limit = 20) => getJSON(`/comments/recent?limit=${limit}`)
export const getOnboarding = () => authGetJSON('/me/onboarding')
// 个人贡献沉淀：我的贡献汇总 + 我的全部评论
export const getMyContributions = () => authGetJSON('/users/me/contributions')
export const getMyComments = () => authGetJSON('/comments/mine')
// 系统管理（admin）：用户列表 / 提权 / 审计日志
export const getAdminUsers = () => authGetJSON('/admin/users')
export const setUserRole = (uid, role) => postJSON(`/admin/users/${uid}/role`, { role }, true)
export const getModerationLog = (limit = 50) => authGetJSON(`/admin/moderation-log?limit=${limit}`)
export const getRevisions = (limit = 50) => authGetJSON(`/admin/revisions?limit=${limit}`)
export const revertRevision = (logId) => postJSON(`/admin/revisions/${logId}/revert`, {}, true)
