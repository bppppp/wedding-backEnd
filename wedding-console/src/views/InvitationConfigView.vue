<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { invitationApi, type InvitationConfig, type InvitationItem, type InvitationProfileSummary } from '@/api/invitation'
import { domainApi } from '@/api/domain'
import InvitationTextField from '@/components/InvitationTextField.vue'
import { invitationSections } from '@/invitationFields'
import { useAuthStore } from '@/stores/auth'
import type { DomainView } from '@/types'
import { coupleName, formatDate } from '@/utils/format'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const profileId = computed(() => Number(route.params.profileId))
const selectedSection = ref(invitationSections[0].key)
const section = computed(() => invitationSections.find((item) => item.key === selectedSection.value)
  ?? invitationSections[0])
const config = ref<InvitationConfig>(emptyConfig())
const profile = ref<InvitationProfileSummary>()
const name = ref('')
const loadedDomain = ref<number>()
const domainDetails = ref<DomainView>()
const loading = ref(false)
const saving = ref(false)
const pendingUploads = ref(0)
const loadFailed = ref(false)
let loadSequence = 0

const readOnly = computed(() => !auth.isLandlord && domainDetails.value?.status === 'SUSPENDED')
const sectionValues = computed(() => config.value.sections[section.value.key])
const poseImage = { key: 'image', label: '动作图片', kind: 'image' } as const
const poseLine = { key: 'line', label: '点击后显示的台词', kind: 'textarea' } as const

function emptyConfig(): InvitationConfig {
  return {
    sections: Object.fromEntries(invitationSections.map((item) => {
      const fields: Record<string, string | boolean> = {}
      if (item.canDisable) fields.enabled = true
      return [item.key, fields]
    })),
    lists: Object.fromEntries(invitationSections.flatMap((item) => item.lists ?? [])
      .map((list) => [list.key, []]))
  }
}

async function load(domainId = auth.activeDomainId) {
  const sequence = ++loadSequence
  loadedDomain.value = undefined
  domainDetails.value = undefined
  loadFailed.value = false
  loading.value = Boolean(domainId)
  config.value = emptyConfig()
  profile.value = undefined
  name.value = ''
  if (domainId === null || !Number.isSafeInteger(profileId.value) || profileId.value < 1) return

  try {
    const [saved, details] = await Promise.all([invitationApi.get(domainId, profileId.value), domainApi.get(domainId)])
    if (sequence !== loadSequence) return

    for (const [key, values] of Object.entries(saved.config.sections)) {
      config.value.sections[key] = { ...config.value.sections[key], ...values }
    }
    config.value.sections.basics.showVenue ??= true
    config.value.sections.cover.illustrated ??= !config.value.sections.cover.background
    Object.assign(config.value.lists, saved.config.lists)
    for (const character of config.value.lists.characters) {
      character.poses ??= (['front', 'flip'] as const).flatMap((state) => {
        const image = character.fields[state + 'Image']
        return image ? [{ id: state, image, line: character.fields[state + 'Line'] ?? '' }] : []
      })
      for (const key of ['frontImage', 'flipImage', 'frontLine', 'flipLine']) delete character.fields[key]
    }
    profile.value = saved.summary
    name.value = saved.summary.name
    domainDetails.value = details
    loadedDomain.value = domainId
  } catch {
    if (sequence === loadSequence) loadFailed.value = true
  } finally {
    if (sequence === loadSequence) loading.value = false
  }
}

watch(profileId, () => { void load() }, { immediate: true })
watch(() => auth.activeDomainId, () => {
  loadSequence++
  loadedDomain.value = undefined
  if (auth.activeDomainId !== null) void router.replace({ name: 'invitation-profiles' })
})
onBeforeUnmount(() => { loadSequence++ })

function newId() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), (part) => part.toString(16).padStart(8, '0')).join('')
}

function addItem(listKey: string) {
  const item: InvitationItem = { id: newId(), fields: {} }
  if (listKey === 'characters') item.poses = []
  config.value.lists[listKey].push(item)
}

