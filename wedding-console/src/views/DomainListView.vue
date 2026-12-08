<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  ElMessage,
  ElMessageBox,
  type FormInstance,
  type FormItemRule,
  type FormRules
} from 'element-plus'
import { Plus, Search } from '@element-plus/icons-vue'
import { domainApi } from '@/api/domain'
import { useAuthStore } from '@/stores/auth'
import { useIsMobile } from '@/composables/useMediaQuery'
import type { DomainCreatePayload, DomainStatus, DomainView } from '@/types'
import { coupleName, formatDate } from '@/utils/format'

const auth = useAuthStore()
const router = useRouter()
const isMobile = useIsMobile()

const loading = ref(false)
const domains = ref<DomainView[]>([])
const keyword = ref('')

const filteredDomains = computed(() => {
  const key = keyword.value.trim().toLowerCase()
  if (!key) {
    return domains.value
  }
  return domains.value.filter((domain) =>
    [domain.name, domain.domainKey, domain.groomName, domain.brideName]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(key))
  )
})

interface DomainForm {
  name: string
  domainKey: string
  groomName: string
  brideName: string
  weddingDate: string
  venue: string
  remark: string
  openTenantAccount: boolean
  tenantUsername: string
  tenantPassword: string
  tenantDisplayName: string
}

const createVisible = ref(false)
const createFormRef = ref<FormInstance>()
const creating = ref(false)
const createForm = reactive<DomainForm>(emptyForm())

const editVisible = ref(false)
const editFormRef = ref<FormInstance>()
const editing = ref(false)
const editForm = reactive({
  id: 0,
  name: '',
  groomName: '',
  brideName: '',
  weddingDate: '',
  venue: '',
  remark: '',
  status: 'ACTIVE' as DomainStatus
})

function emptyForm(): DomainForm {
  return {
    name: '',
    domainKey: '',
    groomName: '',
    brideName: '',
    weddingDate: '',
    venue: '',
    remark: '',
    openTenantAccount: true,
    tenantUsername: '',
    tenantPassword: '',
    tenantDisplayName: ''
  }
}

const validateDomainKey: FormItemRule['validator'] = (_rule, value, callback) => {
  if (!value) {
    callback()
    return
  }
  if (!/^[a-z0-9][a-z0-9-]{1,63}$/.test(String(value))) {
    callback(new Error('只能包含小写字母、数字和短横线，长度 2-64，以字母或数字开头'))
    return
  }
  callback()
}

const validateTenantUsername: FormItemRule['validator'] = (_rule, value, callback) => {
  if (!createForm.openTenantAccount) {
    callback()
    return
  }
  const text = String(value ?? '').trim()
  if (!text) {
    callback(new Error('请输入新人的登录名'))
    return
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9_.@-]{2,63}$/.test(text)) {
    callback(new Error('3-64 位字母、数字或 _ . @ -，以字母或数字开头'))
    return
  }
  callback()
}

const validateTenantPassword: FormItemRule['validator'] = (_rule, value, callback) => {
  if (!createForm.openTenantAccount) {
    callback()
    return
  }
  if (!value || String(value).length < 6) {
    callback(new Error('密码至少 6 位'))
    return
  }
  callback()
}

const createRules: FormRules = {
  name: [{ required: true, message: '请输入组会名称', trigger: 'blur' }],
  domainKey: [{ validator: validateDomainKey, trigger: 'blur' }],
  tenantUsername: [{ validator: validateTenantUsername, trigger: 'blur' }],
  tenantPassword: [{ validator: validateTenantPassword, trigger: 'blur' }]
}

const editRules: FormRules = {
  name: [{ required: true, message: '请输入组会名称', trigger: 'blur' }]
}

async function load() {
  loading.value = true
  try {
    domains.value = await domainApi.list()
  } catch {
    // 拦截器已提示
  } finally {
    loading.value = false
  }
}

async function refreshAll() {
  await load()
  await auth.ensureSession(true)
}

onMounted(load)

function openCreate() {
  Object.assign(createForm, emptyForm())
  createVisible.value = true
  nextTick(() => createFormRef.value?.clearValidate())
}

