<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import {
  ElMessage,
  ElMessageBox,
  type FormInstance,
  type FormItemRule,
  type FormRules
} from 'element-plus'
import { Plus, Refresh, Search } from '@element-plus/icons-vue'
import { accountApi } from '@/api/account'
import { domainApi } from '@/api/domain'
import { useAuthStore } from '@/stores/auth'
import { useIsMobile } from '@/composables/useMediaQuery'
import type {
  AccountStatus,
  AccountView,
  DomainView,
  Role
} from '@/types'
import { formatDateTime } from '@/utils/format'

const auth = useAuthStore()
const isMobile = useIsMobile()

const loading = ref(false)
const rows = ref<AccountView[]>([])
const total = ref(0)
const page = ref(1)
const size = ref(10)
const domainOptions = ref<DomainView[]>([])

const filters = reactive({
  keyword: '',
  role: '' as Role | '',
  status: '' as AccountStatus | ''
})

const domainMap = computed(
  () => new Map(domainOptions.value.map((domain) => [domain.id, domain]))
)

const dialogVisible = ref(false)
const isEdit = ref(false)
const formRef = ref<FormInstance>()
const submitting = ref(false)

const form = reactive({
  id: 0,
  username: '',
  password: '',
  displayName: '',
  role: 'TENANT' as Role,
  status: 'ACTIVE' as AccountStatus,
  domainIds: [] as number[]
})

const passwordVisible = ref(false)
const passwordFormRef = ref<FormInstance>()
const passwordSaving = ref(false)
const passwordForm = reactive({ id: 0, username: '', password: '' })

const passwordRules: FormRules = {
  password: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 6, message: '密码至少 6 位', trigger: 'blur' }
  ]
}

const validateUsername: FormItemRule['validator'] = (_rule, value, callback) => {
  const text = String(value ?? '').trim()
  if (!text) {
    callback(new Error('请输入登录名'))
    return
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9_.@-]{2,63}$/.test(text)) {
    callback(new Error('3-64 位字母、数字或 _ . @ -，以字母或数字开头'))
    return
  }
  callback()
}

const validatePassword: FormItemRule['validator'] = (_rule, value, callback) => {
  if (isEdit.value) {
    callback()
    return
  }
  if (!value) {
    callback(new Error('请输入初始密码'))
    return
  }
  if (String(value).length < 6) {
    callback(new Error('密码至少 6 位'))
    return
  }
  callback()
}

const validateDomains: FormItemRule['validator'] = (_rule, _value, callback) => {
  if (form.role === 'TENANT' && form.domainIds.length === 0) {
    callback(new Error('租户账号至少需要选择一个有效域'))
    return
  }
  callback()
}

const rules: FormRules = {
  username: [
    { required: true, message: '请输入登录名', trigger: 'blur' },
    { validator: validateUsername, trigger: 'blur' }
  ],
  password: [{ validator: validatePassword, trigger: 'blur' }],
  domainIds: [{ validator: validateDomains, trigger: 'change' }]
}

const dialogTitle = computed(() => (isEdit.value ? '编辑账号' : '新建账号'))

async function load() {
  loading.value = true
  try {
    const result = await accountApi.list({
      keyword: filters.keyword,
      role: filters.role,
      status: filters.status,
      page: page.value,
      size: size.value
    })
    rows.value = result.items
    total.value = result.total
  } catch {
    // 拦截器已提示
  } finally {
    loading.value = false
  }
}

async function loadDomains() {
  try {
    domainOptions.value = await domainApi.list()
  } catch {
    // 拦截器已提示
  }
}

onMounted(() => {
  load()
  loadDomains()
})

function applyFilters() {
  page.value = 1
  load()
}

function resetFilters() {
  filters.keyword = ''
  filters.role = ''
  filters.status = ''
  page.value = 1
  load()
}

function onPageChange(value: number) {
  page.value = value
  load()
}

function onSizeChange(value: number) {
  size.value = value
  page.value = 1
  load()
}

