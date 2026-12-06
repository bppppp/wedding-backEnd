<script setup lang="ts">
import { computed } from 'vue'
import { showToast } from 'vant'
import { useWeddingStore } from '@/stores/wedding'

const store = useWeddingStore()
const countdown = computed(() => store.getCountdownDays())

const banners = [
  { title: '婚礼请柬', subtitle: '诚邀您见证我们的时刻', theme: 'champagne' },
  { title: '婚礼日程', subtitle: '当天的每一刻都已安排妥当', theme: 'rose' },
  { title: '婚纱相册', subtitle: '记录属于我们的光影', theme: 'sage' },
]

const entries = [
  { icon: 'calendar-o', text: '日程' },
  { icon: 'friends-o', text: '宾客' },
  { icon: 'gift-o', text: '礼金' },
  { icon: 'phone-o', text: '联系' },
]

function onEntry(text: string) {
  showToast(`${text}模块待接入`)
}
</script>

<template>
  <div class="home">
    <section class="hero">
      <p class="hero__label">WE ARE GETTING MARRIED</p>
      <h1 class="hero__names">
        {{ store.info.groom }}<span class="hero__amp">&amp;</span>{{ store.info.bride }}
      </h1>
      <p class="hero__date">{{ store.info.date }} · {{ store.info.venue }}</p>
      <div class="hero__countdown">
        距离婚礼还有 <strong>{{ countdown }}</strong> 天
      </div>
    </section>

    <van-notice-bar
      class="home__notice"
      left-icon="volume-o"
      text="欢迎来到我们的婚礼小站，框架已就绪，内容可持续填充。"
    />

    <van-swipe class="home__swipe" :autoplay="3500" indicator-color="#ffffff">
      <van-swipe-item v-for="banner in banners" :key="banner.title">
        <div class="banner" :class="`banner--${banner.theme}`">
          <h3>{{ banner.title }}</h3>
          <p>{{ banner.subtitle }}</p>
        </div>
      </van-swipe-item>
    </van-swipe>

    <h2 class="wd-section-title">
      快捷入口
      <span class="wd-muted">Vant Grid</span>
    </h2>
    <van-grid :column-num="4" :border="false" class="home__grid">
      <van-grid-item
        v-for="entry in entries"
        :key="entry.text"
        :icon="entry.icon"
        :text="entry.text"
        icon-color="#b9895f"
        @click="onEntry(entry.text)"
      />
    </van-grid>

    <h2 class="wd-section-title">
      婚礼进展
      <span class="wd-muted">Pinia Store</span>
    </h2>
    <div class="wd-card">
      <div class="progress-head">
        <span>宾客签到</span>
        <strong>{{ store.checkedIn }} / {{ store.guestCount }}</strong>
      </div>
      <van-progress :percentage="store.checkInRate" stroke-width="8" color="#b9895f" />
      <p class="wd-muted progress-tip">数据来自全局状态，刷新页面即可看到状态初始化流程</p>
    </div>

    <h2 class="wd-section-title">基本信息</h2>
    <van-cell-group inset>
      <van-cell title="婚礼日期" :value="store.info.date" />
      <van-cell title="宴会场地" :value="store.info.venue" />
      <van-cell title="请柬状态">
        <template #value>
          <van-tag type="primary">已发送</van-tag>
        </template>
      </van-cell>
    </van-cell-group>

    <div class="home__actions">
      <van-button type="primary" round block @click="showToast('Vant 组件库已正确接入')">
        测试 Toast 组件
      </van-button>
    </div>
  </div>
</template>

<style scoped>
.home {
  padding-bottom: 24px;
}

.hero {
  position: relative;
  margin: 12px;
  padding: 24px 20px;
  border-radius: 18px;
  color: #fff;
  background: linear-gradient(135deg, #c99a6f 0%, #b07f5c 55%, #9c6f49 100%);
  overflow: hidden;
}

.hero::after {
  content: '';
  position: absolute;
  right: -40px;
  top: -60px;
  width: 180px;
  height: 180px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.25);
}

.hero__label {
  margin: 0;
  font-size: 10px;
  letter-spacing: 2px;
  opacity: 0.85;
}

.hero__names {
  margin: 14px 0 8px;
  font-size: 30px;
  font-weight: 600;
  letter-spacing: 2px;
}

.hero__amp {
  margin: 0 10px;
  font-size: 20px;
  font-weight: 400;
  opacity: 0.8;
}

.hero__date {
  margin: 0;
  font-size: 13px;
  opacity: 0.9;
}

.hero__countdown {
  display: inline-block;
  margin-top: 18px;
  padding: 6px 14px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.18);
  font-size: 12px;
}

.hero__countdown strong {
  margin: 0 4px;
  font-size: 16px;
}

.home__notice {
  margin: 0 12px 12px;
  border-radius: 10px;
}

.home__swipe {
  margin: 0 12px;
  border-radius: 14px;
  overflow: hidden;
}

.banner {
  height: 120px;
  padding: 0 20px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  color: #fff;
}

.banner h3 {
  margin: 0 0 6px;
  font-size: 20px;
}

.banner p {
  margin: 0;
  font-size: 12px;
  opacity: 0.9;
}

.banner--champagne {
  background: linear-gradient(120deg, #c99a6f, #a97a54);
}

.banner--rose {
  background: linear-gradient(120deg, #d9a7a0, #c0857e);
}

.banner--sage {
  background: linear-gradient(120deg, #9fae9b, #7d8f7a);
}

.home__grid {
  margin: 0 4px;
}

.progress-head {
  display: flex;
  justify-content: space-between;
  margin-bottom: 12px;
  font-size: 14px;
}

.progress-head strong {
  color: var(--wd-primary);
}

.progress-tip {
  margin: 12px 0 0;
}

.home__actions {
  margin: 20px 16px 8px;
}
</style>
