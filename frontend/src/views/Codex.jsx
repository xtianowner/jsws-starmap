import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { getCodex, getEntity } from '../api.js'
import { relColor, hexA } from '../colors.js'
import Starfield from '../Starfield.jsx'
import SpaceBackdrop from '../SpaceBackdrop.jsx'
import ChatTerminal from '../ChatTerminal.jsx'
import Comments from '../Comments.jsx'
import CorrectionButton from '../CorrectionButton.jsx'
import './Codex.css'

/* ── 常量 ── */
const IMPORTANCE_FILTERS = [
  { key: 'all',        label: '全部',  activeClass: 'active' },
  { key: 'protagonist',label: '主角',  activeClass: 'active-protagonist' },
  { key: 'major',      label: '主要',  activeClass: 'active' },
  { key: 'minor',      label: '配角',  activeClass: 'active-minor' },
]

const BADGE_LABEL = {
  protagonist: '主角',
  major:       '主要',
  minor:       '配角',
}

/* mentions → 辉光颜色 & 条宽 */
function mentionsGlow(mentions, maxMentions) {
  const ratio = Math.min(mentions / maxMentions, 1)
  if (ratio > 0.7)  return { color: 'rgba(255,216,107,0.7)', width: ratio }
  if (ratio > 0.35) return { color: 'rgba(106,224,255,0.6)', width: ratio }
  return { color: 'rgba(232,121,249,0.45)', width: Math.max(ratio, 0.08) }
}

/* 主角判断 */
const isProtagonist = (imp) => imp === 'protagonist'

/* ── 人物卡 ── */
function CodexCard({ char, maxMentions, selected, onClick }) {
  const glow = mentionsGlow(char.mentions, maxMentions)
  const proto = isProtagonist(char.importance)

  return (
    <div
      className={`codex-card ${char.importance}${selected ? ' selected' : ''}`}
      style={{ '--card-accent': proto ? 'var(--gold)' : 'rgba(106,224,255,0.5)' }}
      onClick={() => onClick(char)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(char) } }}
      tabIndex={0}
      role="button"
      aria-label={`查看 ${char.name} 的卷宗`}
      title={char.name}
    >
      <h3 className="codex-card-name">{char.name}</h3>

      <span className={`codex-badge ${char.importance}`}>
        {BADGE_LABEL[char.importance] || char.importance}
      </span>

      <div
        className="codex-glow-bar"
        style={{
          width: `${Math.round(glow.width * 100)}%`,
          '--glow-color': glow.color,
        }}
      />

      <div className="codex-card-stats">
        <div className="codex-stat">
          <span className="codex-stat-val">{char.mentions.toLocaleString()}</span>
          <span className="codex-stat-lbl">提及</span>
        </div>
        <div className="codex-stat">
          <span className="codex-stat-val">{char.speak.toLocaleString()}</span>
          <span className="codex-stat-lbl">台词</span>
        </div>
      </div>

      {char.personality ? (
        <p className="codex-card-personality">{char.personality}</p>
      ) : (
        <p className="codex-card-no-personality">— 性格未录入 —</p>
      )}
    </div>
  )
}

/* ── 关系条目 ── */
function RelItem({ rel, onNavigate }) {
  const [expanded, setExpanded] = useState(false)
  const color = relColor(rel.type)
  const snippet = rel.evidence?.[0]?.snippet

  return (
    <div>
      <div
        className="codex-rel-item"
        onClick={() => snippet && setExpanded(v => !v)}
        style={{ cursor: snippet ? 'pointer' : 'default' }}
      >
        <span
          className="codex-rel-type-dot"
          style={{ backgroundColor: color, color }}
        />
        <span
          className="codex-rel-type-badge"
          style={{ color, borderColor: hexA(color, 0.3), border: `1px solid ${hexA(color, 0.3)}` }}
        >
          {rel.type}
        </span>
        <span
          className="codex-rel-dst"
          onClick={(e) => { e.stopPropagation(); onNavigate && onNavigate(rel.dst_id) }}
          style={onNavigate ? { cursor: 'pointer', textDecoration: 'underline', textDecorationColor: hexA(color, 0.4), textUnderlineOffset: 2 } : undefined}
          title={onNavigate ? `跳到 ${rel.dst_name}` : undefined}
        >{rel.dst_name}</span>
        {(rel.types || []).filter(t => t.type !== rel.type).slice(0, 4).map((t, i) => (
          <span key={i} style={{ fontFamily: 'var(--mono)', fontSize: 9, padding: '0 4px', borderRadius: 8,
            color: hexA(relColor(t.type), 0.85), border: `1px solid ${hexA(relColor(t.type), 0.22)}` }}>{t.type}</span>
        ))}
        <span className="codex-rel-weight">×{rel.weight}</span>
      </div>
      {expanded && snippet && (
        <p className="codex-rel-snippet">「{snippet}」</p>
      )}
    </div>
  )
}

