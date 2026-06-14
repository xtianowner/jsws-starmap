import React, { useEffect, useRef, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import Starfield from '../Starfield.jsx'
import SpaceBackdrop from '../SpaceBackdrop.jsx'
import { getArcs, getArc } from '../api.js'
import { hexA } from '../colors.js'
import Comments from '../Comments.jsx'
import './Arcs.css'

// 每个卷篇的点缀色（7卷，循环用）
const ARC_COLORS = [
  '#6ae0ff', // 青
  '#e879f9', // 品红
  '#ffd86b', // 金
  '#a78bfa', // 紫
  '#4ade80', // 绿
  '#fb923c', // 橙
  '#60a5fa', // 蓝
]

const EVENT_TYPE_COLOR = {
  冲突: '#ef4444',
  比赛: '#6ae0ff',
  转折: '#ffd86b',
  情感: '#e879f9',
  日常: '#4ade80',
  恋爱: '#ff6b9d',
}

function evtColor(type) {
  return EVENT_TYPE_COLOR[type] || '#6b80a5'
}

export default function Arcs() {
  const navigate = useNavigate()
  const [arcs, setArcs] = useState([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState(null)      // arc id
  const [detail, setDetail] = useState(null)          // arc detail object
  const [detailLoading, setDetailLoading] = useState(false)
  const [hovered, setHovered] = useState(null)
  const panelRef = useRef(null)

  useEffect(() => {
    getArcs()
      .then(data => { setArcs(data); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  const openArc = useCallback((arc) => {
    if (selected === arc.id) {
      setSelected(null)
      setDetail(null)
      return
    }
    setSelected(arc.id)
    setDetail(null)
    setDetailLoading(true)
    getArc(arc.id)
      .then(d => { setDetail(d); setDetailLoading(false) })
      .catch(() => setDetailLoading(false))
  }, [selected])

  // Esc 关闭详情面板
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && selected !== null) {
        setSelected(null)
        setDetail(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selected])

  // 点击空白收起
  const handleBackdrop = (e) => {
    if (e.target === e.currentTarget) {
      setSelected(null)
      setDetail(null)
    }
  }

  return (
    <div className="arcs-root" onClick={handleBackdrop}>
      <SpaceBackdrop />
      <Starfield />

      {/* 顶部标题栏 */}
      <div className="arcs-header">
        <div className="arcs-header-title">星河旅程</div>
        <div className="arcs-header-sub">STORY ARCS · {arcs.length} 卷篇</div>
      </div>

      {loading && (
        <div className="arcs-loading">
          <span className="arcs-loading-dot" />
          <span className="arcs-loading-dot" />
          <span className="arcs-loading-dot" />
          <span className="arcs-loading-txt">加载卷篇…</span>
        </div>
      )}

      {!loading && (
        <div className="arcs-journey">
          {/* 发光主线 */}
          <div className="arcs-spine" />

          {/* 7 个卷篇节点 */}
          {arcs.map((arc, idx) => {
            const color = ARC_COLORS[idx % ARC_COLORS.length]
            const isActive = selected === arc.id
            const isHovered = hovered === arc.id
            const isLeft = idx % 2 === 0
            return (
              <ArcNode
                key={arc.id}
                arc={arc}
                idx={idx}
                color={color}
                isActive={isActive}
                isHovered={isHovered}
                isLeft={isLeft}
                onHover={setHovered}
                onClick={openArc}
              />
            )
          })}
        </div>
      )}

      {/* 详情面板 */}
      {selected && (
        <ArcDetail
          arcId={selected}
          detail={detail}
          loading={detailLoading}
          color={ARC_COLORS[arcs.findIndex(a => a.id === selected) % ARC_COLORS.length]}
          onClose={() => { setSelected(null); setDetail(null) }}
          panelRef={panelRef}
          navigate={navigate}
        />
      )}
    </div>
  )
}

/* ---- 单个卷篇节点 ---- */
function ArcNode({ arc, idx, color, isActive, isHovered, isLeft, onHover, onClick }) {
  const glow = isActive || isHovered
  const chapterSpan = arc.end_chapter - arc.start_chapter + 1

  return (
    <div
      className={`arc-node-wrap ${isLeft ? 'arc-node-left' : 'arc-node-right'} ${isActive ? 'arc-node-active' : ''}`}
      style={{ '--arc-color': color }}
      onMouseEnter={() => onHover(arc.id)}
      onMouseLeave={() => onHover(null)}
      onClick={(e) => { e.stopPropagation(); onClick(arc) }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); e.preventDefault(); onClick(arc) } }}
      onFocus={() => onHover(arc.id)}
      onBlur={() => onHover(null)}
      tabIndex={0}
      role="button"
      aria-label={`查看故事弧 ${arc.title}`}
    >
      {/* 连接线 到主轴 */}
      <div className={`arc-connector ${isLeft ? 'arc-connector-left' : 'arc-connector-right'}`} />

      {/* 星节点圆 */}
      <div className={`arc-star ${glow ? 'arc-star-glow' : ''} ${isActive ? 'arc-star-active' : ''}`}>
        <div className="arc-star-inner" />
        <div className="arc-star-ring" />
        {(isActive || isHovered) && <div className="arc-star-pulse" />}
        <div className="arc-star-index">{idx + 1}</div>
      </div>

      {/* 卡片信息 */}
      <div className={`arc-card ${isActive ? 'arc-card-active' : ''}`}>
        <div className="arc-card-seq">VOL.{String(idx + 1).padStart(2, '0')}</div>
        <div className="arc-card-title">{arc.title}</div>
        <div className="arc-card-chapters">
          <span className="arc-card-ch-label">CH</span>
          <span className="arc-card-ch-range">{arc.start_chapter}–{arc.end_chapter}</span>
          <span className="arc-card-ch-count">· {chapterSpan} 章</span>
        </div>
        {isActive && (
          <div className="arc-card-open-hint">查看详情 ↓</div>
        )}
      </div>
    </div>
  )
}

/* ---- 详情面板 ---- */
function ArcDetail({ arcId, detail, loading, color, onClose, panelRef, navigate }) {
  return (
    <div className="arc-detail-overlay" onClick={onClose}>
      <div
        className="arc-detail-panel"
        ref={panelRef}
        style={{ '--arc-color': color }}
        onClick={e => e.stopPropagation()}
      >
        {/* 顶部装饰条 */}
        <div className="arc-detail-bar" />

        {/* 关闭 */}
        <button className="arc-detail-close" onClick={onClose}>✕</button>

        {loading && (
          <div className="arc-detail-loading">
            <span className="arcs-loading-dot" />
            <span className="arcs-loading-dot" />
            <span className="arcs-loading-dot" />
          </div>
        )}

        {!loading && detail && (
          <>
            {/* 标题区 */}
            <div className="arc-detail-head">
              <div className="arc-detail-title">{detail.title}</div>
              <div className="arc-detail-chapters">
                CH {detail.start} – {detail.end}
                <span className="arc-detail-ch-count"> · {detail.end - detail.start + 1} 章</span>
              </div>
            </div>

            {/* 简介 */}
            <div className="arc-detail-summary">{detail.summary}</div>

            <div className="arc-detail-columns">
              {/* 关键事件列表 */}
              {detail.events && detail.events.length > 0 && (
                <section className="arc-detail-events">
                  <div className="arc-section-label">
                    <span className="arc-section-dot" />
                    关键事件
                    <span className="arc-section-count">{detail.events.length}</span>
                  </div>
                  <div className="arc-events-list">
                    {detail.events.slice(0, 30).map(ev => (
                      <div key={ev.id} className="arc-event-item">
                        <div className="arc-event-header">
                          <span
                            className="arc-event-type"
                            style={{ '--evt-color': evtColor(ev.type) }}
                          >{ev.type}</span>
                          <span className="arc-event-ch">CH·{ev.chapter}</span>
                          <span className="arc-event-title">{ev.title}</span>
                        </div>
                        {ev.summary && (
                          <div className="arc-event-summary">{ev.summary}</div>
                        )}
                      </div>
                    ))}
                    {detail.events.length > 30 && (
                      <div className="arc-events-more">
                        + {detail.events.length - 30} 个事件…
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* 登场人物 */}
              {detail.characters && detail.characters.length > 0 && (
                <section className="arc-detail-chars">
                  <div className="arc-section-label">
                    <span className="arc-section-dot" />
                    登场人物
                    <span className="arc-section-count">{detail.characters.length}</span>
                  </div>
                  <div className="arc-chars-grid">
                    {detail.characters.map(ch => (
                      <div
                        key={ch.id}
                        className="arc-char-tag"
                        style={{ cursor: 'pointer' }}
                        title={`查看 ${ch.name} 的人物档案`}
                        onClick={e => { e.stopPropagation(); navigate(`/codex?entity=${encodeURIComponent(ch.name)}`) }}
                      >
                        <span className="arc-char-name">{ch.name}</span>
                        <span className="arc-char-count">{ch.c}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* 评论区 */}
            <div className="arc-detail-comments">
              <Comments targetType="arc" targetId={arcId} />
            </div>
          </>
        )}
      </div>
    </div>
  )
}
