import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { loadInvitation } from './invitation'
import './styles/index.css'

loadInvitation().then(() => {
  createApp(App).use(router).mount('#app')
}).catch((error: unknown) => {
  document.getElementById('boot')?.remove()
  const notice = document.createElement('p')
  notice.className = 'invitation-unavailable'
  notice.setAttribute('role', 'status')
  notice.textContent = error instanceof Error && error.message === '这封请柬暂不可用'
    ? error.message
    : '暂时无法加载请柬，请刷新重试'
  document.getElementById('app')?.replaceChildren(notice)
})
