import { createRouter, createWebHashHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import TabLayout from '@/layouts/TabLayout.vue'

declare module 'vue-router' {
  interface RouteMeta {
    title?: string
    tab?: boolean
    cover?: boolean
  }
}

const routes: RouteRecordRaw[] = [
  // 首屏：沉浸式全屏 3D 请柬封面，不套 TabLayout、不显示 TabBar
  {
    path: '/',
    name: 'cover',
    component: () => import('@/views/CoverView.vue'),
    meta: { title: '我们的婚礼', cover: true },
  },
  {
    path: '/main',
    component: TabLayout,
    redirect: '/main/home',
    children: [
      {
        path: 'home',
        name: 'home',
        component: () => import('@/views/HomeView.vue'),
        meta: { title: '首页', tab: true },
      },
      {
        path: 'schedule',
        name: 'schedule',
        component: () => import('@/views/ScheduleView.vue'),
        meta: { title: '日程', tab: true },
      },
      {
        path: 'gallery',
        name: 'gallery',
        component: () => import('@/views/GalleryView.vue'),
        meta: { title: '相册', tab: true },
      },
      {
        path: 'mine',
        name: 'mine',
        component: () => import('@/views/MineView.vue'),
        meta: { title: '我的', tab: true },
      },
    ],
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
  },
]

const router = createRouter({
  // hash 模式：静态托管 / 内嵌 WebView / 子路径部署都无需服务端 rewrite
  history: createWebHashHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

router.afterEach((to) => {
  const isCover = Boolean(to.meta.cover)
  document.documentElement.classList.toggle('cover-mode', isCover)
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', isCover ? '#f7f1e7' : '#fdf8f3')

  // 直接进入主框架（非首屏路由）时，封面组件不会挂载，需在这里收掉启动遮罩
  if (!isCover) {
    const boot = document.getElementById('boot')
    if (boot) {
      boot.classList.add('is-out')
      window.setTimeout(() => boot.remove(), 650)
    }
  }

  const title = to.meta.title
  document.title = isCover || !title || title === '首页' ? '我们的婚礼' : `${title} · 我们的婚礼`
})

export default router
