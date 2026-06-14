import React, { useEffect, useState, useCallback, useRef } from 'react'
import { useAuth } from './AuthContext.jsx'
import { getComments, postComment, deleteComment, voteComment, unvoteComment } from './api.js'

/* ─── 时间格式化（归一时区：评论 created_at 多为无时区 UTC，需补 Z 否则差 8h）─── */
function fmtTime(iso) {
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
  return d.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric', year: 'numeric' })
}

/* ─── Phase-2 交互样式注入（内联样式做不了 :hover/:focus-visible）─── */
const _css = `
.jc-vote {
  display: inline-flex; align-items: center; gap: 3px;
  background: none; border: 1px solid var(--line); color: var(--text-dim);
  font-family: var(--mono); font-size: 10px; padding: 2px 8px; border-radius: 10px;
  cursor: pointer; line-height: 1.4; transition: color .16s, background .16s, border-color .16s, box-shadow .16s;
}
.jc-vote:hover:not(:disabled) { color: var(--cyan); border-color: rgba(106,224,255,0.5); }
.jc-vote:focus-visible { outline: 2px solid var(--cyan); outline-offset: 2px; }
.jc-vote:disabled { cursor: default; opacity: 0.7; }
.jc-vote.voted { color: var(--cyan); border-color: var(--cyan); background: rgba(106,224,255,0.12); font-weight: 700; box-shadow: 0 0 8px rgba(106,224,255,0.2); }
.jc-sort { background: none; border: none; color: var(--text-dim); font-family: var(--mono); font-size: 10px; padding: 2px 7px; border-radius: 3px; cursor: pointer; transition: color .16s, background .16s; }
.jc-sort:hover:not(.active) { color: var(--text); }
.jc-sort:focus-visible { outline: 2px solid var(--cyan); outline-offset: 1px; }
.jc-sort.active { color: var(--cyan); background: rgba(106,224,255,0.1); font-weight: 700; }
.jc-act { background: none; border: none; cursor: pointer; color: var(--text-dim); font-family: var(--mono); font-size: 10px; padding: 2px 5px; border-radius: 3px; transition: color .16s, background .16s; line-height: 1.4; }
.jc-act:hover { color: var(--cyan); background: rgba(106,224,255,0.06); }
.jc-act.del:hover { color: #ff8585; background: rgba(255,120,120,0.08); }
.jc-act:focus-visible { outline: 2px solid var(--cyan); outline-offset: 1px; }
.jc-box { transition: border-color .16s ease; }
.jc-box:hover { border-color: rgba(106,224,255,0.28) !important; }
@media (prefers-reduced-motion: reduce) { .jc-vote, .jc-sort, .jc-act, .jc-box { transition: none; } }
`
function injectJcStyle() {
  if (typeof document === 'undefined' || document.getElementById('jc-styles')) return
  const el = document.createElement('style'); el.id = 'jc-styles'; el.textContent = _css
  document.head.appendChild(el)
}

