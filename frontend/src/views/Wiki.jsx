import React, { useState, useEffect, useMemo } from 'react'
import { getFactions, getFaction, getStats, getWorldview } from '../api.js'
import Starfield from '../Starfield.jsx'
import SpaceBackdrop from '../SpaceBackdrop.jsx'
import './Wiki.css'

// ── 类型定义 ──────────────────────────────────────────────
const TYPE_ORDER = ['战队', '学校', '社团', '阵营', '宿舍', '商铺', '其它']

const TYPE_META = {
  战队: { color: '#6ae0ff', label: '战队', icon: '⚔' },
  学校: { color: '#ffd86b', label: '学校', icon: '🎓' },
  社团: { color: '#a78bfa', label: '社团', icon: '◈' },
  阵营: { color: '#e879f9', label: '阵营', icon: '◆' },
  宿舍: { color: '#4ade80', label: '宿舍', icon: '⌂' },
  商铺: { color: '#fb923c', label: '商铺', icon: '◉' },
  其它: { color: '#8090a8', label: '其它', icon: '○' },
}

function typeMeta(t) {
  return TYPE_META[t] || { color: '#8090a8', label: t, icon: '○' }
}

// ── 辅助：从 summary 里提取提及次数 ──────────────────────
function parseMentions(summary) {
  const m = summary && summary.match(/提及\s*(\d+)/)
  return m ? parseInt(m[1], 10) : 0
}

// ── 子组件：类型徽标 ─────────────────────────────────────
function TypeBadge({ type }) {
  const m = typeMeta(type)
  return (
    <span className="wiki-badge" style={{ '--badge-color': m.color }}>
      <span className="wiki-badge-icon">{m.icon}</span>
      {m.label}
    </span>
  )
}

