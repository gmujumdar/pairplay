import { defineConfig, devices } from '@playwright/test';

// Screens are checked at a small Android phone (360 px) and a laptop (1280 px).
export default defineConfig({
  testDir: 'tests/e2e',
  use: {
    baseURL: 'http://localhost:4173/pairplay/',
    // Use an installed Chrome when PLAYWRIGHT_CHROME is set (local runs); CI installs Playwright's own browser.
    ...(process.env.PLAYWRIGHT_CHROME ? { channel: 'chrome' } : {}),
  },
  projects: [
    { name: 'phone', use: { ...devices['Galaxy S9+'], viewport: { width: 360, height: 740 }, defaultBrowserType: 'chromium' } },
    { name: 'laptop', use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/pairplay/',
    reuseExistingServer: true,
  },
});
