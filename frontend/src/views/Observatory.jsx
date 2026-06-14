import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getStats } from '../api.js'
import { relColor, hexA } from '../colors.js'
import Starfield from '../Starfield.jsx'
import SpaceBackdrop from '../SpaceBackdrop.jsx'
import './Observatory.css'

// ── 工具 ──────────────────────────────────────────────────────────────────────
function useStats() {
  const [data, setData] = useState(null)
  const [err, setErr] = useState(null)
  useEffect(() => {
    getStats()
      .then(setData)
      .catch(e => setErr(e.message))
  }, [])
  return { data, err }
}

// ── 子组件：顶部计数器条 ──────────────────────────────────────────────────────
const COUNT_META = [
  { key: 'chapters',  label: '章节',   unit: 'CH',  color: 'var(--cyan)' },
  { key: 'entities',  label: '实体',   unit: 'EN',  color: 'var(--gold)' },
  { key: 'persons',   label: '人物',   unit: 'PE',  color: '#8aa9cf' },
  { key: 'relations', label: '关系',   unit: 'RL',  color: 'var(--magenta)' },
  { key: 'events',    label: '事件',   unit: 'EV',  color: '#a78bfa' },
  { key: 'dialogues', label: '台词',   unit: 'DL',  color: '#5fe3c0' },
  { key: 'factions',  label: '势力',   unit: 'FC',  color: '#ffa55a' },
  { key: 'arcs',      label: '卷篇',   unit: 'AR',  color: '#e0e879' },
]

function CounterBar({ counts }) {
  return (
    <section className="obs-counter-bar">
      {COUNT_META.map(({ key, label, unit, color }) => (
        <div className="obs-counter-cell" key={key}>
          <div className="obs-counter-unit" style={{ color }}>{unit}</div>
          <div className="obs-counter-num" style={{ color }}>{counts[key]?.toLocaleString() ?? '—'}</div>
          <div className="obs-counter-label">{label}</div>
        </div>
      ))}
    </section>
  )
}

// ── 子组件：人物榜（横向条形） ────────────────────────────────────────────────
const IMP_COLOR = {
  protagonist: '#d9b46a',
  major:       '#6ae0ff',
  minor:       '#8090a8',
  mentioned:   '#444e66',
}

