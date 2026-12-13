import { defineConfig, devices } from '@playwright/test'
import path from 'node:path'

const MOCK_API_URL = 'http://127.0.0.1:5001'
const FRONTEND_URL = 'http://127.0.0.1:3000'
const networkGuardPath = path.resolve('tests/e2e/no-external-network.cjs')
const nodeOptionsNetworkGuardPath = networkGuardPath.replace(/\\/g, '\\\\')

function assertSafeApiDestination(value: string, name: string) {
  let destination: URL
  try {
    destination = new URL(value)
  } catch {
    throw new Error(`Isolated Playwright startup rejected an invalid ${name}.`)
  }

  if (
    destination.protocol !== 'http:' ||
    destination.hostname !== '127.0.0.1' ||
    destination.port !== '5001' ||
    destination.username ||
    destination.password ||
    destination.pathname !== '/' ||
    destination.search ||
    destination.hash
  ) {
    throw new Error(`Isolated Playwright startup rejected an unsafe ${name}.`)
  }
}

for (const name of ['BACKEND_INTERNAL_URL', 'NEXT_PUBLIC_API_URL'] as const) {
  const inheritedDestination = process.env[name]
  if (inheritedDestination !== undefined && inheritedDestination !== MOCK_API_URL) {
    throw new Error(`Isolated Playwright startup rejected configured ${name}; use the dedicated loopback mock destination.`)
  }
  assertSafeApiDestination(MOCK_API_URL, name)
}

if (process.env.NODE_OPTIONS) {
  throw new Error('Isolated Playwright startup rejected existing NODE_OPTIONS because its network behavior cannot be verified.')
}

const selectedSpecs = [
  'bluebell.spec.ts',
  'cart-consistency.spec.ts',
  'cart-login-sync.spec.ts',
  'checkout-delivery-address-validation.spec.ts',
  'checkout-mocked-payment.spec.ts',
  'customer-admin-isolation.spec.ts',
  'customer-checkout-journey.spec.ts',
  'customer-order-history.spec.ts',
  'custom-cake-form-navigation.spec.ts',
  'password-reset.spec.ts',
]

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: selectedSpecs,
  testIgnore: ['stage4-custom-cake-workflow.spec.ts', 'screenshots.spec.ts'],
  fullyParallel: false,
  forbidOnly: true,
  retries: 0,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: FRONTEND_URL,
    serviceWorkers: 'block',
    trace: 'off',
  },
  projects: [
    {
      name: 'chromium-isolated',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'node tests/e2e/mock-api-server.mjs',
      url: `${MOCK_API_URL}/__health`,
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: 'pnpm exec next dev --webpack --hostname 127.0.0.1 --port 3000',
      url: FRONTEND_URL,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        BACKEND_INTERNAL_URL: MOCK_API_URL,
        NEXT_PUBLIC_API_URL: MOCK_API_URL,
        CI: '1',
        NODE_OPTIONS: `--require "${nodeOptionsNetworkGuardPath}"`,
      },
    },
  ],
})







