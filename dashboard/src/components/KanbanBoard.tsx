import { useNavigate } from 'react-router-dom'
import type { Task } from '../lib/api'

const columns = [
  { key: 'pending', label: 'Pending', color: 'border-gray-600' },
  { key: 'running', label: 'Running', color: 'border-blue-500' },
  { key: 'completed', label: 'Completed', color: 'border-green-500' },
  { key: 'failed', label: 'Failed', color: 'border-red-500' },
]

interface Props {
  tasks: Task[]
}

export default function KanbanBoard({ tasks }: Props) {
  const navigate = useNavigate()

  const grouped = columns.map((col) => ({
    ...col,
    tasks: tasks.filter((t) =>
      col.key === 'pending' ? ['pending', 'queued'].includes(t.status) : t.status === col.key
    ),
  }))

  return (
    <div className="grid grid-cols-4 gap-4 h-full">
      {grouped.map((col) => (
        <div key={col.key} className="flex flex-col">
          <div className={`text-sm font-medium mb-3 pb-2 border-b-2 ${col.color} flex justify-between`}>
            <span>{col.label}</span>
            <span className="text-gray-500">{col.tasks.length}</span>
          </div>
          <div className="flex-1 space-y-2 overflow-auto">
            {col.tasks.map((task) => (
              <button
                key={task.id}
                onClick={() => navigate(`/tasks/${task.id}`)}
                className="w-full text-left bg-dark-800 border border-gray-800 rounded-lg p-3 hover:border-gray-600 transition-colors"
              >
                <div className="text-xs text-blue-400 mb-1">
                  #{task.id} &middot; {task.agent.replace('_', ' ')}
                </div>
                <div className="text-sm text-gray-300 line-clamp-2">{task.input}</div>
                <div className="text-xs text-gray-600 mt-2">
                  {new Date(task.created_at).toLocaleTimeString()}
                </div>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
