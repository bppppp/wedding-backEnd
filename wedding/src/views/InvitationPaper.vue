<script setup lang="ts">
import { art, wedding } from '@/invitation'

defineProps<{ city: { image: string; name: string } }>()
</script>

<template>
  <article class="letter-paper paper">
    <header>
      <span class="ornament" aria-hidden="true">❧</span>
      <img class="letter-stamp" :src="art(city.image)" :alt="city.name + '邮戳'">
      <h1>婚礼请柬</h1>
      <div class="letter-rule" aria-hidden="true">· ❧ ·</div>
      <time datetime="2027-06-12">{{ wedding.date }}</time>
    </header>
    <div class="letter-body">
      <p>亲爱的朋友：</p>
      <p>诚邀你来参加我们的婚礼。</p>
      <p>想和你一起，把这一天收进往后的故事里。</p>
    </div>
    <p class="signature">{{ wedding.groom }} · {{ wedding.bride }}<br><small>敬邀</small></p>
    <div class="ink" aria-hidden="true"></div>
  </article>
</template>
