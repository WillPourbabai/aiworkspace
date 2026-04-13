const BASE = '/api'

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    throw new Error(err.detail || `HTTP ${res.status}`)
  }
  return res.json()
}

// Tasks
export const getTasks = (params?: Record<string, string>) => {
  const qs = params ? '?' + new URLSearchParams(params).toString() : ''
  return request<Task[]>(`/tasks${qs}`)
}
export const getTask = (id: number) => request<TaskDetail>(`/tasks/${id}`)
export const createTask = (data: { agent: string; input: string; project_id?: number }) =>
  request<{ id: number }>('/tasks', { method: 'POST', body: JSON.stringify(data) })
export const cancelTask = (id: number) =>
  request<{ id: number }>(`/tasks/${id}/cancel`, { method: 'POST' })

// Projects
export const getProjects = () => request<Project[]>('/projects')
export const createProject = (data: { name: string; description?: string; repo_path?: string }) =>
  request<{ id: number }>('/projects', { method: 'POST', body: JSON.stringify(data) })
export const getProject = (id: number) => request<ProjectDetail>(`/projects/${id}`)

// Agents
export const getAgentStatus = () => request<AgentState[]>('/agents/status')
export const getAgentMemory = (name: string, query: string) =>
  request<Memory[]>(`/agents/${name}/memory?query=${encodeURIComponent(query)}`)
export const clearAgentMemory = (name: string) =>
  request<{ cleared: number }>(`/agents/${name}/memory`, { method: 'DELETE' })
export const getMemoryStats = (name: string) =>
  request<{ agent: string; count: number }>(`/agents/${name}/memory/stats`)

// Chat
export const sendChat = (message: string, projectId?: number) =>
  request<ChatResponse>('/chat', {
    method: 'POST',
    body: JSON.stringify({ message, source: 'dashboard', project_id: projectId }),
  })

// Settings
export const getSouls = () => request<Record<string, string>>('/settings/souls')
export const getSoul = (agent: string) => request<SoulDetail>(`/settings/souls/${agent}`)
export const updateSoul = (agent: string, content: string) =>
  request<SoulDetail>(`/settings/souls/${agent}`, {
    method: 'PUT',
    body: JSON.stringify({ content }),
  })
export const dryRunAgent = (agent: string, soulContent?: string, testPrompt?: string) =>
  request<DryRunResult>(`/settings/souls/${agent}/dry-run`, {
    method: 'POST',
    body: JSON.stringify({ agent, soul_content: soulContent, test_prompt: testPrompt }),
  })

// Types
export interface Task {
  id: number
  project_id: number | null
  agent: string
  status: string
  priority: number
  input: string
  output: string
  error: string
  source: string
  created_at: string
  started_at: string | null
  completed_at: string | null
}

export interface LogEntry {
  id: number
  task_id: number
  level: string
  message: string
  created_at: string
}

export interface TaskDetail extends Task {
  logs: LogEntry[]
}

export interface Project {
  id: number
  name: string
  description: string
  repo_path: string
  status: string
  created_at: string
  updated_at: string
}

export interface ProjectDetail extends Project {
  task_counts: Record<string, number>
}

export interface AgentState {
  name: string
  status: string
  current_task_id: number | null
  last_active_at: string | null
}

export interface Memory {
  id: string
  content: string
  metadata: Record<string, unknown>
}

export interface ChatResponse {
  tasks?: { id: number; agent: string; status: string }[]
  message?: string
  error?: string
}

export interface SoulDetail {
  agent: string
  content: string
  valid: boolean
  warnings: string[]
}

export interface DryRunResult {
  agent: string
  test_prompt: string
  output: string
  exit_code: number
  chars: number
  error?: string
}
