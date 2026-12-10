<script setup lang="ts">
import { onUnmounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { adjacentChapter, entries, imageUrl, isDomainInvitation, sectionImage, sectionText, weddingDetails } from '@/invitation'

const router = useRouter()
const base = import.meta.env.BASE_URL
const stockCast = {
  cat: { role: '猫猫', name: 'COCO', lines: ['喵，你也和我击个掌吧。', '这颗小爱心留给你。'] },
  groom: { role: '新郎', name: '姜健', lines: ['这份请柬，亲手递给你。', '戒指准备好了，婚礼见。'] },
  bride: { role: '新娘', name: '易静', lines: ['你好呀，见到你真好！', '捧花准备好了，婚礼那天见。'] },
  dog: { role: '狗狗', name: 'JOJO', lines: ['汪！你的信送到了。', '来击个掌，婚礼见！'] },
} as const

interface Actor {
  id: string
  role: string
  name: string
  plate: string
  portraits: { image: string; line?: string }[]
}

const wedding = weddingDetails()
const custom = isDomainInvitation()
const background = sectionImage('cover', 'background')
const stamp = sectionImage('cover', 'stamp')
const actors: Actor[] = custom ? entries('characters').map(({ id, fields, poses }) => ({
  id,
  role: fields.role?.trim() || '',
  name: fields.name?.trim() || '',
  plate: imageUrl(fields.nameplate),
  portraits: (poses ?? [
    { image: fields.frontImage, line: fields.frontLine },
    { image: fields.flipImage, line: fields.flipLine },
  ]).filter(pose => pose.image).map(pose => ({ image: imageUrl(pose.image), line: pose.line })),
})).filter(actor => actor.portraits.length) : Object.entries(stockCast).map(([id, actor]) => ({
  id, role: actor.role, name: actor.name, plate: `${base}cover/nameplates/${id}.webp`,
  portraits: actor.lines.map((line, index) => ({ image: `${base}cover/cast/${id}-${index + 1}.webp`, line })),
}))
const couple = ['新郎', '新娘'].map((role, index) => actors.find(actor => actor.role === role)
  ?? actors.find(actor => actor.name && actor.name === [wedding.groom, wedding.bride][index]))
  .filter((actor): actor is Actor => Boolean(actor))
const hasCouple = couple.length === 2 && couple[0] !== couple[1]
const buttonText = sectionText('cover', 'button', '参加婚礼')
const coverTitle = sectionText('cover', 'title', '我们结婚啦')
const nextChapter = adjacentChapter('cover', 1)
const stockLayers = 5
const hint = ref(sectionText('cover', 'hint', background
  ? (actors.length ? '点立绘打招呼，或给请柬盖个邮戳。' : '点邮戳签收这封请柬。')
  : '点立绘打招呼，拨风车送阵风，或给请柬盖个邮戳。'))
const stage = ref<HTMLElement>()
const rotor = ref<HTMLImageElement>()
const wind = ref<{ id: number; direction: number }>()
const stampCount = ref(0)
const entering = ref(false)
const stampDuration = 430
let entryTimer: number | undefined
const poses = reactive(new Map<string, number>())
interface PaperTurn {
  pose: number
  partner: boolean
  announce?: () => void
}

const turns = reactive(new Map<string, PaperTurn>())
let start: { touch: Touch; overStage: boolean } | undefined
let interaction = 0

watch(wind, (gust) => {
  // Changing playback speed on the existing animation keeps the sails at their current angle.
  rotor.value?.getAnimations()[0]?.updatePlaybackRate(gust ? 2.35 : 1)
})

function position(actor: Actor) {
  return poses.get(actor.id) ?? 0
}

function nextPose(actor: Actor) {
  return (position(actor) + 1) % actor.portraits.length
}

function flip(members: Actor[]) {
  if (members.some(member => turns.has(member.id))) return

  const actor = members[0]
  const next = nextPose(actor)
  const pair = members.length === 2
  const request = ++interaction
  const announce = () => {
    if (request !== interaction) return
    const label = actor.name || actor.role
    const line = actor.portraits[next].line?.trim()
    hint.value = pair
      ? sectionText('cover', 'coupleLine', next === 1 ? '戒指和捧花都准备好了，等你来见证。' : '这封请柬是给你的。婚礼见！')
      : [label, line || '婚礼见！'].filter(Boolean).join(' · ')
  }

  const moving = members.filter(member => member.portraits.length > 1)
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (const member of moving) poses.set(member.id, nextPose(member))
    announce()
    return
  }

  if (!moving.length) announce()
  moving.forEach((member, index) => {
    turns.set(member.id, {
      pose: nextPose(member),
      partner: index > 0,
      announce: index === 0 ? announce : undefined,
    })
  })
}

