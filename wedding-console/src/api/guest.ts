import { api } from './http'
import type { GuestPayload, GuestView } from '@/types'

export const guestApi = {
  list: (domainId: number) => api.get<GuestView[]>(`/domains/${domainId}/guests`),
  create: (domainId: number, payload: GuestPayload) =>
    api.post<GuestView>(`/domains/${domainId}/guests`, payload),
  update: (domainId: number, guestId: number, payload: GuestPayload) =>
    api.put<GuestView>(`/domains/${domainId}/guests/${guestId}`, payload),
  remove: (domainId: number, guestId: number) =>
    api.delete<void>(`/domains/${domainId}/guests/${guestId}`)
}
