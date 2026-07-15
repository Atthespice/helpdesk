export function formatSlaCountdown(dueAt: string): string {
  const diffMs = new Date(dueAt).getTime() - Date.now()
  const diffHours = diffMs / (1000 * 60 * 60)
  if (diffHours < 0) return 'Overdue'
  if (diffHours < 1) return `${Math.max(1, Math.round(diffHours * 60))}m left`
  if (diffHours < 48) return `${Math.round(diffHours)}h left`
  return `${Math.round(diffHours / 24)}d left`
}

export function isSlaDueSoon(dueAt: string): boolean {
  return new Date(dueAt).getTime() - Date.now() < 2 * 60 * 60 * 1000
}
