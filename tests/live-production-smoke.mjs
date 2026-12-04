import { chromium } from 'playwright'

const baseURL = process.env.BASE_URL || 'https://screenwriter-presence.pages.dev'
const apiURL = process.env.API_URL || 'https://screenwriter-presence-api.shanshifilm.workers.dev'
const browser = await chromium.launch({ headless: true })

async function verifyLivePage(viewport) {
  const errors = []
  const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height } })
  page.on('pageerror', error => errors.push(error.message))

  try {
    const response = await page.goto(baseURL, { waitUntil: 'networkidle', timeout: 45000 })
    if (!response?.ok()) throw new Error(`[${viewport.name}] production page returned HTTP ${response?.status()}`)
    await page.locator('#af').waitFor({ state: 'visible', timeout: 15000 })
    await page.waitForTimeout(2800)

    const visual = await page.evaluate(() => {
      const top = document.querySelector('.lb.t')?.getBoundingClientRect()
      const bottom = document.querySelector('.lb.b')?.getBoundingClientRect()
      return {
        title: document.title,
        authVisible: !!document.querySelector('#s-auth') && !document.querySelector('#s-auth').hidden,
        formVisible: !!document.querySelector('#af') && document.querySelector('#af').getBoundingClientRect().width > 0,
        topCurtainBottom: top?.bottom ?? null,
        bottomCurtainTop: bottom?.top ?? null,
        viewportHeight: window.innerHeight,
        documentWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
      }
    })
    if (!visual.authVisible || !visual.formVisible) throw new Error(`[${viewport.name}] login interface is not visibly rendered: ${JSON.stringify(visual)}`)
    if (visual.topCurtainBottom === null || visual.topCurtainBottom > 1 || visual.bottomCurtainTop === null || visual.bottomCurtainTop < visual.viewportHeight - 1) {
      throw new Error(`[${viewport.name}] transition curtains still cover the page: ${JSON.stringify(visual)}`)
    }
    if (visual.documentWidth > visual.viewportWidth + 1) throw new Error(`[${viewport.name}] horizontal overflow: ${JSON.stringify(visual)}`)
    if (errors.length) throw new Error(`[${viewport.name}] JavaScript runtime errors: ${errors.join('; ')}`)

    await page.screenshot({ path: `artifacts/live-production-login-${viewport.name}.png`, fullPage: true })

    // This runs in the real browser against the deployed Worker. The deliberately
    // invalid token should produce a readable 401, not a CORS/network failure.
    const api = await page.evaluate(async url => {
      const healthResponse = await fetch(url + '/api/health')
      const health = await healthResponse.json()
      const sessionResponse = await fetch(url + '/api/auth/me', {
        headers: { Authorization: 'Bearer deliberately-invalid-e2e-token' },
      })
      const session = await sessionResponse.json()
      return {
        healthStatus: healthResponse.status,
        health,
        sessionStatus: sessionResponse.status,
        session,
      }
    }, apiURL)
    if (api.healthStatus !== 200 || api.health?.ok !== true || api.health?.database !== 'connected' ||
        api.health?.users_table !== 'ready' || api.health?.jwt_secret_configured !== true) {
      throw new Error(`[${viewport.name}] live API/database/JWT health check failed: ${JSON.stringify(api.health)}`)
    }
    if (api.sessionStatus !== 401 || !api.session?.error) {
      throw new Error(`[${viewport.name}] authenticated API CORS/session check failed: ${JSON.stringify(api)}`)
    }
    console.log(`Live production browser passed (${viewport.name}): rendered login, curtain animation, no runtime errors, responsive width, API health, database/JWT configuration, and readable CORS-protected 401.`)
  } finally {
    await page.close()
  }
}

try {
  for (const viewport of [
    { width: 1440, height: 960, name: 'desktop' },
    { width: 390, height: 844, name: 'mobile' },
  ]) await verifyLivePage(viewport)
} finally {
  await browser.close()
}
