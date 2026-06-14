import React, { useState } from 'react'
import { relColor, hexA } from './colors.js'
import CorrectionButton from './CorrectionButton.jsx'

function Relation({ rel, onSelectEntity }) {
  const [open, setOpen] = useState(false)
  const evi = rel.evidence || []
  const facets = (rel.types || []).filter((t) => t.type !== rel.type).slice(0, 5)
  return (
    <div className="rel">
      <div
        className="rel-head"
        onClick={() => setOpen((o) => !o)}
        onKeyDown={evi.length ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen((o) => !o) } } : undefined}
        tabIndex={evi.length ? 0 : undefined}
        role={evi.length ? 'button' : undefined}
        aria-expanded={evi.length ? open : undefined}
      >
        <span className="arrow">{evi.length ? (open ? '▾' : '▸') : '·'}</span>
        <span
          className="dst"
          style={onSelectEntity ? { cursor: 'pointer', textDecoration: 'underline dotted' } : undefined}
          onClick={onSelectEntity ? (e) => { e.stopPropagation(); onSelectEntity(rel.dst_id, rel.dst_name) } : undefined}
          onKeyDown={onSelectEntity ? (e) => { if (e.key === 'Enter') { e.stopPropagation(); e.preventDefault(); onSelectEntity(rel.dst_id, rel.dst_name) } } : undefined}
          tabIndex={onSelectEntity ? 0 : undefined}
          role={onSelectEntity ? 'link' : undefined}
        >{rel.dst_name}</span>
        <span className="rtype" style={{ color: relColor(rel.type), borderColor: hexA(relColor(rel.type), 0.4) }}>{rel.type}</span>
        {facets.map((t, i) => (
          <span key={i} className="rtype facet" style={{ color: hexA(relColor(t.type), 0.85), borderColor: hexA(relColor(t.type), 0.25) }}>{t.type}</span>
        ))}
        <span className="w">w{rel.weight}{evi.length ? ` · ${evi.length}证` : ''}</span>
      </div>
      {open && evi.length > 0 && (
        <div className="rel-evi">
          {evi.map((ev, i) => (
            <div className="evi-item" key={i}>
              <span className="ch">第{ev.chapter}章</span>
              {ev.snippet}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default function Dossier({ data, loading, error, onClose, onTalk, onSelectEntity }) {
  if (loading) {
    return (
      <aside className="dossier">
        <div className="dossier-head">
          <div className="meta">// 读取卷宗中…</div>
        </div>
      </aside>
    )
  }
  if (error) {
    return (
      <aside className="dossier">
        <div className="dossier-head">
          <span className="name" style={{ color: 'var(--magenta)' }}>载入失败</span>
          <button className="dossier-close" onClick={onClose}>✕</button>
          <div className="meta">{error}</div>
        </div>
      </aside>
    )
  }
  if (!data) return null

  const e = data.entity || {}
  const aliases = data.aliases || []
  const relations = data.relations || []
  const events = data.events || []
  const dialogues = data.dialogues || []
  const profile = data.profile || null
  const passages = data.passages || []

  return (
    <aside className="dossier">
      <div className="dossier-head">
        <div style={{ display: 'flex', alignItems: 'flex-start' }}>
          <div>
            <div className="name">{e.name}</div>
            <div className="meta">
              {e.type} · {e.importance} · 台词{e.speak_count || 0} · 提及{e.mention_count || 0}
              {e.faction && <> · <span style={{ color: 'var(--gold)' }}>{e.faction}</span></>}
            </div>
          </div>
          <button className="dossier-close" onClick={onClose}>✕</button>
        </div>
      </div>

      <div className="dossier-body">
        <button className="talk-btn" onClick={onTalk}>▸ 与 {e.name} 对话</button>

        <div className="section">
          <h3>简介</h3>
          {e.summary ? (
            <div className="summary">{e.summary}</div>
          ) : (
            <div className="empty">暂无简介</div>
          )}
        </div>

        {profile && (
          <div className="section">
            <h3>画像</h3>
            <div className="summary">
              {profile.personality && <p style={{ margin: '0 0 6px' }}>{profile.personality}</p>}
              {profile.personality && e.id != null && (
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 6 }}>
                  <CorrectionButton
                    targetType="profile"
                    field="personality"
                    targetId={e.id}
                    currentValue={profile.personality}
                  />
                </div>
              )}
              {Array.isArray(profile.traits) && profile.traits.length > 0 && (
                <div className="chips" style={{ marginBottom: 6 }}>
                  {profile.traits.map((t, i) => (
                    <span className="chip mag" key={i}>{t}</span>
                  ))}
                </div>
              )}
              {profile.speech_style && <p style={{ margin: '0 0 6px' }}><b>口吻：</b>{profile.speech_style}</p>}
              {profile.motivations && <p style={{ margin: '0 0 6px' }}><b>动机：</b>{profile.motivations}</p>}
              {profile.arc_summary && <p style={{ margin: 0 }}><b>弧光：</b>{profile.arc_summary}</p>}
            </div>
          </div>
        )}

        <div className="section">
          <h3>别名</h3>
          {aliases.length ? (
            <div className="chips">
              {aliases.map((a, i) => (
                <span className="chip" key={i}>{a}</span>
              ))}
            </div>
          ) : (
            <div className="empty">无</div>
          )}
        </div>

        <div className="section">
          <h3>关系 ({relations.length})</h3>
          {relations.length ? (
            relations.map((r, i) => <Relation rel={r} key={`${r.dst_id}-${i}`} onSelectEntity={onSelectEntity} />)
          ) : (
            <div className="empty">无记录关系</div>
          )}
        </div>

        <div className="section">
          <h3>参与事件 ({events.length})</h3>
          {events.length ? (
            events.map((ev) => (
              <div className="event" key={ev.id}>
                <div className="title">{ev.title}</div>
                <div className="esub">第{ev.chapter}章{ev.type ? ` · ${ev.type}` : ''}</div>
                {ev.summary && <div className="esum">{ev.summary}</div>}
              </div>
            ))
          ) : (
            <div className="empty">无</div>
          )}
        </div>

        <div className="section">
          <h3>台词 ({dialogues.length})</h3>
          {dialogues.length ? (
            dialogues.map((d, i) => (
              <div className="line" key={i}>
                <span className="ch">第{d.chapter}章</span>
                {d.line}
              </div>
            ))
          ) : (
            <div className="empty">无台词</div>
          )}
        </div>

        {passages.length > 0 && (
          <div className="section">
            <h3>相关原文 · 语义</h3>
            {passages.map((p, i) => (
              <div className="line" key={i} style={{ borderLeftColor: 'var(--magenta)' }}>
                <span className="ch">第{p.chapter}章 · {(p.score * 100).toFixed(0)}%</span>
                {p.text}
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  )
}