/* ── 详情面板 ── */
function DetailPanel({ charId, charName, importance, onClose, onTalk, onNavigate }) {
  const [detail, setDetail] = useState(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!charId) return
    setDetail(null)
    setLoading(true)
    getEntity(charId)
      .then(setDetail)
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [charId])

  const entity = detail?.entity
  const aliases = detail?.aliases || []
  const relations = useMemo(() => {
    if (!detail?.relations) return []
    // 去重合并同 dst_name+type，取 weight 最高
    const seen = new Map()
    for (const r of detail.relations) {
      const key = `${r.dst_id}__${r.type}`
      if (!seen.has(key) || seen.get(key).weight < r.weight) seen.set(key, r)
    }
    return [...seen.values()].sort((a, b) => b.weight - a.weight).slice(0, 30)
  }, [detail])

  const profile = detail?.profile
  const events = detail?.events || []
  const dialogues = detail?.dialogues || []
  const passages = detail?.passages || []

  const proto = isProtagonist(importance)

  return (
    <aside className="codex-detail-panel">
      <div className="codex-detail-header">
        <div className="codex-detail-title-block">
          <h2 className={`codex-detail-name${proto ? ' protagonist' : ''}`}>
            {charName}
          </h2>
          {aliases.length > 1 && (
            <div className="codex-detail-aliases">
              别名：{aliases.filter(a => a !== charName).join(' · ') || '—'}
            </div>
          )}
        </div>
        <button className="codex-detail-close" onClick={onClose} title="关闭">✕</button>
      </div>

      <div className="codex-detail-scroll">
        {loading && (
          <div className="codex-detail-loading">
            <span className="codex-loading-spinner" style={{ display:'inline-block' }} />
            加载中…
          </div>
        )}

        {entity && !loading && (
          <>
            {/* 与TA对话 */}
            <button className="talk-btn" onClick={onTalk}>▸ 与 {charName} 对话</button>

            {/* 数据概览 */}
            <div className="codex-detail-section">
              <div className="codex-detail-section-title">数据概览</div>
              <div className="codex-detail-meta">
                <div className="codex-detail-stat">
                  <span className="codex-detail-stat-val">
                    {(entity.mention_count || 0).toLocaleString()}
                  </span>
                  <span className="codex-detail-stat-lbl">提及次数</span>
                </div>
                <div className="codex-detail-stat">
                  <span className="codex-detail-stat-val" style={{ color: 'var(--magenta)' }}>
                    {(entity.speak_count || 0).toLocaleString()}
                  </span>
                  <span className="codex-detail-stat-lbl">台词行数</span>
                </div>
                <div className="codex-detail-stat">
                  <span className="codex-detail-stat-val" style={{ color: 'var(--gold)' }}>
                    {relations.length}
                  </span>
                  <span className="codex-detail-stat-lbl">关系条数</span>
                </div>
              </div>
            </div>

            {/* 简介（字段级纠错：标题右侧内联「纠错」）*/}
            {entity.summary && (
              <div className="codex-detail-section">
                <div className="codex-detail-section-title codex-field-head">
                  <span>人物简介</span>
                  <CorrectionButton targetType="entity" targetId={charId} field="summary" currentValue={entity.summary} />
                </div>
                <p className="codex-detail-personality">{entity.summary}</p>
              </div>
            )}

            {/* 性格（画像 personality，字段级纠错）*/}
            {profile?.personality && (
              <div className="codex-detail-section">
                <div className="codex-detail-section-title codex-field-head">
                  <span>性格</span>
                  <CorrectionButton targetType="profile" targetId={charId} field="personality" currentValue={profile.personality} />
                </div>
                <p className="codex-detail-personality">{profile.personality}</p>
              </div>
            )}

            {/* 关系列表 */}
            {relations.length > 0 && (
              <div className="codex-detail-section">
                <div className="codex-detail-section-title">
                  关系网络 · 点击展开原文
                </div>
                <div className="codex-rel-list">
                  {relations.map((rel, i) => (
                    <RelItem key={`${rel.dst_id}-${rel.type}-${i}`} rel={rel} onNavigate={onNavigate} />
                  ))}
                </div>
              </div>
            )}

            {/* 故事线 · 参与事件（章节对应，与星图卷宗一致）*/}
            {events.length > 0 && (
              <div className="codex-detail-section">
                <div className="codex-detail-section-title">故事线 · 参与事件 ({events.length})</div>
                {events.map((ev) => (
                  <div key={ev.id} style={{ borderLeft: '2px solid var(--magenta)', padding: '3px 0 3px 10px', marginBottom: 9 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>{ev.title}</div>
                    <div style={{ fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--cyan)', margin: '2px 0' }}>
                      第{ev.chapter}章{ev.type ? ` · ${ev.type}` : ''}
                    </div>
                    {ev.summary && <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.5 }}>{ev.summary}</div>}
                  </div>
                ))}
              </div>
            )}

            {/* 台词（章节对应）*/}
            {dialogues.length > 0 && (
              <div className="codex-detail-section">
                <div className="codex-detail-section-title">台词 ({dialogues.length})</div>
                {dialogues.map((d, i) => (
                  <div key={i} style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--text)', padding: '4px 8px', borderLeft: '2px solid var(--cyan)', marginBottom: 5, background: 'rgba(106,224,255,0.04)' }}>
                    <span style={{ fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--cyan)', marginRight: 6 }}>第{d.chapter}章</span>
                    {d.line}
                  </div>
                ))}
              </div>
            )}

            {/* 相关原文 · 语义 */}
            {passages.length > 0 && (
              <div className="codex-detail-section">
                <div className="codex-detail-section-title">相关原文 · 语义</div>
                {passages.map((p, i) => (
                  <div key={i} style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--text-dim)', padding: '4px 8px', borderLeft: '2px solid var(--magenta)', marginBottom: 5 }}>
                    <span style={{ fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--magenta)', marginRight: 6 }}>第{p.chapter}章 · {(p.score * 100).toFixed(0)}%</span>
                    {p.text}
                  </div>
                ))}
              </div>
            )}

            {/* 讨论区（社区）— 字段纠错已内联到上方简介/性格标题旁 */}
            <div className="codex-detail-section">
              <div className="codex-detail-section-title">讨论区</div>
              <Comments targetType="entity" targetId={charId} />
            </div>
          </>
        )}
      </div>
    </aside>
  )
}

