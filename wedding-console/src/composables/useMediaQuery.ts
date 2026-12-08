import { onBeforeUnmount, onMounted, ref } from 'vue'

/** 响应式媒体查询，用于在移动端切换渲染结构（如表格 → 卡片）。 */
export function useMediaQuery(query: string) {
  const matches = ref(typeof window !== 'undefined' ? window.matchMedia(query).matches : false)
  let media: MediaQueryList | null = null

  const update = (event: MediaQueryListEvent) => {
    matches.value = event.matches
  }

  onMounted(() => {
    media = window.matchMedia(query)
    matches.value = media.matches
    media.addEventListener('change', update)
  })

  onBeforeUnmount(() => {
    media?.removeEventListener('change', update)
  })

  return matches
}

export function useIsMobile() {
  return useMediaQuery('(max-width: 1280px)')
}
