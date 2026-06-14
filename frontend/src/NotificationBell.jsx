import { useState, useEffect, useCallback, useRef } from 'react'
import { useAuth } from './AuthContext.jsx'
import { getNotifications, markNotificationRead, markAllNotificationsRead } from './api.js'

/* 站内通知铃铛（C6）：侧栏 auth 行内，未读红点 + 上弹面板。
   轮询 60s + 打开时刷新；点单条标已读；支持全部已读。 */

const styles = `
.nb-wrap { position: relative; flex-shrink: 0; }
.nb-btn {
  display: flex; align-items: center; justify-content: center;
  position: relative; width: 24px; height: 24px;
  border-radius: 5px; border: 1px solid transparent; background: transparent;
  color: var(--text-dim, #6b8fa8); cursor: pointer; padding: 0;
  transition: color 160ms, background 160ms, border-color 160ms;
}
.nb-btn:hover { color: var(--cyan, #6ae0ff); background: color-mix(in srgb, var(--cyan,#6ae0ff) 8%, transparent); }
.nb-btn:focus-visible { outline: 2px solid var(--cyan, #6ae0ff); outline-offset: 2px; }
.nb-btn.has-unread { color: var(--cyan, #6ae0ff); }
.nb-dot {
  position: absolute; top: -3px; right: -3px; min-width: 14px; height: 14px;
  box-sizing: border-box; padding: 0 3px; border-radius: 7px;
  background: var(--magenta, #e879f9); color: #0a0e1a;
  font-family: var(--mono, monospace); font-size: 9px; font-weight: 700; line-height: 14px;
  text-align: center; border: 1px solid var(--bg-panel, #0b1929);
  box-shadow: 0 0 8px color-mix(in srgb, var(--magenta,#e879f9) 55%, transparent);
}
.nb-overlay { position: fixed; inset: 0; z-index: 930; background: transparent; }
.nb-panel {
  position: fixed; bottom: 60px; left: 12px; z-index: 940;
  width: 300px; max-width: calc(100vw - 24px); max-height: 60vh;
  display: flex; flex-direction: column;
  background: var(--bg-panel, #0b1929);
  border: 1px solid color-mix(in srgb, var(--cyan,#6ae0ff) 30%, transparent);
  border-radius: 10px;
  box-shadow: 0 0 24px color-mix(in srgb, var(--cyan,#6ae0ff) 12%, transparent), 0 8px 32px rgba(0,0,0,0.6);
  overflow: hidden;
  animation: nb-pop 0.16s ease both;
}
@keyframes nb-pop { from { opacity: 0; transform: translateY(8px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
.nb-head {
  display: flex; align-items: center; gap: 8px;
  padding: 10px 12px; border-bottom: 1px solid var(--line, #1e3a4a);
}
.nb-title { font-family: var(--mono, monospace); font-size: 12px; color: var(--cyan, #6ae0ff); letter-spacing: 0.04em; }
.nb-readall {
  margin-left: auto; background: transparent; border: none; cursor: pointer;
  color: var(--text-dim, #6b8fa8); font-family: var(--mono, monospace); font-size: 10px;
  padding: 2px 4px; transition: color 160ms;
}
.nb-readall:hover { color: var(--cyan, #6ae0ff); }
.nb-readall:focus-visible { outline: 2px solid var(--cyan, #6ae0ff); outline-offset: 1px; border-radius: 3px; }
.nb-list { overflow-y: auto; }
.nb-item {
  position: relative;
  padding: 10px 12px 10px 14px; border-bottom: 1px solid var(--line, #1e3a4a);
  cursor: pointer; transition: background 160ms; display: flex; flex-direction: column; gap: 3px;
}
.nb-item:last-child { border-bottom: none; }
.nb-item:hover { background: color-mix(in srgb, var(--cyan,#6ae0ff) 5%, transparent); }
.nb-item:focus-visible { outline: 2px solid var(--cyan, #6ae0ff); outline-offset: -2px; }
.nb-item.unread { background: color-mix(in srgb, var(--cyan,#6ae0ff) 8%, transparent); }
.nb-item.unread::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 2px; background: var(--cyan, #6ae0ff); }
.nb-item-title {
  font-family: var(--mono, monospace); font-size: 11px; color: var(--text, #c8dde8);
  display: flex; align-items: center; gap: 6px;
}
.nb-item.unread .nb-item-title { color: var(--cyan, #6ae0ff); font-weight: 700; }
.nb-udot { width: 6px; height: 6px; border-radius: 50%; background: var(--magenta, #e879f9); flex-shrink: 0; }
.nb-item-body { font-family: var(--mono, monospace); font-size: 10.5px; color: var(--text-dim, #6b8fa8); line-height: 1.55; }
.nb-item-time { font-family: var(--mono, monospace); font-size: 9px; color: var(--text-dim, #6b8fa8); opacity: 0.7; }
.nb-empty { padding: 32px 18px; text-align: center; font-family: var(--mono, monospace); font-size: 11px; line-height: 1.7; color: var(--text-dim, #6b8fa8); }
@media (prefers-reduced-motion: reduce) { .nb-panel { animation: none; } .nb-btn, .nb-item, .nb-readall { transition: none; } }
`

