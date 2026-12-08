<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { CopyDocument } from '@element-plus/icons-vue'
import { domainApi } from '@/api/domain'
import { useAuthStore } from '@/stores/auth'
import type { DomainStatus, DomainView } from '@/types'
import { coupleName, formatDate, formatDateTime } from '@/utils/format'

const auth = useAuthStore()
const router = useRouter()

const loading = ref(false)
const saving = ref(false)
const domain = ref<DomainView | null>(null)
const formRef = ref<FormInstance>()

const form = reactive({
  name: '',
  groomName: '',
  brideName: '',
  weddingDate: '',
  venue: '',
  remark: ''
})
const status = ref<DomainStatus>('ACTIVE')

const canEditStatus = computed(() => auth.isLandlord)
const landlordScope = computed(() => auth.inLandlordScope)
const hasDomains = computed(() => auth.domains.length > 0)
const readOnly = computed(
  () => Boolean(domain.value) && !auth.isLandlord && domain.value?.status !== 'ACTIVE'
)

const rules: FormRules = {
  name: [{ required: true, message: '请输入组会名称', trigger: 'blur' }]
}

function fill(target: DomainView) {
  form.name = target.name
  form.groomName = target.groomName ?? ''
  form.brideName = target.brideName ?? ''
  form.weddingDate = target.weddingDate ?? ''
  form.venue = target.venue ?? ''
  form.remark = target.remark ?? ''
  status.value = target.status
}

