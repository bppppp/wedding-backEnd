<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  ArrowDown,
  ArrowRight,
  Grid,
  HomeFilled,
  Setting,
  Tickets,
  User,
  UserFilled
} from '@element-plus/icons-vue'
import { useAuthStore } from '@/stores/auth'
import DomainSwitcher from '@/components/DomainSwitcher.vue'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

/**
 * 菜单由「当前所在域」决定：
 * - 房东域（房东未选具体域）：管理能力（域管理 / 账号管理）
 * - 租户域：只保留该域内的能力（域配置 / 宾客名单）
 */
const menu = computed(() => {
  if (auth.inLandlordScope) {
    return [
      { path: '/dashboard', title: '概览', icon: HomeFilled },
      { path: '/domains', title: '域管理', icon: Grid },
      { path: '/accounts', title: '账号管理', icon: User },
      { path: '/domain/settings', title: '域配置', icon: Setting },
      { path: '/profile', title: '个人中心', icon: UserFilled }
    ]
  }
  return [
    { path: '/dashboard', title: '概览', icon: HomeFilled },
    { path: '/domain/settings', title: '域配置', icon: Setting },
    { path: '/domain/guests', title: '宾客名单', icon: Tickets },
    { path: '/profile', title: '个人中心', icon: UserFilled }
  ]
})

const pageTitle = computed(() => (route.meta.title as string | undefined) ?? 'Wedding Console')
const initials = computed(() => (auth.displayName || 'W').slice(0, 1).toUpperCase())

function isActive(path: string) {
  return route.path === path || (path !== '/dashboard' && route.path.startsWith(`${path}/`))
}

// 域切换后，若当前页面在新域下不可见，则回到概览
watch(
  () => auth.activeDomainId,
  (domainId) => {
    if (domainId != null && route.meta.landlordOnly) {
      router.replace('/dashboard')
    }
    if (domainId == null && route.meta.tenantOnly) {
      router.replace('/dashboard')
    }
  }
)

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
  background: var(--paper);
}

.sidebar {
  position: sticky;
  top: 0;
  display: flex;
  flex: 0 0 248px;
  flex-direction: column;
  width: 248px;
  height: 100vh;
  overflow: hidden;
  color: var(--ink);
  background: #fbf9f3;
  border-right: 1px solid var(--line);
}

.brand {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 28px 0 22px;
  margin: 0 22px;
  border-bottom: 1px solid var(--line);
}

.brand-mark {
  display: grid;
  width: 38px;
  height: 38px;
  place-items: center;
  font-family: var(--font-display);
  font-size: 23px;
  font-weight: 500;
  line-height: 1;
  color: var(--brass-deep);
  background: transparent;
  border: 1px solid var(--brass);
  border-radius: 2px;
}

.brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.1;
}

.brand-text strong {
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 500;
  letter-spacing: 0.02em;
  color: var(--ink);
}

.brand-text span {
  font-size: 9px;
  letter-spacing: 0.34em;
  text-transform: uppercase;
  color: var(--muted);
}

.nav {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  padding: 18px 14px;
}

.nav-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 10px 12px;
  font-size: 13px;
  letter-spacing: 0.02em;
  color: var(--ink-soft);
  border-radius: 2px;
  transition: background 0.2s ease, color 0.2s ease;
}

.nav-item:hover {
  color: var(--sage-deep);
  background: var(--paper-2);
}

.nav-item.active {
  color: var(--sage-deep);
  background: var(--sage-soft);
}

.nav-item.active::before {
  position: absolute;
  left: 0;
  top: 50%;
  width: 2px;
  height: 16px;
  content: "";
  background: var(--sage);
  transform: translateY(-50%);
}

.nav-item .el-icon {
  font-size: 15px;
}

.sidebar-foot {
  padding: 0 22px 22px;
}

.role-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 16px;
  border-top: 1px solid var(--line);
}

.role-label {
  font-size: 9px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--muted);
}

.role-name {
  font-size: 13px;
  color: var(--ink);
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
  height: 68px;
  padding: 0 32px;
  background: rgba(244, 241, 234, 0.9);
  border-bottom: 1px solid var(--line);
  backdrop-filter: blur(12px);
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}

.crumb {
  font-size: 9.5px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--muted);
  white-space: nowrap;
}

.crumb-sep {
  font-size: 8px;
  color: var(--line-strong);
}

.crumb-current {
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0.04em;
  color: var(--ink);
  white-space: nowrap;
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 18px;
}

.divider {
  width: 1px;
  height: 24px;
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
  border-radius: 4px;
  transition: background 0.18s ease;
}

.user-button:hover {
  background: rgba(75, 86, 69, 0.06);
}

.user-avatar {
  font-family: var(--font-display);
  font-size: 15px;
  color: var(--cream);
  background: var(--olive);
}

.user-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  line-height: 1.25;
}

.user-meta strong {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--ink);
}

.user-meta span {
  font-size: 10.5px;
  color: var(--muted);
}

.user-arrow {
  font-size: 11px;
  color: var(--muted);
}

.content {
  padding: 28px 32px 48px;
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

  .user-meta {
    display: none;
  }
}
</style>