// ── 子组件：条目展开详情 ─────────────────────────────────
function FactionDetail({ id, onClose }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState(null)

  useEffect(() => {
    setLoading(true)
    setErr(null)
    getFaction(id)
      .then(d => { setData(d); setLoading(false) })
      .catch(e => { setErr(e.message); setLoading(false) })
  }, [id])

  return (
    <div className="wiki-detail-panel">
      <button className="wiki-detail-close" onClick={onClose}>✕ 关闭</button>
      {loading && <div className="wiki-detail-loading">载入档案…</div>}
      {err && <div className="wiki-detail-err">ERR: {err}</div>}
      {data && (
        <>
          <div className="wiki-detail-head">
            <div className="wiki-detail-name">{data.name}</div>
            <TypeBadge type={data.type} />
          </div>
          <div className="wiki-detail-summary">{data.summary}</div>
          {data.members && data.members.length > 0 && (
            <div className="wiki-detail-members">
              <div className="wiki-detail-members-title">
                关联实体 <span className="wiki-count">× {data.members.length}</span>
              </div>
              <div className="wiki-members-grid">
                {data.members.map(m => (
                  <div key={m.id} className={`wiki-member-chip wiki-imp-${m.importance}`}>
                    <span className="wiki-member-name">{m.name}</span>
                    <span className="wiki-member-imp">{m.importance}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

// ── 子组件：单条条目行 ────────────────────────────────────
function FactionRow({ faction, isActive, onClick }) {
  const mentions = parseMentions(faction.summary)
  return (
    <div
      className={`wiki-row ${isActive ? 'wiki-row--active' : ''}`}
      onClick={onClick}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick && onClick() } }}
      tabIndex={0}
      role="button"
      aria-label={`查看 ${faction.name}`}
    >
      <div className="wiki-row-left">
        <div className="wiki-row-name">{faction.name}</div>
        <div className="wiki-row-summary">{faction.summary}</div>
      </div>
      <div className="wiki-row-right">
        <TypeBadge type={faction.type} />
        {mentions > 0 && (
          <div className="wiki-row-mentions">
            <span className="wiki-mentions-num">{mentions}</span>
            <span className="wiki-mentions-lbl">次提及</span>
          </div>
        )}
        <div className="wiki-row-members">
          <span className="wiki-members-num">{faction.members}</span>
          <span className="wiki-members-lbl">成员</span>
        </div>
      </div>
    </div>
  )
}

// ── 主视图 ────────────────────────────────────────────────
export default function Wiki() {
  const [factions, setFactions] = useState([])
  const [stats, setStats] = useState(null)
  const [worldview, setWorldview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [activeType, setActiveType] = useState(null)
  const [search, setSearch] = useState('')
  const [expandedId, setExpandedId] = useState(null)
  const [glossaryQuery, setGlossaryQuery] = useState('')
  const [glossaryCat, setGlossaryCat] = useState(null)

  useEffect(() => {
    Promise.all([getFactions(), getStats(), getWorldview().catch(() => null)])
      .then(([f, s, w]) => { setFactions(f); setStats(s); setWorldview(w); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  // 术语表：过滤后列表
  const filteredGlossary = useMemo(() => {
    let list = worldview?.glossary || []
    if (glossaryCat) list = list.filter(t => t.category === glossaryCat)
    if (glossaryQuery.trim()) {
      const q = glossaryQuery.trim().toLowerCase()
      list = list.filter(t =>
        t.term.toLowerCase().includes(q) ||
        (t.desc && t.desc.toLowerCase().includes(q))
      )
    }
    return list
  }, [worldview, glossaryCat, glossaryQuery])

  // 术语按类别分组（基于过滤后列表）
  const glossaryGroups = useMemo(() => {
    const g = {}
    for (const t of filteredGlossary) {
      (g[t.category] = g[t.category] || []).push(t)
    }
    return g
  }, [filteredGlossary])

  // 所有分类列表（来自全量，用于 chip 筛选）
  const glossaryCategories = useMemo(() => {
    const cats = new Set((worldview?.glossary || []).map(t => t.category).filter(Boolean))
    return [...cats]
  }, [worldview])

  // 按类型分组统计
  const typeGroups = useMemo(() => {
    const map = {}
    for (const f of factions) {
      const t = f.type || '其它'
      if (!map[t]) map[t] = []
      map[t].push(f)
    }
    return map
  }, [factions])

  // 实际存在的类型列表（按 TYPE_ORDER 顺序）
  const existingTypes = useMemo(() => {
    return TYPE_ORDER.filter(t => typeGroups[t] && typeGroups[t].length > 0)
  }, [typeGroups])

  // 过滤后的条目列表
  const filteredFactions = useMemo(() => {
    let list = activeType ? (typeGroups[activeType] || []) : factions
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      list = list.filter(f =>
        f.name.toLowerCase().includes(q) ||
        (f.summary && f.summary.toLowerCase().includes(q))
      )
    }
    // 按提及次数降序
    return [...list].sort((a, b) => parseMentions(b.summary) - parseMentions(a.summary))
  }, [factions, activeType, typeGroups, search])

  const handleRowClick = (id) => {
    setExpandedId(prev => prev === id ? null : id)
  }

  return (
    <div className="wiki-root">
      <SpaceBackdrop />
      <Starfield />

      {/* 顶部世界观总览 */}
      <div className="wiki-header">
        <div className="wiki-header-inner">
          <div className="wiki-header-title-block">
            <div className="wiki-header-eyebrow">绝世无双 · 世界档案库</div>
            <h1 className="wiki-header-title">赛博电竞纪元<br /><span className="wiki-header-sub">势力图谱 / FACTION CODEX</span></h1>
            <p className="wiki-header-lore">
              在这片以代码与信号编织的世界里，无数战队、学院、秘密阵营在数字战场上争锋逐鹿。
              这里记录着每一支势力的崛起轨迹与历史切片。
            </p>
          </div>
          {stats && (
            <div className="wiki-stats-bar">
              <div className="wiki-stat">
                <div className="wiki-stat-val">{stats.counts.factions}</div>
                <div className="wiki-stat-lbl">势力档案</div>
              </div>
              <div className="wiki-stat-div" />
              <div className="wiki-stat">
                <div className="wiki-stat-val">{stats.counts.persons}</div>
                <div className="wiki-stat-lbl">注册人物</div>
              </div>
              <div className="wiki-stat-div" />
              <div className="wiki-stat">
                <div className="wiki-stat-val">{stats.counts.chapters}</div>
                <div className="wiki-stat-lbl">章节跨度</div>
              </div>
              <div className="wiki-stat-div" />
              <div className="wiki-stat">
                <div className="wiki-stat-val">{stats.counts.arcs}</div>
                <div className="wiki-stat-lbl">剧情篇章</div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 世界观总览 */}
      {worldview?.overview?.length > 0 && (
        <div style={{ padding: '8px 32px 0', position: 'relative', zIndex: 1 }}>
          <div style={{ fontFamily: 'var(--display)', fontSize: 15, letterSpacing: 2,
            color: 'var(--cyan)', margin: '4px 0 12px', textShadow: '0 0 10px rgba(106,224,255,0.4)' }}>
            世界观总览 · WORLDVIEW
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(320px,1fr))', gap: 12 }}>
            {worldview.overview.map((s, i) => (
              <div key={i} style={{ background: 'rgba(12,18,36,0.6)', border: '1px solid var(--line)',
                borderRadius: 8, padding: '14px 16px', borderLeft: '2px solid var(--cyan)' }}>
                <div style={{ color: '#eaf4ff', fontSize: 14, fontWeight: 600, marginBottom: 7 }}>{s.title}</div>
                <div style={{ color: 'var(--text-dim)', fontSize: 12.5, lineHeight: 1.7 }}>{s.content}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 术语表 */}
      {worldview?.glossary?.length > 0 && (
        <div style={{ padding: '20px 32px 8px', position: 'relative', zIndex: 1 }}>
          {/* 标题行 */}
          <div style={{ fontFamily: 'var(--display)', fontSize: 15, letterSpacing: 2,
            color: 'var(--magenta)', margin: '4px 0 10px', textShadow: '0 0 10px rgba(232,121,249,0.4)' }}>
            术语表 · GLOSSARY{' '}
            <span style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--text-dim)' }}>
              {filteredGlossary.length} / {worldview.glossary.length} 条
            </span>
          </div>

          {/* 搜索 + 分类筛选行 */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
            {/* 搜索框 */}
            <div className="wiki-search-wrap" style={{ maxWidth: 280, flex: '0 0 auto' }}>
              <span className="wiki-search-icon">⌕</span>
              <input
                className="wiki-search"
                type="text"
                placeholder="检索术语或释义…"
                value={glossaryQuery}
                onChange={e => setGlossaryQuery(e.target.value)}
                style={{ borderColor: 'rgba(232,121,249,0.3)' }}
              />
              {glossaryQuery && (
                <button className="wiki-search-clear" onClick={() => setGlossaryQuery('')}>✕</button>
              )}
            </div>

            {/* 分类 chip 筛选 */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <button
                onClick={() => setGlossaryCat(null)}
                style={{
                  fontFamily: 'var(--mono)', fontSize: 11, padding: '3px 10px', borderRadius: 20,
                  border: `1px solid ${glossaryCat === null ? 'rgba(232,121,249,0.7)' : 'var(--line)'}`,
                  background: glossaryCat === null ? 'rgba(232,121,249,0.12)' : 'rgba(17,26,44,0.6)',
                  color: glossaryCat === null ? 'var(--magenta)' : 'var(--text-dim)',
                  cursor: 'pointer', transition: 'all 0.15s', letterSpacing: 0.5,
                }}
              >全部</button>
              {glossaryCategories.map(cat => (
                <button
                  key={cat}
                  onClick={() => setGlossaryCat(prev => prev === cat ? null : cat)}
                  style={{
                    fontFamily: 'var(--mono)', fontSize: 11, padding: '3px 10px', borderRadius: 20,
                    border: `1px solid ${glossaryCat === cat ? 'rgba(232,121,249,0.7)' : 'var(--line)'}`,
                    background: glossaryCat === cat ? 'rgba(232,121,249,0.12)' : 'rgba(17,26,44,0.6)',
                    color: glossaryCat === cat ? 'var(--magenta)' : 'var(--text-dim)',
                    cursor: 'pointer', transition: 'all 0.15s', letterSpacing: 0.5,
                  }}
                >{cat}</button>
              ))}
            </div>
          </div>

          {/* 无结果提示 */}
          {filteredGlossary.length === 0 && (
            <div style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--text-dim)',
              padding: '12px 0', opacity: 0.6 }}>无匹配术语</div>
          )}

          {/* 按分类展示 */}
          {Object.entries(glossaryGroups).map(([cat, terms]) => (
            <div key={cat} style={{ marginBottom: 12 }}>
              <div style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--gold)', letterSpacing: 1, marginBottom: 6 }}>{cat}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {terms.map((t, i) => (
                  <div key={i} title={t.desc} style={{ background: 'var(--bg-elev)', border: '1px solid var(--line)',
                    borderRadius: 6, padding: '6px 10px', maxWidth: 340 }}>
                    <span style={{ color: 'var(--cyan)', fontSize: 12.5, fontWeight: 600 }}>{t.term}</span>
                    <span style={{ color: 'var(--text-dim)', fontSize: 11.5, marginLeft: 8 }}>{t.desc}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 势力档案 */}
      <div className="wiki-body">

        {/* 左侧分类目录 */}
        <aside className="wiki-sidebar">
          <div className="wiki-sidebar-title">CATEGORY</div>
          <button
            className={`wiki-cat-item ${!activeType ? 'wiki-cat-item--active' : ''}`}
            onClick={() => { setActiveType(null); setExpandedId(null) }}
          >
            <span className="wiki-cat-icon" style={{ color: '#6ae0ff' }}>≡</span>
            <span className="wiki-cat-name">全部势力</span>
            <span className="wiki-cat-count">{factions.length}</span>
          </button>
          <div className="wiki-cat-divider" />
          {existingTypes.map(t => {
            const m = typeMeta(t)
            return (
              <button
                key={t}
                className={`wiki-cat-item ${activeType === t ? 'wiki-cat-item--active' : ''}`}
                onClick={() => { setActiveType(t); setExpandedId(null) }}
                style={{ '--cat-color': m.color }}
              >
                <span className="wiki-cat-icon" style={{ color: m.color }}>{m.icon}</span>
                <span className="wiki-cat-name">{m.label}</span>
                <span className="wiki-cat-count">{(typeGroups[t] || []).length}</span>
              </button>
            )
          })}
          <div className="wiki-cat-spacer" />
          <div className="wiki-sidebar-note">
            数据源自小说文本自动抽取<br />
            章节覆盖 1–2332
          </div>
        </aside>

        {/* 右侧内容区 */}
        <main className="wiki-main">
          {/* 搜索栏 */}
          <div className="wiki-search-row">
            <div className="wiki-search-wrap">
              <span className="wiki-search-icon">⌕</span>
              <input
                className="wiki-search"
                type="text"
                placeholder="检索势力名称或描述…"
                value={search}
                onChange={e => { setSearch(e.target.value); setExpandedId(null) }}
              />
              {search && (
                <button className="wiki-search-clear" onClick={() => setSearch('')}>✕</button>
              )}
            </div>
            <div className="wiki-result-count">
              {filteredFactions.length > 0
                ? <><span className="wiki-result-num">{filteredFactions.length}</span> 条档案</>
                : '无匹配档案'
              }
            </div>
          </div>

          {/* 条目列表 */}
          {loading ? (
            <div className="wiki-loading">
              <div className="wiki-loading-spinner" />
              <div>载入世界档案库…</div>
            </div>
          ) : (
            <div className="wiki-list">
              {filteredFactions.length === 0 && (
                <div className="wiki-empty">
                  <div className="wiki-empty-icon">◌</div>
                  <div>未找到匹配档案</div>
                </div>
              )}
              {filteredFactions.map(f => (
                <React.Fragment key={f.id}>
                  <FactionRow
                    faction={f}
                    isActive={expandedId === f.id}
                    onClick={() => handleRowClick(f.id)}
                  />
                  {expandedId === f.id && (
                    <FactionDetail id={f.id} onClose={() => setExpandedId(null)} />
                  )}
                </React.Fragment>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  )
}
