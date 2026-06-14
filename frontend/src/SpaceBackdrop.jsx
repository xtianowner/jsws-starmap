import React from 'react'

// 深空星系背景层：screen 混合 + 径向暗角遮罩 + 低透明度，
// 让暗空隐去、星系辉光叠加，融入各版块而不压内容。可调 opacity。
export default function SpaceBackdrop({ opacity = 0.26, position = 'center top' }) {
  return (
    <div
      aria-hidden
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 0,
        pointerEvents: 'none',
        backgroundImage: 'url(/galaxy.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: position,
        opacity,
        mixBlendMode: 'screen',
        filter: 'saturate(1.1) brightness(1.0)',
        maskImage: 'radial-gradient(ellipse 120% 80% at 50% 24%, #000 22%, transparent 78%)',
        WebkitMaskImage: 'radial-gradient(ellipse 120% 80% at 50% 24%, #000 22%, transparent 78%)',
      }}
    />
  )
}
