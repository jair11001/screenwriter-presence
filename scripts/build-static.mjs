import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const output = resolve(root, 'dist')

const [html, headerTemplate, redirects] = await Promise.all([
  readFile(resolve(root, 'screenwriter-ui.html'), 'utf8'),
  readFile(resolve(root, 'public/_headers'), 'utf8'),
  readFile(resolve(root, 'public/_redirects'), 'utf8'),
])

const markup = html.replace(/<!--[\s\S]*?-->/g, '')
const hashes = new Set()
const inlineScripts = [...markup.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter((match) => !/\bsrc\s*=/.test(match[1]) && match[2].trim())

for (const match of inlineScripts) {
  hashes.add(createHash('sha256').update(match[2]).digest('base64'))
}

const eventHandlers = [...markup.matchAll(/\son[a-z]+\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)]
for (const match of eventHandlers) {
  const value = match[1] ?? match[2] ?? match[3] ?? ''
  if (value) hashes.add(createHash('sha256').update(value).digest('base64'))
}

const scriptSources = ["'self'"]
if (eventHandlers.length) scriptSources.push("'unsafe-hashes'")
for (const hash of hashes) scriptSources.push("'sha256-" + hash + "'")

const requiredCacheRules = [
  '/data/film-festivals.json',
  '/data/screenwriting-library.json',
  '/data/submissions-weekly.json',
]
for (const path of requiredCacheRules) {
  if (!headerTemplate.includes(path + '\n  Cache-Control:')) {
    throw new Error('Active Pages header template is missing the static cache policy for ' + path)
  }
}

const policies = headerTemplate.match(/script-src\s+[^;]+/g) ?? []
if (policies.length !== 1) {
  throw new Error('public/_headers must contain exactly one script-src directive.')
}
const headers = headerTemplate.replace(policies[0], 'script-src ' + scriptSources.join(' '))

if (!headers.includes('Content-Security-Policy:')) {
  throw new Error('Content-Security-Policy header is missing.')
}
if (!redirects.trim().split(/\r?\n/).includes('/* /index.html 200')) {
  throw new Error('The Pages root route must resolve to /index.html.')
}
if (!html.trimStart().startsWith('<!DOCTYPE html>') || !inlineScripts.length) {
  throw new Error('The sole HTML application source is invalid or has no inline application script.')
}
if (/id=["']root["']|src=["']\/src\/main\.tsx["']|@vite\/client/i.test(markup)) {
  throw new Error('A secondary React/Vite application entry was found.')
}

await rm(output, { recursive: true, force: true })
await mkdir(output, { recursive: true })
await Promise.all([
  writeFile(resolve(output, 'index.html'), html),
  writeFile(resolve(output, '_headers'), headers),
  writeFile(resolve(output, '_redirects'), redirects),
])
await cp(resolve(root, 'public/data'), resolve(output, 'data'), { recursive: true })

const dataFiles = ['film-festivals.json', 'screenwriting-library.json', 'submissions-weekly.json']
for (const file of dataFiles) {
  const raw = await readFile(resolve(output, 'data', file), 'utf8')
  JSON.parse(raw)
}

const builtHtml = await readFile(resolve(output, 'index.html'), 'utf8')
if (builtHtml !== html) {
  throw new Error('The Pages output must be an exact copy of screenwriter-ui.html.')
}

console.log('Pages build verified: one HTML source, generated CSP, clean output.')
