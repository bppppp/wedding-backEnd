import { api } from './http'

export interface InvitationItem {
  id: string
  fields: Record<string, string>
  poses?: InvitationPose[] | null
}

export interface InvitationPose {
  id: string
  image: string
  line: string
}

export interface InvitationConfig {
  sections: Record<string, Record<string, string | boolean>>
  lists: Record<string, InvitationItem[]>
}

export interface InvitationProfileSummary {
  id: number
  name: string
  version: number
  published: boolean
  updatedAt: string
}

export interface InvitationProfile {
  summary: InvitationProfileSummary
  config: InvitationConfig
}

const profilesPath = (domainId: number) => `/domains/${domainId}/invitation/profiles`

export const invitationApi = {
  list: (domainId: number) => api.get<InvitationProfileSummary[]>(profilesPath(domainId)),
  create: (domainId: number, name: string) => api.post<InvitationProfileSummary>(profilesPath(domainId), { name }),
  get: (domainId: number, profileId: number) =>
    api.get<InvitationProfile>(`${profilesPath(domainId)}/${profileId}`),
  save: (domainId: number, profileId: number, data: { name: string; version: number; config: InvitationConfig }) =>
    api.put<InvitationProfileSummary>(`${profilesPath(domainId)}/${profileId}`, data),
  publish: (domainId: number, profileId: number) =>
    api.put<InvitationProfileSummary>(`${profilesPath(domainId)}/${profileId}/published`),
  remove: (domainId: number, profileId: number) => api.delete<void>(`${profilesPath(domainId)}/${profileId}`),
  uploadImage(domainId: number, file: File) {
    const data = new FormData()
    data.append('file', file)
    return api.post<{ url: string }>(`/domains/${domainId}/invitation/images`, data)
  }
}
