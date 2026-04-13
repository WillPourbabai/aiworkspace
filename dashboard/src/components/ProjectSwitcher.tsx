import { useEffect, useState } from 'react'
import { getProjects, createProject, type Project } from '../lib/api'
import { FolderOpen, Plus } from 'lucide-react'

interface Props {
  selected: number | null
  onSelect: (id: number | null) => void
}

export default function ProjectSwitcher({ selected, onSelect }: Props) {
  const [projects, setProjects] = useState<Project[]>([])
  const [open, setOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')

  useEffect(() => {
    getProjects().then(setProjects).catch(() => {})
  }, [])

  const current = projects.find((p) => p.id === selected)

  const handleCreate = async () => {
    if (!newName.trim()) return
    const { id } = await createProject({ name: newName.trim() })
    const updated = await getProjects()
    setProjects(updated)
    onSelect(id)
    setNewName('')
    setCreating(false)
    setOpen(false)
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-dark-700 hover:bg-gray-700 transition-colors text-sm"
      >
        <FolderOpen className="w-4 h-4 text-gray-400" />
        {current ? current.name : 'All Projects'}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1 w-56 bg-dark-700 border border-gray-700 rounded-lg shadow-xl z-50">
          <button
            onClick={() => { onSelect(null); setOpen(false) }}
            className={`w-full text-left px-3 py-2 text-sm hover:bg-dark-800 rounded-t-lg
              ${!selected ? 'text-blue-400' : 'text-gray-300'}`}
          >
            All Projects
          </button>
          {projects.map((p) => (
            <button
              key={p.id}
              onClick={() => { onSelect(p.id); setOpen(false) }}
              className={`w-full text-left px-3 py-2 text-sm hover:bg-dark-800
                ${selected === p.id ? 'text-blue-400' : 'text-gray-300'}`}
            >
              {p.name}
            </button>
          ))}
          <div className="border-t border-gray-700">
            {creating ? (
              <div className="p-2 flex gap-1">
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
                  placeholder="Project name"
                  className="flex-1 px-2 py-1 text-sm bg-dark-800 border border-gray-600 rounded"
                  autoFocus
                />
                <button onClick={handleCreate} className="px-2 py-1 text-sm bg-blue-600 rounded">
                  Add
                </button>
              </div>
            ) : (
              <button
                onClick={() => setCreating(true)}
                className="w-full text-left px-3 py-2 text-sm text-gray-400 hover:bg-dark-800 rounded-b-lg flex items-center gap-2"
              >
                <Plus className="w-3 h-3" /> New Project
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
