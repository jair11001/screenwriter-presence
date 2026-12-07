import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { readFile } from 'node:fs/promises'
import { PROJECT_MATERIAL_TEMPLATES } from '../shared/project-material-templates.ts'
import { chromium } from 'playwright'

const projectMaterialTemplates = PROJECT_MATERIAL_TEMPLATES.projectTypes
assert.equal(PROJECT_MATERIAL_TEMPLATES.version, 1, 'browser coverage must consume the canonical template registry')
const projectTemplateCases = Object.entries(projectMaterialTemplates).flatMap(([projectType, titles]) =>
  titles.map(template => ({ projectType, title: template.name, renderer: template.renderer })))
assert.ok(projectTemplateCases.length >= 100, 'browser QA must cover the complete project template catalogue')

const baseURL = 'http://127.0.0.1:8787'
const QA_ACCOUNT = Object.freeze({
  email: 'qa@screenwriter-presence.test',
  password: 'qa-only-fixture-password',
})
const qaState = {
  projects: [],
  materialCreates: [],
  materialWrites: [],
  workbench: { production: {}, pitch: {} },
  workbenchHistory: {},
  workbenchWrites: [],
  requests: [],
  responses: [],
}
const server = spawn('npx', ['wrangler', 'pages', 'dev', 'dist', '--ip', '127.0.0.1', '--port', '8787'], {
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
  browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 })

  // This identity exists only inside the isolated browser fixture. It is not a
  // production user and never touches the production database or email service.
  await context.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    if (!path.startsWith('/api/')) return route.continue()
    const method = request.method()
    qaState.requests.push(method + ' ' + path)
    const origin = request.headers().origin || '*'
    const corsHeaders = {
      'access-control-allow-origin': origin,
      'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'access-control-allow-headers': 'authorization, content-type',
      'access-control-max-age': '600',
      'vary': 'Origin',
    }
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: corsHeaders })
    const body = request.postDataJSON?.() ?? {}
    const json = (payload, status = 200) => {
      qaState.responses.push({ method, path, status })
      return route.fulfill({
        status,
        contentType: 'application/json; charset=utf-8',
        headers: corsHeaders,
        body: JSON.stringify(payload),
      })
    }
    const user = { id: 'qa-user', email: QA_ACCOUNT.email, role: 'user', status: 'active', project_limit: 3, referralCode: 'QA1234567890', referralRewardCount: 0 }

    if (path === '/api/auth/login' && method === 'POST') {
      if (body.email !== QA_ACCOUNT.email || body.password !== QA_ACCOUNT.password) {
        return json({ error: '邮箱或密码不正确' }, 401)
      }
      return json({ user, token: 'qa-session-token' })
    }
    if (path === '/api/auth/me' && method === 'GET') {
      return request.headers()['authorization'] === 'Bearer qa-session-token'
        ? json({ user })
        : json({ error: '需要登录' }, 401)
    }
    if (path === '/api/presence/heartbeat' && method === 'POST') return json({ ok: true })
    if (path === '/api/projects' && method === 'GET') return json({ projects: qaState.projects })
    if (path === '/api/projects/qa-project' && method === 'PATCH') {
      qaState.projects[0].title = body.title
      qaState.projects[0].updated_at = new Date().toISOString()
      return json({ project: qaState.projects[0] })
    }
    if (path === '/api/projects' && method === 'POST') {
      const project = {
        id: 'qa-project',
        title: body.title,
        project_type: body.projectType,
        status: '创作中',
        target_words: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }
      qaState.projects = [project]
      return json({ project }, 201)
    }
    if (path === '/api/projects/qa-project/materials' && method === 'GET') {
      const projectType = qaState.projects[0]?.project_type
      const templates = projectMaterialTemplates[projectType] || projectMaterialTemplates['电影']
      return json({ materials: [], templates })
    }
    if (path === '/api/projects/qa-storyboard-project/materials' && method === 'GET') {
      return json({ materials: [], templates: [] })
    }
    if (path === '/api/projects/qa-project/materials' && method === 'POST') {
      qaState.materialCreates.push({ body, method })
      const material = {
        id: body.materialType === '分镜头创作' ? 'qa-material-storyboard' : 'qa-material-script',
        material_type: body.materialType,
        title: body.title,
        content_json: body.contentJson || {},
        plain_text: body.plainText || '',
        target_min_words: null,
        target_max_words: null,
        status: '进行中',
        updated_at: new Date().toISOString(),
      }
      return json({ material }, 201)
    }
    if (path === '/api/materials/qa-material-script' && method === 'GET') {
      const created = qaState.materialCreates.at(-1)?.body || {}
      return json({ material: {
        id: 'qa-material-script',
        material_type: created.materialType || '文学剧本',
        title: created.title || '文学剧本',
        content_json: created.contentJson || {},
        plain_text: created.plainText || '',
        target_min_words: null,
        target_max_words: null,
        status: '进行中',
        updated_at: new Date().toISOString(),
      } })
    }
    if (path === '/api/materials/qa-material-script' && method === 'PATCH') {
      qaState.materialWrites.push(body)
      return json({ material: { id: 'qa-material-script', updated_at: new Date().toISOString() } })
    }
    if (path === '/api/materials/qa-material-storyboard' && method === 'PATCH') {
      return json({ material: { id: 'qa-material-storyboard', updated_at: new Date().toISOString() } })
    }
    if (/^\/api\/materials\/[^/]+\/revisions$/.test(path)) {
      if (method === 'POST') return json({ revision: {
        id: 'qa-revision-' + qaState.materialCreates.length,
        revision_number: 1,
        version_label: body.label || 'QA 历史版本',
        change_note: body.changeNote || '',
        created_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 30 * 86400000).toISOString(),
        plain_text: qaState.materialCreates.at(-1)?.body?.plainText || '',
      } }, 201)
      if (method === 'GET') return json({ revisions: [], historyLimit: 2, retentionDays: 30 })
    }
    if (/^\/api\/workbench-tools\/(production|pitch)\/history$/.test(path)) {
      const key = path.split('/')[3]
      if (method === 'GET') return json({ revision: qaState.workbenchHistory[key] || null, historyLimit: 1, retentionDays: 30 })
      if (method === 'POST') {
        if (!qaState.workbench[key]) return json({ error: '当前没有可保存的工作区内容' }, 404)
        qaState.workbenchHistory[key] = { created_at: new Date().toISOString() }
        return json({ revision: qaState.workbenchHistory[key], historyLimit: 1, retentionDays: 30 }, 201)
      }
    }
    if (path.startsWith('/api/workbench-tools/')) {
      const key = path.split('/').at(-1)
      if (method === 'GET') return json({ payload: qaState.workbench[key] || {} })
      if (method === 'PUT') {
        qaState.workbench[key] = body.payload
        qaState.workbenchWrites.push({ key, payload: body.payload })
        return json({ payload: body.payload, updatedAt: new Date().toISOString() })
      }
    }
    return json({ error: 'Unhandled isolated QA API route: ' + method + ' ' + path }, 500)
  })

  const mobileEntryPage = await context.newPage()
  await mobileEntryPage.setViewportSize({ width: 390, height: 844 })
  await mobileEntryPage.goto(baseURL, { waitUntil: 'networkidle' })
   await mobileEntryPage.waitForSelector('#site-intro', { timeout: 15_000 })
   await mobileEntryPage.locator('#site-intro').click({ position: { x: 24, y: 24 } })
  await mobileEntryPage.waitForSelector('#s-auth:not([hidden])', { timeout: 15_000 })
  await mobileEntryPage.waitForFunction(() => document.body.classList.contains('paper-silk-active') &&
    document.querySelector('#paper-light-background')?.dataset.renderer === 'webgl', undefined, { timeout: 10_000 })
  const mobileSilk = await mobileEntryPage.locator('#paper-light-background').evaluate(canvas => ({
    visible: !canvas.hidden,
    width: canvas.width,
    height: canvas.height,
    viewportWidth: document.documentElement.clientWidth,
    viewportHeight: document.documentElement.clientHeight
  }))
  assert.equal(mobileSilk.visible, true, 'mobile login must use the same native WebGL background')
  assert.ok(mobileSilk.width >= mobileSilk.viewportWidth && mobileSilk.height >= mobileSilk.viewportHeight,
    'mobile WebGL backing buffer must cover the viewport')
  assert.equal(await mobileEntryPage.locator('#login-auth-panel').isVisible(), true,
    'mobile login card must be immediately available')
  assert.equal(await mobileEntryPage.locator('.login-scene-left').isVisible(), false,
    'mobile login must hide the desktop screenplay column')
  assert.equal(await mobileEntryPage.locator('.login-brand').isVisible(), true,
    'mobile login must retain the brand container around the login card')
  assert.equal(await mobileEntryPage.locator('.login-brand-copy h1').textContent(), '编剧在场', 'mobile login must show the single brand identity above the card');
  assert.equal(await mobileEntryPage.locator('.login-brand-copy').isVisible(), true, 'mobile login must display the same brand block above the card');
  assert.equal(await mobileEntryPage.locator('.login-brand-copy p').innerText(), '剧本·分镜·创投·制片\n专业创作平台', 'mobile login must retain the two-line platform description');
  assert.equal(await mobileEntryPage.locator('.login-mobile-brand').count(), 0, 'mobile login must not duplicate the brand inside the card');
  const mobileBrandLine = await mobileEntryPage.locator('.login-brand-copy .login-brand-line').evaluate(node => ({display:getComputedStyle(node).display,title:getComputedStyle(node.querySelector('h1')).fontSize,tagline:getComputedStyle(node.querySelector('p')).fontSize}));
  assert.equal(mobileBrandLine.display, 'flex', 'mobile brand and platform promise must sit on one horizontal line');
  assert.ok(parseFloat(mobileBrandLine.tagline) < parseFloat(mobileBrandLine.title), 'mobile platform promise must be smaller than the brand name');
  assert.equal(await mobileEntryPage.locator('#typ > p').count(), 0,
    'mobile login must not create screenplay text or run the typing effect')
  assert.equal(await mobileEntryPage.locator('#fg').count(), 0,
    'forgot-password entry point must not exist on mobile or desktop')
  const mobileLoginLayout = await mobileEntryPage.evaluate(() => {
    const auth = document.querySelector('#login-auth-panel').getBoundingClientRect()
    const card = document.querySelector('#login-auth-panel .card').getBoundingClientRect()
    const brand = document.querySelector('.login-brand-copy').getBoundingClientRect()
    return { authTop: auth.top, authBottom: auth.bottom, cardTop: card.top, cardBottom: card.bottom, brandLeft:brand.left, brandRight:brand.right, cardLeft:card.left, cardRight:card.right }
  })
  assert.ok(mobileLoginLayout.cardTop >= mobileLoginLayout.authTop - 1 &&
    mobileLoginLayout.cardBottom <= mobileLoginLayout.authBottom + 1,
    'mobile login card must fit and center inside its own viewport region')
  assert.ok(Math.abs(mobileLoginLayout.brandLeft-mobileLoginLayout.cardLeft)<2 && Math.abs(mobileLoginLayout.brandRight-mobileLoginLayout.cardRight)<2,
    'mobile brand block and login card must share the same width and horizontal alignment')
  assert.equal(await mobileEntryPage.locator('#em').isVisible(), true, 'mobile login email field must be immediately available')
  assert.equal(await mobileEntryPage.locator('.login-credit').getAttribute('href'), 'https://jszc2023.pages.dev/#hero',
    'mobile login must retain the linked production credit')
  const termsPage = await context.newPage()
  await termsPage.goto(baseURL + '/legal/terms.html', { waitUntil: 'domcontentloaded' })
  assert.equal(await termsPage.locator('h1').textContent(), '编剧在场用户服务协议', 'published terms page must load as a real document')
  assert.ok((await termsPage.locator('body').innerText()).includes('运营主体：编剧在场'), 'terms page must identify the operator')
  await termsPage.goto(baseURL + '/legal/privacy.html', { waitUntil: 'domcontentloaded' })
  assert.equal(await termsPage.locator('h1').textContent(), '编剧在场隐私政策', 'published privacy page must load as a real document')
  assert.ok((await termsPage.locator('body').innerText()).includes('运营主体：编剧在场'), 'privacy page must identify the operator')
  await termsPage.close()

  await mobileEntryPage.close()

  const page = await context.newPage()
  const pageErrors = []
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') pageErrors.push('console: ' + message.text()) })
  page.on('requestfailed', request => {
    const failure = request.failure()?.errorText || 'unknown'
    if (failure === 'net::ERR_ABORTED' && request.url().startsWith('https://fonts.gstatic.com/')) return
    pageErrors.push('requestfailed: ' + request.method() + ' ' + request.url() + ' :: ' + failure)
  })

  await page.goto(baseURL, { waitUntil: 'networkidle' })
   await page.waitForSelector('#site-intro', { timeout: 15_000 })
   await page.locator('#site-intro').click({ position: { x: 24, y: 24 } })
  await page.waitForSelector('#s-auth:not([hidden])', { timeout: 15_000 })
  const loginPaperSurface = await page.evaluate(() => {
    const auth = document.querySelector('#s-auth')
    const panel = document.querySelector('.login-scene-panel')
    auth.hidden = true
    void auth.offsetHeight
    auth.hidden = false
    const animation = panel.getAnimations().find(item => item.animationName === 'loginPaperReveal')
    const frame = animation?.effect.getKeyframes()?.[0] || {}
    const paper = getComputedStyle(panel)
    const fibers = getComputedStyle(panel, '::before')
    const grain = getComputedStyle(panel, '::after')
    return {
      animationName: paper.animationName,
      animationDuration: paper.animationDuration,
      fromOpacity: frame.opacity,
      fromFilter: frame.filter,
      fromTransform: frame.transform,
      paperBackground: paper.backgroundImage,
      fiberOpacity: fibers.opacity,
      fiberBlend: fibers.mixBlendMode,
      fiberTexture: fibers.backgroundImage,
      grainOpacity: grain.opacity,
      grainTexture: grain.backgroundImage
    }
  })
  assert.ok(loginPaperSurface.animationName.includes('loginPaperReveal'), 'A4 screenplay paper must use its own entrance reveal')
  assert.equal(loginPaperSurface.animationDuration, '1.9s', 'A4 paper must reveal gradually through a long, restrained focus transition')
  assert.equal(String(loginPaperSurface.fromOpacity), '0', 'A4 paper must begin fully concealed rather than already sitting on screen')
  assert.match(loginPaperSurface.fromFilter, /blur/, 'A4 paper must emerge from a soft optical blur')
  assert.match(loginPaperSurface.fromTransform, /scale/, 'A4 paper must move through a subtle optical focus rather than a sudden positional entrance')
  assert.match(loginPaperSurface.fiberTexture, /linear-gradient/, 'paper must use an even, restrained surface wash rather than blotchy patches')
  assert.doesNotMatch(loginPaperSurface.fiberTexture, /repeating-linear-gradient/, 'paper must not show regular directional striping')
  assert.equal(loginPaperSurface.fiberBlend, 'multiply', 'paper fibers must sit in the matte paper surface rather than appear glossy')
  assert.match(loginPaperSurface.grainTexture, /baseFrequency=%27\.78%27/, 'paper grain must use dense, fine-grain pulp noise')
  assert.doesNotMatch(loginPaperSurface.grainTexture, /baseFrequency=%27\.035/, 'paper must not use coarse, blotchy pulp noise')
  assert.ok(Number(loginPaperSurface.fiberOpacity) <= 0.21 && Number(loginPaperSurface.grainOpacity) >= 0.1 && Number(loginPaperSurface.grainOpacity) <= 0.13,
    'paper texture must remain subtle, dry and finely grained rather than mottled')
  await page.waitForFunction(() => document.body.classList.contains('paper-silk-active') &&
    document.querySelector('#paper-light-background')?.dataset.renderer === 'webgl', undefined, { timeout: 10_000 })
  const paperSilkSurface = await page.evaluate(() => {
    const canvas = document.querySelector('#paper-light-background')
    const auth = document.querySelector('#s-auth')
    const style = getComputedStyle(canvas)
    return {
      active: document.body.classList.contains('paper-silk-active'),
      visible: !canvas.hidden && style.display !== 'none',
      renderer: canvas.dataset.renderer,
      position: style.position,
      zIndex: style.zIndex,
      width: canvas.width,
      height: canvas.height,
      viewportWidth: document.documentElement.clientWidth,
      viewportHeight: document.documentElement.clientHeight,
      pixelRatio: Number(canvas.dataset.pixelRatio),
      bodyBackground: getComputedStyle(document.body).backgroundColor,
      authBackground: getComputedStyle(auth).backgroundColor
    }
  })
  assert.equal(paperSilkSurface.active, true, 'the login page must activate the shared paper silk surface')
  assert.equal(paperSilkSurface.visible, true, 'the native WebGL background must be visible on the login page')
  assert.equal(paperSilkSurface.renderer, 'webgl', 'the background must render through a real WebGL context')
  assert.equal(paperSilkSurface.position, 'fixed', 'the background canvas must remain fixed to the viewport')
  assert.equal(paperSilkSurface.zIndex, '-1', 'the background must remain behind all interactive page content')
  assert.ok(paperSilkSurface.width >= paperSilkSurface.viewportWidth && paperSilkSurface.height >= paperSilkSurface.viewportHeight,
    'the WebGL drawing buffer must cover the full viewport')
  assert.ok(paperSilkSurface.pixelRatio > 0 && paperSilkSurface.pixelRatio <= 2, 'high-DPI rendering must be capped at two device pixels per CSS pixel')
  assert.equal(paperSilkSurface.bodyBackground, 'rgb(236, 238, 243)', 'the WebGL base must be the requested cold paper white')
  assert.equal(paperSilkSurface.authBackground, 'rgba(0, 0, 0, 0)', 'the login shell must not cover the WebGL layer with a second opaque background')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForFunction(() => document.querySelector('#paper-light-background')?.dataset.motion === 'reduced')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.waitForFunction(() => document.querySelector('#paper-light-background')?.dataset.motion === 'animated')
  assert.equal(await page.locator("#skin-switch").isVisible(), false, "skin switch must not appear on the login page")
  await page.waitForFunction(() => window.LOGIN_SCRIPT_LIBRARY_READY === true, undefined,  { timeout: 10_000 })
  assert.equal(await page.evaluate(() => CLASSIC_SCENES.length), 20, 'login must load all twenty screenplay samples from the unified 剧本库.json')
  await page.waitForFunction(() => {
    const poster = document.querySelector('#login-film-poster')
    return poster && !poster.hidden && poster.complete && poster.naturalWidth > 0
  }, undefined,  { timeout: 10_000 })
  await page.waitForFunction(() => {
    const poster = document.querySelector('#login-film-poster')
    const typed = document.querySelector('#typ .login-screenplay-action')
    return poster && !poster.hidden && poster.getAnimations().some(animation => animation.animationName === 'loginPosterReveal') && typed && typed.textContent.length > 0
  }, undefined,  { timeout: 10_000 })
  await page.waitForFunction(() => document.querySelector('#typ .login-typing-caret'), undefined,  { timeout: 5_000 })
  const loginHeaderAndCaret = await page.evaluate(() => {
    const header = getComputedStyle(document.querySelector('.login-scene-meta'))
    const caret = getComputedStyle(document.querySelector('.login-typing-caret'))
    const title = getComputedStyle(document.querySelector('#login-film-title'))
    const poster = getComputedStyle(document.querySelector('#login-film-poster'))
    return { headerWeight: header.fontWeight, headerColor: header.color, titleWeight: title.fontWeight, caretBackground: caret.backgroundColor, caretWidth: caret.width, caretAnimation: caret.animationDuration, posterAnimation: poster.animationDuration, posterTiming: poster.animationTimingFunction }
  })
  assert.equal(loginHeaderAndCaret.headerWeight, '700', 'login screenplay header must be bold')
  assert.equal(loginHeaderAndCaret.titleWeight, '700', 'login screenplay title must be bold')
  assert.equal(loginHeaderAndCaret.headerColor, 'rgb(33, 29, 22)', 'login screenplay header must use a deep ink color')
  assert.equal(loginHeaderAndCaret.caretBackground, 'rgb(211, 32, 39)', 'typing caret must be a solid, crisp Chinese-red block')
  assert.equal(loginHeaderAndCaret.caretWidth, '3.5px', 'typing caret must be visibly thicker than a hairline')
  assert.equal(loginHeaderAndCaret.caretAnimation, '1.5s', 'typing caret must blink at a slower pace')
  assert.equal(loginHeaderAndCaret.posterAnimation, '5.6s', 'poster reveal must use a longer, continuous fade')
  assert.equal(loginHeaderAndCaret.posterTiming, 'linear', 'poster reveal must avoid stepped easing')
  const typingRhythm = await page.evaluate(async () => {
    const root = document.querySelector('#typ')
    const baselineLength = root.textContent.length
    const samples = [performance.now()]
    const observer = new MutationObserver(() => {
      const addedLength = Math.max(0, root.textContent.length - baselineLength)
      while (samples.length <= addedLength) samples.push(performance.now())
    })
    observer.observe(root, { childList: true, characterData: true, subtree: true })
    await new Promise((resolve, reject) => {
      const started = performance.now()
      const check = () => {
        if (root.textContent.length - baselineLength >= 18) resolve()
        else if (performance.now() - started > 12_000) reject(new Error('typing rhythm sample timed out'))
        else requestAnimationFrame(check)
      }
      check()
    })
    observer.disconnect()
    const intervals = samples.slice(1).map((time, index) => time - samples[index])
    return { average: intervals.reduce((sum, value) => sum + value, 0) / intervals.length, longest: Math.max(...intervals) }
  })
  assert.ok(typingRhythm.average >= 60, 'screenplay typing must be slower than the previous rapid cadence')
  assert.ok(typingRhythm.longest >= 150, 'screenplay typing must include human-like breathing pauses')
  await page.waitForFunction(() => {
    const poster = document.querySelector('#login-film-poster')
    return poster && poster.getAnimations().every(animation => animation.playState !== 'running')
  }, undefined,  { timeout: 5_000 })
   const loginPoster = await page.locator('#login-film-poster').evaluate(node => {
     const style = getComputedStyle(node)
     const rect = node.getBoundingClientRect()
     return {
       src: new URL(node.currentSrc).pathname,
       animationDuration: style.animationDuration,
       display: style.display,
       visibility: style.visibility,
       opacity: Number(style.opacity),
       width: rect.width,
       height: rect.height,
       panelHeight: node.parentElement.getBoundingClientRect().height,
       mask: style.maskImage || style.webkitMaskImage
     }
   })
   assert.ok(loginPoster.src.startsWith('/fengmian/'), 'login must load a real WebP poster from the fengmian asset directory')
   assert.notEqual(loginPoster.display, 'none', 'desktop login poster must not be hidden by CSS')
   assert.equal(loginPoster.visibility, 'visible', 'desktop login poster must remain visible')
    assert.equal(loginPoster.animationDuration, '5.6s', 'poster must develop through a longer, continuous fade')
   assert.ok(loginPoster.opacity >= 0.41 && loginPoster.opacity <= 0.43, 'desktop login poster must retain a subdued, aged-film print density')
   assert.ok(loginPoster.width > 100 && loginPoster.height >= loginPoster.panelHeight * 0.95, 'desktop login poster must cover the A4 page so the full poster composition can fade downward')
   assert.match(loginPoster.mask, /gradient/i, 'login poster must fade smoothly into the A4 paper')
   assert.match(loginPoster.mask, /85%/, 'login poster must remain subtly visible through roughly 85% of the A4 sheet')
  assert.deepEqual(await page.evaluate(() => [...new Set(CLASSIC_SCENES.map(scene => scene.title))]), ['《阳光灿烂的日子》','《牯岭街少年杀人事件》','《悲情城市》','《霸王别姬》','《小城之春》','《立春》','《白鹿原》','《孔雀》','《大象席地而坐》','《诗》','《寄生虫》','《任逍遥》','《夜宴》'], 'unified library must contain all thirteen film titles and exclude 《卧虎藏龙》')
  assert.equal(await page.evaluate(() => CLASSIC_SCENES.filter(scene => scene.writer).length), 15, 'all screenplay excerpts with supplied writer credits must retain attribution')
  assert.ok(await page.evaluate(() => CLASSIC_SCENES.every(scene => scene.excerpt.length > 0 && scene.heading.length > 0)), 'each saved film entry must retain its complete scene heading and screenplay excerpt')
  const screenplayLineSpacing = await page.locator('#typ .login-screenplay-action').first().evaluate(node => getComputedStyle(node).marginBottom)
  assert.equal(screenplayLineSpacing, '0px', 'screenplay sample paragraphs must not insert an extra blank line')
  const formatLibrary = await page.evaluate(async () => (await fetch('./data/screenwriting-library.json')).json())
  assert.ok(formatLibrary.modules.find(module => module.id === 'formatTools').items.every(item => !/\\n[ \\t]*\\n/.test(item.sample)),
    'format-library screenplay examples must use consecutive lines without blank spacer lines')
  assert.equal(await page.locator('#login-auth-panel').isVisible(), true, 'login controls must be visible immediately')
  assert.equal(await page.locator('#login-auth-panel .demo').isVisible(), true, 'login panel must retain its cloud-save note')
  assert.equal(await page.locator('#login-script-entry').count(), 0, 'the click-to-enter screenplay gate must be removed')
  assert.equal(await page.locator('#login-film-title').textContent().then(text => text.length > 0), true, 'the selected classic film title must be shown')
  assert.equal(await page.locator('.login-brand-intro').count(), 0, 'the explanatory login paragraph must be removed');
  assert.equal(await page.locator('.login-scene-meta span').count(), 2, 'login screenplay panel must show the film title and typing label');
  assert.equal(await page.locator('.login-brand-copy h1').textContent(), '编剧在场', 'desktop brand copy must sit in the right screenplay panel');
  assert.equal(await page.locator('.login-brand-copy p').innerText(), '剧本·分镜·创投·制片\n专业创作平台', 'desktop brand promise must use the requested two-line platform description');
  const desktopBrandLine = await page.locator('.login-brand-line').first().evaluate(node => ({display:getComputedStyle(node).display,title:getComputedStyle(node.querySelector('h1')).fontSize,tagline:getComputedStyle(node.querySelector('p')).fontSize}));
  assert.equal(desktopBrandLine.display, 'flex', 'desktop brand name and platform promise must sit side by side');
  const desktopLoginAlignment = await page.evaluate(() => {
    const brand = document.querySelector('.login-brand-copy').getBoundingClientRect()
    const card = document.querySelector('#login-auth-panel .card').getBoundingClientRect()
    const scene = document.querySelector('.login-scene-panel').getBoundingClientRect()
    return {brandLeft:brand.left,brandRight:brand.right,cardLeft:card.left,cardRight:card.right,sceneCenter:(scene.top+scene.bottom)/2,viewportCenter:innerHeight/2}
  })
  assert.ok(Math.abs(desktopLoginAlignment.brandLeft-desktopLoginAlignment.cardLeft)<2 && Math.abs(desktopLoginAlignment.brandRight-desktopLoginAlignment.cardRight)<2,
    'desktop brand heading and login card must share the same width and horizontal alignment')
  assert.ok(Math.abs(desktopLoginAlignment.sceneCenter-desktopLoginAlignment.viewportCenter)<30,
    'desktop screenplay typing panel must be centered vertically in the viewport')
  assert.ok(parseFloat(desktopBrandLine.tagline) < parseFloat(desktopBrandLine.title), 'desktop platform promise must be smaller than the brand name');
  assert.equal(await page.locator('#typ.is-typing').count(), 1, 'screenplay typing must expose a dedicated live caret state');
  // Return a snapshot from the same browser task that waits for the moving
  // cursor; a later character update cannot detach this captured DOM state.
  const typingCaretHandle = await page.waitForFunction(() => {
    const node=document.querySelector('#typ .login-typing-caret');
    if(!node||!node.parentElement||!/login-screenplay-(heading|action)/.test(node.parentElement.className))return false;
    return {parent:node.parentElement.className,display:getComputedStyle(node).display};
  }, undefined,  {timeout:5_000});
  const typingCaret = await typingCaretHandle.jsonValue();
  assert.ok(/login-screenplay-(heading|action)/.test(typingCaret.parent), 'typing caret must remain inline at the current text position, not on a separate line');
  assert.equal(typingCaret.display, 'inline-block', 'typing caret must be an inline text cursor');
  assert.equal(await page.locator('.login-scene-footer').count(), 0, 'login scene footer label must be removed');
  assert.equal(await page.locator('#login-film-title').textContent().then(text => /场景选读|随机选读/.test(text)), false, 'login scene title must not include selection labels');
  const folioStyle = await page.evaluate(() => {
    const sheet = document.createElement('div');
    sheet.className = 'sheet';
    const folio = document.createElement('span');
    folio.className = 'pn';
    sheet.appendChild(folio);
    document.body.appendChild(sheet);
    const style = getComputedStyle(folio);
    const result = { top: style.top, bottom: style.bottom, right: style.right };
    sheet.remove();
    return result;
  });
  assert.notEqual(folioStyle.bottom, 'auto', 'screenplay folio must anchor to the page bottom');
  assert.notEqual(folioStyle.right, 'auto', 'screenplay folio must anchor to the page right edge');

  assert.equal(await page.locator('#fg, .login-forgot-row').count(), 0, 'forgot-password entry point must be removed entirely')
  assert.equal(await page.locator('#phint').count(), 0, 'the login password hint must be removed')
  assert.equal(await page.locator('#at').textContent(), '继续您的创作', 'login heading must use the requested formal wording')
  assert.equal(await page.locator('.login-credit').getAttribute('href'), 'https://jszc2023.pages.dev/#hero', 'login signature must remain a hyperlink')
  assert.equal(await page.locator('#em').count(), 1, 'login email field must exist')
  assert.equal(await page.locator('#pw').count(), 1, 'login password field must exist')
  assert.equal(await page.locator('#ab').count(), 1, 'login submit action must exist')

  for (const width of [1440, 1280, 1024, 768, 430, 390, 375, 360]) {
    await page.setViewportSize({ width, height: 900 })
    await page.waitForTimeout(100)
    const metrics = await page.evaluate(() => {
      const skin = document.querySelector('#skin-switch').getBoundingClientRect()
      return {
        viewport: document.documentElement.clientWidth,
        document: document.documentElement.scrollWidth,
        authVisible: !document.querySelector('#s-auth').hidden,
        switchVisible: document.querySelector('#skin-switch').getClientRects().length > 0,
      }
    })
        assert.ok(metrics.authVisible, 'authentication view must remain visible at ' + width + 'px')
    assert.equal(metrics.switchVisible, false, 'skin switch must stay hidden until a user enters the workspace')
    assert.ok(metrics.document <= metrics.viewport + 1,
      'horizontal page overflow at ' + width + 'px: document=' + metrics.document + ', viewport=' + metrics.viewport)
    await page.screenshot({ path: 'artifacts/browser-' + width + '.png', fullPage: true })
  }

  await page.locator('[data-m="register"]').click()
  assert.equal(await page.locator('[data-m="register"]').getAttribute('class'), 'on',
    'registration tab must respond to interaction')
  assert.equal(await page.locator("#professional-identity-field").isVisible(), true, "registration identity must appear only in registration mode")
  assert.equal(await page.locator('#at').textContent(), '开始您的创作', 'registration heading must use the requested formal wording')
  await page.locator('[data-m="login"]').click()
  assert.equal(await page.locator("#professional-identity-field").isVisible(), false, "login must not request the registration identity again")

  // Authenticate as the isolated QA identity and exercise the real app shell.
  await page.locator('#em').fill(QA_ACCOUNT.email)
  await page.locator('#pw').fill(QA_ACCOUNT.password)
  await page.locator('#ab').click()
  await page.waitForSelector('#s-home:not([hidden])', { timeout: 15_000 })
  await page.waitForSelector("#skin-switch", { state: "visible" })
  await page.waitForFunction(() => document.body.classList.contains('paper-silk-active') &&
    document.querySelector('#paper-light-background')?.dataset.renderer === 'webgl' &&
    !document.querySelector('#paper-light-background').hidden)
  assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-skin')), 'dark',
    'the first authenticated workbench load must preserve the default dark skin preference')
  const defaultSkinHome = await page.locator('#paper-light-background').evaluate(canvas => ({
    visible: !canvas.hidden,
    background: getComputedStyle(document.body).backgroundColor
  }))
  assert.equal(defaultSkinHome.visible, true, 'the light workbench must use the silk layer even before the paper skin is selected')
  assert.equal(defaultSkinHome.background, 'rgb(236, 238, 243)', 'the default workbench surface must share the cold paper base')
  const switcher = page.locator('#skin-switch')
  await switcher.click()
  await page.waitForFunction(() => document.documentElement.getAttribute('data-skin') === 'paper')
  await page.waitForFunction(() => document.body.classList.contains('paper-silk-active') &&
    document.querySelector('#paper-light-background')?.dataset.renderer === 'webgl' &&
    !document.querySelector('#paper-light-background').hidden)
  assert.equal(await page.locator('#skin-switch').getAttribute('aria-pressed'), 'true')
  const paperHomeBackground = await page.locator('#paper-light-background').evaluate(canvas => ({
    visible: !canvas.hidden,
    renderer: canvas.dataset.renderer,
    width: canvas.width,
    height: canvas.height,
    viewportWidth: document.documentElement.clientWidth,
    viewportHeight: document.documentElement.clientHeight,
    bodyBackground: getComputedStyle(document.body).backgroundColor
  }))
  assert.equal(paperHomeBackground.visible, true, 'the light workbench must display the shared WebGL background')
  assert.equal(paperHomeBackground.renderer, 'webgl', 'the workbench must use the native WebGL renderer')
  assert.equal(paperHomeBackground.bodyBackground, 'rgb(236, 238, 243)', 'the light workbench base must use #ECEEF3')
  assert.ok(paperHomeBackground.width >= paperHomeBackground.viewportWidth && paperHomeBackground.height >= paperHomeBackground.viewportHeight, 'workbench WebGL buffer must cover the full viewport')
  assert.equal(await page.evaluate(() => localStorage.getItem('sw_skin_preference_v1')), 'paper')
  await page.reload({ waitUntil: 'networkidle' })
   await page.waitForSelector('#site-intro', { state: 'detached', timeout: 15_000 })
  await page.waitForSelector('#s-home:not([hidden])', { timeout: 15_000 })
  await page.waitForFunction(() => document.documentElement.getAttribute('data-skin') === 'paper')
   await page.waitForFunction(() => document.body.classList.contains('paper-silk-active') &&
     document.querySelector('#paper-light-background')?.dataset.renderer === 'webgl' &&
     !document.querySelector('#paper-light-background').hidden)
   for (const width of [390, 360]) {
    await page.setViewportSize({ width, height: 844 })
    const mobileSkin = await page.locator('#skin-switch').boundingBox()
    assert.ok(mobileSkin && mobileSkin.y > 844 * 0.7, 'mobile skin switch must remain in the bottom navigation')
    const mobileRailPair = await page.evaluate(() => {
      const paper = document.querySelector('#skin-switch').getBoundingClientRect()
      const logout = document.querySelector('#lo').getBoundingClientRect()
      return { paperY: paper.y, logoutY: logout.y, paperHeight: paper.height, logoutHeight: logout.height, paperWidth: paper.width, logoutWidth: logout.width }
    })
    assert.ok(Math.abs(mobileRailPair.paperY - mobileRailPair.logoutY) < 1 &&
      Math.abs(mobileRailPair.paperHeight - mobileRailPair.logoutHeight) < 1 &&
      Math.abs(mobileRailPair.paperWidth - mobileRailPair.logoutWidth) < 1,
      'mobile paper and logout controls must align on the same row with matching dimensions')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    assert.ok(overflow <= 1, 'workspace must not overflow horizontally at ' + width + 'px')
  }
  for (const width of [768, 1024]) {
    await page.setViewportSize({ width, height: 900 })
    await page.waitForFunction(() => {
      const canvas = document.querySelector('#paper-light-background')
      return canvas && !canvas.hidden && canvas.width >= document.documentElement.clientWidth &&
        canvas.height >= document.documentElement.clientHeight
    })
    const tabletBackground = await page.locator('#paper-light-background').evaluate(canvas => ({
      width: canvas.width, height: canvas.height,
      viewportWidth: document.documentElement.clientWidth,
      viewportHeight: document.documentElement.clientHeight
    }))
    assert.ok(tabletBackground.width >= tabletBackground.viewportWidth &&
      tabletBackground.height >= tabletBackground.viewportHeight,
      'tablet and compact desktop WebGL backgrounds must cover the full viewport at ' + width + 'px')
  }
  await page.setViewportSize({ width: 1440, height: 1000 })
  assert.ok(qaState.requests.includes('POST /api/auth/login'), 'login must reach the isolated QA API fixture')
  assert.equal(await page.locator('#copy-invite-link').count(), 0, 'project archive must not contain referral actions')
  assert.doesNotMatch(await page.locator('#hc').textContent(), /邀请奖励|邀请码/, 'project archive summary must not show referral information')
  await page.locator('#my-account-nav').click()
  await page.waitForSelector('#s-account:not([hidden])', { timeout: 5_000 })
  assert.equal(await page.locator('#account-content').getByText(QA_ACCOUNT.email).count(), 1, 'my page must display the signed-in email')
  assert.equal(await page.locator('#account-content').getByText('QA1234567890').count(), 1, 'my page must display the personal referral code')
  assert.match(await page.locator('#account-content').textContent(), /0\s*\/\s*3/, 'my page must display referral reward progress')
  assert.ok(await page.locator('#account-copy-invite').isVisible(), 'my page must expose a copy-invite-link action')
  assert.equal(await page.locator('#my-account-nav').textContent(), '我的账户', 'account navigation must use the updated label')
  assert.match(await page.locator('#s-account h1').textContent(), /我的账户/, 'account page heading must use the updated label')
  assert.ok(await page.locator('#account-delete').isVisible(), 'ordinary account must expose self-service deletion')
  let accountDeletionWarning = ''
  page.once('dialog', async dialog => { accountDeletionWarning = dialog.message(); await dialog.dismiss() })
  await page.locator('#account-delete').click()
  assert.match(accountDeletionWarning, /^请您检查并导出所有项目内容，本邮箱在注销后仍旧可以重新注册，但当下内容无法恢复，祝您工作顺利！/, 'account deletion must show the exact irreversible warning before deleting data')
  assert.match(await page.locator('#account-content').textContent(), /如您有对平台的建议或内容合作，请联系/, 'account footer must use the new collaboration contact copy')
  assert.equal(await page.locator('#my-account-nav').getAttribute('class'), 'on', 'my navigation item must show its active state')
  await page.locator('[data-view="s-home"]').click()
  await page.waitForSelector('#s-home:not([hidden])', { timeout: 5_000 })
  assert.equal(await page.locator('#lastw').count(), 0, 'home must remove recent creation')
  assert.equal(await page.locator('#np').count(), 0, 'home must remove secondary new-story action')
  assert.equal(await page.locator('#hr').count(), 0, 'home must remove refresh action')
  await page.locator('#home-history').click()
  await page.waitForSelector('#project-version-list', { timeout: 5_000 })
  assert.match(await page.locator('#project-version-list').textContent(), /暂时还没有历史版本/)
  await page.evaluate(() => closeM())
  await page.waitForSelector('#hn', { state: 'visible' })

  // Saved production and pitch workspaces must become typed project-archive
  // entries and route back to their own work areas, not the screenplay editor.
  await page.evaluate(async () => {
    const originalConfirm = window.confirm
    window.confirm = () => true
    wbData.production = {
      sheets: [{ id: 'qa-production-sheet', projectName: '制片归档测试', category: '电影',
        templateId: 'film-budget', preparedBy: 'QA', rows: [{ item: '预算条目' }] }],
      activeId: 'qa-production-sheet', projectId: '', mode: 'custom',
      customCategory: '电影', customProjectName: '制片归档测试',
      composerCategory: '电影', composerTemplateId: 'film-budget',
      archiveSavedAt: '', archiveTitle: ''
    }
    await wbSave('production', true)
    wbData.pitch = { target: '', track: '', projectTitle: '创投归档测试',
      fields: { synopsis: 'QA synopsis' }, archiveSavedAt: '', archiveTitle: '' }
    await wbSave('pitch', true)
    window.confirm = originalConfirm
  })
  await page.evaluate(() => loadHome())
  await page.waitForSelector('[data-special="production"]', { timeout: 5_000 })
  await page.waitForSelector('[data-special="pitch"]', { timeout: 5_000 })
  assert.equal(await page.locator('[data-special="production"] b').textContent(), '制片归档测试',
    'saved production work must appear in the archive under the production form category')
  assert.equal(await page.locator('[data-special="pitch"] b').textContent(), '创投归档测试',
    'saved pitch work must appear in the archive under the pitch project category')
  await page.locator('[data-special="production"]').click()
  await page.waitForSelector('#s-production:not([hidden])', { timeout: 5_000 })
  await page.waitForSelector('#production-content .wb-sheet-editor', { timeout: 5_000 })
  await page.evaluate(() => toHome())
  await page.waitForSelector('#s-home:not([hidden])')
  await page.locator('[data-special="pitch"]').click()
  await page.waitForSelector('#s-pitch:not([hidden])', { timeout: 5_000 })
  await page.waitForFunction(() => wbData.pitch.projectTitle === '创投归档测试')
  // Restore the isolated fixture to its clean baseline so subsequent tests can
  // independently verify autosave and empty-workspace behavior.
  qaState.workbench = { production: {}, pitch: {} }
  qaState.workbenchHistory = {}
  qaState.workbenchWrites.length = 0
  await page.evaluate(() => {
    wbLoaded.production = false
    wbLoaded.pitch = false
    wbPersisted.production = false
    wbPersisted.pitch = false
    wbData.production = { sheets: [], activeId: '', projectId: '', composerCategory: '电影',
      composerTemplateId: '', mode: 'platform', customCategory: '电影', customProjectName: '',
      archiveSavedAt: '', archiveTitle: '' }
    wbData.pitch = { target: '', track: '', projectTitle: '', fields: {}, archiveSavedAt: '', archiveTitle: '' }
  })

  // Real archive grouping regression: unknown project types must remain distinct instead of collapsing into "历史项目".
  qaState.projects = [
    { id: 'qa-archive-type-a', title: '类型甲项目', project_type: '新型影像项目甲', status: '创作中',
      created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
    { id: 'qa-archive-type-b', title: '类型乙项目', project_type: '新型影像项目乙', status: '创作中',
      created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
    { id: 'qa-archive-type-a-2', title: '类型甲项目二', project_type: '新型影像项目甲', status: '创作中',
      created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
  ]
  // Return to the visible project archive before asserting rendered project buttons.
  await page.evaluate(() => toHome())
  await page.waitForSelector('#s-home:not([hidden])', { timeout: 5_000 })
  await page.waitForSelector('[data-o="qa-archive-type-a"]', { timeout: 5_000 })
  await page.waitForSelector('[data-o="qa-archive-type-b"]', { timeout: 5_000 })
  const actualArchiveGrouping = await page.evaluate(() => {
    const archiveRoot = Array.from(document.querySelectorAll('#project-archive-groups')).find(root =>
      root.querySelector('[data-o="qa-archive-type-a"]') && root.querySelector('[data-o="qa-archive-type-b"]'))
    const buttonA = archiveRoot?.querySelector('[data-o="qa-archive-type-a"]')
    const buttonB = archiveRoot?.querySelector('[data-o="qa-archive-type-b"]')
    const groupA = buttonA?.closest('.project-group')
    const groupB = buttonB?.closest('.project-group')
    const groups = archiveRoot ? Array.from(archiveRoot.children).filter(node => node.classList.contains('project-group')) : []
    return {
      typeAGroupCount: groups.filter(group => group.dataset.kind === '新型影像项目甲').length,
      typeBGroupCount: groups.filter(group => group.dataset.kind === '新型影像项目乙').length,
      historyGroupContainsUnknownTypes: groups.some(group => group.dataset.kind === '历史项目' &&
        group.querySelector('[data-o="qa-archive-type-a"],[data-o="qa-archive-type-b"]')),
      typeAProjectCount: groupA?.querySelectorAll('.project-card').length || 0,
      groupsShareOneRowContainer: !!archiveRoot && !!groupA && !!groupB && groupA.parentElement === archiveRoot && groupB.parentElement === archiveRoot,
      renderedGroupKinds: groups.map(group => group.dataset.kind),
      renderedProjectKinds: [buttonA, buttonB].filter(Boolean).map(button => ({ id: button.dataset.o, type: button.dataset.type, group: button.closest('.project-group')?.dataset.kind })),
    }
  })
  assert.equal(actualArchiveGrouping.typeAGroupCount, 1, 'same unknown project type must be grouped together; actual=' + JSON.stringify(actualArchiveGrouping))
  assert.equal(actualArchiveGrouping.typeBGroupCount, 1, 'a different unknown project type must retain its own category row; actual=' + JSON.stringify(actualArchiveGrouping))
  assert.equal(actualArchiveGrouping.groupsShareOneRowContainer, true, 'different project categories must be sibling rows in one archive container; actual=' + JSON.stringify(actualArchiveGrouping))
  assert.equal(actualArchiveGrouping.historyGroupContainsUnknownTypes, false, 'unknown project types must not be collapsed into historical projects')
  assert.equal(actualArchiveGrouping.typeAProjectCount, 2, 'all projects of the same unknown type must stay in their own category row')
  qaState.projects = []

  // Archive layout regression: verify the actual archive CSS contract with two categories and multiple same-category projects.
  await page.evaluate(() => toHome())
  await page.waitForSelector('#s-home:not([hidden])', { timeout: 5_000 })
  await page.evaluate(() => {
    const shell = document.createElement('div')
    shell.className = 'project-archive-shell'
    shell.innerHTML = '<div class="project-archive-groups" id="project-archive-groups">' +
      '<section class="project-group" data-kind="电影"><div class="project-group-head"><span class="group-index">01</span><b>电影</b><span class="group-count">2 个项目</span></div><div class="project-group-grid">' +
      '<article class="project-card" data-kind="电影"><button class="pj"><span class="tag">创作中</span><b>同类项目甲</b><span class="mute">更新于今天</span></button></article>' +
      '<article class="project-card" data-kind="电影"><button class="pj"><span class="tag">创作中</span><b>同类项目乙</b><span class="mute">更新于今天</span></button></article></div></section>' +
      '<section class="project-group" data-kind="短片"><div class="project-group-head"><span class="group-index">02</span><b>短片</b><span class="group-count">1 个项目</span></div><div class="project-group-grid">' +
      '<article class="project-card" data-kind="短片"><button class="pj"><span class="tag">创作中</span><b>另一类别项目</b><span class="mute">更新于今天</span></button></article></div></section></div>'
    document.querySelector('#pg').replaceChildren(shell)
  })
  const archiveRows = await page.evaluate(() => {
    const root = document.querySelector('#project-archive-groups')
    const groups = Array.from(root.querySelectorAll(':scope > .project-group'))
    const film = groups.find(group => group.dataset.kind === '电影')
    const short = groups.find(group => group.dataset.kind === '短片')
    const filmCards = Array.from(film.querySelectorAll('.project-card')).map(node => node.getBoundingClientRect())
    const groupGrid = film.querySelector('.project-group-grid')
    return { rootDirection: getComputedStyle(root).flexDirection, groupDisplay: getComputedStyle(film).display,
      groupGridColumn: getComputedStyle(film).gridColumn, cardsDirection: getComputedStyle(groupGrid).flexDirection,
      cardsWrap: getComputedStyle(groupGrid).flexWrap, filmCardCount: filmCards.length,
      filmCardsShareRow: filmCards.length >= 2 && Math.abs(filmCards[0].top-filmCards[1].top)<2,
      categoriesHaveSeparateRows: Math.abs(film.getBoundingClientRect().top-short.getBoundingClientRect().top)>2 }
  })
  assert.equal(archiveRows.rootDirection, 'column', 'project archive categories must use one authoritative vertical flow')
  assert.equal(archiveRows.groupDisplay, 'grid', 'each project category must render as one aligned row')
  assert.equal(archiveRows.groupGridColumn, '1 / -1', 'each category group must occupy its own full archive row')
  assert.equal(archiveRows.cardsDirection, 'row', 'projects within a category must flow horizontally')
  assert.equal(archiveRows.cardsWrap, 'nowrap', 'projects in one category must never wrap into another visual row')
  assert.ok(archiveRows.filmCardCount >= 2 && archiveRows.filmCardsShareRow, 'projects in the same category must share one horizontal row')
  assert.ok(archiveRows.categoriesHaveSeparateRows, 'different project categories must never occupy the same row')

  for (const width of [320, 360, 390, 430, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    const responsiveArchive = await page.evaluate(() => {
      const root = document.querySelector('#project-archive-groups')
      const groups = Array.from(root.querySelectorAll(':scope > .project-group'))
      const film = groups.find(group => group.dataset.kind === '电影')
      const short = groups.find(group => group.dataset.kind === '短片')
      const cards = Array.from(film.querySelectorAll('.project-card')).map(card => card.getBoundingClientRect())
      return {
        viewport: document.documentElement.clientWidth,
        document: document.documentElement.scrollWidth,
        rootWidth: root.clientWidth,
        rootScrollWidth: root.scrollWidth,
        sameCategoryRow: cards.length >= 2 && Math.abs(cards[0].top - cards[1].top) < 2,
        categoryRowsSeparate: Math.abs(film.getBoundingClientRect().top - short.getBoundingClientRect().top) > 2,
      }
    })
    assert.ok(responsiveArchive.document <= responsiveArchive.viewport + 1,
      'project archive must not create page overflow at ' + width + 'px: ' + JSON.stringify(responsiveArchive))
    assert.ok(responsiveArchive.rootWidth > 0 && responsiveArchive.rootScrollWidth <= responsiveArchive.rootWidth + 1,
      'project archive category container must fit its page at ' + width + 'px: ' + JSON.stringify(responsiveArchive))
    assert.ok(responsiveArchive.sameCategoryRow && responsiveArchive.categoryRowsSeparate,
      'category rows and same-category project rows must remain structurally distinct at ' + width + 'px')
  }
  await page.setViewportSize({ width: 1440, height: 1000 })

  // Film knowledge titles must show Chinese first and English on the same compact row.
  await page.locator('[data-view="s-resources"]').click()
  await page.waitForSelector('#s-resources:not([hidden])', { timeout: 5_000 })
  await page.waitForSelector('.film-knowledge-entry', { timeout: 10_000 })
  const knowledgeTitleLayout = await page.locator('.film-knowledge-entry').first().evaluate(card => {
    const main = card.querySelector('.library-card-main')
    const chinese = main.querySelector('b').getBoundingClientRect()
    const english = main.querySelector('small').getBoundingClientRect()
    const cardWidth = card.getBoundingClientRect().width
    const resultsWidth = card.parentElement.getBoundingClientRect().width
    return { display: getComputedStyle(main).display, chineseText: main.querySelector('b').textContent,
      englishText: main.querySelector('small').textContent, sameLine: Math.min(chinese.bottom,english.bottom)-Math.max(chinese.top,english.top)>0,
      chineseFirst: chinese.left <= english.left, cardWidth, resultsWidth, widthRatio: cardWidth / resultsWidth }
  })
  assert.equal(knowledgeTitleLayout.display, 'flex', 'film knowledge Chinese and English terms must use a horizontal title row')
  assert.ok(knowledgeTitleLayout.chineseText && knowledgeTitleLayout.englishText, 'film knowledge entry must retain both Chinese and English titles')
  assert.ok(knowledgeTitleLayout.sameLine && knowledgeTitleLayout.chineseFirst, 'Chinese title must precede English on the same line')
  assert.ok(knowledgeTitleLayout.widthRatio > 0.98, 'film knowledge entries must span the full available content width')

  for (const width of [320, 360, 390, 430, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    const responsiveKnowledge = await page.locator('.film-knowledge-entry').first().evaluate(card => {
      const results = card.parentElement
      return {
        viewport: document.documentElement.clientWidth,
        document: document.documentElement.scrollWidth,
        cardWidth: card.getBoundingClientRect().width,
        resultsWidth: results.getBoundingClientRect().width,
        cardClient: card.clientWidth,
        cardScroll: card.scrollWidth,
      }
    })
    assert.ok(responsiveKnowledge.document <= responsiveKnowledge.viewport + 1,
      'film knowledge must not create page overflow at ' + width + 'px: ' + JSON.stringify(responsiveKnowledge))
    assert.ok(responsiveKnowledge.resultsWidth > 0 &&
      responsiveKnowledge.cardWidth / responsiveKnowledge.resultsWidth > 0.98,
      'each film knowledge entry must occupy the full available content width at ' + width + 'px: ' + JSON.stringify(responsiveKnowledge))
    assert.ok(responsiveKnowledge.cardScroll <= responsiveKnowledge.cardClient + 1,
      'film knowledge entry content must not clip at ' + width + 'px: ' + JSON.stringify(responsiveKnowledge))
  }
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.locator('[data-view="s-home"]').click()
  await page.waitForSelector('#s-home:not([hidden])', { timeout: 5_000 })

  // A storyboard project opens directly in the storyboard workspace.
  qaState.projects.push({ id: 'qa-storyboard-project', title: '归档分镜项目',
    project_type: '分镜头创作', status: '创作中', created_at: new Date().toISOString(),
    updated_at: new Date().toISOString() })
  await page.evaluate(() => toHome())
  await page.waitForSelector('#s-home:not([hidden])')
  await page.waitForSelector('[data-o="qa-storyboard-project"]', { timeout: 5_000 })
  await page.locator('[data-o="qa-storyboard-project"]').click()
  await page.waitForSelector('#s-storyboard:not([hidden])', { timeout: 5_000 })
  assert.equal(await page.locator('#sb-project').inputValue(), 'qa-storyboard-project',
    'archived storyboard project must be selected on direct entry')
  await page.waitForFunction(() => document.querySelector('#sb-project-title')?.textContent === '归档分镜项目')
  await page.evaluate(() => toHome())

  // A newly opened project exposes virtual templates only. Merely opening and
  // leaving an empty template must not create a database row or local draft.
  // Let the login-time route restoration finish before starting a second navigation.
  await page.waitForTimeout(700)
  await page.waitForSelector('#s-home:not([hidden])', { timeout: 5_000 })
  await page.evaluate(() => { window.__qaNavigationCalls = []; const originalGo = window.go; window.go = function(id, cb) { window.__qaNavigationCalls.push(id); return originalGo.apply(this, arguments) } })
  await page.locator('#hn').click()
  await page.waitForSelector('#nt:visible', { timeout: 5_000 })
  await page.locator('#nt').fill('自动化 QA 项目')
  await page.locator('#ot button').filter({ hasText: 'Vlog' }).click()
  await page.locator('#nc').click()
  await page.waitForFunction(() => document.querySelector('#s-edit') && !document.querySelector('#s-edit').hidden, undefined,  { timeout: 15_000 }).catch(async () => {
    console.error('Project creation diagnostic:', JSON.stringify({ requests: qaState.requests, projects: qaState.projects, pageErrors, navigationCalls: await page.evaluate(() => ({ calls: window.__qaNavigationCalls, sequence: window.NAVIGATION_SEQUENCE, editHidden: document.querySelector('#s-edit')?.hidden, homeHidden: document.querySelector('#s-home')?.hidden, modalClass: document.querySelector('#md')?.className, toast: document.querySelector('#toast')?.textContent })) }))
    throw new Error('Project creation did not enter the editor; inspect isolated API and browser diagnostics.')
  })
  await page.evaluate(() => toHome())
  await page.waitForSelector('#s-home:not([hidden])')
  await page.locator('[data-o="qa-project"]').click()
  await page.waitForSelector('#s-edit:not([hidden])', { timeout: 5_000 })
  await page.waitForFunction(() => document.body.classList.contains('paper-silk-active') &&
    document.querySelector('#paper-light-background')?.dataset.renderer === 'webgl' &&
    !document.querySelector('#paper-light-background').hidden)
  const editorBackground = await page.locator('#s-edit').evaluate(node => ({
    surface: getComputedStyle(node).backgroundColor,
    stage: getComputedStyle(node.querySelector('.stage')).backgroundColor,
    canvas: document.querySelector('#paper-light-background').dataset.renderer
  }))
  assert.equal(editorBackground.surface, 'rgba(0, 0, 0, 0)', 'the editor shell must remain transparent over the shared silk background')
  assert.equal(editorBackground.stage, 'rgba(0, 0, 0, 0)', 'the editor stage must not paint over the shared silk background')
  assert.equal(editorBackground.canvas, 'webgl', 'the editor must retain the same native WebGL layer')
  assert.equal(await page.locator('#s-storyboard').isVisible(), false,
    'ordinary script project archive entries must remain in the screenplay editor')
  await page.waitForSelector('#mats .mt', { timeout: 10_000 })
  await page.locator('#mats .mt').filter({ hasText: '选题策划' }).click()
  await page.waitForFunction(() => Array.from(document.querySelectorAll('#pa label')).some(node => node.textContent.trim() === '本期选题与具体内容'))
  const protectedLabels = await page.locator('#pa label').evaluateAll(nodes => nodes.filter(node => ['本期选题与具体内容', '选题与栏目关联'].includes(node.textContent.trim())).map(node => ({ text: node.textContent.trim(), editable: node.getAttribute('contenteditable') })))
  assert.deepEqual(protectedLabels, [{ text: '本期选题与具体内容', editable: 'false' }, { text: '选题与栏目关联', editable: 'false' }], 'Vlog topic labels must match the dedicated six-field topic renderer')
  await page.locator('#mats .mt').filter({ hasText: '账号/栏目定位' }).click()
  await page.waitForFunction(() => Array.from(document.querySelectorAll('#pa label')).some(node => node.textContent.trim() === '内容边界与长期选题范围'))
  assert.deepEqual(await page.locator('#pa label').allTextContents(), ['账号 / 栏目主题','目标受众','内容边界与长期选题范围','个人视角与辨识度','内容形态与视听风格','更新节奏与发布策略'], 'Vlog account positioning must not reuse one-episode planning fields')
  await page.locator('#mats .mt').filter({ hasText: '内容主题与叙事视角' }).click()
  await page.waitForFunction(() => Array.from(document.querySelectorAll('#pa label')).some(node => node.textContent.trim() === '结尾落点'))
  assert.deepEqual(await page.locator('#pa label').allTextContents(), ['本期主题','进入方式','观察视角','情绪线','结尾落点'], 'Vlog theme material must display its five dedicated fields')
  const specializedFields = await page.evaluate(templateCases => {
    const cases = [
      ['短片','项目创意',['创意来源','核心表达','形式特色','实现路径']],
      ['综艺','节目定位与受众',['节目类型与定位','目标观众与观看场景','核心机制与单期结构','主持嘉宾关系与核心看点','制作可行性与差异化定位']],
      ['综艺','节目创意与核心机制',['核心创意','节目机制','参与方式','情绪体验','可持续性']],
      ['广告短片','传播目标与受众',['传播目标','目标人群','使用场景','行为期待','衡量指标']],
      ['广告短片','核心创意与传播主张',['创意概念','核心主张','情绪价值','记忆点','传播语']],
      ['网络微短剧','项目梗概',['核心设定','主要人物','核心矛盾','故事走向']],
      ['电视剧','全剧故事大纲',['全剧主线','副线与关系线','阶段划分','人物成长','终局与主题回响']],
      ['电影','分场大纲',['场景时空','出场人物','场景任务','人物行动','戏剧变化']],
      ['音乐剧','场次大纲',['场次与戏剧情境','人物行动','歌曲位置','音乐与戏剧任务','场次转折']],
      ['电影','人物小传',['姓名 / 身份','成长经历','性格成因与行为习惯','现实处境','人物欲望与行动目标','关键秘密与主要阻力','人物弧光与命运变化']],
      ['网络微短剧','核心人物设定',['身份与现实处境','核心欲望与外在目标','内在需求','秘密与关键经历','行动策略','主要阻力','人物弧光']],
      ['动画','角色设定',['角色身份与外形','性格与行为动机','能力与限制','行为习惯与动作特征','视觉识别','关系与戏剧功能','角色变化']],
      ['戏曲剧本','人物行当与角色小传',['人物姓名与身份','行当','性格与声口','身段与程式','人物弧光']],
      ['Vlog','人物与出镜设定',['出镜身份与背景','出镜目标与行动','人物关系','表达方式与行为习惯','经历与可呈现细节','拍摄授权与隐私边界','出镜风险与变化']],
      ['Vlog','拍摄地点与行动路线',['地点与空间','行动路线','时间安排','沿途可拍事件','现场限制与备选']],
      ['Vlog','段落结构与节奏',['段落名称 / 时长','段落任务','画面与行动','声音与信息','节奏与衔接']],
      ['Vlog','发布文案与封面方向',['标题方向','发布文案','封面主体','核心信息','平台适配']],
      ['综艺','常驻/飞行嘉宾关系',['嘉宾类型与身份','关系基础','互动功能','出场安排','合作与授权边界']],
      ['综艺','舞美与视听包装',['舞台空间与动线','视觉主题与包装','灯光方案','屏幕与图文系统','音乐与音效','转场与技术需求']],
      ['综艺','拍摄及后期方案',['机位规划','拍摄流程','素材管理','剪辑结构','包装与交付','执行与风险预案']],
      ['广告短片','创意阐述',['受众洞察','创意策略','叙事形式','视听表达','品牌关联']],
      ['广告短片','分段/分镜脚本',['镜头编号','时长','景别与运动','画面内容与动作','产品露出','光线与色彩','声音与音乐','字幕与执行备注']],
      ['广告短片','画面与动作设计',['构图与景别','人物 / 产品动作','产品细节','色彩关系','光线设计','视觉记忆点']],
      ['广告短片','声音与音乐设计',['音乐方向','声音标识','音效设计','对白与旁白','混音与交付']],
    ]
    const results = cases.map(([projectType,title,expected]) => {
      ST.proj.type = projectType
      const meta = templateCases.find(item => item.projectType === projectType && item.title === title)
      if (!meta) throw new Error('Specialized template missing from canonical registry: ' + projectType + ' / ' + title)
      buildDoc(meta.renderer,null,{name:title,hint:meta.hint,templateId:title,renderer:meta.renderer})
      return {title,expected,actual:Array.from(pa.querySelectorAll('label')).map(node => node.textContent.trim()).slice(0,expected.length)}
    })
    ST.proj.type = 'Vlog'
    return results
  }, projectTemplateCases)
  for (const item of specializedFields) assert.deepEqual(item.actual,item.expected,item.title+' must render its dedicated fields')
  const completeTemplateAudit = await page.evaluate(cases => {
    const results = cases.map(({projectType,title,renderer,hint}) => {
      ST.proj.type = projectType
      buildDoc(renderer, null, {name:title,hint,templateId:title,renderer})
      const fields = Array.from(pa.querySelectorAll('[data-field],p[data-t]'))
        .filter(node => !node.closest('.it') || node.closest('.it').querySelector('[data-field]'))
      return {projectType,title,kind:renderer,fieldCount:fields.length,hasTemplateHeading:pa.querySelector('h2')?.textContent===title || renderer==='script'}
    })
    ST.proj.type = 'Vlog'
    return results
  }, projectTemplateCases)
  const emptyTemplateRenderings = completeTemplateAudit.filter(item => item.fieldCount===0 || !item.hasTemplateHeading)
  assert.deepEqual(emptyTemplateRenderings, [],
    'every server-catalogued project template must render editable fields under its own title: '+JSON.stringify(emptyTemplateRenderings))
  assert.equal(new Set(completeTemplateAudit.map(item=>item.projectType+' / '+item.title)).size,
    projectTemplateCases.length, 'every project template must be exercised exactly once')
  const legacyMigration = await page.evaluate(templateCases => {
    const cases = [
      ['Vlog','账号/栏目定位','vlogAccount'],
      ['Vlog','选题策划','vlogTopic'],
      ['短片','项目创意','projectIdea'],
      ['综艺','节目定位与受众','programPosition'],
      ['综艺','节目创意与核心机制','programConcept'],
      ['广告短片','传播目标与受众','adAudience'],
      ['广告短片','核心创意与传播主张','adConcept'],
    ]
    return cases.map(([projectType,title]) => {
      ST.proj.type = projectType
      const old = ['legacy-field-0','legacy-field-1','legacy-field-2','legacy-field-3','legacy-field-4','legacy-field-5']
      const meta = templateCases.find(item => item.projectType === projectType && item.title === title)
      if (!meta) throw new Error('Legacy template missing from canonical registry: ' + projectType + ' / ' + title)
      const kind = meta.renderer
      buildDoc(kind,{v:2,k:kind,f:old,l:[]},{name:title,hint:meta.hint,templateId:title,renderer:meta.renderer})
      const visible = Array.from(pa.querySelectorAll('[data-field], [contenteditable="true"]'))
        .filter(node => !node.closest('.it')).map(node => node.innerText || node.value || '')
        .join('\n')
      return {title,missing:old.filter(value => !visible.includes(value))}
    })
  }, projectTemplateCases)
  for (const item of legacyMigration) assert.deepEqual(item.missing,[],item.title+' must retain every legacy field value after template migration')
  const legacyListMigration = await page.evaluate(templateCases => {
    const old7 = ['old-list-0','old-list-1','old-list-2','old-list-3','old-list-4','old-list-5','old-list-6']
    const old5 = ['old-list-0','old-list-1','old-list-2','old-list-3','old-list-4']
    const old3 = ['old-list-0','old-list-1','old-list-2']
    const old1 = ['old-list-0']
    const old8 = ['old-list-0','old-list-1','old-list-2','old-list-3','old-list-4','old-list-5','old-list-6','old-list-7']
    const old2 = ['old-list-0','old-list-1']
    const cases = [
      ['电影','人物小传','chars',[[old7]]],
      ['Vlog','人物与出镜设定','chars',[[old7]]],
      ['电影','分场大纲','beats',[[old3]]],
      ['音乐剧','场次大纲','beats',[[old3]]],
      ['综艺','常驻/飞行嘉宾关系','relations',[[old5]]],
      ['Vlog','段落结构与节奏','outline',[[old1]]],
      ['广告短片','分段/分镜脚本','storyboard',[[old8]]],
      ['综艺','拍摄及后期方案','shootplan',[[old2]]]
    ]
    return cases.map(([projectType,title,kind,rows]) => {
      ST.proj.type = projectType
      const meta = templateCases.find(item => item.projectType === projectType && item.title === title)
      if (!meta) throw new Error('Legacy list template missing from canonical registry: ' + projectType + ' / ' + title)
      buildDoc(meta.renderer,{v:2,k:kind,f:[],l:rows},{name:title,hint:meta.hint,templateId:title,renderer:meta.renderer})
      const visible = pa.innerText
      return {title,missing:rows.flat(2).filter(value => !visible.includes(value))}
    })
  }, projectTemplateCases)
  for (const item of legacyListMigration) assert.deepEqual(item.missing,[],item.title+' must retain all existing list-row values after changing renderer')
  await page.evaluate(() => { ST.proj.type = 'Vlog' })
  await page.locator('#mats .mt').filter({ hasText: 'Vlog正文脚本' }).click()
  await page.waitForTimeout(1_500)
  assert.equal(qaState.materialCreates.length, 0, 'opening an empty template must not create a database material')
  assert.equal(qaState.materialWrites.length, 0, 'opening an empty template must not send an empty document update')
  assert.equal(await page.evaluate(() => Object.keys(localStorage).some(key => key.startsWith('sw_draft_'))), false,
    'an untouched template must not allocate a local draft')

  await page.locator('#mats .mt').filter({ hasText: 'Vlog正文脚本' }).click()
  await page.waitForFunction(() => document.querySelector('#pa')?.getAttribute('contenteditable') === 'true')
  const wordCountRegression = await page.evaluate(() => {
    const originalHtml=pa.innerHTML,originalKind=ST.kind,results={}
    for (const kind of ['logline','submission','synopsis']) {
      ST.kind=kind;pa.innerHTML=KIND[kind]();stats()
      const initial={meter:pa.querySelector('.meter b').textContent,footer:$('fw').textContent}
      const field=pa.querySelector(kind==='synopsis'?'.sy [contenteditable="true"]':'.fd [contenteditable="true"]')
      field.textContent='测试';stats()
      results[kind]={initial,after:{meter:pa.querySelector('.meter b').textContent,footer:$('fw').textContent}}
    }
    pa.innerHTML=originalHtml;ST.kind=originalKind;stats();return results
  })
  for (const kind of ['logline','submission','synopsis']) {
    assert.equal(wordCountRegression[kind].initial.meter, '0', kind+' fixed labels must not consume the initial word allowance')
    assert.equal(wordCountRegression[kind].after.meter, '2', kind+' meter must count only the two user-entered characters')
    assert.equal(wordCountRegression[kind].after.footer, '2 字', kind+' editor footer must exclude fixed labels and template copy')
  }
  assert.equal(await page.locator('#sv').textContent(), '保存', 'screenplay save action must use the concise label')
  assert.equal(await page.locator('#ex').textContent(), '导出', 'screenplay export action must use the concise label')
  await page.waitForTimeout(800)
  await page.locator('#pa p[data-ph="画面内容、人物行动、环境与镜头观察"]').fill('自动化 QA 写入的 Vlog 正文')
  await page.waitForFunction(() => document.querySelector('#st')?.dataset.s === 'synced', undefined,  { timeout: 10_000 })
  assert.equal(qaState.materialCreates.length, 1, 'first meaningful edit must create exactly one material')
  assert.ok(qaState.materialCreates[0].body.plainText.includes('自动化 QA 写入的 Vlog 正文'),
    'the first material insert must include the actual content atomically')
  let manuscriptSavePrompt = ''
  page.once('dialog', async dialog => { manuscriptSavePrompt = dialog.message(); await dialog.accept() })
  await page.locator('#sv').click()
  assert.match(manuscriptSavePrompt, /最近2个版本/)
  assert.match(manuscriptSavePrompt, /30天/)
  assert.match(manuscriptSavePrompt, /历史版本可下载查看，不会影响当前正文/)
  await page.waitForTimeout(300)
  assert.equal(await page.evaluate(() => Object.keys(localStorage).some(key => key.startsWith('sw_draft_'))), false,
    'a successfully synced draft must be removed from local storage')

  // The rebuilt paper skin must cover the writing canvas, not just recolor a few
  // shell panels; mobile template labels must have deliberate separation.
  await page.waitForFunction(() => document.documentElement.getAttribute('data-skin') === 'paper')
  const paperCanvas = await page.locator('#s-edit .paper').evaluate(node => getComputedStyle(node).backgroundColor)
  assert.equal(paperCanvas, 'rgb(255, 255, 255)', 'paper skin must provide a clean white writing surface')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.setViewportSize({ width: 390, height: 844 })
  const mobileScriptLayout = await page.locator('#s-edit .paper.script').evaluate(node => {
    const style = getComputedStyle(node)
    const rect = node.getBoundingClientRect()
    return { width: rect.width, viewport: document.documentElement.clientWidth, paddingLeft: parseFloat(style.paddingLeft), paddingRight: parseFloat(style.paddingRight), lineHeight: parseFloat(style.lineHeight), fontSize: parseFloat(style.fontSize), scrollWidth: node.scrollWidth, clientWidth: node.clientWidth }
  })
  assert.ok(mobileScriptLayout.width <= mobileScriptLayout.viewport + 1, 'mobile screenplay paper must fit the viewport width')
  assert.ok(mobileScriptLayout.paddingLeft <= 24 && mobileScriptLayout.paddingRight <= 24, 'mobile screenplay must use compact page margins')
  assert.ok(mobileScriptLayout.lineHeight >= mobileScriptLayout.fontSize * 1.7, 'mobile screenplay line height must remain readable and prevent line collisions')
  assert.ok(mobileScriptLayout.scrollWidth <= mobileScriptLayout.clientWidth + 1, 'mobile screenplay text must not create horizontal overflow')
  assert.ok(await page.locator('#pgs .sheet .ph').count() > 0, 'screenplay page header element must exist for responsive visibility checks')
  await page.setViewportSize({ width: 1440, height: 1000 })
  const desktopPageHeader = await page.locator('#pgs .sheet .ph').first().evaluate(node => getComputedStyle(node).display)
  assert.notEqual(desktopPageHeader, 'none', 'desktop screenplay must retain the project name · screenplay header')
  await page.setViewportSize({ width: 390, height: 844 })
  const mobilePageHeader = await page.locator('#pgs .sheet .ph').first().evaluate(node => getComputedStyle(node).display)
  assert.equal(mobilePageHeader, 'none', 'mobile screenplay must hide only the project name · screenplay page header')

  const templateSpacing = await page.locator('#mats .mt').first().evaluate(node => ({
    gap: getComputedStyle(node).gap,
    titleLineHeight: getComputedStyle(node.querySelector('b')).lineHeight,
    hintMargin: getComputedStyle(node.querySelector('small')).marginTop,
  }))
  assert.equal(templateSpacing.gap, '5px', 'mobile template title and hint must have deliberate spacing')
  assert.equal(templateSpacing.hintMargin, '0px', 'mobile template hint must not crowd the title')

  // Return from the editor to the workspace shell before using its navigation.
  await page.locator('#bk').click()
  await page.waitForSelector('#s-home:not([hidden])', { timeout: 15_000 })

  // Verify neutral defaults and empty-workspace behavior in both production
  // and pitch workspaces before writing any data.
  await page.locator('[data-view="s-production"]').click()
  await page.waitForSelector('#s-production:not([hidden]) [data-wb-project]', { timeout: 15_000 })
  await page.waitForFunction(() => !!WB_CONFIG_CACHE.production && Object.keys(WB_CONFIG_CACHE.production.projectTemplates).length >= 15, undefined, 
    { timeout: 5_000 })
  assert.equal(await page.evaluate(() => WB_COMMON_TEMPLATES.length), 32, 'production must load the complete external common template library')
  await page.setViewportSize({ width: 390, height: 844 })
  const productionMobileWidth = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, page: document.documentElement.scrollWidth }))
  assert.ok(productionMobileWidth.page <= productionMobileWidth.viewport + 1, 'production workspace must not create page-level horizontal overflow on mobile')
  await page.setViewportSize({ width: 1440, height: 1000 })
  assert.equal(await page.locator('[data-wb-active]').count(), 0, 'production must not render a current-sheet selector')
  assert.equal(await page.locator('text=当前工作表').count(), 0, 'production must remove the current-sheet label')
  const productionProject = await page.locator('[data-wb-project] option').filter({ hasText: '自动化 QA 项目' }).getAttribute('value')
  assert.ok(productionProject, 'production must load the concrete project before showing forms')
  await page.locator('[data-wb-project]').selectOption(productionProject)
  assert.equal(await page.locator('[data-wb-category]').isVisible(), false, 'platform projects must derive category internally and hide the custom category selector')
  assert.equal(await page.locator('[data-wb-template]').inputValue(), '', 'production must wait for a template choice')
  await page.locator('[data-wb-template]').selectOption('short-budget')
  await page.waitForSelector('.wb-sheet-editor [data-meta="date"]', { timeout: 5_000 })
  assert.equal(await page.locator('[data-wb-action="create"]').count(), 0, 'production must not expose a separate create worksheet action')
  assert.equal(await page.locator('[data-wb-action="clear"]').count(), 1, 'production must replace delete/create with a clear action')
  assert.equal(await page.locator('[data-wb-name]').count(), 0, 'production must not ask for a worksheet name')
  assert.equal(await page.locator('.wb-guidance-row').count(), 1, 'production must render one consolidated field-guidance row')
  assert.equal(await page.locator('.wb-guidance-row td').count(), 10, 'each worksheet column must have one guidance cell')
  assert.equal(await page.locator('[data-cell]').evaluateAll(nodes => nodes.filter(node => node.hasAttribute('placeholder')).length), 0, 'production must not repeat guidance in input placeholders')
  assert.equal(await page.locator('[data-wb-action="export"]').count(), 1, 'production must expose one export action')
  assert.equal(await page.locator('.production-sheet-actions button').count(), 5, 'production must place all five worksheet actions in one row')
  assert.equal(await page.locator('.production-sheet-actions [data-wb-status="production"]').count(), 1, 'cloud status must share the action row')
  assert.equal(await page.locator('.wb-sheet-heading span').count(), 0, 'sheet heading must not repeat the category micro-label')
  assert.equal(await page.locator('text=参考规范与使用说明').count(), 0, 'production must remove the reference guidance section')
  const dateRange = await page.locator('[data-meta="date"]').evaluate(node => ({ type: node.type, min: node.min, max: node.max, expected: window.wbDateBounds() }))
  assert.equal(dateRange.type, 'date', 'production date must use a native date picker')
  assert.equal(dateRange.min, dateRange.expected.min, 'production date must not allow a date before today')
  assert.equal(dateRange.max, dateRange.expected.max, 'production date must stop thirty years from today')
  await page.locator('[data-wb-action="export"]').click()
  assert.equal(await page.locator('#wb-export-kind option').count(), 4, 'the single export action must offer four export categories')
  await page.locator('#wb-export-cancel').click()
  assert.equal(qaState.workbenchWrites.filter(x => x.key === 'production').length, 0,
    'selecting a type and a template must not persist a blank workbench')
  await page.locator('[data-cell="item"]').first().fill('QA 自动化测试费用')
  for (let attempt = 0; attempt < 35 && !qaState.workbenchWrites.some(x => x.key === 'production'); attempt++) await page.waitForTimeout(100)
  assert.ok(qaState.workbenchWrites.some(x => x.key === 'production'),
    'the first meaningful production field must persist the workbench after the shared debounce window')
  let productionSavePrompt = ''
  page.once('dialog', async dialog => { productionSavePrompt = dialog.message(); await dialog.accept() })
  await page.locator('[data-wb-action="save"]').click()
  assert.match(productionSavePrompt, /每个专区保留最近1份备份/)
  assert.match(productionSavePrompt, /30天/)
  assert.match(productionSavePrompt, /当前工作区内容不会因此改变/)
  await page.waitForTimeout(300)
  assert.ok(qaState.workbenchHistory.production, 'manual production save must create one read-only downloadable backup')

  await page.locator('[data-production-mode="custom"]').click()
  assert.equal(await page.locator('[data-wb-project]').isVisible(), false, 'custom mode must hide platform projects')
  assert.equal(await page.locator('[data-wb-category]').isVisible(), true, 'custom mode must expose a custom category selector')
  await page.locator('[data-wb-category]').selectOption('电影')
  await page.locator('[data-wb-template]').selectOption('film-budget')
  await page.waitForSelector('.wb-sheet-editor [data-meta="date"]', { timeout: 5_000 })
  assert.equal(await page.locator('.wb-sheet-editor [data-meta]').count(), 2, 'production worksheet metadata must contain only date and compiler')
  assert.equal(await page.locator('[data-wb-custom-name]').count(), 0, 'custom project name must not appear between category and worksheet template')
  assert.equal(await page.locator('.wb-sheet-editor [data-meta="projectName"],.wb-sheet-editor [data-meta="projectType"]').count(), 0, 'project and project type metadata must be removed from the selected worksheet')
  await page.locator('[data-cell="item"]').first().fill('自定义项目测试费用')
  await page.locator('[data-wb-action="save"]').click()
  await page.waitForSelector('#production-project-name', { timeout: 5_000 })
  await page.locator('#production-project-name').fill('QA 自定义项目')
  let customSavePrompt = ''
  page.once('dialog', async dialog => { customSavePrompt = dialog.message(); await dialog.accept() })
  await page.locator('#production-name-confirm').click()
  assert.match(customSavePrompt, /每个专区保留最近1份备份/)
  for (let attempt = 0; attempt < 35 && !qaState.workbenchWrites.some(x => x.key === 'production' && x.payload.sheets.some(sh => sh.projectName === 'QA 自定义项目' && sh.name.startsWith('QA 自定义项目-'))); attempt++) await page.waitForTimeout(100)
  assert.ok(qaState.workbenchWrites.some(x => x.key === 'production' && x.payload.sheets.some(sh => sh.projectName === 'QA 自定义项目' && sh.name.startsWith('QA 自定义项目-'))), 'custom worksheet must persist with project name plus worksheet name')

  await page.locator('[data-view="s-pitch"]').click()
  await page.waitForSelector('#s-pitch:not([hidden]) [data-pitch-target]', { timeout: 15_000 })
  await page.waitForFunction(() => !!WB_CONFIG_CACHE.pitch && WB_CONFIG_CACHE.pitch.tracks.length >= 16, undefined, 
    { timeout: 5_000 })
  assert.ok(await page.evaluate(() => PITCH_FIELDS.length >= 44), 'pitch workspace must load at least all current external material fields')
  assert.ok(await page.evaluate(() => Object.keys(PITCH_ORGS).length >= 6), 'pitch workspace must load at least all current external organization records')
  await page.setViewportSize({ width: 390, height: 844 })
  const pitchMobileWidth = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, page: document.documentElement.scrollWidth }))
  assert.ok(pitchMobileWidth.page <= pitchMobileWidth.viewport + 1, 'pitch workspace must not create page-level horizontal overflow on mobile')
  await page.setViewportSize({ width: 1440, height: 1000 })
  assert.equal(await page.locator('[data-pitch-target]').inputValue(), '', 'pitch must default to the general brand option')
  assert.equal(await page.locator('[data-pitch-target] option').first().textContent(), '通用', 'brand dropdown must name the general option')
  assert.equal(await page.locator('[data-pitch-track]').inputValue(), '', 'pitch category must default to general')
  assert.equal(await page.locator('[data-pitch-track] option').first().textContent(), '通用', 'category dropdown must name the general option')
  assert.equal(await page.locator('[data-pitch-track]').isDisabled(), true, 'general materials must not require a named program')
  assert.ok(await page.locator('.pitch-material-card').count() > 0, 'general pitch template must be visible on entry')
  assert.equal(await page.locator('.pitch-material-card .pitch-index').first().textContent(), '1', 'general pitch numbering must start at one')
  assert.equal(await page.locator('#pitch-field-projectPlan textarea').count(), 0, 'project book/PDF file entries must be display-only')
  assert.equal(await page.locator('.pitch-material-card footer span').count(), 0, 'general materials without word limits must not display a generic limit notice')
  assert.equal(await page.locator('.pitch-material-card [data-pitch-count]').count(), 0, 'general materials without word limits must not display unnecessary word counters')
  assert.ok(await page.locator('.pitch-material-nav-item').count() > 0, 'general directory must list its material templates')
  await page.locator('[data-pitch-target]').selectOption('FIRST')
  await page.locator('[data-pitch-track]').selectOption({ label: 'FIRST电影长片创投会' })
  assert.ok(await page.locator('.pitch-material-card').count() > 0, 'choosing brand and category must reveal matching materials')
  assert.equal(await page.locator('#pitch-field-directorBio').count(), 0, 'specific programs must hide fields that belong only to the general template')
  assert.equal(await page.locator('.pitch-material-card .pitch-index').first().textContent(), '1', 'specific pitch numbering must restart at one')
  assert.match(await page.locator('#pitch-field-storyIntro footer').innerText(), /不超过60字/, 'a material with a defined word limit must display its specific limit prompt')
  assert.equal(await page.locator('#pitch-field-storyIntro [data-pitch-count]').count(), 1, 'a material with a defined word limit must retain its live word counter')
  await page.locator('[data-pitch-field="storyIntro"]').fill('QA 创投材料底稿')
  for (let attempt = 0; attempt < 35 && !qaState.workbenchWrites.some(x => x.key === 'pitch'); attempt++) await page.waitForTimeout(100)
  assert.ok(qaState.workbenchWrites.some(x => x.key === 'pitch'), 'selected pitch material must persist to the workbench after the shared debounce window')
  await page.locator('[data-pitch-action="save"]').click()
  await page.waitForSelector('#pitch-project-name', { timeout: 5_000 })
  await page.locator('#pitch-project-name').fill('QA 创投项目命名')
  let pitchSavePrompt = ''
  page.once('dialog', async dialog => { pitchSavePrompt = dialog.message(); await dialog.accept() })
  await page.locator('#pitch-name-confirm').click()
  assert.match(pitchSavePrompt, /每个专区保留最近1份备份/)
  assert.match(pitchSavePrompt, /30天/)
  assert.match(pitchSavePrompt, /当前工作区内容不会因此改变/)
  for (let attempt = 0; attempt < 35 && !qaState.workbenchWrites.some(x => x.key === 'pitch' && x.payload.projectTitle === 'QA 创投项目命名'); attempt++) await page.waitForTimeout(100)
  assert.ok(qaState.workbenchWrites.some(x => x.key === 'pitch' && x.payload.projectTitle === 'QA 创投项目命名'),
    'project naming must appear only after save and persist with the materials')

  // The independent storyboard workspace stores mixed scene and shot rows in both layouts.
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.locator('[data-view="s-storyboard"]').click()
  await page.waitForSelector('#s-storyboard:not([hidden])', { timeout: 15_000 })
  assert.ok(await page.locator('#sb-open').evaluate(node=>node.getBoundingClientRect().width) >= 80 && await page.locator('#sb-open').evaluate(node=>node.getBoundingClientRect().width) < 112, 'desktop storyboard start button must size to its label rather than a fixed minimum width')
  await page.setViewportSize({ width: 390, height: 844 })
  assert.ok(await page.locator('#sb-open').evaluate(node=>node.getBoundingClientRect().width) >= 340, 'mobile storyboard start button must use the full available row width')
  await page.setViewportSize({ width: 1440, height: 1000 })
  assert.equal(await page.locator('#sb-back').count(), 0, 'storyboard creation must not duplicate the top-level workspace navigation')
  await page.locator('#sb-project').selectOption('qa-project')
  await page.locator('#sb-layout-mode').selectOption('normal')
  await page.locator('#sb-open').click()
  await page.waitForSelector('#sb-work:not([hidden])', { timeout: 15_000 })
  assert.deepEqual(await page.locator('#sb-rows .sb-scene').first().locator('input,textarea,select').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label'))),
    ['场次','内外景','地点','时间','画幅','帧率'], 'first storyboard row must be the six-field scene bar')
  assert.equal(await page.locator('#sb-rows .sb-scene [aria-label="内外景"]').getAttribute('list'), 'sb-interiors', 'scene interior/exterior must be a normal editable text input with suggestions')
  assert.deepEqual(await page.locator('#sb-interiors option').evaluateAll(nodes => nodes.map(node => node.value)), ['内景', '外景'], 'scene interior/exterior must retain the original selectable choices')
  assert.equal(await page.locator('#sb-rows .sb-scene [aria-label="帧率"]').getAttribute('list'), 'sb-frame-rates', 'scene frame rate must be a normal editable text input with suggestions')
  assert.deepEqual(await page.locator('#sb-frame-rates option').evaluateAll(nodes => nodes.map(node => node.value)), ['12 fps','16 / 18 fps','23.976 fps / 24 fps','25 fps','29.97 fps / 30 fps','48 fps','50 fps','59.94 fps / 60 fps','120 fps','240 fps'], 'frame-rate suggestions must preserve every original choice')
  await page.locator('#sb-add').click()
  await page.waitForTimeout(1_200)
  assert.equal(qaState.materialCreates.length, 1, 'empty storyboard rows must not create a cloud material')
  assert.equal(await page.locator('#sb-rows .sb-scene').count(), 1, 'a new storyboard must begin with one scene bar')
  assert.equal(await page.locator('#sb-rows .sb-shot-entry').count(), 1, 'adding a shot must create one normal storyboard row')
  assert.deepEqual(await page.locator('#sb-rows .sb-shot-entry').first().locator('input,textarea,select').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label'))),
    ['场号','镜号','景别','运动方式','角度','画面内容','光线','声音','备注'], 'normal storyboard must include scene number before shot number')
  assert.equal(await page.locator('#sb-rows .sb-shot-entry [aria-label="场号"]').inputValue(), '1')
  assert.equal(await page.locator('#sb-rows .sb-shot-entry [aria-label="镜号"]').inputValue(), '01')
  assert.equal(await page.locator('#sb-rows .sb-shot-entry [aria-label="镜号"]').getAttribute('placeholder'), '镜号', 'first shot row must show its field hint')
  await page.locator('#sb-add').click()
  assert.equal(await page.locator('#sb-rows .sb-shot-entry').nth(1).locator('input,textarea').evaluateAll(nodes => nodes.filter(node => node.getAttribute('placeholder')).length), 0, 'later shot rows must not show field hints')
  await page.locator('#sb-rows .sb-scene [aria-label="内外景"]').fill('外景')
  await page.locator('#sb-rows .sb-scene [aria-label="帧率"]').fill('25 fps')
  await page.locator('#sb-rows .sb-scene [aria-label="地点"]').fill('旧矿区外沿')
  await page.locator('#sb-rows .sb-shot-entry [aria-label="画面内容"]').first().fill('镜头内容 QA')
  await page.locator('#sb-add-scene').click()
  await page.locator('#sb-add').click()
  assert.equal(await page.locator('#sb-rows .sb-scene').count(), 2, 'adding a scene must append a second red scene bar')
  assert.equal(await page.locator('#sb-rows .sb-scene').nth(1).locator('[aria-label="场次"]').inputValue(), '第2场', 'scene bars must be renumbered in their current order')
  assert.equal(await page.locator('#sb-rows .sb-shot-entry').last().locator('[aria-label="场号"]').inputValue(), '2', 'shots below a new scene must inherit its scene number')
  assert.equal(await page.locator('#sb-rows .sb-shot-entry').last().locator('[aria-label="镜号"]').inputValue(), '01', 'shot numbering must restart at 01 for each scene')
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await page.locator('#sb-rows .sb-cell > span').count(), 0, 'mobile storyboard fields must omit repeated captions')
  for (const width of [320, 360, 390, 430, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    assert.equal(await page.locator('#sb-back').count(),0,'storyboard must not render a duplicate return control at '+width+'px')
    const stripLayout = await page.locator('#sb-rows').evaluate(root => {
      const row = root.querySelector('.sb-shot-entry')
      const fields = row?.querySelector('.sb-strip-fields')
      const cells = Array.from(fields?.querySelectorAll('.sb-cell') || [])
      const tops = cells.map(cell => Math.round(cell.getBoundingClientRect().top))
      return {viewport:document.documentElement.clientWidth,document:document.documentElement.scrollWidth,rootWidth:root.clientWidth,rootScrollWidth:root.scrollWidth,rowWidth:row?.getBoundingClientRect().width||0,fieldCount:cells.length,fieldRows:new Set(tops).size,innerScroll:!!fields&&fields.scrollWidth>fields.clientWidth}
    })
    assert.ok(stripLayout.document <= stripLayout.viewport + 1, 'storyboard strips must not widen the page at '+width+'px')
    assert.equal(stripLayout.fieldCount,9,'normal storyboard must preserve all nine columns at '+width+'px')
    assert.equal(stripLayout.fieldRows,1,'normal storyboard fields must remain on one horizontal line at '+width+'px')
    if(width<=1024)assert.equal(stripLayout.innerScroll,true,'storyboard fields must scroll horizontally inside each row at '+width+'px')
    await page.screenshot({ path: 'artifacts/storyboard-work-' + width + '.png', fullPage: true })
  }
  await page.setViewportSize({ width: 1440, height: 1000 })
  assert.equal(await page.locator('#s-storyboard').evaluate(node => node.scrollWidth > node.clientWidth), false, 'storyboard workspace must not overflow horizontally')
  await page.waitForFunction(() => document.querySelector('#sb-status')?.textContent === '已同步', undefined,  { timeout: 10_000 })
  assert.equal(qaState.materialCreates.length, 2, 'the first meaningful storyboard entry must create one material')
  assert.equal(qaState.materialCreates[1].body.materialType, '分镜头创作')
  assert.equal(qaState.materialCreates[1].body.contentJson.v, 4, 'storyboard must persist the scene-aware schema version')
  assert.equal(qaState.materialCreates[1].body.contentJson.mode, 'normal')
  assert.equal(qaState.materialCreates[1].body.contentJson.l[0][0].type, 'scene')
  assert.equal(qaState.materialCreates[1].body.contentJson.l[0][0].values[1], '外景', 'scene type must persist from its editable input')
  assert.equal(qaState.materialCreates[1].body.contentJson.l[0][0].values[5], '25 fps', 'frame rate must persist from its editable input')
  assert.equal(qaState.materialCreates[1].body.contentJson.l[0][0].values[2], '旧矿区外沿', 'scene details must persist with the scene bar')
  assert.equal(qaState.materialCreates[1].body.contentJson.l[0][1].values[5], '镜头内容 QA', 'shot content must map to the correct normal field')
  await page.locator('#sb-export').click()
  assert.equal(await page.locator('#sb-export-xlsx').isVisible(), true, 'export menu must expose the Excel table action')
  assert.equal(await page.locator('#sb-export-docx').isVisible(), true, 'export menu must expose the Word action')
  assert.equal(await page.locator('#sb-export-pdf').isVisible(), true, 'export menu must expose the PDF/print action')
  await page.locator('#sb-export-cancel').click()
  let storyboardSavePrompt = ''
  page.once('dialog', async dialog => { storyboardSavePrompt = dialog.message(); await dialog.accept() })
  await page.locator('#sb-version').click()
  assert.match(storyboardSavePrompt, /最近1个版本/)
  assert.match(storyboardSavePrompt, /30天/)
  await page.locator('[data-view="s-home"]').click()
  await page.waitForSelector('#s-home:not([hidden])', { timeout: 15_000 })

  await page.locator('[data-view="s-storyboard"]').click()
  await page.waitForSelector('#s-storyboard:not([hidden])', { timeout: 15_000 })
  await page.locator('#sb-project').selectOption('__custom__')
  assert.equal(await page.locator('#sb-custom-name').count(), 0, 'storyboard setup must not expose an immediate custom project name field')
  assert.match(await page.locator('#sb-project option:checked').textContent(), /保存后命名/, 'custom project option must explain that naming happens after save')
  await page.locator('#sb-layout-mode').selectOption('industrial')
  await page.locator('#sb-open').click()
  await page.waitForSelector('#sb-work:not([hidden])', { timeout: 15_000 })
  await page.locator('#sb-add').click()
  assert.equal(await page.locator('#sb-rows .sb-shot-entry .sb-cell').count(), 23, 'industrial storyboard must expose all 23 specified shot fields, including scene number and shot number')
  assert.equal(await page.locator('#sb-rows .sb-shot-entry [aria-label="画面草图"]').isEditable(), false, 'industrial storyboard sketch field must remain visible but read-only')
  assert.equal(await page.locator('#sb-rows .sb-shot-entry [aria-label="画面草图"]').getAttribute('placeholder'), '画面草图，可导出后上传', 'industrial storyboard sketch field must show the export/upload instruction')
  assert.deepEqual(await page.locator('#sb-rows .sb-shot-entry').first().locator('input,textarea,select').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label'))),
    ['场号','镜号','画面草图','景别','机位','角度','视点','焦段','景深/焦点','运镜方式','辅助器材','时长','帧率','画面','动作与走位','对白/人声','音乐属性与进出点','环境音/拟音','主光与色调','剪辑','转场','导演意图','制片/服化道/VFX备注'], 'industrial storyboard fields must follow the requested production order')
  await page.locator('#sb-rows .sb-shot-entry [aria-label="动作与走位"]').fill('演员从门口走到窗边')
  await page.waitForFunction(() => document.querySelector('#sb-status')?.textContent === '已同步', undefined,  { timeout: 10_000 })
  const promptEvent = page.waitForEvent('dialog')
  const saveClick = page.locator('#sb-version').click()
  const namingDialog = await promptEvent
  assert.match(namingDialog.message(), /请为这个自定义分镜头项目命名/)
  const confirmationEvent = page.waitForEvent('dialog')
  await namingDialog.accept('QA 工业版分镜项目')
  const saveConfirmation = await confirmationEvent
  assert.match(saveConfirmation.message(), /最近1个版本/)
  await saveConfirmation.accept()
  await saveClick
  await page.waitForFunction(() => document.querySelector('#sb-project-title')?.textContent === 'QA 工业版分镜项目')
  assert.equal(await page.locator('#sb-project option:checked').textContent(), 'QA 工业版分镜项目 · 分镜头创作', 'custom project title must be persisted only after clicking save')
  assert.equal(qaState.materialCreates.length, 3, 'industrial storyboard must persist on its first meaningful edit')
  assert.equal(qaState.materialCreates[2].body.contentJson.mode, 'industrial')
  assert.equal(qaState.materialCreates[2].body.contentJson.l[0][1].values[14], '演员从门口走到窗边')
  await page.locator('[data-view="s-home"]').click()
  await page.waitForSelector('#s-home:not([hidden])', { timeout: 15_000 })

  for (const [view, selector] of [
    ['s-submissions', '#s-submissions'],
    ['s-festivals', '#s-festivals'],
    ['s-resources', '#s-resources'],
    ['s-achievements', '#s-achievements'],
  ]) {
    await page.locator('[data-view="' + view + '"]').click()
    await page.waitForSelector(selector + ':not([hidden])', { timeout: 15_000 })
  }  await page.locator('[data-view="s-submissions"]').click()
  const openCallBadge = page.locator('.submission-status.is-open').first()
  await openCallBadge.waitFor({state:'visible',timeout:5_000})
  const openCallGlow = await openCallBadge.evaluate(node=>({shadow:getComputedStyle(node).boxShadow,textShadow:getComputedStyle(node).textShadow,animation:getComputedStyle(node).animationName,color:getComputedStyle(node).color}))
  assert.notEqual(openCallGlow.shadow,'none','currently open submissions must retain a restrained green halo')
  assert.equal(openCallGlow.textShadow,'none','open status must avoid fluorescent text glow')
  assert.equal(openCallGlow.animation,'none','open status must remain constantly lit without blinking')
  assert.equal(openCallGlow.color,'rgb(224, 238, 226)','open status must use the brighter, low-saturation green text color')
  await page.locator('[data-view="s-resources"]').click()
  await page.waitForSelector('#resource-content .library-tabs', { timeout: 15_000 })
  const resourceSites = await page.locator('.library-inline-source').evaluateAll(nodes=>nodes.map(node=>new URL(node.href).hostname))
  assert.ok(await page.locator('.library-module-card .library-module-body .library-inline-source').count()>0,'module website links must appear inside the corresponding resource cards')
  assert.equal(await page.locator('.library-card-index,.library-index,.library-category-heading>span').count(),0,'library tabs, category headings and cards must not display serial numbers')
  assert.equal(new Set(resourceSites).size,resourceSites.length,'each reference website must appear only once in the library')
  assert.ok(resourceSites.filter(host=>/\.cn$/.test(host)).length>resourceSites.filter(host=>!/\.cn$/.test(host)).length,'Chinese professional and official sources must outnumber foreign websites')
  await page.locator('[data-library-tab="formatTools"]').click()
  assert.equal(await page.locator('#resource-content [data-panel="formatTools"] .library-module-card').count(),4,'format library must contain the four real screenplay forms supplied by the user')
  const realFormatText = await page.locator('#resource-content [data-panel="formatTools"]').textContent()
  for (const title of ['散文化 / 文学化的文学剧本','要素化的文学剧本（详列式）','场记式 / 分场标注格式','简洁 / 简明的对白本倾向','《小城之春》','《霸王别姬》','《牯岭街少年杀人事件》','《小武》']) assert.ok(realFormatText.includes(title),'format library must retain supplied source excerpt: '+title)
  assert.equal(realFormatText.includes('原创格式演示文本'),false,'format library must not display invented screenplay examples')
  assert.equal(await page.locator('#resource-content [data-panel="formatTools"] .library-template-download').count(),0,'real screenplay samples must not be replaced by invented downloadable templates')
  await page.locator('[data-view="s-festivals"]').click()
  await page.waitForSelector('#festival-content .festival-region-tabs', { timeout: 15_000 })
  assert.equal(await page.locator('.festival-category-filter, .festival-region-filter').count(), 0, 'festival catalogue must remove category and region selects')
  assert.equal(await page.locator('.festival-region-tab').count(), 8, 'festival catalogue must show all plus seven region tabs')
  await page.locator('.festival-region-tab[data-region="欧洲"]').click()
  assert.ok(await page.locator('#festival-content .festival-region').count() <= 1, 'selecting a region must show only that region')
  assert.equal(await page.locator('.festival-region-tab[data-region="欧洲"]').getAttribute('aria-pressed'), 'true')
  await page.locator('.festival-region-tab[data-region=""]').click()
  assert.ok(await page.locator('#festival-content .festival-region').count() > 1, 'the all tab must restore the full festival directory')
  await page.locator('[data-festival-id="golden-rooster"]').click()
  await page.waitForSelector('#festival-content .festival-edition-host .festival-edition', { timeout: 15_000 })
  assert.equal(await page.locator('#festival-content .festival-edition').count(), 1, 'festival archive must show only one selected edition')
  assert.match(await page.locator('.festival-edition-head h3').textContent(), /第39届/, 'festival archive must default to the latest edition')
  await page.locator('.festival-year-nav button[data-year="2025"]').click()
  assert.match(await page.locator('.festival-edition-head h3').textContent(), /第38届/, 'selecting a year must replace the archive with that edition')
  assert.equal(await page.locator('#festival-content .festival-edition').count(), 1, 'switching year must not append other editions')
  await page.locator('[data-view="s-achievements"]').click()
  for (const id of ['zhejiang-phoenix', 'hubei-golden-crane', 'jiangsu-arts-film']) {
    assert.equal(await page.locator('.achievement-trophy[data-award="' + id + '"]').count(), 1, 'provincial film award trophy must be visible: ' + id)
  }
  assert.equal(await page.evaluate(() => ACHIEVEMENT_AWARDS.filter(award => award.sourceUrl).length), 3, 'provincial award source URLs must remain available in structured data without explanatory sublabels in the trophy cabinet')
  await page.locator('.achievement-trophy[data-award="golden-rooster"]').click()
  await page.setViewportSize({ width: 390, height: 844 })
  const achievementModalBounds = await page.locator('#md .card').evaluate(node => { const r = node.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, height: r.height, viewport: window.innerHeight } })
  assert.ok(achievementModalBounds.top >= 0 && achievementModalBounds.bottom <= achievementModalBounds.viewport + 1 && achievementModalBounds.height < achievementModalBounds.viewport, 'mobile achievement editor must remain scrollable inside the viewport')
  assert.equal(await page.locator('#md .achievement-entry-actions [data-ach-close]').isVisible(), true, 'mobile achievement editor must always expose a reachable cancel action')
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.locator('[name="edition"]').fill('第三十九届')
  await page.locator('[name="category"]').fill('最佳导演')
  await page.locator('[name="work"]').fill('《QA测试作品》')
  await page.locator('#achievement-entry-form button[type="submit"]').click()
  await page.waitForSelector('.achievement-trophy.is-lit', { timeout: 5_000 })
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('sw_achievement_cabinet_v1:qa-user') || '{}')['golden-rooster'][0].work), '《QA测试作品》', 'achievement records must persist under the isolated account identity')
  assert.equal(qaState.workbench.achievements.records['golden-rooster'][0].work, '《QA测试作品》', 'achievement record must be written to the authenticated cloud workspace')
  await page.locator('.achievement-trophy[data-award="golden-rooster"]').click()
  await page.locator('[name="edition"]').fill('第四十届')
  await page.locator('[name="category"]').fill('最佳影片')
  await page.locator('[name="work"]').fill('《QA第二部作品》')
  await page.locator('#achievement-entry-form button[type="submit"]').click()
  await page.waitForFunction(() => document.querySelectorAll('.achievement-trophy[data-award="golden-rooster"]').length === 2)
  assert.equal(qaState.workbench.achievements.records['golden-rooster'].length, 2, 'each win must render and persist as its own trophy')
  await page.evaluate(() => { window.SW_STORAGE.removeItem('sw_achievement_cabinet_v1:qa-user'); window.ACHIEVEMENT_RECORDS_CACHE = null; window.ACHIEVEMENT_RECORDS_CACHE_USER = null })
  await page.locator('[data-view="s-achievements"]').click()
  await page.waitForSelector('.achievement-trophy.is-lit', { timeout: 10_000 })
  assert.equal(await page.locator('.achievement-trophy.is-lit .achievement-record').first().textContent().then(text => text.includes('《QA测试作品》')), true, 'achievement record must restore from cloud after clearing local cache')

  // Exercise every high-density workspace at phone, tablet and desktop widths.
  for (const [view, selector] of [
    ['s-home', '#s-home'],
    ['s-resources', '#s-resources'],
    ['s-production', '#s-production'],
    ['s-pitch', '#s-pitch'],
    ['s-storyboard', '#s-storyboard'],
    ['s-festivals', '#s-festivals'],
    ['s-achievements', '#s-achievements'],
    ['s-account', '#s-account'],
  ]) {
    await page.locator('[data-view="' + view + '"]').click()
    await page.waitForSelector(selector + ':not([hidden])', { timeout: 15_000 })
     await page.waitForFunction(() => document.body.classList.contains('paper-silk-active') &&
       document.querySelector('#paper-light-background')?.dataset.renderer === 'webgl' &&
       !document.querySelector('#paper-light-background').hidden)
    if (view === 's-production' && await page.locator('.wb-sheet-editor').count() === 0) {
      const firstTemplate = await page.locator('[data-wb-template] option').nth(1).getAttribute('value')
      assert.ok(firstTemplate, 'production must expose at least one template for the selected project category')
      await page.locator('[data-wb-template]').selectOption(firstTemplate)
      await page.waitForSelector('.wb-sheet-editor', { timeout: 5_000 })
    }
    if (view === 's-festivals') {
      await page.locator('.festival-name[data-festival-id="golden-rooster"]').click()
      await page.waitForSelector('#festival-content .festival-film-grid .festival-film', { timeout: 15_000 })
    }
    for (const width of [320, 360, 390, 430, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await page.waitForTimeout(100)
      const metrics = await page.locator(selector).evaluate(node => {
        const rect = node.getBoundingClientRect()
        return {
          viewport: document.documentElement.clientWidth,
          document: document.documentElement.scrollWidth,
          left: rect.left,
          right: rect.right,
          width: rect.width,
          clientWidth: node.clientWidth,
          scrollWidth: node.scrollWidth,
          overflowChildren: Array.from(node.querySelectorAll('*')).map(child => {
            const style = getComputedStyle(child)
            const box = child.getBoundingClientRect()
            return {
              tag: child.tagName.toLowerCase(),
              id: child.id,
              className: typeof child.className === 'string' ? child.className.slice(0, 100) : '',
              left: Math.round(box.left * 10) / 10,
              right: Math.round(box.right * 10) / 10,
              clientWidth: child.clientWidth,
              scrollWidth: child.scrollWidth,
              overflowX: style.overflowX,
              minWidth: style.minWidth,
            }
          }).filter(child => child.scrollWidth > child.clientWidth + 1 && !['auto', 'scroll'].includes(child.overflowX)).slice(0, 8),
        }
      })
      assert.ok(metrics.document <= metrics.viewport + 1,
        view + ' page overflow at ' + width + 'px: ' + JSON.stringify(metrics))
      assert.ok(metrics.left >= -1 && metrics.right <= width + 1,
        view + ' panel is clipped at ' + width + 'px: ' + JSON.stringify(metrics))
      assert.ok(metrics.scrollWidth <= metrics.clientWidth + 2,
        view + ' content overflows its panel at ' + width + 'px: ' + JSON.stringify(metrics))
      if (view === 's-festivals') {
        const filmLayout = await page.evaluate(() => {
          const grid = document.querySelector('#festival-content .festival-film-grid')
          const card = grid?.querySelector('.festival-film')
          if (!grid || !card) return null
          const gridRect = grid.getBoundingClientRect()
          const cardRect = card.getBoundingClientRect()
          const credits = card.querySelector('.festival-film-credits')
          return {
            ratio: cardRect.width / gridRect.width,
            awardTags: card.querySelectorAll('.festival-award-tags span').length,
            creditsColumns: credits ? getComputedStyle(credits).gridTemplateColumns.split(' ').length : 0,
            synopsis: !!card.querySelector('.festival-film-synopsis'),
            cardScroll: card.scrollWidth,
            cardClient: card.clientWidth,
          }
        })
        assert.ok(filmLayout, 'festival archive must render long-strip film records')
        const expectedRatio = 1
        assert.ok(Math.abs(filmLayout.ratio - expectedRatio) < 0.035,
          'festival film strip width must match its responsive density at ' + width + 'px: ' + JSON.stringify(filmLayout))
        assert.ok(filmLayout.awardTags > 0, 'festival film strip must show its award information')
        assert.ok(filmLayout.cardScroll <= filmLayout.cardClient + 1, 'festival film strip content must not overflow')
        assert.ok(filmLayout.creditsColumns >= 2, 'festival film credits must use horizontal space on desktop, tablet and mobile')
      }
      if (view === 's-production') {
        const productionLayout = await page.locator('.wb-sheet-editor').evaluateAll(editors => editors.map(editor => {
          const heading = editor.querySelector('.wb-sheet-heading')
          const title = heading?.querySelector('h2')
          const description = heading?.querySelector('p')
          const meta = Array.from(editor.querySelectorAll('.wb-meta-grid label'))
          const table = editor.querySelector('.wb-data-table')
          const wrap = editor.querySelector('.wb-table-wrap')
          const rows = Array.from(editor.querySelectorAll('.wb-data-table tbody tr[data-row]'))
          const guidanceRow = editor.querySelector('.wb-guidance-row')
          return {
            width: editor.clientWidth,
            scrollWidth: editor.scrollWidth,
            headingVisible: !!title && title.getBoundingClientRect().height > 0,
            descriptionVisible: !!description && description.getBoundingClientRect().height > 0,
            metaCount: meta.length,
            metaFields: Array.from(editor.querySelectorAll('.wb-meta-grid [data-meta]')).map(input => input.dataset.meta),
            metaVisible: meta.every(label => label.getBoundingClientRect().height > 0),
            tableVisible: !!table && table.getBoundingClientRect().height > 0,
            wrapWidth: wrap?.clientWidth || 0,
            wrapScrollWidth: wrap?.scrollWidth || 0,
            rowCount: rows.length,
            rowWidths: rows.map(row => row.getBoundingClientRect().width),
            rowDisplay: rows[0] ? getComputedStyle(rows[0]).display : '',
            guidanceRowDisplay: guidanceRow ? getComputedStyle(guidanceRow).display : '',
            cellCount: rows[0]?.querySelectorAll('td').length || 0,
            cellLabels: rows[0] ? Array.from(rows[0].querySelectorAll('td')).map(cell => getComputedStyle(cell, '::before').content) : [],
          }
        }))
        assert.equal(productionLayout.length, 1, 'production must render exactly one active worksheet editor')
        const sheet = productionLayout[0]
        assert.ok(sheet.headingVisible && sheet.descriptionVisible,
          'production worksheet must retain its title and template explanation at ' + width + 'px')
        assert.equal(sheet.metaCount, 2, 'production worksheet must retain only form date and preparer metadata')
        assert.deepEqual(sheet.metaFields, ['date', 'preparedBy'], 'production worksheet metadata must expose only the date and compiler fields')
        assert.ok(sheet.metaVisible && sheet.tableVisible && sheet.rowCount > 0,
          'production worksheet must retain readable metadata and table rows at ' + width + 'px')
        assert.ok(sheet.width > 0 && sheet.scrollWidth <= sheet.width + 1,
          'production worksheet shell must not clip its own content at ' + width + 'px')
        assert.ok(sheet.rowWidths.every(rowWidth => rowWidth > 0),
          'production worksheet rows must remain laid out at ' + width + 'px')
        if (width <= 760) {
          assert.equal(sheet.guidanceRowDisplay, 'flex',
            'the guidance row must remain a horizontally scrollable hint strip on mobile at ' + width + 'px')
          assert.equal(sheet.rowDisplay, 'grid',
            'production table rows must become compact field cards on mobile at ' + width + 'px')
          assert.ok(sheet.cellLabels.every(label => label && label !== 'none'),
            'mobile production fields must expose their column labels at ' + width + 'px')
          assert.ok(sheet.rowWidths.every(rowWidth => rowWidth <= sheet.width + 1),
            'mobile production field cards must fit the editor width at ' + width + 'px')
          const actionMetrics = await page.locator('#s-production .production-sheet-actions').evaluate(node => {
            const rect = node.getBoundingClientRect()
            const buttons = Array.from(node.querySelectorAll('button'))
            return {
              display: getComputedStyle(node).display,
              width: node.clientWidth,
              scrollWidth: node.scrollWidth,
              buttons: buttons.map(button => {
                const box = button.getBoundingClientRect()
                return { visible: box.width > 0 && box.height > 0, left: box.left, right: box.right }
              }),
              statusVisible: !!node.querySelector('.wb-save-status') && node.querySelector('.wb-save-status').getBoundingClientRect().height > 0,
              left: rect.left,
              right: rect.right,
            }
          })
          assert.equal(actionMetrics.display, 'grid',
            'mobile production actions must use a visible grid instead of a clipped horizontal strip')
          assert.equal(actionMetrics.buttons.length, 5, 'all five production actions must remain present')
          assert.ok(actionMetrics.buttons.every(button => button.visible &&
            button.left >= actionMetrics.left - 1 && button.right <= actionMetrics.right + 1),
            'all production actions must be visible inside the mobile action area')
          assert.ok(actionMetrics.scrollWidth <= actionMetrics.width + 1 && actionMetrics.statusVisible,
            'mobile production action area and cloud status must fit without horizontal scrolling')
        } else {
          assert.ok(sheet.wrapWidth > 0 && sheet.wrapScrollWidth >= sheet.wrapWidth,
            'desktop production table must remain inside its table viewport at ' + width + 'px')
        }
      }
      if (view === 's-pitch' && width <= 760) {
        const toolbarMetrics = await page.locator('#s-pitch .pitch-toolbar').evaluate(toolbar => {
          const fields = toolbar.querySelector('.pitch-toolbar-fields')
          const actions = toolbar.querySelector('.pitch-toolbar-actions')
          const bounds = node => {
            const rect = node.getBoundingClientRect()
            return { left: rect.left, right: rect.right, width: rect.width, height: rect.height }
          }
          return {
            fieldDisplay: getComputedStyle(fields).display,
            fieldColumns: getComputedStyle(fields).gridTemplateColumns.split(' ').length,
            labels: Array.from(fields.querySelectorAll(':scope > label')).map(bounds),
            fields: bounds(fields),
            actionWidth: actions.clientWidth,
            actionScrollWidth: actions.scrollWidth,
            buttons: Array.from(actions.querySelectorAll('button')).map(button => ({ ...bounds(button), top: button.getBoundingClientRect().top, visible: button.getBoundingClientRect().height > 0 })),
            actionColumns: getComputedStyle(actions).gridTemplateColumns.split(' ').length,
            actionBounds: bounds(actions),
          }
        })
        assert.equal(toolbarMetrics.fieldDisplay, 'grid',
          'mobile pitch filters must stack vertically instead of becoming a clipped horizontal strip')
        assert.equal(toolbarMetrics.fieldColumns, 1, 'mobile pitch filters must use one column')
        assert.equal(toolbarMetrics.labels.length, 2, 'only the brand and category pitch filters must remain present')
        assert.ok(toolbarMetrics.labels.every(label => label.width > 0 &&
          label.left >= toolbarMetrics.fields.left - 1 && label.right <= toolbarMetrics.fields.right + 1),
          'all pitch filters must fit inside the mobile toolbar')
        assert.equal(toolbarMetrics.buttons.length, 4, 'mobile pitch toolbar must show save, Word export, print and history actions')
        assert.equal(toolbarMetrics.actionColumns, 2, 'pitch actions must use two columns')
        assert.equal(new Set(toolbarMetrics.buttons.map(button => Math.round(button.top))).size, 2, 'pitch actions must occupy exactly two rows')
        assert.ok(toolbarMetrics.buttons.every(button => button.visible &&
          button.left >= toolbarMetrics.actionBounds.left - 1 && button.right <= toolbarMetrics.actionBounds.right + 1),
          'all pitch actions must be visible inside the mobile toolbar')
        assert.ok(toolbarMetrics.actionScrollWidth <= toolbarMetrics.actionWidth + 1,
          'mobile pitch actions must not require horizontal scrolling')
      }
      if (view === 's-pitch') {
        const pitchCards = await page.locator('.pitch-material-card').evaluateAll(cards => cards.map(card => {
          const cardRect = card.getBoundingClientRect()
          const parts = Array.from(card.querySelectorAll('header,h3,p,textarea,.pitch-readonly,footer'))
          const outside = parts.filter(part => {
            const rect = part.getBoundingClientRect()
            return rect.width > 0 && (rect.left < cardRect.left - 1 || rect.right > cardRect.right + 1)
          }).map(part => part.className || part.tagName.toLowerCase())
          const editor = card.querySelector('textarea')
          const title = card.querySelector('h3')
          const description = card.querySelector('header p')
          const footer = card.querySelector('footer')
          return {
            title: !!title && title.getBoundingClientRect().height > 0,
            description: !!description && description.getBoundingClientRect().height > 0,
            footer: !!footer && footer.getBoundingClientRect().height > 0,
            editorHeight: editor?.getBoundingClientRect().height || 0,
            cardWidth: card.clientWidth,
            cardScrollWidth: card.scrollWidth,
            outside,
          }
        }))
        assert.ok(pitchCards.length > 0, 'pitch workspace must render actual material cards')
        for (const [index, card] of pitchCards.entries()) {
          assert.ok(card.title && card.description && card.footer,
            'pitch material card ' + index + ' must preserve title, explanation and requirement/count hierarchy at ' + width + 'px')
          assert.ok(card.cardWidth > 0 && card.cardScrollWidth <= card.cardWidth + 1,
            'pitch material card ' + index + ' must not clip its own content at ' + width + 'px')
          assert.deepEqual(card.outside, [],
            'pitch material card ' + index + ' child content must stay within its card at ' + width + 'px')
          if (card.editorHeight) assert.ok(card.editorHeight >= 90,
            'pitch writing area must remain practically usable at ' + width + 'px')
        }
        const navMetrics = await page.locator('.pitch-material-nav').evaluate(node => ({
          width: node.clientWidth,
          scrollWidth: node.scrollWidth,
          itemCount: node.querySelectorAll('.pitch-material-nav-item').length,
          itemHeight: node.querySelector('.pitch-material-nav-item')?.getBoundingClientRect().height || 0,
        }))
        assert.ok(navMetrics.itemCount > 0 && navMetrics.itemHeight >= 30,
          'pitch material directory must remain readable and touchable at ' + width + 'px')
        assert.ok(navMetrics.scrollWidth <= navMetrics.width + 1 || width <= 760,
          'desktop pitch directory must not overflow its column')
      }
      await page.screenshot({ path: 'artifacts/' + view + '-' + width + '-responsive.png', fullPage: true })
      if (view === 's-achievements') {
        const trophyLayout = await page.locator('.achievement-trophy-grid').evaluateAll(grids => grids.map(grid => ({
          columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
          cards: Array.from(grid.querySelectorAll('.achievement-trophy')).map(card => {
            const rect = card.getBoundingClientRect()
            const title = card.querySelector(':scope > b')
            return {
              width: rect.width,
              height: rect.height,
              titleVisible: !!title && title.getBoundingClientRect().height > 0,
              scrollWidth: card.scrollWidth,
              clientWidth: card.clientWidth,
            }
          }),
        })))
        assert.ok(trophyLayout.length > 0, 'achievement cabinet must render grouped award cards')
        for (const group of trophyLayout) {
          assert.equal(group.columns, width <= 380 ? 1 : width <= 700 ? 2 : width <= 1000 ? 3 : 4,
            'achievement cabinet must use the intended responsive column count at ' + width + 'px')
          assert.ok(group.cards.length > 0, 'each achievement group must contain award cards')
          for (const [index, card] of group.cards.entries()) {
            assert.ok(card.width > 0 && card.height >= 200 && card.titleVisible,
              'achievement card ' + index + ' must retain its trophy and formal title at ' + width + 'px')
            assert.ok(card.scrollWidth <= card.clientWidth + 1,
              'achievement card ' + index + ' must not clip long award names at ' + width + 'px')
          }
        }
      }
    }
    await page.screenshot({ path: 'artifacts/' + view + '-responsive.png', fullPage: true })
  }

  const railMarkers = await page.evaluate(() => ({
    paper: getComputedStyle(document.querySelector('#skin-switch'), '::before').content,
    logout: getComputedStyle(document.querySelector('#lo'), '::before').content,
    paperRect: document.querySelector('#skin-switch').getBoundingClientRect().toJSON(),
    logoutRect: document.querySelector('#lo').getBoundingClientRect().toJSON(),
  }))
  assert.ok(['none','normal'].includes(railMarkers.paper) && ['none','normal'].includes(railMarkers.logout),
    'paper and logout must not render recording indicators')
  assert.ok(Math.abs(railMarkers.paperRect.left - railMarkers.logoutRect.left) < 1 &&
    Math.abs(railMarkers.paperRect.width - railMarkers.logoutRect.width) < 1,
    'paper and logout controls must align to the same rail width')
  assert.deepEqual(pageErrors, [], 'the authenticated app must not emit uncaught page errors')
  console.log('Browser QA passed: isolated login, lazy templates, first-write persistence, paper skin, mobile spacing, production/pitch defaults and workspace navigation.')
} catch (error) {
  console.error('Isolated browser QA request trace:', JSON.stringify(qaState.requests))
  console.error('Isolated browser QA response trace:', JSON.stringify(qaState.responses))
  if (browser) {
    const pages = browser.contexts().flatMap(context => context.pages())
    if (pages[0]) await pages[0].screenshot({ path: 'artifacts/browser-failure.png', fullPage: true }).catch(() => {})
  }
  throw error
} finally {
  if (browser) await browser.close()
  server.kill('SIGTERM')
}