/* ─── 单条评论 ─── */
function CommentItem({ comment, currentUser, onDelete, onReply, depth = 0 }) {
  const isAuthor = currentUser && (currentUser.id === comment.user_id || currentUser.username === comment.username)
  const isMod = currentUser && currentUser.role === 'mod'
  const canDelete = isAuthor || isMod
  const [deleting, setDeleting] = useState(false)

  // 赞同票（只赞不踩）
  const [voteCount, setVoteCount] = useState(comment.vote_count || 0)
  const [voted, setVoted] = useState(!!comment.voted_by_me)
  const [voting, setVoting] = useState(false)
  useEffect(() => {
    setVoteCount(comment.vote_count || 0)
    setVoted(!!comment.voted_by_me)
  }, [comment.vote_count, comment.voted_by_me])

  async function toggleVote() {
    if (!currentUser || voting) return
    setVoting(true)
    const next = !voted
    setVoted(next); setVoteCount((c) => c + (next ? 1 : -1)) // 乐观更新
    try {
      const res = next ? await voteComment(comment.id) : await unvoteComment(comment.id)
      if (res && typeof res.vote_count === 'number') {
        setVoteCount(res.vote_count); setVoted(!!res.voted_by_me)
      }
    } catch {
      setVoted(!next); setVoteCount((c) => c + (next ? -1 : 1)) // 回滚
    } finally { setVoting(false) }
  }

  async function handleDelete() {
    if (!window.confirm('确认删除这条评论？')) return
    setDeleting(true)
    try { await onDelete(comment.id) } finally { setDeleting(false) }
  }

  const displayName = comment.display_name || comment.username || '匿名'
  const indent = Math.min(depth, 3) * 14

  return (
    <div style={{
      marginLeft: indent,
      borderLeft: depth > 0 ? '2px solid var(--line)' : 'none',
      paddingLeft: depth > 0 ? 10 : 0,
      marginBottom: 6,
    }}>
      <div className="jc-box" style={styles.commentBox}>
        {/* 头部 */}
        <div style={styles.commentHeader}>
          <span style={styles.avatar}>{displayName.slice(0, 1).toUpperCase()}</span>
          <span style={styles.nickname}>{displayName}</span>
          {comment.username && comment.display_name && (
            <span style={styles.usernameTag}>@{comment.username}</span>
          )}
          <span style={styles.time}>{fmtTime(comment.created_at)}</span>
          <div style={{ flex: 1 }} />
          <button
            className={`jc-vote${voted ? ' voted' : ''}`}
            onClick={toggleVote}
            disabled={!currentUser || voting}
            title={currentUser ? (voted ? '取消赞同' : '赞同') : '登录后可赞同'}
          >
            ▲ {voteCount}
          </button>
          {currentUser && (
            <button
              className="jc-act"
              onClick={() => onReply(comment)}
              title="回复"
            >
              ↩ 回复
            </button>
          )}
          {canDelete && (
            <button
              className="jc-act del"
              style={{ opacity: deleting ? 0.5 : 1 }}
              onClick={handleDelete}
              disabled={deleting}
              title="删除"
            >
              {deleting ? '…' : '✕'}
            </button>
          )}
        </div>
        {/* 正文 */}
        <div style={styles.commentBody}>{comment.body}</div>
      </div>
      {/* 子回复 */}
      {comment.replies && comment.replies.length > 0 && (
        <div style={{ marginTop: 4 }}>
          {comment.replies.map(r => (
            <CommentItem
              key={r.id}
              comment={r}
              currentUser={currentUser}
              onDelete={onDelete}
              onReply={onReply}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  )
}

/* ─── 输入框 ─── */
function CommentInput({ replyTo, onCancelReply, onSubmit, loading }) {
  const [body, setBody] = useState('')
  const textareaRef = useRef(null)

  useEffect(() => {
    if (replyTo) textareaRef.current?.focus()
  }, [replyTo])

  async function handleSubmit(e) {
    e.preventDefault()
    const trimmed = body.trim()
    if (!trimmed) return
    const ok = await onSubmit(trimmed)
    if (ok) setBody('')
  }

  return (
    <form onSubmit={handleSubmit} style={styles.inputForm}>
      {replyTo && (
        <div style={styles.replyBanner}>
          <span style={{ color: 'var(--text-dim)' }}>
            回复 <span style={{ color: 'var(--cyan)' }}>
              {replyTo.display_name || replyTo.username}
            </span>
          </span>
          <button type="button" style={styles.cancelBtn} onClick={onCancelReply}>取消</button>
        </div>
      )}
      <div style={styles.inputRow}>
        <textarea
          ref={textareaRef}
          value={body}
          onChange={e => setBody(e.target.value)}
          placeholder={replyTo ? '写下你的回复…' : '写下评论…'}
          rows={2}
          style={styles.textarea}
          onKeyDown={e => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleSubmit(e)
          }}
        />
        <button
          type="submit"
          disabled={loading || !body.trim()}
          style={styles.submitBtn}
        >
          {loading ? '…' : '发送'}
        </button>
      </div>
      <div style={styles.hint}>Ctrl+Enter 快速发送</div>
    </form>
  )
}

/* ─── 主组件 ─── */
export default function Comments({ targetType, targetId }) {
  injectJcStyle()
  const { user } = useAuth()
  const [comments, setComments] = useState([])
  const [loadState, setLoadState] = useState('idle') // idle | loading | done | error
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [replyTo, setReplyTo] = useState(null) // comment object
  const [sort, setSort] = useState('latest')   // latest | hot

  /* ── 加载 ── */
  const load = useCallback(async () => {
    if (!targetId) return
    setLoadState('loading')
    setError('')
    try {
      const data = await getComments(targetType, targetId, sort)
      // data 可能是数组，也可能是 { comments: [...] }
      const list = Array.isArray(data) ? data : (data.comments || [])
      setComments(list)
      setLoadState('done')
    } catch (e) {
      setError(e.message || '加载失败')
      setLoadState('error')
    }
  }, [targetType, targetId, sort])

  useEffect(() => { load() }, [load])

  /* ── 删除 ── */
  async function handleDelete(id) {
    try {
      await deleteComment(id)
      // 从本地状态移除（含子回复）
      setComments(prev => removeComment(prev, id))
    } catch (e) {
      alert('删除失败：' + (e.message || '未知错误'))
    }
  }

  function removeComment(list, id) {
    return list
      .filter(c => c.id !== id)
      .map(c => ({
        ...c,
        replies: c.replies ? removeComment(c.replies, id) : [],
      }))
  }

  /* ── 发送 ── */
  async function handleSubmit(body) {
    setSubmitting(true)
    setSubmitError('')
    try {
      await postComment({
        target_type: targetType,
        target_id: targetId,
        body,
        parent_id: replyTo ? replyTo.id : undefined,
      })
      setReplyTo(null)
      await load()
      return true
    } catch (e) {
      setSubmitError(e.message || '发送失败')
      return false
    } finally {
      setSubmitting(false)
    }
  }

  /* ── 渲染 ── */
  const totalCount = countAll(comments)

  return (
    <div style={styles.root}>
      {/* 标题栏 */}
      <div style={styles.header}>
        <span style={styles.headerLabel}>评论区</span>
        <span style={styles.count}>{loadState === 'done' ? `${totalCount} 条` : ''}</span>
        <div style={styles.sortToggle}>
          {['latest', 'hot'].map((s) => (
            <button
              key={s}
              className={`jc-sort${sort === s ? ' active' : ''}`}
              onClick={() => setSort(s)}
              disabled={loadState === 'loading'}
            >
              {s === 'latest' ? '最新' : '最热'}
            </button>
          ))}
        </div>
        <button style={styles.refreshBtn} onClick={load} title="刷新" disabled={loadState === 'loading'}>
          {loadState === 'loading' ? '⟳' : '↻'}
        </button>
      </div>

      {/* 错误 */}
      {error && (
        <div style={styles.errBanner}>
          <span style={{ color: '#e87070' }}>{error}</span>
          <button style={styles.retryBtn} onClick={load}>重试</button>
        </div>
      )}

      {/* 评论列表 */}
      <div style={styles.list}>
        {loadState === 'loading' && (
          <div style={styles.placeholder}>
            {[1, 2, 3].map(i => <div key={i} style={styles.skeleton} />)}
          </div>
        )}
        {loadState === 'done' && comments.length === 0 && (
          <div style={styles.empty}>暂无评论，来抢沙发吧</div>
        )}
        {loadState === 'done' && comments.map(c => (
          <CommentItem
            key={c.id}
            comment={c}
            currentUser={user}
            onDelete={handleDelete}
            onReply={setReplyTo}
            depth={0}
          />
        ))}
      </div>

      {/* 输入区 */}
      <div style={styles.inputArea}>
        {user ? (
          <>
            <CommentInput
              replyTo={replyTo}
              onCancelReply={() => setReplyTo(null)}
              onSubmit={handleSubmit}
              loading={submitting}
            />
            {submitError && (
              <div style={{ color: '#e87070', fontSize: 11, marginTop: 4, fontFamily: 'var(--mono)' }}>
                {submitError}
              </div>
            )}
          </>
        ) : (
          <div style={styles.loginPrompt}>
            <span style={{ color: 'var(--text-dim)' }}>登录后参与讨论</span>
          </div>
        )}
      </div>
    </div>
  )
}

function countAll(list) {
  let n = 0
  for (const c of list) {
    n++
    if (c.replies) n += countAll(c.replies)
  }
  return n
}

/* ─── 样式对象 ─── */
const styles = {
  root: {
    fontFamily: '-apple-system, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
    fontSize: 13,
    color: 'var(--text)',
    padding: '12px 0 0',
    borderTop: '1px solid var(--line)',
    display: 'flex',
    flexDirection: 'column',
    gap: 0,
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  headerLabel: {
    fontFamily: 'var(--display)',
    fontSize: 11,
    letterSpacing: 2,
    color: 'var(--cyan)',
    textTransform: 'uppercase',
  },
  count: {
    fontFamily: 'var(--mono)',
    fontSize: 10,
    color: 'var(--text-dim)',
  },
  sortToggle: {
    marginLeft: 'auto',
    display: 'flex',
    gap: 2,
  },
  sortBtn: {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    color: 'var(--text-dim)',
    fontFamily: 'var(--mono)',
    fontSize: 10,
    padding: '2px 7px',
    borderRadius: 3,
    transition: 'color 0.15s, background 0.15s',
  },
  sortBtnActive: {
    background: 'rgba(106,224,255,0.1)',
    border: 'none',
    cursor: 'pointer',
    color: 'var(--cyan)',
    fontFamily: 'var(--mono)',
    fontSize: 10,
    fontWeight: 700,
    padding: '2px 7px',
    borderRadius: 3,
  },
  refreshBtn: {
    marginLeft: 'auto',
    background: 'none',
    border: 'none',
    color: 'var(--text-dim)',
    cursor: 'pointer',
    fontSize: 15,
    padding: '0 4px',
    lineHeight: 1,
    transition: 'color 0.15s',
  },
  list: {
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
    maxHeight: 360,
    overflowY: 'auto',
    paddingRight: 2,
    marginBottom: 8,
  },
  commentBox: {
    background: 'var(--bg-panel)',
    border: '1px solid var(--line)',
    borderRadius: 6,
    padding: '8px 10px',
    transition: 'border-color 0.15s',
  },
  commentHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    marginBottom: 5,
    flexWrap: 'wrap',
  },
  avatar: {
    width: 20,
    height: 20,
    borderRadius: '50%',
    background: 'linear-gradient(135deg, var(--cyan), var(--magenta))',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 10,
    fontWeight: 700,
    color: '#05060f',
    flexShrink: 0,
    lineHeight: '20px',
    textAlign: 'center',
  },
  nickname: {
    fontWeight: 600,
    fontSize: 12,
    color: 'var(--text)',
  },
  usernameTag: {
    fontFamily: 'var(--mono)',
    fontSize: 10,
    color: 'var(--text-dim)',
  },
  time: {
    fontFamily: 'var(--mono)',
    fontSize: 10,
    color: 'var(--text-dim)',
    marginLeft: 2,
  },
  commentBody: {
    color: 'var(--text)',
    fontSize: 13,
    lineHeight: 1.6,
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
  },
  actionBtn: {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    color: 'var(--text-dim)',
    fontFamily: 'var(--mono)',
    fontSize: 10,
    padding: '2px 5px',
    borderRadius: 3,
    transition: 'color 0.15s, background 0.15s',
    lineHeight: 1.4,
  },
  voteBtn: {
    background: 'none',
    border: '1px solid var(--line)',
    cursor: 'pointer',
    color: 'var(--text-dim)',
    fontFamily: 'var(--mono)',
    fontSize: 10,
    padding: '2px 8px',
    borderRadius: 10,
    transition: 'color 0.15s, background 0.15s, border-color 0.15s',
    lineHeight: 1.4,
  },
  voteBtnActive: {
    background: 'rgba(106,224,255,0.12)',
    border: '1px solid var(--cyan)',
    cursor: 'pointer',
    color: 'var(--cyan)',
    fontFamily: 'var(--mono)',
    fontSize: 10,
    fontWeight: 700,
    padding: '2px 8px',
    borderRadius: 10,
    transition: 'color 0.15s, background 0.15s, border-color 0.15s',
    lineHeight: 1.4,
  },
  inputArea: {
    borderTop: '1px solid var(--line)',
    paddingTop: 10,
  },
  inputForm: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  replyBanner: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontSize: 11,
    fontFamily: 'var(--mono)',
    background: 'rgba(106,224,255,0.05)',
    border: '1px solid rgba(106,224,255,0.15)',
    borderRadius: 4,
    padding: '4px 8px',
  },
  cancelBtn: {
    marginLeft: 'auto',
    background: 'none',
    border: 'none',
    color: 'var(--text-dim)',
    cursor: 'pointer',
    fontSize: 10,
    fontFamily: 'var(--mono)',
    padding: '1px 4px',
  },
  inputRow: {
    display: 'flex',
    gap: 8,
    alignItems: 'flex-end',
  },
  textarea: {
    flex: 1,
    background: 'var(--bg-panel)',
    border: '1px solid var(--line)',
    borderRadius: 6,
    color: 'var(--text)',
    fontFamily: '-apple-system, "PingFang SC", system-ui, sans-serif',
    fontSize: 12,
    lineHeight: 1.5,
    padding: '7px 10px',
    resize: 'none',
    outline: 'none',
    transition: 'border-color 0.15s',
  },
  submitBtn: {
    background: 'linear-gradient(135deg, rgba(106,224,255,0.15), rgba(232,121,249,0.12))',
    border: '1px solid var(--cyan)',
    borderRadius: 6,
    color: 'var(--cyan)',
    fontFamily: 'var(--mono)',
    fontSize: 12,
    fontWeight: 600,
    padding: '0 14px',
    height: 54,
    cursor: 'pointer',
    letterSpacing: 1,
    transition: 'background 0.15s, opacity 0.15s',
    flexShrink: 0,
    whiteSpace: 'nowrap',
  },
  hint: {
    fontFamily: 'var(--mono)',
    fontSize: 9,
    color: 'var(--text-dim)',
    opacity: 0.6,
    letterSpacing: 1,
  },
  loginPrompt: {
    textAlign: 'center',
    padding: '10px 0',
    fontFamily: 'var(--mono)',
    fontSize: 11,
    letterSpacing: 1,
    borderRadius: 6,
    border: '1px dashed var(--line)',
    background: 'rgba(10,15,30,0.4)',
  },
  placeholder: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  skeleton: {
    height: 56,
    borderRadius: 6,
    background: 'linear-gradient(90deg, var(--bg-panel) 25%, rgba(28,39,64,0.6) 50%, var(--bg-panel) 75%)',
    backgroundSize: '200% 100%',
    animation: 'shimmer 1.4s infinite',
  },
  empty: {
    textAlign: 'center',
    color: 'var(--text-dim)',
    fontFamily: 'var(--mono)',
    fontSize: 11,
    letterSpacing: 1,
    padding: '20px 0',
    opacity: 0.7,
  },
  errBanner: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    background: 'rgba(232,112,112,0.08)',
    border: '1px solid rgba(232,112,112,0.25)',
    borderRadius: 5,
    padding: '6px 10px',
    fontSize: 11,
    fontFamily: 'var(--mono)',
    marginBottom: 8,
  },
  retryBtn: {
    marginLeft: 'auto',
    background: 'none',
    border: '1px solid rgba(232,112,112,0.4)',
    borderRadius: 4,
    color: '#e87070',
    cursor: 'pointer',
    fontSize: 10,
    fontFamily: 'var(--mono)',
    padding: '2px 8px',
  },
}
