import type { LogEntry } from './api'

export function connectLogStream(
  taskId: number,
  onMessage: (log: LogEntry) => void,
  onError?: (err: Event) => void,
): () => void {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  const ws = new WebSocket(`${protocol}//${window.location.host}/ws/logs/${taskId}`)

  ws.onmessage = (event) => {
    try {
      const log: LogEntry = JSON.parse(event.data)
      onMessage(log)
    } catch {
      // ignore malformed messages
    }
  }

  ws.onerror = (err) => {
    onError?.(err)
  }

  // Return cleanup function
  return () => {
    if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
      ws.close()
    }
  }
}
