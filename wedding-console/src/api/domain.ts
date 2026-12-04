import { api } from './http'
import type { DomainCreatePayload, DomainUpdatePayload, DomainView } from '@/types'

export const domainApi = {
  list: () => api.get<DomainView[]>('/domains'),
  get: (id: number) => api.get<DomainView>(`/domains/${id}`),
  create: (payload: DomainCreatePayload) => api.post<DomainView>('/domains', payload),
  update: (id: number, payload: DomainUpdatePayload) => api.put<DomainView>(`/domains/${id}`, payload),
  remove: (id: number) => api.delete<void>(`/domains/${id}`)
}
