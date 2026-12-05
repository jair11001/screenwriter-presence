import { readFile } from 'node:fs/promises'

const html = await readFile(new URL('../screenwriter-ui.html', import.meta.url), 'utf8')
const match = html.match(/<style\b[^>]*>([\s\S]*?)<\/style>/i)
if (!match) throw new Error('The canonical inline stylesheet is missing.')

const css = match[1]

function duplicateDeclaration(body) {
  const declarations = []
  let start = 0
  let depth = 0
  let quote = ''
  let comment = false
  for (let i = 0; i < body.length; i += 1) {
    if (comment) {
      if (body.slice(i, i + 2) === '*/') { comment = false; i += 1 }
      continue
    }
    if (quote) {
      if (body[i] === '\\') i += 1
      else if (body[i] === quote) quote = ''
      continue
    }
    if (body.slice(i, i + 2) === '/*') { comment = true; i += 1; continue }
    if (body[i] === '"' || body[i] === "'") { quote = body[i]; continue }
    if (body[i] === '(' || body[i] === '[') depth += 1
    else if (body[i] === ')' || body[i] === ']') depth -= 1
    else if (body[i] === ';' && depth === 0) {
      declarations.push(body.slice(start, i))
      start = i + 1
    }
  }
  if (body.slice(start).trim()) declarations.push(body.slice(start))
  const seen = new Set()
  for (const declaration of declarations) {
    const clean = declaration.replace(/\/\*[\s\S]*?\*\//g, '').trim()
    const colon = clean.indexOf(':')
    if (colon <= 0) continue
    const property = clean.slice(0, colon).trim()
    const value = clean.slice(colon + 1).trim().replace(/\s+/g, ' ')
    const key = property + '::' + value
    if (seen.has(key)) return property
    seen.add(key)
  }
  return null
}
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
    if (css[i] === '\\') i += 1
    else if (css[i] === quote) quote = ''
    continue
  }
  if (css.slice(i, i + 2) === '/*') { comment = true; i += 1; continue }
  if (css[i] === '"' || css[i] === "'") { quote = css[i]; continue }
  if (css[i] === '{') {
    const head = css.slice(boundary, i).replace(/\/\*[\s\S]*?\*\//g, '').trim()
    if (stack.some((parent) => !parent.atRule)) throw new Error('Unexpected nested CSS rule inside ' + stack[stack.length - 1].head)
    stack.push({ head, atRule: head.startsWith('@'), open: i })
    boundary = i + 1
    continue
  }
  if (css[i] === '}') {
    const node = stack.pop()
    if (node && !node.atRule) {
      const context = stack.filter((item) => item.atRule).map((item) => item.head.replace(/\s+/g, ' ').trim()).join(' | ')
      if (!context.includes('@keyframes')) {
        const selector = node.head.replace(/\s+/g, ' ').trim()
        const key = context + ' :: ' + selector
        if (seen.has(key)) throw new Error('Duplicate CSS selector in the same cascade scope: ' + key)
        seen.set(key, true)
      }
      const repeatedProperty = duplicateDeclaration(css.slice(node.open + 1, i))
      if (repeatedProperty) throw new Error('Identical duplicate CSS declaration "' + repeatedProperty + '" in ' + node.head)
    }
    boundary = i + 1
  }
}

console.log('CSS selector uniqueness check passed (' + seen.size + ' scoped rules).')
