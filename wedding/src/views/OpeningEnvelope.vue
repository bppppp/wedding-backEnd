<script setup lang="ts">
import { ref, watch } from 'vue'
import { art } from '@/invitation'
import InvitationPaper from './InvitationPaper.vue'

const props = defineProps<{ opening: boolean; city: { image: string; name: string } }>()
const emit = defineEmits<{ opened: [] }>()
const envelope = art('foreground-envelope')
const stage = ref<HTMLElement>()
const sheet = ref<HTMLElement>()
const waxFragments = [
  { shape: 'polygon(0 0, 55% 0, 46% 19%, 54% 34%, 48% 45%, 34% 40%, 20% 47%, 0 36%)', x: -13, y: 19, rotation: -24 },
  { shape: 'polygon(55% 0, 100% 0, 100% 40%, 76% 45%, 69% 52%, 57% 48%, 48% 45%, 54% 34%, 46% 19%)', x: 14, y: 16, rotation: 27 },
  { shape: 'polygon(0 36%, 20% 47%, 34% 40%, 48% 45%, 43% 57%, 50% 69%, 35% 83%, 25% 100%, 0 100%)', x: -16, y: 35, rotation: -33 },
  { shape: 'polygon(48% 45%, 57% 48%, 69% 52%, 62% 67%, 67% 78%, 62% 100%, 25% 100%, 35% 83%, 50% 69%, 43% 57%)', x: 1, y: 46, rotation: -13 },
  { shape: 'polygon(100% 40%, 100% 100%, 62% 100%, 67% 78%, 62% 67%, 69% 52%, 76% 45%)', x: 14, y: 31, rotation: 36 },
]

watch(() => props.opening, (opening) => {
  const host = stage.value
  const parent = host?.offsetParent
  if (!opening || !host || !sheet.value || !parent) return

  const envelopeTop = parent.getBoundingClientRect().top + host.offsetTop
  const envelopeDrift = Math.min(68, Math.max(36, window.innerHeight * .08))
  const sheetHeight = sheet.value.offsetHeight
  const sheetScale = Math.min(.67, Math.max(.29, (envelopeTop + envelopeDrift - 25) / sheetHeight))
  host.style.setProperty('--envelope-top', envelopeTop + 'px')
  host.style.setProperty('--envelope-drift', envelopeDrift + 'px')
  host.style.setProperty('--envelope-height', host.offsetHeight + 'px')
  host.style.setProperty('--sheet-height', sheetHeight + 'px')
  host.style.setProperty('--sheet-scale', String(sheetScale))
}, { flush: 'post' })
</script>

<template>
  <div ref="stage" class="opening-envelope" :class="{ 'is-unfolding': opening }" aria-hidden="true"
    :style="{ '--envelope-print': 'url(' + envelope + ')' }" @animationend.self="emit('opened')">
    <div v-if="opening" class="opening-envelope__pieces">
      <span class="opening-envelope__liner"></span>
      <span class="opening-envelope__flap">
        <span class="opening-envelope__flap-front"></span>
        <span class="opening-envelope__flap-back"></span>
      </span>
      <span class="opening-envelope__pocket"></span>
      <div class="opening-envelope__paper-window">
        <div ref="sheet" class="opening-envelope__sheet">
          <InvitationPaper class="letter-paper--full" :city="city" />
        </div>
      </div>
    </div>
    <!-- Fade the repaired paper and its original print together so the seal cannot show through. -->
    <div class="opening-envelope__closed">
      <img :src="envelope" width="1080" height="645" alt="" draggable="false">
      <span v-if="opening" class="opening-envelope__seal-bed"></span>
    </div>
    <span v-if="opening" class="opening-envelope__wax">
      <span v-for="fragment in waxFragments" :key="fragment.shape" class="opening-envelope__wax-fragment"
        :style="{
          clipPath: fragment.shape,
          '--wax-x': fragment.x + 'px',
          '--wax-y': fragment.y + 'px',
          '--wax-rotation': fragment.rotation + 'deg',
        }"></span>
    </span>
  </div>
</template>