function move<T>(items: T[], index: number, amount: number) {
  const destination = index + amount
  if (destination < 0 || destination >= items.length) return
  const [item] = items.splice(index, 1)
  items.splice(destination, 0, item)
}

async function addPoses(character: InvitationItem, event: Event) {
  const input = event.currentTarget as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (!files.length || readOnly.value || saving.value || pendingUploads.value || !character.poses) return
  const sequence = loadSequence
  pendingUploads.value++
  try {
    for (const file of files) {
      if (sequence !== loadSequence) break
      if (!file.size || file.size > 8 * 1024 * 1024) {
        ElMessage.warning(`${file.name} 需要小于或等于 8 MB`)
        continue
      }
      try {
        const image = await uploadImage(file)
        if (sequence === loadSequence) character.poses.push({ id: newId(), image: image.url, line: '' })
      } catch {
        // Continue processing the remaining files after the request layer shows the error.
      }
    }
  } finally {
    pendingUploads.value--
  }
}

async function uploadImage(file: File) {
  const domainId = loadedDomain.value
  if (domainId === undefined || domainId !== auth.activeDomainId || readOnly.value || saving.value) {
    throw new Error('当前域无法上传')
  }
  pendingUploads.value++
  try {
    return await invitationApi.uploadImage(domainId, file)
  } finally {
    pendingUploads.value--
  }
}

