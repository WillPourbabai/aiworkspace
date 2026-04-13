import { useEffect, useState } from 'react'
import { getSoul, updateSoul, dryRunAgent, type SoulDetail, type DryRunResult } from '../lib/api'
import { Save, Play, AlertTriangle } from 'lucide-react'

interface Props {
  agent: string
}

export default function SoulEditor({ agent }: Props) {
  const [content, setContent] = useState('')
  const [saved, setSaved] = useState(true)
  const [warnings, setWarnings] = useState<string[]>([])
  const [dryResult, setDryResult] = useState<DryRunResult | null>(null)
  const [running, setRunning] = useState(false)

  useEffect(() => {
    getSoul(agent).then((soul: SoulDetail) => {
      setContent(soul.content)
      setWarnings(soul.warnings)
    })
  }, [agent])

  const handleSave = async () => {
    const result = await updateSoul(agent, content)
    setWarnings(result.warnings)
    setSaved(true)
  }

  const handleDryRun = async () => {
    setRunning(true)
    setDryResult(null)
    const result = await dryRunAgent(agent, content)
    setDryResult(result)
    setRunning(false)
  }

  return (
    <div className="space-y-4">
      <textarea
        value={content}
        onChange={(e) => { setContent(e.target.value); setSaved(false) }}
        className="w-full h-48 px-4 py-3 bg-dark-900 border border-gray-700 rounded-lg font-mono text-sm resize-y"
        placeholder="Define this agent's personality and rules..."
      />

      {warnings.length > 0 && (
        <div className="space-y-1">
          {warnings.map((w, i) => (
            <div key={i} className="flex items-center gap-2 text-yellow-400 text-xs">
              <AlertTriangle className="w-3 h-3" /> {w}
            </div>
          ))}
        </div>
      )}

      <div className="flex gap-2">
        <button
          onClick={handleSave}
          disabled={saved}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm transition-colors
            ${saved ? 'bg-gray-700 text-gray-500' : 'bg-blue-600 hover:bg-blue-700'}`}
        >
          <Save className="w-4 h-4" /> {saved ? 'Saved' : 'Save'}
        </button>
        <button
          onClick={handleDryRun}
          disabled={running}
          className="flex items-center gap-2 px-4 py-2 bg-green-700 hover:bg-green-800 rounded-lg text-sm transition-colors"
        >
          <Play className="w-4 h-4" /> {running ? 'Running...' : 'Test Agent'}
        </button>
      </div>

      {dryResult && (
        <div className="bg-dark-900 border border-gray-800 rounded-lg p-4">
          <div className="text-xs text-gray-500 mb-2">
            Prompt: {dryResult.test_prompt} &middot; {dryResult.chars} chars &middot; exit {dryResult.exit_code}
          </div>
          <pre className="text-sm text-gray-300 whitespace-pre-wrap max-h-48 overflow-auto">
            {dryResult.output || dryResult.error || 'No output'}
          </pre>
        </div>
      )}
    </div>
  )
}
