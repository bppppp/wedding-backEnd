<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { authApi } from '@/api/auth'
import { useAuthStore } from '@/stores/auth'
import { formatDateTime } from '@/utils/format'

const auth = useAuthStore()
const router = useRouter()

const formRef = ref<FormInstance>()
const saving = ref(false)
const form = reactive({
  oldPassword: '',
  newPassword: '',
  confirmPassword: ''
})

const initials = computed(() => (auth.displayName || 'W').slice(0, 1).toUpperCase())
const roleLabel = computed(() => (auth.isLandlord ? '房东 · 超级账号' : '租户 · 新人'))

const validateConfirm: FormRules['confirmPassword'] = [
  { required: true, message: '请再次输入新密码', trigger: 'blur' },
  {
    validator: (_rule, value, callback) => {
      if (value !== form.newPassword) {
        callback(new Error('两次输入的密码不一致'))
        return
      }
      callback()
    },
    trigger: 'blur'
  }
]

const rules: FormRules = {
  oldPassword: [{ required: true, message: '请输入原密码', trigger: 'blur' }],
  newPassword: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 6, message: '密码至少 6 位', trigger: 'blur' }
  ],
  confirmPassword: validateConfirm
}

async function submitPassword() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) {
    return
  }
  saving.value = true
  try {
    await authApi.changePassword({
      oldPassword: form.oldPassword,
      newPassword: form.newPassword
    })
    ElMessage.success('密码已更新')
    form.oldPassword = ''
    form.newPassword = ''
    form.confirmPassword = ''
    formRef.value?.clearValidate()
  } catch {
    // 拦截器已提示
  } finally {
    saving.value = false
  }
}

async function logout() {
  try {
    await ElMessageBox.confirm('退出后需要重新登录，确定退出吗？', '退出登录', {
      type: 'warning',
      confirmButtonText: '退出',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  await auth.logout()
  await router.replace('/login')
}
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h2>个人中心</h2>
        <p>查看账号信息、有效域，并修改自己的登录密码。</p>
      </div>
      <el-button @click="logout">退出登录</el-button>
    </div>

    <div class="profile-grid">
      <article class="panel">
        <div class="panel__body">
          <div class="profile-head">
            <el-avatar :size="64" class="avatar">{{ initials }}</el-avatar>
            <div class="profile-head__text">
              <h3>{{ auth.displayName }}</h3>
              <p class="muted">@{{ auth.account?.username }}</p>
              <el-tag :type="auth.isLandlord ? 'warning' : 'primary'" size="small" effect="plain">
                {{ roleLabel }}
              </el-tag>
            </div>
          </div>

          <div class="info-list">
            <div class="info-row">
              <span>账号状态</span>
              <el-tag :type="auth.account?.status === 'ACTIVE' ? 'success' : 'info'" size="small">
                {{ auth.account?.status === 'ACTIVE' ? '正常' : '停用' }}
              </el-tag>
            </div>
            <div class="info-row">
              <span>最近登录</span>
              <strong>{{ formatDateTime(auth.account?.lastLoginAt) }}</strong>
            </div>
            <div class="info-row">
              <span>创建时间</span>
              <strong>{{ formatDateTime(auth.account?.createdAt) }}</strong>
            </div>
          </div>

          <div class="domains-block">
            <div class="domains-block__head">
              <span>有效域</span>
              <span class="muted">{{ auth.isLandlord ? '超级账号拥有全部域' : `${auth.domains.length} 个域` }}</span>
            </div>
            <div v-if="auth.domains.length" class="domain-list">
              <span
                v-for="domain in auth.domains"
                :key="domain.id"
                class="domain-pill"
                :class="{ 'is-active': domain.id === auth.activeDomainId }"
              >
                {{ domain.name }}
              </span>
            </div>
            <p v-else class="empty-hint">还没有可访问的域，请联系房东开通。</p>
          </div>
        </div>
      </article>

      <article class="panel">
        <header class="panel__head">
          <div>
            <h3 class="panel__title">修改密码</h3>
            <p class="panel__desc">修改后请使用新密码重新登录其他设备。</p>
          </div>
        </header>
        <div class="panel__body">
          <el-form ref="formRef" :model="form" :rules="rules" label-position="top">
            <el-form-item label="原密码" prop="oldPassword">
              <el-input v-model="form.oldPassword" type="password" show-password autocomplete="current-password" />
            </el-form-item>
            <el-form-item label="新密码" prop="newPassword">
              <el-input v-model="form.newPassword" type="password" show-password autocomplete="new-password" />
            </el-form-item>
            <el-form-item label="确认新密码" prop="confirmPassword">
              <el-input v-model="form.confirmPassword" type="password" show-password autocomplete="new-password" />
            </el-form-item>
            <el-button type="primary" :loading="saving" @click="submitPassword">保存新密码</el-button>
          </el-form>
        </div>
      </article>
    </div>
  </div>
</template>

<style scoped>
.profile-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 18px;
  align-items: start;
}

.profile-head {
  display: flex;
  align-items: center;
  gap: 18px;
  padding-bottom: 22px;
  border-bottom: 1px solid var(--line);
}

.avatar {
  font-size: 24px;
  color: #fff;
  background: var(--olive);
  box-shadow: inset 0 0 0 1px rgba(166, 135, 91, 0.6);
}

.profile-head__text h3 {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
}

.profile-head__text p {
  margin: 2px 0 8px;
  font-size: 12px;
}

.info-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 20px 0;
  border-bottom: 1px solid var(--line);
}

.info-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
}

.info-row span {
  color: var(--muted);
}

.info-row strong {
  font-weight: 500;
}

.domains-block {
  padding-top: 20px;
}

.domains-block__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  font-size: 13px;
  font-weight: 500;
}

.domain-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.domain-pill {
  padding: 5px 12px;
  font-size: 12px;
  color: var(--ink-soft);
  background: var(--paper-2);
  border: 1px solid var(--line);
  border-radius: 999px;
}

.domain-pill.is-active {
  color: var(--sage-deep);
  background: var(--sage-soft);
  border-color: var(--sage);
}

@media (max-width: 1080px) {
  .profile-grid {
    grid-template-columns: 1fr;
  }
}
</style>