/* ── 主视图 ── */
export default function Codex() {
  const [allChars, setAllChars]       = useState([])
  const [loading, setLoading]         = useState(true)
  const [error, setError]             = useState(null)
  const [importanceFilter, setFilter] = useState('all')
  const [searchQuery, setSearch]      = useState('')
  const [selectedChar, setSelected]   = useState(null)
  const [chatOpen, setChatOpen]       = useState(false)
  const [sortBy, setSortBy]           = useState('mentions')

  /* 加载数据 */
  useEffect(() => {
    setLoading(true)
    setError(null)
    // 一次性拉全部（limit 足够大，by importance='all' 走全量）
    Promise.all([
      getCodex('protagonist', 10),
      getCodex('major', 100),
      getCodex('minor', 200),
    ]).then(([proto, major, minor]) => {
      const seen = new Set()
      const merged = []
      for (const c of [...proto, ...major, ...minor]) {
        if (!seen.has(c.id)) { seen.add(c.id); merged.push(c) }
      }
      setAllChars(merged)
    }).catch(err => setError(err?.message || '数据加载失败，请刷新重试'))
      .finally(() => setLoading(false))
  }, [])

  // 支持从检索页跳转 ?entity=<名字> 自动选中该角色
  useEffect(() => {
    if (!allChars.length) return
    const name = new URLSearchParams(window.location.search).get('entity')
    if (!name) return
    const hit = allChars.find(c => c.name === name)
    if (hit) setSelected(hit)
  }, [allChars])

  /* Esc 关闭：先关 chat，再关详情面板 */
  useEffect(() => {
    const handler = (e) => {
      if (e.key !== 'Escape') return
      if (chatOpen) {
        setChatOpen(false)
      } else if (selectedChar) {
        setSelected(null)
        setChatOpen(false)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [chatOpen, selectedChar])

  /* 最大 mentions（用于辉光比例） */
  const maxMentions = useMemo(
    () => Math.max(1, ...allChars.map(c => c.mentions)),
    [allChars]
  )

  /* 按筛选 + 搜索过滤 + 排序 */
  const displayed = useMemo(() => {
    let list = allChars
    if (importanceFilter !== 'all') {
      list = list.filter(c => c.importance === importanceFilter)
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase()
      list = list.filter(c => c.name.toLowerCase().includes(q))
    }
    list = [...list].sort((a, b) => {
      if (sortBy === 'speak')   return b.speak - a.speak
      if (sortBy === 'name')    return a.name.localeCompare(b.name, 'zh-CN')
      return b.mentions - a.mentions  // default: mentions
    })
    return list
  }, [allChars, importanceFilter, searchQuery, sortBy])

  const handleCardClick = useCallback((char) => {
    setChatOpen(false)
    setSelected(prev => prev?.id === char.id ? null : char)
  }, [])

  const handleClose = useCallback(() => { setChatOpen(false); setSelected(null) }, [])

  // 点关系里的人物 → 跳到该人物详情（探索关系网穿透）
  const navigateToChar = useCallback((id) => {
    const hit = allChars.find(c => c.id === id)
    if (hit) { setChatOpen(false); setSelected(hit) }
  }, [allChars])

  return (
    <div className="codex-root">
      <SpaceBackdrop />
      <Starfield />

      {/* 顶栏 */}
      <header className="codex-header">
        <div className="codex-title-row">
          <h1 className="codex-title">CODEX</h1>
          <span className="codex-subtitle">人物图鉴 · 绝世无双</span>
        </div>
        <div className="codex-controls">
          <div className="codex-filter-group">
            {IMPORTANCE_FILTERS.map(f => {
              const isActive = importanceFilter === f.key
              const activeCls = f.key === 'protagonist' ? 'active-protagonist'
                : f.key === 'minor' ? 'active-minor'
                : 'active'
              return (
                <button
                  key={f.key}
                  className={isActive ? `codex-filter-btn ${activeCls}` : 'codex-filter-btn'}
                  onClick={() => { setFilter(f.key); setSelected(null); setChatOpen(false) }}
                >
                  {f.label}
                </button>
              )
            })}
          </div>

          <div className="codex-filter-group">
            {[
              { key: 'mentions', label: '出场次数' },
              { key: 'speak',    label: '台词数' },
              { key: 'name',     label: '名称' },
            ].map(s => (
              <button
                key={s.key}
                className={sortBy === s.key ? 'codex-filter-btn active' : 'codex-filter-btn'}
                onClick={() => setSortBy(s.key)}
              >
                {s.label}
              </button>
            ))}
          </div>

          <input
            className="codex-search"
            type="text"
            placeholder="搜索人物…"
            value={searchQuery}
            onChange={e => setSearch(e.target.value)}
          />

          <span className="codex-count">
            {loading ? '加载中…' : error ? '加载失败' : `${displayed.length} / ${allChars.length} 位人物`}
          </span>
        </div>
      </header>

      {/* 主体 */}
      <div className="codex-body">
        <div className="codex-grid-wrap">
          {loading ? (
            <div className="codex-loading">
              <span className="codex-loading-spinner" />
              正在扫描人物档案库…
            </div>
          ) : error ? (
            <div className="codex-empty">
              <span>⚠ 加载失败</span>
              <span style={{ fontSize: '0.65rem', opacity: 0.7 }}>{error}</span>
            </div>
          ) : displayed.length === 0 ? (
            <div className="codex-empty">
              <span>— 未找到匹配人物 —</span>
              <span style={{ fontSize: '0.65rem', opacity: 0.6 }}>
                尝试调整筛选条件或搜索关键词
              </span>
            </div>
          ) : (
            <div className="codex-grid">
              {displayed.map(char => (
                <CodexCard
                  key={char.id}
                  char={char}
                  maxMentions={maxMentions}
                  selected={selectedChar?.id === char.id}
                  onClick={handleCardClick}
                />
              ))}
            </div>
          )}
        </div>

        {/* 详情滑出面板 */}
        {selectedChar && (
          <DetailPanel
            charId={selectedChar.id}
            charName={selectedChar.name}
            importance={selectedChar.importance}
            onClose={handleClose}
            onTalk={() => setChatOpen(true)}
            onNavigate={navigateToChar}
          />
        )}
      </div>

      {/* 对话终端（全屏 overlay，组件自带 .term-overlay） */}
      {chatOpen && selectedChar && (
        <ChatTerminal entity={selectedChar} onClose={() => setChatOpen(false)} />
      )}
    </div>
  )
}
