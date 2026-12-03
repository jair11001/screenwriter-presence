import { chromium } from 'playwright'

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({ headless: true })
const failures = []

try {
  for (const viewport of [{ width: 1440, height: 960, name: 'desktop' }, { width: 390, height: 844, name: 'mobile' }]) {
    const page = await browser.newPage({ viewport })
    page.on('pageerror', error => failures.push(`[${viewport.name}] ${error.message}`))
    const response = await page.goto(baseURL, { waitUntil: 'networkidle' })
    if (!response?.ok()) throw new Error(`[${viewport.name}] 页面 HTTP 状态异常：${response?.status()}`)

    await page.locator('#root > *').waitFor({ state: 'visible', timeout: 15000 })
    await page.getByRole('heading', { name: /欢迎回来/ }).waitFor()
    await page.getByLabel('邮箱地址').fill('qa@example.com')
    await page.getByLabel('登录密码').fill('test-password')
    await page.getByRole('tab', { name: '注册' }).click()
    await page.getByRole('heading', { name: /开启你的创作空间/ }).waitFor()
    if (await page.getByLabel('登录密码').getAttribute('minlength') !== '10') {
      throw new Error(`[${viewport.name}] 注册密码长度约束未生效`)
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    if (overflow) throw new Error(`[${viewport.name}] 页面出现横向溢出`)
    await page.screenshot({ path: `artifacts/auth-${viewport.name}.png`, fullPage: true })
    await page.close()
  }

  if (failures.length) throw new Error(failures.join('\n'))
  console.log('Browser smoke tests passed: desktop/mobile render, auth tabs, form labels, registration constraints, no horizontal overflow.')
} finally {
  await browser.close()
}