function injectStyle() {
  if (typeof document === 'undefined' || document.getElementById('nb-styles')) return
  const el = document.createElement('style'); el.id = 'nb-styles'; el.textContent = styles
  document.head.appendChild(el)
}

const IconBell = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
  </svg>
)

function fmtTime(iso) {
  if (!iso) return ''
  // 归一化时区：已带 +08:00/Z 的原样；带 T 但无时区的补 Z；后端旧式 "YYYY-MM-DD HH:MM:SS"(UTC) 转 T 并补 Z。
  // 否则浏览器会把无时区空格串按本地时间解析，造成 8 小时错位（Safari 还会 Invalid Date）。
  let norm = iso
  if (!/[Z]|[+-]\d{2}:?\d{2}$/.test(iso)) {
    norm = (/[T]/.test(iso) ? iso : iso.replace(' ', 'T')) + 'Z'
  }
  const d = new Date(norm)
  if (isNaN(d.getTime())) return ''
  const diff = (Date.now() - d.getTime()) / 1000
  if (diff < 60) return '刚刚'
  if (diff < 3600) return `${Math.floor(diff / 60)}分钟前`
  if (diff < 86400) return `${Math.floor(diff / 3600)}小时前`
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}天前`
  return d.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
}

export default function NotificationBell() {
  injectStyle()
  const { user } = useAuth()
  const [items, setItems] = useState([])
  const [unread, setUnread] = useState(0)
  const [open, setOpen] = useState(false)
  const timerRef = useRef(null)

  const load = useCallback(async () => {
    try {
      const data = await getNotifications()
      setItems(data.items || [])
      setUnread(data.unread || 0)
    } catch { /* 静默：未登录/网络问题不打扰 */ }
  }, [])

  useEffect(() => {
    if (!user) { setItems([]); setUnread(0); return }
    load()
    timerRef.current = setInterval(load, 60000)
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [user, load])

  if (!user) return null

  async function handleItemClick(n) {
    if (n.read) return
    try {
      await markNotificationRead(n.id)
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)))
      setUnread((u) => Math.max(0, u - 1))
    } catch { /* ignore */ }
  }

  async function handleReadAll() {
    try {
      await markAllNotificationsRead()
      setItems((prev) => prev.map((x) => ({ ...x, read: true })))
      setUnread(0)
    } catch { /* ignore */ }
  }

  function toggle() {
    const next = !open
    setOpen(next)
    if (next) load()
  }

  return (
    <div className="nb-wrap">
      <button
        className={`nb-btn${unread > 0 ? ' has-unread' : ''}`}
        onClick={toggle}
        title={unread > 0 ? `${unread} 条未读通知` : '通知'}
        aria-label="通知"
      >
        <IconBell />
        {unread > 0 && <span className="nb-dot">{unread > 99 ? '99+' : unread}</span>}
      </button>

      {open && (
        <>
          <div className="nb-overlay" onClick={() => setOpen(false)} />
          <div className="nb-panel" role="dialog" aria-label="通知列表">
            <div className="nb-head">
              <span className="nb-title">通知</span>
              {unread > 0 && <button className="nb-readall" onClick={handleReadAll}>全部已读</button>}
            </div>
            <div className="nb-list">
              {items.length === 0 ? (
                <div className="nb-empty">暂无通知</div>
              ) : (
                items.map((n) => (
                  <div
                    key={n.id}
                    className={`nb-item${n.read ? '' : ' unread'}`}
                    tabIndex={0}
                    role="button"
                    onClick={() => handleItemClick(n)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleItemClick(n) } }}
                  >
                    <div className="nb-item-title">
                      {!n.read && <span className="nb-udot" />}
                      {n.title}
                    </div>
                    {n.body && <div className="nb-item-body">{n.body}</div>}
                    <div className="nb-item-time">{fmtTime(n.created_at)}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
