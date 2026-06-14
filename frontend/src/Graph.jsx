import React, { useMemo, useRef, useCallback, useEffect, useState } from 'react'
import ForceGraph2D from 'react-force-graph-2d'
import { forceCollide, forceX, forceY, forceRadial } from 'd3-force'
import { nodeColor, nodeRadius, nodeGlow, isBrightStar, hexA, coreColor, relColor } from './colors.js'

function toGraphData(graph) {
  if (!graph) return { nodes: [], links: [] }
  const nodes = (graph.nodes || []).map((n) => ({ ...n }))
  const present = new Set(nodes.map((n) => n.id))
  const links = (graph.edges || [])
    .filter((e) => present.has(e.src) && present.has(e.dst))
    .map((e) => ({ source: e.src, target: e.dst, type: e.type, weight: e.weight, desc: e.desc }))
  return { nodes, links }
}

const lid = (v) => (typeof v === 'object' && v ? v.id : v)

function drawSpikes(ctx, x, y, len, color, alpha, diagonal) {
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.lineWidth = 0.7
  const grad = (x2, y2) => {
    const g = ctx.createLinearGradient(x, y, x2, y2)
    g.addColorStop(0, hexA(color, alpha)); g.addColorStop(1, hexA(color, 0))
    return g
  }
  const ray = (dx, dy, L) => {
    ctx.strokeStyle = grad(x + dx * L, y + dy * L)
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx * L, y + dy * L); ctx.stroke()
    ctx.strokeStyle = grad(x - dx * L, y - dy * L)
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - dx * L, y - dy * L); ctx.stroke()
  }
  ray(1, 0, len); ray(0, 1, len)
  if (diagonal) { const d = len * 0.55; ray(0.707, 0.707, d); ray(0.707, -0.707, d) }
  ctx.restore()
}

