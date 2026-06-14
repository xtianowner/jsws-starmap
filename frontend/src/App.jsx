import React, { lazy, Suspense } from 'react'
import { Routes, Route, NavLink } from 'react-router-dom'
import AuthBar from './AuthBar.jsx'
import { useAuth } from './AuthContext.jsx'

const Hub        = lazy(() => import('./views/Hub.jsx'))
const StarMap    = lazy(() => import('./views/StarMap.jsx'))
const Codex      = lazy(() => import('./views/Codex.jsx'))
const Timeline   = lazy(() => import('./views/Timeline.jsx'))
const Wiki       = lazy(() => import('./views/Wiki.jsx'))
const Factions   = lazy(() => import('./views/Factions.jsx'))
const Arcs       = lazy(() => import('./views/Arcs.jsx'))
const Search     = lazy(() => import('./views/Search.jsx'))
const Observatory = lazy(() => import('./views/Observatory.jsx'))
const PathFinder = lazy(() => import('./views/PathFinder.jsx'))
const Ask        = lazy(() => import('./views/Ask.jsx'))
const RelationEvo = lazy(() => import('./views/RelationEvo.jsx'))
const Moderation = lazy(() => import('./views/Moderation.jsx'))
const MyFeedback = lazy(() => import('./views/MyFeedback.jsx'))
const Community  = lazy(() => import('./views/Community.jsx'))

// gate: undefined=公开  'user'=登录可见  'mod'=管理员/协管可见
const NAV = [
  { to: '/', label: '世界枢纽', en: 'HUB', end: true },
  { to: '/star', label: '关系星图', en: 'STAR-MAP' },
  { to: '/codex', label: '人物图鉴', en: 'CODEX' },
  { to: '/ask', label: '世界问答', en: 'ASK · RAG' },
  { to: '/relevo', label: '关系演进', en: 'EVOLUTION' },
  { to: '/timeline', label: '编年史', en: 'CHRONICLE' },
  { to: '/arcs', label: '故事线', en: 'ARCS' },
  { to: '/wiki', label: '世界观', en: 'WIKI' },
  { to: '/factions', label: '势力图谱', en: 'FACTIONS' },
  { to: '/search', label: '全局检索', en: 'SEARCH' },
  { to: '/observatory', label: '观测台', en: 'OBSERVATORY' },
  { to: '/path', label: '关系寻径', en: 'PATH' },
  { to: '/community', label: '社区', en: 'COMMUNITY' },
  { to: '/feedback', label: '纠错反馈', en: 'FEEDBACK', gate: 'user' },
  { to: '/moderation', label: '纠错审核', en: 'MODERATION', gate: 'mod' },
]

function canSee(gate, user) {
  if (!gate) return true
  if (gate === 'user') return !!user
  if (gate === 'mod') return !!user && (user.role === 'admin' || user.role === 'mod')
  return true
}

export default function App() {
  const { user } = useAuth()
  const navItems = NAV.filter((n) => canSee(n.gate, user))

  return (
    <div className="shell">
      <a className="skip-link" href="#main-content">跳到主内容</a>
      <nav className="nav">
        <div className="nav-brand">绝世无双<span>赛博世界</span></div>
        <div className="nav-list">
          {navItems.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end}
              className={({ isActive }) => 'nav-item' + (isActive ? ' active' : '')}>
              <span className="nav-label">{n.label}</span>
              <span className="nav-en">{n.en}</span>
            </NavLink>
          ))}
        </div>
        <AuthBar />
        <div className="nav-foot">JSWS · 电子小说世界</div>
      </nav>
      <main className="main" id="main-content" tabIndex={-1}>
        <Suspense fallback={
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#4af', fontFamily: 'monospace', fontSize: '1rem', letterSpacing: '0.15em' }}>
            // 载入中…
          </div>
        }>
          <Routes>
            <Route path="/" element={<Hub />} />
            <Route path="/star" element={<StarMap />} />
            <Route path="/codex" element={<Codex />} />
            <Route path="/timeline" element={<Timeline />} />
            <Route path="/wiki" element={<Wiki />} />
            <Route path="/factions" element={<Factions />} />
            <Route path="/arcs" element={<Arcs />} />
            <Route path="/search" element={<Search />} />
            <Route path="/observatory" element={<Observatory />} />
            <Route path="/path" element={<PathFinder />} />
            <Route path="/ask" element={<Ask />} />
            <Route path="/relevo" element={<RelationEvo />} />
            <Route path="/community" element={<Community />} />
            <Route path="/feedback" element={<MyFeedback />} />
            <Route path="/moderation" element={<Moderation />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  )
}
