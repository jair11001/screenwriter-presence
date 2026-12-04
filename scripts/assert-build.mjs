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
const source = bundles.join('\\n')
for (const marker of ['auth-screen-redesign','项目档案','创作材料','分集与场次']) {
  if (!source.includes(marker)) throw new Error('Production React bundle is missing core interface marker: '+marker)
}
await access('dist/_headers')
console.log('Build artifact check passed: React entry, application bundles, workspace navigation and security headers are present.')
