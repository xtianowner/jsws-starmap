import React, { useEffect, useState, useCallback } from 'react'
import { useAuth } from '../AuthContext.jsx'
import { getSuggestions, reviewSuggestion, getAdminUsers, setUserRole, getModerationLog, getRevisions, revertRevision } from '../api.js'

/* ---------- 内联样式（深空赛博暗色风，与其他 views 保持一致） ---------- */
const css = `
.mod-page {
  height: 100%;
  overflow-y: auto;
  padding: 32px 20px 60px;
  max-width: 900px;
  margin: 0 auto;
  box-sizing: border-box;
}
.mod-header {
  display: flex;
  align-items: baseline;
  gap: 14px;
  margin-bottom: 28px;
}
.mod-title {
  font-family: var(--display);
  font-size: 1.5rem;
  color: var(--cyan);
  margin: 0;
  letter-spacing: 0.04em;
}
.mod-count {
  font-family: var(--mono);
  font-size: 0.75rem;
  color: var(--text-dim);
  background: rgba(106,224,255,0.08);
  border: 1px solid var(--line);
  border-radius: 20px;
  padding: 2px 10px;
}
.mod-refresh {
  margin-left: auto;
  background: transparent;
  border: 1px solid var(--line);
  border-radius: 5px;
  color: var(--cyan);
  font-family: var(--mono);
  font-size: 0.75rem;
  padding: 5px 14px;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}
.mod-refresh:hover:not(:disabled) {
  border-color: var(--cyan);
  background: rgba(106,224,255,0.07);
}
.mod-refresh:disabled { opacity: 0.45; cursor: not-allowed; }

/* 状态占位 */
.mod-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 80px 20px;
  color: var(--text-dim);
  font-family: var(--mono);
  font-size: 0.85rem;
}
.mod-state-icon {
  font-size: 2.2rem;
  opacity: 0.45;
}
.mod-state-tip {
  color: var(--magenta);
  font-size: 0.78rem;
}

/* 建议卡片 */
.mod-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.mod-card {
  background: var(--bg-panel);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  transition: border-color 0.15s;
}
.mod-card:hover { border-color: rgba(106,224,255,0.3); }
.mod-card.mod-done { opacity: 0.45; pointer-events: none; }

.mod-card-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 10px;
  align-items: center;
}
.mod-tag {
  font-family: var(--mono);
  font-size: 0.68rem;
  padding: 2px 8px;
  border-radius: 3px;
  border: 1px solid var(--line);
  color: var(--text-dim);
  white-space: nowrap;
}
.mod-tag.target  { border-color: rgba(106,224,255,0.35); color: var(--cyan); }
.mod-tag.field   { border-color: rgba(232,121,249,0.35); color: var(--magenta); }
.mod-tag.user    { border-color: var(--line); color: var(--text-dim); }

.mod-diff {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
@media (max-width: 540px) { .mod-diff { grid-template-columns: 1fr; } }
.mod-diff-box {
  background: rgba(255,255,255,0.025);
  border: 1px solid var(--line);
  border-radius: 5px;
  padding: 8px 12px;
}
.mod-diff-label {
  font-family: var(--mono);
  font-size: 0.65rem;
  color: var(--text-dim);
  margin-bottom: 4px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.mod-diff-label.old { color: rgba(232,121,249,0.7); }
.mod-diff-label.new { color: rgba(106,224,255,0.7); }
.mod-diff-val {
  font-family: var(--mono);
  font-size: 0.82rem;
  color: var(--text);
  word-break: break-word;
  white-space: pre-wrap;
}
.mod-diff-val.empty { color: var(--text-dim); font-style: italic; }

.mod-reason {
  font-family: var(--mono);
  font-size: 0.78rem;
  color: var(--text-dim);
  border-left: 2px solid var(--line);
  padding-left: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
}
.mod-reason-label {
  font-size: 0.65rem;
  color: var(--text-dim);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  margin-bottom: 3px;
}
.mod-note-input {
  width: 100%;
  box-sizing: border-box;
  background: rgba(255,255,255,0.025);
  border: 1px solid var(--line);
  border-radius: 5px;
  color: var(--text);
  font-family: var(--mono);
  font-size: 0.78rem;
  line-height: 1.5;
  padding: 7px 10px;
  resize: vertical;
  outline: none;
  transition: border-color 0.15s;
}
.mod-note-input:focus { border-color: var(--cyan); }

/* 原文证据区（C16）*/
.mod-evidence {
  background: rgba(255,206,107,0.05); border: 1px solid rgba(255,206,107,0.25);
  border-radius: 6px; padding: 8px 11px; display: flex; flex-direction: column; gap: 5px;
}
.mod-ev-ok { color: var(--cyan); font-size: 0.66rem; margin-left: 8px; }
.mod-ev-no { color: #ffb86b; font-size: 0.66rem; margin-left: 8px; }
.mod-ev-ch { font-family: var(--mono); font-size: 0.7rem; color: var(--gold,#ffce6b); }
.mod-ev-quote {
  font-size: 0.82rem; color: var(--text); line-height: 1.6;
  border-left: 2px solid rgba(255,206,107,0.4); padding-left: 10px; white-space: pre-wrap; word-break: break-word;
}

/* 管理员专区 */
.mod-admin {
  background: rgba(255,206,107,0.04); border: 1px solid rgba(255,206,107,0.25);
  border-radius: 8px; padding: 14px 16px; margin-bottom: 22px;
  display: flex; flex-direction: column; gap: 10px;
}
.mod-admin-h {
  font-family: var(--mono); font-size: 0.72rem; letter-spacing: 0.08em; text-transform: uppercase;
  color: var(--gold, #ffce6b);
}
.mod-userlist { display: flex; flex-direction: column; gap: 6px; }
.mod-userrow {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  padding: 7px 10px; background: rgba(255,255,255,0.02); border: 1px solid var(--line); border-radius: 6px;
}
.mod-uname { font-size: 0.85rem; color: var(--text); }
.mod-uat { font-family: var(--mono); font-size: 0.68rem; color: var(--text-dim); }
.mod-tag.role-admin { color: var(--gold,#ffce6b); border-color: rgba(255,206,107,0.4); }
.mod-tag.role-mod   { color: var(--cyan); border-color: rgba(106,224,255,0.4); }
.mod-tag.role-user  { color: var(--text-dim); }
.mod-ulock { margin-left: auto; font-family: var(--mono); font-size: 0.66rem; color: var(--text-dim); opacity: 0.7; }
.mod-uactions { margin-left: auto; display: flex; gap: 6px; }
.mod-rolebtn {
  font-family: var(--mono); font-size: 0.72rem; padding: 3px 12px; border-radius: 4px; cursor: pointer;
  background: transparent; border: 1px solid var(--line); color: var(--text-dim); transition: all 0.15s;
}
.mod-rolebtn:hover:not(:disabled) { border-color: var(--cyan); color: var(--cyan); }
.mod-rolebtn.active { background: rgba(106,224,255,0.12); border-color: var(--cyan); color: var(--cyan); }
.mod-rolebtn:disabled { opacity: 0.4; cursor: default; }
.mod-admin-msg { font-family: var(--mono); font-size: 0.72rem; color: var(--cyan); }
.mod-logtoggle {
  align-self: flex-start; background: transparent; border: none; cursor: pointer;
  font-family: var(--mono); font-size: 0.72rem; color: var(--text-dim); padding: 2px 0; transition: color 0.15s;
}
.mod-logtoggle:hover { color: var(--gold,#ffce6b); }
.mod-loglist { display: flex; flex-direction: column; gap: 4px; }
.mod-logrow {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  font-family: var(--mono); font-size: 0.7rem; color: var(--text-dim);
  padding: 5px 8px; background: rgba(255,255,255,0.02); border-radius: 4px;
}
.mod-logaction { color: var(--text); }
.mod-logmeta { opacity: 0.8; }
.mod-logreason { color: var(--text-dim); font-style: italic; }
.mod-logtime { margin-left: auto; opacity: 0.7; }
.mod-logempty { font-family: var(--mono); font-size: 0.72rem; color: var(--text-dim); opacity: 0.7; padding: 6px 0; }
.mod-revrow {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  padding: 6px 8px; background: rgba(255,255,255,0.02); border-radius: 4px;
  font-family: var(--mono); font-size: 0.7rem; color: var(--text-dim);
}
.mod-revrow.reverted { opacity: 0.5; }
.mod-revdiff { display: flex; align-items: center; gap: 5px; min-width: 0; }
.mod-revold { color: rgba(232,121,249,0.85); text-decoration: line-through; }
.mod-revarrow { color: var(--text-dim); }
.mod-revnew { color: var(--cyan); }
.mod-revbtn {
  margin-left: auto; font-family: var(--mono); font-size: 0.68rem; padding: 2px 10px; border-radius: 4px; cursor: pointer;
  background: transparent; border: 1px solid rgba(255,184,107,0.5); color: #ffb86b; transition: all 0.15s;
}
.mod-revbtn:hover:not(:disabled) { background: rgba(255,184,107,0.12); }
.mod-revbtn:disabled { opacity: 0.4; cursor: default; }
.mod-revdone { margin-left: auto; font-family: var(--mono); font-size: 0.66rem; color: var(--text-dim); }

.mod-card-actions {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: flex-end;
}
.mod-action-btn {
  padding: 6px 18px;
  border-radius: 5px;
  font-family: var(--mono);
  font-size: 0.78rem;
  cursor: pointer;
  border: 1px solid transparent;
  transition: opacity 0.15s, background 0.15s;
}
.mod-action-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.mod-btn-accept {
  background: rgba(106,224,255,0.12);
  border-color: var(--cyan);
  color: var(--cyan);
  font-weight: 700;
}
.mod-btn-accept:hover:not(:disabled) { background: rgba(106,224,255,0.22); }
.mod-btn-reject {
  background: rgba(232,121,249,0.08);
  border-color: rgba(232,121,249,0.5);
  color: var(--magenta);
}
.mod-btn-reject:hover:not(:disabled) { background: rgba(232,121,249,0.16); }
.mod-action-msg {
  font-family: var(--mono);
  font-size: 0.72rem;
  padding: 4px 10px;
  border-radius: 4px;
}
.mod-action-msg.accepted { color: var(--cyan); }
.mod-action-msg.rejected { color: var(--magenta); }
.mod-action-msg.err      { color: #ff6b6b; }

/* 标题句：把【X】的【字段】 */
.mod-headline {
  font-family: var(--display, sans-serif);
  font-size: 0.98rem;
  color: var(--text);
  line-height: 1.5;
}
.mod-hl-subj  { color: var(--cyan); font-weight: 700; margin: 0 2px; }
.mod-hl-field { color: var(--magenta); margin: 0 2px; }
.mod-hl-type  { color: var(--gold,#ffce6b); font-weight: 700; }

/* 警告条 */
.mod-warn {
  font-family: var(--mono); font-size: 0.74rem; line-height: 1.5;
  padding: 7px 11px; border-radius: 5px;
  color: var(--text-dim); background: rgba(255,255,255,0.03); border: 1px solid var(--line);
}
.mod-warn.stale {
  color: #ffb86b; background: rgba(255,184,107,0.08); border-color: rgba(255,184,107,0.35);
}

/* 影响范围 */
.mod-impact { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.mod-impact-label {
  font-family: var(--mono); font-size: 0.65rem; color: var(--text-dim);
  text-transform: uppercase; letter-spacing: 0.06em; margin-right: 2px;
}
.mod-impact-chip {
  font-family: var(--mono); font-size: 0.68rem; padding: 2px 8px; border-radius: 3px;
  color: var(--text-dim); background: rgba(106,224,255,0.05); border: 1px solid rgba(106,224,255,0.18);
}

/* Phase-2 精炼：焦点环 / 按钮辉光 / 动效收敛 */
.mod-action-btn:focus-visible, .mod-refresh:focus-visible, .mod-rolebtn:focus-visible,
.mod-revbtn:focus-visible, .mod-logtoggle:focus-visible {
  outline: 2px solid var(--cyan); outline-offset: 2px;
}
.mod-btn-accept:hover:not(:disabled) { box-shadow: 0 0 14px rgba(106,224,255,0.3); }
.mod-btn-reject:hover:not(:disabled) { box-shadow: 0 0 12px rgba(232,121,249,0.22); }
.mod-note-input:focus { box-shadow: 0 0 0 3px rgba(106,224,255,0.1); }
.mod-card { transition: border-color 0.16s ease, box-shadow 0.16s ease; }
.mod-card:hover { box-shadow: 0 4px 18px rgba(0,0,0,0.28); }
.mod-evidence { transition: border-color 0.16s; }
@media (prefers-reduced-motion: reduce) {
  .mod-card, .mod-action-btn, .mod-refresh, .mod-rolebtn, .mod-revbtn, .mod-note-input { transition: none; }
}
`