export default function Graph({ graph, selectedId, onSelect, size, layout = 'galaxy' }) {
  const fgRef = useRef()
  const [hoverId, setHoverId] = useState(null)
  const data = useMemo(() => toGraphData(graph), [graph])

  const maxWeight = useMemo(() => {
    let m = 1
    for (const l of data.links) m = Math.max(m, l.weight || 1)
    return m
  }, [data])

  // 主角(中心枢纽)id —— 用于削弱其引力，化解"一人放射"团块
  const hubId = useMemo(
    () => data.nodes.find((n) => n.importance === 'protagonist')?.id ?? null, [data])

  // 每个节点的"主导关系类型"(最强入射边的类型) → 用于分带聚类
  // 同心层：每个重要度一个圆环，环内按出场度排序后均匀分布角度 → 对称清晰、不偏侧的同心圆环
  const { radialPos } = useMemo(() => {
    const ringR = { protagonist: 0, major: 360, minor: 720 }
    const byRing = { protagonist: [], major: [], minor: [] }
    const sorted = [...data.nodes].sort((a, b) => (b.speak_count || 0) - (a.speak_count || 0))
    for (const n of sorted) {
      const r = n.importance === 'protagonist' ? 'protagonist'
        : n.importance === 'major' ? 'major' : 'minor'
      byRing[r].push(n)
    }
    const radialPos = new Map()
    for (const r of ['protagonist', 'major', 'minor']) {
      const arr = byRing[r], R = ringR[r]
      arr.forEach((n, i) => {
        // 均匀角度 + 黄金角偏移，避免与内环对齐
        const a = (i / Math.max(1, arr.length)) * Math.PI * 2 + (r === 'minor' ? 0.4 : 0)
        radialPos.set(n.id, { x: Math.cos(a) * R, y: Math.sin(a) * R })
      })
    }
    return { radialPos }
  }, [data])

  // 邻接：节点 → 邻居集合
  const nbr = useMemo(() => {
    const m = new Map()
    for (const n of data.nodes) m.set(n.id, new Set())
    for (const l of data.links) {
      const s = lid(l.source), t = lid(l.target)
      m.get(s)?.add(t); m.get(t)?.add(s)
    }
    return m
  }, [data])

  // 焦点：悬停优先，否则选中
  const focusId = hoverId != null ? hoverId : selectedId
  const focusSet = useMemo(() => {
    if (focusId == null) return null
    const s = new Set([focusId])
    nbr.get(focusId)?.forEach((id) => s.add(id))
    return s
  }, [focusId, nbr])

  useEffect(() => {
    let tries = 0, raf = 0, timer = 0, alive = true
    const apply = () => {
      if (!alive) return
      const fg = fgRef.current
      const charge = fg && fg.d3Force && fg.d3Force('charge')
      if (!fg || !charge) { if (tries++ < 40) raf = requestAnimationFrame(apply); return }
      try {
        fg.d3Force('collide', forceCollide().radius((n) => nodeRadius(n) + 24).strength(1).iterations(4))
        const center = fg.d3Force('center'); if (center) center.strength(0)
        // 主角(枢纽)钉在坐标原点(0,0) → 布局以主角为中心展开，初始视图居中不偏移
        data.nodes.forEach((n) => {
          if (n.id === hubId) { n.fx = 0; n.fy = 0 } else { n.fx = null; n.fy = null }
        })
        const link = fg.d3Force('link')
        // 关键去拥挤：主角(枢纽)入射边的牵引力大幅削弱，避免一人把全网拽成团块
        const linkStrength = (l) =>
          (lid(l.source) === hubId || lid(l.target) === hubId) ? 0.018 : 0.22
        const isRadial = layout === 'radial'

        if (layout === 'ellipse') {
          // 椭圆展开：强斥力有机散布 + 纵向约束≫横向(forceY≫forceX) → 宽椭圆云，充分散开、非直线、好定位
          charge.strength((n) => -(380 + nodeRadius(n) * 42)).distanceMax(1100)
          if (link) link.distance((l) => 55 + (1 - (l.weight || 1) / maxWeight) * 85).strength(linkStrength)
          fg.d3Force('x', forceX(0).strength(0.008))
          fg.d3Force('y', forceY(0).strength(0.072))
          fg.d3Force('radial', forceRadial(0, 0, 0).strength(0))
        } else {
          // 同心层：强 forceX/Y 把节点拉到「均匀角度的环位」→ 对称清晰、不偏侧的同心圆环
          charge.strength(-55).distanceMax(220)
          if (link) link.distance(100)
            .strength((l) => (lid(l.source) === hubId || lid(l.target) === hubId) ? 0.004 : 0.02)
          fg.d3Force('radial', forceRadial(0, 0, 0).strength(0))
          fg.d3Force('x', forceX((n) => radialPos.get(n.id)?.x || 0).strength(0.6))
          fg.d3Force('y', forceY((n) => radialPos.get(n.id)?.y || 0).strength(0.6))
        }
        fg.d3ReheatSimulation()
        timer = setTimeout(() => {
          if (!alive) return
          try {
            fg.zoomToFit(600, isRadial ? 70 : 50)
            // 以钉在原点的主角为视图中心，消除离群节点把 bbox 拉偏导致的偏移
            setTimeout(() => { if (alive) { try { fg.centerAt(0, 0, 500) } catch (e) {} } }, 680)
          } catch (e) {}
        }, 1300)
      } catch (e) { /* 未就绪 */ }
    }
    apply()
    return () => { alive = false; cancelAnimationFrame(raf); clearTimeout(timer) }
  }, [data, maxWeight, layout, hubId, radialPos])

  const paintNode = useCallback(
    (node, ctx, globalScale) => {
      if (!Number.isFinite(node.x) || !Number.isFinite(node.y)) return
      const focused = focusSet != null
      const inFocus = !focused || focusSet.has(node.id)
      const dim = focused && !inFocus
      const isFocus = node.id === focusId
      const r = nodeRadius(node)
      const color = nodeColor(node)
      const glow = nodeGlow(node) * (dim ? 0.3 : isFocus ? 1.5 : inFocus && focused ? 1.2 : 1)
      const sel = node.id === selectedId
      const proto = node.importance === 'protagonist'
      ctx.globalAlpha = dim ? 0.18 : 1

      const halo = ctx.createRadialGradient(node.x, node.y, 0, node.x, node.y, r * 3.6)
      halo.addColorStop(0, hexA(color, 0.34 * glow))
      halo.addColorStop(0.4, hexA(color, 0.12 * glow))
      halo.addColorStop(1, hexA(color, 0))
      ctx.beginPath(); ctx.arc(node.x, node.y, r * 3.6, 0, Math.PI * 2)
      ctx.fillStyle = halo; ctx.fill()

      if (!dim && (sel || isFocus || isBrightStar(node))) {
        drawSpikes(ctx, node.x, node.y, r * (proto ? 5.5 : 4),
          isFocus || sel ? '#eaf2ff' : color, isFocus ? 0.6 : 0.34, proto || sel || isFocus)
      }

      ctx.save()
      ctx.shadowColor = color
      ctx.shadowBlur = (sel || isFocus ? 16 : 8) * glow
      ctx.beginPath(); ctx.arc(node.x, node.y, r, 0, Math.PI * 2)
      const core = ctx.createRadialGradient(node.x, node.y, 0, node.x, node.y, r)
      core.addColorStop(0, coreColor(node))
      core.addColorStop(0.55, hexA(color, 0.92)); core.addColorStop(1, hexA(color, 0.8))
      ctx.fillStyle = core; ctx.fill()
      ctx.restore()

      if (sel || isFocus || proto) {
        ctx.beginPath(); ctx.arc(node.x, node.y, r + (sel || isFocus ? 4 : 3), 0, Math.PI * 2)
        ctx.strokeStyle = sel || isFocus ? 'rgba(255,255,255,0.92)' : hexA(color, 0.5)
        ctx.lineWidth = 1.2 / globalScale; ctx.stroke()
      }

      // 标签：焦点圈内 / 主角主要 / 放大 时显示
      if (!dim && (inFocus && focused || isFocus || proto || node.importance === 'major' || globalScale > 1.5)) {
        const fs = Math.max(9, 12 / globalScale)
        ctx.font = `${fs}px 'Fira Code','SF Mono',monospace`
        ctx.textAlign = 'center'; ctx.textBaseline = 'top'
        ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 4
        ctx.fillStyle = isFocus || sel ? '#ffffff' : proto ? '#ffe9a8' : 'rgba(214,228,255,0.92)'
        ctx.fillText(node.name || '', node.x, node.y + r + 3)
        ctx.shadowBlur = 0
      }
      ctx.globalAlpha = 1
    },
    [selectedId, focusSet, focusId]
  )

  const paintPointer = useCallback((node, color, ctx) => {
    ctx.beginPath(); ctx.arc(node.x, node.y, nodeRadius(node) + 6, 0, Math.PI * 2)
    ctx.fillStyle = color; ctx.fill()
  }, [])

  // 星座连线：按关系类型上色；聚焦时入射边高亮、其余淡出
  const paintLink = useCallback(
    (link, ctx) => {
      const s = link.source, t = link.target
      if (!s || !t || !Number.isFinite(s.x) || !Number.isFinite(t.x)) return
      const focused = focusSet != null
      const incident = focused && (lid(s) === focusId || lid(t) === focusId)
      const dim = focused && !incident
      const norm = (link.weight || 1) / maxWeight
      const col = relColor(link.type)
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      const g = ctx.createLinearGradient(s.x, s.y, t.x, t.y)
      const a = dim ? 0.05 : incident ? 0.9 : 0.22 + norm * 0.42
      g.addColorStop(0, hexA(col, a * 0.55))
      g.addColorStop(0.5, hexA(col, a))
      g.addColorStop(1, hexA(col, a * 0.55))
      ctx.strokeStyle = g
      ctx.lineWidth = (incident ? 1.6 : 0.7) + norm * (incident ? 3.2 : 2.2)
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(t.x, t.y); ctx.stroke()
      ctx.restore()
    },
    [maxWeight, focusSet, focusId]
  )

  return (
    <ForceGraph2D
      ref={fgRef}
      graphData={data}
      width={size?.w}
      height={size?.h}
      backgroundColor="rgba(0,0,0,0)"
      nodeId="id"
      nodeLabel={(n) => `${n.name} · ${n.type} · 台词${n.speak_count || 0}`}
      nodeCanvasObject={paintNode}
      nodeCanvasObjectMode={() => 'replace'}
      nodePointerAreaPaint={paintPointer}
      linkCanvasObject={paintLink}
      linkCanvasObjectMode={() => 'replace'}
      linkDirectionalParticles={(l) => {
        const incident = focusSet != null && (lid(l.source) === focusId || lid(l.target) === focusId)
        return incident ? 4 : l.weight >= maxWeight * 0.55 ? 2 : 0
      }}
      linkDirectionalParticleWidth={2}
      linkDirectionalParticleSpeed={0.005}
      linkDirectionalParticleColor={(l) => relColor(l.type)}
      linkLabel={(l) => `${l.type}${l.desc ? ' · ' + l.desc : ''} (w=${l.weight})`}
      onNodeHover={(node) => setHoverId(node ? node.id : null)}
      onNodeClick={(node) => onSelect && onSelect(node.id)}
      warmupTicks={100}
      cooldownTicks={220}
      d3VelocityDecay={0.3}
    />
  )
}
