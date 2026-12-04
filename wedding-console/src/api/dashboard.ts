import { api } from './http'
import type { DashboardSummary } from '@/types'

export const dashboardApi = {
  summary: () => api.get<DashboardSummary>('/dashboard/summary')
}
