import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { authApi } from '@/api/auth'
import { DOMAIN_KEY, TOKEN_KEY } from '@/constants'
import type { AccountView, DomainView, SessionView } from '@/types'

function readStoredDomain(): number | null {
  const raw = localStorage.getItem(DOMAIN_KEY)
  if (!raw) {
    return null
  }
  const id = Number(raw)
  return Number.isFinite(id) && id > 0 ? id : null
}

/**
 * 登录态与「当前域」。
 *
 * <p>当前域决定 X-Domain-Id 请求头：右上角切换后，所有域内接口都按新域访问。
 */
export const useAuthStore = defineStore('auth', () => {
  const token = ref(localStorage.getItem(TOKEN_KEY) ?? '')
  const account = ref<AccountView | null>(null)
  const domains = ref<DomainView[]>([])
  const activeDomainId = ref<number | null>(readStoredDomain())
  const initialized = ref(false)

  const isLandlord = computed(() => account.value?.role === 'LANDLORD')
  const isLoggedIn = computed(() => Boolean(token.value))
  /** 房东未选择具体域时处于「房东域」（管理空间） */
  const inLandlordScope = computed(() => isLandlord.value && activeDomainId.value === null)
  const activeDomain = computed(
    () => domains.value.find((domain) => domain.id === activeDomainId.value) ?? null
  )
  const displayName = computed(
    () => account.value?.displayName || account.value?.username || '未登录'
  )

  function setActiveDomain(id: number | null) {
    activeDomainId.value = id
    if (id == null) {
      localStorage.removeItem(DOMAIN_KEY)
    } else {
      localStorage.setItem(DOMAIN_KEY, String(id))
    }
  }

  function applySession(session: SessionView) {
    account.value = session.account
    domains.value = session.domains ?? []
    const stored = activeDomainId.value
    const stillValid = stored != null && domains.value.some((domain) => domain.id === stored)
    const serverActive =
      session.activeDomainId != null &&
      domains.value.some((domain) => domain.id === session.activeDomainId)

    let next: number | null
    if (stillValid) {
      next = stored
    } else if (serverActive) {
      next = session.activeDomainId ?? null
    } else if (session.account.role === 'LANDLORD') {
      // 房东没有指定域时回到房东域（管理空间）
      next = null
    } else {
      next = domains.value[0]?.id ?? null
    }
    setActiveDomain(next)
  }

  async function login(username: string, password: string) {
    const result = await authApi.login({ username, password })
    token.value = result.token
    localStorage.setItem(TOKEN_KEY, result.token)
    applySession(result.session)
    initialized.value = true
  }

  async function ensureSession(force = false) {
    if (!token.value) {
      initialized.value = true
      return null
    }
    if (initialized.value && !force && account.value) {
      return account.value
    }
    const session = await authApi.me()
    applySession(session)
    initialized.value = true
    return account.value
  }

  function clearSession() {
    token.value = ''
    account.value = null
    domains.value = []
    activeDomainId.value = null
    initialized.value = false
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(DOMAIN_KEY)
  }

  async function logout() {
    try {
      await authApi.logout()
    } catch {
      // 无状态凭证，接口失败也不影响本地退出
    }
    clearSession()
  }

  return {
    token,
    account,
    domains,
    activeDomainId,
    activeDomain,
    displayName,
    isLandlord,
    inLandlordScope,
    isLoggedIn,
    initialized,
    login,
    ensureSession,
    setActiveDomain,
    clearSession,
    logout
  }
})
