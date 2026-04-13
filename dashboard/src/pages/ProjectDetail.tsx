import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  getProject, getTasks, getAgentStatus, sendChat, cancelTask,
  type ProjectDetail as ProjectDetailType, type Task, type AgentState,
} from '../lib/api'
import LogStream from '../components/LogStream'
import {
  ArrowLeft, Send, Loader2, Search, Code, PenLine, Kanban, Route, Bot,
  CheckCircle2, XCircle, Clock, Activity, ChevronDown, ChevronRight,
} from 'lucide-react'

const agentIcons: Record<string, typeof Bot> = {
  classifier: Route, researcher: Search, coder: Code,
  project_manager: Kanban, writer: PenLine,
}

const agentColors: Record<string, { bg: string; text: string }> = {
  classifier: { bg: 'bg-gray-500/20', text: 'text-gray-400' },
  researcher: { bg: 'bg-amber-500/20', text: 'text-amber-400' },
  coder: { bg: 'bg-blue-500/20', text: 'text-blue-400' },
  project_manager: { bg: 'bg-purple-500/20', text: 'text-purple-400' },
  writer: { bg: 'bg-emerald-500/20', text: 'text-emerald-400' },
}

export default function ProjectDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [project, setProject] = useState<ProjectDetailType | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [agents, setAgents] = useState<AgentState[]>([])
  const [command, setCommand] = useState('')
  const [dispatching, setDispatching] = useState(false)
  const [dispatchResult, setDispatchResult] = useState<string | null>(null)
  const [expandedTask, setExpandedTask] = useState<number | null>(null)
  const [tab, setTab] = useState<'all' | 'running' | 'completed' | 'failed'>('all')

  useEffect(() => {
    if (!id) return
    const load = () => {
      getProject(Number(id)).then(setProject).catch(() => {})
      getTasks({ project_id: id, limit: '200' }).then(setTasks).catch(() => {})
      getAgentStatus().then(setAgents).catch(() => {})
    }
    load()
    const interval = setInterval(load, 3000)
    return () => clearInterval(interval)
  }, [id])

  const handleDispatch = async () => {
    const text = command.trim()
    if (!text || dispatching) return
    setDispatching(true)
    setDispatchResult(null)
    try {
      const result = await sendChat(text, Number(id))
      if (result.error) {
        setDispatchResult(`Error: ${result.error}`)
      } else if (result.tasks && result.tasks.length > 0) {
        const names = result.tasks.map(t => `${t.agent} (#${t.id})`).join(', ')
        setDispatchResult(`Dispatched: ${names}`)
        setCommand('')
      } else if (result.message) {
        setDispatchResult(result.message)
      }
    } catch (err) {
      setDispatchResult(`Failed: ${err}`)
    }
    setDispatching(false)
    setTimeout(() => setDispatchResult(null), 5000)
  }

  const handleCancel = async (taskId: number) => {
    await cancelTask(taskId)
  }

  if (!project) return <div className="p-6 text-gray-500">Loading...</div>

  const total = tasks.length
  const completed = tasks.filter(t => t.status === 'completed').length
  const running = tasks.filter(t => t.status === 'running').length
  const failed = tasks.filter(t => t.status === 'failed').length
  const pending = tasks.filter(t => ['pending', 'queued'].includes(t.status)).length

  const projectAgents = [...new Set(tasks.map(t => t.agent))]
  const activeAgents = agents.filter(a =>
    a.status === 'busy' && tasks.some(t => t.agent === a.name && t.status === 'running')
  )

  const filteredTasks = tab === 'all' ? tasks :
    tab === 'running' ? tasks.filter(t => ['running', 'pending', 'queued'].includes(t.status)) :
    tasks.filter(t => t.status === tab)

  const sortedTasks = [...filteredTasks].sort((a, b) =>
    new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  )

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="bg-dark-800 border-b border-gray-800 px-6 py-4">
        <div className="flex items-center gap-4 mb-3">
          <button onClick={() => navigate('/')} className="text-gray-400 hover:text-gray-200 transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-xl font-bold">{project.name}</h1>
          {running > 0 && (
            <span className="bg-blue-500/20 text-blue-400 px-2 py-0.5 rounded text-xs font-medium">
              {running} Running
            </span>
          )}
        </div>
        {project.description && (
          <p className="text-sm text-gray-400 ml-9 mb-3">{project.description}</p>
        )}

        {/* Project Command Bar */}
        <div className="flex gap-3 ml-9">
          <input
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleDispatch()}
            placeholder={`Add work to "${project.name}"...`}
            className="flex-1 px-4 py-2.5 bg-dark-900 border border-gray-700 rounded-xl text-sm focus:outline-none focus:border-blue-500"
            disabled={dispatching}
          />
          <button
            onClick={handleDispatch}
            disabled={dispatching || !command.trim()}
            className="px-4 py-2.5 bg-blue-600 rounded-xl hover:bg-blue-700 transition-colors disabled:opacity-50 flex items-center gap-2 text-sm font-medium"
          >
            {dispatching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Add Task
          </button>
        </div>
        {dispatchResult && (
          <div className={`ml-9 mt-2 text-sm px-3 py-1.5 rounded-lg ${
            dispatchResult.startsWith('Error') || dispatchResult.startsWith('Failed')
              ? 'bg-red-900/30 text-red-400'
              : 'bg-green-900/30 text-green-400'
          }`}>
            {dispatchResult}
          </div>
        )}
      </div>

      {/* Stats + Agents */}
      <div className="bg-dark-900 border-b border-gray-800/50 px-6 py-3">
        <div className="flex items-center gap-6">
          <div className="flex gap-4">
            <MiniStat icon={<Activity className="w-3 h-3" />} label="Total" value={total} color="text-gray-300" />
            <MiniStat icon={<Loader2 className="w-3 h-3" />} label="Running" value={running} color="text-blue-400" />
            <MiniStat icon={<Clock className="w-3 h-3" />} label="Queued" value={pending} color="text-amber-400" />
            <MiniStat icon={<CheckCircle2 className="w-3 h-3" />} label="Done" value={completed} color="text-green-400" />
            <MiniStat icon={<XCircle className="w-3 h-3" />} label="Failed" value={failed} color="text-red-400" />
          </div>

          {/* Progress bar */}
          {total > 0 && (
            <div className="flex-1 max-w-xs">
              <div className="bg-dark-800 rounded-full h-2 overflow-hidden">
                <div className="bg-blue-500 h-full rounded-full transition-all" style={{ width: `${(completed / total) * 100}%` }} />
              </div>
            </div>
          )}

          {/* Active agents on this project */}
          <div className="flex gap-2 ml-auto">
            {projectAgents.map(name => {
              const colors = agentColors[name] || { bg: 'bg-gray-500/20', text: 'text-gray-400' }
              const Icon = agentIcons[name] || Bot
              const isActive = activeAgents.some(a => a.name === name)
              return (
                <div key={name} className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs ${colors.bg} ${colors.text}`}>
                  <Icon className="w-3 h-3" />
                  {name.replace('_', ' ')}
                  {isActive && <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />}
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Task Filter Tabs */}
      <div className="px-6 pt-4 pb-2 flex gap-1">
        {(['all', 'running', 'completed', 'failed'] as const).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
              tab === t ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-gray-200 hover:bg-dark-800'
            }`}
          >
            {t === 'all' ? `All (${total})` :
             t === 'running' ? `Active (${running + pending})` :
             t === 'completed' ? `Done (${completed})` :
             `Failed (${failed})`}
          </button>
        ))}
      </div>

      {/* Task List */}
      <div className="flex-1 overflow-auto px-6 pb-6">
        <div className="space-y-2">
          {sortedTasks.map(task => {
            const isExpanded = expandedTask === task.id
            const colors = agentColors[task.agent] || { bg: 'bg-gray-500/20', text: 'text-gray-400' }
            const canCancel = ['pending', 'queued', 'running'].includes(task.status)

            return (
              <div key={task.id} className="bg-dark-800 border border-gray-800 rounded-xl overflow-hidden">
                <button
                  onClick={() => setExpandedTask(isExpanded ? null : task.id)}
                  className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-dark-700/50 transition-colors"
                >
                  {isExpanded ?
                    <ChevronDown className="w-4 h-4 text-gray-500 shrink-0" /> :
                    <ChevronRight className="w-4 h-4 text-gray-500 shrink-0" />
                  }
                  <div className={`w-2 h-2 rounded-full shrink-0 ${
                    task.status === 'completed' ? 'bg-green-500' :
                    task.status === 'running' ? 'bg-blue-500 animate-pulse' :
                    task.status === 'failed' ? 'bg-red-500' :
                    'bg-gray-600'
                  }`} />
                  <span className={`text-xs font-medium px-2 py-0.5 rounded ${colors.bg} ${colors.text} shrink-0`}>
                    {task.agent.replace('_', ' ')}
                  </span>
                  <span className="text-sm text-gray-300 truncate flex-1">{task.input}</span>
                  <span className="text-xs text-gray-600 shrink-0">{timeAgo(task.created_at)}</span>
                  {canCancel && (
                    <button
                      onClick={(e) => { e.stopPropagation(); handleCancel(task.id) }}
                      className="text-red-400/60 hover:text-red-400 transition-colors shrink-0"
                      title="Cancel"
                    >
                      <XCircle className="w-4 h-4" />
                    </button>
                  )}
                </button>

                {isExpanded && (
                  <div className="border-t border-gray-800 p-4 space-y-3">
                    <div className="grid grid-cols-3 gap-3 text-sm">
                      <div>
                        <span className="text-xs text-gray-500 block mb-1">Status</span>
                        <span className={
                          task.status === 'completed' ? 'text-green-400' :
                          task.status === 'running' ? 'text-blue-400' :
                          task.status === 'failed' ? 'text-red-400' : 'text-gray-400'
                        }>{task.status}</span>
                      </div>
                      <div>
                        <span className="text-xs text-gray-500 block mb-1">Created</span>
                        <span className="text-gray-300">{new Date(task.created_at).toLocaleString()}</span>
                      </div>
                      <div>
                        <span className="text-xs text-gray-500 block mb-1">Source</span>
                        <span className="text-gray-300">{task.source}</span>
                      </div>
                    </div>

                    <div>
                      <span className="text-xs text-gray-500 block mb-1">Input</span>
                      <div className="text-sm text-gray-300 bg-dark-900 rounded-lg p-3 whitespace-pre-wrap">{task.input}</div>
                    </div>

                    {task.output && (
                      <div>
                        <span className="text-xs text-gray-500 block mb-1">Output</span>
                        <pre className="text-sm text-gray-300 bg-dark-900 rounded-lg p-3 whitespace-pre-wrap max-h-60 overflow-auto">{task.output}</pre>
                      </div>
                    )}

                    {task.error && (
                      <div>
                        <span className="text-xs text-red-400 block mb-1">Error</span>
                        <pre className="text-sm text-red-300 bg-red-900/20 rounded-lg p-3 whitespace-pre-wrap">{task.error}</pre>
                      </div>
                    )}

                    {task.status === 'running' && (
                      <div>
                        <span className="text-xs text-gray-500 block mb-1">Live Logs</span>
                        <LogStream taskId={task.id} />
                      </div>
                    )}

                    <button
                      onClick={() => navigate(`/tasks/${task.id}`)}
                      className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
                    >
                      Open full detail view &rarr;
                    </button>
                  </div>
                )}
              </div>
            )
          })}

          {sortedTasks.length === 0 && (
            <div className="text-center py-12 text-gray-500">
              No tasks{tab !== 'all' ? ` with status "${tab}"` : ''}. Use the command bar above to add work.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function MiniStat({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className={color}>{icon}</span>
      <span className={`text-sm font-medium ${color}`}>{value}</span>
      <span className="text-xs text-gray-500">{label}</span>
    </div>
  )
}

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}
