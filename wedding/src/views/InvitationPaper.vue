<script setup lang="ts">
import { entries, sectionText, weddingDetails, type City } from '@/invitation'

defineProps<{ city?: City }>()
const wedding = weddingDetails()
const paragraphs = entries('paragraphs').filter(({ fields }) => fields.text?.trim())
const checkIn = sectionText('basics', 'checkInTime')
const ceremony = sectionText('basics', 'ceremonyTime')
const timeZone = sectionText('basics', 'timeZone')
const address = sectionText('basics', 'address')
const arrivalNote = sectionText('basics', 'arrivalNote')
const groom = sectionText('letter', 'groomSignature', wedding.groom)
const bride = sectionText('letter', 'brideSignature', wedding.bride)
const map = sectionText('basics', 'mapUrl').trim()
const mapUrl = /^https?:\/\//i.test(map) ? map : ''
</script>

<template>
  <article class="letter-paper paper">
    <header>
      <span class="ornament" aria-hidden="true">❧</span>
      <img v-if="city?.image" class="letter-stamp" :src="city.image" :alt="city.name + '邮戳'">
      <h1>{{ sectionText('letter', 'title', '婚礼请柬') }}</h1>
      <div class="letter-rule" aria-hidden="true">❧</div>
      <time v-if="wedding.isoDate" :datetime="wedding.isoDate">{{ wedding.date }}</time>
    </header>
    <div class="letter-body">
      <p class="letter-salutation">{{ sectionText('letter', 'salutation', '亲爱的朋友：') }}</p>
      <p v-for="paragraph in paragraphs" :key="paragraph.id">
        <span v-for="(phrase, index) in paragraph.fields.text.split(/(?<=，)/)" :key="index">{{ phrase }}</span>
      </p>
      <template v-if="!paragraphs.length">
        <p>诚邀你来参加我们的婚礼。</p>
        <p><span>想和你一起，</span><span>把这一天收进往后的故事里。</span></p>
      </template>
      <div v-if="checkIn || ceremony || timeZone || wedding.venue || address || arrivalNote || mapUrl" class="letter-details">
        <dl v-if="checkIn || ceremony || timeZone || wedding.venue || address">
          <div v-if="checkIn"><dt>签到</dt><dd>{{ checkIn }}</dd></div>
          <div v-if="ceremony"><dt>仪式</dt><dd>{{ ceremony }}</dd></div>
          <div v-if="timeZone"><dt>时区</dt><dd>{{ timeZone }}</dd></div>
          <div v-if="wedding.venue"><dt>场地</dt><dd>{{ wedding.venue }}</dd></div>
          <div v-if="address"><dt>地址</dt><dd>{{ address }}</dd></div>
        </dl>
        <p v-if="arrivalNote">{{ arrivalNote }}</p>
        <a v-if="mapUrl" :href="mapUrl" target="_blank" rel="noopener noreferrer">查看地图 ↗</a>
      </div>
    </div>
    <p v-if="groom || bride" class="signature">
      <span class="signature__names">
        <span v-if="groom">{{ groom }}</span>
        <span v-if="bride">{{ bride }}</span>
      </span>
      <small>{{ sectionText('letter', 'signOff', '敬邀') }}</small>
    </p>
  </article>
</template>
