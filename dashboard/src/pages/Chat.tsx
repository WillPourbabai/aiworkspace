import { useState, useRef, useEffect } from 'react'
import { sendChat, type ChatResponse } from '../lib/api'
import { Send } from 'lucide-react'

interface Message {
  role: 'user' | 'system'
  text: string
}

interface Props {
  projectId: number | null
}

export default function ChatPage({ projectId }: Props) {
  const [messages, setMessages] = useState<Message[]>([
    { role: 'system', text: 'AI Workstation ready. Send a message or use slash commands (/research, /code, /project, /write, /status, /stop).' },
  ])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleSend = async () => {
    const text = input.trim()
    if (!text || sending) return

    setMessages((prev) => [...prev, { role: 'user', text }])
    setInput('')
    setSending(true)

    try {
      const result: ChatResponse = await sendChat(text, projectId ?? undefined)

      if (result.error) {
        setMessages((prev) => [...prev, { role: 'system', text: `Error: ${result.error}` }])
      } else if (result.message) {
        const msg = result.message
        setMessages((prev) => [...prev, { role: 'system', text: msg }])
      } else if (result.tasks) {
        const lines = result.tasks.map(
          (t) => `Task #${t.id} → ${t.agent} (${t.status})`
        )
        setMessages((prev) => [
          ...prev,
          { role: 'system', text: `Dispatched:\n${lines.join('\n')}\n\nCheck the Tasks page for progress.` },
        ])
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'system', text: `Failed to send: ${err}` },
      ])
    }

    setSending(false)
  }

  return (
    <div className="h-full flex flex-col">
      <h2 className="text-xl font-semibold mb-4">Chat</h2>

      <div className="flex-1 overflow-auto space-y-3 mb-4">
        {messages.map((msg, i) => (
          <div
            key={i}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-xl px-4 py-2 rounded-xl text-sm whitespace-pre-wrap ${
                msg.role === 'user'
                  ? 'bg-blue-600 text-white'
                  : 'bg-dark-800 border border-gray-800 text-gray-300'
              }`}
            >
              {msg.text}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <div className="flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
          placeholder="Type a message or slash command..."
          className="flex-1 px-4 py-3 bg-dark-800 border border-gray-700 rounded-xl text-sm focus:outline-none focus:border-blue-500"
          disabled={sending}
        />
        <button
          onClick={handleSend}
          disabled={sending || !input.trim()}
          className="px-4 py-3 bg-blue-600 rounded-xl hover:bg-blue-700 transition-colors disabled:opacity-50"
        >
          <Send className="w-5 h-5" />
        </button>
      </div>
    </div>
  )
}
