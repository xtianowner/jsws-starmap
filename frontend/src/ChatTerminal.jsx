import React, { useState, useRef, useEffect } from 'react'
import { postChat } from './api.js'

export default function ChatTerminal({ entity, onClose }) {
  const [messages, setMessages] = useState([]) // {role, content}
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const bodyRef = useRef()
  const inputRef = useRef()

  useEffect(() => {
    if (inputRef.current) inputRef.current.focus()
  }, [])

  // Esc 关闭对话
  useEffect(() => {
    const onEsc = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onEsc)
    return () => window.removeEventListener('keydown', onEsc)
  }, [onClose])

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight
  }, [messages, busy])

  async function send() {
    const text = input.trim()
    if (!text || busy) return
    const history = messages.map((m) => ({ role: m.role, content: m.content }))
    const next = [...messages, { role: 'user', content: text }]
    setMessages(next)
    setInput('')
    setBusy(true)
    try {
      const { reply } = await postChat(entity.id, text, history)
      setMessages((cur) => [...cur, { role: 'assistant', content: reply || '……' }])
    } catch (e) {
      setMessages((cur) => [
        ...cur,
        { role: 'assistant', content: `[连接中断] ${e.message}` },
      ])
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.focus()
    }
  }

  function onKey(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send()
    }
  }

  return (
    <div className="term-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="terminal">
        <div className="term-head">
          <span className="term-dot r" />
          <span className="term-dot y" />
          <span className="term-dot g" />
          <span className="title">ssh://{entity.name}@jsws — 与TA对话</span>
          <button className="x" onClick={onClose}>✕</button>
        </div>
        <div className="term-body" ref={bodyRef}>
          <div className="msg assistant">
            <div className="who">{entity.name}</div>
            <div className="txt">连接已建立。我是{entity.name}，想问什么？</div>
          </div>
          {messages.map((m, i) => (
            <div className={`msg ${m.role}`} key={i}>
              <div className="who">{m.role === 'user' ? '你' : entity.name}</div>
              <div className="txt">{m.content}</div>
            </div>
          ))}
          {busy && (
            <div className="msg assistant typing">
              <div className="who">{entity.name}</div>
              <div className="txt">▍正在输入…</div>
            </div>
          )}
        </div>
        <div className="term-input">
          <span className="prompt">›</span>
          <input
            ref={inputRef}
            value={input}
            placeholder="输入消息，回车发送"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKey}
            disabled={busy}
          />
          <button onClick={send} disabled={busy || !input.trim()}>发送</button>
        </div>
      </div>
    </div>
  )
}
