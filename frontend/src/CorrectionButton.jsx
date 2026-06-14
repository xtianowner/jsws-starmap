import React, { useState, useEffect } from 'react'
import { useAuth } from './AuthContext.jsx'
import { postSuggestion } from './api.js'

const styles = `
.cb-trigger {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: transparent;
  color: var(--cyan);
  font-family: var(--mono);
  font-size: 0.75rem;
  cursor: pointer;
  opacity: 0.7;
  transition: opacity 0.15s, border-color 0.15s, background 0.15s;
}
.cb-trigger:hover {
  opacity: 1;
  border-color: var(--cyan);
  background: rgba(106,224,255,0.07);
}
.cb-trigger.cb-unauth {
  color: var(--text-dim);
  border-color: var(--line);
}
.cb-trigger.cb-unauth:hover {
  color: var(--text);
  background: rgba(255,255,255,0.04);
  border-color: var(--text-dim);
}

/* overlay */
.cb-overlay {
  position: fixed;
  inset: 0;
  z-index: 9000;
  background: rgba(0,0,0,0.65);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  backdrop-filter: blur(3px);
  animation: cb-fade 0.16s ease both;
}
@keyframes cb-fade { from { opacity: 0; } to { opacity: 1; } }
.cb-modal {
  background: var(--bg-panel);
  border: 1px solid color-mix(in srgb, var(--cyan) 22%, var(--line));
  border-radius: 10px;
  padding: 28px 28px 24px;
  width: 100%;
  max-width: 480px;
  box-shadow: 0 0 40px rgba(106,224,255,0.1), 0 16px 48px rgba(0,0,0,0.5);
  display: flex;
  flex-direction: column;
  gap: 16px;
  animation: cb-rise 0.18s ease both;
}
@keyframes cb-rise { from { opacity: 0; transform: translateY(10px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
.cb-modal-title {
  font-family: var(--display);
  font-size: 1.05rem;
  color: var(--cyan);
  margin: 0;
  letter-spacing: 0.03em;
}
.cb-meta {
  font-family: var(--mono);
  font-size: 0.72rem;
  color: var(--text-dim);
  background: rgba(255,255,255,0.03);
  border: 1px solid var(--line);
  border-radius: 4px;
  padding: 6px 10px;
  line-height: 1.6;
}
.cb-meta span { color: var(--text); }
.cb-label {
  font-family: var(--mono);
  font-size: 0.75rem;
  color: var(--text-dim);
  margin-bottom: 4px;
  display: block;
}
.cb-label em {
  color: var(--magenta);
  font-style: normal;
  font-size: 0.68rem;
}
.cb-input, .cb-textarea {
  width: 100%;
  box-sizing: border-box;
  background: rgba(255,255,255,0.03);
  border: 1px solid var(--line);
  border-radius: 5px;
  color: var(--text);
  font-family: var(--mono);
  font-size: 0.82rem;
  padding: 8px 10px;
  resize: vertical;
  outline: none;
  transition: border-color 0.15s;
}
.cb-input:focus, .cb-textarea:focus {
  border-color: var(--cyan);
  box-shadow: 0 0 0 3px rgba(106,224,255,0.1);
}
.cb-textarea { min-height: 80px; }
.cb-actions {
  display: flex;
  gap: 10px;
  justify-content: flex-end;
  margin-top: 4px;
}
.cb-btn {
  padding: 7px 18px;
  border-radius: 5px;
  font-family: var(--mono);
  font-size: 0.8rem;
  cursor: pointer;
  border: 1px solid transparent;
  transition: opacity 0.15s, background 0.15s;
}
.cb-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.cb-btn:focus-visible, .cb-trigger:focus-visible { outline: 2px solid var(--cyan); outline-offset: 2px; }
.cb-btn-submit:hover:not(:disabled) { box-shadow: 0 0 14px rgba(106,224,255,0.35); }
.cb-btn-cancel {
  background: transparent;
  border-color: var(--line);
  color: var(--text-dim);
}
.cb-btn-cancel:hover:not(:disabled) { border-color: var(--text-dim); color: var(--text); }
.cb-btn-submit {
  background: var(--cyan);
  color: #0a0e1a;
  font-weight: 700;
}
.cb-btn-submit:hover:not(:disabled) { opacity: 0.85; }
.cb-error {
  font-family: var(--mono);
  font-size: 0.75rem;
  color: var(--magenta);
  margin: 0;
}
.cb-success {
  font-family: var(--mono);
  font-size: 0.8rem;
  color: var(--cyan);
  text-align: center;
  padding: 12px 0 4px;
  letter-spacing: 0.04em;
}
@media (prefers-reduced-motion: reduce) { .cb-overlay, .cb-modal { animation: none; } .cb-trigger, .cb-input, .cb-textarea, .cb-btn { transition: none; } }
`

