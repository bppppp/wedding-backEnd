import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useAuthStore } from '@/stores/auth'

declare module 'vue-router' {
  interface RouteMeta {
    title?: string
    public?: boolean
    landlordOnly?: boolean
    tenantOnly?: boolean
  }
}

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/LoginView.vue'),
    meta: { public: true, title: '登录' }
  },
  {
    path: '/',
    component: () => import('@/layouts/AdminLayout.vue'),
    redirect: '/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'dashboard',
        component: () => import('@/views/DashboardView.vue'),
        meta: { title: '概览' }
      },
      {
        path: 'domains',
        name: 'domains',
        component: () => import('@/views/DomainListView.vue'),
        meta: { title: '域管理', landlordOnly: true }
      },
      {
        path: 'accounts',
        name: 'accounts',
        component: () => import('@/views/AccountListView.vue'),
        meta: { title: '账号管理', landlordOnly: true }
      },
      {
        path: 'domain/settings',
        name: 'domain-settings',
        component: () => import('@/views/DomainSettingsView.vue'),
        meta: { title: '域配置' }
      },
      {
        path: 'domain/invitation',
        name: 'invitation-profiles',
        component: () => import('@/views/InvitationProfilesView.vue'),
        meta: { title: '请柬管理', tenantOnly: true }
      },
      {
        path: 'domain/invitation/:profileId(\\d+)',
        name: 'invitation-config',
        component: () => import('@/views/InvitationConfigView.vue'),
        meta: { title: '编辑请柬', tenantOnly: true }
      },
      {
        path: 'domain/guests',
        name: 'domain-guests',
        component: () => import('@/views/GuestListView.vue'),
        meta: { title: '宾客名单', tenantOnly: true }
      },
      {
        path: 'profile',
        name: 'profile',
        component: () => import('@/views/ProfileView.vue'),
        meta: { title: '个人中心' }
      }
    ]
  },
  { path: '/:pathMatch(.*)*', redirect: '/dashboard' }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

const APP_NAME = 'Wedding Console'

router.beforeEach(async (to) => {
  const auth = useAuthStore()

  if (to.meta.public) {
    return true
  }
  if (!auth.isLoggedIn) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }

  try {
    await auth.ensureSession()
  } catch {
    auth.clearSession()
    return { name: 'login', query: { redirect: to.fullPath } }
  }

  if (to.meta.landlordOnly) {
    if (!auth.isLandlord) {
      ElMessage.warning('该页面仅房东账号可用')
      return { name: 'dashboard' }
    }
    // 管理类页面只属于房东域；若当前在某个租户域，先切回房东域
    if (auth.activeDomainId != null) {
      auth.setActiveDomain(null)
    }
  }

  if (to.meta.tenantOnly && auth.activeDomainId == null) {
    ElMessage.warning('请先在右上角切换到一个租户域')
    return { name: 'dashboard' }
  }
  return true
})

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · ${APP_NAME}` : APP_NAME
})

export default router
