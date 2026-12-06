<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const route = useRoute()
const router = useRouter()

const tabs = [
  { name: 'home', title: '首页', icon: 'home-o' },
  { name: 'schedule', title: '日程', icon: 'clock-o' },
  { name: 'gallery', title: '相册', icon: 'photo-o' },
  { name: 'mine', title: '我的', icon: 'user-o' },
]

const activeName = computed(() => String(route.name ?? 'home'))
const currentTitle = computed(
  () => tabs.find((tab) => tab.name === activeName.value)?.title ?? '我们的婚礼',
)

function onTabChange(name: string | number) {
  void router.replace({ name: String(name) })
}
</script>

<template>
  <div class="tab-layout">
    <van-nav-bar :title="currentTitle" fixed placeholder safe-area-inset-top />

    <main class="tab-layout__body">
      <router-view v-slot="{ Component }">
        <transition name="page-slide" mode="out-in">
          <keep-alive>
            <component :is="Component" />
          </keep-alive>
        </transition>
      </router-view>
    </main>

    <van-tabbar
      :model-value="activeName"
      fixed
      placeholder
      safe-area-inset-bottom
      active-color="#b9895f"
      inactive-color="#8c837b"
      @change="onTabChange"
    >
      <van-tabbar-item
        v-for="tab in tabs"
        :key="tab.name"
        :name="tab.name"
        :icon="tab.icon"
      >
        {{ tab.title }}
      </van-tabbar-item>
    </van-tabbar>
  </div>
</template>

<style scoped>
.tab-layout {
  display: flex;
  flex-direction: column;
  height: 100vh;
  height: 100dvh;
}

.tab-layout__body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}
</style>