function injectStyle() {
  if (typeof document === 'undefined') return
  if (document.getElementById('mod-styles')) return
  const el = document.createElement('style')
  el.id = 'mod-styles'
  el.textContent = css
  document.head.appendChild(el)
}

/* ---------- 单条建议卡片 ---------- */
function SuggestionCard({ item, onReviewed }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null) // { type: 'accepted'|'rejected'|'err', text }
  const [done, setDone] = useState(false)
  const [note, setNote] = useState('')

  const c = item.context || {}
  const isGeneral = item.target_type === 'general' || (!c.field_label && !c.subject)
  const subjectText = c.subject
    || (item.target_id != null ? `${c.type_label || item.target_type} #${item.target_id}` : (c.type_label || '反馈'))

  async function handle(action) {
    // 驳回鼓励填理由（会通知提交者）；为空时二次确认
    if (action === 'reject' && !note.trim() &&
        !window.confirm('未填写驳回理由，提交者将收到「未通过」但不知原因。仍要驳回吗？')) {
      return
    }
    setBusy(true)
    setMsg(null)
    try {
      const res = await reviewSuggestion(item.id, action, note.trim() || undefined)
      let text = action === 'accept' ? '已采纳' : '已驳回'
      if (action === 'accept' && res && res.writeback === false && res.note) text = `已采纳 · ${res.note}`
      setMsg({ type: action === 'accept' ? 'accepted' : 'rejected', text })
      setDone(true)
      setTimeout(() => onReviewed(), 900)
    } catch (err) {
      setMsg({ type: 'err', text: err.message || '操作失败' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={`mod-card${done ? ' mod-done' : ''}`}>
      {/* 标题句：一眼看懂改的是谁的什么 */}
      <div className="mod-headline">
        {isGeneral
          ? <span className="mod-hl-type">通用报错</span>
          : <>把 <span className="mod-hl-subj">{subjectText}</span> 的 <span className="mod-hl-field">{c.field_label || item.field}</span></>}
      </div>

      {/* 警告：目标已不存在 / 不在自动写回白名单 */}
      {!isGeneral && c.exists === false && (
        <div className="mod-warn stale">⚠️ 该{c.type_label || '目标'}已不存在（可能被合并或删除）——采纳只会标记状态，不会改动任何数据</div>
      )}
      {!isGeneral && c.exists !== false && c.writeback === false && (
        <div className="mod-warn">ℹ️ 此字段不在自动写回白名单，采纳后需人工改库</div>
      )}

      {/* 元信息 */}
      <div className="mod-card-meta">
        <span className="mod-tag target">{c.type_label || item.target_type}{item.target_id != null ? ` #${item.target_id}` : ''}</span>
        <span className="mod-tag user">
          {item.submitter_name || item.submitter_username || `uid:${item.user_id}`}
        </span>
        {item.created_at && (
          <span className="mod-tag" style={{ marginLeft: 'auto' }}>
            {new Date(item.created_at).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })}
          </span>
        )}
      </div>

      {/* 内容：字段类→现值/建议值对比；通用类→报错正文 */}
      {isGeneral ? (
        <div className="mod-diff-box">
          <div className="mod-diff-label new">报错内容</div>
          <div className="mod-diff-val">{item.proposed_value}</div>
        </div>
      ) : (
        <div className="mod-diff">
          <div className="mod-diff-box">
            <div className="mod-diff-label old">现值（库内当前）</div>
            <div className={`mod-diff-val${!(c.live_value ?? item.current_value) ? ' empty' : ''}`}>
              {c.live_value ?? item.current_value ?? '（空）'}
            </div>
          </div>
          <div className="mod-diff-box">
            <div className="mod-diff-label new">建议改为</div>
            <div className="mod-diff-val">{item.proposed_value}</div>
          </div>
        </div>
      )}

      {/* 采纳后影响哪里 */}
      {c.impact && c.impact.length > 0 && (
        <div className="mod-impact">
          <span className="mod-impact-label">采纳后影响</span>
          {c.impact.map((x, i) => <span key={i} className="mod-impact-chip">{x}</span>)}
        </div>
      )}

      {/* 理由 / 出处 */}
      {item.reason && (
        <div>
          <div className="mod-reason-label">理由 / 出处</div>
          <div className="mod-reason">{item.reason}</div>
        </div>
      )}

      {/* 原文证据（C16）：审核据此判定 */}
      {(c.quote || c.chapter_ref) && (
        <div className="mod-evidence">
          <div className="mod-reason-label">
            原文证据
            {c.quote_verified === true && <span className="mod-ev-ok">✓ 命中原文</span>}
            {c.quote_verified === false && <span className="mod-ev-no">⚠ 未在该章命中（请人工核对）</span>}
          </div>
          {c.chapter_ref && <span className="mod-ev-ch">{c.chapter_ref}</span>}
          {c.quote && <div className="mod-ev-quote">「{c.quote}」</div>}
        </div>
      )}

      {/* 审核理由（会通知提交者；驳回强烈建议填） */}
      {!done && (
        <div>
          <div className="mod-reason-label">审核理由 · 会随通知发给提交者</div>
          <textarea
            className="mod-note-input"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={busy}
            rows={2}
            placeholder="例：原文第N章「…」支持此改动，采纳 / 与原文不符，未通过 / 已有更准表述"
          />
        </div>
      )}

      {/* 操作行 */}
      <div className="mod-card-actions">
        {msg && <span className={`mod-action-msg ${msg.type}`}>{msg.text}</span>}
        {!done && (
          <>
            <button className="mod-action-btn mod-btn-reject" disabled={busy} onClick={() => handle('reject')}>
              驳回
            </button>
            <button className="mod-action-btn mod-btn-accept" disabled={busy} onClick={() => handle('accept')}>
              采纳
            </button>
          </>
        )}
      </div>
    </div>
  )
}

