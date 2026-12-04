import { access, readFile } from 'node:fs/promises'

const writerHtml = await readFile('dist/screenwriter-ui.html', 'utf8')
const rootHtml = await readFile('dist/index.html', 'utf8')
if (rootHtml !== writerHtml) throw new Error('Production root must be byte-for-byte identical to screenwriter-ui.html.')
for (const marker of ['id="s-auth"', 'id="s-home"', 'id="s-edit"', 'id="mobile-nav"', 'id="mats"']) {
  if (!rootHtml.includes(marker)) throw new Error('Canonical root UI is missing required marker: '+marker)
}
const writerScript = await readFile('dist/screenwriter-ui.js', 'utf8')
if (!rootHtml.includes('src="/screenwriter-ui.js"') || !writerScript.includes('window.ScreenwriterAPI')) throw new Error('Canonical UI or production API adapter is missing.')
const expectedApiBase = process.env.VITE_API_BASE_URL || 'https://screenwriter-presence-api.shanshifilm.workers.dev'
if (!rootHtml.includes('content="'+expectedApiBase+'"')) throw new Error('Canonical UI is not configured for the deployed API endpoint.')
const inlineScripts = [...rootHtml.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script>/gi)].filter(match => !/\\bsrc\\s*=/.test(match[1]) && match[2].trim())
if (inlineScripts.length || /\\son[a-z]+\\s*=/i.test(rootHtml)) throw new Error('Canonical UI contains inline scripts or event handlers.')
await access('dist/_headers')
console.log('Canonical UI build check passed: login, workbench, editor, mobile navigation, API adapter and security headers.')
