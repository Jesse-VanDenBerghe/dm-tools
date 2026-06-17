export default defineNuxtConfig({
  compatibilityDate: '2025-06-16',
  devtools: { enabled: true },
  devServer: { port: 3000 },

  css: ['~/assets/css/main.css'],

  imports: {
    dirs: ['composables/**'],
  },

  nitro: {
    esbuild: {
      options: {
        target: 'esnext',
      },
    },
  },
})
