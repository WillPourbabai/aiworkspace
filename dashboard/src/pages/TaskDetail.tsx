import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getTask, cancelTask, type TaskDetail as TaskDetailType } from '../lib/api'
import LogStream from '../components/LogStream'
import { ArrowLeft, XCircle } from 'lucide-react'

export default function TaskDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [task, setTask] = useState<TaskDetailType | null>(null)

  useEffect(() => {
    if (!id) return
    const load = () => getTask(Number(id)).then(setTask).catch(() => {})
    load()
    const interval = setInterval(load, 5000)
    return () => clearInterval(interval)
  }, [id])

  if (!task) {
    return <div className="text-gray-500">Loading...</div>
  }

  const canCancel = ['pending', 'queued', 'running'].includes(task.status)

  const handleCancel = async () => {
    await cancelTask(task.id)
    const updated = await getTask(task.id)
    setTask(updated)
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <button onClick={() => navigate(-1)} className="text-gray-400 hover:text-gray-200">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-xl font-semibold">Task #{task.id}</h2>
        <span className={`px-2 py-0.5 rounded text-xs font-medium ${
          task.status === 'completed' ? 'bg-green-900/50 text-green-400' :
          task.status === 'running' ? 'bg-blue-900/50 text-blue-400' :
          task.status === 'failed' ? 'bg-red-900/50 text-red-400' :
          'bg-gray-800 text-gray-400'
        }`}>
          {task.status}
        </span>
        {canCancel && (
          <button
            onClick={handleCancel}
            className="ml-auto flex items-center gap-1 px-3 py-1 bg-red-900/50 text-red-400 rounded-lg hover:bg-red-900 text-sm"
          >
            <XCircle className="w-4 h-4" /> Cancel
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="bg-dark-800 border border-gray-800 rounded-lg p-4">
          <div className="text-xs text-gray-500 mb-1">Agent</div>
          <div className="text-sm">{task.agent.replace('_', ' ')}</div>
        </div>
        <div className="bg-dark-800 border border-gray-800 rounded-lg p-4">
          <div className="text-xs text-gray-500 mb-1">Source</div>
          <div className="text-sm">{task.source}</div>
        </div>
      </div>

      <div className="bg-dark-800 border border-gray-800 rounded-lg p-4">
        <div className="text-xs text-gray-500 mb-2">Input</div>
        <div className="text-sm text-gray-300 whitespace-pre-wrap">{task.input}</div>
      </div>

      {task.output && (
        <div className="bg-dark-800 border border-gray-800 rounded-lg p-4">
          <div className="text-xs text-gray-500 mb-2">Output</div>
          <pre className="text-sm text-gray-300 whitespace-pre-wrap max-h-96 overflow-auto">{task.output}</pre>
        </div>
      )}

      {task.error && (
        <div className="bg-red-900/20 border border-red-900 rounded-lg p-4">
          <div className="text-xs text-red-400 mb-2">Error</div>
          <pre className="text-sm text-red-300 whitespace-pre-wrap">{task.error}</pre>
        </div>
      )}

      <div>
        <h3 className="text-lg font-semibold mb-3">Live Logs</h3>
        <LogStream taskId={task.id} initialLogs={task.logs} />
      </div>
    </div>
  )
}
