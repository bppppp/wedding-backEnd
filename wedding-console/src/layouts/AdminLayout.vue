<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  ArrowDown,
  ArrowRight,
  Grid,
  HomeFilled,
  Setting,
  User,
  UserFilled
} from '@element-plus/icons-vue'
import { useAuthStore } from '@/stores/auth'
import DomainSwitcher from '@/components/DomainSwitcher.vue'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const menu = computed(() => {
  const items = [{ path: '/dashboard', title: '概览', icon: HomeFilled }]
  if (auth.isLandlord) {
    items.push({ path: '/domains', title: '域管理', icon: Grid })
    items.push({ path: '/accounts', title: '账号管理', icon: User })
  }
  items.push({ path: '/domain/settings', title: '域配置', icon: Setting })
  items.push({ path: '/profile', title: '个人中心', icon: UserFilled })
  return items
})

const pageTitle = computed(() => (route.meta.title as string | undefined) ?? 'Wedding Console')
const initials = computed(() => (auth.displayName || 'W').slice(0, 1).toUpperCase())

function isActive(path: string) {
  return route.path === path || (path !== '/dashboard' && route.path.startsWith(`${path}/`))
}

async function handleCommand(command: string) {
  if (command === 'profile') {
    await router.push('/profile')
    return
  }
  if (command === 'logout') {
    try {
      await ElMessageBox.confirm('退出后需要重新登录，确定退出吗？', '退出登录', {
        confirmButtonText: '退出',
        cancelButtonText: '取消',
        type: 'warning'
      })
    } catch {
      return
    }
    await auth.logout()
    ElMessage.success('已退出登录')
    await router.replace('/login')
  }
}
</script>

<template>
  <div class="admin-shell">
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-mark">W</div>
        <div class="brand-text">
          <strong>Wedding</strong>
          <span>Console</span>
        </div>
      </div>

      <nav class="nav">
        <router-link
          v-for="item in menu"
          :key="item.path"
          :to="item.path"
          class="nav-item"
          :class="{ active: isActive(item.path) }"
        >
          <el-icon><component :is="item.icon" /></el-icon>
          <span>{{ item.title }}</span>
        </router-link>
      </nav>

      <div class="sidebar-foot">
        <div class="role-card">
          <span class="role-label">{{ auth.isLandlord ? '房东 · 超级账号' : '租户 · 新人' }}</span>
          <span class="role-name">{{ auth.displayName }}</span>
        </div>
      </div>
    </aside>

    <div class="main">
      <header class="topbar">
        <div class="topbar-left">
          <span class="crumb">Wedding Console</span>
          <el-icon class="crumb-sep"><ArrowRight /></el-icon>
          <span class="crumb-current">{{ pageTitle }}</span>
        </div>
        <div class="topbar-right">
          <DomainSwitcher />
          <span class="divider" />
          <el-dropdown trigger="click" @command="handleCommand">
            <button class="user-button" type="button">
              <el-avatar :size="32" class="user-avatar">{{ initials }}</el-avatar>
              <div class="user-meta">
                <strong>{{ auth.displayName }}</strong>
                <span>{{ auth.account?.username }}</span>
              </div>
              <el-icon class="user-arrow"><ArrowDown /></el-icon>
            </button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="profile">个人中心</el-dropdown-item>
                <el-dropdown-item command="logout" divided>退出登录</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </header>

      <main class="content">
        <router-view />
      </main>
    </div>
  </div>
</template>

<style scoped>
.admin-shell {
  display: flex;
  min-height: 100vh;
  background: var(--bg);
}

.sidebar {
  position: sticky;
  top: 0;
  display: flex;
  flex: 0 0 248px;
  flex-direction: column;
  width: 248px;
  height: 100vh;
  color: #efe7e4;
  background: linear-gradient(180deg, #272123 0%, #1c1819 100%);
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 26px 24px 22px;
}

.brand-mark {
  display: grid;
  width: 40px;
  height: 40px;
  place-items: center;
  font-family: var(--font-display);
  font-size: 20px;
  color: #fff;
  background: linear-gradient(135deg, #c9627a, #9c3f55);
  border-radius: 12px;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.18);
}

.brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
}

.brand-text strong {
  font-family: var(--font-display);
  font-size: 17px;
  font-weight: 600;
  letter-spacing: 0.06em;
}

.brand-text span {
  font-size: 10px;
  letter-spacing: 0.3em;
  text-transform: uppercase;
  color: rgba(239, 231, 228, 0.52);
}

.nav {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 4px;
  padding: 8px 14px;
}

.nav-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  font-size: 13.5px;
  color: rgba(239, 231, 228, 0.66);
  border-radius: 10px;
  transition: background 0.18s ease, color 0.18s ease;
}

.nav-item:hover {
  color: #fff;
  background: rgba(255, 255, 255, 0.06);
}

.nav-item.active {
  color: #fff;
  background: rgba(201, 98, 122, 0.18);
}

.nav-item.active::before {
  position: absolute;
  left: -14px;
  top: 50%;
  width: 3px;
  height: 18px;
  content: "";
  background: #c9627a;
  border-radius: 0 3px 3px 0;
  transform: translateY(-50%);
}

.nav-item .el-icon {
  font-size: 16px;
}

.sidebar-foot {
  padding: 16px;
}

.role-card {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 12px 14px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
}

.role-label {
  font-size: 10.5px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: rgba(239, 231, 228, 0.5);
}

.role-name {
  font-size: 13px;
  color: #fff;
}

.main {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.topbar {
  position: sticky;
  top: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  height: 72px;
  padding: 0 28px;
  background: rgba(255, 253, 252, 0.88);
  border-bottom: 1px solid var(--line);
  backdrop-filter: blur(10px);
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.crumb {
  font-size: 12px;
  letter-spacing: 0.06em;
  color: var(--muted);
  white-space: nowrap;
}

.crumb-sep {
  font-size: 9px;
  color: #c9bdb8;
}

.crumb-current {
  font-size: 14px;
  font-weight: 600;
  color: var(--ink);
  white-space: nowrap;
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 16px;
}

.divider {
  width: 1px;
  height: 26px;
  background: var(--line);
}

.user-button {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 6px;
  cursor: pointer;
  background: transparent;
  border: 0;
  border-radius: 10px;
  transition: background 0.18s ease;
}

.user-button:hover {
  background: #f7f1ee;
}

.user-avatar {
  font-size: 13px;
  color: #fff;
  background: linear-gradient(135deg, #c9627a, #8f374b);
}

.user-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  line-height: 1.2;
}

.user-meta strong {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
}

.user-meta span {
  font-size: 11px;
  color: var(--muted);
}

.user-arrow {
  font-size: 12px;
  color: var(--muted);
}

.content {
  padding: 24px 28px 44px;
}

@media (max-width: 1080px) {
  .sidebar {
    flex-basis: 76px;
    width: 76px;
  }

  .brand {
    justify-content: center;
    padding: 26px 0 22px;
  }

  .brand-text,
  .nav-item span,
  .role-card {
    display: none;
  }

  .nav-item {
    justify-content: center;
    padding: 12px 0;
  }

  .sidebar-foot {
    display: none;
  }

  .content {
    padding: 20px;
  }
}

@media (max-width: 720px) {
  .topbar {
    height: auto;
    padding: 12px 16px;
    flex-wrap: wrap;
  }

  .domain-chip,
  .user-meta {
    display: none;
  }
}
</style>
