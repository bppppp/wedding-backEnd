<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { adjacentChapter, art, cityCards, cityForStamp, conversation, entries,
  sectionImage, sectionText, storyCards } from '@/invitation'
import OpeningEnvelope from './OpeningEnvelope.vue'

const route = useRoute()
const router = useRouter()
const chapter = route.name as 'story' | 'post' | 'chat'
const stories = storyCards()
const cities = cityCards()
const dialogue = conversation()
const greetings = entries('greetings').filter(({ fields }) => fields.text?.trim())
const handoff = entries('replies').some(({ fields }) => fields.question?.trim() && fields.answer?.trim())
  ? sectionText('chat', 'handoff') : ''
const previousChapter = adjacentChapter(chapter, -1)
const nextChapter = adjacentChapter(chapter, 1)
const avatar = sectionImage('chat', 'avatar')
const letterTitle = sectionText('letter', 'envelopeTitle', '给你一封信')
const postTitle = sectionText('post', 'title', '城市邮局')
const story = ref(0)
const seenStories = ref(stories.length ? [stories[0].id] : [])
const outgoingStory = ref<number>()
const direction = ref(1)
const dragX = ref(0)
const releaseX = ref(0)
const storyComplete = computed(() => seenStories.value.length === stories.length)
const layoutOptions = ['folio', 'editorial', 'postcard', 'arch'] as const
type StoryLayout = (typeof layoutOptions)[number]
const storyLayouts = dealStoryLayouts()
const selectedCity = ref(Math.max(0, cities.findIndex(item => item.id === route.query.city)))
const city = computed(() => chapter === 'post' ? cities[selectedCity.value] : cityForStamp(route.query.city))
const stampQuery = computed(() => city.value ? { city: city.value.id } : {})
const answered = ref(0)
const question = computed(() => dialogue[answered.value]?.question)
const pending = ref(false)
const messages = ref<HTMLElement>()
const followThread = ref(true)
const letterDialog = ref<HTMLDialogElement>()
const letterPresented = ref(false)
const unsealingLetter = ref(false)
const awaitingLetter = computed(() => answered.value === dialogue.length
  ? !letterPresented.value
  : answered.value === dialogue.length - 1 && pending.value)
const letterRoute = computed(() => ({ name: 'letter', query: { ...stampQuery.value, open: '1' } }))
const lastReply = ref(-1)
const replyDelay = 2000
let replyTimer: number | undefined
let navigatingToLetter = false
let touch: Touch | undefined

function dealStoryLayouts(): StoryLayout[] {
  const available: StoryLayout[] = [...layoutOptions]
  let previous: StoryLayout | undefined
  return stories.map(() => {
    if (!available.length) available.push(...layoutOptions)
    const choices = available.filter(layout => layout !== previous)
    const layout = choices[Math.floor(Math.random() * choices.length)]
    available.splice(available.indexOf(layout), 1)
    previous = layout
    return layout
  })
}

function rememberStory() {
  const id = stories[story.value].id
  if (!seenStories.value.includes(id)) seenStories.value.push(id)
}

function turn(amount: number) {
  const next = story.value + amount
  if (outgoingStory.value !== undefined || !stories[next]) return

  direction.value = amount
  releaseX.value = dragX.value
  dragX.value = 0
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) outgoingStory.value = story.value
  story.value = next
  if (outgoingStory.value === undefined) rememberStory()
}

function finishTurn(index: number, event: AnimationEvent) {
  if (index !== story.value || !event.animationName.startsWith('story-draw')) return
  outgoingStory.value = undefined
  rememberStory()
}

function startSwipe(event: TouchEvent) {
  touch = event.touches.length === 1 && outgoingStory.value === undefined ? event.touches[0] : undefined
}

function trackSwipe(event: TouchEvent) {
  if (!touch || event.touches.length !== 1 || outgoingStory.value !== undefined) return
  const point = event.touches[0]
  const x = point.clientX - touch.clientX
  const y = point.clientY - touch.clientY
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return

  const direction = x < 0 ? 1 : -1
  dragX.value = Math.abs(x) > 8 && Math.abs(x) > Math.abs(y) * 1.15 && stories[story.value + direction]
    ? Math.sign(x) * Math.min(Math.abs(x) * .24, 28)
    : 0
}

