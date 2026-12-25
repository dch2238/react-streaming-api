import { useEffect, useRef, useState } from 'react'
import { streamAnswer } from './streamClient'
import type { ChatMessage, StreamMode } from './types'

export function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [mode, setMode] = useState<StreamMode>('mock')
  const [customUrl, setCustomUrl] = useState('')
  const [isStreaming, setIsStreaming] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const abortRef = useRef<AbortController | null>(null) // Holds active request controller
  const bottomRef = useRef<HTMLDivElement | null>(null) // Auto-scroll anchor

  // Scroll to bottom whenever a new message/chunk renders
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Abort any in-flight stream on unmount
  useEffect(() => () => abortRef.current?.abort(), [])

  function handleStop() {
    abortRef.current?.abort()
    abortRef.current = null
    setIsStreaming(false)
  }

  function handleClear() {
    handleStop()
    setMessages([])
    setError(null)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const question = input.trim()
    if (!question || isStreaming) return

    setError(null)
    setInput('')

    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: 'user', content: question }
    const assistantId = crypto.randomUUID()
    const history = messages

    setMessages((prev) => [...prev, userMsg, { id: assistantId, role: 'assistant', content: '' }])
    setIsStreaming(true)

    const controller = new AbortController()
    abortRef.current = controller

    try {
      await streamAnswer({
        question,
        mode,
        history,
        customUrl,
        signal: controller.signal,
        onDelta: (chunk) => {
          // Functional update prevents stale state during rapid chunks
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + chunk } : m)),
          )
        },
      })
    } catch (err) {
      const isAbort =
        controller.signal.aborted ||
        (err instanceof Error && (err.name === 'CanceledError' || err.name === 'AbortError'))
      if (!isAbort) setError(err instanceof Error ? err.message : 'Streaming failed.')
    } finally {
      abortRef.current = null
      setIsStreaming(false)
    }
  }

  return (
    <div className="app">
      <header className="header">
        <h1>Streaming Chat</h1>
        <div className="controls">
          <select value={mode} onChange={(e) => setMode(e.target.value as StreamMode)} disabled={isStreaming}>
            <option value="mock">Mock (No LLM)</option>
            <option value="llm">Local / Cloud LLM</option>
            <option value="custom">Custom URL</option>
          </select>
          <button type="button" onClick={handleClear}>Clear</button>
        </div>
      </header>

      {mode === 'custom' && (
        <input
          type="url"
          placeholder="https://your-endpoint/stream"
          value={customUrl}
          onChange={(e) => setCustomUrl(e.target.value)}
          disabled={isStreaming}
        />
      )}

      <main className="chat-container">
        {messages.map((m) => (
          <div key={m.id} className={`message ${m.role}`}>
            <div className="role">{m.role === 'user' ? 'You' : 'Assistant'}</div>
            <div className="bubble">{m.content}</div>
          </div>
        ))}
        <div ref={bottomRef} />
      </main>

      {error && <div className="error-banner">{error}</div>}

      <form className="composer" onSubmit={handleSubmit}>
        <textarea
          rows={2}
          placeholder="Ask a question... (Enter to send, Shift+Enter for newline)"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void handleSubmit(e)
            }
          }}
        />
        {isStreaming ? (
          <button type="button" className="btn-stop" onClick={handleStop}>Stop</button>
        ) : (
          <button type="submit" className="btn-send" disabled={!input.trim()}>Send</button>
        )}
      </form>
    </div>
  )
}

export default App