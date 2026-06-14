import React, { useState, useEffect, useCallback, useRef } from 'react'
import { getCast, getRelationEvolution } from '../api.js'
import { relColor, hexA } from '../colors.js'
import Starfield from '../Starfield.jsx'
import SpaceBackdrop from '../SpaceBackdrop.jsx'
import CorrectionButton from '../CorrectionButton.jsx'
import Comments from '../Comments.jsx'
import './RelationEvo.css'

// ─── 人物选择器（含输入过滤）─────────────────────────────────
function CharSelect({ label, cast, value, onChange, disabled }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  const current = cast.find(c => c.id === value)
  const filtered = query.trim()
    ? cast.filter(c => c.name.includes(query.trim()))
    : cast

  useEffect(() => {
    function onClickOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  const select = (c) => {
    onChange(c.id)
    setQuery('')
    setOpen(false)
  }

  return (
    <div className="re-char-select" ref={ref}>
      <label className="re-label">{label}</label>
      <div
        className={`re-select-trigger${open ? ' re-select-trigger--open' : ''}${disabled ? ' re-select-trigger--disabled' : ''}`}
        onClick={() => !disabled && setOpen(v => !v)}
        onKeyDown={(e) => { if (!disabled && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setOpen(v => !v) } else if (e.key === 'Escape') setOpen(false) }}
        tabIndex={disabled ? -1 : 0}
        role="button"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="re-select-val">
          {current ? current.name : <span className="re-select-placeholder">选择人物…</span>}
        </span>
        <span className="re-select-arrow">{open ? '▴' : '▾'}</span>
      </div>

      {open && (
        <div className="re-dropdown">
          <input
            className="re-search-input"
            placeholder="输入姓名过滤…"
            value={query}
            onChange={e => setQuery(e.target.value)}
            autoFocus
          />
          <div className="re-option-list">
            {filtered.length === 0 && (
              <div className="re-option-empty">无匹配人物</div>
            )}
            {filtered.map(c => (
              <div
                key={c.id}
                className={`re-option${c.id === value ? ' re-option--active' : ''}`}
                onClick={() => select(c)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(c) } }}
                tabIndex={0}
                role="option"
                aria-selected={c.id === value}
              >
                {c.name}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── 关系类型 chip ────────────────────────────────────────────
function TypeChip({ type }) {
  const color = relColor(type)
  return (
    <span
      className="re-chip"
      style={{
        color,
        background: hexA(color, 0.12),
        borderColor: hexA(color, 0.4),
        textShadow: `0 0 8px ${hexA(color, 0.5)}`,
      }}
    >
      {type}
    </span>
  )
}

// ─── 摘要卡 ──────────────────────────────────────────────────
function SummaryCard({ summary }) {
  const { a_name, b_name, types = [], span } = summary
  const primaryRelId = summary.primary_relation_id
  const primaryType = types.length > 0 ? (typeof types[0] === 'string' ? types[0] : types[0].type) : null
  return (
    <div className="re-summary-card">
      <div className="re-summary-names">
        <span className="re-name re-name--a">{a_name}</span>
        <span className="re-summary-sep">⟺</span>
        <span className="re-name re-name--b">{b_name}</span>
      </div>

      <div className="re-summary-meta">
        <div className="re-meta-row">
          <span className="re-meta-label">关系类型</span>
          <div className="re-chips" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {types.length > 0
              ? types.map((t) => {
                  const name = typeof t === 'string' ? t : t.type
                  return <TypeChip key={name} type={name} />
                })
              : <span className="re-text-dim">—</span>
            }
            {primaryRelId != null && (
              <CorrectionButton
                targetType="relation"
                targetId={primaryRelId}
                field="rel_type"
                currentValue={primaryType}
              />
            )}
          </div>
        </div>
        {span && (
          <div className="re-meta-row">
            <span className="re-meta-label">章节跨度</span>
            <span className="re-meta-val">
              第 {span[0]} 章 → 第 {span[1]} 章
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── 时间轴节点 ───────────────────────────────────────────────
function TimelineItem({ item, index, isLast }) {
  const color = relColor(item.type)
  const side = index % 2 === 0 ? 'left' : 'right'

  return (
    <div className={`re-tl-item re-tl-item--${side}`}>
      {/* 轴线与节点 */}
      <div className="re-tl-axis">
        {/* 章节圆点 */}
        <div
          className="re-tl-dot"
          style={{
            background: color,
            boxShadow: `0 0 10px ${hexA(color, 0.7)}, 0 0 22px ${hexA(color, 0.35)}`,
          }}
        />
        {!isLast && <div className="re-tl-line" />}
      </div>

      {/* 卡片内容 */}
      <div
        className="re-tl-card"
        style={{ borderColor: hexA(color, 0.35), boxShadow: `0 0 16px ${hexA(color, 0.1)}` }}
      >
        <div className="re-tl-card-header">
          <span className="re-tl-chapter">第 {item.chapter} 章</span>
          <TypeChip type={item.type} />
        </div>
        {item.snippet && (
          <p className="re-tl-snippet">"{item.snippet}"</p>
        )}
      </div>
    </div>
  )
}

// ─── 时间轴 ───────────────────────────────────────────────────
function Timeline({ items }) {
  if (!items || items.length === 0) {
    return (
      <div className="re-empty">
        <div className="re-empty-icon">◌</div>
        <div className="re-empty-text">暂无可追溯的关系演变记录</div>
      </div>
    )
  }

  return (
    <div className="re-timeline">
      <div className="re-tl-spine" />
      {items.map((item, i) => (
        <TimelineItem key={i} item={item} index={i} isLast={i === items.length - 1} />
      ))}
    </div>
  )
}

// ─── 主视图 ──────────────────────────────────────────────────
export default function RelationEvo() {
  const [cast, setCast] = useState([])
  const [loadingCast, setLoadingCast] = useState(true)

  const [aId, setAId] = useState(null)
  const [bId, setBId] = useState(null)

  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [queried, setQueried] = useState(false)

  // 加载人物表，设默认 a=夏新 b=冷雪瞳
  useEffect(() => {
    setLoadingCast(true)
    getCast()
      .then(data => {
        setCast(data)
        const xia = data.find(c => c.name === '夏新')
        const leng = data.find(c => c.name === '冷雪瞳')
        if (xia) setAId(xia.id)
        if (leng) setBId(leng.id)
      })
      .catch(() => {})
      .finally(() => setLoadingCast(false))
  }, [])

  const handleQuery = useCallback(async () => {
    if (!aId || !bId || aId === bId) return
    setLoading(true)
    setError(null)
    setResult(null)
    setQueried(true)
    try {
      const res = await getRelationEvolution(aId, bId)
      setResult(res)
    } catch (e) {
      setError(e.message || '查询失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }, [aId, bId])

  // 默认人物(夏新/冷雪瞳)就绪后自动查询一次，立即展示演进
  useEffect(() => {
    if (aId && bId && aId !== bId && !queried) handleQuery()
  }, [aId, bId, queried, handleQuery])

  const canQuery = !loadingCast && aId && bId && aId !== bId

  return (
    <div className="re-root">
      <SpaceBackdrop />
      <div style={{ position: 'absolute', inset: 0, opacity: 0.3, pointerEvents: 'none', zIndex: 0 }}>
        <Starfield />
      </div>

      {/* ── 标题 ── */}
      <div className="re-header">
        <h2 className="re-title">// Relation Evolution · 关系演进</h2>
        <p className="re-subtitle">
          选择两位人物，追溯二者关系从相识到当下的全部演变节点
        </p>
      </div>

      {/* ── 控制面板 ── */}
      <div className="re-controls">
        <CharSelect
          label="▲ 人物 NODE-A"
          cast={cast}
          value={aId}
          onChange={setAId}
          disabled={loadingCast}
        />

        <div className="re-ctl-sep">
          <span className="re-ctl-arrow">⟺</span>
          <button
            className="re-swap-btn"
            title="互换 A/B"
            disabled={loadingCast || !aId || !bId}
            onClick={() => { setAId(bId); setBId(aId) }}
          >
            ⇄
          </button>
        </div>

        <CharSelect
          label="▼ 人物 NODE-B"
          cast={cast}
          value={bId}
          onChange={setBId}
          disabled={loadingCast}
        />

        <button
          className="re-btn"
          disabled={!canQuery || loading}
          title={aId === bId ? '两人不能相同' : ''}
          onClick={handleQuery}
        >
          {loading ? '追溯中…' : '⬡ 追溯演进'}
        </button>
      </div>

      {/* ── 结果区 ── */}
      <div className="re-result">
        {/* 加载 */}
        {loading && (
          <div className="re-loading">
            <div className="re-spinner" />
            正在追溯关系演进轨迹…
          </div>
        )}

        {/* 错误 */}
        {!loading && error && (
          <div className="re-error">ERROR · {error}</div>
        )}

        {/* 初始提示 */}
        {!loading && !error && !queried && (
          <div className="re-idle">
            <div className="re-idle-icon">✦</div>
            <div className="re-idle-text">
              选择两位人物并点击追溯<br />
              纵览他们从相识到此刻的关系演变
            </div>
          </div>
        )}

        {/* 空结果 */}
        {!loading && !error && queried && result && !result.timeline?.length && (
          <div className="re-idle">
            <div className="re-idle-icon">◌</div>
            <div className="re-idle-text">
              暂无可追溯的关系演变记录
            </div>
          </div>
        )}

        {/* 数据展示 */}
        {!loading && !error && result && result.timeline?.length > 0 && (
          <>
            <SummaryCard summary={result.summary} />
            <div className="re-section-title">// 演变时间轴</div>
            <Timeline items={result.timeline} />
            {result.summary?.primary_relation_id != null && (
              <div style={{ maxWidth: 680, margin: '28px auto 0' }}>
                <Comments targetType="relation" targetId={result.summary.primary_relation_id} />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
