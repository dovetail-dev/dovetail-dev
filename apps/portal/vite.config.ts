import { defineConfig } from 'vite'
import { dovetailPreset } from '@dovetail-dev/core/preset'

export default defineConfig({
  ...dovetailPreset({
    target: 'portal',
    compiler: true,
    permissionsOutput: 'dist',
  }),
  server: {
    port: 5180,
    proxy: {
      '/api': 'http://127.0.0.1:8000',
    },
  },
})
