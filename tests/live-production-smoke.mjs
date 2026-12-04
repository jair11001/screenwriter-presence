import { createHmac } from 'node:crypto'
import { chromium } from 'playwright'

const baseURL = process.env.BASE_URL || 'https://screenwriter-presence.pages.dev'
const apiURL = process.env.API_URL || 'https://screenwriter-presence-api.shanshifilm.workers.dev'
const jwtSecret = process.env.JWT_SECRET
if (!jwtSecret || jwtSecret.trim().length < 32) throw new Error('JWT_SECRET is missing or shorter than 32 characters; live auth verification cannot run.')

function makeLiveToken() {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')
  const header = encode({ alg: 'HS256', typ: 'JWT' })
  const payload = encode({
    sub: '00000000-0000-4000-8000-000000000099',
    email: 'live-smoke@screenwriter-presence.invalid',
    exp: Math.floor(Date.now() / 1000) + 3600,
  })
  const input = `${header}.${payload}`
  const signature = createHmac('sha256', jwtSecret.trim()).update(input).digest('base64url')
  return `${input}.${signature}`
}

const liveToken = makeLiveToken()
const browser = await chromium.launch({ headless: true })

async function verifyLivePage(viewport) {
  const errors = []
  const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height } })
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error' && /Content Security Policy|Refused to execute|Refused to load|Uncaught/i.test(message.text())) errors.push(message.text())
  })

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
        submitHandlerBound: typeof document.querySelector('#af')?.onsubmit === 'function',
        apiAdapterLoaded: !!window.ScreenwriterAPI,
        typewriterStarted: (document.querySelector('#typ')?.textContent || '').trim().length > 0,
        topCurtainBottom: top?.bottom ?? null,
        bottomCurtainTop: bottom?.top ?? null,
        viewportHeight: window.innerHeight,
        documentWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
      }
    })
    if (!visual.authVisible || !visual.formVisible || !visual.submitHandlerBound || !visual.apiAdapterLoaded || !visual.typewriterStarted) throw new Error(`[${viewport.name}] production JavaScript did not initialize the visible login interface: ${JSON.stringify(visual)}`)
    if (visual.topCurtainBottom === null || visual.topCurtainBottom > 1 || visual.bottomCurtainTop === null || visual.bottomCurtainTop < visual.viewportHeight - 1) {
      throw new Error(`[${viewport.name}] transition curtains still cover the page: ${JSON.stringify(visual)}`)
    }
    if (visual.documentWidth > visual.viewportWidth + 1) throw new Error(`[${viewport.name}] horizontal overflow: ${JSON.stringify(visual)}`)
    await page.screenshot({ path: `artifacts/live-production-login-${viewport.name}.png`, fullPage: true })

    // First prove the live Worker accepts a JWT signed with the production
    // secret from this browser origin. Then persist it and test the page boot.
    const directSession = await page.evaluate(async ({ url, token }) => {
      const response = await fetch(url + '/api/auth/me', { headers: { Authorization: 'Bearer ' + token } })
      return { status: response.status, body: await response.json() }
    }, { url: apiURL, token: liveToken })
    if (directSession.status !== 200 || directSession.body?.user?.email !== 'live-smoke@screenwriter-presence.invalid') {
      throw new Error(`[${viewport.name}] production Worker rejected a correctly signed session: ${JSON.stringify(directSession)}`)
    }

    const apiEvents = []
    const browserErrors = []
    page.on('request', request => {
      if (request.url().startsWith(apiURL)) apiEvents.push(`request ${request.method()} ${request.url()}`)
    })
    page.on('requestfailed', request => {
      if (request.url().startsWith(apiURL)) apiEvents.push(`request failed ${request.method()} ${request.url()}: ${request.failure()?.errorText}`)
    })
    page.on('response', response => {
      if (response.url().startsWith(apiURL)) apiEvents.push(`response ${response.status()} ${response.url()}`)
    })
    page.on('pageerror', error => browserErrors.push(error.message))
    await page.evaluate(token => localStorage.setItem('screenwriter-presence-token', token), liveToken)
    const storedTokenLength = await page.evaluate(() => (localStorage.getItem('screenwriter-presence-token') || '').length)
    await page.reload({ waitUntil: 'networkidle', timeout: 45000 })
    await page.waitForTimeout(3000)
    const boot = await page.evaluate(() => ({
      authHidden: document.querySelector('#s-auth').hidden,
      homeVisible: !document.querySelector('#s-home').hidden,
      authError: document.querySelector('#ae').textContent,
      projectCount: document.querySelector('#hc').textContent,
      projectList: document.querySelector('#pg').innerText,
      storedTokenLength: (localStorage.getItem('screenwriter-presence-token') || '').length,
    }))
    await page.screenshot({ path: `artifacts/live-production-after-session-${viewport.name}.png`, fullPage: true })
    if (!boot.homeVisible) throw new Error(`[${viewport.name}] valid session did not enter the workspace; storedTokenLength=${storedTokenLength}; boot=${JSON.stringify(boot)}; API events=${apiEvents.join(' | ')}; JS errors=${browserErrors.join(' | ')}`)
    const projectEvent = apiEvents.find(event => event.startsWith('response 200 ') && event.includes('/api/projects'))
    if (!projectEvent) throw new Error(`[${viewport.name}] workspace opened but project list API did not return 200; API events=${apiEvents.join(' | ')}`)
    await page.locator('#np').waitFor({ state: 'visible', timeout: 15000 })
    const home = await page.evaluate(() => ({
      authHidden: document.querySelector('#s-auth').hidden,
      homeVisible: !document.querySelector('#s-home').hidden,
      projectCount: document.querySelector('#hc').textContent,
      createProjectVisible: !!document.querySelector('#np') && document.querySelector('#np').getBoundingClientRect().width > 0,
      headerHeight: document.querySelector('#s-home .bar h1').getBoundingClientRect().height,
      headerScrollWidth: document.querySelector('#s-home .bar h1').scrollWidth,
      headerClientWidth: document.querySelector('#s-home .bar h1').clientWidth,
      width: document.documentElement.scrollWidth,
      viewport: window.innerWidth,
    }))
    if (!home.authHidden || !home.homeVisible || !home.createProjectVisible) throw new Error(`[${viewport.name}] valid session did not enter the real workspace: ${JSON.stringify(home)}`)
    if (home.width > home.viewport + 1) throw new Error(`[${viewport.name}] authenticated workspace has horizontal overflow: ${JSON.stringify(home)}`)
    if (viewport.width <= 600 && (home.headerHeight > 45 || home.headerScrollWidth > home.headerClientWidth + 1)) {
      throw new Error(`[${viewport.name}] mobile workspace heading wraps or clips: ${JSON.stringify(home)}`)
    }
    await page.screenshot({ path: `artifacts/live-production-workspace-${viewport.name}.png`, fullPage: true })

    // Exercise valid and invalid bearer tokens from the real browser. A CORS
    // failure rejects fetch; a working API returns 200 and 401 respectively.
    const api = await page.evaluate(async ({ url, token }) => {
      const healthResponse = await fetch(url + '/api/health')
      const health = await healthResponse.json()
      const validResponse = await fetch(url + '/api/auth/me', { headers: { Authorization: 'Bearer ' + token } })
      const validSession = await validResponse.json()
      const invalidResponse = await fetch(url + '/api/auth/me', { headers: { Authorization: 'Bearer deliberately-invalid-e2e-token' } })
      const invalidSession = await invalidResponse.json()
      return {
        healthStatus: healthResponse.status, health,
        validStatus: validResponse.status, validSession,
        invalidStatus: invalidResponse.status, invalidSession,
      }
    }, { url: apiURL, token: liveToken })
    if (api.healthStatus !== 200 || api.health?.ok !== true || api.health?.database !== 'connected' ||
        api.health?.users_table !== 'ready' || api.health?.jwt_secret_configured !== true || api.health?.jwt_round_trip !== true) {
      throw new Error(`[${viewport.name}] live API/database/JWT health check failed: ${JSON.stringify(api.health)}`)
    }
    if (api.validStatus !== 200 || api.validSession?.user?.email !== 'live-smoke@screenwriter-presence.invalid') {
      throw new Error(`[${viewport.name}] production JWT could not authenticate: ${JSON.stringify(api.validSession)}`)
    }
    if (api.invalidStatus !== 401 || !api.invalidSession?.error) {
      throw new Error(`[${viewport.name}] invalid token was not rejected cleanly: ${JSON.stringify(api.invalidSession)}`)
    }
    if (errors.length) throw new Error(`[${viewport.name}] JavaScript runtime errors: ${errors.join('; ')}`)
    console.log(`Live production browser passed (${viewport.name}): visible login, curtain animation, authenticated page boot, real /auth/me and /projects, database/JWT health, valid/invalid token checks, CORS, and responsive layout.`)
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
