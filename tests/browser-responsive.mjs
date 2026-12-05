import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const baseURL = 'http://127.0.0.1:8788'
const server = spawn('npx', ['wrangler', 'pages', 'dev', 'dist', '--ip', '127.0.0.1', '--port', '8788'], {
  stdio: 'inherit',
  env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
})
let browser

async function waitForServer() {
  const deadline = Date.now() + 60_000
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error('Pages preview server exited before becoming ready.')
    try {
      const response = await fetch(baseURL)
      if (response.ok) return
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 500))
  }
  throw new Error('Pages preview server did not become ready within 60 seconds.')
}

try {
  await waitForServer()
  await mkdir('artifacts', { recursive: true })
  browser = await chromium.launch({ headless: true, channel: 'chrome' })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  const pageErrors = []
  page.on('pageerror', error => pageErrors.push(error.message))

  await page.goto(baseURL, { waitUntil: 'networkidle' })
  await page.waitForSelector('#s-auth:not([hidden])', { timeout: 15_000 })
  await page.waitForSelector('#skin-switch', { state: 'visible' })

  assert.equal(await page.locator('#em').count(), 1, 'login email field must exist')
  assert.equal(await page.locator('#pw').count(), 1, 'login password field must exist')
  assert.equal(await page.locator('#ab').count(), 1, 'login submit action must exist')

  const switcher = page.locator('#skin-switch')
  await switcher.click()
  await page.waitForFunction(() => document.documentElement.getAttribute('data-skin') === 'paper')
  assert.equal(await page.locator('#skin-switch').getAttribute('aria-pressed'), 'true')
  assert.equal(await page.evaluate(() => localStorage.getItem('sw_skin_preference_v1')), 'paper')

  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('#s-auth:not([hidden])', { timeout: 15_000 })
  await page.waitForFunction(() => document.documentElement.getAttribute('data-skin') === 'paper')
  await page.locator('#skin-switch').click()
  await page.waitForFunction(() => document.documentElement.getAttribute('data-skin') === 'dark')

  for (const width of [1440, 1280, 1024, 768, 430, 390, 375, 360]) {
    await page.setViewportSize({ width, height: 900 })
    await page.waitForTimeout(100)
    const metrics = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
      authVisible: !document.querySelector('#s-auth').hidden,
      switchVisible: getComputedStyle(document.querySelector('#skin-switch')).display !== 'none',
    }))
    assert.ok(metrics.authVisible, 'authentication view must remain visible at ' + width + 'px')
    assert.ok(metrics.switchVisible, 'skin switch must remain available at ' + width + 'px')
    assert.ok(metrics.document <= metrics.viewport + 1,
      'horizontal page overflow at ' + width + 'px: document=' + metrics.document + ', viewport=' + metrics.viewport)
    await page.screenshot({ path: 'artifacts/browser-' + width + '.png', fullPage: true })
  }

  await page.locator('[data-m="register"]').click()
  assert.equal(await page.locator('[data-m="register"]').getAttribute('class'), 'on',
    'registration tab must respond to interaction')
  assert.deepEqual(pageErrors, [], 'the browser must not emit uncaught page errors')
  console.log('Browser regression passed: auth, theme persistence, 8 viewport widths, registration interaction.')
} catch (error) {
  if (browser) {
    const pages = browser.contexts().flatMap(context => context.pages())
    if (pages[0]) await pages[0].screenshot({ path: 'artifacts/browser-failure.png', fullPage: true }).catch(() => {})
  }
  throw error
} finally {
  if (browser) await browser.close()
  server.kill('SIGTERM')
}