async function submitCreate() {
  const valid = await createFormRef.value?.validate().catch(() => false)
  if (!valid) {
    return
  }
  creating.value = true
  try {
    const payload: DomainCreatePayload = {
      name: createForm.name.trim(),
      domainKey: createForm.domainKey.trim() || undefined,
      groomName: createForm.groomName.trim() || undefined,
      brideName: createForm.brideName.trim() || undefined,
      weddingDate: createForm.weddingDate || undefined,
      venue: createForm.venue.trim() || undefined,
      remark: createForm.remark.trim() || undefined,
      openTenantAccount: createForm.openTenantAccount
    }
    if (createForm.openTenantAccount) {
      payload.tenantUsername = createForm.tenantUsername.trim()
      payload.tenantPassword = createForm.tenantPassword
      payload.tenantDisplayName = createForm.tenantDisplayName.trim() || undefined
    }
    const created = await domainApi.create(payload)
    ElMessage.success(`组会「${created.name}」已创建，域 ${created.domainKey} 已开启`)
    createVisible.value = false
    await refreshAll()
  } catch {
    // 拦截器已提示
  } finally {
    creating.value = false
  }
}

function openEdit(row: DomainView) {
  Object.assign(editForm, {
    id: row.id,
    name: row.name,
    groomName: row.groomName ?? '',
    brideName: row.brideName ?? '',
    weddingDate: row.weddingDate ?? '',
    venue: row.venue ?? '',
    remark: row.remark ?? '',
    status: row.status
  })
  editVisible.value = true
  nextTick(() => editFormRef.value?.clearValidate())
}

async function submitEdit() {
  const valid = await editFormRef.value?.validate().catch(() => false)
  if (!valid) {
    return
  }
  editing.value = true
  try {
    await domainApi.update(editForm.id, {
      name: editForm.name.trim(),
      groomName: editForm.groomName.trim(),
      brideName: editForm.brideName.trim(),
      weddingDate: editForm.weddingDate || undefined,
      venue: editForm.venue.trim(),
      remark: editForm.remark.trim(),
      status: editForm.status
    })
    ElMessage.success('组会信息已更新')
    editVisible.value = false
    await refreshAll()
  } catch {
    // 拦截器已提示
  } finally {
    editing.value = false
  }
}

