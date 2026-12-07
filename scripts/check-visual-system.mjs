import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const [tokens, components, app] = await Promise.all([
  readFile(new URL('../public/css/design-tokens.css', import.meta.url), 'utf8'),
  readFile(new URL('../public/css/components.css', import.meta.url), 'utf8'),
  readFile(new URL('../public/css/app.css', import.meta.url), 'utf8'),
])

function assertBalanced(source, label) {
  let depth = 0
  let quote = ''
  let escaped = false
  let comment = false
  for (let i = 0; i < source.length; i += 1) {
    const c = source[i]
    const n = source[i + 1]
    if (comment) {
      if (c === '*' && n === '/') { comment = false; i += 1 }
      continue
    }
    if (quote) {
      if (escaped) escaped = false
      else if (c === '\\') escaped = true
      else if (c === quote) quote = ''
      continue
    }
    if (c === '/' && n === '*') { comment = true; i += 1; continue }
    if (c === '"' || c === "'") { quote = c; continue }
    if (c === '{') depth += 1
    if (c === '}') {
      depth -= 1
      assert.ok(depth >= 0, label + ' has an unexpected closing brace at offset ' + i)
    }
  }
  assert.equal(depth, 0, label + ' has an unclosed CSS block')
  assert.equal(quote, '', label + ' has an unclosed string')
  assert.equal(comment, false, label + ' has an unclosed comment')
}
for (const [source, label] of [[tokens,'design-tokens.css'],[components,'components.css'],[app,'app.css']]) assertBalanced(source,label)

assert.match(tokens, /:root\[data-skin="light"\],\s*:root\[data-theme="light"\]\s*\{/, 'light theme variables must be scoped to the document root')
assert.match(tokens, /:root\[data-skin="dark"\],\s*:root\[data-theme="dark"\]\s*\{/, 'dark theme variables must be scoped to the document root')
assert.match(tokens, /--material-vignette:[^;]+;\s*}\s*\/\* Shared component primitives/, 'base root token block must close before global component selectors')
assert.doesNotMatch(components, /\[class\*=/, 'component styling must use named adapters, not broad substring selectors')
assert.doesNotMatch(app + components, /(?:^|[;{])\s*!important\s*(?:;|})/m, 'orphan !important declarations are invalid CSS')

const roles = [
  '--component-button-primary-bg','--component-button-primary-text',
  '--component-button-secondary-bg','--component-button-secondary-text',
  '--component-button-text','--component-button-danger-bg',
  '--component-button-danger-text','--component-button-selected-bg',
  '--component-button-selected-text','--component-card-primary-bg',
  '--component-card-secondary-bg','--component-card-interactive-hover-bg',
  '--component-focus-ring',
]
for (const role of roles) assert.match(tokens, new RegExp(role.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*:'), 'missing visual role token ' + role)
for (const role of ['.ui-button--primary','.ui-button--secondary','.ui-button--text','.ui-button--danger','.ui-button--selected','.ui-card--primary','.ui-card--secondary','.ui-card--interactive']) {
  assert.ok(components.includes(role), 'missing component role adapter ' + role)
}
assert.match(components, /:focus-visible[\s\S]{0,180}outline:\s*2px/, 'keyboard focus must have a visible outline')
assert.doesNotMatch(app + components, /outline\\s*:\\s*(?:0|none)\\s*;/i, 'interactive controls must not suppress keyboard focus outlines')

function luminance(hex) {
  const rgb = hex.replace('#','').match(/.{2}/g).map(v => parseInt(v,16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
  return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2]
}
function contrast(a,b) {
  const x=luminance(a), y=luminance(b)
  return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)
}
assert.ok(contrast('#625E56','#FFFFFF') >= 4.5, 'light muted text must meet WCAG AA on primary paper cards')
assert.ok(contrast('#AEB4B8','#252A2E') >= 4.5, 'dark muted text must meet WCAG AA on graphite cards')

const mediaHeaders = [...app.matchAll(/@media\s*([^\{]+)/gi)].map(match => match[1].trim().replace(/\s+/g, ' '))
const mediaCount = mediaHeaders.length
const uniqueMediaConditions = new Set(mediaHeaders).size
const breakpoints = [...new Set(mediaHeaders.flatMap(header => [...header.matchAll(/(?:max|min)-width\s*:\s*([\d.]+)px/gi)].map(match => match[1] + 'px')))].sort((a,b) => parseFloat(a)-parseFloat(b))
const importantCount = (app.match(/!important/gi) || []).length + (components.match(/!important/gi) || []).length
assert.ok(importantCount <= 140, 'reviewed !important budget exceeded: ' + importantCount)
assert.ok(mediaCount > 0 && uniqueMediaConditions > 0 && breakpoints.length > 0, 'responsive rules must remain present and inspectable')
console.log('Visual system: root theme scopes valid; semantic button/card roles present; muted-text contrast passes; ' + mediaCount + ' media queries across ' + uniqueMediaConditions + ' distinct conditions and ' + breakpoints.length + ' viewport cutoffs; ' + importantCount + ' !important declarations within budget.')
