import { access, readFile } from 'node:fs/promises'

const html = await readFile('dist/index.html', 'utf8')
const app = await readFile('dist/app.js', 'utf8')
if (!html.includes('id="af"') || !html.includes('src="/app.js"')) {
  throw new Error('Production HTML is missing the login form or the runtime script reference.')
}
if (!app.includes('Production API adapter') || !app.includes('auth:') || !app.includes('projects:')) {
  throw new Error('Production app.js is missing the authenticated application runtime.')
}
if (!app.includes('内景 · 老屋 · 夜') || !app.includes('陈默')) {
  throw new Error('Production app.js is missing the screenplay-writing preview content.')
}
await access('dist/_headers')
console.log('Build artifact check passed: login UI, app.js runtime, screenplay preview and security headers are present.')