function resetSwipe() {
  touch = undefined
  dragX.value = 0
}

function finishSwipe(event: TouchEvent) {
  const end = event.changedTouches[0]
  if (touch && end) {
    const x = end.clientX - touch.clientX
    const y = end.clientY - touch.clientY
    if (Math.abs(x) > 40 && Math.abs(x) > Math.abs(y) * 1.15) turn(x < 0 ? 1 : -1)
  }
  resetSwipe()
}

function send() {
  if (pending.value || !question.value) return
  followThread.value = true
  pending.value = true
  replyTimer = window.setTimeout(() => {
    lastReply.value = answered.value
    answered.value++
    pending.value = false
  }, replyDelay)
}

function restartConversation() {
  followThread.value = true
  lastReply.value = -1
  letterPresented.value = false
  answered.value = 0
}

function trackThread(event: Event) {
  const thread = event.currentTarget as HTMLElement
  followThread.value = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 48
}

function scrollToLatest() {
  followThread.value = true
  if (messages.value) messages.value.scrollTop = messages.value.scrollHeight
}

function beginUnsealing(event: MouseEvent) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  if (unsealingLetter.value) return

  unsealingLetter.value = true
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) void readLetter()
}

async function readLetter() {
  if (!unsealingLetter.value || navigatingToLetter) return
  navigatingToLetter = true
  try {
    const failure = await router.push({ name: 'letter', query: { ...stampQuery.value, read: '1' } })
    if (failure) unsealingLetter.value = false
  } catch {
    unsealingLetter.value = false
  } finally {
    navigatingToLetter = false
  }
}

function onLetterCancel(event: Event) {
  if (unsealingLetter.value) event.preventDefault()
}

watch([answered, pending], () => {
  if (followThread.value) scrollToLatest()
}, { flush: 'post' })

onBeforeRouteLeave(() => chapter !== 'chat' || !awaitingLetter.value)
onUnmounted(() => window.clearTimeout(replyTimer))

watch(answered, (count, _, cleanup) => {
  if (count < dialogue.length) return

  const timer = window.setTimeout(() => {
    const dialog = letterDialog.value
    if (!dialog) return
    dialog.showModal()
    letterPresented.value = true
  }, 800)
  cleanup(() => window.clearTimeout(timer))
}, { flush: 'post' })
</script>

