import React, { useEffect, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../AuthContext.jsx'
import { getMySuggestions, postSuggestion, getMyContributions, getMyComments } from '../api.js'

/* ---------- 内联样式（与审核页同一套深空赛博风） ---------- */
const css = `
.fb-page { height: 100%; overflow-y: auto; padding: 32px 20px 60px; max-width: 820px; margin: 0 auto; box-sizing: border-box; }
.fb-title { font-family: var(--display); font-size: 1.5rem; color: var(--cyan); margin: 0 0 6px; letter-spacing: 0.04em; }
.fb-sub { font-family: var(--mono); font-size: 0.78rem; color: var(--text-dim); margin: 0 0 24px; line-height: 1.6; }
.fb-state { display:flex; flex-direction:column; align-items:center; gap:12px; padding:70px 20px; color:var(--text-dim); font-family:var(--mono); font-size:0.85rem; }
.fb-state-icon { font-size:2.2rem; opacity:0.45; }

.fb-section { margin-bottom: 28px; }
.fb-section-h { font-family: var(--mono); font-size: 0.72rem; color: var(--text-dim); text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 10px; display:flex; align-items:center; gap:8px; }
.fb-section-h::after { content:''; flex:1; height:1px; background: var(--line); }

/* 指引卡 */
.fb-guide { background: rgba(106,224,255,0.05); border: 1px solid rgba(106,224,255,0.2); border-radius: 8px; padding: 14px 16px; font-family: var(--mono); font-size: 0.8rem; color: var(--text); line-height: 1.7; }
.fb-guide b { color: var(--cyan); }
.fb-guide a { color: var(--magenta); text-decoration: none; border-bottom: 1px dashed currentColor; }

/* 通用报错表单 */
.fb-form { display: flex; flex-direction: column; gap: 10px; background: var(--bg-panel); border: 1px solid var(--line); border-radius: 8px; padding: 16px 18px; }
.fb-label { font-family: var(--mono); font-size: 0.7rem; color: var(--text-dim); }
.fb-input, .fb-textarea { width:100%; box-sizing:border-box; background: rgba(255,255,255,0.03); border:1px solid var(--line); border-radius:5px; color:var(--text); font-family:var(--mono); font-size:0.82rem; padding:8px 10px; outline:none; transition:border-color 0.16s, box-shadow 0.16s; }
.fb-input:focus, .fb-textarea:focus { border-color: rgba(106,224,255,0.55); box-shadow: 0 0 0 3px rgba(106,224,255,0.1); }
.fb-textarea { resize: vertical; min-height: 64px; line-height:1.5; }
.fb-submit { align-self: flex-end; padding: 7px 22px; border-radius: 5px; font-family: var(--mono); font-size: 0.8rem; cursor: pointer; background: rgba(106,224,255,0.14); border:1px solid var(--cyan); color: var(--cyan); font-weight:700; transition: background 0.16s, box-shadow 0.16s; }
.fb-submit:hover:not(:disabled) { background: rgba(106,224,255,0.24); box-shadow: 0 0 14px rgba(106,224,255,0.2); }
.fb-submit:focus-visible { outline: 2px solid var(--cyan); outline-offset: 2px; }
.fb-submit:disabled { opacity:0.45; cursor:not-allowed; }
.fb-msg { font-family:var(--mono); font-size:0.74rem; padding:4px 0; }
.fb-msg.ok { color: var(--cyan); }
.fb-msg.err { color:#ff6b6b; }

/* 我的纠错列表 */
.fb-list { display:flex; flex-direction:column; gap:10px; }
.fb-item { background: var(--bg-panel); border:1px solid var(--line); border-radius:7px; padding:12px 14px; display:flex; flex-direction:column; gap:7px; transition: border-color 0.16s; }
.fb-item:hover { border-color: rgba(106,224,255,0.28); }
.fb-item-top { display:flex; flex-wrap:wrap; gap:6px 10px; align-items:center; }
.fb-chip { font-family:var(--mono); font-size:0.66rem; padding:2px 8px; border-radius:3px; border:1px solid var(--line); color:var(--text-dim); }
.fb-chip.subj { border-color: rgba(106,224,255,0.35); color: var(--cyan); }
.fb-status { margin-left:auto; font-family:var(--mono); font-size:0.68rem; padding:2px 9px; border-radius:10px; border:1px solid currentColor; }
.fb-status.pending { color: var(--gold,#ffce6b); }
.fb-status.accepted { color: var(--cyan); background: rgba(106,224,255,0.08); box-shadow: 0 0 8px rgba(106,224,255,0.15); }
.fb-status.rejected { color: var(--magenta); background: rgba(232,121,249,0.06); }
.fb-item-body { font-family:var(--mono); font-size:0.8rem; color:var(--text); line-height:1.5; }
.fb-item-body .arrow { color: var(--text-dim); margin:0 6px; }
.fb-item-body .old { color: rgba(232,121,249,0.85); }
.fb-item-body .new { color: var(--cyan); }
.fb-item-reason { font-family:var(--mono); font-size:0.72rem; color:var(--text-dim); border-left:2px solid var(--line); padding-left:9px; line-height:1.5; }
.fb-item-note { font-family:var(--mono); font-size:0.74rem; line-height:1.55; padding:7px 10px; border-radius:5px; background: rgba(255,255,255,0.03); border:1px solid var(--line); }
.fb-item-note.accepted { color: var(--text); border-color: rgba(106,224,255,0.3); }
.fb-item-note.rejected { color: var(--text); border-color: rgba(232,121,249,0.3); }
.fb-note-label { font-size:0.62rem; color:var(--text-dim); text-transform:uppercase; letter-spacing:0.06em; margin-right:7px; }
.fb-stats { display:flex; flex-wrap:wrap; gap:10px; margin-bottom:24px; }
.fb-stat { display:flex; flex-direction:column; align-items:center; gap:3px; min-width:64px; padding:11px 15px; background:var(--bg-panel); border:1px solid var(--line); border-radius:8px; transition: border-color 0.16s; }
.fb-stat:hover { border-color: rgba(106,224,255,0.25); }
.fb-stat-num { font-family:var(--display,sans-serif); font-size:1.3rem; font-weight:700; color:var(--text); line-height:1; }
.fb-stat-num.cyan { color:var(--cyan); text-shadow: 0 0 12px rgba(106,224,255,0.4); }
.fb-stat-num.mag { color:var(--magenta); text-shadow: 0 0 12px rgba(232,121,249,0.35); }
.fb-stat-key { font-family:var(--mono); font-size:0.66rem; color:var(--text-dim); letter-spacing:0.04em; }
.fb-stat-join { justify-content:center; min-width:auto; }
.fb-cmt-time { margin-left:auto; font-family:var(--mono); font-size:0.66rem; color:var(--text-dim); }
@media (prefers-reduced-motion: reduce) { .fb-input, .fb-textarea, .fb-submit, .fb-item, .fb-stat { transition: none; } }
`

function injectStyle() {
  if (typeof document === 'undefined' || document.getElementById('fb-styles')) return
  const el = document.createElement('style'); el.id = 'fb-styles'; el.textContent = css
  document.head.appendChild(el)
}

const STATUS_LABEL = { pending: '待审', accepted: '已采纳', rejected: '已驳回' }

/* 单条「我的纠错」 */
function MyItem({ s }) {
  const c = s.context || {}
  const isFieldChange = c.field_label && (s.proposed_value != null)
  return (
    <div className="fb-item">
      <div className="fb-item-top">
        <span className="fb-chip">{c.type_label || s.target_type}</span>
        {c.subject && <span className="fb-chip subj">{c.subject}</span>}
        {c.field_label && <span className="fb-chip">{c.field_label}</span>}
        <span className={`fb-status ${s.status}`}>{STATUS_LABEL[s.status] || s.status}</span>
      </div>
      <div className="fb-item-body">
        {isFieldChange ? (
          <>
            <span className="old">{c.live_value || s.current_value || '（空）'}</span>
            <span className="arrow">→</span>
            <span className="new">{s.proposed_value}</span>
          </>
        ) : (
          <span>{s.proposed_value}</span>
        )}
      </div>
      {s.reason && <div className="fb-item-reason">{s.reason}</div>}
      {s.status !== 'pending' && s.review_note && (
        <div className={`fb-item-note ${s.status}`}>
          <span className="fb-note-label">审核说明</span>{s.review_note}
        </div>
      )}
    </div>
  )
}

export default function MyFeedback() {
  injectStyle()
  const { user, loading: authLoading } = useAuth()
  const [mine, setMine] = useState([])
  const [contrib, setContrib] = useState(null)
  const [myComments, setMyComments] = useState([])
  const [loading, setLoading] = useState(false)
  const [desc, setDesc] = useState('')
  const [detail, setDetail] = useState('')
  const [chapterRef, setChapterRef] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [s, c, mc] = await Promise.all([
        getMySuggestions().catch(() => []),
        getMyContributions().catch(() => null),
        getMyComments().catch(() => ({ items: [] })),
      ])
      setMine(s || [])
      setContrib(c)
      setMyComments((mc && mc.items) || [])
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { if (user) load() }, [user, load])

  async function submit(e) {
    e.preventDefault()
    if (!desc.trim()) { setMsg({ t: 'err', x: '请先描述问题' }); return }
    setBusy(true); setMsg(null)
    try {
      await postSuggestion({
        target_type: 'general',
        proposed_value: desc.trim(),
        reason: detail.trim() || undefined,
        chapter_ref: chapterRef.trim() || undefined,
      })
      setMsg({ t: 'ok', x: '已提交，管理员会审核。可在下方追踪状态。' })
      setDesc(''); setDetail(''); setChapterRef('')
      load()
    } catch (err) {
      setMsg({ t: 'err', x: err.message || '提交失败' })
    } finally { setBusy(false) }
  }

  if (authLoading) return <div className="fb-page"><div className="fb-state"><div className="fb-state-icon">⟳</div><div>鉴权中…</div></div></div>
  if (!user) return (
    <div className="fb-page">
      <div className="fb-state">
        <div className="fb-state-icon">🔑</div>
        <div>登录后即可提交纠错、追踪处理状态</div>
        <div style={{ color: 'var(--magenta)', fontSize: '0.78rem' }}>请用左下角「登录 / 注册」</div>
      </div>
    </div>
  )

  return (
    <div className="fb-page">
      <h1 className="fb-title">我的足迹</h1>
      <p className="fb-sub">你对这个世界的贡献都在这里。发现信息有误？两种方式提交，管理员审核后写回知识库。</p>

      {/* 贡献统计条（C7）*/}
      {contrib && (
        <div className="fb-stats">
          <div className="fb-stat"><span className="fb-stat-num">{contrib.suggestions?.total ?? 0}</span><span className="fb-stat-key">纠错</span></div>
          <div className="fb-stat"><span className="fb-stat-num cyan">{contrib.suggestions?.accepted ?? 0}</span><span className="fb-stat-key">已采纳</span></div>
          <div className="fb-stat"><span className="fb-stat-num">{Math.round((contrib.suggestions?.acceptance_rate ?? 0) * 100)}%</span><span className="fb-stat-key">采纳率</span></div>
          <div className="fb-stat"><span className="fb-stat-num mag">{contrib.comments?.total ?? 0}</span><span className="fb-stat-key">评论</span></div>
          {contrib.joined_at && (
            <div className="fb-stat fb-stat-join"><span className="fb-stat-key">加入于 {String(contrib.joined_at).slice(0, 10)}</span></div>
          )}
        </div>
      )}

      {/* 指引：精确字段级纠错 */}
      <div className="fb-section">
        <div className="fb-section-h">方式一 · 精确纠错（推荐）</div>
        <div className="fb-guide">
          在 <Link to="/codex">人物图鉴</Link> 打开任一角色 → 点角色信息旁的 <b>「纠错」</b> 按钮，
          直接对<b>该字段</b>（如简介/性格）提出修改值。这种方式管理员采纳后能<b>自动写回</b>对应数据。
        </div>
      </div>

      {/* 方式二：通用报错 */}
      <div className="fb-section">
        <div className="fb-section-h">方式二 · 通用报错</div>
        <form className="fb-form" onSubmit={submit}>
          <div className="fb-label">哪里有问题？（必填，说清是谁/哪段/错在哪、正确的应该是什么）</div>
          <textarea className="fb-textarea" value={desc} onChange={(e) => setDesc(e.target.value)}
            placeholder="例：第1207章，夏新和冷雪瞳应是儿时勾玉之约，不是普通同学；建议关系标为「恋人」" />
          <div className="fb-label">补充说明 / 原文引用（选填）</div>
          <input className="fb-input" value={detail} onChange={(e) => setDetail(e.target.value)}
            placeholder="例：第1207章原文「冷雪瞳是夏新儿时订下勾玉之约的女孩」" />
          <div className="fb-label">证据章节号（选填，带上更易采纳）</div>
          <input className="fb-input" value={chapterRef} onChange={(e) => setChapterRef(e.target.value)}
            placeholder="例：第1207章" />
          {msg && <div className={`fb-msg ${msg.t}`}>{msg.x}</div>}
          <button className="fb-submit" type="submit" disabled={busy}>{busy ? '提交中…' : '提交报错'}</button>
        </form>
      </div>

      {/* 我的纠错 */}
      <div className="fb-section">
        <div className="fb-section-h">我的纠错 · {mine.length} 条</div>
        {loading && <div className="fb-state" style={{ padding: '30px' }}><div>加载中…</div></div>}
        {!loading && mine.length === 0 && <div className="fb-state" style={{ padding: '30px' }}><div>还没有提交过纠错</div></div>}
        {!loading && mine.length > 0 && (
          <div className="fb-list">{mine.map((s) => <MyItem key={s.id} s={s} />)}</div>
        )}
      </div>

      {/* 我的评论（C7）*/}
      <div className="fb-section">
        <div className="fb-section-h">我的评论 · {myComments.length} 条</div>
        {!loading && myComments.length === 0 && <div className="fb-state" style={{ padding: '30px' }}><div>还没有发表过评论</div></div>}
        {myComments.length > 0 && (
          <div className="fb-list">
            {myComments.map((c) => (
              <div className="fb-item" key={c.id}>
                <div className="fb-item-top">
                  <span className="fb-chip subj">{c.target_label}</span>
                  <span className="fb-chip">{c.target_type}</span>
                  <span className="fb-cmt-time">{String(c.created_at || '').slice(5, 16)}</span>
                </div>
                <div className="fb-item-body">{c.body_snippet}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