<style scoped>
.opening-envelope {
  --envelope-drift: 44px;
  --paper-top: max(var(--reading-top), calc((100dvh + var(--reading-top) - var(--reading-bottom) -
    var(--reading-gap) - var(--reading-controls-height) - var(--sheet-height, 550px)) / 2));
  --sheet-target: calc(var(--paper-top) - var(--envelope-top, 50dvh) - var(--envelope-drift));
  --sheet-scale: .58;
  --sheet-clear: calc(-10px - var(--sheet-height, 550px) * var(--sheet-scale));
  --fold: polygon(0 0, 100% 0, 97.5% 16%, 50% 73%, 2.5% 16%);
  display: block;
  position: relative;
  width: 100%;
  aspect-ratio: 1080 / 645;
  isolation: isolate;
  transform: rotate(-2deg);
  transition: transform .36s cubic-bezier(.2, .74, .32, 1);
}
.opening-envelope__closed {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 4;
  filter: drop-shadow(0 13px 14px #200d0b75) drop-shadow(0 2px 2px #3b1b1866);
}
.opening-envelope__closed img { width: 100%; height: 100%; }
.opening-envelope__pieces {
  position: absolute;
  inset: 0;
  perspective: 980px;
}
.opening-envelope__liner, .opening-envelope__pocket, .opening-envelope__flap, .opening-envelope__flap-front,
.opening-envelope__flap-back { position: absolute; inset: 0; border-radius: 3px; }
.opening-envelope__liner {
  background: url('../assets/paper-grain.webp') repeat,
    linear-gradient(180deg, #c6af92, #e0ccb0 13%, #f5e8d5 72%);
  background-blend-mode: multiply;
  border: 1px solid #b19774;
  box-shadow: inset 0 5px 9px -3px #65472e44, 0 13px 14px #200d0b55;
  animation: envelope-rest var(--unseal-duration) both;
}
.opening-envelope__flap {
  z-index: 1;
  transform-origin: 50% 1px;
  transform-style: preserve-3d;
  animation: envelope-hinge var(--unseal-duration) both;
}
.opening-envelope__flap-front, .opening-envelope__flap-back { backface-visibility: hidden; }
.opening-envelope__flap-front {
  background: var(--envelope-print) center / 100% 100% no-repeat;
  clip-path: var(--fold);
}
.opening-envelope__flap-back {
  transform: rotateY(180deg);
  clip-path: var(--fold);
  background: url('../assets/paper-grain.webp') repeat,
    linear-gradient(0deg, #fff9ed 25%, #faefdf 72%, #decaab);
  background-blend-mode: multiply;
}
.opening-envelope__flap-back::after {
  position: absolute;
  inset: 5% 3% 0;
  content: '';
  background: #fcf1de99;
  clip-path: polygon(0 0, 100% 0, 97.5% 12%, 50% 71%, 2.5% 12%, 0 0, 2% 2%, 4% 11%,
    50% 69.5%, 96% 11%, 98% 2%, 2% 2%);
}
.opening-envelope__pocket {
  z-index: 3;
  clip-path: polygon(0 0, 2.5% 16%, 50% 73%, 97.5% 16%, 100% 0, 100% 100%, 0 100%);
  background: var(--envelope-print) center / 100% 100% no-repeat;
  animation: envelope-rest var(--unseal-duration) both;
}
.opening-envelope__flap-front::after, .opening-envelope__pocket::after, .opening-envelope__seal-bed {
  position: absolute;
  inset: 41% 35% 15%;
  content: '';
  background: var(--envelope-print) center 10% / 334% auto no-repeat;
  mask-image: radial-gradient(ellipse, #000 62%, transparent 78%);
}
.opening-envelope__seal-bed::after {
  position: absolute;
  inset: 0;
  content: '';
  background: linear-gradient(160deg, #d4b68a, #d8bc94 64%, #ead8ba 66%, #f3e2c8);
  clip-path: polygon(0 31%, 50% 74%, 100% 31%, 100% 34%, 50% 79%, 0 34%);
}
.opening-envelope__wax {
  position: absolute;
  z-index: 6;
  left: 42.65%;
  top: 50.8%;
  width: 14.45%;
  height: 24.4%;
}
.opening-envelope__wax-fragment {
  position: absolute;
  inset: 0;
  background: var(--envelope-print) 49.85% 67.2% / 692% 410% no-repeat;
  mask-image: radial-gradient(ellipse 50% 50%, #000 95%, transparent 100%);
  animation: envelope-wax-break var(--unseal-duration) linear both;
}
.opening-envelope__paper-window {
  position: absolute;
  inset: 0;
  z-index: 2;
  animation: envelope-paper-window var(--unseal-duration) steps(1, end) both;
}
.opening-envelope__sheet {
  position: absolute;
  left: 50%;
  top: 0;
  width: calc(min(100vw, var(--app-width)) - 2 * var(--page-gutter));
  translate: -50% 0;
  transform-origin: top center;
  text-align: start;
  color: var(--ink);
  opacity: 0;
  animation: envelope-extract var(--unseal-duration) both;
}
.is-unfolding { animation: envelope-open-scene var(--unseal-duration) cubic-bezier(.23, .62, .26, 1) both; }
.is-unfolding .opening-envelope__closed { animation: envelope-closed-print var(--unseal-duration) linear both; }

@keyframes envelope-open-scene {
  0%, 17%, 36.5% { transform: rotate(-2deg); }
  6% { transform: translateY(1.5px) rotate(-2deg); }
  53%, 100% { transform: translateY(var(--envelope-drift)) rotate(0); }
}
@keyframes envelope-wax-break {
  0%, 4% { transform: none; opacity: 1; }
  10% {
    transform: translate(calc(var(--wax-x) * .18), calc(var(--wax-y) * .09)) rotate(calc(var(--wax-rotation) * .19));
    opacity: 1;
  }
  15% { opacity: .9; }
  20%, 100% { transform: translate(var(--wax-x), var(--wax-y)) rotate(var(--wax-rotation)); opacity: 0; }
}
@keyframes envelope-closed-print {
  0%, 32% { opacity: 1; }
  36.5%, 100% { opacity: 0; }
}
@keyframes envelope-hinge {
  0%, 36.5% { transform: rotateX(0); opacity: 1; }
  52%, 76% { transform: rotateX(-166deg); opacity: 1; }
  94%, 100% { transform: translateY(32px) rotateX(-166deg); opacity: 0; }
}
@keyframes envelope-paper-window {
  /* The cutout in the printed pocket is slightly inset from the envelope's box. */
  0% { clip-path: inset(-100dvh -100vw 4px); }
  78%, 100% { clip-path: none; }
}
@keyframes envelope-extract {
  0%, 54% { transform: translateY(calc(var(--envelope-height, 190px) * .62)) scale(var(--sheet-scale)); opacity: 0; }
  60% { opacity: 1; }
  77%, 81% { transform: translateY(var(--sheet-clear)) scale(var(--sheet-scale)); opacity: 1; }
  100% { transform: translateY(var(--sheet-target)) scale(1); opacity: 1; }
}
@keyframes envelope-rest {
  0%, 76% { transform: translateY(0); opacity: 1; }
  94%, 100% { transform: translateY(32px); opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .opening-envelope { transition: none; }
  .is-unfolding, .is-unfolding * { --unseal-duration: 1ms; }
}
</style>