/* ---------- 管理员区：用户提权 + 审计日志（仅 admin）---------- */
const ROLE_CN = { admin: '管理员', mod: '协管', user: '用户' }
const ACTION_CN = {
  suggestion_accept: '采纳纠错', suggestion_reject: '驳回纠错',
  comment_delete: '删除评论', role_change: '角色变更',
}

function AdminPanel() {
  const [users, setUsers] = useState([])
  const [log, setLog] = useState([])
  const [revs, setRevs] = useState([])
  const [busyId, setBusyId] = useState(null)
  const [revBusy, setRevBusy] = useState(null)
  const [msg, setMsg] = useState('')
  const [showLog, setShowLog] = useState(false)
  const [showRevs, setShowRevs] = useState(false)

  const load = useCallback(async () => {
    try {
      const [u, l, rv] = await Promise.all([
        getAdminUsers().catch(() => ({ items: [] })),
        getModerationLog(30).catch(() => ({ items: [] })),
        getRevisions(30).catch(() => ({ items: [] })),
      ])
      setUsers(u.items || [])
      setLog(l.items || [])
      setRevs(rv.items || [])
    } catch { /* ignore */ }
  }, [])
  useEffect(() => { load() }, [load])

  async function revertOne(r) {
    if (r.reverted || revBusy) return
    if (!window.confirm(`确认把「${r.target_type}·${r.field}」还原为旧值？`)) return
    setRevBusy(r.log_id); setMsg('')
    try {
      await revertRevision(r.log_id)
      setMsg('已还原为采纳前的旧值')
      await load()
    } catch (e) {
      setMsg(e.message || '还原失败')
    } finally { setRevBusy(null) }
  }

  function snipVal(v) {
    const s = v == null ? '（空）' : String(v)
    return s.length > 30 ? s.slice(0, 30) + '…' : s
  }

  async function changeRole(u, role) {
    if (role === u.role) return
    setBusyId(u.id); setMsg('')
    try {
      await setUserRole(u.id, role)
      setMsg(`已将 ${u.display_name || u.username} 设为${ROLE_CN[role]}`)
      await load()
    } catch (e) {
      setMsg(e.message || '操作失败')
    } finally { setBusyId(null) }
  }

  return (
    <div className="mod-admin">
      <div className="mod-admin-h">系统管理 · 用户与权限</div>
      <div className="mod-userlist">
        {users.map((u) => (
          <div className="mod-userrow" key={u.id}>
            <span className="mod-uname">{u.display_name || u.username}</span>
            <span className="mod-uat">@{u.username}</span>
            <span className={`mod-tag role-${u.role}`}>{ROLE_CN[u.role] || u.role}</span>
            {u.role === 'admin' ? (
              <span className="mod-ulock">管理员需手动改库</span>
            ) : (
              <span className="mod-uactions">
                {['user', 'mod'].map((r) => (
                  <button
                    key={r}
                    className={`mod-rolebtn${u.role === r ? ' active' : ''}`}
                    disabled={busyId === u.id || u.role === r}
                    onClick={() => changeRole(u, r)}
                  >{ROLE_CN[r]}</button>
                ))}
              </span>
            )}
          </div>
        ))}
      </div>
      {msg && <div className="mod-admin-msg">{msg}</div>}

      <button className="mod-logtoggle" onClick={() => setShowLog((v) => !v)}>
        {showLog ? '▾' : '▸'} 审计日志（最近 {log.length} 条）
      </button>
      {showLog && (
        <div className="mod-loglist">
          {log.length === 0 && <div className="mod-logempty">暂无记录</div>}
          {log.map((e) => (
            <div className="mod-logrow" key={e.id}>
              <span className="mod-logaction">{ACTION_CN[e.action] || e.action}</span>
              <span className="mod-logmeta">{e.target_kind}#{e.target_id} · by {e.actor_name || e.actor_id}</span>
              {e.reason && <span className="mod-logreason">{e.reason}</span>}
              <span className="mod-logtime">{String(e.created_at || '').slice(5, 16)}</span>
            </div>
          ))}
        </div>
      )}

      <button className="mod-logtoggle" onClick={() => setShowRevs((v) => !v)}>
        {showRevs ? '▾' : '▸'} 修订史 · 一键还原（{revs.length} 条采纳写回）
      </button>
      {showRevs && (
        <div className="mod-loglist">
          {revs.length === 0 && <div className="mod-logempty">暂无可还原的写回记录</div>}
          {revs.map((r) => (
            <div className={`mod-revrow${r.reverted ? ' reverted' : ''}`} key={r.log_id}>
              <span className="mod-logmeta">{r.target_type}·{r.field} #{r.target_id}</span>
              <span className="mod-revdiff">
                <span className="mod-revold">{snipVal(r.old_value)}</span>
                <span className="mod-revarrow">→</span>
                <span className="mod-revnew">{snipVal(r.new_value)}</span>
              </span>
              <span className="mod-logtime">{String(r.created_at || '').slice(5, 16)}</span>
              {r.reverted ? (
                <span className="mod-revdone">已还原</span>
              ) : (
                <button className="mod-revbtn" disabled={revBusy === r.log_id} onClick={() => revertOne(r)}>
                  {revBusy === r.log_id ? '…' : '↩ 还原'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/* ---------- 审核队列页主体 ---------- */
export default function Moderation() {
  injectStyle()
  const { user, loading: authLoading } = useAuth()

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const isMod = user && (user.role === 'mod' || user.role === 'admin')

  const fetchPending = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await getSuggestions('pending')
      setItems(Array.isArray(data) ? data : (data.items ?? []))
    } catch (err) {
      setError(err.message || '加载失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (isMod) fetchPending()
  }, [isMod, fetchPending])

  /* 权限门 */
  if (authLoading) {
    return (
      <div className="mod-page">
        <div className="mod-state">
          <div className="mod-state-icon">⟳</div>
          <div>鉴权中…</div>
        </div>
      </div>
    )
  }
  if (!user || !isMod) {
    return (
      <div className="mod-page">
        <div className="mod-state">
          <div className="mod-state-icon">⊘</div>
          <div>需要管理员权限</div>
          {!user && <div className="mod-state-tip">请先登录</div>}
        </div>
      </div>
    )
  }

  return (
    <div className="mod-page">
      <div className="mod-header">
        <h1 className="mod-title">审核队列</h1>
        {!loading && <span className="mod-count">{items.length} 条待审</span>}
        <button className="mod-refresh" onClick={fetchPending} disabled={loading}>
          {loading ? '加载中…' : '↻ 刷新'}
        </button>
      </div>

      {/* 管理员专区：用户提权 + 审计日志 */}
      {user.role === 'admin' && <AdminPanel />}

      {/* 错误 */}
      {error && (
        <div className="mod-state">
          <div className="mod-state-icon">✕</div>
          <div>{error}</div>
          <button className="mod-refresh" onClick={fetchPending}>重试</button>
        </div>
      )}

      {/* 加载中 */}
      {loading && !error && (
        <div className="mod-state">
          <div className="mod-state-icon">⟳</div>
          <div>加载中…</div>
        </div>
      )}

      {/* 空态 */}
      {!loading && !error && items.length === 0 && (
        <div className="mod-state">
          <div className="mod-state-icon">✓</div>
          <div>暂无待审建议</div>
        </div>
      )}

      {/* 列表 */}
      {!loading && !error && items.length > 0 && (
        <div className="mod-list">
          {items.map((item) => (
            <SuggestionCard
              key={item.id}
              item={item}
              onReviewed={fetchPending}
            />
          ))}
        </div>
      )}
    </div>
  )
}
