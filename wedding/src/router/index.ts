import { createRouter, createWebHashHistory } from 'vue-router'
import { adjacentChapter, chapterEnabled, sectionText } from '@/invitation'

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
    { path: '/letter/back', name: 'egg', component: letter, meta: { title: '末尾彩蛋' } },
    { path: '/main/:oldPage?', redirect: { name: 'story' } },
    { path: '/:pathMatch(.*)*', redirect: { name: 'cover' } },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

router.beforeEach((to) => {
  const chapter = to.name
  if ((chapter === 'story' || chapter === 'post' || chapter === 'chat' || chapter === 'egg') && !chapterEnabled(chapter)) {
    return { name: adjacentChapter(chapter, chapter === 'egg' ? -1 : 1),
      query: chapter === 'egg' ? { ...to.query, read: '1' } : to.query }
  }
})

router.afterEach((to) => {
  const title = sectionText('basics', 'pageTitle', '我们的婚礼')
  const section = to.name === 'egg' ? 'back' : String(to.name)
  const chapterTitle = section === 'story' || section === 'chat'
    ? to.meta.title
    : to.meta.title ? sectionText(section, 'title', String(to.meta.title)) : ''
  document.title = chapterTitle ? `${chapterTitle} · ${title}` : title
  const boot = document.getElementById('boot')
  if (boot && !boot.classList.contains('is-out')) {
    boot.classList.add('is-out')
    window.setTimeout(() => boot.remove(), 650)
  }
})

export default router
