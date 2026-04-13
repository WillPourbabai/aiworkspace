import { useState } from 'react'
import { getAgentMemory, clearAgentMemory, getMemoryStats, type Memory } from '../lib/api'
import { Search, Trash2 } from 'lucide-react'

interface Props {
  agent: string
}

export default function MemoryViewer({ agent }: Props) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Memory[]>([])
  const [stats, setStats] = useState<{ count: number } | null>(null)
  const [loading, setLoading] = useState(false)

  const handleSearch = async () => {
    if (!query.trim()) return
    setLoading(true)
    const res = await getAgentMemory(agent, query)
    setResults(res)
    setLoading(false)
  }

  const handleClear = async () => {
    if (!confirm(`Clear all memories for ${agent}?`)) return
    await clearAgentMemory(agent)
    setResults([])
    setStats({ count: 0 })
  }

  const loadStats = async () => {
    const s = await getMemoryStats(agent)
    setStats(s)
  }

  useState(() => { loadStats() })

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="flex-1 flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            placeholder="Search memories..."
            className="flex-1 px-3 py-1.5 text-sm bg-dark-900 border border-gray-700 rounded-lg"
          />
          <button
            onClick={handleSearch}
            disabled={loading}
            className="px-3 py-1.5 bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Search className="w-4 h-4" />
          </button>
        </div>
        <button
          onClick={handleClear}
          className="px-3 py-1.5 bg-red-900/50 text-red-400 rounded-lg hover:bg-red-900 transition-colors"
          title="Clear all memories"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      {stats && (
        <div className="text-xs text-gray-500">{stats.count} memories stored</div>
      )}

      <div className="space-y-2 max-h-60 overflow-auto">
        {results.map((m) => (
          <div key={m.id} className="bg-dark-900 border border-gray-800 rounded-lg p-3 text-sm">
            <div className="text-gray-300">{m.content}</div>
            <div className="text-xs text-gray-600 mt-1">{m.id}</div>
          </div>
        ))}
        {results.length === 0 && query && !loading && (
          <div className="text-sm text-gray-500">No memories found.</div>
        )}
      </div>
    </div>
  )
}
