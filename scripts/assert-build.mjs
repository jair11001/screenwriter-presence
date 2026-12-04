import { access, readFile, readdir } from 'node:fs/promises'

const html = await readFile('dist/index.html', 'utf8')
if (!html.includes('id="root"') || !html.includes('type="module"') || !html.includes('/assets/')) {
  throw new Error('Production HTML is missing the React root or bundled module entry.')
}
const assets = await readdir('dist/assets')
const jsFiles = assets.filter(name => name.endsWith('.js'))
const cssFiles = assets.filter(name => name.endsWith('.css'))
if (!jsFiles.length || !cssFiles.length) throw new Error('Production React JavaScript/CSS bundles are missing.')
const bundles = await Promise.all(jsFiles.map(name => readFile('dist/assets/'+name,'utf8')))
const source = bundles.join('\n')
for (const marker of ['auth-screen-redesign','项目档案','创作材料','分集与场次']) {
  if (!source.includes(marker)) throw new Error('Production React bundle is missing core interface marker: '+marker)
}
const writerHtml = await readFile('dist/screenwriter-ui.html','utf8')
const writerScript = await readFile('dist/screenwriter-ui.js','utf8')
if (!writerHtml.includes('src="/screenwriter-ui.js"') || !writerScript.includes('window.ScreenwriterAPI')) {
  throw new Error('The original screenwriter UI or its production API adapter is missing from the build.')
}
const expectedApiBase = process.env.VITE_API_BASE_URL || 'https://screenwriter-presence-api.shanshifilm.workers.dev'
if (!writerHtml.includes('content="'+expectedApiBase+'"')) {
  throw new Error('The original writer UI is not configured for the deployed API endpoint.')
}
const writerInlineScripts = [...writerHtml.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter(match => !/\bsrc\s*=/.test(match[1]) && match[2].trim())
if (writerInlineScripts.length || /\son[a-z]+\s*=/i.test(writerHtml)) {
  throw new Error('The original screenwriter UI must use same-origin external scripts without inline event handlers.')
}
await access('dist/_headers')
console.log('Build artifact check passed: React compatibility bundle, original writer UI, external UI script and security headers are present.')
