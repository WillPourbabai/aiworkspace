import { useEffect, useState } from 'react'
import { getAgentStatus, getTasks, type AgentState, type Task } from '../lib/api'
import AgentCard from '../components/AgentCard'
import { useNavigate } from 'react-router-dom'

interface Props {
  projectId: number | null
}

export default function HomePage({ projectId }: Props) {
  const [agents, setAgents] = useState<AgentState[]>([])
  const [recent, setRecent] = useState<Task[]>([])
  const navigate = useNavigate()

  useEffect(() => {
    const load = () => {
      getAgentStatus().then(setAgents).catch(() => {})
      const params: Record<string, string> = { limit: '10' }
      if (projectId) params.project_id = String(projectId)
      getTasks(params).then(setRecent).catch(() => {})
    }
    load()
    const interval = setInterval(load, 5000)
    return () => clearInterval(interval)
  }, [projectId])

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold">Agent Status</h2>
      <div className="grid grid-cols-5 gap-3">
        {agents.map((a) => (
          <AgentCard key={a.name} agent={a} />
        ))}
      </div>

      <h2 className="text-xl font-semibold">Recent Activity</h2>
      <div className="space-y-2">
        {recent.map((task) => (
          <button
            key={task.id}
            onClick={() => navigate(`/tasks/${task.id}`)}
            className="w-full text-left bg-dark-800 border border-gray-800 rounded-lg p-4 hover:border-gray-600 transition-colors flex items-center gap-4"
          >
            <div className={`w-2 h-2 rounded-full shrink-0 ${
              task.status === 'completed' ? 'bg-green-500' :
              task.status === 'running' ? 'bg-blue-500 animate-pulse' :
              task.status === 'failed' ? 'bg-red-500' :
              'bg-gray-600'
            }`} />
            <div className="flex-1 min-w-0">
              <div className="text-sm text-gray-300 truncate">{task.input}</div>
              <div className="text-xs text-gray-600 mt-1">
                #{task.id} &middot; {task.agent.replace('_', ' ')} &middot; {task.status}
              </div>
            </div>
            <div className="text-xs text-gray-600 shrink-0">
              {new Date(task.created_at).toLocaleString()}
            </div>
          </button>
        ))}
        {recent.length === 0 && (
          <div className="text-gray-500 text-center py-8">
            No tasks yet. Use the Chat page or send a message via Telegram/Discord.
          </div>
        )}
      </div>
    </div>
  )
}
