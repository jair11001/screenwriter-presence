import { randomUUID } from 'node:crypto'
import { neon } from '@neondatabase/serverless'
import { chromium } from 'playwright'

const baseURL = process.env.BASE_URL || 'https://screenwriter-presence.pages.dev'
const apiURL = process.env.API_URL || 'https://screenwriter-presence-api.shanshifilm.workers.dev'
const databaseURL = process.env.DATABASE_URL
if (!databaseURL) throw new Error('DATABASE_URL is required for isolated production end-to-end verification.')

const sql = neon(databaseURL)
const testEmail = `live-e2e-${randomUUID()}@example.invalid`
const testPassword = 'Live-smoke-Password-2026!'
let testUserId = null
let testProjectId = null

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = {}
  if (token) headers.Authorization = 'Bearer ' + token
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const response = await fetch(apiURL + '/api' + path, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(`API ${method} ${path} failed with HTTP ${response.status}: ${payload.error || 'unknown error'}`)
  return { response, payload }
}

const browser = await chromium.launch({ headless: true })

async function verifyLivePage(viewport, createProject) {
  const errors = []
  const apiEvents = []
  const assetEvents = []
  const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height } })
  page.on('pageerror', error => errors.push(error.message))
  page.on('response', response => {
    if (response.url().endsWith('/app.js')) assetEvents.push(`app.js HTTP ${response.status()} ${response.headers()['content-type'] || ''}`)
  })
  page.on('requestfailed', request => {
    if (request.url().endsWith('/app.js')) assetEvents.push(`app.js request failed: ${request.failure()?.errorText}`)
  })
  page.on('request', request => {
    if (request.url().startsWith(apiURL)) apiEvents.push(`request ${request.method()} ${request.url()}`)
  })
  page.on('requestfailed', request => {
    if (request.url().startsWith(apiURL)) apiEvents.push(`request failed ${request.method()} ${request.url()}: ${request.failure()?.errorText}`)
  })
  page.on('response', response => {
    if (response.url().startsWith(apiURL)) apiEvents.push(`response ${response.status()} ${response.url()}`)
  })

  try {
    const appResponsePromise = page.waitForResponse(r => r.url() === new URL('/app.js', baseURL).href, { timeout: 15000 }).catch(() => null)
    const response = await page.goto(baseURL, { waitUntil: 'networkidle', timeout: 45000 })
    if (!response?.ok()) throw new Error(`[${viewport.name}] production page returned HTTP ${response?.status()}`)
    const appResponse = await appResponsePromise
    if (!appResponse) throw new Error(`[${viewport.name}] /app.js was not requested; CSP/asset routing may have blocked the application script`)
    const appContentType = appResponse.headers()['content-type'] || ''
    const appBody = await appResponse.text()
    if (!appResponse.ok() || !/javascript|ecmascript/i.test(appContentType) || !appBody.includes('window.ScreenwriterAPI')) {
      throw new Error(`[${viewport.name}] /app.js is not being served as the application JavaScript: status=${appResponse.status()} content-type=${appContentType} body-start=${appBody.slice(0,80)}`)
    }
    await page.locator('#af').waitFor({ state: 'visible', timeout: 15000 })
    // Prove the login section itself scrolls when its content exceeds the viewport.
    const authScroll = await page.locator('#s-auth').evaluate(el => {
      const probe = document.createElement('div');
      probe.style.cssText = 'height:1200px;grid-column:1/-1;pointer-events:none';
      el.appendChild(probe);
      const max = el.scrollHeight - el.clientHeight;
      el.scrollTop = max;
      const reached = el.scrollTop;
      el.scrollTop = 0;
      probe.remove();
      return { max, reached, overflowY: getComputedStyle(el).overflowY };
    });
    if (authScroll.max > 100 && authScroll.reached < 50) {
      throw new Error(`Login page cannot scroll: ${JSON.stringify(authScroll)}`);
    }
    await page.waitForTimeout(2800)

    const visual = await page.evaluate(() => {
      const top = document.querySelector('.lb.t')?.getBoundingClientRect()
      const bottom = document.querySelector('.lb.b')?.getBoundingClientRect()
      return {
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
        overflowing: [...document.querySelectorAll('body *')].map(el => {
          const r = el.getBoundingClientRect()
          return { tag: el.tagName, id: el.id, className: String(el.className || '').slice(0,80), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), display: getComputedStyle(el).display }
        }).filter(x => x.display !== 'none' && (x.right > window.innerWidth + 1 || x.left < -1)).slice(0,12),
      }
    })
    await page.screenshot({ path: `artifacts/live-production-login-${viewport.name}.png`, fullPage: true })
    if (!visual.authVisible || !visual.formVisible || !visual.submitHandlerBound || !visual.apiAdapterLoaded || !visual.typewriterStarted) {
      throw new Error(`[${viewport.name}] production JavaScript did not initialize the visible login interface: ${JSON.stringify(visual)}; CSP=${response.headers()['content-security-policy'] || 'none'}; console=${errors.join(' | ')}`)
    }
    if (visual.topCurtainBottom === null || visual.topCurtainBottom > 1 || visual.bottomCurtainTop === null || visual.bottomCurtainTop < visual.viewportHeight - 1) {
      throw new Error(`[${viewport.name}] transition curtains still cover the page: ${JSON.stringify(visual)}`)
    }
    if (visual.documentWidth > visual.viewportWidth + 1) throw new Error(`[${viewport.name}] login page has horizontal overflow: ${JSON.stringify(visual)}`)

    // Create the temporary account through the actual registration UI on desktop.
    if (createProject) {
      await page.locator('#tabs button[data-m="register"]').click()
      const registerResponsePromise = page.waitForResponse(r => r.url() === apiURL + '/api/auth/register' && r.request().method() === 'POST', { timeout: 20000 })
      const registerSessionPromise = page.waitForResponse(r => r.url() === apiURL + '/api/auth/me' && r.request().method() === 'GET', { timeout: 20000 })
      const registerProjectsPromise = page.waitForResponse(r => r.url() === apiURL + '/api/projects' && r.request().method() === 'GET', { timeout: 20000 })
      await page.locator('#em').fill(testEmail)
      await page.locator('#pw').fill(testPassword)
      await page.locator('#ab').click()
      const registerResponse = await registerResponsePromise
      const registered = await registerResponse.json()
      testUserId = registered.user?.id
      if (registerResponse.status() !== 201 || !testUserId) throw new Error('Real registration UI did not create the temporary test account.')
      await page.locator('#s-home:not([hidden])').waitFor({ timeout: 25000 })
      if (!(await registerSessionPromise).ok() || !(await registerProjectsPromise).ok()) {
        throw new Error(`[${viewport.name}] registration did not establish a working session: ${apiEvents.join(' | ')}`)
      }
      await page.locator('#lo').click()
      await page.locator('#s-auth:not([hidden])').waitFor({ timeout: 15000 })
      await page.locator('#tabs button[data-m="login"]').click()
    }

    // Reject a wrong password visibly, then authenticate with the real account.
    await page.locator('#em').fill(testEmail)
    await page.locator('#pw').fill('deliberately-wrong-password')
    const rejectedLoginPromise = page.waitForResponse(r => r.url() === apiURL + '/api/auth/login' && r.request().method() === 'POST', { timeout: 20000 })
    await page.locator('#ab').click()
    const rejectedLogin = await rejectedLoginPromise
    await page.waitForFunction(() => document.querySelector('#ae')?.textContent.includes('邮箱或密码不正确'))
    if (rejectedLogin.status() !== 401) throw new Error(`[${viewport.name}] invalid credentials were not rejected with 401`)

    const loginResponsePromise = page.waitForResponse(r => r.url() === apiURL + '/api/auth/login' && r.request().method() === 'POST', { timeout: 20000 })
    const sessionResponsePromise = page.waitForResponse(r => r.url() === apiURL + '/api/auth/me' && r.request().method() === 'GET', { timeout: 20000 })
    const projectsResponsePromise = page.waitForResponse(r => r.url() === apiURL + '/api/projects' && r.request().method() === 'GET', { timeout: 20000 })
    await page.locator('#pw').fill(testPassword)
    await page.locator('#ab').click()
    await page.locator('#s-home:not([hidden])').waitFor({ timeout: 25000 })
    const loginResponse = await loginResponsePromise
    const sessionResponse = await sessionResponsePromise
    const projectsResponse = await projectsResponsePromise
    if (!loginResponse.ok() || !sessionResponse.ok() || !projectsResponse.ok()) {
      throw new Error(`[${viewport.name}] real login/session/project requests failed: ${apiEvents.join(' | ')}`)
    }
    await page.locator('#np').waitFor({ state: 'visible', timeout: 15000 })
    const homeScroll = await page.locator('#s-home .hm').evaluate(el => {
      const probe = document.createElement('div');
      probe.style.cssText = 'height:1200px;flex:none;pointer-events:none';
      el.appendChild(probe);
      const max = el.scrollHeight - el.clientHeight;
      el.scrollTop = max;
      const reached = el.scrollTop;
      el.scrollTop = 0;
      probe.remove();
      return { max, reached, client: el.clientHeight, overflowY: getComputedStyle(el).overflowY };
    });
    if (homeScroll.max > 100 && homeScroll.reached < 50) {
      throw new Error(`Project list cannot scroll: ${JSON.stringify(homeScroll)}`);
    }
    const storedToken = await page.evaluate(() => localStorage.getItem('screenwriter-presence-token') || '')
    if (storedToken.length < 80) throw new Error(`[${viewport.name}] login did not persist a bearer token`)
    await page.screenshot({ path: `artifacts/live-production-workspace-${viewport.name}.png`, fullPage: true })

    // Verify a refresh restores the actual account session and reloads real projects.
    const reloadSessionPromise = page.waitForResponse(r => r.url() === apiURL + '/api/auth/me' && r.request().method() === 'GET', { timeout: 20000 })
    const reloadProjectsPromise = page.waitForResponse(r => r.url() === apiURL + '/api/projects' && r.request().method() === 'GET', { timeout: 20000 })
    await page.reload({ waitUntil: 'networkidle', timeout: 45000 })
    await page.locator('#s-home:not([hidden])').waitFor({ timeout: 20000 })
    if (!(await reloadSessionPromise).ok() || !(await reloadProjectsPromise).ok()) {
      throw new Error(`[${viewport.name}] session did not survive reload: ${apiEvents.join(' | ')}`)
    }

    if (createProject) {
      // Create a real project through the visible UI and verify its material list.
      await page.locator('#hn').click()
      await page.locator('#nt').fill('线上端到端验收项目')
      const createProjectPromise = page.waitForResponse(r => r.url() === apiURL + '/api/projects' && r.request().method() === 'POST', { timeout: 20000 })
      const materialsPromise = page.waitForResponse(r => r.url().startsWith(apiURL + '/api/projects/') && r.url().endsWith('/materials') && r.request().method() === 'GET', { timeout: 20000 })
      await page.locator('#nc').click()
      const createProjectResponse = await createProjectPromise
      if (!createProjectResponse.ok()) throw new Error(`[${viewport.name}] project creation failed: HTTP ${createProjectResponse.status()}`)
      const created = await createProjectResponse.json()
      testProjectId = created.project.id
      await page.locator('#s-edit:not([hidden])').waitFor({ timeout: 20000 })
      const materialsResponse = await materialsPromise
      if (!materialsResponse.ok()) throw new Error(`[${viewport.name}] project materials failed: HTTP ${materialsResponse.status()}`)
      const materials = (await materialsResponse.json()).materials
      if (!materials.length) throw new Error('Newly created project has no starter materials.')
      await page.locator('#pa [contenteditable="true"]').first().waitFor({ state: 'visible', timeout: 15000 })
      // Force a long editor document so this test checks an actual scroll range.
      const editorScroll = await page.locator('#sc').evaluate(el => {
        const paper = el.querySelector('#pa');
        const probe = document.createElement('div');
        probe.style.cssText = 'height:2200px;pointer-events:none';
        paper.appendChild(probe);
        const max = el.scrollHeight - el.clientHeight;
        el.scrollTop = max;
        const reached = el.scrollTop;
        el.scrollTop = 0;
        probe.remove();
        return { max, reached, client: el.clientHeight, overflowY: getComputedStyle(el).overflowY };
      });
      if (editorScroll.max > 100 && editorScroll.reached < 50) {
        throw new Error(`Editor cannot scroll through a long document: ${JSON.stringify(editorScroll)}`);
      }

      // Long-script scrolling regression: the editor must have a real scroll range,
      // and the same inner scroll container must be able to return to page one.
      const scrollCheck = await page.locator('#sc').evaluate(el => {
        const before = { client: el.clientHeight, scroll: el.scrollHeight };
        el.scrollTop = el.scrollHeight;
        const bottom = el.scrollTop;
        el.scrollTop = 0;
        return { ...before, bottom, top: el.scrollTop };
      });
      if (scrollCheck.scroll > scrollCheck.client + 100 && scrollCheck.bottom < 50) {
        throw new Error(`Editor scroll container cannot reach later pages: ${JSON.stringify(scrollCheck)}`);
      }

      // Exercise real database autosave through the editor, then create a revision.
      const material = materials[0]
      const editor = page.locator('#pa [contenteditable="true"]').first()
      const savePromise = page.waitForResponse(r => r.url() === apiURL + '/api/materials/' + material.id && r.request().method() === 'PATCH', { timeout: 20000 })
      await editor.fill('线上真实数据库自动保存验收')
      const saveResponse = await savePromise
      if (!saveResponse.ok()) throw new Error(`[${viewport.name}] real material autosave failed: HTTP ${saveResponse.status()}`)

      const token = await page.evaluate(() => localStorage.getItem('screenwriter-presence-token'))
      const afterSave = await api(`/projects/${testProjectId}/materials`, { token })
      const savedMaterial = afterSave.payload.materials.find(m => m.id === material.id)
      if (!savedMaterial?.plain_text?.includes('线上真实数据库自动保存验收')) {
        throw new Error('Material content did not persist in the production database.')
      }

      const revisionPromise = page.waitForResponse(r => r.url() === apiURL + '/api/materials/' + material.id + '/revisions' && r.request().method() === 'POST', { timeout: 20000 })
      await page.locator('#sv').click()
      const revisionResponse = await revisionPromise
      if (!revisionResponse.ok()) throw new Error(`[${viewport.name}] real version creation failed: HTTP ${revisionResponse.status()}`)
      const revision = (await revisionResponse.json()).revision

      // Modify once more, then restore the saved revision using the server's optimistic-lock token.
      const currentContent = structuredClone(savedMaterial.content_json)
      currentContent.f[0] = '恢复前的临时内容'
      const changed = await api('/materials/' + material.id, {
        method: 'PATCH', token,
        body: { contentJson: currentContent, plainText: '恢复前的临时内容', expectedUpdatedAt: savedMaterial.updated_at },
      })
      await api('/revisions/' + revision.id + '/restore', {
        method: 'POST', token,
        body: { expectedUpdatedAt: changed.payload.material.updated_at },
      })
      const restored = await api(`/projects/${testProjectId}/materials`, { token })
      const restoredMaterial = restored.payload.materials.find(m => m.id === material.id)
      if (!restoredMaterial?.plain_text?.includes('线上真实数据库自动保存验收')) {
        throw new Error('Production version restore did not recover the saved material content.')
      }
      await page.screenshot({ path: `artifacts/live-production-editor-${viewport.name}.png`, fullPage: true })
    }

    const home = await page.evaluate(() => ({
      authHidden: document.querySelector('#s-auth').hidden,
      homeVisible: !document.querySelector('#s-home').hidden,
      editVisible: !document.querySelector('#s-edit').hidden,
      projectCount: document.querySelector('#hc').textContent,
      createProjectVisible: !!document.querySelector('#np') && document.querySelector('#np').getBoundingClientRect().width > 0,
      headerHeight: document.querySelector('#s-home .bar h1').getBoundingClientRect().height,
      lastTitleHeight: document.querySelector('#s-home .last h2')?.getBoundingClientRect().height ?? 0,
      headerScrollWidth: document.querySelector('#s-home .bar h1').scrollWidth,
      headerClientWidth: document.querySelector('#s-home .bar h1').clientWidth,
      width: document.documentElement.scrollWidth,
      viewport: window.innerWidth,
    }))
    if (createProject) {
      if (!home.editVisible) throw new Error(`[${viewport.name}] created project did not open the editor`)
    } else {
      if (!home.authHidden || !home.homeVisible || !home.createProjectVisible) throw new Error(`[${viewport.name}] authenticated workspace is not usable: ${JSON.stringify(home)}`)
    }
    if (home.width > home.viewport + 1) throw new Error(`[${viewport.name}] authenticated workspace has horizontal overflow: ${JSON.stringify(home)}`)
    if (viewport.width <= 600 && (home.headerHeight > 45 || home.headerScrollWidth > home.headerClientWidth + 1)) {
      throw new Error(`[${viewport.name}] mobile workspace heading wraps or clips: ${JSON.stringify(home)}`)
    }
    if (viewport.width <= 600 && home.lastTitleHeight > 42) {
      throw new Error(`[${viewport.name}] mobile latest-project title wraps excessively: ${JSON.stringify(home)}`)
    }
    if (errors.length) throw new Error(`[${viewport.name}] JavaScript/CSP errors: ${errors.join('; ')}`)
    console.log(`Live production E2E passed (${viewport.name}): CSP-safe JavaScript, real account login, session restore, project/material loading, responsive layout${createProject ? ', project creation, database autosave, version creation and restore' : ''}.`)
  } finally {
    await page.close()
  }
}

try {
  await verifyLivePage({ width: 1440, height: 960, name: 'desktop' }, true)
  await verifyLivePage({ width: 390, height: 844, name: 'mobile' }, false)

  const health = await api('/health')
  if (health.payload?.ok !== true || health.payload?.database !== 'connected' ||
      health.payload?.users_table !== 'ready' || health.payload?.jwt_secret_configured !== true ||
      health.payload?.jwt_round_trip !== true) {
    throw new Error('Production API/database/JWT health check failed.')
  }
} finally {
  try {
    if (testUserId) await sql`delete from users where id = ${testUserId}`
  } finally {
    await browser.close()
  }
}
