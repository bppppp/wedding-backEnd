<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { Lock, User } from '@element-plus/icons-vue'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const formRef = ref<FormInstance>()
const loading = ref(false)
const form = reactive({
  username: '',
  password: ''
})

const rules: FormRules = {
  username: [{ required: true, message: '请输入登录名', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
}

function fill(username: string, password: string) {
  form.username = username
  form.password = password
}

async function submit() {
  if (!formRef.value) {
    return
  }
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) {
    return
  }
  loading.value = true
  try {
    await auth.login(form.username.trim(), form.password)
    ElMessage.success(`欢迎回来，${auth.displayName}`)
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/dashboard'
    await router.replace(redirect)
  } catch {
    // 错误提示由 http 拦截器统一处理
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="login">
    <section class="login__brand">
      <div class="brand-top">
        <div class="brand-mark">W</div>
        <div class="brand-name">
          <strong>Wedding</strong>
          <span>Console</span>
        </div>
      </div>

      <div class="brand-copy">
        <p class="brand-eyebrow">LANDLORD · TENANT · DOMAIN</p>
        <h1>让每一场婚礼<br />都有属于自己的域</h1>
        <p class="brand-desc">
          房东创建组会即开域，一对新人进入各自的域完成婚礼配置。账号只能看到被授权的域，超级账号拥有全部。
        </p>
      </div>

      <ul class="brand-points">
        <li><em>01</em> 新建组会，自动开启独立域</li>
        <li><em>02</em> 账号按域授权，越权即时拦截</li>
        <li><em>03</em> 右上角切换，数据随域切换</li>
      </ul>

      <div class="brand-rings" aria-hidden="true"><i></i><i></i><i></i></div>
    </section>

    <section class="login__form">
      <div class="form-card">
        <p class="form-eyebrow">WELCOME BACK</p>
        <h2>登录后台</h2>
        <p class="form-sub">使用房东或新人账号登录</p>

        <el-form
          ref="formRef"
          :model="form"
          :rules="rules"
          label-position="top"
          size="large"
          @submit.prevent="submit"
        >
          <el-form-item label="登录名" prop="username">
            <el-input
              v-model="form.username"
              :prefix-icon="User"
              placeholder="请输入登录名"
              autocomplete="username"
            />
          </el-form-item>
          <el-form-item label="密码" prop="password">
            <el-input
              v-model="form.password"
              type="password"
              :prefix-icon="Lock"
              placeholder="请输入密码"
              show-password
              autocomplete="current-password"
              @keyup.enter="submit"
            />
          </el-form-item>
          <el-button type="primary" class="submit" :loading="loading" @click="submit">
            登录
          </el-button>
        </el-form>

        <div class="demo">
          <span class="demo__label">演示账号（首次启动自动创建）</span>
          <div class="demo__chips">
            <button type="button" class="demo__chip" @click="fill('bppppp', 'bpppppwedding')">
              <strong>房东</strong> bppppp / bpppppwedding
            </button>
            <button type="button" class="demo__chip" @click="fill('couple', 'couple123')">
              <strong>新人</strong> couple / couple123
            </button>
          </div>
        </div>
      </div>

      <p class="foot">Wedding Console · 婚礼域管理后台</p>
    </section>
  </div>
</template>

<style scoped>
.login {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(420px, 0.95fr);
  min-height: 100vh;
  background:
    radial-gradient(900px 520px at 100% 0%, #efe9dc 0%, transparent 58%),
    var(--paper);
}

.login__brand {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 40px;
  padding: 52px 60px;
  overflow: hidden;
  color: var(--cream);
  background:
    radial-gradient(700px 500px at 88% 112%, rgba(166, 135, 91, 0.16), transparent 62%),
    linear-gradient(160deg, #333a2d 0%, #2c3227 55%, #252b21 100%);
}

.login__brand::before {
  position: absolute;
  top: -150px;
  right: -150px;
  width: 460px;
  height: 640px;
  pointer-events: none;
  content: "";
  border: 1px solid rgba(245, 240, 229, 0.12);
  border-radius: 50% 50% 0 0;
  transform: rotate(12deg);
}

.brand-top {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 14px;
}

.brand-mark {
  display: grid;
  width: 40px;
  height: 40px;
  place-items: center;
  font-family: var(--font-display);
  font-size: 24px;
  font-weight: 500;
  line-height: 1;
  color: var(--brass);
  background: transparent;
  border: 1px solid rgba(166, 135, 91, 0.78);
  border-radius: 2px;
}

.brand-name {
  display: flex;
  flex-direction: column;
  line-height: 1.1;
}

.brand-name strong {
  font-family: var(--font-display);
  font-size: 19px;
  font-weight: 500;
  letter-spacing: 0.03em;
  color: var(--cream);
}

.brand-name span {
  font-size: 8.5px;
  letter-spacing: 0.38em;
  text-transform: uppercase;
  color: rgba(245, 240, 229, 0.55);
}

.brand-copy {
  position: relative;
  z-index: 1;
  max-width: 520px;
}

.brand-eyebrow {
  margin: 0 0 20px;
  font-size: 10px;
  letter-spacing: 0.34em;
  color: var(--brass);
}

.brand-copy h1 {
  margin: 0;
  font-size: clamp(32px, 3.5vw, 44px);
  font-weight: 500;
  line-height: 1.5;
  letter-spacing: 0.07em;
  color: var(--cream);
}

.brand-desc {
  max-width: 440px;
  margin: 24px 0 0;
  font-size: 13.5px;
  line-height: 1.95;
  color: rgba(245, 240, 229, 0.62);
}

.brand-points {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 0;
  margin: 0;
  list-style: none;
}

.brand-points li {
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: 12.5px;
  letter-spacing: 0.02em;
  color: rgba(245, 240, 229, 0.72);
}

.brand-points em {
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  font-family: var(--font-display);
  font-size: 11px;
  font-style: normal;
  color: var(--brass);
  border: 1px solid rgba(166, 135, 91, 0.5);
  border-radius: 50%;
}

.brand-rings {
  position: absolute;
  right: -180px;
  bottom: -220px;
  width: 640px;
  height: 640px;
  pointer-events: none;
}

.brand-rings i {
  position: absolute;
  top: 50%;
  left: 50%;
  display: block;
  border: 1px solid rgba(245, 240, 229, 0.07);
  border-radius: 50%;
  transform: translate(-50%, -50%);
}

.brand-rings i:nth-child(1) {
  width: 280px;
  height: 280px;
  background: radial-gradient(circle, rgba(166, 135, 91, 0.12), transparent 70%);
}

.brand-rings i:nth-child(2) {
  width: 440px;
  height: 440px;
}

.brand-rings i:nth-child(3) {
  width: 620px;
  height: 620px;
  border-color: rgba(245, 240, 229, 0.045);
}

.login__form {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 24px;
  padding: 40px 24px;
}

.form-card {
  width: 100%;
  max-width: 390px;
  padding: 42px 38px 32px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 8px;
  box-shadow: var(--shadow-md);
}

.form-eyebrow {
  margin: 0 0 12px;
  font-size: 9.5px;
  letter-spacing: 0.32em;
  color: var(--brass);
}

.form-card h2 {
  margin: 0;
  font-size: 25px;
  font-weight: 500;
  letter-spacing: 0.06em;
  color: var(--ink);
}

.form-sub {
  margin: 10px 0 28px;
  font-size: 12.5px;
  color: var(--muted);
}

.submit {
  width: 100%;
  margin-top: 6px;
  letter-spacing: 0.24em;
}

.demo {
  padding-top: 22px;
  margin-top: 28px;
  border-top: 1px solid var(--line);
}

.demo__label {
  display: block;
  margin-bottom: 12px;
  font-size: 10px;
  letter-spacing: 0.14em;
  color: var(--muted);
  text-transform: uppercase;
}

.demo__chips {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.demo__chip {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 9px 12px;
  font-size: 12px;
  color: var(--ink-soft);
  text-align: left;
  cursor: pointer;
  background: transparent;
  border: 1px solid var(--line);
  border-radius: 3px;
  transition: background 0.18s ease, border-color 0.18s ease;
}

.demo__chip:hover {
  background: var(--sage-soft);
  border-color: var(--line-strong);
}

.demo__chip strong {
  color: var(--sage-deep);
  font-weight: 600;
}

.foot {
  font-size: 10.5px;
  letter-spacing: 0.12em;
  color: var(--muted);
}

@media (max-width: 960px) {
  .login {
    grid-template-columns: 1fr;
  }

  .login__brand {
    display: none;
  }

  .login__form {
    padding: 32px 20px;
  }
}

@media (max-width: 480px) {
  .login__form {
    padding: 24px 16px;
  }

  .form-card {
    padding: 30px 22px 24px;
  }

  .form-card h2 {
    font-size: 22px;
  }
}
</style>