async function load() {
  const id = auth.activeDomainId
  if (!id) {
    domain.value = null
    return
  }
  loading.value = true
  try {
    const detail = await domainApi.get(id)
    domain.value = detail
    fill(detail)
  } catch {
    domain.value = null
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(() => auth.activeDomainId, load)

async function save() {
  if (!domain.value) {
    return
  }
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) {
    return
  }
  saving.value = true
  try {
    const updated = await domainApi.update(domain.value.id, {
      name: form.name.trim(),
      groomName: form.groomName.trim(),
      brideName: form.brideName.trim(),
      weddingDate: form.weddingDate || undefined,
      venue: form.venue.trim(),
      remark: form.remark.trim(),
      status: canEditStatus.value ? status.value : undefined
    })
    domain.value = updated
    fill(updated)
    ElMessage.success('域配置已保存')
    await auth.ensureSession(true)
  } catch {
    // 拦截器已提示
  } finally {
    saving.value = false
  }
}

function reset() {
  if (domain.value) {
    fill(domain.value)
    formRef.value?.clearValidate()
  }
}

async function copyKey() {
  if (!domain.value) {
    return
  }
  try {
    await navigator.clipboard.writeText(domain.value.domainKey)
    ElMessage.success('域标识已复制')
  } catch {
    ElMessage.warning('复制失败，请手动选择复制')
  }
}

function enterDomain(id: number) {
  auth.setActiveDomain(id)
}
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h2>域配置</h2>
        <p v-if="domain">
          正在配置「{{ domain.name }}」· {{ coupleName(domain) }}
        </p>
        <p v-else>选择一个域后，在这里完善这对新人的婚礼信息。</p>
      </div>
      <el-button v-if="auth.inLandlordScope" @click="router.push('/domains')">管理所有域</el-button>
    </div>

    <article v-if="landlordScope" class="panel">
      <header class="panel__head">
        <div>
          <h3 class="panel__title">选择要配置的域</h3>
          <p class="panel__desc">房东域是管理空间；选择一个租户域后，就能查看并配置它。</p>
        </div>
        <el-button @click="router.push('/domains')">管理所有域</el-button>
      </header>
      <div class="panel__body">
        <div v-if="auth.domains.length" class="domain-picker">
          <button
            v-for="item in auth.domains"
            :key="item.id"
            type="button"
            class="domain-card"
            @click="enterDomain(item.id)"
          >
            <div class="domain-card__head">
              <span class="domain-card__name">{{ item.name }}</span>
              <el-tag :type="item.status === 'ACTIVE' ? 'success' : 'warning'" size="small">
                {{ item.status === 'ACTIVE' ? '正常' : '停用' }}
              </el-tag>
            </div>
            <p class="domain-card__couple">{{ coupleName(item) }}</p>
            <p class="domain-card__meta mono">{{ item.domainKey }}</p>
            <span class="domain-card__action">进入配置 →</span>
          </button>
        </div>
        <el-empty v-else :image-size="76" description="还没有租户域">
          <el-button type="primary" @click="router.push('/domains')">去创建组会</el-button>
        </el-empty>
      </div>
    </article>

    <article v-else-if="!hasDomains" class="panel">
      <div class="panel__body">
        <el-empty :image-size="84" description="当前账号还没有可访问的域">
          <el-button v-if="auth.isLandlord" type="primary" @click="router.push('/domains')">
            去创建组会
          </el-button>
          <p v-else class="empty-hint">请联系房东为你的账号开通有效域。</p>
        </el-empty>
      </div>
    </article>

    <div v-else-if="domain" class="settings-grid" v-loading="loading">
      <article class="panel">
        <header class="panel__head">
          <div>
            <h3 class="panel__title">婚礼信息</h3>
            <p class="panel__desc">
              {{ auth.isLandlord ? '房东可以编辑任意域的信息与状态。' : '在自己的域里填写新人信息与婚礼安排。' }}
            </p>
          </div>
        </header>
        <div class="panel__body">
          <el-alert
            v-if="readOnly"
            class="readonly-alert"
            type="warning"
            :closable="false"
            show-icon
            title="该域已被房东停用，暂时无法修改配置"
          />
          <el-form ref="formRef" :model="form" :rules="rules" label-position="top" :disabled="readOnly">
            <el-form-item label="组会名称" prop="name">
              <el-input v-model="form.name" maxlength="128" placeholder="例如：张伟 & 李娜 的婚礼" />
            </el-form-item>
            <el-row :gutter="16">
              <el-col :span="12">
                <el-form-item label="新郎">
                  <el-input v-model="form.groomName" placeholder="新郎姓名" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="新娘">
                  <el-input v-model="form.brideName" placeholder="新娘姓名" />
                </el-form-item>
              </el-col>
            </el-row>
            <el-row :gutter="16">
              <el-col :span="12">
                <el-form-item label="婚期">
                  <el-date-picker
                    v-model="form.weddingDate"
                    type="date"
                    value-format="YYYY-MM-DD"
                    placeholder="选择婚期"
                    style="width: 100%"
                  />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="场地">
                  <el-input v-model="form.venue" placeholder="例如：杭州 · 云栖竹径" />
                </el-form-item>
              </el-col>
            </el-row>
            <el-form-item label="备注">
              <el-input
                v-model="form.remark"
                type="textarea"
                :rows="3"
                maxlength="255"
                show-word-limit
                placeholder="婚礼主题、流程备注等"
              />
            </el-form-item>
            <el-form-item v-if="canEditStatus" label="域状态">
              <el-select v-model="status" style="width: 200px">
                <el-option label="正常" value="ACTIVE" />
                <el-option label="停用" value="SUSPENDED" />
              </el-select>
            </el-form-item>
          </el-form>

          <div v-if="!canEditStatus" class="status-line">
            <span class="status-line__label">域状态</span>
            <div class="status-line__value">
              <el-tag :type="domain.status === 'ACTIVE' ? 'success' : 'warning'" size="small">
                {{ domain.status === 'ACTIVE' ? '正常' : '停用' }}
              </el-tag>
              <span class="muted">域状态由房东管理</span>
            </div>
          </div>

          <div class="form-actions">
            <el-button type="primary" :loading="saving" :disabled="readOnly" @click="save">
              保存配置
            </el-button>
            <el-button @click="reset">还原</el-button>
          </div>
        </div>
      </article>

      <aside class="side">
        <article class="panel">
          <header class="panel__head">
            <div>
              <h3 class="panel__title">域信息</h3>
              <p class="panel__desc">域是这场婚礼的独立空间</p>
            </div>
          </header>
          <div class="panel__body">
            <div class="meta">
              <div class="meta__row">
                <span class="meta__label">域标识</span>
                <div class="meta__value">
                  <span class="mono">{{ domain.domainKey }}</span>
                  <el-button link type="primary" :icon="CopyDocument" @click="copyKey">复制</el-button>
                </div>
              </div>
              <div class="meta__row">
                <span class="meta__label">新人</span>
                <span class="meta__value">{{ coupleName(domain) }}</span>
              </div>
              <div class="meta__row">
                <span class="meta__label">婚期</span>
                <span class="meta__value">{{ formatDate(domain.weddingDate) }}</span>
              </div>
              <div class="meta__row">
                <span class="meta__label">可访问账号</span>
                <span class="meta__value">{{ domain.accountCount }} 个</span>
              </div>
              <div class="meta__row">
                <span class="meta__label">创建时间</span>
                <span class="meta__value">{{ formatDateTime(domain.createdAt) }}</span>
              </div>
              <div class="meta__row">
                <span class="meta__label">最近更新</span>
                <span class="meta__value">{{ formatDateTime(domain.updatedAt) }}</span>
              </div>
            </div>

            <p class="tip">
              {{
                auth.isLandlord
                  ? '超级账号拥有全部域的权限，可在右上角切换到其他域继续配置。'
                  : '你只能看到并进入被授权的域，右上角可以切换。'
              }}
            </p>
          </div>
        </article>
      </aside>
    </div>

    <article v-else class="panel">
      <div class="panel__body">
        <el-empty :image-size="80" :description="loading ? '加载中…' : '暂时无法加载该域'" />
      </div>
    </article>
  </div>
</template>

<style scoped>
.settings-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(300px, 0.8fr);
  gap: 18px;
  align-items: start;
}

