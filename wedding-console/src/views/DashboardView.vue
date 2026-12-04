<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { CircleCheck, Grid, Plus, User, UserFilled } from '@element-plus/icons-vue'
import { dashboardApi } from '@/api/dashboard'
import { useAuthStore } from '@/stores/auth'
import type { DashboardSummary, DomainView } from '@/types'
import { coupleName, formatDate, formatDateTime } from '@/utils/format'

const auth = useAuthStore()
const router = useRouter()

const loading = ref(false)
const summary = ref<DashboardSummary | null>(null)

const greeting = computed(() => {
  const hour = new Date().getHours()
  if (hour < 6) return '夜深了'
  if (hour < 11) return '早上好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
})

const stats = computed(() => {
  const data = summary.value
  if (!data) {
    return []
  }
  const items = [
    {
      key: 'domain',
      label: auth.isLandlord ? '域总数' : '我的域',
      value: data.domainTotal,
      icon: Grid,
      tone: 'rose'
    },
    { key: 'active', label: '正常域', value: data.activeDomainTotal, icon: CircleCheck, tone: 'green' }
  ]
  if (auth.isLandlord) {
    items.push({
      key: 'account',
      label: '账号总数',
      value: data.accountTotal ?? 0,
      icon: User,
      tone: 'gold'
    })
    items.push({
      key: 'tenant',
      label: '租户数',
      value: data.tenantTotal ?? 0,
      icon: UserFilled,
      tone: 'plum'
    })
  }
  return items
})

const currentDomain = computed(() => summary.value?.currentDomain ?? auth.activeDomain ?? null)

