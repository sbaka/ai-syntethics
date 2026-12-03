import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  build: {
    // The note editor (Plate and its Markdown parser, about 1 MB minified) is its own lazy chunk,
    // loaded the first time Edit is used, so the limit is raised for that chunk alone.
    chunkSizeWarningLimit: 1100,
    rolldownOptions: {
      onwarn(warning, warn) {
        // react-compiler-runtime (a Plate dependency) opens with "use no memo", a hint for the React
        // Compiler that bundling drops harmlessly; this app doesn't use the compiler.
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE' && warning.id?.includes('react-compiler-runtime')) return
        warn(warning)
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
})
