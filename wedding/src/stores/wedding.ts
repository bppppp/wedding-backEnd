import { computed, ref } from 'vue'
import { defineStore } from 'pinia'

export interface WeddingInfo {
  groom: string
  bride: string
  date: string
  venue: string
}

/** 婚礼基础信息 Store：setup 写法，后续接后端时把初始化换成接口数据即可 */
export const useWeddingStore = defineStore('wedding', () => {
  const info = ref<WeddingInfo>({
    groom: '先生',
    bride: '女士',
    date: '2027-05-20',
    venue: '花园宴会厅',
  })

  const guestCount = ref(128)
  const checkedIn = ref(86)

  const checkInRate = computed(() =>
    guestCount.value === 0 ? 0 : Math.round((checkedIn.value / guestCount.value) * 100),
  )

  /** 倒计时用函数而非 computed：computed 会缓存 Date.now()，不会随时间自动刷新 */
  function getCountdownDays(): number {
    const target = new Date(`${info.value.date}T00:00:00`).getTime()
    const diff = target - Date.now()
    return diff > 0 ? Math.ceil(diff / 86_400_000) : 0
  }

  function setInfo(patch: Partial<WeddingInfo>) {
    info.value = { ...info.value, ...patch }
  }

  return { info, guestCount, checkedIn, checkInRate, getCountdownDays, setInfo }
})
