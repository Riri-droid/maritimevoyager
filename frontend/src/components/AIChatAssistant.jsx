import { useState, useRef, useEffect, useCallback } from 'react'
import axios from 'axios'
import './AIChatAssistant.css'

const API = import.meta.env.VITE_API_URL || 'http://localhost:8001'

const SUGGESTED_QUESTIONS = [
  'Explain the risk score',
  'Why is this route risky?',
  'Which route is safest?',
  'Explain mitigation strategies',
  'How can we reduce risk?',
  'Insurance impact',
]

export default function AIChatAssistant({ voyageContext }) {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: "Welcome aboard! I'm your **VoyageRisk X Maritime Assistant**.\n\nI can help you understand voyage risk analysis, explain risk drivers, suggest mitigation strategies, and recommend safer routing alternatives.\n\nGenerate a voyage analysis above, then ask me anything.",
    },
  ])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const chatEndRef = useRef(null)
  const inputRef = useRef(null)

  const scrollToBottom = useCallback(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  useEffect(() => {
    scrollToBottom()
  }, [messages, scrollToBottom])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  const sendMessage = async (text) => {
    const userMsg = text.trim()
    if (!userMsg) return

    setMessages(prev => [...prev, { role: 'user', text: userMsg }])
    setInput('')
    setLoading(true)

    try {
      const res = await axios.post(`${API}/api/ai-maritime-assistant`, {
        user_message: userMsg,
        voyage_context: voyageContext || null,
      })
      setMessages(prev => [...prev, { role: 'assistant', text: res.data.response }])
    } catch (err) {
      console.error('AI assistant request failed:', err?.response?.data || err?.message || err)
      const detail = err?.response?.data?.detail
      setMessages(prev => [
        ...prev,
        { role: 'assistant', text: detail
            ? `Error: ${detail}`
            : 'Sorry, I could not reach the assistant. Please ensure the backend is running and try again.' },
      ])
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    sendMessage(input)
  }

  const renderMarkdown = (text) => {
    return text
      .replace(/^## (.+)$/gm, '<h3 class="chat-h2">$1</h3>')
      .replace(/^### (.+)$/gm, '<h4 class="chat-h3">$1</h4>')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\|(.+)\|/g, (match) => {
        const cells = match.split('|').filter(Boolean).map(c => c.trim())
        if (cells.every(c => /^[-]+$/.test(c))) return ''
        const tag = cells.some(c => /^[-]+$/.test(c)) ? 'th' : 'td'
        return `<tr>${cells.map(c => `<${tag}>${c}</${tag}>`).join('')}</tr>`
      })
      .replace(/(<tr>.*<\/tr>\s*)+/g, '<table class="chat-table">$&</table>')
      .replace(/  • (.+)/g, '<div class="chat-bullet">$1</div>')
      .replace(/\n/g, '<br/>')
  }

  return (
    <>
      {/* Floating trigger button */}
      <button
        className={`ai-chat-fab ${open ? 'ai-chat-fab--open' : ''}`}
        onClick={() => setOpen(o => !o)}
        aria-label="AI Maritime Assistant"
      >
        {open ? (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        ) : (
          <>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>
              <circle cx="12" cy="10" r="1" fill="currentColor"/>
              <circle cx="8" cy="10" r="1" fill="currentColor"/>
              <circle cx="16" cy="10" r="1" fill="currentColor"/>
            </svg>
            <span className="ai-chat-fab-label">AI Assistant</span>
          </>
        )}
      </button>

      {/* Slide-in panel */}
      <div className={`ai-chat-panel ${open ? 'ai-chat-panel--open' : ''}`}>
        {/* Header */}
        <div className="ai-chat-header">
          <div className="ai-chat-header-left">
            <span className="ai-chat-avatar">🧭</span>
            <div>
              <div className="ai-chat-header-title">Maritime Assistant</div>
              <div className="ai-chat-header-sub">VoyageRisk X Intelligence</div>
            </div>
          </div>
          <button className="ai-chat-close" onClick={() => setOpen(false)} aria-label="Close">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        {/* Context indicator */}
        <div className="ai-chat-context-bar">
          {voyageContext ? (
            <>
              <span className="ctx-dot ctx-dot--active" />
              {voyageContext.origin} → {voyageContext.destination} · Risk {voyageContext.risk_score?.toFixed(1)}
            </>
          ) : (
            <>
              <span className="ctx-dot" />
              No voyage loaded
            </>
          )}
        </div>

        {/* Messages */}
        <div className="ai-chat-messages">
          {messages.map((m, i) => (
            <div key={i} className={`ai-chat-msg ai-chat-msg--${m.role}`}>
              {m.role === 'assistant' && <span className="ai-msg-avatar">🧭</span>}
              <div
                className="ai-msg-bubble"
                dangerouslySetInnerHTML={{ __html: renderMarkdown(m.text) }}
              />
            </div>
          ))}
          {loading && (
            <div className="ai-chat-msg ai-chat-msg--assistant">
              <span className="ai-msg-avatar">🧭</span>
              <div className="ai-msg-bubble ai-msg-typing">
                <span className="typing-dot" /><span className="typing-dot" /><span className="typing-dot" />
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Suggested questions */}
        <div className="ai-chat-suggestions">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              className="ai-suggest-btn"
              onClick={() => sendMessage(q)}
              disabled={loading}
            >
              {q}
            </button>
          ))}
        </div>

        {/* Input */}
        <form className="ai-chat-input-bar" onSubmit={handleSubmit}>
          <input
            ref={inputRef}
            className="ai-chat-input"
            type="text"
            placeholder="Ask about voyage risk..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
          />
          <button className="ai-chat-send" type="submit" disabled={loading || !input.trim()}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>
            </svg>
          </button>
        </form>
      </div>
    </>
  )
}
