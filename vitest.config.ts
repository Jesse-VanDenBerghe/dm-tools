import { defineConfig } from 'vitest/config'
import { resolve } from 'path'

export default defineConfig({
  test: {
    include: ['test/**/*.spec.ts'],
    environment: 'node',
  },
  resolve: {
    alias: {
      '~': resolve(__dirname),
    },
  },
})
