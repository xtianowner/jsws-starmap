import React, { useState, useCallback, useRef, useEffect } from 'react'
import { ask } from '../api.js'
import Starfield from '../Starfield.jsx'
import SpaceBackdrop from '../SpaceBackdrop.jsx'

/* ---- 示例问题 ---- */
const EXAMPLES = [
  '夏新和冷雪瞳怎么认识的？',
  '弑神会是什么组织？',
  '舒月舞和夏新的关系如何？',
  '江南大学电竞社有哪些核心成员？',
  '赛博世界里的"神"指的是什么？',
  '主角夏新最重要的成长节点是什么？',
]

/* ---- 打字机效果 hook ---- */
function useTypewriter(text, speed = 18) {
  const [displayed, setDisplayed] = useState('')
  const rafRef = useRef(null)

  useEffect(() => {
    setDisplayed('')
    if (!text) return
    let i = 0
    const tick = () => {
      i++
      setDisplayed(text.slice(0, i))
      if (i < text.length) {
        rafRef.current = setTimeout(tick, speed)
      }
    }
    rafRef.current = setTimeout(tick, speed)
    return () => clearTimeout(rafRef.current)
  }, [text, speed])

  return displayed
}

/* ---- 引用块组件 ---- */
function CitationCard({ citation, idx }) {
  return (
    <div style={styles.citationCard}>
      <div style={styles.citationMeta}>
        <span style={styles.citationChapter}>第 {citation.chapter} 章</span>
        <span style={styles.citationIdx}>#{idx + 1}</span>
      </div>
      <div style={styles.citationText}>{citation.text}</div>
    </div>
  )
}

/* ---- 扫描线动画组件 ---- */
function ScanLine() {
  return (
    <div style={styles.scanLineWrap}>
      <div style={styles.scanLineBar} />
    </div>
  )
}

