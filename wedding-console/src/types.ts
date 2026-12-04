/** 后端返回的数据结构（与 com.wedding.back.* 的 view/record 对应）。 */

export type Role = 'LANDLORD' | 'TENANT'
export type AccountStatus = 'ACTIVE' | 'DISABLED'
export type DomainStatus = 'ACTIVE' | 'SUSPENDED'

export interface DomainView {
  id: number
  domainKey: string
  name: string
  groomName?: string | null
  brideName?: string | null
  weddingDate?: string | null
  venue?: string | null
  status: DomainStatus
  remark?: string | null
  accountCount: number
  createdAt: string
  updatedAt: string
}

export interface AccountView {
  id: number
  username: string
  displayName?: string | null
  role: Role
  status: AccountStatus
  lastLoginAt?: string | null
  createdAt: string
  domainIds: number[]
}

export interface SessionView {
  account: AccountView
  domains: DomainView[]
  activeDomainId?: number | null
}

export interface LoginResult {
  token: string
  session: SessionView
}

export interface DashboardSummary {
  domainTotal: number
  activeDomainTotal: number
  accountTotal?: number
  tenantTotal?: number
  recentDomains: DomainView[]
  currentDomain?: DomainView
}

export interface PageResult<T> {
  items: T[]
  total: number
  page: number
  size: number
}

/** 域宾客白名单：姓名在域内唯一，作为名单的 key。 */
export interface GuestView {
  id: number
  domainId: number
  name: string
  phone?: string | null
  remark?: string | null
  createdAt: string
  updatedAt: string
}

export interface GuestPayload {
  name: string
  phone?: string
  remark?: string
}

export interface LoginPayload {
  username: string
  password: string
}

export interface DomainCreatePayload {
  name: string
  domainKey?: string
  groomName?: string
  brideName?: string
  weddingDate?: string
  venue?: string
  remark?: string
  openTenantAccount?: boolean
  tenantUsername?: string
  tenantPassword?: string
  tenantDisplayName?: string
}

export interface DomainUpdatePayload {
  name?: string
  groomName?: string
  brideName?: string
  weddingDate?: string
  venue?: string
  remark?: string
  status?: DomainStatus
}

export interface AccountCreatePayload {
  username: string
  password: string
  displayName?: string
  role: Role
  status?: AccountStatus
  domainIds?: number[]
}

export interface AccountUpdatePayload {
  displayName?: string
  role: Role
  status: AccountStatus
  domainIds?: number[]
}

export interface AccountQuery {
  keyword?: string
  role?: Role | ''
  status?: AccountStatus | ''
  page?: number
  size?: number
}
