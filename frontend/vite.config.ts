/// <reference types="vitest/config" />
import {fileURLToPath} from 'node:url'
import {defineConfig} from 'vite'
import {svelte} from '@sveltejs/vite-plugin-svelte'
import {svelteTesting} from '@testing-library/svelte/vite'
import {wailsImages} from './vite-wails-images'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [svelte(), svelteTesting(), wailsImages()],
  build: {
    // Two pages: the app window and the OBS page (ADR 015 §13).
    // Both land in dist/ with assets under /assets/, as internal/overlay serves them.
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('index.html', import.meta.url)),
        overlay: fileURLToPath(new URL('overlay.html', import.meta.url)),
      },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
    setupFiles: ['test/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,svelte}'],
      reportsDirectory: 'coverage',
    },
  },
})
