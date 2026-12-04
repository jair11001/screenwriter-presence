import { chromium } from 'playwright'

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({ headless: true })
const failures = []

async function verifyProductionMotion(viewport) {
  const page = await browser.newPage({ viewport })
  page.on('pageerror', error => failures.push(`[${viewport.name}-motion] ${error.message}`))
  const response = await page.goto(baseURL, { waitUntil: 'networkidle' })
  if (!response?.ok()) throw new Error(`[${viewport.name}] 生产首页 HTTP 状态异常：${response?.status()}`)
  await page.locator('.auth-brand-panel[data-m="stage"]').waitFor()
  await page.locator('canvas[data-m-smoke]').waitFor()
  await page.locator('.auth-brand-story h1[data-m="ink"]').waitFor()
  await page.locator('.auth-submit[data-m="magnet"][data-m-press]').waitFor()
  const loaded = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim() !== '')
  if (!loaded) throw new Error(`[${viewport.name}] 正式页面没有加载 motion-kit.css`)
  await page.screenshot({ path: `artifacts/production-auth-motion-${viewport.name}.png`, fullPage: true })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const visible = await page.locator('.auth-brand-story h1').evaluate(el => getComputedStyle(el).opacity)
  if (visible !== '1') throw new Error(`[${viewport.name}] 减少动态效果时标题不可见`)
  await page.close()
}

async function verifyAuthentication(viewport) {
  const page = await browser.newPage({ viewport })
  page.on('pageerror', error => failures.push(`[${viewport.name}] ${error.message}`))
  const response = await page.goto(baseURL, { waitUntil: 'networkidle' })
  if (!response?.ok()) throw new Error(`[${viewport.name}] 页面 HTTP 状态异常：${response?.status()}`)

  await page.route('**/api/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const json = (body, status = 200) => route.fulfill({
      status, contentType: 'application/json', body: JSON.stringify(body),
    })
    if (path === '/api/auth/login' && request.method() === 'POST') {
      const body = request.postDataJSON()
      if (body.password !== 'test-password') return json({ error: '邮箱或密码不正确' }, 401)
      return json({ user: { id: 'qa-user', email: 'qa@example.com' }, token: 'qa-login-token' })
    }
    if (path === '/api/projects' && request.method() === 'GET') return json({ projects: [] })
    return json({ error: `Unexpected authentication QA request: ${request.method()} ${path}` }, 404)
  })

  await page.locator('#root > *').waitFor({ state: 'visible', timeout: 15000 })
  await page.getByRole('heading', { name: /继续你的创作/ }).waitFor()
  await page.getByLabel(/邮箱地址/).fill('qa@example.com')
  await page.locator('#auth-password').fill('test-password')
  await page.getByRole('tab', { name: '注册' }).click()
  await page.getByRole('heading', { name: /开启新的创作/ }).waitFor()
  if (await page.locator('#auth-password').getAttribute('minlength') !== '10') {
    throw new Error(`[${viewport.name}] 注册密码长度约束未生效`)
  }
  await page.getByRole('tab', { name: '登录' }).click()
  await page.getByRole('heading', { name: /继续你的创作/ }).waitFor()
  await page.locator('#auth-password').fill('wrong-password')
  await page.getByRole('button', { name: /登录并进入创作空间/ }).click()
  await page.getByRole('alert').getByText('邮箱或密码不正确').waitFor()
  await page.locator('#auth-password').fill('test-password')
  const loginResponse = page.waitForResponse(response =>
    response.url().endsWith('/api/auth/login') && response.request().method() === 'POST' &&
    response.request().postData()?.includes('test-password'),
  )
  await page.getByRole('button', { name: /登录并进入创作空间/ }).click()
  const loginResult = await loginResponse
  if (!loginResult.ok()) throw new Error(`[${viewport.name}] 有效凭据登录请求失败：${loginResult.status()}`)
  await page.locator('.concept-desk .topline').waitFor({ state: 'visible', timeout: 15000 })
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
  if (overflow) throw new Error(`[${viewport.name}] 页面出现横向溢出`)
  await page.screenshot({ path: `artifacts/auth-${viewport.name}.png`, fullPage: true })
  await page.screenshot({ path: `artifacts/authenticated-desk-${viewport.name}.png`, fullPage: true })
  await page.close()
}

