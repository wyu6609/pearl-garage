import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          // The viewer and rendering engine are both lazy, but the engine can
          // stay in cache across changes to Pearl's geometry and materials.
          if (id.includes('/node_modules/three/build/')) return 'three'
        },
      },
    },
  },
})
