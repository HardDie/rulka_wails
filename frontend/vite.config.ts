/// <reference types="vitest/config" />
import {defineConfig} from 'vite'
import {svelte} from '@sveltejs/vite-plugin-svelte'
import {svelteTesting} from '@testing-library/svelte/vite'
import {wailsImages} from './vite-wails-images'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [svelte(), svelteTesting(), wailsImages()],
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
