import { readFile } from 'node:fs/promises'

const html = await readFile('index.html', 'utf8')
const app = await readFile('public/app.js', 'utf8')
const headers = await readFile('public/_headers', 'utf8')

const inlineScripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter(match => !/\bsrc\s*=/.test(match[1]) && match[2].trim())
if (inlineScripts.length) {
  throw new Error('Inline scripts are not allowed; load the application from public/app.js')
}
if (!/<script\b[^>]*src=["']\/app\.js["'][^>]*><\/script>/i.test(html)) {
  throw new Error('The same-origin /app.js runtime script tag is missing from index.html')
}
if (!app.trim()) throw new Error('public/app.js is empty')
if (/\son[a-z]+\s*=/i.test(html)) throw new Error('Inline event-handler attributes are not allowed by the production CSP')
const policy = headers.match(/^  Content-Security-Policy: (.+)$/m)
if (!policy) throw new Error('Content-Security-Policy header not found in public/_headers')
if (!/script-src\s+'self'(?:\s|;)/.test(policy[1]) || /script-src[^;]*unsafe-inline/.test(policy[1])) {
  throw new Error('Production script-src must allow same-origin scripts without unsafe-inline')
}
console.log('CSP check passed: app.js is external, same-origin, and permitted by a strict script-src policy.')
