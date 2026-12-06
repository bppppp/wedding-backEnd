<script setup lang="ts">
import { ref } from 'vue'
import { showToast } from 'vant'
import { useWeddingStore } from '@/stores/wedding'

const store = useWeddingStore()
const notifyEnabled = ref(true)

function onNotifyChange(value: boolean) {
  showToast(value ? '已开启日程提醒' : '已关闭日程提醒')
}

function onEdit() {
  showToast('编辑资料模块待接入')
}
</script>

<template>
  <div class="mine">
    <section class="mine__header">
      <div class="mine__avatar">W</div>
      <div>
        <h2>{{ store.info.groom }} &amp; {{ store.info.bride }}</h2>
        <p class="wd-muted">婚礼管理账号</p>
      </div>
    </section>

    <h2 class="wd-section-title">婚礼信息</h2>
    <van-cell-group inset>
      <van-cell title="新人" :value="`${store.info.groom} & ${store.info.bride}`" />
      <van-cell title="日期" :value="store.info.date" />
      <van-cell title="场地" :value="store.info.venue" />
    </van-cell-group>

    <h2 class="wd-section-title">偏好设置</h2>
    <van-cell-group inset>
      <van-cell title="日程提醒" label="仪式开始前 1 天提醒">
        <template #right-icon>
          <van-switch v-model="notifyEnabled" size="20px" @change="onNotifyChange" />
        </template>
      </van-cell>
      <van-cell title="消息通知" value="已开启" is-link @click="showToast('通知设置待接入')" />
      <van-cell title="关于本页" value="v0.1.0" />
    </van-cell-group>

    <div class="mine__actions">
      <van-button plain type="primary" round block @click="onEdit">编辑资料</van-button>
    </div>
  </div>
</template>

<style scoped>
.mine {
  padding-bottom: 24px;
}

.mine__header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin: 12px;
  padding: 24px 20px;
  border-radius: 18px;
  background: linear-gradient(135deg, #ffffff, #f7ede3);
}

.mine__header h2 {
  margin: 0 0 4px;
  font-size: 18px;
}

.mine__header p {
  margin: 0;
}

.mine__avatar {
  width: 56px;
  height: 56px;
  flex-shrink: 0;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 24px;
  font-weight: 600;
  background: linear-gradient(135deg, #c99a6f, #9c6f49);
}

.mine__actions {
  margin: 24px 16px 8px;
}
</style>
