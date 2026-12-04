import { api } from './http'
import type { LoginPayload, LoginResult, SessionView } from '@/types'

export const authApi = {
  login: (payload: LoginPayload) => api.post<LoginResult>('/auth/login', payload),
  me: () => api.get<SessionView>('/auth/me'),
  logout: () => api.post<void>('/auth/logout'),
  changePassword: (payload: { oldPassword: string; newPassword: string }) =>
    api.put<void>('/auth/password', payload)
}
