// Supported streaming sources in the UI
export type StreamMode = 'mock' | 'llm' | 'custom'

// Single message in the in-memory chat history
export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
}