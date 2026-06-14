import { useState, useCallback, useEffect, useRef } from 'react'
import { useAuth } from './AuthContext.jsx'
import NotificationBell from './NotificationBell.jsx'

/* 角色标签 */
const ROLE_LABEL = { admin: '管理员', mod: '协管', user: '用户' }

/* ── tiny SVG icons ── */
const IconUser = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" />
  </svg>
)
const IconLogout = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" />
  </svg>
)
const IconClose = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
  </svg>
)
const IconSpinner = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" style={{ animation: 'auth-spin 0.8s linear infinite' }}>
    <path d="M21 12a9 9 0 1 1-6.219-8.56" />
  </svg>
)

/* ── AuthBar ── */
export default function AuthBar() {
  const { user, loading, login, register, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState('login') // 'login' | 'register'
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const modalRef = useRef(null)

  /* 关闭弹层时重置状态 */
  const closeModal = useCallback(() => {
    setOpen(false)
    setErr('')
    setUsername('')
    setPassword('')
    setDisplayName('')
    setBusy(false)
  }, [])

  /* tab 切换重置错误 */
  const switchTab = useCallback((t) => {
    setTab(t)
    setErr('')
  }, [])

  /* ESC 关闭 */
  useEffect(() => {
    if (!open) return
    const handle = (e) => { if (e.key === 'Escape') closeModal() }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [open, closeModal])

  /* 点击背板关闭 */
  const handleBackdrop = (e) => {
    if (modalRef.current && !modalRef.current.contains(e.target)) closeModal()
  }

  /* 提交 */
  const handleSubmit = async (e) => {
    e.preventDefault()
    setErr('')
    setBusy(true)
    try {
      if (tab === 'login') {
        await login(username.trim(), password)
      } else {
        if (!username.trim()) { setErr('用户名不能为空'); setBusy(false); return }
        if (password.length < 1) { setErr('密码不能为空'); setBusy(false); return }
        await register(username.trim(), password, displayName.trim() || undefined)
      }
      closeModal()
    } catch (ex) {
      setErr(ex.message || '操作失败，请重试')
    } finally {
      setBusy(false)
    }
  }

  /* ── style tag injected once ── */
  return (
    <>
      <style>{`
        @keyframes auth-spin { to { transform: rotate(360deg); } }
        @keyframes auth-modal-in {
          from { opacity: 0; transform: translateY(8px) scale(0.97); }
          to   { opacity: 1; transform: translateY(0)   scale(1);    }
        }
        .auth-bar-wrap {
          width: 100%;
          padding: 10px 10px 12px;
          border-top: 1px solid var(--line, #1e3a4a);
          box-sizing: border-box;
          background: transparent;
        }
        .auth-user-row {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 6px 8px;
          border-radius: 6px;
          background: color-mix(in srgb, var(--cyan,#6ae0ff) 7%, transparent);
          border: 1px solid color-mix(in srgb, var(--cyan,#6ae0ff) 20%, transparent);
        }
        .auth-user-name {
          flex: 1;
          min-width: 0;
          font-family: var(--mono, monospace);
          font-size: 11px;
          color: var(--cyan, #6ae0ff);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .auth-role-badge {
          flex-shrink: 0;
          font-family: var(--mono, monospace);
          font-size: 9px;
          line-height: 1;
          padding: 2px 6px;
          border-radius: 10px;
          letter-spacing: 0.04em;
          border: 1px solid currentColor;
        }
        .auth-role-badge.role-admin {
          color: var(--gold, #ffce6b);
          background: color-mix(in srgb, var(--gold,#ffce6b) 12%, transparent);
        }
        .auth-role-badge.role-mod {
          color: var(--cyan, #6ae0ff);
          background: color-mix(in srgb, var(--cyan,#6ae0ff) 12%, transparent);
        }
        .auth-role-badge.role-user {
          color: var(--text-dim, #6b8fa8);
          background: transparent;
          opacity: 0.85;
        }
        .auth-logout-btn {
          display: flex;
          align-items: center;
          gap: 3px;
          padding: 3px 6px;
          border-radius: 4px;
          background: transparent;
          border: 1px solid color-mix(in srgb, var(--magenta,#e879f9) 35%, transparent);
          color: var(--magenta, #e879f9);
          font-family: var(--mono, monospace);
          font-size: 10px;
          cursor: pointer;
          transition: background 180ms, border-color 180ms;
          white-space: nowrap;
          flex-shrink: 0;
        }
        .auth-logout-btn:hover {
          background: color-mix(in srgb, var(--magenta,#e879f9) 15%, transparent);
          border-color: var(--magenta, #e879f9);
        }
        .auth-open-btn {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 7px 10px;
          border-radius: 6px;
          background: color-mix(in srgb, var(--cyan,#6ae0ff) 10%, transparent);
          border: 1px solid color-mix(in srgb, var(--cyan,#6ae0ff) 30%, transparent);
          color: var(--cyan, #6ae0ff);
          font-family: var(--mono, monospace);
          font-size: 11px;
          cursor: pointer;
          letter-spacing: 0.04em;
          transition: background 180ms, border-color 180ms, box-shadow 180ms;
        }
        .auth-open-btn:hover {
          background: color-mix(in srgb, var(--cyan,#6ae0ff) 18%, transparent);
          border-color: var(--cyan, #6ae0ff);
          box-shadow: 0 0 10px color-mix(in srgb, var(--cyan,#6ae0ff) 25%, transparent);
        }
        /* backdrop */
        .auth-backdrop {
          position: fixed;
          inset: 0;
          z-index: 900;
          background: rgba(0,0,0,0.55);
          display: flex;
          align-items: flex-end;
          justify-content: flex-start;
          padding: 0 0 60px 12px;
        }
        /* modal panel */
        .auth-modal {
          width: 240px;
          background: var(--bg-panel, #0b1929);
          border: 1px solid color-mix(in srgb, var(--cyan,#6ae0ff) 35%, transparent);
          border-radius: 10px;
          box-shadow: 0 0 24px color-mix(in srgb, var(--cyan,#6ae0ff) 15%, transparent),
                      0 8px 32px rgba(0,0,0,0.6);
          padding: 14px 14px 16px;
          box-sizing: border-box;
          animation: auth-modal-in 0.18s ease both;
        }
        .auth-modal-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 12px;
        }
        .auth-tabs {
          display: flex;
          gap: 4px;
        }
        .auth-tab {
          padding: 3px 10px;
          border-radius: 5px;
          border: 1px solid transparent;
          background: transparent;
          font-family: var(--mono, monospace);
          font-size: 11px;
          cursor: pointer;
          color: var(--text-dim, #6b8fa8);
          transition: all 160ms;
          letter-spacing: 0.03em;
        }
        .auth-tab.active {
          color: var(--cyan, #6ae0ff);
          border-color: color-mix(in srgb, var(--cyan,#6ae0ff) 40%, transparent);
          background: color-mix(in srgb, var(--cyan,#6ae0ff) 10%, transparent);
        }
        .auth-tab:hover:not(.active) {
          color: var(--text, #c8dde8);
          background: color-mix(in srgb, var(--text,#c8dde8) 6%, transparent);
        }
        .auth-close-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 22px;
          height: 22px;
          border-radius: 4px;
          border: none;
          background: transparent;
          color: var(--text-dim, #6b8fa8);
          cursor: pointer;
          padding: 0;
          transition: color 160ms, background 160ms;
        }
        .auth-close-btn:hover {
          color: var(--text, #c8dde8);
          background: color-mix(in srgb, var(--text,#c8dde8) 8%, transparent);
        }
        .auth-form {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .auth-input {
          width: 100%;
          padding: 6px 9px;
          border-radius: 5px;
          background: color-mix(in srgb, var(--cyan,#6ae0ff) 5%, #060e1a);
          border: 1px solid color-mix(in srgb, var(--line,#1e3a4a) 100%, transparent);
          color: var(--text, #c8dde8);
          font-family: var(--mono, monospace);
          font-size: 11px;
          box-sizing: border-box;
          outline: none;
          transition: border-color 160ms, box-shadow 160ms;
        }
        .auth-input::placeholder {
          color: var(--text-dim, #6b8fa8);
          opacity: 0.7;
        }
        .auth-input:focus {
          border-color: color-mix(in srgb, var(--cyan,#6ae0ff) 55%, transparent);
          box-shadow: 0 0 0 2px color-mix(in srgb, var(--cyan,#6ae0ff) 12%, transparent);
        }
        .auth-err {
          font-family: var(--mono, monospace);
          font-size: 10px;
          color: var(--magenta, #e879f9);
          background: color-mix(in srgb, var(--magenta,#e879f9) 8%, transparent);
          border: 1px solid color-mix(in srgb, var(--magenta,#e879f9) 25%, transparent);
          border-radius: 4px;
          padding: 5px 8px;
          line-height: 1.4;
        }
        .auth-submit-btn {
          width: 100%;
          padding: 7px 10px;
          border-radius: 6px;
          border: 1px solid color-mix(in srgb, var(--cyan,#6ae0ff) 50%, transparent);
          background: color-mix(in srgb, var(--cyan,#6ae0ff) 15%, transparent);
          color: var(--cyan, #6ae0ff);
          font-family: var(--mono, monospace);
          font-size: 11px;
          letter-spacing: 0.05em;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          transition: background 180ms, box-shadow 180ms;
          margin-top: 2px;
        }
        .auth-submit-btn:hover:not(:disabled) {
          background: color-mix(in srgb, var(--cyan,#6ae0ff) 25%, transparent);
          box-shadow: 0 0 12px color-mix(in srgb, var(--cyan,#6ae0ff) 20%, transparent);
        }
        .auth-submit-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .auth-skeleton {
          width: 100%;
          height: 30px;
          border-radius: 6px;
          background: color-mix(in srgb, var(--line,#1e3a4a) 60%, transparent);
          animation: auth-pulse 1.4s ease-in-out infinite;
        }
        @keyframes auth-pulse {
          0%,100% { opacity: 0.4; }
          50%      { opacity: 0.8; }
        }
        /* Phase-2 精炼：焦点环 / 按钮辉光 / 动效收敛 */
        .auth-open-btn:focus-visible, .auth-logout-btn:focus-visible, .auth-tab:focus-visible,
        .auth-close-btn:focus-visible, .auth-submit-btn:focus-visible {
          outline: 2px solid var(--cyan, #6ae0ff); outline-offset: 2px;
        }
        .auth-input:focus-visible { outline: none; }
        .auth-open-btn:hover { box-shadow: 0 0 12px color-mix(in srgb, var(--cyan,#6ae0ff) 22%, transparent); }
        .auth-modal { will-change: transform, opacity; }
        @media (prefers-reduced-motion: reduce) {
          .auth-modal { animation: none; }
          .auth-skeleton { animation: none; }
          .auth-open-btn, .auth-logout-btn, .auth-tab, .auth-submit-btn, .auth-input, .auth-close-btn { transition: none; }
        }
      `}</style>

      <div className="auth-bar-wrap">
        {/* loading skeleton */}
        {loading && <div className="auth-skeleton" />}

        {/* 已登录 */}
        {!loading && user && (
          <div className="auth-user-row">
            <IconUser />
            <span className="auth-user-name" title={user.display_name || user.username}>
              {user.display_name || user.username}
            </span>
            <span className={`auth-role-badge role-${user.role || 'user'}`}>
              {ROLE_LABEL[user.role] || '用户'}
            </span>
            <NotificationBell />
            <button className="auth-logout-btn" onClick={logout} title="登出">
              <IconLogout />
              登出
            </button>
          </div>
        )}

        {/* 未登录 */}
        {!loading && !user && (
          <button className="auth-open-btn" onClick={() => { setOpen(true); setTab('login') }}>
            <IconUser />
            登录 / 注册
          </button>
        )}
      </div>

      {/* ── modal ── */}
      {open && (
        <div className="auth-backdrop" onMouseDown={handleBackdrop}>
          <div className="auth-modal" ref={modalRef}>
            <div className="auth-modal-header">
              <div className="auth-tabs">
                <button
                  className={`auth-tab${tab === 'login' ? ' active' : ''}`}
                  onClick={() => switchTab('login')}
                >登录</button>
                <button
                  className={`auth-tab${tab === 'register' ? ' active' : ''}`}
                  onClick={() => switchTab('register')}
                >注册</button>
              </div>
              <button className="auth-close-btn" onClick={closeModal} aria-label="关闭">
                <IconClose />
              </button>
            </div>

            <form className="auth-form" onSubmit={handleSubmit} autoComplete="off">
              <input
                className="auth-input"
                type="text"
                placeholder="用户名"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoFocus
                autoComplete="username"
                required
              />
              <input
                className="auth-input"
                type="password"
                placeholder="密码"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                required
              />
              {tab === 'register' && (
                <input
                  className="auth-input"
                  type="text"
                  placeholder="昵称（可选）"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  autoComplete="nickname"
                />
              )}
              {err && <div className="auth-err" role="alert">{err}</div>}
              <button className="auth-submit-btn" type="submit" disabled={busy}>
                {busy && <IconSpinner />}
                {tab === 'login' ? '登 录' : '注 册'}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
