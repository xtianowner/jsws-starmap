import React, { useState, useCallback, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { search } from '../api.js'
import { nodeColor, hexA } from '../colors.js'
import Starfield from '../Starfield.jsx'
import SpaceBackdrop from '../SpaceBackdrop.jsx'
import './Search.css'

// ---- 类型标签颜色映射 ----
const TYPE_LABEL = {
  person:  { zh: '人物', color: '#8aa9cf' },
  org:     { zh: '势力', color: '#c98ca0' },
  place:   { zh: '地点', color: '#cda980' },
  item:    { zh: '物品', color: '#78b5a6' },
  concept: { zh: '概念', color: '#9a8fc0' },
}

const IMP_CLASS = {
  protagonist: 'imp-protagonist',
  major:       'imp-major',
  minor:       'imp-minor',
  mentioned:   'imp-mentioned',
}

const IMP_LABEL = {
  protagonist: '主角',
  major:       '重要',
  minor:       '次要',
  mentioned:   '提及',
}

const EXAMPLES = ['夏新', '舒月舞', '冷雪瞳', '电竞社', '江南大学', '亲属']

export default function Search() {
  const navigate                = useNavigate()
  const [query, setQuery]       = useState('')
  const [pending, setPending]   = useState('')   // 当前输入框内容（未提交）
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState(null)
  const [result, setResult]     = useState(null) // { entities, semantic }
  const [typeFilter, setTypeFilter] = useState('all') // 实体类型筛选
  const inputRef                = useRef(null)

  const doSearch = useCallback(async (q) => {
    const trimmed = q.trim()
    if (!trimmed) return
    setQuery(trimmed)
    setPending(trimmed)
    setLoading(true)
    setError(null)
    setResult(null)
    setTypeFilter('all') // 新搜索时重置筛选
    try {
      const data = await search(trimmed, 10)
      setResult(data)
    } catch (e) {
      setError(e.message || '检索失败')
    } finally {
      setLoading(false)
    }
  }, [])

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') doSearch(pending)
  }

  // URL ?q= 自动检索（可分享检索链接）
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('q')
    if (q) { setPending(q); doSearch(q) }
  }, [doSearch])

  const handleExample = (ex) => {
    setPending(ex)
    doSearch(ex)
    inputRef.current?.focus()
  }

  const handleClear = () => {
    setPending('')
    setQuery('')
    setResult(null)
    setError(null)
    inputRef.current?.focus()
  }

  const entities  = result?.entities  ?? []
  const fulltext  = result?.fulltext  ?? []
  const semantic  = result?.semantic  ?? []
  const hasResult = result !== null
  const hasEntities = entities.length > 0
  const hasFulltext = fulltext.length > 0
  const hasSemantic = semantic.length > 0

  // 实际出现的类型（保持顺序）
  const presentTypes = Object.keys(TYPE_LABEL).filter(
    (t) => entities.some((e) => e.type === t)
  )
  // 筛选后的实体列表
  const filteredEntities = typeFilter === 'all'
    ? entities
    : entities.filter((e) => e.type === typeFilter)

  return (
    <div className="search-root">
      <SpaceBackdrop />
      <Starfield />

      {/* 标题 */}
      <div className="search-header">
        <h1 className="search-title">GLOBAL SEARCH</h1>
        <div className="search-subtitle">全局检索 · 世界知识库</div>
      </div>

      {/* 搜索框 */}
      <div className="search-bar-wrap">
        <div className="search-bar-inner">
          <span className="search-icon">⌕</span>
          <input
            ref={inputRef}
            className="search-input"
            type="text"
            value={pending}
            onChange={(e) => setPending(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="搜人物 / 事件 / 关键词…"
            autoFocus
            spellCheck={false}
          />
          {pending && (
            <button className="search-clear-btn" onClick={handleClear} title="清除">×</button>
          )}
          <span className="search-kbd">ENTER</span>
        </div>
      </div>

      {/* 示例查询 */}
      {!hasResult && !loading && (
        <div className="search-idle">
          <div className="search-examples">
            <div className="search-examples-label">— 快速检索示例 —</div>
            {EXAMPLES.map((ex) => (
              <button key={ex} className="example-btn" onClick={() => handleExample(ex)}>
                {ex}
              </button>
            ))}
          </div>
          <div className="search-idle-icon">◎</div>
          <div className="search-idle-hint">输入关键词后按 Enter 检索</div>
        </div>
      )}

      {/* 加载中 */}
      {loading && (
        <div className="search-loading">SCANNING DATABASE …</div>
      )}

      {/* 错误 */}
      {error && (
        <div className="search-error">[ ERROR ] {error}</div>
      )}

      {/* 结果区 */}
      {hasResult && !loading && (
        <div className="search-results">

          {/* ① 命中实体 */}
          <div className="result-section">
            <div className="section-header">
              <span className="section-title">实体命中</span>
              {hasEntities && (
                <span className="section-count">{entities.length}</span>
              )}
              <div className="section-line" />
            </div>

            {hasEntities && presentTypes.length > 1 && (
              <div className="entity-type-chips">
                <button
                  className={`type-chip${typeFilter === 'all' ? ' type-chip--active' : ''}`}
                  style={typeFilter === 'all' ? { borderColor: '#8090a8', color: '#8090a8' } : {}}
                  onClick={() => setTypeFilter('all')}
                >
                  全部 <span className="type-chip-count">{entities.length}</span>
                </button>
                {presentTypes.map((t) => {
                  const info  = TYPE_LABEL[t]
                  const count = entities.filter((e) => e.type === t).length
                  const active = typeFilter === t
                  return (
                    <button
                      key={t}
                      className={`type-chip${active ? ' type-chip--active' : ''}`}
                      style={active ? { borderColor: info.color, color: info.color } : {}}
                      onClick={() => setTypeFilter(t)}
                    >
                      {info.zh} <span className="type-chip-count">{count}</span>
                    </button>
                  )
                })}
              </div>
            )}

            {hasEntities ? (
              <div className="entity-grid">
                {filteredEntities.map((ent) => {
                  const typeInfo = TYPE_LABEL[ent.type] || { zh: ent.type, color: '#8090a8' }
                  const accent   = ent.importance === 'protagonist'
                    ? 'var(--gold)'
                    : typeInfo.color
                  return (
                    <div
                      key={ent.id}
                      className="entity-card"
                      style={{ '--card-accent': accent }}
                      title={`ID: ${ent.id}`}
                      onClick={() => navigate(`/codex?entity=${encodeURIComponent(ent.name)}`)}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/codex?entity=${encodeURIComponent(ent.name)}`) } }}
                      tabIndex={0}
                      role="button"
                      aria-label={`查看 ${ent.name}`}
                    >
                      <div className="entity-card-top">
                        <span className="entity-name">{ent.name}</span>
                        <span
                          className="entity-badge"
                          style={{ color: typeInfo.color }}
                        >
                          {typeInfo.zh}
                        </span>
                      </div>
                      <div className="entity-meta">
                        <span className={IMP_CLASS[ent.importance] || 'imp-minor'}>
                          {IMP_LABEL[ent.importance] || ent.importance}
                        </span>
                        <span style={{ opacity: 0.45, margin: '0 6px' }}>·</span>
                        <span>#{ent.id}</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="search-empty-result">
                未匹配到实体 — 尝试其他关键词
              </div>
            )}
          </div>

          {/* ② 全文检索（原文片段） */}
          <div className="result-section">
            <div className="section-header">
              <span className="section-title">全文原文</span>
              {hasFulltext && <span className="section-count">{fulltext.length}</span>}
              <div className="section-line" />
            </div>
            {hasFulltext ? (
              <div className="semantic-list">
                {fulltext.map((seg, i) => (
                  <div key={i} className="semantic-item">
                    <div className="semantic-meta">
                      <span className="semantic-chapter">第{seg.chapter}章</span>
                      <span style={{ color: 'var(--text-dim)', fontSize: 11, flex: 1,
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {seg.title}
                      </span>
                      <span className="semantic-score-val">命中 {seg.count}</span>
                    </div>
                    <div className="semantic-text">{seg.text}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="search-empty-result">原文未匹配到该关键词</div>
            )}
          </div>

          {/* ③ 语义片段 */}
          <div className="result-section">
            <div className="section-header">
              <span className="section-title">语义片段</span>
              {hasSemantic && (
                <span className="section-count">{semantic.length}</span>
              )}
              <div className="section-line" />
            </div>

            {hasSemantic ? (
              <div className="semantic-list">
                {semantic.map((seg, i) => (
                  <div key={i} className="semantic-item">
                    <div className="semantic-meta">
                      <span className="semantic-chapter">CH.{seg.chapter}</span>
                      <div className="semantic-score-bar-wrap">
                        <div
                          className="semantic-score-bar"
                          style={{ width: `${Math.round((seg.score ?? 0) * 100)}%` }}
                        />
                      </div>
                      <span className="semantic-score-val">
                        {typeof seg.score === 'number' ? seg.score.toFixed(2) : '—'}
                      </span>
                    </div>
                    <div className="semantic-text">{seg.text}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="semantic-offline">
                ◌ 暂无语义相关片段
              </div>
            )}
          </div>

        </div>
      )}
    </div>
  )
}
