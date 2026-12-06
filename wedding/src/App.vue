<script setup lang="ts">
// ConfigProvider 生成的 CSS 变量是内联样式，优先级高于 Vant 默认 :root 变量，
// 不依赖 CSS 加载顺序即可统一全局主题。
const themeVars = {
  primaryColor: '#b9895f',
  background: '#fdf8f3',
  textColor: '#3a322c',
  navBarBackground: '#ffffff',
  navBarTitleTextColor: '#3a322c',
  tabbarBackground: '#ffffff',
  tabbarItemActiveColor: '#b9895f',
  cellBackground: '#ffffff',
}
</script>

<template>
  <van-config-provider :theme-vars="themeVars">
    <div id="app-shell">
      <router-view />
    </div>
  </van-config-provider>
</template>