function openCreate() {
  isEdit.value = false
  Object.assign(form, {
    id: 0,
    username: '',
    password: '',
    displayName: '',
    role: 'TENANT' as Role,
    status: 'ACTIVE' as AccountStatus,
    domainIds: []
  })
  dialogVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function openEdit(row: AccountView) {
  isEdit.value = true
  Object.assign(form, {
    id: row.id,
    username: row.username,
    password: '',
    displayName: row.displayName ?? '',
    role: row.role,
    status: row.status,
    domainIds: [...row.domainIds]
  })
  dialogVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function onRoleChange() {
  if (form.role === 'LANDLORD') {
    form.domainIds = []
  }
  nextTick(() => formRef.value?.clearValidate('domainIds'))
}

async function submit() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) {
    return
  }
  submitting.value = true
  try {
    if (isEdit.value) {
      await accountApi.update(form.id, {
        displayName: form.displayName.trim(),
        role: form.role,
        status: form.status,
        domainIds: form.role === 'TENANT' ? [...form.domainIds] : []
      })
      ElMessage.success('账号已更新')
      if (form.id === auth.account?.id) {
        await auth.ensureSession(true)
      }
    } else {
      await accountApi.create({
        username: form.username.trim(),
        password: form.password,
        displayName: form.displayName.trim() || undefined,
        role: form.role,
        status: form.status,
        domainIds: form.role === 'TENANT' ? [...form.domainIds] : []
      })
      ElMessage.success('账号已创建')
    }
    dialogVisible.value = false
    await load()
  } catch {
    // 拦截器已提示
  } finally {
    submitting.value = false
  }
}

function openPassword(row: AccountView) {
  Object.assign(passwordForm, { id: row.id, username: row.username, password: '' })
  passwordVisible.value = true
  nextTick(() => passwordFormRef.value?.clearValidate())
}

async function submitPassword() {
  const valid = await passwordFormRef.value?.validate().catch(() => false)
  if (!valid) {
    return
  }
  passwordSaving.value = true
  try {
    await accountApi.resetPassword(passwordForm.id, passwordForm.password)
    ElMessage.success(`已重置 ${passwordForm.username} 的密码`)
    passwordVisible.value = false
  } catch {
    // 拦截器已提示
  } finally {
    passwordSaving.value = false
  }
}

