<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { art, cityForStamp, wedding } from '@/invitation'
import InvitationPaper from './InvitationPaper.vue'
import OpeningEnvelope from './OpeningEnvelope.vue'

const route = useRoute()
const router = useRouter()
const screenshot = route.name === 'screenshot'
const back = route.name === 'egg'
const phase = ref(screenshot || back || route.query.read === '1' ? 'reading' : 'sealed')
const city = computed(() => cityForStamp(route.query.city))
const stampQuery = computed(() => ({ city: city.value.image }))
const readingRoute = computed(() => ({ name: 'letter', query: { ...stampQuery.value, read: '1' } }))
const expanded = ref(false)
const revealReading = ref(route.query.read === '1')

function finish() {
  revealReading.value = true
  phase.value = 'reading'
}

function openLetter() {
  if (phase.value !== 'sealed') return
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    finish()
    return
  }
  phase.value = 'opening'
}

function onEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  if (screenshot) void router.replace(readingRoute.value)
  else if (phase.value === 'opening') finish()
}

onMounted(() => {
  window.addEventListener('keydown', onEscape)
  if (route.name === 'letter' && route.query.open === '1') openLetter()
})
onUnmounted(() => window.removeEventListener('keydown', onEscape))
</script>

<template>
  <main v-if="back" class="inv-page egg-page">
    <RouterLink class="back" :to="readingRoute" aria-label="回看请柬">‹</RouterLink>
    <header class="page-heading"><div class="ornament" aria-hidden="true">❧</div><h1>信里的彩蛋</h1></header>
    <article class="egg-note paper">
      <img :src="art(city.image)" alt="">
      <p lang="ko">와 주셔서 고마워요.</p>
      <p>谢谢你来。</p>
    </article>
    <section class="log-note paper">
      <p>wedding v1.0<br>{{ wedding.dateStamp }}</p>
      <button class="outline" :aria-expanded="expanded" aria-controls="change-log" @click="expanded = !expanded">
        {{ expanded ? '收起更新日志' : '展开更新日志' }}
      </button>
      <ul v-show="expanded" id="change-log">
        <li>新增｜两位主角，两位毛绒嘉宾。</li>
        <li>新增｜三枚可贴在请柬上的城市邮戳。</li>
        <li>已上线｜给你的这封请柬。</li>
      </ul>
    </section>
    <footer class="page-footer"><RouterLink class="primary" :to="readingRoute">回看请柬 ›</RouterLink></footer>
  </main>

  <main v-else-if="phase !== 'reading' && !screenshot" class="inv-page opening-page" :class="{ 'is-opening': phase === 'opening' }">
    <RouterLink class="back" :to="{ name: 'chat', query: stampQuery }" aria-label="返回纸上对话">‹</RouterLink>
    <h1 class="opening-page__title">一封婚礼来信</h1>
    <div class="seal-scene">
      <OpeningEnvelope :city="city" :opening="phase === 'opening'" @opened="finish" />
      <button class="seal-button" :disabled="phase === 'opening'" aria-label="点击火漆，拆开来信" @click="openLetter"></button>
    </div>
    <div class="opening-page__action">
      <p v-if="phase === 'sealed'" class="soft-hint">轻触信封，拆开来信</p>
      <button v-else class="outline" @click="finish">直接阅读请柬</button>
    </div>
  </main>

  <main v-else class="inv-page reading-page" :class="{ 'is-screenshot': screenshot, 'is-letter-arriving': revealReading }">
    <RouterLink v-if="!screenshot" class="back" :to="{ name: 'chat', query: stampQuery }" aria-label="返回纸上对话">‹</RouterLink>
    <InvitationPaper :city="city" :class="{ 'letter-paper--full': !screenshot }" />
    <footer v-if="!screenshot" class="letter-controls">
      <RouterLink class="outline" :to="{ name: 'screenshot', query: stampQuery }">截图版</RouterLink>
      <RouterLink class="primary" :to="{ name: 'egg', query: stampQuery }">翻到背面 ›</RouterLink>
    </footer>
  </main>
</template>
