import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import { neon } from '@neondatabase/serverless'
import { chromium } from 'playwright'

const baseURL = (process.env.QA_BASE_URL || 'https://screenwriter-presence.pages.dev').replace(/\/$/, '')
const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error('DATABASE_URL is required for isolated production QA cleanup.')
const runId = process.env.GITHUB_RUN_ID || String(Date.now())
const attempt = process.env.GITHUB_RUN_ATTEMPT || '1'
const email = 'qa+' + runId + '-' + attempt + '@screenwriter-presence.test'
const password = randomBytes(32).toString('base64url')
const sql = neon(databaseUrl)
let registered = false
let browser
let page
const pageErrors = []

try {
  const health = await fetch(baseURL + '/api/health', { headers: { 'Cache-Control': 'no-cache' } })
  assert.equal(health.status, 200, 'production same-origin API health must be available')
  const healthBody = await health.json()
  assert.equal(healthBody.ok, true)
  assert.equal(healthBody.database, 'connected')

  const registration = await fetch(baseURL + '/api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email,
      password,
      professionalIdentity: "学生",
      termsAccepted: true,
      privacyAccepted: true,
      termsVersion: "2026-12-06-v1",
      privacyVersion: "2026-12-06-v1",
    }),
  })
  const registrationBody = await registration.json()
  assert.equal(registration.status, 201, 'the ephemeral QA identity must register against the real production API; response=' + JSON.stringify(registrationBody))
  registered = true
  assert.equal(registrationBody.user.email, email)

  await mkdir('artifacts', { recursive: true })
  browser = await chromium.launch({ headless: true, channel: 'chrome' })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  page = await context.newPage()
  page.on('pageerror', error => pageErrors.push(error.message))

  await page.goto(baseURL, { waitUntil: 'networkidle' })
   await page.waitForSelector('#site-intro', { timeout: 20_000 })
   await page.locator('#site-intro').click({ position: { x: 24, y: 24 } })
  await page.waitForSelector('#s-auth:not([hidden])', { timeout: 20_000 })
  await page.waitForSelector('#typ .login-screenplay-action:not(:empty)', { timeout: 10_000 })
  await page.waitForFunction(() => window.LOGIN_SCRIPT_LIBRARY_READY === true && Array.isArray(window.CLASSIC_SCENES) && window.CLASSIC_SCENES.filter(scene => scene.writer).length >= 15, undefined,  { timeout: 10_000 })
  const creditedFilms = await page.evaluate(() => Array.from(new Set(window.CLASSIC_SCENES.filter(scene => scene.writer).map(scene => scene.title))))
  assert.ok(['《大象席地而坐》', '《孔雀》', '《白鹿原》', '《立春》', '《诗》', '《寄生虫》', '《任逍遥》', '《夜宴》'].every(title => creditedFilms.includes(title)), 'login showcase must retain all current credited film samples while allowing the catalogue to grow')
  await page.waitForSelector('#login-auth-panel:visible', { timeout: 5_000 })
  assert.equal(await page.locator('#fg, .login-forgot-row').count(), 0, 'forgot-password entry point must be removed entirely')
  assert.equal(await page.locator('#phint').count(), 0, 'password hint must be removed')
  await page.locator('#em').fill(email)
  await page.locator('#pw').fill(password)
  await page.locator('#ab').click()
  await page.waitForSelector('#s-home:not([hidden])', { timeout: 20_000 })

  await page.locator('#hn').click()
  await page.waitForSelector('#nt:visible', { timeout: 10_000 })
  await page.locator('#nt').fill('生产环境隔离 QA 项目')
  await page.locator('#nc').click()
  await page.waitForSelector('#s-edit:not([hidden])', { timeout: 20_000 })
  await page.waitForSelector('#mats .mt', { timeout: 15_000 })

  await page.locator('#mats .mt').filter({ hasText: '选题策划' }).click()
  await page.waitForFunction(() => Array.from(document.querySelectorAll('#pa label')).some(node => node.textContent.trim() === '核心议题'))
  const labels = await page.locator('#pa label').evaluateAll(nodes => nodes.filter(node => ['核心议题', '主人公与目标'].includes(node.textContent.trim())).map(node => ({ text: node.textContent.trim(), editable: node.getAttribute('contenteditable') })))
  assert.deepEqual(labels, [{ text: '核心议题', editable: 'false' }, { text: '主人公与目标', editable: 'false' }])

  await page.locator('#mats .mt').filter({ hasText: '文学剧本' }).click()
  await page.waitForFunction(() => document.querySelector('#pa')?.getAttribute('contenteditable') === 'true')
  await page.locator('#pa p[data-ph="动作与环境描写"]').fill('真实生产 API 自动化验收写入')
  await page.waitForFunction(() => document.querySelector('#st')?.dataset.s === 'synced', undefined,  { timeout: 20_000 })
  await page.locator('#bk').click()
  await page.waitForSelector('#s-home:not([hidden])', { timeout: 20_000 })

  await page.locator('[data-view="s-production"]').click()
  await page.waitForSelector('#s-production:not([hidden]) [data-wb-project]', { timeout: 20_000 })
  const productionProject = await page.locator('[data-wb-project] option').filter({ hasText: '生产环境隔离 QA 项目' }).getAttribute('value')
  assert.ok(productionProject, 'production must load the concrete project archive before presenting forms')
  await page.locator('[data-wb-project]').selectOption(productionProject)
  assert.equal(await page.locator('[data-wb-category]').isVisible(), false, 'custom project category must stay hidden when a platform project is selected')
  assert.equal(await page.locator('[data-wb-template]').inputValue(), '', 'production must wait for a worksheet selection after project selection')
  await page.locator('[data-wb-template]').selectOption('film-shotlist')
  await page.waitForSelector('.wb-sheet-editor [data-cell="duration"]', { timeout: 5_000 })
  assert.equal(await page.locator('.wb-sheet-editor [data-cell="duration"]').first().getAttribute('type'), 'number', 'shot duration must be a numeric field with its unit in the column heading')
  await page.locator('[data-wb-template]').selectOption('common-call-sheet')
  await page.waitForSelector('.wb-sheet-editor [data-cell="callTime"]', { timeout: 5_000 })
  assert.equal(await page.locator('.wb-sheet-editor [data-cell="callTime"]').first().getAttribute('type'), 'time', 'call-sheet call times must use time inputs')
  await page.locator('[data-wb-template]').selectOption('film-budget')
  await page.waitForSelector('.wb-sheet-editor [data-meta="date"]', { timeout: 5_000 })
  assert.equal(await page.locator('[data-wb-action="create"]').count(), 0, 'template selection must immediately show the sheet')
  assert.equal(await page.locator('[data-wb-action="clear"]').count(), 1, 'clear must replace worksheet deletion')
  assert.equal(await page.locator('[data-wb-name]').count(), 0, 'worksheet naming input must be removed')
  assert.equal(await page.locator('[data-wb-action="export"]').count(), 1, 'production must expose only one export action')
  assert.equal(await page.locator('.production-sheet-actions [data-wb-action]').count(), 5, 'worksheet editing, saving, exporting, history and clear actions must share one action row')
  assert.equal(await page.locator('.production-sheet-actions [data-wb-status="production"]').count(), 1, 'cloud status must share the action row')
  assert.equal(await page.locator('[data-cell]').evaluateAll(nodes => nodes.filter(node => node.hasAttribute('placeholder')).length), 0, 'production must not use repeated placeholder hints')
  assert.equal(await page.locator('.wb-guidance-row td').count(), 8, 'each production column must have exactly one guidance cell in the first table row')
  assert.equal(await page.locator('.wb-sheet-heading span').count(), 0, 'production sheet must not repeat the category micro-label')
  await page.locator('[data-cell="quantity"][data-row="0"]').fill('2')
  await page.locator('[data-cell="unitPrice"][data-row="0"]').fill('1200')
  assert.match(await page.locator('tbody tr[data-row="0"] .wb-amount').textContent(), /2,400/, 'budget amounts must calculate quantity multiplied by unit price')
  const exportMatrix = await page.evaluate(() => {
    const sheet = window.wbData.production.sheets.find(item => item.id === window.wbData.production.activeId)
    return window.wbExportMatrix(sheet, window.wbTemplate(sheet.category, sheet.templateId)).rows.slice(0, 7)
  })
  assert.ok(exportMatrix[0].includes('生产环境隔离 QA 项目'), 'exports must include the selected project identity')
  assert.deepEqual(exportMatrix[4].slice(0, 3), ['预算科目', '项目/明细', '单位'], 'exports must include the matching template column headers')
  assert.ok(exportMatrix[5][0].length > 0, 'exports must include per-column filling guidance')
  assert.equal(exportMatrix[6][5], 2400, 'exported budget rows must include calculated amounts')
  const csvContent = await page.evaluate(() => {
    const sheet = window.wbData.production.sheets.find(item => item.id === window.wbData.production.activeId)
    const original = window.wbDownloadFile
    window.__capturedExport = null
    window.wbDownloadFile = (name, mime, data) => { window.__capturedExport = { name, mime, data } }
    window.wbDownloadCsv(sheet)
    window.wbDownloadFile = original
    return window.__capturedExport.data
  })
  assert.ok(csvContent.includes('生产环境隔离 QA 项目') && csvContent.includes('预算科目') && csvContent.includes('填写'), 'CSV must include project metadata, table headers and guidance row')
  assert.equal(await page.locator('text=参考规范与使用说明').count(), 0, 'production must remove the reference guidance section')
  const dateRange = await page.locator('[data-meta="date"]').evaluate(node => ({ type: node.type, min: node.min, max: node.max, expected: window.wbDateBounds() }))
  assert.equal(dateRange.type, 'date')
  assert.equal(dateRange.min, '1900-01-01', 'production records must allow historical dates')
  assert.equal(dateRange.max, dateRange.expected.max, 'date picker must allow dates up to thirty years ahead')
  await page.locator('[data-wb-action="export"]').click()
  assert.equal(await page.locator('#wb-export-kind option').count(), 4, 'export must allow the user to choose a format')
  await page.locator('#wb-export-cancel').click()
  await page.locator('[data-wb-action="add-row"]').click()
  assert.equal(await page.locator('[data-cell]').evaluateAll(nodes => nodes.filter(node => node.hasAttribute('placeholder')).length), 0, 'adding rows must not introduce input hints')
  await page.locator('[data-cell="item"]').first().fill('生产 API QA 测试费用')
  page.once('dialog', dialog => dialog.accept())
  await page.locator('[data-wb-action="save"]').click()
  await page.waitForFunction(() => document.querySelector('[data-wb-status="production"]')?.textContent.includes('历史备份已更新'), undefined,  { timeout: 20_000 })
  await page.locator('[data-wb-action="history"]').click()
  await page.waitForSelector('#wb-history-download', { timeout: 10_000 })
  const [historyDownload] = await Promise.all([page.waitForEvent('download'), page.locator('#wb-history-download').click()])
  const workbenchHistoryName=historyDownload.suggestedFilename()
  assert.ok(workbenchHistoryName.startsWith('第') && workbenchHistoryName.includes('版(') && workbenchHistoryName.endsWith('-制片.json'), 'workbench history downloads must use the standardized timestamped filename')
  const workbenchHistoryTime=workbenchHistoryName.slice(workbenchHistoryName.indexOf('版(')+2,workbenchHistoryName.indexOf(')'))
  assert.equal(workbenchHistoryTime.length,16,'workbench history timestamp must use YYYY.MM.DD-HH:MM')
  assert.equal(workbenchHistoryTime[4],'.')
  assert.equal(workbenchHistoryTime[10],'-')
  assert.equal(workbenchHistoryTime[13],'_','downloaded filenames use a filesystem-safe separator in place of the timestamp colon')
  const historyFilePath = await historyDownload.path()
  const historyFilePayload = JSON.parse(await readFile(historyFilePath, 'utf8'))
  assert.ok(historyFilePayload.recordName.startsWith('第1版(') && historyFilePayload.recordName.endsWith('-制片'), 'the downloaded JSON must retain the exact standardized display name')
  const payloadTimestamp = historyFilePayload.recordName.slice('第1版('.length, historyFilePayload.recordName.indexOf(')'))
  assert.equal(payloadTimestamp[13],':','the stored record name must retain the standard colon timestamp')
  const production = await page.evaluate(async () => {
    const token = window.SW_STORAGE.getItem('sw_session_token')
    const response = await fetch('/api/workbench-tools/production', { headers: { Authorization: 'Bearer ' + token } })
    return response.json()
  })
  assert.ok(JSON.stringify(production.payload || {}).includes('生产 API QA 测试费用'), 'production workbench must persist to PostgreSQL')
  const clearedSheetId = await page.evaluate(() => window.wbData.production.activeId)
  assert.ok(clearedSheetId, 'clear QA must identify the selected worksheet before clearing')
  page.once('dialog', dialog => dialog.accept())
  await page.locator('[data-wb-action="clear"]').click()
  assert.equal(await page.locator('.wb-sheet-editor [data-meta="date"]').count(), 1, 'clearing must preserve the selected worksheet and its template')
  assert.equal(await page.locator('[data-wb-template]').inputValue(), 'film-budget', 'clearing must keep the selected template')
  assert.equal(await page.locator('[data-cell="item"]').first().inputValue(), '', 'clear must empty the current table rows')
  await page.waitForFunction(() => {
    const status = document.querySelector('[data-wb-status="production"]')?.textContent || ''
    return status.includes('已同步至云端') || status.includes('内容已清空')
  }, undefined, { timeout: 20_000 })

  // Read PostgreSQL directly before trusting the API read-back. This distinguishes
  // a failed/stale write from a stale or inconsistent API read and keeps the
  // failure report tied to the exact worksheet that was cleared.
  let databaseClearedPayload = null
  let databaseUpdatedAt = null
  const databaseDeadline = Date.now() + 20_000
  while (Date.now() < databaseDeadline) {
    const rows = await sql`select payload, to_char(updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as updated_at from workbench_tool_data where user_id=${registrationBody.user.id} and tool_key='production' limit 1`
    const payload = rows[0]?.payload || null
    const sheet = payload?.sheets?.find(item => item.id === clearedSheetId)
    if (sheet?.templateId === 'film-budget' &&
        !JSON.stringify(sheet).includes('生产 API QA 测试费用') &&
        Array.isArray(sheet.rows) && sheet.rows.length > 0) {
      databaseClearedPayload = payload
      databaseUpdatedAt = rows[0].updated_at
      break
    }
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  assert.ok(databaseClearedPayload, 'clear must persist the emptied worksheet in PostgreSQL; databaseUpdatedAt=' + databaseUpdatedAt)

  const clearedProduction = await page.evaluate(async () => {
    const token = window.SW_STORAGE.getItem('sw_session_token')
    const response = await fetch('/api/workbench-tools/production', { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' })
    return { ok: response.ok, status: response.status, data: await response.json() }
  })
  assert.equal(clearedProduction.ok, true, 'cleared production worksheet must be readable from the API')
  assert.ok(Array.isArray(clearedProduction.data.payload?.sheets), 'cleared production response must retain the worksheet payload')
  const persistedClearedSheet = clearedProduction.data.payload.sheets.find(sheet => sheet.id === clearedSheetId)
  assert.ok(persistedClearedSheet, 'clear must retain the selected worksheet record')
  assert.equal(persistedClearedSheet.templateId, 'film-budget', 'clear must retain the selected worksheet template')
  assert.ok(
    !JSON.stringify(persistedClearedSheet).includes('生产 API QA 测试费用'),
    'API read-after-write disagrees with PostgreSQL: apiUpdatedAt=' + clearedProduction.data.updatedAt + ', databaseUpdatedAt=' + databaseUpdatedAt
  )
  await page.locator('[data-wb-template]').selectOption('common-cashflow')
  await page.waitForSelector('.wb-sheet-editor [data-cell="opening"]', { timeout: 5_000 })
  assert.equal(await page.locator('.wb-sheet-editor [data-cell="opening"]').first().getAttribute('type'), 'number', 'cash-flow opening balance must be numeric and expressed in RMB')
  assert.equal(await page.locator('.wb-sheet-editor [data-cell="dueDate"]').first().getAttribute('type'), 'date', 'cash-flow payment dates must use a date input')
  const projectCategories = await page.evaluate(() => Object.keys(window.WB_PROJECT_CATEGORY))
  for (const type of ['电影', '短片', '电视剧', '网络剧', '网络微短剧', '纪录片', '动画', '综艺', 'Vlog', '广告短片', '话剧', '戏曲剧本', '音乐剧', '广播剧']) assert.ok(projectCategories.includes(type), 'production must map project type ' + type)
  assert.deepEqual(await page.evaluate(() => Object.entries(window.SCRIPT_FORMATS).filter(([, format]) => !format.paged).map(([type]) => type)), [], 'every script category must display A4 pages')

  await page.locator('[data-view="s-pitch"]').click()
  await page.waitForSelector('#s-pitch:not([hidden]) [data-pitch-target]', { timeout: 20_000 })
  assert.equal(await page.locator('[data-pitch-target]').inputValue(), '')
  assert.equal(await page.locator('[data-pitch-target] option').first().textContent(), '通用')
  assert.equal(await page.locator('[data-pitch-stage]').count(), 0, 'pitch workflow must not expose project stage')
  assert.equal(await page.locator('[data-pitch-track]').inputValue(), '')
  assert.ok(await page.locator('.pitch-material-card').count() > 0, 'general pitch template must be shown on entry')
  assert.equal(await page.locator('.pitch-material-card .pitch-index').first().textContent(), '1')
  assert.equal(await page.locator('#pitch-field-projectPlan textarea').count(), 0, 'project book/PDF fields must be display-only')
  await page.locator('[data-pitch-target]').selectOption('FIRST')
  assert.equal(await page.locator('[data-pitch-track]').inputValue(), 'FIRST电影长片创投会', 'brand selection must automatically choose its first category')
  assert.ok(await page.locator('.pitch-material-card').count() > 0, 'selected pitch route must reveal its material fields')
  assert.equal(await page.locator('#pitch-field-directorBio').count(), 0, 'specific program must not include general-only fields')
  assert.equal(await page.locator('.pitch-material-card .pitch-index').first().textContent(), '1', 'specific template numbering must restart at one')
  await page.locator('[data-pitch-field="storyIntro"]').fill('生产环境创投 QA 材料')
  await page.locator('[data-pitch-action="save"]').click()
  await page.waitForSelector('#pitch-project-name', { timeout: 10_000 })
  await page.locator('#pitch-project-name').fill('生产环境创投 QA 项目')
  page.once('dialog', dialog => dialog.accept())
  await page.locator('#pitch-name-confirm').click()
  await page.waitForFunction(() => document.querySelector('[data-wb-status="pitch"]')?.textContent.includes('历史备份已更新'), undefined,  { timeout: 20_000 })
  const pitch = await page.evaluate(async () => {
    const token = window.SW_STORAGE.getItem('sw_session_token')
    const response = await fetch('/api/workbench-tools/pitch', { headers: { Authorization: 'Bearer ' + token } })
    return response.json()
  })
  assert.ok(JSON.stringify(pitch.payload || {}).includes('生产环境创投 QA 项目') && JSON.stringify(pitch.payload || {}).includes('生产环境创投 QA 材料'), 'pitch name and selected materials must persist to PostgreSQL')

  await page.locator('[data-view="s-storyboard"]').click()
  await page.waitForSelector('#s-storyboard:not([hidden])', { timeout: 20_000 })
  const storyboardProject = await page.locator('#sb-project option').filter({ hasText: '生产环境隔离 QA 项目' }).getAttribute('value')
  assert.ok(storyboardProject, 'the newly created QA project must appear in the storyboard project selector')
  await page.locator('#sb-project').selectOption(storyboardProject)
  await page.locator('#sb-open').click()
  await page.waitForSelector('#sb-work:not([hidden])', { timeout: 20_000 })
  await page.locator('#sb-add').click()
  assert.deepEqual(await page.locator('#sb-rows .sb-shot-entry').first().locator('input,textarea').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label'))),
    ['场号','镜号','景别','运动方式','角度','画面内容','光线','声音','备注'], 'storyboard strip must expose eight requested fields in order')
  await page.locator('#sb-rows [aria-label="角度"]').fill('平视')
  await page.locator('#sb-rows [aria-label="画面内容"]').fill('生产 QA 镜头内容')
  await page.waitForFunction(() => document.querySelector('#sb-status')?.textContent === '已同步', undefined,  { timeout: 20_000 })

  await page.locator('[data-view="s-achievements"]').click()
  await page.waitForSelector('#s-achievements:not([hidden]) .achievement-trophy', { timeout: 20_000 })
  await page.locator('.achievement-trophy[data-award="golden-rooster"]').click()
  await page.locator('[name="edition"]').fill('生产环境 QA')
  await page.locator('[name="category"]').fill('最佳故事片')
  await page.locator('[name="work"]').fill('《隔离测试作品》')
  await page.locator('#achievement-entry-form button[type="submit"]').click()
  await page.waitForFunction(async () => {
    const token = window.SW_STORAGE.getItem('sw_session_token')
    const response = await fetch('/api/workbench-tools/achievements', { headers: { Authorization: 'Bearer ' + token } })
    const data = await response.json()
    return data.payload?.records?.['golden-rooster']?.[0]?.work === '《隔离测试作品》'
  }, undefined,  { timeout: 20_000 })
  await page.evaluate(() => {
    const key = 'sw_achievement_cabinet_v1:' + window.ST.user.id
    window.SW_STORAGE.removeItem(key)
    window.ACHIEVEMENT_RECORDS_CACHE = null
    window.ACHIEVEMENT_RECORDS_CACHE_USER = null
  })
  // Leave and re-enter the view so the persistence check forces a fresh server read.
  await page.locator('[data-view="s-production"]').click()
  await page.waitForSelector('#s-production:not([hidden])', { timeout: 20_000 })
  await page.locator('[data-view="s-achievements"]').click()
  await page.waitForSelector('#s-achievements:not([hidden])', { timeout: 20_000 })
  await page.waitForFunction(() => document.querySelector('.achievement-trophy.is-lit .achievement-record')?.textContent.includes('《隔离测试作品》'), undefined,  { timeout: 20_000 })

  for (const [view, selector] of [
    ['s-production', '#s-production'],
    ['s-pitch', '#s-pitch'],
    ['s-storyboard', '#s-storyboard'],
    ['s-festivals', '#s-festivals'],
    ['s-achievements', '#s-achievements'],
  ]) {
    await page.locator('[data-view="' + view + '"]').click()
    await page.waitForSelector(selector + ':not([hidden])', { timeout: 20_000 })
    if (view === 's-festivals') {
      await page.waitForSelector('.festival-card', { timeout: 20_000 })
      const descriptions = await page.locator('.festival-card p').allTextContents()
      assert.ok(descriptions.some(text => text.length > 0), 'festival catalogue must show award-specific definitions')
      assert.ok(descriptions.every(text => !/可结合奖项设置|历届资料用于了解其定位|参评前请以官网当届章程/.test(text)), 'festival descriptions must remove generic submission disclaimers')
    }
    for (const width of [390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      const metrics = await page.locator(selector).evaluate(node => {
        const rect = node.getBoundingClientRect()
        return { viewport: document.documentElement.clientWidth, document: document.documentElement.scrollWidth, left: rect.left, right: rect.right, width: rect.width, clientWidth: node.clientWidth, scrollWidth: node.scrollWidth }
      })
      assert.ok(metrics.document <= metrics.viewport + 1, view + ' document overflow at ' + width + ': ' + JSON.stringify(metrics))
      assert.ok(metrics.left >= -1 && metrics.right <= width + 1, view + ' panel clipping at ' + width + ': ' + JSON.stringify(metrics))
      assert.ok(metrics.scrollWidth <= metrics.clientWidth + 2, view + ' inner overflow at ' + width + ': ' + JSON.stringify(metrics))
    }
  }

  assert.deepEqual(pageErrors, [], 'production browser QA must not emit uncaught page errors')
  console.log('Production browser QA passed with ephemeral account ' + email + ': real registration/login, script write, production, pitch, storyboard, cloud achievement persistence and multi-viewport checks.')
} catch (error) {
  if (page) {
    try { await page.screenshot({ path: 'artifacts/production-browser-failure.png', fullPage: true }) } catch {}
  }
  throw error
} finally {
  if (browser) await browser.close().catch(() => {})
  const deleted = await sql`delete from users where email = ${email} returning id`
  if (registered && !deleted.length) throw new Error('Production QA cleanup did not remove the ephemeral test identity.')
  if (deleted.length) console.log('Cleaned up ephemeral production QA identity and all cascading test data.')
}
