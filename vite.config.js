import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  // 相对路径：本地 3001 根路径和 GitHub Pages 的 /<repo>/ 子路径都能用
  base: './',
  plugins: [vue()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true
      }
    }
  },
  build: {
    outDir: 'dist',
    // 保留旧 hash 文件：重新 build 时，还开着旧页面的浏览器
    // 去懒加载「任务详情」等 chunk 才不会 404（否则点了没反应）
    emptyOutDir: false,
    chunkSizeWarningLimit: 1600
  }
})