import axios from 'axios'
import type { ChatMessage, StreamMode } from './types'

interface StreamOptions {
  question: string
  mode: StreamMode
  history: ChatMessage[]
  customUrl?: string
  signal: AbortSignal              // Lets Stop button cancel the request
  onDelta: (chunk: string) => void // Called for every streamed text chunk
}

export async function streamAnswer({
  question,
  mode,
  history,
  customUrl,
  signal,
  onDelta,
}: StreamOptions): Promise<void> {
  const url = mode === 'custom' ? (customUrl ?? '').trim() : '/api/stream'
  if (!url) throw new Error('Please enter a custom streaming endpoint URL.')

  const body =
    mode === 'custom'
      ? { question, history: history.map(({ role, content }) => ({ role, content })) }
      : { question, mode, history: history.map(({ role, content }) => ({ role, content })) }

  // axios >= 1.7 returns a real ReadableStream with adapter: 'fetch'
  const response = await axios.post<ReadableStream<Uint8Array>>(url, body, {
    adapter: 'fetch',
    responseType: 'stream',
    signal,
    headers: { 'Content-Type': 'application/json' },
  })

  const reader = response.data.getReader()
  const decoder = new TextDecoder()
  let buffer = '' // Holds incomplete lines between network chunks

  while (true) {
    const { value, done } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''

    for (const rawLine of lines) {
      const line = rawLine.trim()
      if (!line) continue

      if (line.startsWith('data:')) {
        const data = line.slice(5).trim()
        if (data === '[DONE]') return

        try {
          const parsed = JSON.parse(data)
          if (parsed.error) throw new Error(parsed.error)
          const text = parsed.delta ?? parsed.choices?.[0]?.delta?.content ?? ''
          if (text) onDelta(text)
        } catch (err) {
          if (err instanceof SyntaxError) onDelta(data) // Plain-text SSE fallback
          else throw err
        }
      } else {
        onDelta(rawLine + '\n') // Raw plain-text stream fallback
      }
    }
  }
}