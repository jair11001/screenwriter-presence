import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({ headless: true })
const failures = []

async function verifyProductionWorkspace(viewport) {
  const materialId = '11111111-1111-4111-8111-111111111111'
  const initialUpdatedAt = '2026-12-04T00:00:00.000Z'
  let savedMaterial = {
    id: materialId, material_type: '选题策划', title: '选题策划',
    content_json: { v: 2, k: 'pitch', f: ['原始题材', '', '', '', ''], l: [] },
    plain_text: '原始题材', target_min_words: null, target_max_words: null,
    status: '创作中', updated_at: initialUpdatedAt,
  }
  const relationMaterial = {
    id: '22222222-2222-4222-8222-222222222222', material_type: '人物关系表', title: '人物关系表',
    content_json: null, plain_text: '', target_min_words: null, target_max_words: null,
    status: '创作中', updated_at: initialUpdatedAt,
  }
  const revisionRows = []
  const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height } })
  page.on('pageerror', error => failures.push(`[${viewport.name}] ${error.message}`))
  page.on('console', message => {
    if (message.type() === 'error') failures.push(`[${viewport.name}] console: ${message.text()}`)
  })
  page.on('dialog', dialog => { failures.push(`[${viewport.name}] unexpected dialog: ${dialog.type()}`); void dialog.dismiss() })
  await page.route('**/api/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const method = request.method()
    const json = (body, status = 200) => route.fulfill({
      status, contentType: 'application/json', body: JSON.stringify(body),
    })
    if (path === '/api/auth/login' && method === 'POST') {
      const body = request.postDataJSON()
      if (body.email !== 'qa@example.com' || body.password !== 'test-password') return json({ error: '邮箱或密码不正确' }, 401)
      return json({ user: { id: 'qa-user', email: body.email }, token: 'qa-production-adapter-token' })
    }
    if (path === '/api/auth/me' && method === 'GET') {
      if (request.headers().authorization !== 'Bearer qa-production-adapter-token') return json({ error: '登录状态已失效' }, 401)
      return json({ user: { id: 'qa-user', email: 'qa@example.com' } })
    }
    if (path === '/api/projects' && method === 'GET') return json({ projects: [{
      id: 'project-1', title: '浏览器验收项目', project_type: '电影',
      status: '创作中', target_words: 10000, updated_at: initialUpdatedAt,
    }] })
    if (path === '/api/projects/project-1/materials' && method === 'GET') return json({ materials: [savedMaterial, relationMaterial] })
    if (path === '/api/materials/' + materialId && method === 'PATCH') {
      const body = request.postDataJSON()
      if (!body.contentJson || body.contentJson.v !== 2 || body.expectedUpdatedAt !== savedMaterial.updated_at) {
        return json({ error: '保存请求缺少结构化正文或版本校验' }, 400)
      }
      savedMaterial = { ...savedMaterial, content_json: body.contentJson, plain_text: body.plainText, updated_at: '2026-12-04T00:01:00.000Z' }
      return json({ material: savedMaterial })
    }
    if (path === '/api/materials/' + materialId + '/revisions' && method === 'GET') return json({ revisions: revisionRows })
    if (path === '/api/materials/' + materialId + '/revisions' && method === 'POST') {
      const body = request.postDataJSON()
      const revision = { id: 'revision-1', version_label: body.label, revision_number: revisionRows.length + 1, plain_text: savedMaterial.plain_text, change_note: body.changeNote, created_at: '2026-12-04T00:02:00.000Z' }
      revisionRows.unshift(revision)
      return json({ revision }, 201)
    }
    return json({ error: `Unexpected QA request: ${method} ${path}` }, 404)
  })

  const runtimePromise = page.waitForResponse(r => r.url().endsWith('/app.js'), { timeout: 10000 })
  const response = await page.goto(baseURL, { waitUntil: 'networkidle' })
  if (!response?.ok()) throw new Error(`[${viewport.name}] production entry HTTP status: ${response?.status()}`)
  await page.locator('#af').waitFor({ state: 'visible' })
  const runtimeResponse = await runtimePromise
  if (!runtimeResponse.ok()) throw new Error(`[${viewport.name}] application runtime failed to load: HTTP ${runtimeResponse.status()}`)
  await page.waitForFunction(() => !!window.ScreenwriterAPI && typeof document.querySelector('#af')?.onsubmit === 'function')
  await page.waitForFunction(() => (document.querySelector('#typ')?.textContent || '').trim().length > 0, { timeout: 8000 })
  const previewVisible = await page.locator('#typ').evaluate(el => {
    const style = getComputedStyle(el)
    const rect = el.getBoundingClientRect()
    return style.display !== 'none' && rect.width > 0 && rect.height > 0
  })
  if (!previewVisible) throw new Error(`[${viewport.name}] screenplay preview is hidden or has no visible area`)
  if (await page.getByText('演示环境：任意邮箱 + 任意密码即可进入').count()) {
    throw new Error(`[${viewport.name}] demo login copy remains in production entry`)
  }
  await page.locator('#em').fill('qa@example.com')
  await page.locator('#pw').fill('test-password')
  const loginResponse = page.waitForResponse(r => r.url().endsWith('/api/auth/login') && r.request().method() === 'POST')
  await page.locator('#ab').click()
  if (!(await loginResponse).ok()) throw new Error(`[${viewport.name}] production API login failed`)
  await page.locator('#s-home:not([hidden])').waitFor()
  const meResponse = page.waitForResponse(r => r.url().endsWith('/api/auth/me') && r.request().method() === 'GET')
  await page.reload({ waitUntil: 'networkidle' })
  if (!(await meResponse).ok()) throw new Error(`[${viewport.name}] persisted login session validation failed after reload`)
  await page.locator('#s-home:not([hidden])').waitFor()
  await page.locator('.pj[data-o="project-1"]').waitFor()
  await page.screenshot({ path: `artifacts/production-home-${viewport.name}.png`, fullPage: true })
  await page.locator('.pj[data-o="project-1"]').click()
  await page.locator('#s-edit:not([hidden])').waitFor()
  if (viewport.width > 1000) await page.locator('#mats .mt').first().waitFor({ state: 'visible' })
  const editor = page.locator('#pa [contenteditable="true"]').first()
  await editor.waitFor({ state: 'visible' })
  const saveResponse = page.waitForResponse(r => r.url().endsWith('/api/materials/' + materialId) && r.request().method() === 'PATCH', { timeout: 15000 })
  await editor.fill('正式 API 保存验收内容')
  const saved = await saveResponse
  if (!saved.ok()) throw new Error(`[${viewport.name}] material save failed: ${saved.status()}`)
  if (!savedMaterial.plain_text.includes('正式 API 保存验收内容')) throw new Error(`[${viewport.name}] material body did not persist`)
  await page.getByRole('button', { name: '保存版本' }).click()
  await page.waitForFunction(() => document.querySelector('#clap')?.classList.contains('go'))
  if (revisionRows.length !== 1) throw new Error(`[${viewport.name}] version was not created through the API`)

  // Real client-side exports: TXT, DOCX package and Final Draft XML must all download.
  await page.locator('#ex').click()
  await page.locator('[data-f="txt"]').click()
  const txtPromise = page.waitForEvent('download')
  await page.locator('#xg').click()
  const txtDownload = await txtPromise
  if (!txtDownload.suggestedFilename().endsWith('.txt')) throw new Error('TXT export has the wrong filename')
  await page.locator('#ex').click()
  await page.locator('[data-f="docx"]').click()
  const docxPromise = page.waitForEvent('download')
  await page.locator('#xg').click()
  const docxDownload = await docxPromise
  if (!docxDownload.suggestedFilename().endsWith('.docx')) throw new Error('DOCX export has the wrong filename')
  const docxPath = await docxDownload.path()
  const docxBytes = await readFile(docxPath)
  if (docxBytes.readUInt32LE(0) !== 0x04034b50) throw new Error('DOCX export is not a valid ZIP/OOXML package')
  await page.locator('#ex').click()
  await page.locator('[data-f="fdx"]').click()
  const fdxPromise = page.waitForEvent('download')
  await page.locator('#xg').click()
  const fdxDownload = await fdxPromise
  if (!fdxDownload.suggestedFilename().endsWith('.fdx')) throw new Error('Final Draft export has the wrong filename')


  if (viewport.width > 1000) {
    // Category-specific template regression: relationship records must not inherit research-note copy.
    const relationButton = page.locator('#mats .mt').filter({ hasText: '人物关系表' })
    await relationButton.waitFor({ state: 'visible' })
    if ((await relationButton.innerText()).includes('采风')) throw new Error(`[${viewport.name}] relationship material received documentary research hint`)
    await relationButton.click()
    await page.locator('#pa .relation-guide').waitFor({ state: 'visible' })
    for (const label of ['人物A','人物B','关系性质','形成原因','利益或情感连接','潜在矛盾','关系变化节点']) {
      if (!(await page.locator('#pa').getByText(label, { exact: true }).count())) throw new Error(`[${viewport.name}] relationship template missing field: ${label}`)
    }
  
  
  }

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
  if (overflow) throw new Error(`[${viewport.name}] production workspace has horizontal overflow`)
  await page.screenshot({ path: `artifacts/production-writer-${viewport.name}.png`, fullPage: true })
  await page.close()
}

try {
  for (const viewport of [
    { width: 1440, height: 960, name: 'desktop' },
    { width: 390, height: 844, name: 'mobile' },
  ]) await verifyProductionWorkspace(viewport)
  if (failures.length) throw new Error(failures.join('\\n'))
  console.log('Browser checks passed: production HTML entry, real API login, project/material loading, structured autosave, version creation, desktop/mobile layout and no demo bypass.')
} finally {
  await browser.close()
}
