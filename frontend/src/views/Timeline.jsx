import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { getArcs, getTimeline, getCodex } from '../api.js'
import Starfield from '../Starfield.jsx'
import SpaceBackdrop from '../SpaceBackdrop.jsx'
import './Timeline.css'

// ─── 事件类型 → 颜色 / 标签配置 ───────────────────────────────
const TYPE_CFG = {
  冲突: { color: '#ef4444', glow: 'rgba(239,68,68,0.35)' },
  转折: { color: '#ffd86b', glow: 'rgba(255,216,107,0.35)' },
  比赛: { color: '#6ae0ff', glow: 'rgba(106,224,255,0.35)' },
  情感: { color: '#e879f9', glow: 'rgba(232,121,249,0.35)' },
  日常: { color: '#6b80a5', glow: 'rgba(107,128,165,0.2)' },
  战斗: { color: '#fb923c', glow: 'rgba(251,146,60,0.35)' },
  阴谋: { color: '#a78bfa', glow: 'rgba(167,139,250,0.35)' },
}
function typeCfg(type) {
  return TYPE_CFG[type] || { color: '#6b80a5', glow: 'rgba(107,128,165,0.2)' }
}

// ─── 参与者标签颜色（按索引循环）────────────────────────────────
const PARTICIPANT_COLORS = [
  '#6ae0ff', '#e879f9', '#ffd86b', '#4ade80', '#a78bfa',
  '#60a5fa', '#fb923c', '#f472b6', '#34d399', '#c084fc',
]
function pColor(idx) { return PARTICIPANT_COLORS[idx % PARTICIPANT_COLORS.length] }

