import { readFile } from 'node:fs/promises'

const html = await readFile(new URL('../screenwriter-ui.html', import.meta.url), 'utf8')
const match = html.match(/<style\\b[^>]*>([\\s\\S]*?)<\\/style>/i)
if (!match) throw new Error('The canonical inline stylesheet is missing.')

const css = match[1]
const stack = []
const seen = new Map()
let boundary = 0
let quote = ''
let comment = false

for (let i = 0; i < css.length; i += 1) {
  if (comment) {
    if (css.slice(i, i + 2) === '*/') { comment = false; i += 1 }
    continue
  }
  if (quote) {
    if (css[i] === '\\\\') i += 1
    else if (css[i] === quote) quote = ''
    continue
  }
  if (css.slice(i, i + 2) === '/*') { comment = true; i += 1; continue }
  if (css[i] === '"' || css[i] === "'") { quote = css[i]; continue }
  if (css[i] === '{') {
    const head = css.slice(boundary, i).trim()
    stack.push({ head, atRule: head.startsWith('@'), open: i })
    boundary = i + 1
    continue
  }
  if (css[i] === '}') {
    const node = stack.pop()
    if (node && !node.atRule) {
      const context = stack.filter((item) => item.atRule).map((item) => item.head.replace(/\\s+/g, ' ').trim()).join(' | ')
      if (!context.includes('@keyframes')) {
        const selector = node.head.replace(/\\s+/g, ' ').trim()
        const key = context + ' :: ' + selector
        const previous = seen.get(key)
        if (previous) throw new Error('Duplicate CSS selector in the same cascade scope: ' + key)
        seen.set(key, true)
      }
    }
    boundary = i + 1
  }
}

console.log('CSS selector uniqueness check passed (' + seen.size + ' scoped rules).')
