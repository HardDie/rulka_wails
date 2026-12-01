import {defineConfig, devices} from '@playwright/test'
import {APP_PORT, BRIDGE_PORT, CONTROL_PORT, OVERLAY_PORT} from './e2e/ports'

const port = APP_PORT
const OVERLAY_SPEC = /overlay-server\.spec\.ts/
// The whole flow on real Go: the app window through the e2eserver bridge.
const FLOW_SPEC = /flow\.spec\.ts/
// Layout checks that also run in WebKit, the engine of the macOS and Linux webviews.
const WEBKIT_SPEC = /(savebar|look|update)\.spec\.ts/

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : [['list'], ['html', {open: 'never'}]],
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'on-first-retry',
  },
  projects: [
    // The app window in Vite with the Wails mock.
    {name: 'chromium', testIgnore: [OVERLAY_SPEC, FLOW_SPEC], use: {...devices['Desktop Chrome']}},
    // WebKit is the engine of the macOS and Linux windows. The Windows
    // window is WebView2 (Chromium), and Playwright's WebKit for Windows
    // never finishes loading the page in CI, so it runs elsewhere only.
    ...(process.platform === 'win32'
      ? []
      : [{name: 'webkit', testMatch: WEBKIT_SPEC, use: {...devices['Desktop Safari']}}]),
    // The OBS page served by the real Go server from a fresh build.
    {
      name: 'overlay',
      testMatch: OVERLAY_SPEC,
      use: {...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${OVERLAY_PORT}`},
    },
    // Load, spin, delete winner, OBS page in sync (P5.1): the app window
    // from Vite on a bridge session of real Go, the OBS page from its server.
    {name: 'flow', testMatch: FLOW_SPEC, use: {...devices['Desktop Chrome']}},
  ],
  webServer: [
    {
      command: `npm run dev -- --port ${port} --strictPort`,
      url: `http://localhost:${port}`,
      reuseExistingServer: !process.env.CI,
    },
    {
      // Builds dist/ first: the Go server serves overlay.html from it.
      command: `npm run build && cd .. && go run ./internal/overlay/e2eserver -dist frontend/dist -port ${OVERLAY_PORT} -control ${CONTROL_PORT} -bridge ${BRIDGE_PORT}`,
      url: `http://127.0.0.1:${CONTROL_PORT}/state`,
      reuseExistingServer: false,
      timeout: 180_000,
      stdout: 'ignore',
    },
  ],
})