async function verifyPlotThreadWorkflow(viewport) {
  const projectId = 'project-1'
  const characterId = '11111111-1111-4111-8111-111111111111'
  const plantedSceneId = '22222222-2222-4222-8222-222222222222'
  const payoffSceneId = '33333333-3333-4333-8333-333333333333'
  const threadId = '44444444-4444-4444-8444-444444444444'
  let threads = []

  const project = {
    id: projectId, title: '浏览器验收项目', project_type: '电视剧',
    status: '开发中', target_words: 10000, updated_at: '2026-12-04T00:00:00.000Z',
  }
  let characters = [{ id: characterId, name: '林青', identity: '主人公' }]
  const scenes = [
    { id: plantedSceneId, project_id: projectId, episode_id: null, episode_number: 1, scene_number: '1-01', heading: '日 外 · 老宅门口', location: '老宅门口', characters: ['林青'], content_json: {}, plain_text: '', updated_at: '2026-12-04T00:00:00.000Z' },
    { id: payoffSceneId, project_id: projectId, episode_id: null, episode_number: 2, scene_number: '2-06', heading: '夜 内 · 地下室', location: '地下室', characters: ['林青'], content_json: {}, plain_text: '', updated_at: '2026-12-04T00:00:00.000Z' },
  ]
  const material = {
    id: 'material-1', material_type: '选题策划', title: '选题策划',
    content_json: { html: '<p></p>' }, plain_text: '', target_min_words: null,
    target_max_words: 10000, status: '创作中', updated_at: '2026-12-04T00:00:00.000Z',
  }
  let cloudMaterial = material

  const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height } })
  const autosaveLogs = []
  page.on('console', message => { if (message.text().includes('[material-autosave]')) autosaveLogs.push(message.text()) })
  page.on('pageerror', error => failures.push(`[${viewport.name}-workflow] ${error.message}`))
  page.on('dialog', dialog => { failures.push(`[${viewport.name}-workflow] unexpected native dialog: ${dialog.type()}`); void dialog.dismiss() })
  await page.addInitScript(() => localStorage.setItem('screenwriter-presence-token', 'qa-token'))
  await page.route('**/api/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const method = request.method()
    const json = (body, status = 200) => route.fulfill({
      status, contentType: 'application/json', body: JSON.stringify(body),
    })

    if (path === '/api/auth/me') return json({ user: { id: 'user-1', email: 'qa@example.com' } })
    if (path === '/api/projects' && method === 'GET') return json({ projects: [project] })
    if (path === `/api/projects/${projectId}/materials` && method === 'GET') return json({ materials: [cloudMaterial] })
    if (path === '/api/materials/material-1' && method === 'PATCH') {
      cloudMaterial = { ...material, content_json: { html: '<p>云端最新稿</p>' }, plain_text: '云端最新稿', updated_at: '2026-12-04T00:05:00.000Z' }
      return json({ error: '材料已在其他位置更新，请先处理版本冲突' }, 409)
    }
    if (path === `/api/projects/${projectId}/materials` && method === 'POST') {
      const body = request.postDataJSON()
      const created = { ...material, id: 'material-' + body.materialType, material_type: body.materialType, title: body.title }
      return json({ material: created }, 201)
    }
    if (path === `/api/projects/${projectId}/plot-threads` && method === 'GET') return json({ threads })
    if (path === `/api/projects/${projectId}/characters` && method === 'GET') return json({ characters })
    if (path === `/api/projects/${projectId}/characters` && method === 'POST') {
      const body = request.postDataJSON()
      const created = { id: '55555555-5555-4555-8555-555555555555', name: body.name }
      characters = [...characters, created]
      return json({ character: created }, 201)
    }
    if (path === `/api/projects/${projectId}/character-relations`) return json({ relations: [] })
    if (path === `/api/projects/${projectId}/screenplay-scenes`) return json({ scenes })
    if (path === `/api/projects/${projectId}/plot-threads` && method === 'POST') {
      const body = request.postDataJSON()
      const thread = {
        id: threadId, title: body.title, description: body.description,
        character_id: body.characterId, planted_scene_id: body.plantedSceneId,
        expected_payoff_scene_id: body.expectedPayoffSceneId,
        actual_payoff_scene_id: body.actualPayoffSceneId,
        status: '待回收', notes: '', updated_at: '2026-12-04T00:00:00.000Z',
      }
      threads = [thread, ...threads]
      return json({ thread }, 201)
    }
    if (path === `/api/plot-threads/${threadId}` && method === 'PATCH') {
      const body = request.postDataJSON()
      const current = threads.find(item => item.id === threadId)
      const fields = {
        characterId: 'character_id',
        plantedSceneId: 'planted_scene_id',
        expectedPayoffSceneId: 'expected_payoff_scene_id',
        actualPayoffSceneId: 'actual_payoff_scene_id',
      }
      for (const [key, value] of Object.entries(body)) {
        current[key === 'status' ? 'status' : fields[key] ?? key] = value
      }
      current.updated_at = '2026-12-04T00:01:00.000Z'
      return json({ thread: current })
    }
    if (path === `/api/plot-threads/${threadId}` && method === 'DELETE') {
      threads = threads.filter(item => item.id !== threadId)
      return json({ ok: true })
    }
    return json({ error: `Unexpected QA request: ${method} ${path}` }, 404)
  })

  await page.goto(baseURL, { waitUntil: 'networkidle' })
  await page.locator('.concept-desk .topline').waitFor({ state: 'visible' })
  await page.locator('.concept-desk .continue').waitFor({ state: 'visible' })
  await page.locator('.concept-desk .project-card').first().waitFor({ state: 'visible' })
  const dashboardTheme = await page.locator('.dashboard-shell').evaluate(el => {
    const style = getComputedStyle(el)
    return style.backgroundColor === 'rgb(14, 20, 17)' && style.color !== ''
  })
  if (!dashboardTheme) throw new Error(`[${viewport.name}] 正式工作台夜场主题未应用`)
  if (await page.locator('.dashboard-shell > .sidebar').isVisible()) throw new Error(`[${viewport.name}] 旧版侧边栏仍显示`)
  await page.screenshot({ path: `artifacts/production-dashboard-${viewport.name}.png`, fullPage: true })
  await page.locator('.concept-desk .project-card').first().click()
  await page.locator('.script-prose').waitFor({ state: 'visible' })
  await page.locator('.sw-paper-scroll[data-material-ready="true"]').waitFor({ state: 'visible' })
  const editorSurface = page.locator('.script-prose[contenteditable="true"]')
  await editorSurface.waitFor({ state: 'visible' })
  const paper = page.locator('.sw-paper-scroll')
  // Let material hydration, local-draft recovery and the save-suppression release settle
  // before taking the baseline; otherwise the hydration revision can be mistaken for typing.
  await page.waitForTimeout(500)
  const revisionBeforeEdit = Number(await paper.getAttribute('data-editor-revision') || 0)
  const conflictRequest = page.waitForResponse(response => response.url().includes('/api/materials/material-1') && response.request().method() === 'PATCH', { timeout: 15000 })
  await editorSurface.click()
  await editorSurface.press('Control+A')
  await editorSurface.pressSequentially('本地冲突稿')
  await page.waitForFunction(() => document.querySelector('.script-prose')?.textContent?.includes('本地冲突稿'))
  await page.waitForFunction(
    previous => Number(document.querySelector('.sw-paper-scroll')?.getAttribute('data-editor-revision') || 0) > previous,
    revisionBeforeEdit,
    { timeout: 5000 },
  ).catch(() => { throw new Error('编辑器文本已变化，但 Tiptap onUpdate 未推动 editorRevision；自动保存未被触发') })
  const conflictResponse = await conflictRequest.catch(async error => {
    const debug = await paper.getAttribute('data-save-debug')
    const state = await paper.getAttribute('data-save-state')
    throw new Error(`自动保存未发出 PATCH。运行时诊断：${debug}；保存状态：${state}；浏览器日志：${autosaveLogs.join(' || ')}；原始错误：${error.message}`)
  })
  if (conflictResponse.status() !== 409) throw new Error(`材料冲突场景未按预期返回 409，实际为 ${conflictResponse.status()}：${conflictResponse.url()}`)
  await page.locator('.material-conflict-panel').waitFor()
  await page.locator('.material-conflict-panel').getByRole('button', { name: '载入云端版本' }).click()
  await page.locator('.app-dialog').getByRole('button', { name: '载入云端版本' }).click()
  await page.waitForFunction(() => document.querySelector('.script-prose')?.textContent === '云端最新稿')
  await page.waitForFunction(() => document.querySelector('.sw-save-state')?.textContent?.includes('已同步'))
  if (await page.locator('.material-conflict-panel').count()) throw new Error('载入云端版本后冲突提示未清除')
  if (await page.locator('.global-notice').filter({ hasText: '材料已在其他位置更新' }).count()) throw new Error('冲突解决后仍显示过期错误通知')
  for (const tab of ['场景','页面','辅助','版本']) {
    await page.getByRole('button', { name: tab, exact: true }).click()
    await page.locator('.sw-inspector-body').waitFor({ state: 'visible' })
  }
  await page.screenshot({ path: `artifacts/production-editor-studio-${viewport.name}.png`, fullPage: true })
  await page.getByRole('button', { name: '人物资料' }).click()
  await page.getByRole('heading', { name: '人物资料库' }).waitFor()
  await page.getByRole('button', { name: '新增人物' }).click()
  await page.locator('.app-dialog input').fill('测试人物')
  await page.getByRole('button', { name: '建立人物' }).click()
  await page.getByRole('heading', { name: '测试人物' }).waitFor()

  await page.getByRole('button', { name: '伏笔追踪' }).click()
  await page.getByRole('heading', { name: '伏笔与情节线索' }).waitFor()

  await page.getByPlaceholder(/伏笔名称/).fill('老照片上的日期')
  await page.getByPlaceholder(/伏笔内容与叙事作用/).fill('人物发现照片日期与案发日期矛盾')
  await page.getByLabel('关联人物').first().selectOption(characterId)
  await page.getByLabel('埋设场次').first().selectOption(plantedSceneId)
  await page.getByLabel('预期回收场次').first().selectOption(payoffSceneId)
  await page.getByRole('button', { name: '新增伏笔' }).click()

  await page.getByRole('heading', { name: '老照片上的日期' }).waitFor()
  await page.getByRole('status').getByText('伏笔已建立').waitFor()
  const createdCard = page.locator('.thread-card').filter({ has: page.getByRole('heading', { name: '老照片上的日期' }) })
  await createdCard.locator('.thread-link-summary span').filter({ hasText: '林青' }).waitFor()
  await createdCard.locator('.thread-link-summary span').filter({ hasText: '1-01' }).waitFor()
  if (threads.length !== 1 || threads[0].character_id !== characterId ||
      threads[0].planted_scene_id !== plantedSceneId ||
      threads[0].expected_payoff_scene_id !== payoffSceneId) {
    throw new Error('新建伏笔时人物、埋设场次或预期回收场次未提交')
  }

  const card = page.locator('.thread-card').filter({ has: page.getByRole('heading', { name: '老照片上的日期' }) })
  const statusUpdate = page.waitForResponse(response => response.url().includes(`/api/plot-threads/${threadId}`) && response.request().method() === 'PATCH')
  await card.getByLabel('当前状态').selectOption('已回收')
  const statusResponse = await statusUpdate
  if (!statusResponse.ok()) throw new Error('伏笔状态更新 API 请求失败')
  await page.waitForFunction(() => document.querySelector('.thread-card .thread-status-row select')?.value === '已回收')
  if (threads[0].status !== '已回收') throw new Error('伏笔状态没有持久化到 API')

  await page.reload({ waitUntil: 'networkidle' })
  await page.getByRole('button', { name: '伏笔追踪' }).click()
  await page.getByRole('heading', { name: '老照片上的日期' }).waitFor()
  const persistedCard = page.locator('.thread-card').filter({ has: page.getByRole('heading', { name: '老照片上的日期' }) })
  if (await persistedCard.getByLabel('当前状态').inputValue() !== '已回收') {
    throw new Error('刷新后伏笔状态没有恢复')
  }
  if (await persistedCard.locator('select').nth(0).inputValue() !== characterId ||
      await persistedCard.locator('select').nth(1).inputValue() !== plantedSceneId ||
      await persistedCard.locator('select').nth(2).inputValue() !== payoffSceneId) {
    throw new Error('刷新后伏笔关联没有恢复')
  }

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
  if (overflow) throw new Error(`[${viewport.name}] 伏笔工作区出现横向溢出`)
  await page.screenshot({ path: `artifacts/plot-thread-workflow-${viewport.name}.png`, fullPage: true })
  await persistedCard.getByRole('button', { name: '删除伏笔' }).click()
  await page.getByRole('heading', { name: '删除伏笔记录' }).waitFor()
  await page.locator('.app-dialog').getByRole('button', { name: '删除伏笔', exact: true }).click()
  await page.locator('.thread-card').waitFor({ state: 'detached' })
  if (threads.length !== 0) throw new Error('删除伏笔后列表没有同步更新')
  await page.close()
}

try {
  for (const viewport of [{ width: 1440, height: 960, name: 'desktop' }, { width: 390, height: 844, name: 'mobile' }]) {
    await verifyProductionMotion(viewport)
    await verifyAuthentication(viewport)
  }
  for (const viewport of [{ width: 1440, height: 960, name: 'desktop' }, { width: 390, height: 844, name: 'mobile' }]) {
    await verifyPlotThreadWorkflow(viewport)
  }
  if (failures.length) throw new Error(failures.join('\n'))
  console.log('Browser checks passed: desktop/mobile production motion integration, reduced-motion fallback, registration constraints, rejected and successful login flows, authenticated dashboard entry, material conflict recovery, responsive workflow navigation, plot thread creation, linked references, status persistence, reload recovery and overflow.')
} finally {
  await browser.close()
}
