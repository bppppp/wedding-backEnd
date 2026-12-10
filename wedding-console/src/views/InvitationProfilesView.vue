<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { domainApi } from '@/api/domain'
import { invitationApi, type InvitationProfileSummary } from '@/api/invitation'
import { useAuthStore } from '@/stores/auth'
import type { DomainView } from '@/types'
import { formatDateTime } from '@/utils/format'

const auth = useAuthStore()
const router = useRouter()
const details = ref<DomainView>()
const profiles = ref<InvitationProfileSummary[]>([])
const loading = ref(false)
const failed = ref(false)
const busy = ref(false)
const createOpen = ref(false)
const newName = ref('')
let request = 0

const readOnly = computed(() => !auth.isLandlord && details.value?.status === 'SUSPENDED')
const guestUrl = computed(() => {
  const base = import.meta.env.VITE_INVITATION_URL || (import.meta.env.DEV ? 'http://127.0.0.1:5190/' : '')
  if (!base || details.value?.status !== 'ACTIVE' || !profiles.value.some(profile => profile.published)) return ''
  const url = new URL(base, window.location.origin)
  url.searchParams.set('domain', details.value.domainKey)
  url.hash = '/'
  return url.href
})

async function load(domainId = auth.activeDomainId) {
  const sequence = ++request
  failed.value = false
  loading.value = Boolean(domainId)
  if (domainId === null) return
  try {
    const [list, domain] = await Promise.all([invitationApi.list(domainId), domainApi.get(domainId)])
    if (sequence !== request) return
    profiles.value = list
    details.value = domain
  } catch {
    if (sequence === request) failed.value = true
  } finally {
    if (sequence === request) loading.value = false
  }
}

watch(() => auth.activeDomainId, domainId => {
  details.value = undefined
  profiles.value = []
  createOpen.value = false
  void load(domainId)
}, { immediate: true })

function openCreate() {
  newName.value = ''
  createOpen.value = true
}

async function create() {
  const domainId = auth.activeDomainId
  const name = newName.value.trim()
  if (!domainId || !name || busy.value || readOnly.value) return
  busy.value = true
  try {
    const created = await invitationApi.create(domainId, name)
    if (domainId !== auth.activeDomainId) return
    createOpen.value = false
    await router.push({ name: 'invitation-config', params: { profileId: created.id } })
  } catch {
    // The request interceptor displays the API error.
  } finally {
    busy.value = false
  }
}

async function publish(profile: InvitationProfileSummary) {
  const domainId = auth.activeDomainId
  if (!domainId || busy.value || readOnly.value || profile.published) return
  busy.value = true
  try {
    await invitationApi.publish(domainId, profile.id)
    if (domainId !== auth.activeDomainId) return
    ElMessage.success(`「${profile.name}」已生效`)
    await load(domainId)
  } catch {
    // The request interceptor displays the API error.
  } finally {
    busy.value = false
  }
}

async function remove(profile: InvitationProfileSummary) {
  const domainId = auth.activeDomainId
  if (!domainId || busy.value || readOnly.value) return
  try {
    await ElMessageBox.confirm(
      profile.published
        ? `删除「${profile.name}」后，宾客链接将显示域的基础请柬，直到另一份配置生效。`
        : `确定删除「${profile.name}」？`,
      '删除请柬配置',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  if (domainId !== auth.activeDomainId || busy.value) return
  busy.value = true
  try {
    await invitationApi.remove(domainId, profile.id)
    if (domainId !== auth.activeDomainId) return
    ElMessage.success('已删除请柬配置')
    await load(domainId)
  } catch {
    // The request interceptor displays the API error.
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h2>请柬管理</h2>
        <p v-if="details">{{ details.name }} · 宾客链接展示已生效的请柬</p>
      </div>
      <div v-if="details" class="toolbar">
        <a v-if="guestUrl" class="guest-link" :href="guestUrl" target="_blank" rel="noopener">打开宾客请柬 ↗</a>
        <el-button type="primary" :icon="Plus" :disabled="readOnly || busy || loading" @click="openCreate">新建配置</el-button>
      </div>
    </header>

    <section class="panel" v-loading="loading">
      <div class="panel__body">
        <el-alert v-if="readOnly" type="warning" :closable="false" show-icon title="当前域已停用，配置只读" />
        <el-empty v-if="failed" description="暂时无法加载请柬配置">
          <el-button @click="load()">重试</el-button>
        </el-empty>
        <el-empty v-else-if="!loading && !profiles.length"
          :description="details ? '还没有请柬配置' : '请先选择一个婚礼域'" />
        <ul v-else class="profile-list">
          <li v-for="profile in profiles" :key="profile.id" class="profile-row" :class="{ 'is-published': profile.published }">
            <div class="profile-row__info">
              <h3>{{ profile.name }}</h3>
              <small>更新于 {{ formatDateTime(profile.updatedAt) }}</small>
            </div>
            <div class="profile-row__actions">
              <RouterLink class="edit-link" :to="{ name: 'invitation-config', params: { profileId: profile.id } }">
                {{ readOnly ? '查看' : '编辑' }}
              </RouterLink>
              <el-button :type="profile.published ? 'success' : 'primary'"
                :plain="profile.published" :disabled="profile.published || readOnly || busy || loading"
                @click="publish(profile)">{{ profile.published ? '已生效' : '生效' }}</el-button>
              <el-button type="danger" link :disabled="readOnly || busy" @click="remove(profile)">删除</el-button>
            </div>
          </li>
        </ul>
      </div>
    </section>

    <el-dialog v-model="createOpen" title="新建请柬配置" width="min(440px, calc(100% - 32px))"
      :close-on-click-modal="!busy" :close-on-press-escape="!busy" :show-close="!busy">
      <el-form label-position="top" @submit.prevent="create">
        <el-form-item label="配置名称" required>
          <el-input v-model="newName" maxlength="80" placeholder="输入配置名称" />
        </el-form-item>
        <div class="create-actions">
          <el-button :disabled="busy" @click="createOpen = false">取消</el-button>
          <el-button native-type="submit" type="primary" :loading="busy" :disabled="!newName.trim()">创建</el-button>
        </div>
      </el-form>
    </el-dialog>
  </div>
</template>

<style scoped>
.guest-link, .edit-link { color: var(--sage-deep); font-size: 14px; }
.profile-list { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
.el-alert + .profile-list { margin-top: 12px; }
.profile-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: 6px;
}
.profile-row__info { min-width: 0; }
.profile-row.is-published { background: var(--paper-2); border-color: var(--line-strong); }
.profile-row h3 { margin: 0; font-size: 15px; font-weight: 600; overflow-wrap: anywhere; }
.profile-row small { display: block; margin-top: 4px; color: var(--muted); }
.profile-row__actions, .create-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; }
.profile-row__actions :deep(.el-button + .el-button), .create-actions :deep(.el-button + .el-button) { margin-left: 0; }
.create-actions { justify-content: flex-end; }
</style>
