import { useEffect, useState, useRef } from 'react'
import {
  getAgentStatus, getTasks, getProjects, sendChat, createProject,
  type AgentState, type Task, type Project, type ChatResponse,
} from '../lib/api'
import { useNavigate } from 'react-router-dom'
import {
  Send, Search, Code, PenLine, Kanban, Route, Bot,
  Activity, FolderPlus, Loader2, CheckCircle2, Clock,
  ArrowRight, Zap,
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

export default function CommandCenter() {
  const navigate = useNavigate()
  const [agents, setAgents] = useState<AgentState[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [command, setCommand] = useState('')
  const [dispatching, setDispatching] = useState(false)
  const [dispatchResult, setDispatchResult] = useState<string | null>(null)
  const [showNewProject, setShowNewProject] = useState(false)
  const [newProjectName, setNewProjectName] = useState('')
  const [newProjectDesc, setNewProjectDesc] = useState('')
  const [newProjectRepo, setNewProjectRepo] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const load = () => {
      getAgentStatus().then(setAgents).catch(() => {})
      getTasks({ limit: '50' }).then(setTasks).catch(() => {})
      getProjects().then(setProjects).catch(() => {})
    }
    load()
    const interval = setInterval(load, 3000)
    return () => clearInterval(interval)
  }, [])

  const handleDispatch = async () => {
    const text = command.trim()
    if (!text || dispatching) return
    setDispatching(true)
    setDispatchResult(null)
    try {
      const result: ChatResponse = await sendChat(text)
      if (result.error) {
        setDispatchResult(`Error: ${result.error}`)
      } else if (result.tasks && result.tasks.length > 0) {
        const names = result.tasks.map(t => `${t.agent} (#${t.id})`).join(', ')
        setDispatchResult(`Dispatched to: ${names}`)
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

  const handleCreateProject = async () => {
    if (!newProjectName.trim()) return
    await createProject({
      name: newProjectName.trim(),
      description: newProjectDesc.trim() || undefined,
      repo_path: newProjectRepo.trim() || undefined,
    })
    const updated = await getProjects()
    setProjects(updated)
    setNewProjectName('')
    setNewProjectDesc('')
    setNewProjectRepo('')
    setShowNewProject(false)
  }

  // Stats
  const activeAgents = agents.filter(a => a.status === 'busy').length
  const runningTasks = tasks.filter(t => t.status === 'running').length
  const completedToday = tasks.filter(t => {
    if (t.status !== 'completed') return false
    const d = new Date(t.completed_at || t.created_at)
    const now = new Date()
    return d.toDateString() === now.toDateString()
  }).length
  const pendingTasks = tasks.filter(t => ['pending', 'queued'].includes(t.status)).length

  // Recent activity (last 15 tasks sorted by most recent)
  const recentTasks = [...tasks]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 15)

  // Group tasks by project for project cards
  const projectsWithTasks = projects.map(p => {
    const projectTasks = tasks.filter(t => t.project_id === p.id)
    const total = projectTasks.length
    const completed = projectTasks.filter(t => t.status === 'completed').length
    const running = projectTasks.filter(t => t.status === 'running').length
    const failed = projectTasks.filter(t => t.status === 'failed').length
    const activeAgentNames = [...new Set(
      projectTasks.filter(t => t.status === 'running').map(t => t.agent)
    )]
    const status = running > 0 ? 'running' : failed > 0 && completed === 0 ? 'failed' :
      total > 0 && completed === total ? 'completed' : total > 0 ? 'in_progress' : 'empty'
    return { ...p, total, completed, running, failed, activeAgentNames, derivedStatus: status }
  })

  return (
    <div className="h-full flex flex-col">
      {/* Command Bar */}
      <div className="bg-dark-800 border-b border-gray-800 px-6 py-4">
        <div className="flex items-center gap-4 max-w-5xl mx-auto">
          <div className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-blue-400" />
            <span className="text-lg font-bold">AI Workstation</span>
          </div>
          <div className="flex-1 relative">
            <input
              ref={inputRef}
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleDispatch()}
              placeholder='Tell me what to do... e.g. "Build a REST API for user management" or "Research React best practices"'
              className="w-full px-4 py-3 bg-dark-900 border border-gray-700 rounded-xl text-sm focus:outline-none focus:border-blue-500 pr-12"
              disabled={dispatching}
            />
            {dispatching && (
              <Loader2 className="absolute right-14 top-1/2 -translate-y-1/2 w-4 h-4 text-blue-400 animate-spin" />
            )}
          </div>
          <button
            onClick={handleDispatch}
            disabled={dispatching || !command.trim()}
            className="px-5 py-3 bg-blue-600 rounded-xl hover:bg-blue-700 transition-colors disabled:opacity-50 flex items-center gap-2 font-semibold text-sm"
          >
            <Send className="w-4 h-4" />
            Dispatch
          </button>
        </div>
        {dispatchResult && (
          <div className="max-w-5xl mx-auto mt-2">
            <div className={`text-sm px-4 py-2 rounded-lg ${
              dispatchResult.startsWith('Error') || dispatchResult.startsWith('Failed')
                ? 'bg-red-900/30 text-red-400'
                : 'bg-green-900/30 text-green-400'
            }`}>
              {dispatchResult}
            </div>
          </div>
        )}
      </div>

      {/* Stats Bar */}
      <div className="bg-dark-900 border-b border-gray-800/50 px-6 py-2.5">
        <div className="flex gap-8 max-w-5xl mx-auto">
          <Stat icon={<Activity className="w-3.5 h-3.5" />} color="text-green-400" label="Agents Active" value={activeAgents} />
          <Stat icon={<Loader2 className="w-3.5 h-3.5" />} color="text-blue-400" label="Running" value={runningTasks} />
          <Stat icon={<CheckCircle2 className="w-3.5 h-3.5" />} color="text-emerald-400" label="Completed Today" value={completedToday} />
          <Stat icon={<Clock className="w-3.5 h-3.5" />} color="text-amber-400" label="Queued" value={pendingTasks} />
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-6">
        <div className="max-w-5xl mx-auto space-y-6">

          {/* Active Agents Strip */}
          <div>
            <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">Agents</h3>
            <div className="flex gap-3 flex-wrap">
              {agents.map(agent => {
                const Icon = agentIcons[agent.name] || Bot
                const colors = agentColors[agent.name] || { bg: 'bg-gray-500/20', text: 'text-gray-400' }
                const label = agent.name.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase())
                return (
                  <div
                    key={agent.name}
                    className={`flex items-center gap-3 px-4 py-2.5 rounded-xl border transition-colors ${
                      agent.status === 'busy'
                        ? 'bg-dark-800 border-blue-500/50'
                        : 'bg-dark-800 border-gray-800'
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-lg ${colors.bg} flex items-center justify-center`}>
                      <Icon className={`w-4 h-4 ${colors.text}`} />
                    </div>
                    <div>
                      <div className="text-sm font-medium">{label}</div>
                      <div className="text-xs text-gray-500">
                        {agent.status === 'busy' ? (
                          <span className="text-blue-400">Working on #{agent.current_task_id}</span>
                        ) : 'Idle'}
                      </div>
                    </div>
                    <div className={`w-2 h-2 rounded-full ml-2 ${
                      agent.status === 'busy' ? 'bg-green-500 animate-pulse' :
                      agent.status === 'error' ? 'bg-red-500' : 'bg-gray-600'
                    }`} />
                  </div>
                )
              })}
            </div>
          </div>

          {/* Projects Grid */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">Projects</h3>
              <button
                onClick={() => setShowNewProject(true)}
                className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-blue-400 transition-colors"
              >
                <FolderPlus className="w-4 h-4" /> New Project
              </button>
            </div>

            {/* New Project Modal */}
            {showNewProject && (
              <div className="bg-dark-800 border border-gray-700 rounded-xl p-4 mb-4">
                <div className="flex gap-3">
                  <input
                    value={newProjectName}
                    onChange={(e) => setNewProjectName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleCreateProject()}
                    placeholder="Project name"
                    className="flex-1 px-3 py-2 bg-dark-900 border border-gray-700 rounded-lg text-sm focus:outline-none focus:border-blue-500"
                    autoFocus
                  />
                  <input
                    value={newProjectDesc}
                    onChange={(e) => setNewProjectDesc(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleCreateProject()}
                    placeholder="Description (optional)"
                    className="flex-1 px-3 py-2 bg-dark-900 border border-gray-700 rounded-lg text-sm focus:outline-none focus:border-blue-500"
                  />
                  <button onClick={handleCreateProject} className="px-4 py-2 bg-blue-600 rounded-lg text-sm font-medium hover:bg-blue-700">
                    Create
                  </button>
                  <button onClick={() => setShowNewProject(false)} className="px-3 py-2 text-gray-500 hover:text-gray-300 text-sm">
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {projectsWithTasks.map(p => (
                <button
                  key={p.id}
                  onClick={() => navigate(`/projects/${p.id}`)}
                  className={`text-left bg-dark-800 border rounded-xl p-5 hover:border-gray-600 transition-all group ${
                    p.derivedStatus === 'running' ? 'border-blue-500/30' : 'border-gray-800'
                  }`}
                >
                  <div className="flex justify-between items-start mb-2">
                    <div className="font-semibold text-[15px] group-hover:text-blue-400 transition-colors">{p.name}</div>
                    <StatusBadge status={p.derivedStatus} />
                  </div>
                  {p.description && (
                    <div className="text-sm text-gray-400 mb-4 line-clamp-2">{p.description}</div>
                  )}
                  {/* Progress */}
                  {p.total > 0 && (
                    <div className="mb-3">
                      <div className="flex justify-between text-xs text-gray-500 mb-1">
                        <span>Progress</span>
                        <span>{p.completed}/{p.total} tasks</span>
                      </div>
                      <div className="bg-dark-900 rounded-full h-1.5 overflow-hidden">
                        <div
                          className="bg-blue-500 h-full rounded-full transition-all"
                          style={{ width: `${(p.completed / p.total) * 100}%` }}
                        />
                      </div>
                    </div>
                  )}
                  {/* Active agents */}
                  {p.activeAgentNames.length > 0 && (
                    <div className="flex gap-1.5 flex-wrap">
                      {p.activeAgentNames.map(name => {
                        const colors = agentColors[name] || { bg: 'bg-gray-500/20', text: 'text-gray-400' }
                        return (
                          <span key={name} className={`${colors.bg} ${colors.text} px-2 py-0.5 rounded text-xs`}>
                            {name.replace('_', ' ')}
                          </span>
                        )
                      })}
                    </div>
                  )}
                  {p.total === 0 && !p.description && (
                    <div className="text-xs text-gray-600">No tasks yet</div>
                  )}
                  <div className="flex items-center gap-1 mt-3 text-xs text-gray-600 group-hover:text-gray-400 transition-colors">
                    View details <ArrowRight className="w-3 h-3" />
                  </div>
                </button>
              ))}
              {projectsWithTasks.length === 0 && (
                <div className="col-span-3 text-center py-12 text-gray-500">
                  <FolderPlus className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <div>No projects yet. Create one or just dispatch a task above.</div>
                </div>
              )}
            </div>
          </div>

          {/* Live Activity Feed */}
          <div>
            <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">Live Activity</h3>
            <div className="bg-dark-800 rounded-xl border border-gray-800 divide-y divide-gray-800/50">
              {recentTasks.length === 0 && (
                <div className="text-center py-8 text-gray-500 text-sm">
                  No activity yet. Use the command bar to dispatch work.
                </div>
              )}
              {recentTasks.map(task => {
                const colors = agentColors[task.agent] || { bg: 'bg-gray-500/20', text: 'text-gray-400' }
                return (
                  <button
                    key={task.id}
                    onClick={() => navigate(`/tasks/${task.id}`)}
                    className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-dark-700/50 transition-colors first:rounded-t-xl last:rounded-b-xl"
                  >
                    <div className={`w-2 h-2 rounded-full shrink-0 ${
                      task.status === 'completed' ? 'bg-green-500' :
                      task.status === 'running' ? 'bg-blue-500 animate-pulse' :
                      task.status === 'failed' ? 'bg-red-500' :
                      'bg-gray-600'
                    }`} />
                    <span className={`text-xs font-medium shrink-0 ${colors.text}`}>
                      {task.agent.replace('_', ' ')}
                    </span>
                    <span className="text-xs text-gray-500 shrink-0">
                      {task.status === 'completed' ? 'completed' :
                       task.status === 'running' ? 'working on' :
                       task.status === 'failed' ? 'failed' : 'queued'}
                    </span>
                    <span className="text-sm text-gray-300 truncate flex-1">{task.input}</span>
                    <span className="text-xs text-gray-600 shrink-0">{timeAgo(task.created_at)}</span>
                  </button>
                )
              })}
            </div>
          </div>

        </div>
      </div>
    </div>
  )
}

function Stat({ icon, color, label, value }: { icon: React.ReactNode; color: string; label: string; value: number }) {
  return (
    <div className="flex items-center gap-2">
      <span className={color}>{icon}</span>
      <span className="text-sm font-medium">{value}</span>
      <span className="text-xs text-gray-500">{label}</span>
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    running: 'bg-blue-500/20 text-blue-400',
    completed: 'bg-green-500/20 text-green-400',
    failed: 'bg-red-500/20 text-red-400',
    in_progress: 'bg-amber-500/20 text-amber-400',
    empty: 'bg-gray-500/20 text-gray-400',
  }
  const labels: Record<string, string> = {
    running: 'Running', completed: 'Completed', failed: 'Failed',
    in_progress: 'In Progress', empty: 'Empty',
  }
  return (
    <span className={`px-2 py-0.5 rounded text-[11px] font-medium ${styles[status] || styles.empty}`}>
      {labels[status] || status}
    </span>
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
