import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Use relative base so GitHub Pages works cleanly under /TRAX/ or any subpath
export default defineConfig({
  plugins: [react()],
  base: './',
})
