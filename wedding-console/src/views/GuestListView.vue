<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  ElMessage,
  ElMessageBox,
  type FormInstance,
  type FormRules
} from 'element-plus'
import { Plus, Search, UserFilled } from '@element-plus/icons-vue'
import { guestApi } from '@/api/guest'
import { useAuthStore } from '@/stores/auth'
import { useIsMobile } from '@/composables/useMediaQuery'
import type { GuestView } from '@/types'
import { formatDateTime } from '@/utils/format'

const auth = useAuthStore()
const router = useRouter()
const isMobile = useIsMobile()

const loading = ref(false)
const guests = ref<GuestView[]>([])
const keyword = ref('')

const hasDomain = computed(() => auth.domains.length > 0 && Boolean(auth.activeDomainId))
const readOnly = computed(
  () => Boolean(auth.activeDomain) && !auth.isLandlord && auth.activeDomain?.status !== 'ACTIVE'
)

const filtered = computed(() => {
  const key = keyword.value.trim().toLowerCase()
  if (!key) {
    return guests.value
  }
  return guests.value.filter((guest) =>
    [guest.name, guest.phone, guest.remark]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(key))
  )
})

const dialogVisible = ref(false)
const isEdit = ref(false)
const formRef = ref<FormInstance>()
const saving = ref(false)
const form = reactive({
  id: 0,
  name: '',
  phone: '',
  remark: ''
})

const rules: FormRules = {
  name: [
    { required: true, message: '请输入宾客姓名', trigger: 'blur' },
    { max: 64, message: '姓名不能超过 64 个字符', trigger: 'blur' }
  ],
  phone: [{ max: 32, message: '手机号不能超过 32 个字符', trigger: 'blur' }],
  remark: [{ max: 255, message: '备注不能超过 255 个字符', trigger: 'blur' }]
}

