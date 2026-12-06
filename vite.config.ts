import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ mode }) => {
  const privateBuild = mode === 'private'
  const base = mode === 'production' ? '/bright-idea/' : '/'

  return {
    base,
    build: { outDir: privateBuild ? 'dist-private' : 'dist' },
    server: {
      proxy: {
        '/__local_ai/api/chat': {
          target: 'http://127.0.0.1:11434',
          changeOrigin: true,
          rewrite: () => '/api/chat',
        },
      },
    },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      ...(privateBuild ? { workbox: { navigateFallback: null, globIgnores: ['**/index.html'] } } : {}),
      includeAssets: ['favicon.svg'],
      manifest: {
        name: '算个卦',
        short_name: '算个卦',
        description: '小六壬与龟壳摇卦',
        lang: 'zh-CN',
        start_url: base,
        scope: base,
        display: 'standalone',
        theme_color: '#f4efe6',
        background_color: '#f4efe6',
        icons: [
          {
            src: `${base}favicon.svg`,
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
    }),
    ],
  }
})
