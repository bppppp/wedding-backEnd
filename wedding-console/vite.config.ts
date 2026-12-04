import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true
      }
    }
  },
  build: {
    // element-plus 是独立 vendor 包，体积接近 1.2MB，放宽单包告警阈值
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const path = id.replace(/\\/g, '/')
          if (path.includes('/node_modules/element-plus/') || path.includes('/node_modules/@element-plus/')) {
            return 'element-plus'
          }
          if (
            path.includes('/node_modules/@vue/') ||
            path.includes('/node_modules/vue/') ||
            path.includes('/node_modules/vue-router/') ||
            path.includes('/node_modules/pinia/')
          ) {
            return 'vue'
          }
          return undefined
        }
      }
    }
  }
})