<template>
  <main v-if="chapter === 'story'" class="inv-page story-page">
    <RouterLink class="back" :to="{ name: 'cover' }" aria-label="返回迎宾剧场">‹</RouterLink>
    <header class="page-heading story-heading">
      <h1>{{ sectionText('story', 'title', '翻开我们的故事') }}</h1>
      <p>{{ sectionText('story', 'hint', stories.length > 1 ? '左右滑动，或点旁边的卡片' : '') }}</p>
    </header>
    <div class="story-stack" :class="{ 'is-dragging': dragX !== 0, 'is-reversed': direction < 0 }"
      :style="{ '--story-direction': direction, '--story-drag': dragX + 'px', '--story-release': releaseX + 'px' }"
      @touchstart.passive="startSwipe" @touchmove.passive="trackSwipe"
      @touchend.passive="finishSwipe" @touchcancel="resetSwipe">
      <article v-for="(item, index) in stories" :key="item.id" class="story-card paper"
        :class="{
          'is-current': index === story,
          'is-neighbor': Math.abs(index - story) === 1,
          'is-away': Math.abs(index - story) > 1,
          'is-arriving': index === story && outgoingStory !== undefined,
          'is-departing': index === outgoingStory,
        }"
        :style="{ '--card-side': Math.sign(index - story) }"
        :data-layout="storyLayouts[index]"
        :aria-hidden="index !== story" @animationend.self="finishTurn(index, $event)">
        <div class="story-photo" :data-image="item.id">
          <img :src="item.image" :alt="item.alt" draggable="false">
        </div>
        <div class="story-caption">
          <h2 v-if="item.title">{{ item.title }}</h2>
          <p>{{ item.text }}</p>
          <p v-if="item.date || item.location" class="story-meta">{{ [item.date, item.location].filter(Boolean).join(' · ') }}</p>
        </div>
      </article>
      <button v-for="side in [-1, 1]" v-show="stories[story + side]" :key="side"
        class="story-edge" :class="side < 0 ? 'is-left' : 'is-right'"
        :aria-label="side < 0 ? '上一张故事卡' : '下一张故事卡'"
        :aria-disabled="outgoingStory !== undefined" @click="turn(side)"></button>
    </div>
    <div class="story-controls">
      <button class="round" aria-label="上一张" :disabled="story === 0"
        :aria-disabled="story === 0 || outgoingStory !== undefined" @click="turn(-1)">‹</button>
      <span aria-live="polite">{{ String(story + 1).padStart(2, '0') }} / {{ String(stories.length).padStart(2, '0') }}</span>
      <button class="round" aria-label="下一张" :disabled="story === stories.length - 1"
        :aria-disabled="story === stories.length - 1 || outgoingStory !== undefined" @click="turn(1)">›</button>
    </div>
    <footer class="page-footer story-footer">
      <Transition name="paper-fade">
        <RouterLink v-if="storyComplete" class="primary" :to="{ name: nextChapter }">继续 <span aria-hidden="true">›</span></RouterLink>
        <p v-else class="story-progress" role="status">已翻阅 {{ seenStories.length }} / {{ stories.length }} 张</p>
      </Transition>
    </footer>
  </main>

  <main v-else-if="chapter === 'post' && city" class="inv-page post-page">
    <RouterLink class="back" :to="{ name: previousChapter }" aria-label="返回上一页">‹</RouterLink>
    <header class="page-heading">
      <div class="ornament" aria-hidden="true">❧</div>
      <h1>{{ postTitle }}</h1>
      <p>{{ sectionText('post', 'hint', '选一枚城市邮戳') }}</p>
    </header>
    <div class="post-stack">
      <img v-for="(item, index) in cities.filter(item => item !== city && item.image).slice(0, 2)" :key="item.id"
        class="post-behind" :class="'post-behind-' + index" :src="item.image" alt="">
      <Transition name="paper-fade">
        <figure :key="city.id" class="city-card paper">
          <img v-if="city.image" :src="city.image" :alt="city.title || city.name">
          <figcaption>
            <h2 class="city-name">
              <span class="city-sprig" aria-hidden="true">❧</span>
              {{ city.name }}
              <span class="city-sprig" aria-hidden="true">❧</span>
            </h2>
            <p v-if="city.title">{{ city.title }}</p>
            <small v-if="city.text">{{ city.text }}</small>
          </figcaption>
        </figure>
      </Transition>
    </div>
    <div class="city-picker" aria-label="选择城市邮戳">
      <button v-for="(item, index) in cities" :key="item.id" class="outline" :aria-pressed="selectedCity === index" @click="selectedCity = index">
        {{ item.name }} <span v-if="selectedCity === index" aria-hidden="true">✓</span>
      </button>
    </div>
    <p class="soft-hint post-hint">
      {{ nextChapter === 'chat' ? '这枚邮戳会跟着你去聊天，也会贴在请柬上。' : '这枚邮戳会贴在你的请柬上。' }}
      <span class="post-cancel" aria-hidden="true"></span>
    </p>
    <footer class="page-footer"><RouterLink class="primary" :to="{ name: nextChapter, query: stampQuery }">{{ nextChapter === 'chat' ? '去聊天' : '拆开请柬' }} <span aria-hidden="true">›</span></RouterLink></footer>
  </main>

  <main v-else class="inv-page chat-page">
    <div class="chat-stationery">
      <header class="chat-header">
        <div class="chat-contact">
          <RouterLink class="back" :to="{ name: previousChapter, query: stampQuery }" :inert="awaitingLetter" aria-label="返回上一页">‹</RouterLink>
          <div class="chat-identity">
            <img v-if="avatar" class="couple-avatar" :src="avatar" alt="">
            <span v-else class="chat-initial" aria-hidden="true">❧</span>
            <h1>{{ sectionText('chat', 'title', '和我们聊聊') }}</h1>
          </div>
          <RouterLink v-if="city && previousChapter === 'post'" class="chat-stamp" :to="{ name: 'post', query: stampQuery }" :inert="awaitingLetter" :aria-label="city.name + '邮戳，返回邮局更换'">
            <img v-if="city.image" :src="city.image" alt=""><span>{{ city.name }}来信</span>
          </RouterLink>
        </div>
        <div class="chat-letterhead" aria-hidden="true">
          <img class="chat-landscape" :src="sectionImage('chat', 'banner', art('chat-divider'))" alt="">
          <span>❧</span>
        </div>
      </header>

      <div class="chat-thread">
        <section ref="messages" class="messages" role="log" aria-label="婚礼对话" tabindex="0" @scroll.passive="trackThread">
          <div class="message message--greeting">
            <img v-if="avatar" :src="avatar" alt=""><span v-else class="chat-initial" aria-hidden="true">❧</span>
            <div class="message__stack">
              <p v-for="item in greetings" :key="item.id" class="message__bubble">
                <template v-for="(line, i) in item.fields.text.split('\n')" :key="i">
                  <br v-if="i"><span :lang="/[가-힣]/.test(line) ? 'ko' : undefined">{{ line }}</span>
                </template>
              </p>
              <template v-if="!greetings.length">
                <p class="message__bubble">你好呀！</p>
                <p class="message__bubble">想知道婚礼的什么事？</p>
              </template>
            </div>
          </div>
          <template v-for="(item, index) in dialogue" :key="item.id">
            <div v-if="index < answered || (index === answered && pending)" class="message message--guest"
              :class="{ 'message--new': index === answered }">
              <p class="message__bubble">{{ item.question }}</p>
            </div>
            <div v-if="index < answered" class="message" :class="{ 'message--new': index === lastReply }">
              <img v-if="avatar" :src="avatar" alt=""><span v-else class="chat-initial" aria-hidden="true">❧</span>
              <div class="message__stack">
                <p class="message__bubble">{{ item.answer }}</p>
                <p v-if="index === dialogue.length - 1 && handoff" class="message__bubble">{{ handoff }}</p>
              </div>
            </div>
            <div v-else-if="index === answered && pending" class="message message--typing message--new">
              <img v-if="avatar" :src="avatar" alt=""><span v-else class="chat-initial" aria-hidden="true">❧</span>
              <p class="message__bubble">正在输入<span class="typing-dots" aria-hidden="true"><i></i><i></i><i></i></span></p>
            </div>
          </template>
        </section>
        <button v-if="!followThread" class="chat-latest" type="button" @click="scrollToLatest">回到最新 <span aria-hidden="true">↓</span></button>
      </div>
    </div>

    <footer class="chat-controls" :class="{ 'chat-controls--finished': !question }">
      <form v-if="question" class="chat-composer" :class="{ 'chat-composer--waiting': pending }" @submit.prevent="send">
        <p class="question">{{ pending ? '等待回复' : question }}</p>
        <button class="chat-send" type="submit" :disabled="pending">
          发送<span aria-hidden="true"></span>
        </button>
      </form>
      <template v-else-if="letterPresented">
        <button class="chat-restart" type="button" @click="restartConversation">重新聊</button>
        <RouterLink class="chat-letter-preview" :to="letterRoute" aria-label="拆开婚礼来信">
          <img :src="art('foreground-envelope')" alt="">
          <span>{{ sectionText('letter', 'envelopeTitle', '婚礼来信') }}</span>
        </RouterLink>
      </template>
      <p v-else class="chat-delivery" role="status">来信即将送达</p>
    </footer>

    <dialog v-if="!question" ref="letterDialog" class="chat-letter-dialog"
      :class="{ 'is-unsealing': unsealingLetter }" aria-labelledby="chat-letter-title" @cancel="onLetterCancel">
      <button type="button" class="chat-letter-dismiss" aria-label="收起来信" :disabled="unsealingLetter" @click="letterDialog?.close()"></button>
      <div class="chat-letter-heading">
        <span class="chat-letter-ornament" aria-hidden="true">❧</span>
        <h2 id="chat-letter-title" tabindex="-1" autofocus>{{ letterTitle }}</h2>
      </div>
      <div class="chat-letter-art">
        <OpeningEnvelope :city="city" :opening="unsealingLetter" @opened="readLetter" />
        <RouterLink v-slot="{ href }" :to="letterRoute" custom>
          <a class="chat-letter-open" :href="href" aria-label="拆开婚礼来信"
            :aria-disabled="unsealingLetter || undefined" @click="beginUnsealing"></a>
        </RouterLink>
      </div>
      <p class="chat-letter-hint">{{ sectionText('letter', 'openingHint', '轻触信封，拆开来信') }}</p>
    </dialog>
  </main>
</template>

