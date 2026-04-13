import type { AgentState } from '../lib/api'
import { Bot, Search, Code, Kanban, PenLine, Route } from 'lucide-react'

const agentIcons: Record<string, typeof Bot> = {
  classifier: Route,
  researcher: Search,
  coder: Code,
  project_manager: Kanban,
  writer: PenLine,
}

const statusColors: Record<string, string> = {
  idle: 'bg-gray-600',
  busy: 'bg-green-500 animate-pulse',
  error: 'bg-red-500',
}

interface Props {
  agent: AgentState
}

export default function AgentCard({ agent }: Props) {
  const Icon = agentIcons[agent.name] || Bot
  const label = agent.name.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())

  return (
    <div className="bg-dark-800 border border-gray-800 rounded-xl p-4 flex items-center gap-4">
      <div className="w-10 h-10 rounded-lg bg-dark-700 flex items-center justify-center">
        <Icon className="w-5 h-5 text-blue-400" />
      </div>
      <div className="flex-1">
        <div className="font-medium text-sm">{label}</div>
        <div className="text-xs text-gray-500">
          {agent.current_task_id ? `Task #${agent.current_task_id}` : 'Waiting for work'}
        </div>
      </div>
      <div className={`w-2.5 h-2.5 rounded-full ${statusColors[agent.status] || 'bg-gray-600'}`} />
    </div>
  )
}
