import { useEffect, useRef, useState } from 'react'
import { connectLogStream } from '../lib/ws'
import type { LogEntry } from '../lib/api'

const levelColors: Record<string, string> = {
  debug: 'text-gray-500',
  info: 'text-blue-400',
  warn: 'text-yellow-400',
  error: 'text-red-400',
}

interface Props {
  taskId: number
  initialLogs?: LogEntry[]
}

export default function LogStream({ taskId, initialLogs = [] }: Props) {
  const [logs, setLogs] = useState<LogEntry[]>(initialLogs)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const disconnect = connectLogStream(taskId, (log) => {
      setLogs((prev) => {
        if (prev.some((l) => l.id === log.id)) return prev
        return [...prev, log]
      })
    })
    return disconnect
  }, [taskId])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [logs])

  return (
    <div className="bg-dark-900 rounded-lg border border-gray-800 p-4 font-mono text-xs h-80 overflow-auto">
      {logs.length === 0 && (
        <div className="text-gray-600">Waiting for output...</div>
      )}
      {logs.map((log) => (
        <div key={log.id} className="flex gap-2 py-0.5">
          <span className="text-gray-600 shrink-0">
            {new Date(log.created_at).toLocaleTimeString()}
          </span>
          <span className={`shrink-0 w-12 ${levelColors[log.level] || 'text-gray-400'}`}>
            [{log.level}]
          </span>
          <span className="text-gray-300 whitespace-pre-wrap break-all">{log.message}</span>
        </div>
      ))}
      <div ref={bottomRef} />
    </div>
  )
}