function injectStyle() {
  if (typeof document === 'undefined') return
  if (document.getElementById('cb-styles')) return
  const el = document.createElement('style')
  el.id = 'cb-styles'
  el.textContent = styles
  document.head.appendChild(el)
}

export default function CorrectionButton({ targetType, targetId, field, currentValue }) {
  injectStyle()
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [proposed, setProposed] = useState('')
  const [reason, setReason] = useState('')
  const [chapterRef, setChapterRef] = useState('')
  const [quote, setQuote] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  function handleOpen() {
    if (!user) return
    setOpen(true)
    setProposed('')
    setReason('')
    setChapterRef('')
    setQuote('')
    setError('')
    setSuccess(false)
  }

  function handleClose() {
    if (submitting) return
    setOpen(false)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e) => { if (e.key === 'Escape' && !submitting) setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, submitting])

  async function handleSubmit(e) {
    e.preventDefault()
    if (!proposed.trim()) { setError('请填写建议值'); return }
    setSubmitting(true)
    setError('')
    try {
      await postSuggestion({
        target_type: targetType,
        target_id: targetId,
        ...(field ? { field } : {}),
        ...(currentValue !== undefined ? { current_value: String(currentValue) } : {}),
        proposed_value: proposed.trim(),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
        ...(chapterRef.trim() ? { chapter_ref: chapterRef.trim() } : {}),
        ...(quote.trim() ? { quote: quote.trim() } : {}),
      })
      setSuccess(true)
      setTimeout(() => { setOpen(false); setSuccess(false) }, 1800)
    } catch (err) {
      setError(err.message || '提交失败，请稍后重试')
    } finally {
      setSubmitting(false)
    }
  }

  if (!user) {
    return (
      <button
        className="cb-trigger cb-unauth"
        title="登录后可提交纠错建议"
        onClick={() => {/* 触发登录由父层处理，此处仅提示 */}}
      >
        ✎ 纠错/提建议
      </button>
    )
  }

  return (
    <>
      <button className="cb-trigger" onClick={handleOpen} title="提交纠错或建议">
        ✎ 纠错/提建议
      </button>

      {open && (
        <div className="cb-overlay" onClick={(e) => { if (e.target === e.currentTarget) handleClose() }}>
          <div className="cb-modal" role="dialog" aria-modal="true" aria-label="提交纠错建议">
            <p className="cb-modal-title">✎ 纠错 / 提建议</p>

            {/* 上下文元信息 */}
            <div className="cb-meta">
              目标：<span>{targetType}</span> / <span>{targetId}</span>
              {field && <>&nbsp;·&nbsp;字段：<span>{field}</span></>}
              {currentValue !== undefined && (
                <>&nbsp;·&nbsp;现值：<span>{String(currentValue)}</span></>
              )}
            </div>

            {success ? (
              <p className="cb-success">已提交，待审核 ✓</p>
            ) : (
              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label className="cb-label" htmlFor="cb-proposed">
                    建议值 <em>*必填</em>
                  </label>
                  <input
                    id="cb-proposed"
                    className="cb-input"
                    value={proposed}
                    onChange={(e) => setProposed(e.target.value)}
                    placeholder="填写你认为正确的内容"
                    disabled={submitting}
                    autoFocus
                  />
                </div>
                <div>
                  <label className="cb-label" htmlFor="cb-reason">
                    理由 <em>简述为何要改</em>
                  </label>
                  <textarea
                    id="cb-reason"
                    className="cb-textarea"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="例：与现值不符，正确的应是…"
                    disabled={submitting}
                  />
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <div style={{ flex: '0 0 110px' }}>
                    <label className="cb-label" htmlFor="cb-chapter">
                      章节号 <em>证据</em>
                    </label>
                    <input
                      id="cb-chapter"
                      className="cb-input"
                      value={chapterRef}
                      onChange={(e) => setChapterRef(e.target.value)}
                      placeholder="如 第1207章"
                      disabled={submitting}
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label className="cb-label" htmlFor="cb-quote">
                      原文引用 <em>命中原文将自动标「已核实」</em>
                    </label>
                    <input
                      id="cb-quote"
                      className="cb-input"
                      value={quote}
                      onChange={(e) => setQuote(e.target.value)}
                      placeholder="粘贴支撑此修改的原文片段"
                      disabled={submitting}
                    />
                  </div>
                </div>
                {error && <p className="cb-error">{error}</p>}
                <div className="cb-actions">
                  <button type="button" className="cb-btn cb-btn-cancel" onClick={handleClose} disabled={submitting}>
                    取消
                  </button>
                  <button type="submit" className="cb-btn cb-btn-submit" disabled={submitting}>
                    {submitting ? '提交中…' : '提交建议'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  )
}