async function load() {
  if (!auth.isLoggedIn) {
    return
  }
  loading.value = true
  try {
    summary.value = await dashboardApi.summary()
  } catch {
    // 拦截器已提示
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(() => auth.activeDomainId, load)

function enterDomain(domain: DomainView) {
  auth.setActiveDomain(domain.id)
  router.push('/domain/settings')
}
</script>

<template>
  <div class="page">
    <section class="hero">
      <div class="hero__text">
        <p class="hero__eyebrow">{{ auth.isLandlord ? 'LANDLORD CONSOLE' : 'TENANT SPACE' }}</p>
        <h2>{{ greeting }}，{{ auth.displayName }}</h2>
        <p class="hero__desc">
          {{
            auth.isLandlord
              ? '你正在以房东身份管理所有组会与域，右上角切换后即可进入任意新人的空间。'
              : '这里是属于你们的婚礼域，可以在这里完善新人信息与婚礼安排。'
          }}
        </p>
        <div class="hero__actions">
          <el-button
            v-if="auth.isLandlord"
            type="primary"
            :icon="Plus"
            @click="router.push('/domains')"
          >
            新建组会
          </el-button>
          <el-button v-else type="primary" @click="router.push('/domain/settings')">
            去配置我的域
          </el-button>
          <el-button v-if="auth.isLandlord" class="ghost" @click="router.push('/accounts')">
            管理账号
          </el-button>
        </div>
      </div>
      <div class="hero__seal" aria-hidden="true">
        <span>W</span>
        <small>DOMAIN</small>
      </div>
    </section>

    <section v-if="stats.length" class="stats">
      <article v-for="item in stats" :key="item.key" class="stat" :class="`stat--${item.tone}`">
        <div class="stat__icon">
          <el-icon><component :is="item.icon" /></el-icon>
        </div>
        <div class="stat__body">
          <p class="stat__label">{{ item.label }}</p>
          <p class="stat__value">{{ item.value }}</p>
        </div>
      </article>
    </section>

    <section class="grid">
      <article class="panel">
        <header class="panel__head">
          <div>
            <h3 class="panel__title">最近的组会</h3>
            <p class="panel__desc">一个组会 = 一个域 = 一对新人</p>
          </div>
          <el-button v-if="auth.isLandlord" text type="primary" @click="router.push('/domains')">
            查看全部
          </el-button>
        </header>
        <div v-loading="loading" class="panel__body">
          <el-table
            v-if="summary?.recentDomains?.length"
            :data="summary.recentDomains"
            class="recent-table"
            @row-click="enterDomain"
          >
            <el-table-column label="组会" min-width="180">
              <template #default="{ row }">
                <div class="cell-main">{{ row.name }}</div>
                <div class="cell-sub mono">{{ row.domainKey }}</div>
              </template>
            </el-table-column>
            <el-table-column label="新人" min-width="150">
              <template #default="{ row }">{{ coupleName(row) }}</template>
            </el-table-column>
            <el-table-column label="婚期" width="120">
              <template #default="{ row }">{{ formatDate(row.weddingDate) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="92">
              <template #default="{ row }">
                <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'warning'" size="small">
                  {{ row.status === 'ACTIVE' ? '正常' : '停用' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="创建时间" width="150">
              <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
            </el-table-column>
          </el-table>
          <el-empty v-else-if="!loading" :image-size="76" description="还没有组会">
            <el-button v-if="auth.isLandlord" type="primary" plain @click="router.push('/domains')">
              去创建第一个组会
            </el-button>
          </el-empty>
        </div>
      </article>

      <article class="panel">
        <header class="panel__head">
          <div>
            <h3 class="panel__title">当前域</h3>
            <p class="panel__desc">右上角可随时切换</p>
          </div>
        </header>
        <div v-if="currentDomain" class="panel__body current">
          <p class="current__name">{{ currentDomain.name }}</p>
          <p class="current__key mono">{{ currentDomain.domainKey }}</p>
          <div class="current__rows">
            <div class="current__row">
              <span>新人</span>
              <strong>{{ coupleName(currentDomain) }}</strong>
            </div>
            <div class="current__row">
              <span>婚期</span>
              <strong>{{ formatDate(currentDomain.weddingDate) }}</strong>
            </div>
            <div class="current__row">
              <span>场地</span>
              <strong>{{ currentDomain.venue || '待定' }}</strong>
            </div>
            <div class="current__row">
              <span>可访问账号</span>
              <strong>{{ currentDomain.accountCount }} 个</strong>
            </div>
            <div class="current__row">
              <span>状态</span>
              <el-tag :type="currentDomain.status === 'ACTIVE' ? 'success' : 'warning'" size="small">
                {{ currentDomain.status === 'ACTIVE' ? '正常' : '停用' }}
              </el-tag>
            </div>
          </div>
          <el-button type="primary" plain class="current__action" @click="router.push('/domain/settings')">
            进入域配置
          </el-button>
        </div>
        <div v-else class="panel__body">
          <el-empty :image-size="70" description="暂无可访问的域" />
        </div>
      </article>
    </section>
  </div>
</template>

<style scoped>
.hero {
  position: relative;
  display: flex;
  justify-content: space-between;
  gap: 24px;
  padding: 34px 38px;
  overflow: hidden;
  color: #f8f1ee;
  background: linear-gradient(118deg, #2a2225 0%, #3a2b2f 58%, #4a3037 100%);
  border-radius: 20px;
  box-shadow: var(--shadow-md);
}

.hero::after {
  position: absolute;
  right: -70px;
  bottom: -130px;
  width: 340px;
  height: 340px;
  content: "";
  background: radial-gradient(circle, rgba(201, 98, 122, 0.34), transparent 66%);
  border-radius: 50%;
}

.hero__text {
  position: relative;
  z-index: 1;
  max-width: 620px;
}

.hero__eyebrow {
  margin: 0 0 12px;
  font-size: 10px;
  letter-spacing: 0.3em;
  color: rgba(248, 241, 238, 0.45);
}

.hero h2 {
  margin: 0;
  font-size: 26px;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.hero__desc {
  max-width: 560px;
  margin: 14px 0 0;
  font-size: 13.5px;
  line-height: 1.8;
  color: rgba(248, 241, 238, 0.62);
}

.hero__actions {
  display: flex;
  gap: 10px;
  margin-top: 24px;
}

.hero__actions :deep(.el-button.ghost) {
  color: #f0dfd9;
  background: rgba(255, 255, 255, 0.06);
  border-color: rgba(255, 255, 255, 0.18);
}

.hero__actions :deep(.el-button.ghost:hover) {
  color: #fff;
  background: rgba(255, 255, 255, 0.12);
  border-color: rgba(255, 255, 255, 0.28);
}

.hero__seal {
  position: relative;
  z-index: 1;
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 96px;
  height: 96px;
  border: 1px solid rgba(231, 201, 166, 0.3);
  border-radius: 50%;
}

.hero__seal span {
  font-family: var(--font-display);
  font-size: 30px;
  line-height: 1;
  color: #e7c9a6;
}

.hero__seal small {
  margin-top: 6px;
  font-size: 8px;
  letter-spacing: 0.24em;
  color: rgba(231, 201, 166, 0.6);
}

.stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}

.stat {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 20px 22px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 16px;
  box-shadow: var(--shadow-sm);
}

.stat__icon {
  display: grid;
  width: 42px;
  height: 42px;
  place-items: center;
  font-size: 19px;
  border-radius: 12px;
}

.stat--rose .stat__icon {
  color: #b04860;
  background: #f8edef;
}

.stat--green .stat__icon {
  color: #4c8a63;
  background: #eef6f0;
}

.stat--gold .stat__icon {
  color: #a5793d;
  background: #f8f2e7;
}

.stat--plum .stat__icon {
  color: #7b5a86;
  background: #f4eef6;
}

.stat__label {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}

.stat__value {
  margin: 2px 0 0;
  font-size: 24px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: 0.02em;
}

.grid {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) minmax(300px, 0.9fr);
  gap: 18px;
  align-items: start;
}

.cell-main {
  font-weight: 500;
  color: var(--ink);
}

.cell-sub {
  color: var(--muted);
}

.recent-table :deep(.el-table__row) {
  cursor: pointer;
}

.current__name {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}

.current__key {
  margin: 4px 0 16px;
  color: var(--muted);
}

.current__rows {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  background: #fbf7f5;
  border: 1px solid #f2eae6;
  border-radius: 12px;
}

.current__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
}

.current__row span {
  color: var(--muted);
}

.current__row strong {
  font-weight: 500;
  text-align: right;
}

.current__action {
  width: 100%;
  margin-top: 16px;
}

@media (max-width: 1180px) {
  .stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 720px) {
  .hero {
    padding: 26px 22px;
  }

  .hero__seal {
    display: none;
  }

  .stats {
    grid-template-columns: 1fr;
  }
}
</style>
