<script setup lang="ts">
import { ref } from 'vue'
import { showToast } from 'vant'

const photos = [
  { id: 1, theme: 'a', label: '初见' },
  { id: 2, theme: 'b', label: '街角' },
  { id: 3, theme: 'c', label: '海边' },
  { id: 4, theme: 'd', label: '晴天' },
  { id: 5, theme: 'e', label: '午后' },
  { id: 6, theme: 'f', label: '约定' },
  { id: 7, theme: 'g', label: '花束' },
  { id: 8, theme: 'h', label: '余晖' },
  { id: 9, theme: 'i', label: '此刻' },
]

const liked = ref<number[]>([])

function toggleLike(id: number) {
  liked.value = liked.value.includes(id)
    ? liked.value.filter((item) => item !== id)
    : [...liked.value, id]
}
</script>

<template>
  <div class="gallery">
    <h2 class="wd-section-title">
      我们的照片
      <span class="wd-muted">共 {{ photos.length }} 张</span>
    </h2>

    <!-- 用渐变占位图代替真实图片，保证框架离线可运行；接后端后替换为 van-image :src 即可 -->
    <van-grid :column-num="3" :gutter="8" class="gallery__grid">
      <van-grid-item v-for="photo in photos" :key="photo.id" @click="toggleLike(photo.id)">
        <div class="photo" :class="`photo--${photo.theme}`">
          <span class="photo__label">{{ photo.label }}</span>
          <span v-if="liked.includes(photo.id)" class="photo__like">已收藏</span>
        </div>
      </van-grid-item>
    </van-grid>

    <van-divider>点击卡片可收藏（本地状态演示）</van-divider>

    <div class="gallery__actions">
      <van-button type="primary" round block @click="showToast(`已收藏 ${liked.length} 张`)">
        查看收藏
      </van-button>
    </div>
  </div>
</template>

<style scoped>
.gallery {
  padding-bottom: 24px;
}

.gallery__grid {
  margin: 0 12px;
}

.photo {
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 4;
  border-radius: 10px;
  display: flex;
  align-items: flex-end;
  padding: 10px;
  color: #fff;
  font-size: 12px;
  overflow: hidden;
}

.photo::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, transparent 40%, rgba(0, 0, 0, 0.22));
}

.photo__label,
.photo__like {
  position: relative;
  z-index: 1;
}

.photo__like {
  margin-left: auto;
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.28);
}

.photo--a { background: linear-gradient(145deg, #d8b79a, #b98a63); }
.photo--b { background: linear-gradient(145deg, #d9a7a0, #b47f80); }
.photo--c { background: linear-gradient(145deg, #a8c3c0, #7d9ea0); }
.photo--d { background: linear-gradient(145deg, #e3c9a3, #cba36d); }
.photo--e { background: linear-gradient(145deg, #b9aec8, #8f81a8); }
.photo--f { background: linear-gradient(145deg, #c9a98c, #9c7a5c); }
.photo--g { background: linear-gradient(145deg, #ddb6b0, #c48d8c); }
.photo--h { background: linear-gradient(145deg, #b6bfa6, #8c9a78); }
.photo--i { background: linear-gradient(145deg, #cbb2a0, #a0846f); }

.gallery__actions {
  margin: 20px 16px 8px;
}
</style>