/* ---- 主组件 ---- */
export default function Ask() {
  const [question, setQuestion]     = useState('')
  const [loading, setLoading]       = useState(false)
  const [error, setError]           = useState(null)
  const [result, setResult]         = useState(null)   // { answer, citations }
  const [submitted, setSubmitted]   = useState('')     // 已提交的问题
  const inputRef                    = useRef(null)

  const typedAnswer = useTypewriter(result?.answer ?? '', 14)

  const doAsk = useCallback(async (q) => {
    const trimmed = q.trim()
    if (!trimmed || loading) return
    setSubmitted(trimmed)
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const data = await ask(trimmed)
      setResult(data)
    } catch (e) {
      setError(e.message || '世界问答服务暂时离线')
    } finally {
      setLoading(false)
    }
  }, [loading])

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      doAsk(question)
    }
  }

  const handleExample = (ex) => {
    setQuestion(ex)
    inputRef.current?.focus()
    doAsk(ex)
  }

  const handleReset = () => {
    setQuestion('')
    setResult(null)
    setError(null)
    setSubmitted('')
    inputRef.current?.focus()
  }

  const hasResult = result !== null
  const hasCitations = result?.citations?.length > 0

  return (
    <div style={styles.root}>
      <style>{`
        .ask-input:focus-visible { outline: none; box-shadow: 0 0 0 2px rgba(106,224,255,0.35); border-radius: 6px; }
        .ask-btn:focus-visible { outline: 2px solid var(--cyan); outline-offset: 2px; }
        @media (prefers-reduced-motion: reduce) { .ask-input, .ask-btn { transition: none !important; } }
      `}</style>
      <SpaceBackdrop />
      <Starfield />

      {/* ---- 页头 ---- */}
      <div style={styles.header}>
        <div style={styles.headerIcon}>◈</div>
        <h1 style={styles.title}>WORLD · ASK</h1>
        <div style={styles.subtitle}>世界问答 · RAG 知识引擎</div>
        <div style={styles.headerLine} />
      </div>

      {/* ---- 输入区 ---- */}
      <div style={styles.inputSection}>
        <div style={styles.inputWrap}>
          <span style={styles.inputPrefix}>ASK&gt;</span>
          <textarea
            ref={inputRef}
            className="ask-input"
            style={styles.textarea}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="向《绝世无双》世界问任意问题…（Enter 提交 · Shift+Enter 换行）"
            rows={3}
            autoFocus
            spellCheck={false}
            disabled={loading}
          />
        </div>
        <div style={styles.inputFooter}>
          <span style={styles.inputHint}>
            {question.length > 0
              ? `${question.length} 字 · Enter 提交`
              : 'Shift+Enter 换行 · Enter 提交'}
          </span>
          <button
            className="ask-btn"
            style={{
              ...styles.submitBtn,
              ...(loading || !question.trim() ? styles.submitBtnDisabled : {}),
            }}
            onClick={() => doAsk(question)}
            disabled={loading || !question.trim()}
          >
            {loading ? '检索中…' : '提问 ↗'}
          </button>
        </div>
      </div>

      {/* ---- 空闲示例 ---- */}
      {!hasResult && !loading && !error && (
        <div style={styles.idleSection}>
          <div style={styles.idleLabel}>— 你可以这样问 —</div>
          <div style={styles.exampleGrid}>
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                className="ask-btn"
                style={styles.exampleBtn}
                onClick={() => handleExample(ex)}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = 'var(--cyan)'
                  e.currentTarget.style.color = 'var(--cyan)'
                  e.currentTarget.style.background = 'rgba(106,224,255,0.06)'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = 'var(--line)'
                  e.currentTarget.style.color = 'var(--text-dim)'
                  e.currentTarget.style.background = 'transparent'
                }}
              >
                <span style={styles.exampleIcon}>？</span>
                {ex}
              </button>
            ))}
          </div>
          <div style={styles.idleDecor}>
            <div style={styles.idleDecorLine} />
            <span style={styles.idleDecorText}>KNOWLEDGE BASE ONLINE</span>
            <div style={styles.idleDecorLine} />
          </div>
        </div>
      )}

      {/* ---- 加载中 ---- */}
      {loading && (
        <div style={styles.loadingSection}>
          <ScanLine />
          <div style={styles.loadingLabel}>
            <span style={styles.loadingDot} />
            检索知识库 · 生成答案中…
          </div>
          <div style={styles.loadingQuestion}>
            「{submitted}」
          </div>
          <div style={styles.loadingHint}>RAG · 向量检索 · 语义推理</div>
        </div>
      )}

      {/* ---- 错误 ---- */}
      {error && !loading && (
        <div style={styles.errorSection}>
          <div style={styles.errorIcon}>⚠</div>
          <div style={styles.errorMsg}>[ ERROR ] {error}</div>
          <button className="ask-btn" style={styles.retryBtn} onClick={() => doAsk(submitted)}>
            重试
          </button>
        </div>
      )}

      {/* ---- 结果区 ---- */}
      {hasResult && !loading && (
        <div style={styles.resultSection}>

          {/* 提问回显 */}
          <div style={styles.questionEcho}>
            <span style={styles.questionEchoLabel}>Q&gt;</span>
            <span style={styles.questionEchoText}>{submitted}</span>
            <button className="ask-btn" style={styles.resetBtn} onClick={handleReset} title="清空，重新提问">
              ✕ 新问题
            </button>
          </div>

          {/* 答案卡 */}
          <div style={styles.answerCard}>
            <div style={styles.answerHeader}>
              <span style={styles.answerHeaderIcon}>◆</span>
              <span style={styles.answerHeaderLabel}>ANSWER</span>
              <div style={styles.answerHeaderLine} />
            </div>
            <div style={styles.answerBody}>
              {typedAnswer || result.answer}
              {typedAnswer.length < (result.answer?.length ?? 0) && (
                <span style={styles.cursor}>▌</span>
              )}
            </div>
          </div>

          {/* 引用列表 */}
          {hasCitations && (
            <div style={styles.citationsSection}>
              <div style={styles.citationsHeader}>
                <span style={styles.citationsIcon}>§</span>
                <span style={styles.citationsLabel}>原文引用</span>
                <span style={styles.citationsCount}>{result.citations.length}</span>
                <div style={styles.citationsLine} />
              </div>
              <div style={styles.citationsList}>
                {result.citations.map((c, i) => (
                  <CitationCard key={i} citation={c} idx={i} />
                ))}
              </div>
            </div>
          )}

          {!hasCitations && (
            <div style={styles.noCitations}>
              ◌ 本次回答未引用具体章节片段
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/* ================================================================
   样式对象（内联，不引入额外 CSS 文件）
   ================================================================ */
const styles = {
  root: {
    position: 'relative',
    height: '100%',
    width: '100%',
    overflowY: 'auto',
    overflowX: 'hidden',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    paddingBottom: 60,
  },

  /* ---- 页头 ---- */
  header: {
    textAlign: 'center',
    paddingTop: 52,
    paddingBottom: 8,
    position: 'relative',
    zIndex: 2,
    width: '100%',
  },
  headerIcon: {
    fontFamily: 'var(--display)',
    fontSize: 28,
    color: 'var(--cyan)',
    textShadow: '0 0 16px rgba(106,224,255,0.7)',
    marginBottom: 8,
  },
  title: {
    margin: 0,
    fontFamily: 'var(--display)',
    fontWeight: 800,
    fontSize: 30,
    letterSpacing: 6,
    color: '#eaf4ff',
    textShadow: '0 0 24px rgba(106,224,255,0.5)',
  },
  subtitle: {
    fontFamily: 'var(--mono)',
    fontSize: 12,
    letterSpacing: 4,
    color: 'var(--magenta)',
    marginTop: 8,
    textShadow: '0 0 8px rgba(232,121,249,0.4)',
  },
  headerLine: {
    width: 240,
    height: 1,
    background: 'linear-gradient(90deg, transparent, var(--cyan), transparent)',
    margin: '18px auto 0',
    opacity: 0.4,
  },

  /* ---- 输入区 ---- */
  inputSection: {
    width: '100%',
    maxWidth: 760,
    padding: '28px 24px 0',
    position: 'relative',
    zIndex: 2,
  },
  inputWrap: {
    display: 'flex',
    gap: 12,
    alignItems: 'flex-start',
    background: 'var(--bg-panel)',
    border: '1px solid var(--line)',
    borderRadius: 6,
    padding: '14px 16px',
    boxShadow: '0 0 20px rgba(106,224,255,0.06), inset 0 1px 0 rgba(106,224,255,0.05)',
    transition: 'border-color 0.2s',
  },
  inputPrefix: {
    fontFamily: 'var(--mono)',
    fontSize: 14,
    color: 'var(--cyan)',
    paddingTop: 3,
    flexShrink: 0,
    userSelect: 'none',
  },
  textarea: {
    flex: 1,
    background: 'transparent',
    border: 'none',
    outline: 'none',
    resize: 'none',
    fontFamily: 'var(--mono)',
    fontSize: 14,
    color: 'var(--text)',
    lineHeight: 1.7,
    letterSpacing: 0.4,
    '::placeholder': { color: 'var(--text-dim)' },
  },
  inputFooter: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingLeft: 4,
  },
  inputHint: {
    fontFamily: 'var(--mono)',
    fontSize: 11,
    color: 'var(--text-dim)',
    letterSpacing: 1,
  },
  submitBtn: {
    fontFamily: 'var(--display)',
    fontWeight: 700,
    fontSize: 13,
    letterSpacing: 2,
    color: 'var(--bg)',
    background: 'linear-gradient(135deg, var(--cyan), #3ac8f0)',
    border: 'none',
    borderRadius: 4,
    padding: '8px 22px',
    cursor: 'pointer',
    transition: 'opacity 0.15s, transform 0.1s',
    boxShadow: '0 0 12px rgba(106,224,255,0.35)',
  },
  submitBtnDisabled: {
    opacity: 0.35,
    cursor: 'not-allowed',
    boxShadow: 'none',
  },

  /* ---- 空闲示例 ---- */
  idleSection: {
    width: '100%',
    maxWidth: 760,
    padding: '36px 24px 0',
    position: 'relative',
    zIndex: 2,
  },
  idleLabel: {
    fontFamily: 'var(--mono)',
    fontSize: 11,
    letterSpacing: 3,
    color: 'var(--text-dim)',
    textAlign: 'center',
    marginBottom: 18,
  },
  exampleGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
    gap: 10,
  },
  exampleBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    background: 'transparent',
    border: '1px solid var(--line)',
    borderRadius: 5,
    padding: '11px 16px',
    fontFamily: 'var(--mono)',
    fontSize: 13,
    color: 'var(--text-dim)',
    cursor: 'pointer',
    textAlign: 'left',
    transition: 'border-color 0.15s, color 0.15s, background 0.15s',
    letterSpacing: 0.4,
  },
  exampleIcon: {
    color: 'var(--gold)',
    fontSize: 15,
    flexShrink: 0,
    fontStyle: 'normal',
  },
  idleDecor: {
    display: 'flex',
    alignItems: 'center',
    gap: 16,
    marginTop: 40,
  },
  idleDecorLine: {
    flex: 1,
    height: 1,
    background: 'var(--line)',
  },
  idleDecorText: {
    fontFamily: 'var(--mono)',
    fontSize: 10,
    letterSpacing: 3,
    color: 'var(--text-dim)',
    opacity: 0.5,
  },

  /* ---- 加载中 ---- */
  loadingSection: {
    width: '100%',
    maxWidth: 760,
    padding: '48px 24px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 14,
    position: 'relative',
    zIndex: 2,
  },
  scanLineWrap: {
    width: '100%',
    maxWidth: 480,
    height: 3,
    background: 'rgba(106,224,255,0.1)',
    borderRadius: 2,
    overflow: 'hidden',
  },
  scanLineBar: {
    height: '100%',
    width: '40%',
    background: 'linear-gradient(90deg, transparent, var(--cyan), transparent)',
    borderRadius: 2,
    animation: 'scanSlide 1.4s ease-in-out infinite',
  },
  loadingLabel: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    fontFamily: 'var(--mono)',
    fontSize: 13,
    letterSpacing: 2,
    color: 'var(--cyan)',
  },
  loadingDot: {
    width: 8,
    height: 8,
    borderRadius: '50%',
    background: 'var(--cyan)',
    display: 'inline-block',
    animation: 'pulse 1s ease-in-out infinite',
  },
  loadingQuestion: {
    fontFamily: 'var(--mono)',
    fontSize: 13,
    color: 'var(--text-dim)',
    maxWidth: 480,
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  loadingHint: {
    fontFamily: 'var(--mono)',
    fontSize: 10,
    letterSpacing: 3,
    color: 'var(--text-dim)',
    opacity: 0.5,
  },

  /* ---- 错误 ---- */
  errorSection: {
    width: '100%',
    maxWidth: 760,
    padding: '40px 24px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 12,
    position: 'relative',
    zIndex: 2,
  },
  errorIcon: {
    fontSize: 28,
    color: '#f87171',
  },
  errorMsg: {
    fontFamily: 'var(--mono)',
    fontSize: 13,
    color: '#f87171',
    letterSpacing: 1,
    textAlign: 'center',
  },
  retryBtn: {
    fontFamily: 'var(--mono)',
    fontSize: 12,
    letterSpacing: 2,
    color: 'var(--text-dim)',
    background: 'transparent',
    border: '1px solid var(--line)',
    borderRadius: 4,
    padding: '6px 18px',
    cursor: 'pointer',
    marginTop: 4,
  },

  /* ---- 结果区 ---- */
  resultSection: {
    width: '100%',
    maxWidth: 760,
    padding: '28px 24px 0',
    display: 'flex',
    flexDirection: 'column',
    gap: 20,
    position: 'relative',
    zIndex: 2,
  },
  questionEcho: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '10px 16px',
    background: 'rgba(106,224,255,0.04)',
    border: '1px solid rgba(106,224,255,0.15)',
    borderRadius: 5,
  },
  questionEchoLabel: {
    fontFamily: 'var(--mono)',
    fontSize: 12,
    color: 'var(--cyan)',
    flexShrink: 0,
    letterSpacing: 1,
  },
  questionEchoText: {
    fontFamily: 'var(--mono)',
    fontSize: 13,
    color: 'var(--text)',
    flex: 1,
    letterSpacing: 0.4,
  },
  resetBtn: {
    fontFamily: 'var(--mono)',
    fontSize: 11,
    letterSpacing: 1,
    color: 'var(--text-dim)',
    background: 'transparent',
    border: '1px solid var(--line)',
    borderRadius: 3,
    padding: '4px 12px',
    cursor: 'pointer',
    flexShrink: 0,
    transition: 'color 0.15s, border-color 0.15s',
  },

  /* ---- 答案卡 ---- */
  answerCard: {
    background: 'var(--bg-panel)',
    border: '1px solid rgba(106,224,255,0.2)',
    borderRadius: 8,
    overflow: 'hidden',
    boxShadow: '0 0 30px rgba(106,224,255,0.06)',
  },
  answerHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '12px 20px 10px',
    borderBottom: '1px solid var(--line)',
    background: 'rgba(106,224,255,0.04)',
  },
  answerHeaderIcon: {
    color: 'var(--cyan)',
    fontSize: 14,
    textShadow: '0 0 8px rgba(106,224,255,0.6)',
  },
  answerHeaderLabel: {
    fontFamily: 'var(--display)',
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: 4,
    color: 'var(--cyan)',
  },
  answerHeaderLine: {
    flex: 1,
    height: 1,
    background: 'linear-gradient(90deg, rgba(106,224,255,0.3), transparent)',
  },
  answerBody: {
    padding: '22px 24px',
    fontFamily: '-apple-system, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
    fontSize: 15,
    lineHeight: 1.85,
    color: 'var(--text)',
    letterSpacing: 0.3,
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
  },
  cursor: {
    color: 'var(--cyan)',
    animation: 'blink 0.8s step-end infinite',
  },

  /* ---- 引用 ---- */
  citationsSection: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  citationsHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
  },
  citationsIcon: {
    fontFamily: 'var(--mono)',
    fontSize: 16,
    color: 'var(--gold)',
    textShadow: '0 0 8px rgba(255,216,107,0.5)',
  },
  citationsLabel: {
    fontFamily: 'var(--display)',
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: 4,
    color: 'var(--gold)',
  },
  citationsCount: {
    fontFamily: 'var(--mono)',
    fontSize: 11,
    color: 'var(--text-dim)',
    background: 'rgba(255,216,107,0.1)',
    border: '1px solid rgba(255,216,107,0.2)',
    borderRadius: 10,
    padding: '1px 8px',
  },
  citationsLine: {
    flex: 1,
    height: 1,
    background: 'linear-gradient(90deg, rgba(255,216,107,0.25), transparent)',
  },
  citationsList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  citationCard: {
    background: 'rgba(255,216,107,0.04)',
    border: '1px solid rgba(255,216,107,0.12)',
    borderLeft: '3px solid rgba(255,216,107,0.4)',
    borderRadius: '0 5px 5px 0',
    padding: '12px 16px',
  },
  citationMeta: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    marginBottom: 7,
  },
  citationChapter: {
    fontFamily: 'var(--mono)',
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: 2,
    color: 'var(--gold)',
    background: 'rgba(255,216,107,0.1)',
    border: '1px solid rgba(255,216,107,0.25)',
    borderRadius: 3,
    padding: '2px 8px',
  },
  citationIdx: {
    fontFamily: 'var(--mono)',
    fontSize: 10,
    color: 'var(--text-dim)',
    opacity: 0.5,
  },
  citationText: {
    fontFamily: 'var(--mono)',
    fontSize: 12,
    lineHeight: 1.8,
    color: 'var(--text-dim)',
    letterSpacing: 0.3,
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
  },

  noCitations: {
    fontFamily: 'var(--mono)',
    fontSize: 12,
    color: 'var(--text-dim)',
    opacity: 0.5,
    letterSpacing: 2,
    textAlign: 'center',
    paddingTop: 8,
  },
}

/* ---- 全局注入关键帧（避免引入独立 CSS 文件） ---- */
if (typeof document !== 'undefined' && !document.getElementById('ask-keyframes')) {
  const styleEl = document.createElement('style')
  styleEl.id = 'ask-keyframes'
  styleEl.textContent = `
    @keyframes scanSlide {
      0%   { transform: translateX(-200%); }
      100% { transform: translateX(350%); }
    }
    @keyframes pulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50%       { opacity: 0.4; transform: scale(0.75); }
    }
    @keyframes blink {
      0%, 100% { opacity: 1; }
      50%       { opacity: 0; }
    }
    .ask-textarea::placeholder { color: var(--text-dim); }
    .ask-textarea:focus { outline: none; }
  `
  document.head.appendChild(styleEl)
}