export default function Timeline() {
  const navigate = useNavigate()
  const [arcs, setArcs] = useState([])
  const [codex, setCodex] = useState([])
  const [selectedArc, setSelectedArc] = useState(null)
  const [selectedEntity, setSelectedEntity] = useState('')
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  // 初始加载
  useEffect(() => {
    Promise.all([getArcs(), getCodex('major', 80)])
      .then(([arcsData, codexData]) => {
        setArcs(arcsData)
        setCodex(codexData)
        if (arcsData.length > 0) setSelectedArc(arcsData[0].id)
      })
      .catch(err => setError(err.message))
  }, [])

  // 加载事件（selectedArc 为 null 表示 arcs 尚未初始化，跳过首次空请求）
  useEffect(() => {
    if (selectedArc === null) return
    setLoading(true)
    setError(null)
    const params = {}
    if (selectedArc) params.arc = selectedArc
    if (selectedEntity) params.entity = selectedEntity
    params.limit = 300
    getTimeline(params)
      .then(data => {
        const evts = (data.events || data || []).slice().sort((a, b) => a.chapter - b.chapter)
        setEvents(evts)
      })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false))
  }, [selectedArc, selectedEntity])

  // 当前卷篇信息
  const currentArc = useMemo(
    () => arcs.find(a => a.id === selectedArc),
    [arcs, selectedArc]
  )

  // 按 chapter 分组（用于渲染）
  const grouped = useMemo(() => {
    if (!events.length) return []
    return events
  }, [events])

  // 参与者 → 颜色映射（稳定）
  const participantColorMap = useMemo(() => {
    const map = {}
    let idx = 0
    events.forEach(evt => {
      (evt.participants || []).forEach(p => {
        if (!(p in map)) { map[p] = pColor(idx++); }
      })
    })
    return map
  }, [events])

  return (
    <div className="tl-root">
      <SpaceBackdrop />
      <Starfield />

      {/* ── 顶部控制栏 ── */}
      <div className="tl-topbar">
        <div className="tl-title-row">
          <span className="tl-logo">◈</span>
          <h1 className="tl-heading">编年史 · 时间线</h1>
          {currentArc && (
            <span className="tl-arc-badge">
              CH.{currentArc.start_chapter} — CH.{currentArc.end_chapter}
            </span>
          )}
        </div>

        <div className="tl-controls">
          {/* 卷篇切换 */}
          <div className="tl-arc-tabs">
            {arcs.map(arc => (
              <button
                key={arc.id}
                className={`tl-arc-tab ${selectedArc === arc.id ? 'active' : ''}`}
                onClick={() => setSelectedArc(arc.id)}
                title={arc.summary}
              >
                {arc.title}
              </button>
            ))}
          </div>

          {/* 角色过滤 */}
          <div className="tl-filter-row">
            <label className="tl-filter-label">角色过滤</label>
            <select
              className="tl-select"
              value={selectedEntity}
              onChange={e => setSelectedEntity(e.target.value)}
            >
              <option value="">— 全部 —</option>
              {codex.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            {selectedEntity && (
              <button className="tl-clear-btn" onClick={() => setSelectedEntity('')}>✕ 清除</button>
            )}
          </div>
        </div>
      </div>

      {/* ── 主体时间线 ── */}
      <div className="tl-body">
        {/* 卷篇大标题 */}
        {currentArc && (
          <div className="tl-arc-banner">
            <div className="tl-arc-line" />
            <div className="tl-arc-info">
              <span className="tl-arc-name">{currentArc.title}</span>
              <span className="tl-arc-range">第 {currentArc.start_chapter} — {currentArc.end_chapter} 章</span>
            </div>
            <div className="tl-arc-line" />
          </div>
        )}

        {error && (
          <div className="tl-error">⚠ {error}</div>
        )}

        {loading ? (
          <div className="tl-loading">
            <span className="tl-loading-dot" />
            <span className="tl-loading-dot" />
            <span className="tl-loading-dot" />
            <span className="tl-loading-text">正在加载时间线…</span>
          </div>
        ) : (
          <div className="tl-track">
            {/* 脊柱线 */}
            <div className="tl-spine" />

            {grouped.length === 0 ? (
              <div className="tl-empty">无事件记录</div>
            ) : (
              grouped.map((evt, idx) => {
                const cfg = typeCfg(evt.type)
                const isHigh = evt.importance === 'high'
                const isOdd = idx % 2 === 0

                return (
                  <div
                    key={evt.id}
                    className={`tl-event ${isHigh ? 'tl-event--high' : ''} ${isOdd ? 'tl-event--left' : 'tl-event--right'}`}
                    style={{ '--type-color': cfg.color, '--type-glow': cfg.glow }}
                  >
                    {/* 章节号节点 */}
                    <div className="tl-node-wrap">
                      <div className="tl-connector" />
                      <div className="tl-node" style={{ borderColor: cfg.color, boxShadow: isHigh ? `0 0 12px ${cfg.glow}, 0 0 4px ${cfg.color}` : `0 0 6px ${cfg.glow}` }}>
                        <span className="tl-chapter">CH.{evt.chapter}</span>
                      </div>
                    </div>

                    {/* 事件卡片 */}
                    <div className="tl-card" style={{ boxShadow: isHigh ? `0 0 20px ${cfg.glow}, inset 0 0 30px rgba(0,0,0,0.4)` : undefined }}>
                      {isHigh && <div className="tl-card-glow-top" style={{ background: `linear-gradient(90deg, transparent, ${cfg.color}33, transparent)` }} />}

                      <div className="tl-card-header">
                        <span className="tl-type-badge" style={{ color: cfg.color, borderColor: cfg.color + '55', background: cfg.color + '18' }}>
                          {evt.type}
                        </span>
                        {isHigh && <span className="tl-importance-star" style={{ color: cfg.color }}>★ 关键</span>}
                      </div>

                      <h3 className="tl-card-title" style={{ textShadow: isHigh ? `0 0 10px ${cfg.color}88` : undefined }}>
                        {evt.title}
                      </h3>

                      <p className="tl-card-summary">{evt.summary}</p>

                      {evt.participants && evt.participants.length > 0 && (
                        <div className="tl-participants">
                          {evt.participants.map((p, pi) => (
                            <span
                              key={pi}
                              className="tl-participant"
                              onClick={() => navigate(`/codex?entity=${encodeURIComponent(p)}`)}
                              title={`查看 ${p} 档案`}
                              style={{
                                color: participantColorMap[p] || '#6b80a5',
                                borderColor: (participantColorMap[p] || '#6b80a5') + '55',
                                background: (participantColorMap[p] || '#6b80a5') + '18',
                                cursor: 'pointer',
                              }}
                            >
                              {p}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })
            )}

            {/* 时间线末尾 */}
            {grouped.length > 0 && (
              <div className="tl-end">
                <div className="tl-end-node" />
                <span className="tl-end-label">— 本卷终 —</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