async function toggleStatus(row: AccountView) {
  const next: AccountStatus = row.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE'
  const label = next === 'DISABLED' ? '停用' : '启用'
  try {
    await ElMessageBox.confirm(`确定${label}账号「${row.username}」吗？`, `${label}账号`, {
      type: 'warning',
      confirmButtonText: label,
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  try {
    await accountApi.updateStatus(row.id, next)
    ElMessage.success(`已${label}`)
    await load()
  } catch {
    // 拦截器已提示
  }
}

async function removeAccount(row: AccountView) {
  try {
    await ElMessageBox.confirm(
      `删除后该账号将无法登录，确定删除「${row.username}」吗？`,
      '删除账号',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  try {
    await accountApi.remove(row.id)
    ElMessage.success('账号已删除')
    if (rows.value.length === 1 && page.value > 1) {
      page.value -= 1
    }
    await load()
  } catch {
    // 拦截器已提示
  }
}

function domainNames(row: AccountView) {
  return row.domainIds
    .map((id) => domainMap.value.get(id)?.name ?? `#${id}`)
    .join('、')
}
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h2>账号管理</h2>
        <p>创建账号时选择有效域：账号只能在被授权的域中操作，房东作为超级账号拥有全部域。</p>
      </div>
      <el-button type="primary" :icon="Plus" @click="openCreate">新建账号</el-button>
    </div>

    <article class="panel">
      <div class="filters">
        <el-input
          v-model="filters.keyword"
          :prefix-icon="Search"
          placeholder="搜索登录名 / 显示名称"
          clearable
          class="filters__search"
          @keyup.enter="applyFilters"
        />
        <el-select v-model="filters.role" placeholder="全部角色" clearable class="filters__select">
          <el-option label="房东 · 超级账号" value="LANDLORD" />
          <el-option label="租户 · 新人" value="TENANT" />
        </el-select>
        <el-select v-model="filters.status" placeholder="全部状态" clearable class="filters__select">
          <el-option label="正常" value="ACTIVE" />
          <el-option label="停用" value="DISABLED" />
        </el-select>
        <el-button type="primary" :icon="Search" @click="applyFilters">查询</el-button>
        <el-button :icon="Refresh" @click="resetFilters">重置</el-button>
        <span class="toolbar__spacer" />
        <span class="muted">共 {{ total }} 个账号</span>
      </div>

      <div class="panel__body table-body">
        <div v-if="isMobile" v-loading="loading" class="mobile-list">
          <article v-for="row in rows" :key="row.id" class="mobile-card">
            <div class="mobile-card__head">
              <div>
                <p class="mobile-card__title">{{ row.username }}</p>
                <p class="mobile-card__sub">{{ row.displayName || '未设置显示名称' }}</p>
              </div>
              <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'info'" size="small">
                {{ row.status === 'ACTIVE' ? '正常' : '停用' }}
              </el-tag>
            </div>
            <div class="mobile-card__tags">
              <el-tag
                :type="row.role === 'LANDLORD' ? 'warning' : 'primary'"
                size="small"
                effect="plain"
              >
                {{ row.role === 'LANDLORD' ? '房东 · 超级账号' : '租户 · 新人' }}
              </el-tag>
              <el-tag v-if="row.id === auth.account?.id" size="small" type="info" effect="plain">
                当前登录
              </el-tag>
              <el-tag v-if="row.role === 'LANDLORD'" type="info" size="small">全部域</el-tag>
              <template v-else-if="row.domainIds.length">
                <el-tag v-for="id in row.domainIds.slice(0, 2)" :key="id" size="small" effect="plain">
                  {{ domainMap.get(id)?.name ?? `#${id}` }}
                </el-tag>
                <el-tag v-if="row.domainIds.length > 2" size="small" type="info">
                  +{{ row.domainIds.length - 2 }}
                </el-tag>
              </template>
              <el-tag v-else type="info" size="small" effect="plain">未授权</el-tag>
            </div>
            <div class="mobile-card__rows">
              <div class="mobile-card__row">
                <label>最近登录</label>
                <span>{{ formatDateTime(row.lastLoginAt) }}</span>
              </div>
              <div class="mobile-card__row">
                <label>有效域</label>
                <span>
                  {{
                    row.role === 'LANDLORD'
                      ? '全部域'
                      : row.domainIds.length
                        ? `已授权 ${row.domainIds.length} 个域`
                        : '未授权'
                  }}
                </span>
              </div>
            </div>
            <div class="mobile-card__actions">
              <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
              <el-button link type="primary" @click="openPassword(row)">改密</el-button>
              <el-button
                link
                :type="row.status === 'ACTIVE' ? 'warning' : 'success'"
                :disabled="row.id === auth.account?.id"
                @click="toggleStatus(row)"
              >
                {{ row.status === 'ACTIVE' ? '停用' : '启用' }}
              </el-button>
              <el-button
                link
                type="danger"
                :disabled="row.id === auth.account?.id"
                @click="removeAccount(row)"
              >
                删除
              </el-button>
            </div>
          </article>
          <div v-if="!rows.length" class="mobile-empty">没有符合条件的账号</div>
        </div>
        <el-table v-else v-loading="loading" :data="rows" row-key="id">
          <el-table-column label="账号" min-width="190">
            <template #default="{ row }">
              <div class="account-cell">
                <span class="cell-main">{{ row.username }}</span>
                <el-tag v-if="row.id === auth.account?.id" size="small" type="info" effect="plain">当前登录</el-tag>
              </div>
              <div class="cell-sub">{{ row.displayName || '未设置显示名称' }}</div>
            </template>
          </el-table-column>
          <el-table-column label="角色" width="128">
            <template #default="{ row }">
              <el-tag :type="row.role === 'LANDLORD' ? 'warning' : 'primary'" size="small" effect="plain">
                {{ row.role === 'LANDLORD' ? '房东 · 超级账号' : '租户 · 新人' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="有效域" min-width="220">
            <template #default="{ row }">
              <el-tag v-if="row.role === 'LANDLORD'" type="info" size="small">全部域</el-tag>
              <el-tooltip v-else-if="row.domainIds.length" :content="domainNames(row)" placement="top">
                <div class="domain-tags">
                  <el-tag v-for="id in row.domainIds.slice(0, 2)" :key="id" size="small" effect="plain">
                    {{ domainMap.get(id)?.name ?? `#${id}` }}
                  </el-tag>
                  <el-tag v-if="row.domainIds.length > 2" size="small" type="info">
                    +{{ row.domainIds.length - 2 }}
                  </el-tag>
                </div>
              </el-tooltip>
              <span v-else class="muted">未授权</span>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="90">
            <template #default="{ row }">
              <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'info'" size="small">
                {{ row.status === 'ACTIVE' ? '正常' : '停用' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="最近登录" width="150">
            <template #default="{ row }">{{ formatDateTime(row.lastLoginAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="240" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
              <el-button link type="primary" @click="openPassword(row)">改密</el-button>
              <el-button
                link
                :type="row.status === 'ACTIVE' ? 'warning' : 'success'"
                :disabled="row.id === auth.account?.id"
                @click="toggleStatus(row)"
              >
                {{ row.status === 'ACTIVE' ? '停用' : '启用' }}
              </el-button>
              <el-button
                link
                type="danger"
                :disabled="row.id === auth.account?.id"
                @click="removeAccount(row)"
              >
                删除
              </el-button>
            </template>
          </el-table-column>
          <template #empty>
            <el-empty :image-size="72" description="没有符合条件的账号" />
          </template>
        </el-table>

        <el-pagination
          class="pager"
          :current-page="page"
          :page-size="size"
          :total="total"
          :page-sizes="[10, 20, 50]"
          layout="total, sizes, prev, pager, next"
          @current-change="onPageChange"
          @size-change="onSizeChange"
        />
      </div>
    </article>

    <!-- 新建 / 编辑账号 -->
    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="620px" :close-on-click-modal="false">
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="登录名" prop="username">
              <el-input
                v-model="form.username"
                :disabled="isEdit"
                placeholder="3-64 位字母、数字或 _ . @ -"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item v-if="!isEdit" label="初始密码" prop="password">
              <el-input v-model="form.password" type="password" show-password placeholder="至少 6 位" />
            </el-form-item>
            <el-form-item v-else label="显示名称">
              <el-input v-model="form.displayName" placeholder="例如：张伟 & 李娜" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item v-if="!isEdit" label="显示名称">
          <el-input v-model="form.displayName" placeholder="留空则与登录名一致" />
        </el-form-item>

        <el-form-item label="角色">
          <el-radio-group v-model="form.role" @change="onRoleChange">
            <el-radio-button value="TENANT">租户 · 新人</el-radio-button>
            <el-radio-button value="LANDLORD">房东 · 超级账号</el-radio-button>
          </el-radio-group>
        </el-form-item>

        <el-form-item label="有效域" prop="domainIds">
          <el-select
            v-model="form.domainIds"
            multiple
            filterable
            collapse-tags
            collapse-tags-tooltip
            :disabled="form.role === 'LANDLORD'"
            placeholder="选择账号可以进入的域"
            style="width: 100%"
          >
            <el-option
              v-for="domain in domainOptions"
              :key="domain.id"
              :label="domain.name"
              :value="domain.id"
            >
              <div class="domain-option">
                <span>{{ domain.name }}</span>
                <span class="mono muted">{{ domain.domainKey }}</span>
              </div>
            </el-option>
          </el-select>
          <p class="hint">
            {{
              form.role === 'LANDLORD'
                ? '房东是超级账号，自动拥有全部域，无需单独授权。'
                : '账号只能在被授权的域中操作，可多选。'
            }}
          </p>
        </el-form-item>

        <el-form-item label="状态">
          <el-radio-group v-model="form.status">
            <el-radio value="ACTIVE">正常</el-radio>
            <el-radio value="DISABLED">停用</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存' : '创建账号' }}
        </el-button>
      </template>
    </el-dialog>

    <!-- 重置密码 -->
    <el-dialog v-model="passwordVisible" title="重置密码" width="440px" :close-on-click-modal="false">
      <el-form ref="passwordFormRef" :model="passwordForm" :rules="passwordRules" label-position="top">
        <el-form-item label="账号">
          <el-input :model-value="passwordForm.username" disabled />
        </el-form-item>
        <el-form-item label="新密码" prop="password">
          <el-input v-model="passwordForm.password" type="password" show-password placeholder="至少 6 位" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="passwordVisible = false">取消</el-button>
        <el-button type="primary" :loading="passwordSaving" @click="submitPassword">确定重置</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.filters {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 18px 22px;
  border-bottom: 1px solid var(--line);
}

.filters__search {
  width: 240px;
}

.filters__select {
  width: 150px;
}

.table-body {
  padding-top: 8px;
}

.account-cell {
  display: flex;
  align-items: center;
  gap: 8px;
}

.cell-main {
  font-weight: 500;
  color: var(--ink);
}

.cell-sub {
  font-size: 12px;
  color: var(--muted);
}

.domain-tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.pager {
  margin-top: 16px;
}

.hint {
  width: 100%;
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--muted);
}

.domain-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

@media (max-width: 900px) {
  .filters {
    padding: 14px 16px;
  }
}

@media (max-width: 640px) {
  .filters {
    flex-direction: column;
    align-items: stretch;
  }

  .filters__search,
  .filters__select {
    width: 100%;
  }

  .filters .el-button {
    width: 100%;
    margin-left: 0 !important;
  }

  .filters .muted {
    text-align: center;
  }
}
</style>
