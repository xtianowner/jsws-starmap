import React, { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { getFactions, getFaction } from '../api.js'
import { hexA } from '../colors.js'
import Starfield from '../Starfield.jsx'
import SpaceBackdrop from '../SpaceBackdrop.jsx'
import Comments from '../Comments.jsx'
import './Factions.css'

// ─── 势力类型配置 ────────────────────────────────────────────────────────────
const TYPE_CFG = {
  阵营: { accent: '#6ae0ff', glow: 'rgba(106,224,255,0.35)', label: '阵营', order: 0 },
  战队: { accent: '#e879f9', glow: 'rgba(232,121,249,0.35)', label: '战队', order: 1 },
  学校: { accent: '#ffd86b', glow: 'rgba(255,216,107,0.30)', label: '学校', order: 2 },
  社团: { accent: '#4ade80', glow: 'rgba(74,222,128,0.28)', label: '社团', order: 3 },
  宿舍: { accent: '#a78bfa', glow: 'rgba(167,139,250,0.28)', label: '宿舍', order: 4 },
  商铺: { accent: '#fb923c', glow: 'rgba(251,146,60,0.25)', label: '商铺', order: 5 },
}
const DEFAULT_CFG = { accent: '#8090a8', glow: 'rgba(128,144,168,0.2)', label: '其他', order: 99 }

function getTypeCfg(type) {
  return TYPE_CFG[type] || DEFAULT_CFG
}

// 重要度中文
const IMP_LABEL = {
  protagonist: '主角',
  major: '主要',
  minor: '次要',
  mentioned: '提及',
}
const IMP_ORDER = { protagonist: 0, major: 1, minor: 2, mentioned: 3 }

// 摘要中提及章节范围
function parseChapters(summary) {
  const m = summary?.match(/章\s*(\d+)[–—~\-~](\d+)/)
  if (m) return `Ch.${m[1]}–${m[2]}`
  const m2 = summary?.match(/提及\s*(\d+)/)
  if (m2) return `×${m2[1]}`
  return ''
}

// ─── 主组件 ──────────────────────────────────────────────────────────────────
export default function Factions() {
  const navigate = useNavigate()
  const [factions, setFactions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [filterType, setFilterType] = useState('all')
  const [selected, setSelected] = useState(null)         // { faction, detail }
  const [detailLoading, setDetailLoading] = useState(false)

  // 加载所有势力
  useEffect(() => {
    setLoading(true)
    getFactions()
      .then(data => {
        // 按 members 数降序（API 返回的 members 是数组或数字）
        const sorted = [...data].sort((a, b) => {
          const na = Array.isArray(a.members) ? a.members.length : (a.members || 0)
          const nb = Array.isArray(b.members) ? b.members.length : (b.members || 0)
          return nb - na
        })
        setFactions(sorted)
        setLoading(false)
      })
      .catch(e => { setError(e.message); setLoading(false) })
  }, [])

  // 点击势力卡 → 拉详情
  const handleSelect = useCallback(async (faction) => {
    if (selected?.faction?.id === faction.id) {
      setSelected(null)
      return
    }
    setSelected({ faction, detail: null })
    setDetailLoading(true)
    try {
      const detail = await getFaction(faction.id)
      setSelected({ faction, detail })
    } catch {
      setSelected({ faction, detail: { error: true } })
    } finally {
      setDetailLoading(false)
    }
  }, [selected])

  // 关闭详情
  const closeDetail = useCallback(() => setSelected(null), [])

  // Esc 关闭详情侧板
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && selected) closeDetail()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selected, closeDetail])

  // 可用类型集合
  const availableTypes = React.useMemo(() => {
    const types = [...new Set(factions.map(f => f.type))].filter(Boolean)
    return types.sort((a, b) => {
      const oa = (TYPE_CFG[a]?.order ?? 99)
      const ob = (TYPE_CFG[b]?.order ?? 99)
      return oa - ob
    })
  }, [factions])

  // 筛选后的势力
  const filtered = React.useMemo(() => {
    if (filterType === 'all') return factions
    return factions.filter(f => f.type === filterType)
  }, [factions, filterType])

  // 成员数（兼容数字和数组）
  const memberCount = (f) =>
    Array.isArray(f.members) ? f.members.length : (f.members || 0)

  // 最大成员数（用于卡片大小缩放）
  const maxMembers = React.useMemo(() =>
    Math.max(1, ...filtered.map(memberCount)), [filtered])

  return (
    <div className="factions-root">
      <SpaceBackdrop />
      <Starfield />

      {/* 顶部标题栏 + 筛选 */}
      <div className="factions-header">
        <div className="factions-title-block">
          <div className="factions-eyebrow">FACTION ATLAS</div>
          <h1 className="factions-title">势力图谱</h1>
          <div className="factions-subtitle">
            共 <span className="factions-count">{factions.length}</span> 个势力节点
          </div>
        </div>

        {/* 类型筛选标签 */}
        <div className="factions-filters">
          <button
            className={`ftype-btn ${filterType === 'all' ? 'active' : ''}`}
            onClick={() => setFilterType('all')}
          >
            ALL
          </button>
          {availableTypes.map(t => {
            const cfg = getTypeCfg(t)
            return (
              <button
                key={t}
                className={`ftype-btn ${filterType === t ? 'active' : ''}`}
                style={filterType === t
                  ? { '--btn-accent': cfg.accent, '--btn-glow': cfg.glow }
                  : { '--btn-accent': cfg.accent }}
                onClick={() => setFilterType(t)}
              >
                {cfg.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* 主内容区 */}
      <div className={`factions-body ${selected ? 'has-detail' : ''}`}>

        {/* 势力卡片网格 */}
        <div className="factions-grid-wrap">
          {loading && (
            <div className="factions-loading">
              <span className="loading-spinner" />
              <span>正在扫描势力节点…</span>
            </div>
          )}
          {error && (
            <div className="factions-error">LINK FAILED · {error}</div>
          )}
          {!loading && !error && (
            <div className="factions-grid">
              {filtered.map(f => {
                const cfg = getTypeCfg(f.type)
                const cnt = memberCount(f)
                const ratio = cnt / maxMembers
                // 大势力：ratio > 0.5；中：>0.2；小：其余
                const tier = ratio > 0.5 ? 'lg' : ratio > 0.2 ? 'md' : 'sm'
                const isActive = selected?.faction?.id === f.id
                const chap = parseChapters(f.summary)

                const isPlaceholderSummary = f.summary?.startsWith('势力骨架')
                const displaySummary = isPlaceholderSummary ? '暂无简介' : f.summary
                const displayChap = isPlaceholderSummary ? '' : chap

                return (
                  <div
                    key={f.id}
                    className={`faction-card tier-${tier} ${isActive ? 'selected' : ''}`}
                    style={{
                      '--accent': cfg.accent,
                      '--glow': cfg.glow,
                    }}
                    onClick={() => handleSelect(f)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSelect(f) } }}
                    tabIndex={0}
                    role="button"
                    aria-label={`查看势力 ${f.name}`}
                  >
                    {/* 顶部类型徽标 */}
                    <div className="fc-type-badge">{f.type}</div>

                    {/* 成员数徽章 */}
                    <div className="fc-member-badge">
                      <span className="fc-member-num">{cnt}</span>
                      <span className="fc-member-label">成员</span>
                    </div>

                    {/* 势力名 */}
                    <div className="fc-name">{f.name}</div>

                    {/* 章节信息 */}
                    {displayChap && <div className="fc-chap">{displayChap}</div>}

                    {/* 摘要 */}
                    <div className="fc-summary">{displaySummary}</div>

                    {/* 底部辉光线 */}
                    <div className="fc-glow-line" />
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* 详情侧板 */}
        {selected && (
          <div
            className="factions-detail"
            style={{
              '--accent': getTypeCfg(selected.faction.type).accent,
              '--glow': getTypeCfg(selected.faction.type).glow,
            }}
          >
            <button className="detail-close" onClick={closeDetail}>✕</button>

            {(() => {
              const isPlaceholder = selected.faction.summary?.startsWith('势力骨架')
              const detailChap = isPlaceholder ? '' : parseChapters(selected.faction.summary)
              const detailSummary = isPlaceholder ? '暂无简介' : selected.faction.summary
              return (
                <>
                  <div className="detail-header">
                    <div className="detail-type-badge">{selected.faction.type}</div>
                    <div className="detail-name">{selected.faction.name}</div>
                    <div className="detail-meta">
                      {detailChap && (
                        <span className="detail-chap">{detailChap}</span>
                      )}
                    </div>
                  </div>
                  <div className="detail-summary">{detailSummary}</div>
                </>
              )
            })()}

            <div className="detail-section-label">成员列表</div>

            {detailLoading && (
              <div className="detail-loading">
                <span className="loading-spinner sm" />
                <span>扫描成员档案…</span>
              </div>
            )}

            {!detailLoading && selected.detail && !selected.detail.error && (
              <div className="detail-members">
                {Array.isArray(selected.detail.members) && selected.detail.members.length > 0
                  ? [...selected.detail.members]
                      .sort((a, b) => (IMP_ORDER[a.importance] ?? 9) - (IMP_ORDER[b.importance] ?? 9))
                      .map(m => (
                        <div key={m.id} className={`detail-member imp-${m.importance}`}
                          onClick={() => navigate(`/codex?entity=${encodeURIComponent(m.name)}`)}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/codex?entity=${encodeURIComponent(m.name)}`) } }}
                          tabIndex={0} role="button"
                          style={{ cursor: 'pointer' }}
                          title={`查看 ${m.name} 档案`}>
                          <span className="dm-imp">{IMP_LABEL[m.importance] || m.importance}</span>
                          <span className="dm-name">{m.name}</span>
                        </div>
                      ))
                  : <div className="detail-empty">暂无已识别成员</div>
                }
              </div>
            )}

            {!detailLoading && selected.detail && !selected.detail.error &&
              Array.isArray(selected.detail.relations) && selected.detail.relations.length > 0 && (
              <>
                <div className="detail-section-label">势力关系</div>
                <div className="detail-members">
                  {selected.detail.relations.map((r, i) => (
                    <div key={i} className="detail-member" title={r.desc} style={{ cursor: 'help' }}>
                      <span className="dm-imp">{r.type}</span>
                      <span className="dm-name">{r.name}</span>
                    </div>
                  ))}
                </div>
              </>
            )}

            {!detailLoading && selected.detail?.error && (
              <div className="detail-empty">成员档案加载失败</div>
            )}

            {/* 势力大小可视化条 */}
            {(() => {
              const cnt = memberCount(selected.faction)
              const pct = Math.round((cnt / Math.max(1, maxMembers)) * 100)
              return (
                <div className="detail-power-wrap">
                  <div className="detail-power-label">势力权重</div>
                  <div className="detail-power-track">
                    <div className="detail-power-bar" style={{ width: `${Math.max(4, pct)}%` }} />
                  </div>
                  <div className="detail-power-num">{pct}%</div>
                </div>
              )
            })()}

            {/* 势力评论区 */}
            <div className="detail-section-label">评论</div>
            <Comments targetType="faction" targetId={selected.faction.id} />
          </div>
        )}
      </div>
    </div>
  )
}
