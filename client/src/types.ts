export interface Ticket {
  id: string
  channel: 'email' | 'web' | 'chat'
  subject: string
  category: string | null
  priority: 'low' | 'medium' | 'high' | 'urgent'
  status: 'open' | 'in_progress' | 'waiting_on_student' | 'resolved' | 'escalated'
  sla_due_at: string | null
  sla_breached: boolean
  student_id: string | null
  assigned_agent_id: string | null
  requester_name: string | null
  requester_email: string | null
  summary: string | null
  created_at: string
  updated_at: string
  resolved_at: string | null
}

export interface Message {
  id: string
  ticket_id: string
  author_type: 'student' | 'agent' | 'ai_draft'
  body: string
  is_draft: boolean
  created_at: string
  sent_at: string | null
}

export interface Student {
  id: string
  name: string
  email: string
  program: string | null
  enrollment_status: string | null
  last_synced_at: string | null
}

export interface TicketWithMessages extends Ticket {
  messages: Message[]
  student: Student | null
}

export interface AppUser {
  id: string
  name: string
  email: string
  role: 'super_admin' | 'admin' | 'agent'
  team: string | null
  active: boolean
}

export interface KbEntry {
  id: string
  source_ticket_id: string
  ticket_subject: string
  excluded_by_admin: boolean
  excluded_reason: string | null
  created_at: string
}

export interface SlaConfig {
  category: string
  duration_hours: number
  updated_at: string
}

export interface DashboardStats {
  open_count: number
  overdue_count: number
  volume_by_category: { category: string; count: number }[]
  avg_resolution_hours: number | null
}
