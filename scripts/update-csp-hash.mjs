import { readFile } from 'node:fs/promises'

const html = await readFile('index.html', 'utf8')
const headers = await readFile('public/_headers', 'utf8')

const inlineScripts = [...html.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script>/gi)]
  .filter(match => !/\\bsrc\\s*=/.test(match[1]) && match[2].trim())
if (inlineScripts.length) throw new Error('Inline scripts are not allowed; load the application through the Vite module entry.')
if (!/<script\\b[^>]*type=["']module["'][^>]*src=["']\\/src\\/main\\.tsx["'][^>]*><\\/script>/i.test(html)) {
  throw new Error('The React module entry /src/main.tsx is missing from index.html')
}
if (!html.includes('id="root"')) throw new Error('The React application root is missing from index.html')
if (/\\son[a-z]+\\s*=/i.test(html)) throw new Error('Inline event-handler attributes are not allowed by the production CSP')
const policy = headers.match(/^  Content-Security-Policy: (.+)$/m)
if (!policy) throw new Error('Content-Security-Policy header not found in public/_headers')
if (!/script-src\\s+'self'(?:\\s|;)/.test(policy[1]) || /script-src[^;]*unsafe-inline/.test(policy[1])) {
  throw new Error('Production script-src must allow same-origin scripts without unsafe-inline')
}
console.log('CSP check passed: React uses same-origin Vite modules and a strict script-src policy.')
