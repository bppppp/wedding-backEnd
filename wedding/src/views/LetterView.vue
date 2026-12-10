<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { adjacentChapter, art, chapterEnabled, cityForStamp, isDomainInvitation, sectionImage,
  sectionText, weddingDetails } from '@/invitation'
import InvitationPaper from './InvitationPaper.vue'
import OpeningEnvelope from './OpeningEnvelope.vue'

const route = useRoute()
const back = route.name === 'egg'
const wedding = weddingDetails()
const previousChapter = adjacentChapter('letter', -1)
const phase = ref(back || route.query.read === '1' ? 'reading' : 'sealed')
const city = computed(() => cityForStamp(route.query.city))
const stampQuery = computed(() => city.value ? { city: city.value.id } : {})
const readingRoute = computed(() => ({ name: 'letter', query: { ...stampQuery.value, read: '1' } }))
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

onMounted(() => {
  if (route.name === 'letter' && route.query.open === '1') openLetter()
})
</script>

<template>
  <main v-if="back" class="inv-page reading-page egg-page">
    <RouterLink class="back" :to="readingRoute" aria-label="回看请柬">‹</RouterLink>
    <article class="letter-paper letter-paper--full paper egg-paper">
      <img class="egg-landscape" :src="sectionImage('back', 'illustration', art('chat-divider'))" alt="">
      <header>
        <span class="ornament" aria-hidden="true">❧</span>
        <img v-if="city?.image" class="letter-stamp" :src="city.image" :alt="city.name + '邮戳'">
        <h1>{{ sectionText('back', 'title', '末尾彩蛋') }}</h1>
      </header>
      <div class="egg-thanks">
        <p v-if="sectionText('back', 'secondLanguage')">{{ sectionText('back', 'secondLanguage') }}</p>
        <p v-else-if="!isDomainInvitation()" lang="ko">와 주셔서 고마워요.</p>
        <p>{{ sectionText('back', 'thanks', '谢谢你来。') }}</p>
        <time v-if="wedding.isoDate" :datetime="wedding.isoDate">{{ wedding.dateStamp }}</time>
      </div>
    </article>
    <footer class="letter-controls"><RouterLink class="outline letter-end-link" :to="readingRoute">回看请柬</RouterLink></footer>
  </main>

  <main v-else-if="phase !== 'reading'" class="inv-page opening-page" :class="{ 'is-opening': phase === 'opening' }">
    <RouterLink class="back" :to="{ name: previousChapter, query: stampQuery }" aria-label="返回上一页">‹</RouterLink>
    <header class="opening-page__heading">
      <span class="chat-letter-ornament" aria-hidden="true">❧</span>
      <h1 class="opening-page__title">{{ sectionText('letter', 'envelopeTitle', '一封婚礼来信') }}</h1>
    </header>
    <div class="seal-scene">
      <OpeningEnvelope :city="city" :opening="phase === 'opening'" @opened="finish" />
      <button class="seal-button" :disabled="phase === 'opening'" aria-label="点击火漆，拆开来信" @click="openLetter"></button>
    </div>
    <div class="opening-page__hint">
      <p v-if="phase === 'sealed'" class="soft-hint">{{ sectionText('letter', 'openingHint', '轻触信封，拆开来信') }}</p>
    </div>
  </main>

  <main v-else class="inv-page reading-page" :class="{ 'is-letter-arriving': revealReading }">
    <RouterLink class="back" :to="{ name: previousChapter, query: stampQuery }" aria-label="返回上一页">‹</RouterLink>
    <InvitationPaper :city="city" class="letter-paper--full" />
    <footer v-if="chapterEnabled('egg')" class="letter-controls">
      <RouterLink class="primary letter-end-link" :to="{ name: 'egg', query: stampQuery }">
        {{ sectionText('back', 'button', '末尾彩蛋') }} <span aria-hidden="true">›</span>
      </RouterLink>
    </footer>
  </main>
</template>