function faces(actor: Actor) {
  const current = position(actor)
  const next = nextPose(actor)
  const faces = [{ key: `face-${current}`, image: actor.portraits[current].image, reverse: false }]
  if (next !== current) {
    faces.push({ key: `face-${next}`, image: actor.portraits[next].image, reverse: true })
  }
  return faces
}

function finishTurn(actor: Actor, event: AnimationEvent) {
  const turn = turns.get(actor.id)
  if (!turn || !event.animationName.startsWith('portrait-flip')) return

  poses.set(actor.id, turn.pose)
  turn.announce?.()
  turns.delete(actor.id)
}

function enter() {
  if (entering.value) return
  entering.value = true

  if (stampCount.value > 0) {
    void router.push({ name: nextChapter })
    return
  }

  stampInvitation(true)
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    void router.push({ name: nextChapter })
    return
  }

  entryTimer = window.setTimeout(() => void router.push({ name: nextChapter }), stampDuration + 180)
}

function stampInvitation(automatic = false) {
  if (entering.value && !automatic) return
  interaction++
  stampCount.value++
  hint.value = automatic
    ? '盖好收信戳了，正在翻开请柬。'
    : sectionText('cover', 'stampHint', '盖好收信戳了。翻进去，看看这封信从哪儿寄来。')
}

function sendWind(direction = 1) {
  interaction++
  hint.value = sectionText('cover', 'windHint', '风来了。也可以横拂舞台，让花瓣往另一边飘。')
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    wind.value = { id: interaction, direction }
  }
}

function beginSwipe(event: TouchEvent) {
  const touch = event.touches[0]
  if (!touch || event.touches.length !== 1) {
    start = undefined
    return
  }

  const bounds = stage.value?.getBoundingClientRect()
  const overStage = !!bounds && touch.clientX >= bounds.left && touch.clientX <= bounds.right &&
    touch.clientY >= bounds.top && touch.clientY <= bounds.bottom
  start = { touch, overStage }
}

function finishSwipe(event: TouchEvent) {
  const gesture = start
  start = undefined
  if (!gesture) return

  const end = Array.from(event.changedTouches).find(touch => touch.identifier === gesture.touch.identifier)
  if (!end) return

  const x = end.clientX - gesture.touch.clientX
  const y = end.clientY - gesture.touch.clientY
  if (y < -55 && Math.abs(x) < 45) enter()
  else if (gesture.overStage && Math.abs(x) > 45 && Math.abs(x) > Math.abs(y) * 1.2) sendWind(Math.sign(x))
}
onUnmounted(() => window.clearTimeout(entryTimer))
</script>

