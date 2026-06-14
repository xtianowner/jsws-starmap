import React, { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { getCast, getPath } from '../api.js'
import { relColor, REL_LEGEND, hexA } from '../colors.js'
import Starfield from '../Starfield.jsx'
import SpaceBackdrop from '../SpaceBackdrop.jsx'
import './PathFinder.css'

// ─── 节点：星体 ───────────────────────────────────────────────
function PathNode({ node, badge }) {
  const navigate = useNavigate()
  const isProtagonist = node.importance === 'protagonist'
  const color = isProtagonist ? '#d9b46a' : '#8aa9cf'
  const coreColor = isProtagonist ? '#f3e2b4' : '#dfe9fb'

  const handleClick = () => {
    navigate(`/codex?entity=${encodeURIComponent(node.name)}`)
  }

  return (
    <div
      className={`pf-node${isProtagonist ? ' pf-node--protagonist' : ''}`}
      onClick={handleClick}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleClick() } }}
      tabIndex={0}
      role="button"
      style={{ cursor: 'pointer' }}
      title={`查看人物档案：${node.name}`}
    >
      {/* 端点标签 */}
      {badge && (
        <div className={`pf-node-badge pf-node-badge--${badge}`}>
          {badge === 'a' ? '起' : '终'}
        </div>
      )}

      {/* 星体 */}
      <div className="pf-node-star">
        {/* 辉光 */}
        <div
          className="pf-node-glow"
          style={{ background: `radial-gradient(circle, ${hexA(color, 0.7)} 0%, transparent 70%)` }}
        />
        {/* 十字星芒 */}
        <div
          className="pf-node-ray h"
          style={{ background: `linear-gradient(90deg, transparent, ${hexA(color, 0.6)}, transparent)` }}
        />
        <div
          className="pf-node-ray v"
          style={{ background: `linear-gradient(180deg, transparent, ${hexA(color, 0.6)}, transparent)` }}
        />
        {/* 星核 */}
        <div
          className="pf-node-core"
          style={{
            background: coreColor,
            boxShadow: `0 0 10px ${hexA(color, 0.9)}, 0 0 24px ${hexA(color, 0.5)}`,
          }}
        />
      </div>

      {/* 名称 */}
      <div className="pf-node-name" title={node.name}>
        {node.name}
      </div>
    </div>
  )
}

// ─── 连线段：关系边 ───────────────────────────────────────────
function PathEdge({ link }) {
  const color = relColor(link.type)
  const bgColor = hexA(color, 0.12)
  const borderColor = hexA(color, 0.4)

  return (
    <div className="pf-edge">
      {/* 线 + 端点圆 */}
      <div className="pf-edge-line-wrap">
        <div className="pf-edge-dot" style={{ background: color, boxShadow: `0 0 6px ${color}` }} />
        <div
          className="pf-edge-line"
          style={{
            background: hexA(color, 0.3),
            boxShadow: `0 0 8px ${hexA(color, 0.4)}`,
          }}
        >
          <div className="pf-edge-flow" style={{ mixBlendMode: 'screen' }} />
        </div>
        <div className="pf-edge-dot" style={{ background: color, boxShadow: `0 0 6px ${color}` }} />
      </div>

      {/* 关系类型标签 */}
      <div
        className="pf-edge-label"
        style={{
          color,
          background: bgColor,
          borderColor,
          textShadow: `0 0 8px ${hexA(color, 0.6)}`,
        }}
      >
        {link.type}
      </div>
    </div>
  )
}

// ─── 路径链 ──────────────────────────────────────────────────
function PathChain({ result }) {
  if (!result.found) {
    return (
      <div className="pf-not-found">
        <div className="pf-not-found-icon">⊘</div>
        <div className="pf-not-found-text">未找到关联路径 · 两者尚无已知连接</div>
      </div>
    )
  }

  const { nodes, links } = result
  const last = nodes.length - 1

  return (
    <div className="pf-chain-wrap">
      <div className="pf-chain">
        {nodes.map((node, i) => (
          <React.Fragment key={node.id}>
            <PathNode
              node={node}
              badge={i === 0 ? 'a' : i === last ? 'b' : null}
            />
            {i < last && <PathEdge link={links[i]} />}
          </React.Fragment>
        ))}
      </div>
    </div>
  )
}

// ─── 关系图例 ─────────────────────────────────────────────────
function RelLegend({ usedTypes }) {
  const items = usedTypes.length > 0
    ? REL_LEGEND.filter(l => usedTypes.includes(l.label))
    : REL_LEGEND

  return (
    <div className="pf-legend">
      <div className="pf-legend-title">连线色谱</div>
      {items.map(({ label, color }) => (
        <div key={label} className="pf-legend-item">
          <div className="pf-legend-dot" style={{ background: color, boxShadow: `0 0 5px ${color}` }} />
          <span className="pf-legend-lbl">{label}</span>
        </div>
      ))}
    </div>
  )
}

