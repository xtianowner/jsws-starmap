import React, { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import Graph from '../Graph.jsx'
import Starfield from '../Starfield.jsx'
import Dossier from '../Dossier.jsx'
import ChatTerminal from '../ChatTerminal.jsx'
import { getGraph, getEntity } from '../api.js'
import { REL_LEGEND } from '../colors.js'

export default function StarMap() {
  const navigate = useNavigate()
  const [graph, setGraph] = useState(null)
  const [graphErr, setGraphErr] = useState(null)
  const [importance, setImportance] = useState('major')

  const [selectedId, setSelectedId] = useState(null)
  const [dossier, setDossier] = useState(null)
  const [dossierLoading, setDossierLoading] = useState(false)
  const [dossierErr, setDossierErr] = useState(null)
  const [chatOpen, setChatOpen] = useState(false)

  const graphWrapRef = useRef(null)
  const [size, setSize] = useState({ w: 800, h: 600 })

  useEffect(() => {
    let alive = true
    setGraphErr(null)
    getGraph({ importance, limit: 120 })
      .then((g) => { if (alive) setGraph(g) })
      .catch((e) => { if (alive) setGraphErr(e.message) })
    return () => { alive = false }
  }, [importance])

  useEffect(() => {
    function measure() {
      const el = graphWrapRef.current
      if (el) setSize({ w: el.clientWidth, h: el.clientHeight })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [selectedId])

  const handleSelect = useCallback((id) => {
    setSelectedId(id); setChatOpen(false); setDossier(null); setDossierErr(null); setDossierLoading(true)
    getEntity(id)
      .then((d) => { setDossier(d); setDossierLoading(false) })
      .catch((e) => { setDossierErr(e.message); setDossierLoading(false) })
  }, [])

  const closeDossier = useCallback(() => {
    setSelectedId(null); setDossier(null); setDossierErr(null); setChatOpen(false)
  }, [])

  // 关系点击跳转：id 在当前图中则聚焦节点，否则按【名字】navigate 到 /codex（Codex 按名匹配）
  const handleSelectEntity = useCallback((id, name) => {
    const nodes = graph?.nodes || []
    const node = nodes.find((n) => n.id === id)
    if (node) {
      handleSelect(id)
    } else if (name) {
      navigate(`/codex?entity=${encodeURIComponent(name)}`)
    }
  }, [graph, handleSelect, navigate])

  // Esc：先关 chat，否则关卷宗
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key !== 'Escape') return
      if (chatOpen) {
        setChatOpen(false)
      } else if (selectedId != null) {
        closeDossier()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [chatOpen, selectedId, closeDossier])

  const dossierEntity = dossier?.entity

  const [layout, setLayout] = useState(
    () => new URLSearchParams(window.location.search).get('layout') || 'ellipse')
  const LAYOUTS = [
    { k: 'ellipse', label: '椭圆展开' },
    { k: 'radial', label: '同心层' },
  ]

  // 节点搜索
  const [searchQuery, setSearchQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const searchRef = useRef(null)

  const searchMatches = searchQuery.trim()
    ? (graph?.nodes || []).filter((n) =>
        n.name && n.name.includes(searchQuery.trim())
      )
    : []

  const handleSearchSelect = useCallback((node) => {
    setSearchQuery('')
    setSearchOpen(false)
    handleSelect(node.id)
  }, [handleSelect])

  const handleSearchKeyDown = useCallback((e) => {
    if (e.key === 'Enter') {
      if (searchMatches.length > 0) handleSearchSelect(searchMatches[0])
    } else if (e.key === 'Escape') {
      setSearchQuery(''); setSearchOpen(false)
    }
  }, [searchMatches, handleSearchSelect])

  // 点击外部关闭下拉
  useEffect(() => {
    function handleClickOutside(e) {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  return (
    <div className="starmap-page">
      <div className="graph-wrap" ref={graphWrapRef}>
        <div style={{
          position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none',
          backgroundImage: 'url(/galaxy.jpg)', backgroundSize: 'cover', backgroundPosition: 'center',
          opacity: 0.7, filter: 'saturate(1.2) contrast(1.08) brightness(1.05)',
          mixBlendMode: 'screen',
          maskImage: 'radial-gradient(ellipse 78% 74% at 50% 46%, #000 42%, transparent 88%)',
          WebkitMaskImage: 'radial-gradient(ellipse 78% 74% at 50% 46%, #000 42%, transparent 88%)',
        }} />
        <Starfield />
        <div className="topbar">
          <div className="brand">关系星图<span className="sub"> // STAR-MAP</span></div>
          <div className="controls">
            <div className="seg">
              {LAYOUTS.map((l) => (
                <button key={l.k}
                  className={'seg-btn' + (layout === l.k ? ' active' : '')}
                  onClick={() => setLayout(l.k)}>{l.label}</button>
              ))}
            </div>
            <select value={importance} onChange={(e) => setImportance(e.target.value)}>
              <option value="major">主要</option>
              <option value="minor">次要</option>
              <option value="mentioned">全部</option>
            </select>
            {graph && <span>· {graph.nodes?.length || 0} 星 / {graph.edges?.length || 0} 缘</span>}
            {/* 节点搜索框 */}
            <div ref={searchRef} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
              <input
                type="text"
                className="sm-search-input"
                value={searchQuery}
                placeholder="搜索人物…"
                onChange={(e) => { setSearchQuery(e.target.value); setSearchOpen(true) }}
                onFocus={() => { if (searchQuery.trim()) setSearchOpen(true) }}
                onKeyDown={handleSearchKeyDown}
                style={{
                  background: 'rgba(0,255,255,0.06)',
                  border: '1px solid rgba(0,255,255,0.25)',
                  borderRadius: 4,
                  color: '#a8f0f0',
                  fontSize: 12,
                  padding: '3px 8px',
                  outline: 'none',
                  width: 110,
                  fontFamily: 'inherit',
                  letterSpacing: '0.04em',
                }}
              />
              {searchOpen && searchMatches.length > 0 && (
                <div style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  marginTop: 4,
                  background: 'rgba(8,16,32,0.97)',
                  border: '1px solid rgba(0,255,255,0.22)',
                  borderRadius: 4,
                  minWidth: 140,
                  maxHeight: 200,
                  overflowY: 'auto',
                  zIndex: 9999,
                  boxShadow: '0 4px 20px rgba(0,255,255,0.12)',
                }}>
                  {searchMatches.slice(0, 12).map((node) => (
                    <div
                      key={node.id}
                      onMouseDown={() => handleSearchSelect(node)}
                      style={{
                        padding: '5px 10px',
                        fontSize: 12,
                        color: '#7ee8e8',
                        cursor: 'pointer',
                        letterSpacing: '0.03em',
                        borderBottom: '1px solid rgba(0,255,255,0.07)',
                        transition: 'background 0.1s',
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(0,255,255,0.1)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                    >
                      {node.name}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {graphErr && <div className="center-msg err">星图载入失败：{graphErr}</div>}
        {!graph && !graphErr && <div className="center-msg">// 正在生成关系星图…</div>}

        {graph && (
          <div className="graph-layer">
            <Graph graph={graph} selectedId={selectedId} onSelect={handleSelect} size={size} layout={layout} />
          </div>
        )}

        <div className="legend">
          <div className="legend-title">关系类型</div>
          <div className="legend-grid">
            {REL_LEGEND.map((l) => (
              <div className="row" key={l.label}>
                <span className="bar" style={{ background: l.color, boxShadow: `0 0 6px ${l.color}` }} />
                {l.label}
              </div>
            ))}
          </div>
          <div className="legend-note">● 金=主角 · 大小∝台词数 · 悬停聚焦关系</div>
        </div>
      </div>

      {selectedId != null && (
        <Dossier data={dossier} loading={dossierLoading} error={dossierErr}
          onClose={closeDossier} onTalk={() => setChatOpen(true)}
          onSelectEntity={handleSelectEntity} />
      )}
      {chatOpen && dossierEntity && (
        <ChatTerminal entity={dossierEntity} onClose={() => setChatOpen(false)} />
      )}
    </div>
  )
}
