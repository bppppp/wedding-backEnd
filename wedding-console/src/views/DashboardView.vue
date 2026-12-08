<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { CircleCheck, Grid, Plus, User, UserFilled } from '@element-plus/icons-vue'
import { dashboardApi } from '@/api/dashboard'
import { useAuthStore } from '@/stores/auth'
import { useIsMobile } from '@/composables/useMediaQuery'
import type { DashboardSummary, DomainView } from '@/types'
import { coupleName, formatDate, formatDateTime } from '@/utils/format'

const auth = useAuthStore()
const router = useRouter()
const isMobile = useIsMobile()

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

const scopedView = computed(() => auth.isLandlord && auth.activeDomainId != null)

const stats = computed(() => {
  const data = summary.value
  if (!data) {
    return []
  }
  // 选定具体域后，概览只展示当前域（后端也按域返回）
  const domainLabel = auth.inLandlordScope ? '域总数' : '当前域'
  const items = [
    {
      key: 'domain',
      label: domainLabel,
      value: data.domainTotal,
      icon: Grid,
      tone: 'rose'
    },
    { key: 'active', label: '正常域', value: data.activeDomainTotal, icon: CircleCheck, tone: 'green' }
  ]
  if (auth.inLandlordScope) {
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
        <p class="hero__eyebrow">{{ auth.inLandlordScope ? 'LANDLORD CONSOLE' : 'TENANT SPACE' }}</p>
        <h2>{{ greeting }}，{{ auth.displayName }}</h2>
        <p class="hero__desc">
          {{
            auth.inLandlordScope
              ? '你正在以房东身份管理所有组会与域，右上角切换后即可进入任意新人的空间。'
              : scopedView
                ? '你正在以房东身份查看这个域的视角，看到的与这对新人一致。'
                : '这里是属于你们的婚礼域，可以在这里完善新人信息与婚礼安排。'
          }}
        </p>
        <div class="hero__actions">
          <template v-if="auth.inLandlordScope">
            <el-button type="primary" :icon="Plus" @click="router.push('/domains')">
              新建组会
            </el-button>
            <el-button class="ghost" @click="router.push('/accounts')">管理账号</el-button>
          </template>
          <template v-else>
            <el-button type="primary" @click="router.push('/domain/settings')">
              {{ scopedView ? '去配置这个域' : '去配置我的域' }}
            </el-button>
            <el-button class="ghost" @click="router.push('/domain/guests')">宾客名单</el-button>
          </template>
        </div>
      </div>
      <div class="hero__seal" aria-hidden="true">
        <span>W</span>
        <small>DOMAIN</small>
      </div>
    </section>

    <section v-if="stats.length" class="stats">
      <article
        v-for="item in stats"
        :key="item.key"
        class="stat"
        :class="[`stat--${item.tone}`, { 'stat--wide': stats.length === 2 }]"
      >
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
          <el-button v-if="auth.inLandlordScope" text type="primary" @click="router.push('/domains')">
            查看全部
          </el-button>
        </header>
        <div v-loading="loading" class="panel__body">
          <div v-if="isMobile">
            <div v-if="summary?.recentDomains?.length" class="mobile-list">
              <article
                v-for="row in summary.recentDomains"
                :key="row.id"
                class="mobile-card mobile-card--clickable"
                @click="enterDomain(row)"
              >
                <div class="mobile-card__head">
                  <div>
                    <p class="mobile-card__title">{{ row.name }}</p>
                    <p class="mobile-card__sub mono">{{ row.domainKey }}</p>
                  </div>
                  <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'warning'" size="small">
                    {{ row.status === 'ACTIVE' ? '正常' : '停用' }}
                  </el-tag>
                </div>
                <div class="mobile-card__rows">
                  <div class="mobile-card__row">
                    <label>新人</label>
                    <span>{{ coupleName(row) }}</span>
                  </div>
                  <div class="mobile-card__row">
                    <label>婚期</label>
                    <span>{{ formatDate(row.weddingDate) }}</span>
                  </div>
                </div>
              </article>
            </div>
            <div v-else-if="!loading" class="mobile-empty">还没有组会</div>
          </div>
          <el-table
            v-else-if="summary?.recentDomains?.length"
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
            <h3 class="panel__title">{{ auth.inLandlordScope ? '当前空间' : '当前域' }}</h3>
            <p class="panel__desc">
              {{ auth.inLandlordScope ? '房东域 · 全部域' : '右上角可随时切换' }}
            </p>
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
        <div v-else-if="auth.inLandlordScope" class="panel__body current">
          <p class="current__name">房东域</p>
          <p class="current__key mono">全部域 · 管理空间</p>
          <div class="current__rows">
            <div class="current__row">
              <span>域总数</span>
              <strong>{{ summary?.domainTotal ?? 0 }}</strong>
            </div>
            <div class="current__row">
              <span>账号总数</span>
              <strong>{{ summary?.accountTotal ?? 0 }}</strong>
            </div>
            <div class="current__row">
              <span>租户数</span>
              <strong>{{ summary?.tenantTotal ?? 0 }}</strong>
            </div>
          </div>
          <el-button type="primary" plain class="current__action" @click="router.push('/domains')">
            进入域管理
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
  gap: 32px;
  padding: 42px 46px;
  overflow: hidden;
  color: var(--ink);
  background: linear-gradient(120deg, #fffdf8 0%, #f8f5ec 100%);
  border: 1px solid var(--line);
  border-radius: 10px;
  box-shadow: var(--shadow-sm);
}

.hero::before {
  position: absolute;
  inset: 12px;
  pointer-events: none;
  content: "";
  border: 1px solid rgba(166, 135, 91, 0.22);
}

.hero__text {
  position: relative;
  z-index: 1;
  max-width: 620px;
}

.hero__eyebrow {
  margin: 0 0 14px;
  font-size: 9.5px;
  letter-spacing: 0.34em;
  color: var(--brass-deep);
}

.hero h2 {
  margin: 0;
  font-size: 29px;
  font-weight: 500;
  letter-spacing: 0.07em;
  color: var(--ink);
}

.hero__desc {
  max-width: 540px;
  margin: 16px 0 0;
  font-size: 13px;
  line-height: 1.9;
  color: var(--muted);
}

.hero__actions {
  display: flex;
  gap: 12px;
  margin-top: 26px;
}

.hero__actions :deep(.el-button.ghost) {
  color: var(--ink-soft);
  background: transparent;
  border-color: var(--line-strong);
  box-shadow: none;
  letter-spacing: 0.04em;
}

.hero__actions :deep(.el-button.ghost:hover) {
  color: var(--sage-deep);
  border-color: var(--sage);
  background: var(--sage-mist);
}

.hero__seal {
  position: relative;
  z-index: 1;
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 94px;
  height: 94px;
  border: 1px solid rgba(166, 135, 91, 0.5);
  border-radius: 50%;
  box-shadow: inset 0 0 0 4px var(--panel), inset 0 0 0 5px rgba(166, 135, 91, 0.18);
}

.hero__seal span {
  font-family: var(--font-display);
  font-size: 32px;
  line-height: 1;
  color: var(--brass-deep);
}

.hero__seal small {
  margin-top: 6px;
  font-size: 7.5px;
  letter-spacing: 0.26em;
  color: var(--muted);
}

.stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}

.stat {
  display: flex;
  flex-direction: row-reverse;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 20px 22px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 8px;
  box-shadow: var(--shadow-sm);
  transition: border-color 0.2s ease;
}

.stat:hover {
  border-color: var(--line-strong);
}

.stat__icon {
  display: grid;
  place-items: center;
  font-size: 18px;
  color: var(--sage);
}

.stat--gold .stat__icon {
  color: var(--brass);
}

.stat--plum .stat__icon {
  color: var(--muted);
}

.stat__body {
  display: flex;
  flex-direction: column;
}

.stat__label {
  margin: 0;
  font-size: 9.5px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--muted);
}

.stat__value {
  margin: 8px 0 0;
  font-family: Georgia, "Times New Roman", "Songti SC", serif;
  font-size: 30px;
  font-weight: 400;
  line-height: 1;
  letter-spacing: 0.01em;
  color: var(--ink);
}

.stat--wide {
  grid-column: span 2;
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
  font-size: 19px;
  font-weight: 500;
  letter-spacing: 0.03em;
}

.current__key {
  margin: 6px 0 18px;
  color: var(--muted);
}

.current__rows {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  background: var(--paper-2);
  border: 1px solid var(--line);
  border-radius: 4px;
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
  margin-top: 18px;
}

@media (max-width: 900px) {
  .hero {
    padding: 30px 24px;
  }

  .hero h2 {
    font-size: 25px;
  }
}

@media (max-width: 720px) {
  .hero {
    padding: 24px 18px;
  }

  .hero h2 {
    font-size: 22px;
  }

  .hero__seal {
    display: none;
  }

  .stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .stat {
    padding: 16px;
    gap: 8px;
  }

  .stat__value {
    font-size: 26px;
  }

  .stat--wide {
    grid-column: span 1;
  }
}

@media (max-width: 640px) {
  .hero__actions {
    flex-wrap: wrap;
  }

  .hero__actions :deep(.el-button) {
    flex: 1;
    margin-left: 0;
  }

  .grid .panel__head {
    flex-direction: row;
    align-items: flex-start;
  }

  .grid .panel__head .el-button {
    flex: none;
  }

  .current__rows {
    padding: 14px;
  }
}

@media (max-width: 1180px) {
  .stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .grid {
    grid-template-columns: 1fr;
  }
}
</style>
