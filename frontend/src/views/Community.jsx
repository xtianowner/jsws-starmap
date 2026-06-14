import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../AuthContext.jsx'
import { getRecentComments, getMyContributions, getSuggestions } from '../api.js'

/* 社区聚合页（C8）：把分散的社区能力收拢为一个可被发现的门户。
   最近讨论 + 我的贡献 + 提交纠错入口 + 待审数（mod/admin）。Phase-1 功能优先，复用赛博暗色变量。 */

const css = `
.cm-page { height: 100%; overflow-y: auto; padding: 36px 22px 64px; max-width: 880px; margin: 0 auto; box-sizing: border-box; }
.cm-title {
  font-family: var(--display); font-size: 1.55rem; color: var(--cyan); margin: 0 0 7px; letter-spacing: 0.05em;
  text-shadow: 0 0 18px rgba(106,224,255,0.35);
}
.cm-title::before { content: '// '; color: var(--text-dim); opacity: 0.6; font-size: 0.9em; }
.cm-sub { font-family: var(--mono); font-size: 0.8rem; color: var(--text-dim); margin: 0 0 26px; line-height: 1.6; }

/* 行动卡区 */
.cm-actions { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-bottom: 32px; }
.cm-card {
  position: relative; background: var(--bg-panel); border: 1px solid var(--line); border-radius: 10px;
  padding: 16px 18px; display: flex; flex-direction: column; gap: 8px;
  transition: border-color 0.18s ease, transform 0.18s ease, box-shadow 0.18s ease;
}
.cm-card.clickable { cursor: pointer; }
.cm-card.clickable:hover {
  border-color: rgba(106,224,255,0.45); transform: translateY(-2px);
  box-shadow: 0 6px 22px rgba(0,0,0,0.35), 0 0 16px rgba(106,224,255,0.12);
}
.cm-card.clickable:focus-visible { outline: 2px solid var(--cyan); outline-offset: 2px; }
.cm-card-h {
  font-family: var(--mono); font-size: 0.72rem; letter-spacing: 0.06em; text-transform: uppercase; color: var(--text-dim);
  display: flex; align-items: center; gap: 7px;
}
.cm-card-h::before { content: ''; width: 5px; height: 5px; border-radius: 50%; background: var(--cyan); box-shadow: 0 0 6px var(--cyan); flex-shrink: 0; }
.cm-card-main { font-size: 0.95rem; color: var(--text); line-height: 1.5; }
.cm-card-cta { font-family: var(--mono); font-size: 0.74rem; color: var(--cyan); }
.cm-card.mod { border-color: rgba(255,206,107,0.3); }
.cm-card.mod .cm-card-cta { color: var(--gold, #ffce6b); }
.cm-card.login { border-style: dashed; align-items: center; justify-content: center; text-align: center; }

/* 贡献统计 mini */
.cm-stats { display: flex; gap: 16px; flex-wrap: wrap; }
.cm-stat { display: flex; flex-direction: column; gap: 2px; }
.cm-stat-num { font-family: var(--display, sans-serif); font-size: 1.25rem; font-weight: 700; line-height: 1; color: var(--text); }
.cm-stat-num.cyan { color: var(--cyan); } .cm-stat-num.mag { color: var(--magenta); }
.cm-stat-key { font-family: var(--mono); font-size: 0.62rem; color: var(--text-dim); }

/* 区块 */
.cm-section { margin-bottom: 26px; }
.cm-section-h { font-family: var(--mono); font-size: 0.72rem; color: var(--text-dim); text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 12px; display: flex; align-items: center; gap: 8px; }
.cm-section-h::after { content: ''; flex: 1; height: 1px; background: var(--line); }

.cm-list { display: flex; flex-direction: column; gap: 8px; }
.cm-item {
  display: flex; align-items: flex-start; gap: 10px;
  background: var(--bg-panel); border: 1px solid var(--line); border-radius: 8px;
  padding: 11px 13px; cursor: pointer;
  transition: border-color 0.18s ease, background 0.18s ease, transform 0.18s ease;
}
.cm-item:hover { border-color: rgba(106,224,255,0.4); background: rgba(106,224,255,0.05); transform: translateX(2px); }
.cm-item:focus-visible { outline: 2px solid var(--cyan); outline-offset: 2px; }
.cm-avatar {
  flex-shrink: 0; width: 28px; height: 28px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  font-size: 12px; font-weight: 700; color: #05060f; line-height: 1;
  background: linear-gradient(135deg, var(--cyan), var(--magenta));
  box-shadow: 0 0 10px rgba(106,224,255,0.25);
}
.cm-item-body { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 3px; }
.cm-item-text { font-size: 13px; color: var(--text); line-height: 1.5; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cm-item-meta { font-family: var(--mono); font-size: 10px; color: var(--text-dim); }
.cm-item-target { color: var(--cyan); }
.cm-empty {
  font-family: var(--mono); font-size: 0.8rem; color: var(--text-dim);
  padding: 30px 20px; text-align: center; line-height: 1.7;
  border: 1px dashed var(--line); border-radius: 8px; background: rgba(255,255,255,0.012);
}

/* 无障碍 / 动效收敛 */
@media (prefers-reduced-motion: reduce) {
  .cm-card, .cm-item { transition: none !important; }
  .cm-card.clickable:hover, .cm-item:hover { transform: none; }
}
`

