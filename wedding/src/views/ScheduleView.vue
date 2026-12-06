<script setup lang="ts">
import { showToast } from 'vant'
import { useWeddingStore } from '@/stores/wedding'

const store = useWeddingStore()

const timeline = [
  { time: '08:30', title: '新娘妆造', desc: '化妆间 · 请提前到场' },
  { time: '10:00', title: '迎宾签到', desc: '花园入口 · 领取伴手礼' },
  { time: '11:18', title: '仪式开始', desc: '户外草坪 · 请提前 10 分钟入座' },
  { time: '12:30', title: '午宴', desc: '花园宴会厅' },
  { time: '18:00', title: '晚间派对', desc: '露台 · 自由交流' },
]
</script>

<template>
  <div class="schedule">
    <div class="wd-card schedule__summary">
      <span class="wd-muted">婚礼日期</span>
      <strong>{{ store.info.date }}</strong>
      <span class="wd-muted">{{ store.info.venue }}</span>
    </div>

    <h2 class="wd-section-title">
      当天流程
      <span class="wd-muted">Vant Steps</span>
    </h2>

    <div class="wd-card schedule__steps">
      <van-steps direction="vertical" :active="2" active-color="#b9895f">
        <van-step v-for="item in timeline" :key="item.time">
          <div class="step-row">
            <div>
              <h3>{{ item.title }}</h3>
              <p class="wd-muted">{{ item.desc }}</p>
            </div>
            <span class="step-time">{{ item.time }}</span>
          </div>
        </van-step>
      </van-steps>
    </div>

    <h2 class="wd-section-title">场地交通</h2>
    <van-cell-group inset>
      <van-cell title="导航地址" value="查看地图" is-link @click="showToast('地图模块待接入')" />
      <van-cell title="停车信息" value="免费停车" />
      <van-cell title="联系人" value="婚礼小助手" is-link @click="showToast('联系模块待接入')" />
    </van-cell-group>

    <div class="schedule__actions">
      <van-button plain type="primary" round block @click="showToast('已添加到日历（示例）')">
        添加到日历
      </van-button>
    </div>
  </div>
</template>

<style scoped>
.schedule {
  padding-bottom: 24px;
}

.schedule__summary {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.schedule__summary strong {
  font-size: 20px;
  color: var(--wd-primary);
}

.schedule__steps {
  padding: 8px 16px;
}

.step-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.step-row h3 {
  margin: 0 0 4px;
  font-size: 14px;
  font-weight: 600;
}

.step-row p {
  margin: 0;
}

.step-time {
  flex-shrink: 0;
  color: var(--wd-primary);
  font-size: 13px;
  font-weight: 600;
}

.schedule__actions {
  margin: 20px 16px 8px;
}
</style>