async function removeDomain(row: DomainView) {
  try {
    await ElMessageBox.confirm(
      `删除后该域的配置与账号授权会一起失效，确定删除「${row.name}」吗？`,
      '删除域',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  try {
    if (row.id === auth.activeDomainId) {
      // 先摘掉当前域，避免后续请求带上已被删除的 X-Domain-Id
      auth.setActiveDomain(null)
    }
    await domainApi.remove(row.id)
    ElMessage.success('已删除')
    await refreshAll()
  } catch {
    // 拦截器已提示
  }
}

function enterDomain(row: DomainView) {
  auth.setActiveDomain(row.id)
  router.push('/domain/settings')
}
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h2>域管理</h2>
        <p>每创建一个组会就会开启一个域，一对新人可以在自己的域里完成配置。</p>
      </div>
      <el-button type="primary" :icon="Plus" @click="openCreate">新建组会</el-button>
    </div>

    <article class="panel">
      <header class="panel__head">
        <div>
          <h3 class="panel__title">全部域</h3>
          <p class="panel__desc">共 {{ domains.length }} 个域，房东可见并可管理全部域</p>
        </div>
        <el-input
          v-model="keyword"
          :prefix-icon="Search"
          placeholder="搜索组会 / 新人 / 域标识"
          clearable
          class="search"
        />
      </header>
      <div class="panel__body">
        <div v-if="isMobile" v-loading="loading" class="mobile-list">
          <article v-for="row in filteredDomains" :key="row.id" class="mobile-card">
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
              <div class="mobile-card__row">
                <label>场地</label>
                <span>{{ row.venue || '待定' }}</span>
              </div>
              <div class="mobile-card__row">
                <label>可访问账号</label>
                <span>{{ row.accountCount }}</span>
              </div>
            </div>
            <div class="mobile-card__actions">
              <el-button link type="primary" @click="enterDomain(row)">配置</el-button>
              <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
              <el-button link type="danger" @click="removeDomain(row)">删除</el-button>
            </div>
          </article>
          <div v-if="!filteredDomains.length" class="mobile-empty">还没有组会</div>
        </div>
        <el-table v-else v-loading="loading" :data="filteredDomains" row-key="id">
          <el-table-column label="组会 / 域" min-width="200">
            <template #default="{ row }">
              <div class="cell-main">{{ row.name }}</div>
              <div class="cell-sub mono">{{ row.domainKey }}</div>
            </template>
          </el-table-column>
          <el-table-column label="新人" min-width="160">
            <template #default="{ row }">{{ coupleName(row) }}</template>
          </el-table-column>
          <el-table-column label="婚期" width="120">
            <template #default="{ row }">{{ formatDate(row.weddingDate) }}</template>
          </el-table-column>
          <el-table-column label="场地" min-width="150" show-overflow-tooltip>
            <template #default="{ row }">{{ row.venue || '待定' }}</template>
          </el-table-column>
          <el-table-column label="状态" width="92">
            <template #default="{ row }">
              <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'warning'" size="small">
                {{ row.status === 'ACTIVE' ? '正常' : '停用' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="可访问账号" width="108" align="center">
            <template #default="{ row }">{{ row.accountCount }}</template>
          </el-table-column>
          <el-table-column label="操作" width="190" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" @click="enterDomain(row)">配置</el-button>
              <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
              <el-button link type="danger" @click="removeDomain(row)">删除</el-button>
            </template>
          </el-table-column>
          <template #empty>
            <el-empty :image-size="76" description="还没有组会">
              <el-button type="primary" plain @click="openCreate">创建第一个组会</el-button>
            </el-empty>
          </template>
        </el-table>
      </div>
    </article>

    <!-- 新建组会 -->
    <el-dialog v-model="createVisible" title="新建组会" width="660px" :close-on-click-modal="false">
      <el-form ref="createFormRef" :model="createForm" :rules="createRules" label-position="top">
        <el-form-item label="组会名称" prop="name">
          <el-input v-model="createForm.name" placeholder="例如：张伟 & 李娜 的婚礼" maxlength="128" />
        </el-form-item>
        <el-form-item label="域标识" prop="domainKey">
          <el-input v-model="createForm.domainKey" placeholder="留空自动生成，例如 wedding-a1b2c3">
            <template #append>可留空</template>
          </el-input>
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="新郎">
              <el-input v-model="createForm.groomName" placeholder="新郎姓名" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="新娘">
              <el-input v-model="createForm.brideName" placeholder="新娘姓名" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="婚期">
              <el-date-picker
                v-model="createForm.weddingDate"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="选择婚期"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="场地">
              <el-input v-model="createForm.venue" placeholder="例如：杭州 · 云栖竹径" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="备注">
          <el-input v-model="createForm.remark" type="textarea" :rows="2" maxlength="255" show-word-limit />
        </el-form-item>

        <div class="tenant-block">
          <div class="tenant-block__head">
            <div>
              <p class="tenant-block__title">为这对新人开通账号</p>
              <p class="tenant-block__desc">开通后新人用自己的账号登录，只能进入这个域。</p>
            </div>
            <el-switch v-model="createForm.openTenantAccount" />
          </div>
          <template v-if="createForm.openTenantAccount">
            <el-row :gutter="16">
              <el-col :span="12">
                <el-form-item label="新人登录名" prop="tenantUsername">
                  <el-input v-model="createForm.tenantUsername" placeholder="例如：zhangwei-lina" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="新人密码" prop="tenantPassword">
                  <el-input v-model="createForm.tenantPassword" type="password" show-password placeholder="至少 6 位" />
                </el-form-item>
              </el-col>
            </el-row>
            <el-form-item label="显示名称">
              <el-input v-model="createForm.tenantDisplayName" placeholder="默认取「新郎 & 新娘」" />
            </el-form-item>
          </template>
        </div>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="submitCreate">创建并开启域</el-button>
      </template>
    </el-dialog>

    <!-- 编辑组会 -->
    <el-dialog v-model="editVisible" title="编辑组会" width="600px" :close-on-click-modal="false">
      <el-form ref="editFormRef" :model="editForm" :rules="editRules" label-position="top">
        <el-form-item label="组会名称" prop="name">
          <el-input v-model="editForm.name" maxlength="128" />
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="新郎">
              <el-input v-model="editForm.groomName" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="新娘">
              <el-input v-model="editForm.brideName" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="婚期">
              <el-date-picker
                v-model="editForm.weddingDate"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="选择婚期"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="状态">
              <el-select v-model="editForm.status" style="width: 100%">
                <el-option label="正常" value="ACTIVE" />
                <el-option label="停用" value="SUSPENDED" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="场地">
          <el-input v-model="editForm.venue" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="editForm.remark" type="textarea" :rows="2" maxlength="255" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="editing" @click="submitEdit">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.search {
  width: 260px;
}

.cell-main {
  font-weight: 500;
  color: var(--ink);
}

.cell-sub {
  color: var(--muted);
}

.tenant-block {
  padding: 16px 18px;
  margin-top: 4px;
  background: var(--paper-2);
  border: 1px solid var(--line);
  border-radius: 14px;
}

.tenant-block__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.tenant-block__title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
}

.tenant-block__desc {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--muted);
}

.tenant-block :deep(.el-form-item) {
  margin-top: 14px;
  margin-bottom: 0;
}
</style>
