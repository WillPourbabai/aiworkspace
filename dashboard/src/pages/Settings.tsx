import { useState } from 'react'
import { AGENT_NAMES } from '../lib/constants'
import SoulEditor from '../components/SoulEditor'
import MemoryViewer from '../components/MemoryViewer'

export default function SettingsPage() {
  const [selected, setSelected] = useState(AGENT_NAMES[0])
  const [tab, setTab] = useState<'soul' | 'memory'>('soul')

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold">Settings</h2>

      {/* Agent selector */}
      <div className="flex gap-2">
        {AGENT_NAMES.map((name) => (
          <button
            key={name}
            onClick={() => setSelected(name)}
            className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
              selected === name
                ? 'bg-blue-600 text-white'
                : 'bg-dark-800 text-gray-400 hover:text-gray-200'
            }`}
          >
            {name.replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Tab switcher */}
      <div className="flex gap-4 border-b border-gray-800">
        <button
          onClick={() => setTab('soul')}
          className={`pb-2 text-sm border-b-2 transition-colors ${
            tab === 'soul' ? 'border-blue-500 text-blue-400' : 'border-transparent text-gray-500'
          }`}
        >
          SOUL.md Editor
        </button>
        <button
          onClick={() => setTab('memory')}
          className={`pb-2 text-sm border-b-2 transition-colors ${
            tab === 'memory' ? 'border-blue-500 text-blue-400' : 'border-transparent text-gray-500'
          }`}
        >
          Memory
        </button>
      </div>

      {/* Content */}
      {tab === 'soul' ? (
        <SoulEditor key={selected} agent={selected} />
      ) : (
        <MemoryViewer key={selected} agent={selected} />
      )}
    </div>
  )
}
