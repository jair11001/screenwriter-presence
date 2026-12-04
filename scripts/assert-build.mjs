import { readFile } from 'node:fs/promises'

const [source, built, headers, redirects] = await Promise.all([
  readFile('screenwriter-ui.html', 'utf8'),
  readFile('dist/index.html', 'utf8'),
  readFile('dist/_headers', 'utf8'),
  readFile('dist/_redirects', 'utf8'),
])
if (source !== built) throw new Error('dist/index.html must be an exact copy of screenwriter-ui.html.')
if (built.includes('id="root"') || built.includes('/src/main.tsx') || built.includes('/assets/')) {
  throw new Error('A secondary React/Vite application entry was found in the static output.')
}
if (!headers.includes('Content-Security-Policy:') || !redirects.includes('/* /index.html 200')) {
  throw new Error('Static Pages security headers or root routing are missing.')
}
console.log('Static build check passed: one HTML source, exact output copy, no React/Vite entry.')
