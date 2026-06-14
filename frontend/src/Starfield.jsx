import React, { useRef, useEffect } from 'react'

// 背景闪烁星空 + 星云团。独立 canvas + requestAnimationFrame，
// 不受力导向图渲染冻结影响；尊重 prefers-reduced-motion。

const STAR_COUNT = 170
// 星云团：极淡的深空尘埃辉光（收敛、沉稳）
const NEBULAE = [
  { x: 0.28, y: 0.32, r: 0.44, color: '90,140,200', a: 0.030 }, // 黯蓝
  { x: 0.74, y: 0.70, r: 0.46, color: '128,110,180', a: 0.028 },// 黯紫
  { x: 0.58, y: 0.16, r: 0.30, color: '150,110,130', a: 0.018 },// 黯玫
]

export default function Starfield() {
  const canvasRef = useRef(null)
  const starsRef = useRef([])
  const rafRef = useRef(0)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 2)

    function resize() {
      const p = canvas.parentElement
      W = p.clientWidth; H = p.clientHeight
      canvas.width = W * dpr; canvas.height = H * dpr
      canvas.style.width = W + 'px'; canvas.style.height = H + 'px'
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    function seed() {
      starsRef.current = Array.from({ length: STAR_COUNT }, () => {
        const depth = Math.random()                // 0 远 → 1 近
        return {
          x: Math.random(), y: Math.random(),
          r: 0.3 + depth * 1.3,
          base: 0.12 + Math.random() * 0.32,       // 更暗
          amp: 0.10 + Math.random() * 0.26,        // 闪烁更柔
          phase: Math.random() * Math.PI * 2,
          speed: 0.0005 + Math.random() * 0.0013,  // 更慢更沉
          hue: Math.random() < 0.16 ? '150,195,235' : '200,214,238', // 冷白
        }
      })
    }

    function drawNebulae() {
      for (const n of NEBULAE) {
        const g = ctx.createRadialGradient(
          n.x * W, n.y * H, 0, n.x * W, n.y * H, n.r * Math.max(W, H))
        g.addColorStop(0, `rgba(${n.color},${n.a})`)
        g.addColorStop(1, `rgba(${n.color},0)`)
        ctx.fillStyle = g
        ctx.fillRect(0, 0, W, H)
      }
    }

    function frame(t) {
      ctx.clearRect(0, 0, W, H)
      drawNebulae()
      for (const s of starsRef.current) {
        const tw = reduce ? s.base : s.base + Math.sin(t * s.speed + s.phase) * s.amp
        const a = Math.max(0, Math.min(1, tw))
        ctx.beginPath()
        ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(${s.hue},${a})`
        // 亮星带微辉光
        if (s.r > 1.15) { ctx.shadowColor = `rgba(${s.hue},0.7)`; ctx.shadowBlur = 2.5 }
        else ctx.shadowBlur = 0
        ctx.fill()
      }
      ctx.shadowBlur = 0
      if (!reduce) rafRef.current = requestAnimationFrame(frame)
    }

    resize(); seed()
    if (reduce) frame(0)
    else rafRef.current = requestAnimationFrame(frame)

    const ro = new ResizeObserver(() => { resize() })
    ro.observe(canvas.parentElement)
    return () => { cancelAnimationFrame(rafRef.current); ro.disconnect() }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      style={{ position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none' }}
    />
  )
}