function injectStyle() {
  if (typeof document === 'undefined' || document.getElementById('cm-styles')) return
  const el = document.createElement('style'); el.id = 'cm-styles'; el.textContent = css
  document.head.appendChild(el)
}

const keyNav = (fn) => (e) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn() }
}

function routeForTarget(t) {
  switch (t.target_type) {
    case 'entity':   return `/codex?entity=${encodeURIComponent(t.target_label || '')}`
    case 'arc':      return '/arcs'
    case 'faction':  return '/factions'
    case 'event':    return '/timeline'
    case 'relation': return '/relevo'
    default:         return '/'
  }
}

function fmtAgo(iso) {
  if (!iso) return ''
  let norm = iso
  if (!/[Z]|[+-]\d{2}:?\d{2}$/.test(iso)) norm = (/[T]/.test(iso) ? iso : iso.replace(' ', 'T')) + 'Z'
  const d = new Date(norm)
  if (isNaN(d.getTime())) return ''
  const diff = (Date.now() - d.getTime()) / 1000
  if (diff < 60) return '刚刚'
  if (diff < 3600) return `${Math.floor(diff / 60)}分钟前`
  if (diff < 86400) return `${Math.floor(diff / 3600)}小时前`
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}天前`
  return d.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
}

export default function Community() {
  injectStyle()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [recent, setRecent] = useState([])
  const [contrib, setContrib] = useState(null)
  const [pending, setPending] = useState(null)

  useEffect(() => {
    getRecentComments(12).then((d) => setRecent(d.items || [])).catch(() => {})
  }, [])

  useEffect(() => {
    if (!user) { setContrib(null); setPending(null); return }
    getMyContributions().then(setContrib).catch(() => {})
    if (user.role === 'mod' || user.role === 'admin') {
      getSuggestions('pending').then((d) => {
        const arr = Array.isArray(d) ? d : (d.items || [])
        setPending(arr.length)
      }).catch(() => {})
    }
  }, [user])

  const isMod = user && (user.role === 'mod' || user.role === 'admin')

  return (
    <div className="cm-page">
      <h1 className="cm-title">社区</h1>
      <p className="cm-sub">和其他读者一起，把这个世界考据得更准、聊得更透。</p>

      {/* 行动卡 */}
      <div className="cm-actions">
        {/* 提交纠错 / 我的足迹 */}
        {user ? (
          <div className="cm-card clickable" tabIndex={0} role="button"
               onClick={() => navigate('/feedback')} onKeyDown={keyNav(() => navigate('/feedback'))}>
            <div className="cm-card-h">贡献 · 我的足迹</div>
            <div className="cm-card-main">发现资料有误？提交纠错；查看你的全部贡献。</div>
            <div className="cm-card-cta">前往「纠错反馈」 →</div>
          </div>
        ) : (
          <div className="cm-card login">
            <div className="cm-card-main">登录后即可评论、提交纠错、追踪处理状态</div>
            <div className="cm-card-cta">用左下角「登录 / 注册」加入</div>
          </div>
        )}

        {/* 我的贡献统计 */}
        {user && contrib && (
          <div className="cm-card clickable" tabIndex={0} role="button"
               onClick={() => navigate('/feedback')} onKeyDown={keyNav(() => navigate('/feedback'))}>
            <div className="cm-card-h">我的贡献</div>
            <div className="cm-stats">
              <div className="cm-stat"><span className="cm-stat-num">{contrib.suggestions?.total ?? 0}</span><span className="cm-stat-key">纠错</span></div>
              <div className="cm-stat"><span className="cm-stat-num cyan">{contrib.suggestions?.accepted ?? 0}</span><span className="cm-stat-key">已采纳</span></div>
              <div className="cm-stat"><span className="cm-stat-num mag">{contrib.comments?.total ?? 0}</span><span className="cm-stat-key">评论</span></div>
            </div>
          </div>
        )}

        {/* 待审（mod/admin）*/}
        {isMod && (
          <div className="cm-card mod clickable" tabIndex={0} role="button"
               onClick={() => navigate('/moderation')} onKeyDown={keyNav(() => navigate('/moderation'))}>
            <div className="cm-card-h">待审核</div>
            <div className="cm-card-main">{pending == null ? '加载中…' : `${pending} 条纠错待处理`}</div>
            <div className="cm-card-cta">前往「纠错审核」 →</div>
          </div>
        )}
      </div>

      {/* 最近讨论 */}
      <section className="cm-section">
        <div className="cm-section-h">最近讨论</div>
        {recent.length === 0 ? (
          <div className="cm-empty">还没有讨论 —— 去任意角色 / 势力 / 故事线 / 关系演进页抢个沙发吧</div>
        ) : (
          <div className="cm-list">
            {recent.map((c) => {
              const name = c.display_name || c.username || '匿名'
              return (
                <div key={c.id} className="cm-item" tabIndex={0} role="button"
                     onClick={() => navigate(routeForTarget(c))} onKeyDown={keyNav(() => navigate(routeForTarget(c)))}
                     title={`前往 ${c.target_label}`}>
                  <span className="cm-avatar">{name.slice(0, 1).toUpperCase()}</span>
                  <div className="cm-item-body">
                    <div className="cm-item-text">{c.body_snippet}</div>
                    <div className="cm-item-meta">{name} · 在 <span className="cm-item-target">{c.target_label}</span> · {fmtAgo(c.created_at)}</div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