.domain-picker {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.domain-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 18px;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 6px;
  transition: border-color 0.18s ease, box-shadow 0.18s ease, transform 0.18s ease;
}

.domain-card:hover {
  border-color: var(--sage);
  box-shadow: 0 18px 38px -28px rgba(185, 60, 104, 0.55);
  transform: translateY(-2px);
}

.domain-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.domain-card__name {
  overflow: hidden;
  font-size: 15px;
  font-weight: 600;
  color: var(--ink);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.domain-card__couple {
  margin: 0;
  font-size: 13px;
  color: var(--ink-soft);
}

.domain-card__meta {
  margin: 0;
  color: var(--muted);
}

.domain-card__action {
  margin-top: 8px;
  font-size: 12px;
  color: var(--sage-deep);
}

@media (max-width: 960px) {
  .domain-picker {
    grid-template-columns: 1fr;
  }
}

.side {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.meta {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  background: var(--paper-2);
  border: 1px solid var(--line);
  border-radius: 4px;
}

.meta__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
}

.meta__label {
  color: var(--muted);
  white-space: nowrap;
}

.meta__value {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 500;
  text-align: right;
  word-break: break-all;
}

.status-line {
  margin-bottom: 18px;
}

.status-line__label {
  display: block;
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 500;
  color: var(--ink-soft);
}

.status-line__value {
  display: flex;
  align-items: center;
  gap: 10px;
}

.readonly-alert {
  margin-bottom: 18px;
}

.form-actions {
  display: flex;
  gap: 10px;
  padding-top: 6px;
}

.tip {
  margin: 16px 0 0;
  font-size: 12px;
  line-height: 1.8;
  color: var(--muted);
}

@media (max-width: 1180px) {
  .settings-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {
  .form-actions {
    flex-direction: column;
  }

  .form-actions .el-button {
    width: 100%;
    margin-left: 0;
  }
}
</style>