<template>
  <main class="cover" :class="{ 'cover--custom-bg': background, 'cover--custom-cast': custom }" aria-labelledby="cover-title"
    @touchstart.passive="beginSwipe"
    @touchend.passive="finishSwipe"
    @touchcancel.passive="start = undefined"
    @wheel.passive="$event.deltaY > 28 && enter()">
    <div class="cover__paper">
      <img class="cover__bg" :src="background || base + 'cover/bg-clean.webp'" alt="" fetchpriority="high">
      <header class="cover__heading">
        <time v-if="wedding.isoDate" class="cover__date" :datetime="wedding.isoDate">{{ wedding.dateStamp }}</time>
        <h1 id="cover-title" class="cover__title" :class="{ 'cover__title--long': coverTitle.length > 6 }">{{ coverTitle }}</h1>
      </header>
      <div ref="stage" class="cover__scene" aria-hidden="true">
        <img v-if="!background" class="cover__cloud cover__cloud--low" :src="base + 'cover/cloud-low.webp'" alt="">
        <img v-if="!background" class="cover__cloud cover__cloud--high" :src="base + 'cover/cloud-high.webp'" alt="">
        <span v-if="!background" class="cover__mill">
          <img ref="rotor" class="cover__rotor" :src="base + 'cover/windmill-rotor.webp'" alt="">
        </span>
        <span class="cover__light"></span>
        <span v-if="!background" class="cover__water">
          <i v-for="index in 3" :key="index"></i>
        </span>
        <span class="cover__drift">
          <i v-for="index in 4" :key="index" class="petal"></i>
        </span>
        <span v-if="wind" :key="wind.id" class="cover__gust" :class="{ 'from-right': wind.direction < 0 }"
          @animationend.self="wind = undefined">
          <i v-for="index in 6" :key="index" class="petal"></i>
        </span>
      </div>
      <button type="button" class="cover__stamp" aria-label="点邮票，盖收信戳" :aria-disabled="entering" @click="stampInvitation()">
        <img v-if="stamp" :src="stamp" alt="">
        <span v-else-if="background">盖个戳</span>
      </button>
      <span v-if="stampCount" :key="stampCount" class="cover__postmark" :style="{ '--stamp-duration': stampDuration + 'ms' }">
        <strong>{{ sectionText('cover', 'stampText', '已收信') }}</strong>
        <small v-if="wedding.isoDate">{{ wedding.isoDate.slice(5).replace('-', ' · ') }}</small>
      </span>
      <p v-if="!background && !custom" class="cover__reply">婚礼见！</p>
      <button v-if="!background" type="button" class="cover__windmill" aria-label="点风车，送一阵风" @click="sendWind()"></button>
      <div v-if="actors.length" class="cover__cast" :style="{ '--cast-size': Math.min(4, actors.length) }">
      <button v-for="actor in actors" :key="actor.id" type="button" class="actor"
        :class="{ 'is-turning': turns.has(actor.id), 'is-partner': turns.get(actor.id)?.partner }"
        :data-actor="actor.id" :data-pose="position(actor) + 1" :aria-disabled="turns.has(actor.id)"
        :aria-label="(actor.name || actor.role || '角色') + (actor.portraits.length > 1 ? '，翻换动作' : '，打招呼')" @click="flip([actor])">
        <span class="actor__shadow" aria-hidden="true"></span>
        <span class="actor__leaf" aria-hidden="true" @animationend.self="finishTurn(actor, $event)">
          <span v-for="face in faces(actor)" v-show="!face.reverse || turns.has(actor.id)" :key="face.key"
            class="actor__face" :class="{ 'actor__reverse': face.reverse }"
            :style="{ '--portrait': 'url(' + JSON.stringify(face.image) + ')' }">
            <template v-if="turns.has(actor.id)">
              <span v-for="layer in stockLayers" :key="layer" class="actor__stock"
                :style="{ '--stock-depth': -layer / stockLayers }"></span>
            </template>
            <span class="actor__print">
              <img :src="face.image" alt="" draggable="false">
            </span>
          </span>
        </span>
        <span v-if="actor.name || actor.role" class="actor__tag" aria-hidden="true">
          <span class="actor__plate" :class="{ 'actor__plate--plain': !actor.plate }">
            <img v-if="actor.plate" class="actor__plate-art" :src="actor.plate" alt="" draggable="false">
            <strong class="actor__name">{{ actor.name || actor.role }}</strong>
          </span>
        </span>
      </button>
      </div>
      <span class="cover__nearby" aria-hidden="true">
        <i class="petal"></i><i class="petal"></i>
      </span>
      <button v-if="hasCouple" type="button" class="cover__heart" aria-label="爱心，翻开新人的合拍立绘"
        :aria-disabled="couple.some(actor => turns.has(actor.id))" @click="flip(couple)">{{ custom ? '♡' : '' }}</button>
      <p class="cover__hint" role="status">{{ hint }}</p>
      <button type="button" class="cover__enter" :aria-disabled="entering" @click="enter">
        {{ buttonText }}
      </button>
    </div>
  </main>