// ─── 主视图 ──────────────────────────────────────────────────
export default function PathFinder() {
  const [cast, setCast] = useState([])        // 人物列表
  const [srcId, setSrcId] = useState(1)       // 起点 ID（夏新）
  const [dstId, setDstId] = useState(2)       // 终点 ID（忆莎）
  const [result, setResult] = useState(null)  // 路径结果
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [loadingCast, setLoadingCast] = useState(true)

  // 加载人物列表
  useEffect(() => {
    setLoadingCast(true)
    getCast()
      .then(data => {
        setCast(data)
        setLoadingCast(false)
      })
      .catch(() => setLoadingCast(false))
  }, [])

  // 寻径
  const handleFind = useCallback(async () => {
    if (!srcId || !dstId) return
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const res = await getPath(srcId, dstId)
      setResult(res)
    } catch (e) {
      setError(e.message || '寻径失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }, [srcId, dstId])

  // 从结果中提取用到的关系类型
  const usedTypes = result?.links?.map(l => l.type) ?? []

  return (
    <div className="pf-root">
      <SpaceBackdrop />
      {/* 氛围星空背景 */}
      <div style={{ position: 'absolute', inset: 0, opacity: 0.35, pointerEvents: 'none', zIndex: 0 }}>
        <Starfield />
      </div>

      {/* ── 标题 ── */}
      <div className="pf-header">
        <h2 className="pf-title">// Path Finder · 关系寻径</h2>
        <p className="pf-subtitle">
          看任意两人如何在关系网中相连 — 选择起点与终点，追溯人物间最短关联链
        </p>
      </div>

      {/* ── 控制面板 ── */}
      <div className="pf-controls">
        {/* 起点 */}
        <div className="pf-select-group">
          <label className="pf-label">▲ 起点 NODE-A</label>
          <select
            className="pf-select"
            value={srcId}
            onChange={e => setSrcId(Number(e.target.value))}
            disabled={loadingCast}
          >
            {loadingCast && <option>加载中…</option>}
            {cast.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        <div className="pf-sep">
          <span>⟶</span>
          <button
            className="pf-swap-btn"
            onClick={() => { setSrcId(dstId); setDstId(srcId) }}
            disabled={loadingCast}
            title="互换起终点"
          >
            ⇄
          </button>
        </div>

        {/* 终点 */}
        <div className="pf-select-group">
          <label className="pf-label">▼ 终点 NODE-B</label>
          <select
            className="pf-select"
            value={dstId}
            onChange={e => setDstId(Number(e.target.value))}
            disabled={loadingCast}
          >
            {loadingCast && <option>加载中…</option>}
            {cast.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        {/* 寻径按钮 */}
        <button
          className="pf-btn"
          onClick={handleFind}
          disabled={loading || loadingCast || srcId === dstId}
          title={srcId === dstId ? '起点与终点不能相同' : undefined}
        >
          {loading ? '寻径中…' : '⬡ 寻径'}
        </button>
      </div>

      {/* ── 结果区 ── */}
      <div className="pf-result">
        {/* 加载中 */}
        {loading && (
          <div className="pf-loading">
            <div className="pf-spinner" />
            正在追溯关系路径…
          </div>
        )}

        {/* 错误 */}
        {!loading && error && (
          <div className="pf-error">ERROR · {error}</div>
        )}

        {/* 空闲提示 */}
        {!loading && !error && !result && (
          <div className="pf-idle">
            <div className="pf-idle-icon">✦</div>
            <div className="pf-idle-text">
              选择两位人物后点击寻径<br />
              追踪他们在关系星图中的连接链路
            </div>
          </div>
        )}

        {/* 路径结果 */}
        {!loading && !error && result && (
          <>
            {/* 摘要栏 */}
            {result.found && (
              <div className="pf-summary-bar">
                <div className="pf-summary-tag">
                  路径长度 <span>{result.nodes.length - 1}</span> 跳
                </div>
                <div className="pf-summary-tag">
                  经由节点 <span>{result.nodes.length}</span> 人
                </div>
                <div className="pf-summary-tag">
                  {result.nodes.map(n => n.name).join(' → ')}
                </div>
              </div>
            )}

            {/* 路径链图 */}
            <PathChain result={result} />

            {/* 关系图例（仅展示本次出现的关系类型，或全量） */}
            <RelLegend usedTypes={usedTypes} />
          </>
        )}
      </div>
    </div>
  )
}
