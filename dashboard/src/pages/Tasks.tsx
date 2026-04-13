import { useEffect, useState } from 'react'
import { getTasks, type Task } from '../lib/api'
import KanbanBoard from '../components/KanbanBoard'

interface Props {
  projectId: number | null
}

export default function TasksPage({ projectId }: Props) {
  const [tasks, setTasks] = useState<Task[]>([])

  useEffect(() => {
    const load = () => {
      const params: Record<string, string> = { limit: '100' }
      if (projectId) params.project_id = String(projectId)
      getTasks(params).then(setTasks).catch(() => {})
    }
    load()
    const interval = setInterval(load, 3000)
    return () => clearInterval(interval)
  }, [projectId])

  return (
    <div className="h-full flex flex-col">
      <h2 className="text-xl font-semibold mb-4">Tasks</h2>
      <div className="flex-1">
        <KanbanBoard tasks={tasks} />
      </div>
    </div>
  )
}