function CharBar({ chars, navigate }) {
  const maxM = Math.max(...chars.map(c => c.mentions), 1)
  return (
    <section className="obs-panel obs-chars">
      <h3 className="obs-panel-title">
        <span className="obs-panel-icon">◈</span> 人物出场榜
      </h3>
      <div className="obs-chars-list">
        {chars.map((c, i) => {
          const pct = (c.mentions / maxM) * 100
          const spkPct = (c.speak / c.mentions) * 100
          const color = IMP_COLOR[c.importance] || 'var(--text-dim)'
          return (
            <div
              className="obs-char-row obs-char-row--clickable"
              key={c.id ?? c.name}
              onClick={() => navigate(`/codex?entity=${encodeURIComponent(c.name)}`)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/codex?entity=${encodeURIComponent(c.name)}`) } }}
              tabIndex={0}
              role="button"
              title={`前往 ${c.name} 的档案`}
            >
              <div className="obs-char-rank" style={{ color }}>{String(i + 1).padStart(2, '0')}</div>
              <div className="obs-char-name" style={{ color }}>{c.name}</div>
              <div className="obs-char-track">
                {/* mentions bar */}
                <div
                  className="obs-char-bar obs-char-bar--mentions"
                  style={{
                    width: `${pct}%`,
                    background: `linear-gradient(90deg, ${hexA(color.startsWith('var') ? '#6ae0ff' : color, 0.75)}, ${hexA(color.startsWith('var') ? '#6ae0ff' : color, 0.2)})`,
                  }}
                />
                {/* speak overlay */}
                <div
                  className="obs-char-bar obs-char-bar--speak"
                  style={{
                    width: `${pct * spkPct / 100}%`,
                  }}
                />
              </div>
              <div className="obs-char-nums">
                <span className="obs-char-m">{c.mentions.toLocaleString()}</span>
                <span className="obs-char-sep"> / </span>
                <span className="obs-char-s">{c.speak.toLocaleString()}</span>
              </div>
            </div>
          )
        })}
      </div>
      <div className="obs-chars-legend">
        <span className="obs-legend-swatch obs-legend-swatch--mentions" /> 出现次数
        <span className="obs-legend-swatch obs-legend-swatch--speak" style={{ marginLeft: 16 }} /> 台词数
      </div>
    </section>
  )
}

// ── 子组件：关系类型分布 ──────────────────────────────────────────────────────
function RelDist({ rels, navigate }) {
  const total = rels.reduce((s, r) => s + r.count, 0) || 1
  const max = Math.max(...rels.map(r => r.count), 1)
  return (
    <section className="obs-panel obs-rels">
      <h3 className="obs-panel-title">
        <span className="obs-panel-icon">◇</span> 关系类型分布
      </h3>
      <div className="obs-rels-list">
        {rels.map(r => {
          const color = relColor(r.type)
          const pct = (r.count / max) * 100
          const ratio = ((r.count / total) * 100).toFixed(1)
          return (
            <div
              className="obs-rel-row obs-rel-row--clickable"
              key={r.type}
              onClick={() => navigate('/star')}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate('/star') } }}
              tabIndex={0}
              role="button"
              title="前往星图查看关系网络"
            >
              <div className="obs-rel-label" style={{ color }}>{r.type}</div>
              <div className="obs-rel-track">
                <div
                  className="obs-rel-bar"
                  style={{
                    width: `${pct}%`,
                    background: `linear-gradient(90deg, ${hexA(color, 0.85)}, ${hexA(color, 0.18)})`,
                    boxShadow: `0 0 6px ${hexA(color, 0.4)}`,
                  }}
                />
              </div>
              <div className="obs-rel-nums">
                <span style={{ color }}>{r.count}</span>
                <span className="obs-rel-pct"> {ratio}%</span>
              </div>
            </div>
          )
        })}
      </div>
      {/* SVG 环形图 */}
      <RelRing rels={rels} total={total} />
    </section>
  )
}

function RelRing({ rels, total }) {
  const cx = 60, cy = 60, R = 50, r = 32
  const TAU = Math.PI * 2
  let acc = 0
  const slices = rels.map(rel => {
    const frac = rel.count / total
    const start = acc
    acc += frac
    return { ...rel, start, end: acc, frac }
  })

  function arc(s, e) {
    const a1 = s * TAU - Math.PI / 2
    const a2 = e * TAU - Math.PI / 2
    const x1 = cx + R * Math.cos(a1), y1 = cy + R * Math.sin(a1)
    const x2 = cx + R * Math.cos(a2), y2 = cy + R * Math.sin(a2)
    const xi = cx + r * Math.cos(a1), yi = cy + r * Math.sin(a1)
    const xo = cx + r * Math.cos(a2), yo = cy + r * Math.sin(a2)
    const large = (e - s) > 0.5 ? 1 : 0
    return `M ${x1} ${y1} A ${R} ${R} 0 ${large} 1 ${x2} ${y2} L ${xo} ${yo} A ${r} ${r} 0 ${large} 0 ${xi} ${yi} Z`
  }

  return (
    <svg className="obs-ring" viewBox="0 0 120 120" width="120" height="120">
      {slices.map(s => (
        <path
          key={s.type}
          d={arc(s.start, s.end)}
          fill={hexA(relColor(s.type), 0.82)}
          stroke="var(--bg-panel)"
          strokeWidth="1"
        >
          <title>{s.type}: {s.count}</title>
        </path>
      ))}
      <circle cx={cx} cy={cy} r={r - 2} fill="var(--bg-panel)" />
      <text x={cx} y={cy - 6} textAnchor="middle" fill="var(--text-dim)" fontSize="7" fontFamily="var(--mono)">TOTAL</text>
      <text x={cx} y={cy + 8} textAnchor="middle" fill="var(--cyan)" fontSize="13" fontFamily="var(--mono)" fontWeight="600">{total}</text>
    </svg>
  )
}

// ── 子组件：卷篇活跃度柱状图 ─────────────────────────────────────────────────
const ARC_COLORS = [
  '#6ae0ff', '#e879f9', '#ffd86b', '#5fe3c0', '#a78bfa', '#fb923c', '#4ade80',
]

function ArcActivity({ arcs }) {
  const maxE = Math.max(...arcs.map(a => a.events), 1)
  const BAR_H = 120

  return (
    <section className="obs-panel obs-arcs">
      <h3 className="obs-panel-title">
        <span className="obs-panel-icon">◉</span> 卷篇活跃度
      </h3>
      <div className="obs-arcs-chart">
        {arcs.map((a, i) => {
          const color = ARC_COLORS[i % ARC_COLORS.length]
          const barH = Math.max(4, (a.events / maxE) * BAR_H)
          return (
            <div className="obs-arc-col" key={a.arc}>
              <div className="obs-arc-val" style={{ color }}>{a.events}</div>
              <div className="obs-arc-bar-wrap" style={{ height: BAR_H }}>
                <div
                  className="obs-arc-bar"
                  style={{
                    height: barH,
                    background: `linear-gradient(180deg, ${hexA(color, 0.9)}, ${hexA(color, 0.25)})`,
                    boxShadow: `0 0 8px ${hexA(color, 0.45)}, 0 -2px 4px ${hexA(color, 0.6)}`,
                  }}
                />
              </div>
              <div className="obs-arc-label">{a.arc.replace('篇', '')}</div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

// ── 主组件 ────────────────────────────────────────────────────────────────────
export default function Observatory() {
  const { data, err } = useStats()
  const navigate = useNavigate()

  if (err) {
    return (
      <div className="obs-root obs-error">
        <SpaceBackdrop />
        <Starfield />
        <div className="obs-err-box">
          <div className="obs-err-code">SIGNAL_LOST</div>
          <div className="obs-err-msg">{err}</div>
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="obs-root obs-loading">
        <SpaceBackdrop />
        <Starfield />
        <div className="obs-loading-box">
          <div className="obs-loading-dot" /><div className="obs-loading-dot" /><div className="obs-loading-dot" />
          <div className="obs-loading-label">正在接入星图数据库…</div>
        </div>
      </div>
    )
  }

  const { counts, top_chars, rel_dist, arc_activity } = data

  return (
    <div className="obs-root">
      <SpaceBackdrop />
      <Starfield />
      <div className="obs-content">
        {/* 页眉 */}
        <header className="obs-header">
          <div className="obs-header-left">
            <h1 className="obs-title">OBSERVATORY</h1>
            <p className="obs-subtitle">数据观测台 · 绝世无双宇宙全局扫描</p>
          </div>
          <div className="obs-header-badge">
            <span className="obs-badge-dot" />
            <span className="obs-badge-text">LIVE DATA</span>
          </div>
        </header>

        {/* 计数器条 */}
        <CounterBar counts={counts} />

        {/* Bento 网格主区 */}
        <div className="obs-bento">
          <CharBar chars={top_chars} navigate={navigate} />
          <RelDist rels={rel_dist} navigate={navigate} />
          <ArcActivity arcs={arc_activity} />
        </div>
      </div>
    </div>
  )
}