async function load() {
  if (!auth.activeDomainId) {
    guests.value = []
    return
  }
  loading.value = true
  try {
    guests.value = await guestApi.list(auth.activeDomainId)
  } catch {
    guests.value = []
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(() => auth.activeDomainId, load)

function openCreate() {
  isEdit.value = false
  Object.assign(form, { id: 0, name: '', phone: '', remark: '' })
  dialogVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function openEdit(row: GuestView) {
  isEdit.value = true
  Object.assign(form, {
    id: row.id,
    name: row.name,
    phone: row.phone ?? '',
    remark: row.remark ?? ''
  })
  dialogVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

async function submit() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid || !auth.activeDomainId) {
    return
  }
  saving.value = true
  try {
    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim() || undefined,
      remark: form.remark.trim() || undefined
    }
    if (isEdit.value) {
      await guestApi.update(auth.activeDomainId, form.id, payload)
      ElMessage.success('宾客信息已更新')
    } else {
      await guestApi.create(auth.activeDomainId, payload)
      ElMessage.success('已加入白名单')
    }
    dialogVisible.value = false
    await load()
  } catch {
    // 失败提示由 http 拦截器统一处理（例如姓名重复）
  } finally {
    saving.value = false
  }
}

async function removeGuest(row: GuestView) {
  try {
    await ElMessageBox.confirm(`从白名单移除「${row.name}」？`, '移除宾客', {
      type: 'warning',
      confirmButtonText: '移除',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  if (!auth.activeDomainId) {
    return
  }
  try {
    await guestApi.remove(auth.activeDomainId, row.id)
    ElMessage.success('已移除')
    await load()
  } catch {
    // 拦截器已提示
  }
}
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h2>宾客白名单</h2>
        <p v-if="auth.activeDomain">
          「{{ auth.activeDomain.name }}」的受邀人员，姓名是名单的唯一标识。
        </p>
        <p v-else>先选择一个域，再维护受邀宾客。</p>
      </div>
      <el-button type="primary" :icon="Plus" :disabled="!hasDomain || readOnly" @click="openCreate">
        新增宾客
      </el-button>
    </div>

    <article v-if="!hasDomain" class="panel">
      <div class="panel__body">
        <el-empty
          :image-size="84"
          :description="auth.inLandlordScope ? '请先在右上角切换到一个租户域' : '当前账号还没有可访问的域'"
        >
          <el-button v-if="auth.inLandlordScope" type="primary" @click="router.push('/domains')">
            去域管理
          </el-button>
          <el-button v-else-if="auth.isLandlord" type="primary" @click="router.push('/domains')">
            去创建组会
          </el-button>
          <p v-else class="empty-hint">请联系房东为你的账号开通有效域。</p>
        </el-empty>
      </div>
    </article>

    <template v-else>
      <el-alert
        v-if="readOnly"
        type="warning"
        :closable="false"
        show-icon
        title="该域已被房东停用，宾客名单暂时只读"
      />

      <article class="panel">
        <header class="panel__head">
          <div>
            <h3 class="panel__title">受邀人员</h3>
            <p class="panel__desc">共 {{ guests.length }} 位宾客，姓名在域内唯一</p>
          </div>
          <el-input
            v-model="keyword"
            :prefix-icon="Search"
            placeholder="搜索姓名 / 手机号 / 备注"
            clearable
            class="search"
          />
        </header>
        <div class="panel__body">
          <div v-if="isMobile" v-loading="loading" class="mobile-list">
            <article v-for="row in filtered" :key="row.id" class="mobile-card">
              <div class="mobile-card__head">
                <div class="guest-name">
                  <el-icon class="guest-name__icon"><UserFilled /></el-icon>
                  <p class="mobile-card__title">{{ row.name }}</p>
                </div>
                <el-tag v-if="readOnly" size="small" type="info">只读</el-tag>
              </div>
              <div class="mobile-card__rows">
                <div class="mobile-card__row">
                  <label>手机号</label>
                  <span>{{ row.phone || '—' }}</span>
                </div>
                <div class="mobile-card__row">
                  <label>加入时间</label>
                  <span>{{ formatDateTime(row.createdAt) }}</span>
                </div>
                <div class="mobile-card__row mobile-card__row--wide">
                  <label>备注</label>
                  <span>{{ row.remark || '—' }}</span>
                </div>
              </div>
              <div class="mobile-card__actions">
                <el-button link type="primary" :disabled="readOnly" @click="openEdit(row)">
                  编辑
                </el-button>
                <el-button link type="danger" :disabled="readOnly" @click="removeGuest(row)">
                  移除
                </el-button>
              </div>
            </article>
            <div v-if="!filtered.length" class="mobile-empty">名单还是空的</div>
          </div>
          <el-table v-else v-loading="loading" :data="filtered" row-key="id">
            <el-table-column label="姓名" min-width="180">
              <template #default="{ row }">
                <div class="guest-name">
                  <el-icon class="guest-name__icon"><UserFilled /></el-icon>
                  <span>{{ row.name }}</span>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="手机号" width="160">
              <template #default="{ row }">{{ row.phone || '—' }}</template>
            </el-table-column>
            <el-table-column label="备注" min-width="220" show-overflow-tooltip>
              <template #default="{ row }">{{ row.remark || '—' }}</template>
            </el-table-column>
            <el-table-column label="加入时间" width="160">
              <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="130" fixed="right">
              <template #default="{ row }">
                <el-button link type="primary" :disabled="readOnly" @click="openEdit(row)">
                  编辑
                </el-button>
                <el-button link type="danger" :disabled="readOnly" @click="removeGuest(row)">
                  移除
                </el-button>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty :image-size="72" description="名单还是空的">
                <el-button v-if="!readOnly" type="primary" plain @click="openCreate">
                  添加第一位宾客
                </el-button>
              </el-empty>
            </template>
          </el-table>
        </div>
      </article>
    </template>

    <el-dialog
      v-model="dialogVisible"
      :title="isEdit ? '编辑宾客' : '新增宾客'"
      width="480px"
      :close-on-click-modal="false"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top">
        <el-form-item label="姓名" prop="name">
          <el-input
            v-model="form.name"
            placeholder="例如：王小明"
            maxlength="64"
            @keyup.enter="submit"
          />
        </el-form-item>
        <el-form-item label="手机号" prop="phone">
          <el-input v-model="form.phone" placeholder="选填，用于联系" maxlength="32" />
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input
            v-model="form.remark"
            type="textarea"
            :rows="2"
            maxlength="255"
            show-word-limit
            placeholder="选填，例如：大学同学"
          />
        </el-form-item>
        <p class="hint">姓名是白名单的唯一标识，同一个域内不能重复。</p>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.search {
  width: 280px;
}

.guest-name {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 500;
  color: var(--ink);
}

.guest-name__icon {
  color: var(--sage);
}

.hint {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}
</style>