</template>

<style scoped>
.cover {
  display: grid;
  place-items: center;
  min-height: 100dvh;
  background: #f7f1e7;
}
.cover__paper {
  position: relative;
  width: min(100%, max(300px, 46.21dvh));
  aspect-ratio: 390 / 844;
  container-type: inline-size;
  user-select: none;
}
.cover__bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; pointer-events: none; }
.cover__cast { display: contents; }
.cover--custom-cast .cover__cast {
  position: absolute; inset: 38% 3% 19%; z-index: 3;
  display: flex; align-items: flex-end; justify-content: safe center; gap: 2%;
  overflow-x: auto; padding-block: 0 10cqw; scrollbar-width: thin;
}
.cover--custom-cast .actor {
  position: relative; flex: 0 0 min(38%, calc(96% / var(--cast-size))); height: 100%;
}
.cover--custom-cast .actor__print img { object-fit: contain; object-position: center bottom; }
.cover--custom-cast .actor__stock, .cover--custom-cast .actor__print::after { mask-size: contain; mask-position: center bottom; }
.cover--custom-cast .actor__tag { width: 100%; left: 0; top: 100%; }
.cover--custom-cast .actor__name { white-space: normal; overflow-wrap: anywhere; font-size: clamp(11px, 4cqw, 18px); }
.actor__plate--plain {
  background: #f9efdf; border: 1px solid #bd9773; border-radius: 10px 10px 5px 5px;
  box-shadow: inset 0 0 0 2px #f4e3ca, 0 1px 3px #4d3b373c; padding: 2px;
}
.cover__heading {
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse 68% 33% at 56% 0%, #b567561a, transparent 90%);
  pointer-events: none;
}
.cover__heading::after {
  content: '';
  position: absolute;
  inset: 26.62% 43.6% auto;
  height: 1px;
  background: linear-gradient(90deg, #a17652, #e7c896 48%, #a17652);
}
.cover__date, .cover__title, .cover__reply {
  position: absolute;
  display: grid;
  place-items: center;
  margin: 0;
  white-space: nowrap;
}
.cover__date {
  inset: 11.85% 30% auto;
  height: 3.27%;
  color: #654c3a;
  font: 500 5.8cqw/1 Georgia, "Times New Roman", serif;
  font-variant-numeric: lining-nums tabular-nums;
  letter-spacing: .055em;
}
.cover__title {
  inset: 16.3% 3% auto;
  height: 8.15%;
  color: #632f35;
  text-shadow: 0 1px #fff7e6bf;
  font: 700 14.45cqw/1 var(--serif);
  letter-spacing: .075em;
  text-indent: .075em;
}
.cover__title--long { font-size: clamp(18px, 8.6cqw, 39px); white-space: normal; text-align: center; }
.cover__reply {
  inset: 50.35% 3.8% auto 73.65%;
  z-index: 1;
  height: 4.65%;
  color: #743732;
  font: 700 4.6cqw/1 var(--serif);
  text-indent: .2em;
  pointer-events: none;
}
.actor, .cover__enter, .cover__heart, .cover__stamp, .cover__windmill {
  position: absolute;
  border: 0;
  padding: 0;
  background: transparent;
  cursor: pointer;
}
.actor {
  --stock-thickness: .95cqw;
  --flip-duration: 1480ms;
  --flip-delay: 0ms;
  perspective: 143cqw;
  perspective-origin: center;
  z-index: 2;
}
.actor:focus-visible, .cover button:focus-visible { outline: 2px solid #773438; outline-offset: 2px; }
.actor[data-actor="cat"] { --tag-offset: 1.79cqw; --tag-delay: .21s; left: 9.744%; top: 56.28%; width: 21.538%; height: 16.943%; z-index: 3; }
.actor[data-actor="groom"] { --tag-delay: .3s; left: 27.692%; top: 42.654%; width: 21.538%; height: 31.398%; }
.actor[data-actor="bride"] { --tag-delay: .39s; left: 45.641%; top: 41.469%; width: 24.872%; height: 32.583%; }
.actor[data-actor="dog"] { --tag-offset: 1.28cqw; --tag-delay: .48s; left: 67.949%; top: 55.687%; width: 24.872%; height: 17.772%; z-index: 3; }
.actor.is-partner { --flip-delay: 135ms; }
.actor[aria-disabled="true"] { cursor: default; }
.actor__leaf, .actor__face, .actor__print, .actor__print img, .actor__stock, .actor__shadow {
  position: absolute;
  inset: 0;
  display: block;
  pointer-events: none;
}
.actor__leaf, .actor__face { transform-style: preserve-3d; }
.actor[data-actor="bride"] .actor__face { inset-inline: -5.66%; }
.actor.is-turning .actor__face { transform: translateZ(calc(var(--stock-thickness) / 2)); }
.actor.is-turning .actor__reverse { transform: rotateY(180deg) translateZ(calc(var(--stock-thickness) / 2)); }
.actor__print, .actor__stock { backface-visibility: hidden; }
.actor__print img { width: 100%; height: 100%; object-fit: fill; }
.actor__print::after, .actor__stock {
  mask: var(--portrait) center / 100% 100% no-repeat;
}
.actor__print::after {
  position: absolute;
  inset: 0;
  background: url('../assets/paper-grain.webp') center / 30cqw auto;
  mix-blend-mode: multiply;
  opacity: .23;
  content: '';
}
.actor__stock {
  background: linear-gradient(160deg, #bcb098, #9a8974 68%, #7b6b59);
  transform: translateZ(calc(var(--stock-thickness) * var(--stock-depth)));
}
.actor__shadow {
  inset: auto 9% 2%;
  height: 8%;
  opacity: 0;
  background: radial-gradient(ellipse, #4d3b3770, transparent 72%);
}
.actor.is-turning .actor__leaf {
  animation: portrait-flip var(--flip-duration) cubic-bezier(.43, .09, .33, 1) var(--flip-delay) both;
}
.actor.is-turning .actor__shadow {
  animation: portrait-shadow var(--flip-duration) ease-in-out var(--flip-delay) both;
}
@keyframes portrait-flip {
  from { transform: rotateY(0deg); }
  to { transform: rotateY(180deg); }
}
@keyframes portrait-shadow {
  from, to { opacity: 0; transform: scaleX(1); }
  42% { opacity: .63; transform: scaleX(.37); }
}
.actor__tag {
  --plate-ink: #633733;
  position: absolute;
  top: calc(100% + var(--tag-offset, 0px) - 8px);
  left: calc(50% - 8.55cqw);
  width: 17.1cqw;
  animation: tag-arrival .64s cubic-bezier(.2, .68, .33, 1) var(--tag-delay) backwards;
}
.actor:is([data-actor="cat"], [data-actor="dog"]) .actor__tag { --plate-ink: #304d42; }
.actor__plate {
  position: relative;
  display: grid;
  align-content: center;
  justify-items: center;
  height: max(35px, 9.8cqw);
  padding-top: 12%;
  color: var(--plate-ink);
}
.actor__plate-art {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: fill;
  filter: drop-shadow(0 1px 1px #5e423d45);
  pointer-events: none;
}
.actor__name {
  position: relative;
  z-index: 1;
  font: 600 max(15px, 4.55cqw)/1.05 "Kaiti SC", STKaiti, KaiTi, var(--serif);
  letter-spacing: .09em;
  text-indent: .09em;
  white-space: nowrap;
}
.actor:is([data-actor="cat"], [data-actor="dog"]) .actor__name {
  font-family: Baskerville, "Baskerville Old Face", "Palatino Linotype", Palatino, serif;
  font-size: max(13px, 3.85cqw);
  letter-spacing: .07em;
  text-indent: .07em;
}
.actor:active .actor__plate { translate: 0 .55px; }
@keyframes tag-arrival {
  from { opacity: 0; transform: translateY(2px); }
  to { opacity: 1; transform: translateY(0); }
}
.cover__scene {
  position: absolute;
  inset: 30.5% 0 25%;
  clip-path: inset(0 1.2% 0 round 48% 48% 4% 4% / 44% 44% 4% 4%);
  pointer-events: none;
}
.cover__cloud, .cover__mill { position: absolute; }
.cover__cloud {
  opacity: .97;
  filter: drop-shadow(0 1px 1px #54605727);
  animation: cloud-glide var(--cloud-period) ease-in-out var(--cloud-delay) infinite alternate;
}
.cover__cloud--low {
  left: 16%;
  top: 19.2%;
  width: 29%;
  --drift-x: 6.1cqw;
  --drift-y: 1.3cqw;
  --cloud-period: 17s;
  --cloud-delay: -8.4s;
}
.cover__cloud--high {
  left: 45.3%;
  top: 11.2%;
  width: 27.9%;
  --drift-x: -5.1cqw;
  --drift-y: .89cqw;
  --cloud-period: 23s;
  --cloud-delay: -4.6s;
}
.cover__mill {
  left: 75.15%;
  top: 30.4%;
  width: 18.9%;
  transform: translate(-50%, -50%) scaleX(.93);
}
.cover__rotor {
  width: 100%;
  transform: rotate(16deg);
  animation: mill-turn 15.5s linear infinite;
}
@keyframes cloud-glide {
  from { transform: translate(0, 0); }
  to { transform: translate(var(--drift-x), var(--drift-y)); }
}
@keyframes mill-turn {
  from { transform: rotate(16deg); }
  to { transform: rotate(376deg); }
}
.cover__light {
  position: absolute;
  inset: 4% 14% 51%;
  background: radial-gradient(ellipse at 36% 45%, #ffefc878, transparent 68%);
  animation: daylight 13s ease-in-out -3s infinite alternate;
}
.cover__water {
  position: absolute;
  inset: 45.8% 6.7% 27% 30.8%;
  clip-path: polygon(12% 25%, 61% 3%, 99% 0%, 100% 52%, 88% 82%, 79% 100%, 31% 70%, 0% 42%);
}
.cover__water i {
  position: absolute;
  width: 26%;
  height: 5%;
  border-radius: 50%;
  background: radial-gradient(ellipse, #fff2cbbd, #ecf5eb58 47%, transparent 75%);
  animation: water-glint 6.5s ease-in-out infinite;
}
.cover__water i:nth-child(1) { left: 54%; top: 24%; animation-delay: -2s; }
.cover__water i:nth-child(2) { left: 46%; top: 48%; animation-delay: -4.9s; }
.cover__water i:nth-child(3) { left: 12%; top: 32%; animation-delay: -.8s; }
.cover__drift, .cover__gust { position: absolute; inset: 0; }
.petal {
  position: absolute;
  left: var(--x);
  top: var(--y);
  width: var(--petal-width, 1.7cqw);
  aspect-ratio: 1.65;
  border-radius: 65% 35% 67% 30%;
  background: linear-gradient(150deg, #f8e6ce 15%, #edc9ae 59%, #d7a48d);
  box-shadow: inset 0 .35px #fff1dc, 0 .5px 1px #6a5b482e;
}
.cover__drift .petal { animation: petal-drift var(--time, 12s) ease-in-out var(--delay) infinite; }
.cover__drift .petal:nth-child(1) { --x: 16%; --y: 17%; --delay: -3s; --time: 12.4s; }
.cover__drift .petal:nth-child(2) { --x: 61%; --y: 16%; --delay: -6.5s; --petal-width: 1.28cqw; }
.cover__drift .petal:nth-child(3) { --x: 78%; --y: 39%; --delay: -1s; --time: 15s; --petal-width: 1.55cqw; }
.cover__drift .petal:nth-child(4) { --x: 8%; --y: 50%; --delay: -9s; --time: 16s; --petal-width: 1.4cqw; }
.cover__gust { animation: wind-pass 2.45s linear both; }
.cover__gust .petal {
  width: var(--petal-width, 2.05cqw);
  opacity: 0;
  animation: petal-gust var(--time, 1.95s) cubic-bezier(.26, .12, .35, 1) var(--delay) both;
}
.cover__gust.from-right { transform: scaleX(-1); }
.cover__gust .petal:nth-child(1) { --x: 8%; --y: 29%; --delay: 0ms; --travel: 75cqw; --drop: 7cqw; }
.cover__gust .petal:nth-child(2) { --x: 10%; --y: 39%; --delay: 155ms; --travel: 72cqw; --drop: -4cqw; }
.cover__gust .petal:nth-child(3) { --x: 13%; --y: 22%; --delay: 220ms; --travel: 79cqw; --drop: 11cqw; --petal-width: 1.4cqw; }
.cover__gust .petal:nth-child(4) { --x: 3%; --y: 45%; --delay: 110ms; --travel: 87cqw; --drop: -12cqw; --time: 2.15s; }
.cover__gust .petal:nth-child(5) { --x: 23%; --y: 32%; --delay: 305ms; --travel: 63cqw; --drop: 9cqw; --petal-width: 1.55cqw; }
.cover__gust .petal:nth-child(6) { --x: 18%; --y: 25%; --delay: 400ms; --travel: 60cqw; --drop: 10cqw; --petal-width: 1.7cqw; }
.cover__stamp { z-index: 4; inset: 4% auto auto 2.7%; width: 18%; height: 9%; border-radius: 5%; }
.cover__stamp img { display: block; width: 100%; height: 100%; object-fit: contain; }
.cover__stamp span { padding: .3em .5em; background: #f7eddc; color: #743732; border: 1px solid #ad8667; border-radius: 3px; }
.cover__stamp:focus-visible, .cover__windmill:focus-visible { background-color: #f9ebce30; }
.cover__windmill { z-index: 4; inset: 40% auto auto 64%; width: 20%; height: 8%; border-radius: 50%; }
.cover__postmark {
  position: absolute;
  left: 32%;
  top: 4.35%;
  z-index: 1;
  width: 13%;
  aspect-ratio: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: .25em;
  color: #803e3b;
  border: 3px double #955753a8;
  border-radius: 50%;
  font: 2.7cqw/1 var(--serif);
  opacity: .8;
  transform: rotate(-15deg);
  mix-blend-mode: multiply;
  pointer-events: none;
  animation: imprint var(--stamp-duration) ease-out both;
}
.cover__postmark small { font: .76em/1 monospace; letter-spacing: .07em; }
@keyframes daylight {
  from { opacity: .3; transform: translate(-7%, -3%); }
  to { opacity: .78; transform: translate(10%, 6%); }
}
@keyframes water-glint {
  0%, 100% { opacity: 0; transform: translateX(-19%) scaleX(.68); }
  45% { opacity: .72; }
  74% { opacity: .4; transform: translateX(29%) scaleX(1.18); }
}
@keyframes petal-drift {
  0%, 100% { opacity: 0; transform: translate(-3cqw, -4cqw) rotate(-32deg); }
  20% { opacity: .85; }
  53% { transform: translate(5cqw, 7cqw) rotate(32deg); }
  79% { opacity: .63; }
  98% { opacity: 0; transform: translate(13cqw, 21cqw) rotate(122deg); }
}
@keyframes wind-pass {
  0%, 80% { opacity: 1; }
  to { opacity: 0; }
}
@keyframes petal-gust {
  from { opacity: 0; transform: translateX(-3cqw) rotate(-65deg); }
  18% { opacity: .94; }
  46% { transform: translate(calc(var(--travel) * .46), calc(var(--drop) * .25 - 3cqw)) rotate(31deg); }
  72% { opacity: .88; }
  to { opacity: 0; transform: translate(var(--travel), var(--drop)) rotate(185deg); }
}
@keyframes imprint {
  from { opacity: 0; transform: rotate(-17deg) scale(1.14); }
  55% { opacity: .92; transform: rotate(-15deg) scale(.98); }
  to { opacity: .8; transform: rotate(-15deg) scale(1); }
}
.cover__nearby {
  position: absolute;
  inset: 42% 1.5% 27%;
  z-index: 4;
  overflow: hidden;
  pointer-events: none;
}
.cover__nearby .petal {
  --petal-width: 2.15cqw;
  opacity: 0;
  animation: near-petal var(--time) ease-in-out var(--delay) infinite;
}
.cover__nearby .petal:first-child {
  --x: 7%;
  --y: 25%;
  --travel: 9cqw;
  --time: 12.8s;
  --delay: -3.1s;
  background: linear-gradient(150deg, #e8be9c, #c47c68 61%, #a85a4d);
}
.cover__nearby .petal:last-child { --x: 88%; --y: 46%; --travel: -6cqw; --time: 15.5s; --delay: -7.2s; }
.cover__heart { z-index: 4; left: 42.8%; top: 42.8%; width: 12%; height: 6%; border-radius: 50%; }
.cover--custom-cast .cover__heart { top: 31%; color: #743732; font: 600 6cqw/1 var(--serif); }
.cover__heart::after {
  content: '';
  position: absolute;
  inset: 13% 9%;
  background: radial-gradient(ellipse, #e1a08466, #e7ac8536 36%, transparent 71%);
  animation: heart-breath 6.4s ease-in-out -1.15s infinite;
  pointer-events: none;
}
.cover__heart[aria-disabled="true"]::after { opacity: 0; animation: none; }
.cover__enter {
  z-index: 4;
  left: 5.7%;
  top: 86%;
  width: 88.6%;
  height: 8.15%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: .62em;
  overflow: hidden;
  border-radius: 999px;
  color: #fff0d0;
  box-shadow: inset 0 0 0 1px #dcb57f85;
  font: 700 7.2cqw/1 var(--serif);
  letter-spacing: .1em;
}
.cover__enter::before {
  content: '';
  order: 1;
  width: .39em;
  aspect-ratio: 1;
  border-top: .09em solid currentColor;
  border-right: .09em solid currentColor;
  transform: rotate(45deg);
}
.cover__enter:active { background: #25342c20; }
.cover--custom-bg .cover__enter { background: #33463d; }
.cover__enter::after {
  content: '';
  position: absolute;
  inset: 1px auto 1px -27%;
  width: 27%;
  background: linear-gradient(110deg, transparent 11%, #f7dba735 52%, transparent 89%);
  animation: button-light 11.5s ease-in-out 1.1s infinite;
  pointer-events: none;
}
@keyframes near-petal {
  0%, 100% { opacity: 0; transform: translate(0, -5cqw) rotate(-50deg) rotateY(20deg); }
  13% { opacity: .76; }
  32% { transform: translate(calc(var(--travel) * .61), 7cqw) rotate(16deg) rotateY(52deg); }
  57% { transform: translate(calc(var(--travel) * .37), 19cqw) rotate(73deg) rotateY(-32deg); }
  69% { opacity: .65; }
  91%, 99% { opacity: 0; transform: translate(var(--travel), 33cqw) rotate(140deg) rotateY(37deg); }
}
@keyframes heart-breath {
  0%, 61%, 100% { opacity: 0; transform: scale(.75); }
  28% { opacity: .66; transform: scale(1.08); }
}
@keyframes button-light {
  0%, 67% { opacity: 0; transform: translateX(0); }
  77% { opacity: .9; }
  96%, 100% { opacity: 0; transform: translateX(480%); }
}
.cover__hint {
  position: absolute;
  z-index: 4;
  inset: 78.85% 6% 14.7%;
  display: grid;
  place-items: center;
  margin: 0;
  padding: 0 3%;
  background: radial-gradient(ellipse at center, #f7f1e7 58%, #f7f1e7e8 73%, #f7f1e700 100%);
  text-align: center;
  line-height: 1.35;
  font-size: 3.4cqw;
  color: #59665a;
}
@media (prefers-reduced-motion: reduce) {
  .cover__light, .cover__water, .cover__drift, .cover__gust, .cover__nearby,
  .cover__heart::after, .cover__enter::after { display: none; }
  .cover__cloud, .cover__rotor, .cover__postmark, .actor__tag { animation: none; }
  .actor.is-turning { --flip-duration: 1ms; --flip-delay: 0ms; }
}
</style>
