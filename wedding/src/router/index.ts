import { createRouter, createWebHashHistory } from 'vue-router'

const chapter = () => import('@/views/InvitationView.vue')
const letter = () => import('@/views/LetterView.vue')

const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'cover', component: () => import('@/views/CoverView.vue') },
    { path: '/story', name: 'story', component: chapter, meta: { title: '故事叠卡' } },
    { path: '/post', name: 'post', component: chapter, meta: { title: '三城邮局' } },
    { path: '/chat', name: 'chat', component: chapter, meta: { title: '纸上对话' } },
    { path: '/letter', name: 'letter', component: letter, meta: { title: '婚礼请柬' } },
    { path: '/letter/screenshot', name: 'screenshot', component: letter, meta: { title: '婚礼请柬' } },
    { path: '/letter/back', name: 'egg', component: letter, meta: { title: '信里的彩蛋' } },
    { path: '/main/:oldPage?', redirect: { name: 'story' } },
    { path: '/:pathMatch(.*)*', redirect: { name: 'cover' } },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · 我们的婚礼` : '我们的婚礼'
  const boot = document.getElementById('boot')
  if (boot && !boot.classList.contains('is-out')) {
    boot.classList.add('is-out')
    window.setTimeout(() => boot.remove(), 650)
  }
})

export default router
