import { Routes, Route } from 'react-router-dom'
import TicketList from './pages/TicketList'
import TicketDetail from './pages/TicketDetail'
import Login from './pages/Login'
import SubmitTicket from './pages/SubmitTicket'
import ChatWidget from './pages/ChatWidget'
import AdminUsers from './pages/AdminUsers'
import AdminKbAudit from './pages/AdminKbAudit'
import AdminSlaConfig from './pages/AdminSlaConfig'
import AdminDashboard from './pages/AdminDashboard'
import ProtectedRoute from './auth/ProtectedRoute'
import Nav from './components/Nav'

function App() {
  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <Nav />
      <main className="mx-auto max-w-6xl p-4 sm:p-6">
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/submit" element={<SubmitTicket />} />
          <Route path="/chat" element={<ChatWidget />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <TicketList />
              </ProtectedRoute>
            }
          />
          <Route
            path="/tickets/:id"
            element={
              <ProtectedRoute>
                <TicketDetail />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute role="admin">
                <AdminUsers />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/kb"
            element={
              <ProtectedRoute role="admin">
                <AdminKbAudit />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/sla"
            element={
              <ProtectedRoute role="admin">
                <AdminSlaConfig />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute role="admin">
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
        </Routes>
      </main>
    </div>
  )
}

export default App
