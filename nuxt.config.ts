export default defineNuxtConfig({
  compatibilityDate: '2025-06-16',
  devtools: { enabled: true },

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
