import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'

const html = await readFile('screenwriter-ui.html', 'utf8')
const headers = await readFile('public/_headers', 'utf8')
const markup = html.replace(/<!--[\\s\\S]*?-->/g, '')
const hashes = new Set()

const inlineScripts = [...markup.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script>/gi)]
  .filter(match => !/\\bsrc\\s*=/.test(match[1]) && match[2].trim())
for (const match of inlineScripts) {
  hashes.add(createHash('sha256').update(match[2]).digest('base64'))
}

const eventHandlers = [...markup.matchAll(/\\son[a-z]+\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))/gi)]
for (const match of eventHandlers) {
  const value = match[1] ?? match[2] ?? match[3] ?? ''
  if (value) hashes.add(createHash('sha256').update(value).digest('base64'))
}

const tokens = ["'self'"]
if (eventHandlers.length) tokens.push("'unsafe-hashes'")
for (const hash of hashes) tokens.push("'sha256-" + hash + "'")
const nextPolicy = 'script-src ' + tokens.join(' ')
const nextHeaders = headers.replace(/script-src\\s+[^;]+/, nextPolicy)
if (nextHeaders === headers && !headers.includes(nextPolicy)) {
  throw new Error('Unable to update script-src in public/_headers')
}
await writeFile('public/_headers', nextHeaders)
console.log('CSP updated for the single inline script and its inline event handlers.')
