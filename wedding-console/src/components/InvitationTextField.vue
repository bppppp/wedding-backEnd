<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Upload, ZoomIn } from '@element-plus/icons-vue'
import type { TextField } from '@/invitationFields'
import { api } from '@/api/http'

const props = defineProps<{
  field: TextField
  uploadImage: (file: File) => Promise<{ url: string }>
  disabled?: boolean
  hideClear?: boolean
}>()
const value = defineModel<string>({ default: '' })
const picker = ref<HTMLInputElement>()
const uploading = ref(false)
const fileName = ref('')
const thumbnailUrl = ref('')
const previewOpen = ref(false)
const previewLoading = ref(false)
const previewFailed = ref(false)
let disposed = false
let uploadedImage: { url: string; file: File } | undefined

onBeforeUnmount(() => { disposed = true })
watch(value, async (url, _, onCleanup) => {
  if (props.field.kind !== 'image') return
  previewOpen.value = false
  thumbnailUrl.value = ''
  previewFailed.value = false
  previewLoading.value = false
  const address = url?.trim()
  const localFile = uploadedImage?.url === address ? uploadedImage?.file : undefined
  uploadedImage = undefined
  if (!address) return

  const request = new AbortController()
  let objectUrl: string | undefined
  onCleanup(() => {
    request.abort()
    if (objectUrl) URL.revokeObjectURL(objectUrl)
  })

  if (localFile) {
    objectUrl = URL.createObjectURL(localFile)
    thumbnailUrl.value = objectUrl
    return
  }

  if (!/^\/api\/domains\/\d+\/invitation\/images\/[\da-f-]+$/.test(address)) {
    thumbnailUrl.value = address
    return
  }

  previewLoading.value = true
  try {
    const file = await api.image(address, request.signal)
    if (request.signal.aborted) return
    objectUrl = URL.createObjectURL(file)
    thumbnailUrl.value = objectUrl
  } catch {
    if (!request.signal.aborted) previewFailed.value = true
  } finally {
    if (!request.signal.aborted) previewLoading.value = false
  }
}, { immediate: true })

async function upload(event: Event) {
  const input = event.currentTarget as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || props.disabled || uploading.value) return
  if (!file.size || file.size > 8 * 1024 * 1024) {
    ElMessage.warning('请选择一张不超过 8 MB 的图片')
    return
  }

  uploading.value = true
  try {
    const result = await props.uploadImage(file)
    if (!disposed) {
      uploadedImage = { url: result.url, file }
      value.value = result.url
      fileName.value = file.name
    }
  } catch {
    // 请求层展示错误，保留原来的图片。
  } finally {
    uploading.value = false
  }
}
</script>

<template>
  <el-form-item :label="field.label" :required="field.required">
    <div v-if="field.kind === 'image'" class="image-field">
      <button v-if="thumbnailUrl && !previewFailed" :key="thumbnailUrl" class="image-field__preview"
        type="button" :aria-label="`预览${field.label}`" title="点击查看大图" @click="previewOpen = true">
        <img class="image-field__thumbnail" :src="thumbnailUrl" alt="" @error="previewFailed = true" />
        <span class="image-field__zoom" aria-hidden="true"><el-icon><ZoomIn /></el-icon></span>
      </button>
      <span v-else-if="previewLoading" class="image-field__status" role="status">正在加载图片…</span>
      <span v-else-if="previewFailed" class="image-field__status" role="status">图片预览暂不可用</span>
      <el-image-viewer v-if="previewOpen && thumbnailUrl" :url-list="[thumbnailUrl]" teleported
        hide-on-click-modal @close="previewOpen = false" />
      <input ref="picker" type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        hidden :aria-label="field.label" :disabled="disabled || uploading" @change="upload" />
      <div class="image-field__actions">
        <el-button :icon="Upload" :loading="uploading" :disabled="disabled" @click="picker?.click()">
          {{ value ? '替换图片' : '上传图片' }}
        </el-button>
        <el-button v-if="value && !hideClear" link type="danger" :disabled="disabled || uploading"
          @click="value = ''; fileName = ''">清除</el-button>
      </div>
      <span v-if="value" class="image-field__status" role="status">
        {{ fileName || '已配置图片' }}
      </span>
      <span v-else class="image-field__status">JPG、PNG、WebP，单张不超过 8 MB</span>
    </div>
    <el-input
      v-else
      v-model="value"
      :type="field.kind === 'textarea' ? 'textarea' : field.kind === 'time' ? 'time' : 'text'"
      :rows="field.kind === 'textarea' ? 3 : undefined"
    />
  </el-form-item>
</template>

<style scoped>
.image-field { display: grid; gap: 4px; min-width: 0; width: 100%; }
.image-field__actions { display: flex; flex-wrap: wrap; align-items: center; }
.image-field__status { color: var(--muted); font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
.image-field__preview {
  position: relative;
  width: min(100%, 152px);
  padding: 3px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--paper-2);
  cursor: zoom-in;
}
.image-field__preview:hover, .image-field__preview:focus-visible { border-color: var(--sage-deep); }
.image-field__preview:focus-visible { outline: 2px solid var(--sage-deep); outline-offset: 2px; }
.image-field__thumbnail { display: block; width: 100%; height: 106px; object-fit: contain; border-radius: 3px; }
.image-field__zoom {
  position: absolute;
  right: 5px;
  bottom: 5px;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 4px;
  background: #283b33e8;
  color: #fff;
  font-size: 14px;
}
</style>
