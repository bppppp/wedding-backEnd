import { api } from './http'
import type {
  AccountCreatePayload,
  AccountQuery,
  AccountUpdatePayload,
  AccountView,
  PageResult
} from '@/types'

export const accountApi = {
  list: (query: AccountQuery) =>
    api.get<PageResult<AccountView>>('/accounts', {
      keyword: query.keyword || undefined,
      role: query.role || undefined,
      status: query.status || undefined,
      page: query.page ?? 1,
      size: query.size ?? 10
    }),
  get: (id: number) => api.get<AccountView>(`/accounts/${id}`),
  create: (payload: AccountCreatePayload) => api.post<AccountView>('/accounts', payload),
  update: (id: number, payload: AccountUpdatePayload) => api.put<AccountView>(`/accounts/${id}`, payload),
  resetPassword: (id: number, password: string) =>
    api.put<void>(`/accounts/${id}/password`, { password }),
  updateStatus: (id: number, status: 'ACTIVE' | 'DISABLED') =>
    api.put<void>(`/accounts/${id}/status`, { status }),
  remove: (id: number) => api.delete<void>(`/accounts/${id}`)
}
