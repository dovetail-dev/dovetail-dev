import { defineConfig } from 'vite'
import { dovetailPreset } from '@dovetail-dev/core/preset'

export default defineConfig({
  ...dovetailPreset({
    target: 'ops',
    compiler: true,
    permissionsOutput: 'dist',
  }),
  server: {
    port: 5182,
    proxy: {
      '/api': 'http://127.0.0.1:8001',
    },
  },
})