async function save() {
  const domainId = loadedDomain.value
  const currentProfile = profile.value
  if (domainId === undefined || !currentProfile || domainId !== auth.activeDomainId || readOnly.value || saving.value || pendingUploads.value) return
  if (!name.value.trim()) {
    selectedSection.value = 'basics'
    ElMessage.warning('请输入请柬名称')
    return
  }

  const invalidStory = config.value.lists.stories.findIndex(({ fields }) =>
    !fields.image?.trim() || !fields.description?.trim())
  if (invalidStory !== -1) {
    selectedSection.value = 'story'
    ElMessage.warning(`第 ${invalidStory + 1} 张故事卡需要照片和说明`)
    return
  }

  const sequence = loadSequence
  saving.value = true
  try {
    const saved = await invitationApi.save(domainId, currentProfile.id, {
      name: name.value.trim(),
      version: currentProfile.version,
      config: config.value
    })
    if (sequence === loadSequence) {
      profile.value = saved
      name.value = saved.name
      ElMessage.success('请柬配置已保存')
    }
  } catch {
    // 请求层展示错误，保留本次编辑的内容。
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h2>{{ profile?.name || '编辑请柬' }}</h2>
        <p v-if="domainDetails">{{ domainDetails.name }} · {{ profile?.published ? '已生效' : '未生效' }}</p>
      </div>
      <RouterLink class="config-back" :to="{ name: 'invitation-profiles' }">返回请柬管理</RouterLink>
    </div>

    <article v-if="!auth.activeDomain" class="panel">
      <div class="panel__body"><el-empty description="请先在右上角选择一个婚礼域" /></div>
    </article>
    <article v-else-if="loadedDomain === undefined" class="panel" v-loading="loading">
      <div class="panel__body">
        <el-empty :description="loadFailed ? '暂时无法加载请柬配置' : '正在加载配置…'">
          <el-button v-if="loadFailed" @click="load(auth.activeDomainId)">重试</el-button>
        </el-empty>
      </div>
    </article>

    <article v-else class="panel config-panel">
      <el-tabs v-model="selectedSection" class="config-tabs" :before-leave="() => pendingUploads === 0">
        <el-tab-pane v-for="item in invitationSections" :key="item.key" :label="item.title" :name="item.key" />
      </el-tabs>
      <div class="panel__body config-content">
        <el-alert v-if="readOnly" type="warning" :closable="false" show-icon title="当前域已停用，配置只读" />
        <div v-if="section.key === 'basics' && domainDetails" class="domain-basics">
          <div>
            <strong>{{ coupleName(domainDetails) }}</strong><br>{{ formatDate(domainDetails.weddingDate) }} · {{ domainDetails.venue || '尚未填写场地' }}
            <p>请柬会带入这里的婚礼日期、场地和新人姓名。下方的显示名可用于请柬落款，签到时间和地址会写进信纸。</p>
          </div>
          <RouterLink to="/domain/settings">编辑姓名、日期和场地</RouterLink>
        </div>
        <el-form label-position="top" :disabled="readOnly || saving" :key="`${loadedDomain}:${section.key}`" @submit.prevent>
          <el-form-item v-if="section.key === 'basics'" label="配置名称" required>
            <el-input v-model="name" maxlength="80" />
          </el-form-item>
          <el-form-item v-if="section.key === 'basics'" label="在信纸上显示域场地">
            <el-switch v-model="sectionValues.showVenue" />
          </el-form-item>
          <el-form-item v-if="section.key === 'cover'" label="启用风车插画场景与四角色站位">
            <el-switch v-model="sectionValues.illustrated" />
          </el-form-item>
          <el-form-item v-if="section.canDisable" label="在请柬中显示此页">
            <el-switch v-model="sectionValues.enabled" aria-label="在请柬中显示此页" />
          </el-form-item>
          <div class="config-fields">
            <InvitationTextField v-for="field in section.fields" :key="field.key" :field="field"
              :upload-image="uploadImage" :disabled="readOnly || saving"
              v-model="(sectionValues[field.key] as string | undefined)" />
          </div>
          <section v-for="list in section.lists" :key="list.key" class="config-list" :aria-label="list.title">
            <header class="config-list__head">
              <div>
                <h3>{{ list.title }}</h3>
                <p v-if="list.key === 'stories'">每张卡配一张照片和一段说明，可只添加一张。</p>
                <p v-if="list.key === 'characters'">可多选上传动作图。第一张是初始动作，宾客点击后按顺序循环切换。</p>
              </div>
              <el-button type="primary" plain @click="addItem(list.key)">添加{{ list.entry }}</el-button>
            </header>
            <p v-if="!config.lists[list.key].length" class="config-empty">还没有{{ list.entry }}</p>
            <article v-for="(item, index) in config.lists[list.key]" :key="item.id" class="config-entry">
              <div class="config-entry__head">
                <h4>{{ list.entry }} {{ index + 1 }}</h4>
                <div class="config-entry__actions">
                  <el-button link :disabled="index === 0" @click="move(config.lists[list.key], index, -1)">上移</el-button>
                  <el-button link :disabled="index === config.lists[list.key].length - 1"
                    @click="move(config.lists[list.key], index, 1)">下移</el-button>
                  <el-button link type="danger" :disabled="pendingUploads > 0" @click="config.lists[list.key].splice(index, 1)">删除</el-button>
                </div>
              </div>
              <div class="config-fields">
                <InvitationTextField v-for="field in list.fields" :key="field.key" :field="field"
                  :upload-image="uploadImage" :disabled="readOnly || saving" v-model="item.fields[field.key]" />
              </div>
              <section v-if="item.poses" class="config-poses" aria-label="角色动作">
                <div class="config-entry__head">
                  <h4>动作图片</h4>
                  <label class="pose-picker" :class="{ 'is-disabled': readOnly || saving || pendingUploads > 0 }">
                    添加动作图片
                    <input type="file" multiple accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                      :disabled="readOnly || saving || pendingUploads > 0" @change="addPoses(item, $event)" />
                  </label>
                </div>
                <p v-if="!item.poses.length" class="config-empty">请为角色上传动作图片。</p>
                <article v-for="(pose, index) in item.poses" :key="pose.id" class="pose-entry">
                  <div class="config-entry__head">
                    <strong>{{ index === 0 ? '1 · 初始动作' : `动作 ${index + 1}` }}</strong>
                    <div class="config-entry__actions">
                      <el-button link :disabled="index === 0 || pendingUploads > 0"
                        @click="move(item.poses, index, -1)">上移</el-button>
                      <el-button link :disabled="index === item.poses.length - 1 || pendingUploads > 0"
                        @click="move(item.poses, index, 1)">下移</el-button>
                      <el-button link type="danger" :disabled="pendingUploads > 0" @click="item.poses.splice(index, 1)">删除</el-button>
                    </div>
                  </div>
                  <div class="config-fields">
                    <InvitationTextField :field="poseImage" :upload-image="uploadImage"
                      :disabled="readOnly || saving || pendingUploads > 0" v-model="pose.image" hide-clear />
                    <InvitationTextField :field="poseLine" :upload-image="uploadImage" v-model="pose.line" />
                  </div>
                </article>
              </section>
              <details v-if="list.extraFields" class="config-entry__extra">
                <summary>更多字段</summary>
                <div class="config-fields">
                  <InvitationTextField v-for="field in list.extraFields" :key="field.key" :field="field"
                    :upload-image="uploadImage" :disabled="readOnly || saving" v-model="item.fields[field.key]" />
                </div>
              </details>
            </article>
          </section>
        </el-form>
      </div>
      <footer class="config-actions">
        <el-button :disabled="saving || pendingUploads > 0" @click="load(auth.activeDomainId)">重新加载</el-button>
        <el-button type="primary" :disabled="readOnly || pendingUploads > 0" :loading="saving" @click="save">保存配置</el-button>
      </footer>
    </article>
  </div>
</template>

<style scoped>
.config-tabs { padding-inline: 20px; }
.config-back { color: var(--sage-deep); }
.config-content { max-width: 920px; }
.config-content > * + * { margin-top: 16px; }
.config-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 20px; }
.domain-basics, .config-list__head, .config-entry__head, .config-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.domain-basics { padding: 13px 16px; background: var(--paper-2); border: 1px solid var(--line); border-radius: 6px; }
.domain-basics a { color: var(--sage-deep); white-space: nowrap; }
.domain-basics p { margin: 6px 0 0; color: var(--muted); font-size: 13px; }
.config-list { display: grid; gap: 12px; margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--line); }
.config-list p { margin: 4px 0 0; color: var(--muted); font-size: 13px; }
.config-list h3, .config-entry h4 { margin: 0; }
.config-entry { padding: 12px 14px 0; border: 1px solid var(--line); border-radius: 6px; }
.config-entry__head { margin-bottom: 12px; }
.config-entry__actions { flex: none; }
.config-entry__extra { margin-bottom: 12px; color: var(--ink-soft); font-size: 13px; }
.config-entry__extra summary { cursor: pointer; }
.config-entry__extra .config-fields { margin-top: 12px; }
.config-poses { margin-bottom: 14px; border-top: 1px solid var(--line); padding-top: 12px; }
.pose-entry { padding: 12px 14px 0; margin-top: 8px; border: 1px solid var(--line); border-radius: 6px; }
.pose-picker { position: relative; color: var(--sage-deep); cursor: pointer; }
.pose-picker:focus-within { outline: 2px solid currentColor; outline-offset: 3px; }
.pose-picker input { position: absolute; inset: 0; width: 100%; opacity: 0; cursor: inherit; }
.pose-picker.is-disabled { opacity: .5; cursor: default; }
.config-empty { padding: 14px; text-align: center; background: var(--paper-2); border-radius: 6px; }
.config-actions {
  position: sticky;
  z-index: 2;
  bottom: 0;
  justify-content: flex-end;
  padding: 14px 20px;
  background: var(--panel);
  border-top: 1px solid var(--line);
  border-radius: 0 0 10px 10px;
}
@media (max-width: 600px) {
  .config-fields { grid-template-columns: 1fr; }
  .domain-basics { align-items: flex-start; flex-direction: column; }
}
</style>
