<!-- purpose: Phase-2 社区组件美化设计语言（overnight 多组件一致性基准） -->
创建时间：2026-06-08 21:35:00
更新时间：2026-06-08 21:35:00

# Phase-2 社区组件美化 · 设计语言

用户已显式确认 Phase-1 闭环 → 进 Phase-2。ui-ux-pro-max 决策：**Cyberpunk UI 风格**（与现有主题同源），做**精炼增强**而非替换。用户记忆：**少而精、有机、照真实项目做**。

## 主题 token（来自 frontend/src/styles.css :root，勿改）
- bg `#05060f` / bg-deep `#02030a` / bg-panel `#0a0f1e` / bg-elev `#111a2c`
- cyan `#6ae0ff`（主强调）/ magenta `#e879f9`（次/警示）/ gold `#ffd86b`（治理/admin）
- line `#1c2740` / text `#d6e4ff` / text-dim `#6b80a5`
- mono `Fira Code…`（meta/数字/标签）/ display `Orbitron`（标题）

## 增强原则（少而精）
1. **辉光克制**：仅在主交互/激活态加 neon glow（`box-shadow` / `text-shadow` cyan 微光），非全局发光。
2. **节奏与呼吸**：卡片内 padding 14–18px，区块间距 ≥20px；列表项 gap 8px。统一圆角 8–10px。
3. **微交互**：过渡 150–220ms，`transform`/`opacity`/颜色 only（不动 width/height）。hover 轻抬升(translateY(-1px))或边框点亮，不做位移抖动。
4. **HUD 细节**：分隔线/角标用细 line + mono 小字；关键数字用 display/mono 等宽。
5. **空状态设计化**：虚线边框 + 中性引导文案 + 可点 CTA，不留裸文字。
6. **图标**：优先 SVG（stroke=currentColor, 1.5–2px, viewBox 24）；现有 glyph(✦◈▲↩) 作装饰可留但风格统一，避免 emoji 当功能图标。

## 无障碍 / 健壮性（ui-ux-pro-max checklist）
- `:focus-visible` 可见焦点环（cyan 2px outline/ring），键盘可达。
- `@media (prefers-reduced-motion: reduce)` 关闭非必要动画。
- 文本对比 ≥4.5:1：正文用 `--text`，次要 `--text-dim` 不低于此；暗底慎用纯 dim 做正文。
- 可点元素 `cursor:pointer`；触摸目标 ≥36px。
- 响应式：360 / 768 / 1024 不溢出横向滚动；视图自带滚动容器（height:100%+overflow-y:auto，非 min-height）。

## 组件优先级（overnight 逐个精炼）
1. Community.jsx（/community 门户，最高曝光）
2. Comments.jsx（点赞/排序/楼层，全站多处复用）
3. NotificationBell.jsx（铃铛面板）
4. MyFeedback.jsx（我的足迹统计/列表）
5. CorrectionButton.jsx（纠错弹窗 + 证据字段）
6. Moderation.jsx（审核卡 + 管理员区 + 修订史）
7. Hub 新人引导卡 + 最近讨论流

每个组件改完：`npm run build` 绿；不破坏功能（必要时连带 smoke）。
