export default defineNuxtConfig({
  compatibilityDate: '2025-06-16',
  devtools: { enabled: true },
  devServer: { port: 3000 },
  ignore: ['.claude/**'],

  css: ['~/assets/css/main.css', '~/assets/css/ui.css', '~/assets/css/markdown.css'],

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
