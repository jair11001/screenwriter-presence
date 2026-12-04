import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'

const html = await readFile('index.html', 'utf8')
const headerPath = 'public/_headers'
const headers = await readFile(headerPath, 'utf8')
const scripts = [...html.matchAll(/<script\\b[^>]*>([\\s\\S]*?)<\\/script>/gi)]
if (scripts.length !== 1) throw new Error(`Expected exactly one inline application script, found ${scripts.length}`)
if (/\\son[a-z]+\\s*=/i.test(html.replace(/<script\\b[^>]*>[\\s\\S]*?<\\/script>/gi, ''))) {
  throw new Error('Inline event-handler attributes are not allowed by the production CSP')
}
const hash = createHash('sha256').update(scripts[0][1], 'utf8').digest('base64')
const policy = headers.match(/^  Content-Security-Policy: (.+)$/m)
if (!policy) throw new Error('Content-Security-Policy header not found in public/_headers')
if (!/script-src\\s/.test(policy[1])) throw new Error('script-src directive missing from Content-Security-Policy')
const nextPolicy = policy[1].replace(/script-src\\s+[^;]+/, `script-src 'self' 'sha256-${hash}'`)
const nextHeaders = headers.replace(policy[0], `  Content-Security-Policy: ${nextPolicy}`)
if (nextHeaders === headers && !policy[1].includes(`'sha256-${hash}'`)) {
  throw new Error('Unable to update the script-src CSP hash')
}
if (process.argv.includes('--check')) {
  if (nextHeaders !== headers) throw new Error('CSP hash is stale; run npm run csp:hash')
  console.log('CSP check passed: inline application script hash matches strict script-src policy.')
} else {
  await writeFile(headerPath, nextHeaders)
  console.log(`Updated strict CSP script hash: sha256-${hash}`)
}
