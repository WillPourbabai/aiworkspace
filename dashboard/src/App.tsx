import { Routes, Route, NavLink } from 'react-router-dom'
import { LayoutDashboard, Settings, Zap } from 'lucide-react'
import CommandCenter from './pages/CommandCenter'
import ProjectDetailPage from './pages/ProjectDetail'
import TaskDetailPage from './pages/TaskDetail'
import SettingsPage from './pages/Settings'

const navItems = [
  { to: '/', icon: LayoutDashboard, label: 'Command Center' },
  { to: '/settings', icon: Settings, label: 'Settings' },
]

export default function App() {
  return (
    <div className="flex h-screen">
      {/* Sidebar */}
      <nav className="w-16 bg-dark-800 border-r border-gray-800 flex flex-col items-center py-4 gap-2">
        <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center mb-4">
          <Zap className="w-6 h-6" />
        </div>
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `w-10 h-10 rounded-lg flex items-center justify-center transition-colors
               ${isActive ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-gray-300 hover:bg-dark-700'}`
            }
            title={label}
          >
            <Icon className="w-5 h-5" />
          </NavLink>
        ))}
      </nav>

      {/* Main content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <main className="flex-1 overflow-auto">
          <Routes>
            <Route path="/" element={<CommandCenter />} />
            <Route path="/projects/:id" element={<ProjectDetailPage />} />
            <Route path="/tasks/:id" element={<TaskDetailPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}
