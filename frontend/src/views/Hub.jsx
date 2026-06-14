import React, { useEffect, useState, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Starfield from '../Starfield.jsx'
import { useAuth } from '../AuthContext.jsx'
import { getStats, getRecentComments, getOnboarding } from '../api.js'
import './Hub.css'

/* 最近讨论 → 目标视图路由 */
function routeForTarget(t) {
  switch (t.target_type) {
    case 'entity':   return `/codex?entity=${encodeURIComponent(t.target_label || '')}`
    case 'arc':      return '/arcs'
    case 'faction':  return '/factions'
    case 'event':    return '/timeline'
    case 'relation': return '/relevo'
    default:         return '/'
  }
}

function fmtAgo(iso) {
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
  return d.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
}

/* ── 新人三步引导卡（C9）── */
function OnboardingCard({ data }) {
  const total = data.steps.length
  const done = data.steps.filter((s) => s.done).length
  return (
    <section className="hub-onboarding">
      <div className="hub-section-label">新手引导 · GET STARTED · {done}/{total}</div>
      <div className="hub-ob-card">
        {data.steps.map((s) => (
          <div key={s.key} className={`hub-ob-step${s.done ? ' done' : ''}`}>
            <span className="hub-ob-tick">{s.done ? '✓' : '○'}</span>
            <div className="hub-ob-text">
              <span className="hub-ob-label">{s.label}</span>
              {!s.done && <span className="hub-ob-hint">{s.hint}</span>}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

/* ── 最近讨论流（C3）── */
function RecentDiscussions({ items }) {
  const navigate = useNavigate()
  if (!items || items.length === 0) return null
  return (
    <section className="hub-recent" style={{ width: '100%' }}>
      <div className="hub-section-label">最近讨论 · RECENT TALK</div>
      <div className="hub-recent-list">
        {items.map((c) => {
          const name = c.display_name || c.username || '匿名'
          return (
            <div
              key={c.id}
              className="hub-recent-item"
              tabIndex={0}
              role="button"
              onClick={() => navigate(routeForTarget(c))}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(routeForTarget(c)) } }}
              title={`前往 ${c.target_label}`}
            >
              <span className="hub-recent-avatar">{name.slice(0, 1).toUpperCase()}</span>
              <div className="hub-recent-body">
                <div className="hub-recent-text">{c.body_snippet}</div>
                <div className="hub-recent-meta">
                  {name} · 在 <span className="hub-recent-target">{c.target_label}</span> · {fmtAgo(c.created_at)}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

/* ── 版块入口定义 ── */
const PORTALS = [
  {
    to: '/star',
    icon: '✦',
    name: '关系星图',
    en: 'STAR-MAP',
    desc: '角色关系宇宙，力的拓扑可视化',
    color: 'var(--cyan)',
  },
  {
    to: '/codex',
    icon: '◈',
    name: '人物图鉴',
    en: 'CODEX',
    desc: '全角色档案，重要度 · 出场 · 语录',
    color: 'var(--magenta)',
  },
  {
    to: '/timeline',
    icon: '⟳',
    name: '编年史',
    en: 'CHRONICLE',
    desc: '世界事件流，按弧章 / 角色检索',
    color: 'var(--gold)',
  },
  {
    to: '/arcs',
    icon: '◭',
    name: '故事线',
    en: 'ARCS',
    desc: '七大篇章全景，事件密度热图',
    color: 'var(--cyan)',
  },
  {
    to: '/wiki',
    icon: '⬡',
    name: '世界观',
    en: 'WIKI',
    desc: '赛博世界设定，场景 · 术语 · 背景',
    color: 'var(--magenta)',
  },
  {
    to: '/factions',
    icon: '⬢',
    name: '势力图谱',
    en: 'FACTIONS',
    desc: '势力网络，战队 · 家族 · 暗线组织',
    color: 'var(--gold)',
  },
  {
    to: '/search',
    icon: '⊕',
    name: '全局检索',
    en: 'SEARCH',
    desc: '语义向量搜索，跨越百万字叙事',
    color: 'var(--cyan)',
  },
  {
    to: '/observatory',
    icon: '◉',
    name: '观测台',
    en: 'OBSERVATORY',
    desc: '世界统计仪表盘，关系分布可视',
    color: 'var(--magenta)',
  },
  {
    to: '/path',
    icon: '⤳',
    name: '关系寻径',
    en: 'PATH-FINDER',
    desc: '任意两角色最短关系路径推演',
    color: 'var(--gold)',
  },
]

/* ── 数字滚动动画 hook ── */
function useCountUp(target, duration = 1200) {
  const [val, setVal] = useState(0)
  const raf = useRef(null)
  useEffect(() => {
    if (!target) return
    const start = performance.now()
    const tick = (now) => {
      const pct = Math.min((now - start) / duration, 1)
      const ease = 1 - Math.pow(1 - pct, 3)
      setVal(Math.round(ease * target))
      if (pct < 1) raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [target, duration])
  return val
}

/* ── 单个计数卡片 ── */
function StatCard({ num, label, color, delay = 0, to }) {
  const [active, setActive] = useState(false)
  const navigate = useNavigate()
  useEffect(() => {
    const t = setTimeout(() => setActive(true), delay)
    return () => clearTimeout(t)
  }, [delay])
  const displayed = useCountUp(active ? num : 0, 1000)
  const handleClick = () => { if (to) navigate(to) }
  return (
    <div
      className="hub-stat-card"
      style={{ '--accent-color': color, cursor: to ? 'pointer' : 'default' }}
      onClick={handleClick}
      onKeyDown={to ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleClick() } } : undefined}
      tabIndex={to ? 0 : undefined}
      role={to ? 'button' : undefined}
      title={to ? `前往 ${label.replace(/\s/g, '')} 版块` : undefined}
    >
      <span className="hub-stat-num">
        {displayed.toLocaleString()}
      </span>
      <span className="hub-stat-name">{label}</span>
    </div>
  )
}

/* ── 主角聚焦卡 ── */
function StarCard({ char }) {
  if (!char) return null
  return (
    <div className="hub-star-card">
      <div className="hub-star-avatar">
        {char.name ? char.name[0] : '？'}
      </div>
      <div className="hub-star-info">
        <div>
          <div className="hub-star-role">PROTAGONIST · 主角</div>
          <div className="hub-star-name">{char.name}</div>
        </div>
        <div className="hub-star-metrics">
          <div className="hub-star-metric">
            <span className="hub-star-metric-val">
              {(char.mentions || char.mention_count || 0).toLocaleString()}
            </span>
            <span className="hub-star-metric-key">MENTIONS</span>
          </div>
          <div className="hub-star-metric">
            <span className="hub-star-metric-val">
              {(char.speak || char.speak_count || 0).toLocaleString()}
            </span>
            <span className="hub-star-metric-key">DIALOGUES</span>
          </div>
        </div>
        <div className="hub-star-badge">
          ID #{char.id} · {char.importance === 'protagonist' ? '绝对主角' : char.importance}
        </div>
      </div>
    </div>
  )
}

/* ── 焦点人物卡 ── */
function FocusCard({ char }) {
  const navigate = useNavigate()
  if (!char) return null
  return (
    <div className="hub-focus-card">
      <div className="hub-focus-header">
        <div className="hub-focus-avatar">
          {char.name ? char.name[0] : '？'}
        </div>
        <div className="hub-focus-meta">
          <div className="hub-focus-tag">SPOTLIGHT · 焦点人物</div>
          <div className="hub-focus-name">{char.name}</div>
          {char.importance && (
            <div className="hub-focus-importance">
              {char.importance === 'major' ? '核心角色' : char.importance === 'minor' ? '重要人物' : char.importance}
            </div>
          )}
        </div>
      </div>
      {(char.desc || char.description) && (
        <p className="hub-focus-desc">{char.desc || char.description}</p>
      )}
      <div className="hub-focus-metrics">
        <span className="hub-focus-metric-item">
          <span className="hub-focus-metric-val">{(char.mentions || char.mention_count || 0).toLocaleString()}</span>
          <span className="hub-focus-metric-key">MENTIONS</span>
        </span>
        <span className="hub-focus-metric-sep">·</span>
        <span className="hub-focus-metric-item">
          <span className="hub-focus-metric-val">{(char.speak || char.speak_count || 0).toLocaleString()}</span>
          <span className="hub-focus-metric-key">DIALOGUES</span>
        </span>
      </div>
      <div className="hub-focus-actions">
        <button
          className="hub-focus-btn hub-focus-btn-primary"
          onClick={() => navigate(`/codex?entity=${encodeURIComponent(char.name)}`)}
        >
          ◈ 查看档案
        </button>
        <button
          className="hub-focus-btn hub-focus-btn-secondary"
          onClick={() => navigate('/star')}
        >
          ✦ 关系星图
        </button>
      </div>
    </div>
  )
}

/* ── 卷篇活动条 ── */
function ArcBar({ arc, max }) {
  const pct = max > 0 ? (arc.events / max) * 100 : 0
  return (
    <div className="hub-arc-row">
      <span className="hub-arc-name" title={arc.arc}>{arc.arc}</span>
      <div className="hub-arc-bar-wrap">
        <div className="hub-arc-bar" style={{ width: `${pct}%` }} />
      </div>
      <span className="hub-arc-count">{arc.events}</span>
    </div>
  )
}

/* ── 主组件 ── */
export default function Hub() {
  const { user } = useAuth()
  const [stats, setStats] = useState(null)
  const [error, setError] = useState(null)
  const [recent, setRecent] = useState([])
  const [onboarding, setOnboarding] = useState(null)

  useEffect(() => {
    getStats()
      .then(setStats)
      .catch((e) => setError(e.message))
  }, [])

  // 最近讨论（匿名可见，破冷启动）
  useEffect(() => {
    getRecentComments(8).then((d) => setRecent(d.items || [])).catch(() => {})
  }, [])

  // 新手引导（仅登录用户；做完隐藏）
  useEffect(() => {
    if (!user) { setOnboarding(null); return }
    getOnboarding().then(setOnboarding).catch(() => {})
  }, [user])

  const counts = stats?.counts ?? {}
  const topChar = stats?.top_chars?.[0] ?? null
  const focusChar = stats?.top_chars?.[1] ?? null
  const arcActivity = stats?.arc_activity ?? []
  const maxArcEvents = arcActivity.reduce((m, a) => Math.max(m, a.events), 0)

  const STAT_DEFS = [
    { key: 'chapters',  label: '章 节', color: 'var(--cyan)',     to: '/arcs' },
    { key: 'persons',   label: '人 物', color: 'var(--magenta)',  to: '/codex' },
    { key: 'relations', label: '关 系', color: 'var(--gold)',     to: '/star' },
    { key: 'events',    label: '事 件', color: 'var(--cyan)',     to: '/timeline' },
    { key: 'factions',  label: '势 力', color: 'var(--magenta)',  to: '/factions' },
    { key: 'arcs',      label: '卷 篇', color: 'var(--gold)',     to: '/arcs' },
  ]

  return (
    <div className="hub-root">
      {/* 背景星域：深空星系图(screen 融入) + 程序星空 */}
      <div className="hub-starfield">
        <div style={{
          position: 'absolute', inset: 0, pointerEvents: 'none',
          backgroundImage: 'url(/galaxy.jpg)', backgroundSize: 'cover', backgroundPosition: 'center top',
          opacity: 0.5, mixBlendMode: 'screen', filter: 'saturate(1.15) brightness(1.02)',
          maskImage: 'radial-gradient(ellipse 110% 75% at 50% 22%, #000 26%, transparent 78%)',
          WebkitMaskImage: 'radial-gradient(ellipse 110% 75% at 50% 22%, #000 26%, transparent 78%)',
        }} />
        <Starfield />
      </div>

      <div className="hub-content">

        {/* ── 顶部巨标题 ── */}
        <section className="hub-hero">
          <h1 className="hub-title">
            绝世无双
            <span className="hub-title-sep">·</span>
            赛博世界
          </h1>
          <p className="hub-subtitle">
            一部<em>电竞热血</em>赛博小说的完整叙事宇宙 · CYBER-FICTION KNOWLEDGE GRAPH
          </p>
          <div className="hub-divider" />
        </section>

        {/* ── 新人引导（登录且未完成才显示）── */}
        {user && onboarding && !onboarding.all_done && (
          <OnboardingCard data={onboarding} />
        )}

        {/* ── 关键数据计数器 ── */}
        <section className="hub-stats">
          <div className="hub-stats-label">· WORLD METRICS ·</div>
          <div className="hub-stats-grid">
            {STAT_DEFS.map((def, i) => (
              <StatCard
                key={def.key}
                num={counts[def.key] ?? 0}
                label={def.label}
                color={def.color}
                delay={i * 80}
                to={def.to}
              />
            ))}
          </div>
        </section>

        {/* ── 主角聚焦 ── */}
        <section className="hub-protagonist">
          <div className="hub-section-label">主星 · PROTAGONIST</div>
          {error ? (
            <div className="hub-loading">— 加载失败 —</div>
          ) : !stats ? (
            <div className="hub-loading">— 加载中 —</div>
          ) : topChar ? (
            <StarCard char={topChar} />
          ) : (
            <div className="hub-loading">— 暂无数据 —</div>
          )}
        </section>

        {/* ── 焦点人物 ── */}
        {focusChar && (
          <section className="hub-focus">
            <div className="hub-section-label">焦点人物 · SPOTLIGHT</div>
            <FocusCard char={focusChar} />
          </section>
        )}

        {/* ── 版块入口宫格 ── */}
        <section className="hub-portals">
          <div className="hub-section-label">版块入口 · NAVIGATE</div>
          <div className="hub-portals-grid">
            {PORTALS.map((p) => (
              <Link key={p.to} to={p.to} className="hub-portal-link">
                <div
                  className="hub-portal-card"
                  style={{ '--portal-color': p.color }}
                >
                  <div className="hub-portal-icon">{p.icon}</div>
                  <div className="hub-portal-name">{p.name}</div>
                  <div className="hub-portal-en">{p.en}</div>
                  <div className="hub-portal-desc">{p.desc}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* ── 最近讨论流（破冷启动）── */}
        <RecentDiscussions items={recent} />

        {/* ── 卷篇活动度 ── */}
        {arcActivity.length > 0 && (
          <section className="hub-arcs" style={{ width: '100%' }}>
            <div className="hub-section-label" style={{ marginBottom: 4 }}>
              卷篇活跃度 · ARC ACTIVITY
            </div>
            {arcActivity.map((arc) => (
              <ArcBar key={arc.arc} arc={arc} max={maxArcEvents} />
            ))}
          </section>
        )}

        {error && (
          <div style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--magenta)', opacity: 0.7 }}>
            ⚠ {error}
          </div>
        )}

      </div>
    </div>
  )
}
