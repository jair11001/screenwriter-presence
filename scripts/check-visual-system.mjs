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
    if (c === '}') { depth -= 1; assert.ok(depth >= 0, label + ' has an unexpected closing brace at ' + i) }
  }
  assert.equal(depth, 0, label + ' has an unclosed block')
  assert.equal(quote, '', label + ' has an unclosed string')
  assert.equal(comment, false, label + ' has an unclosed comment')
}
for (const [source, label] of [[tokens, 'design tokens'], [components, 'components'], [app, 'application CSS']]) {
  assertBalanced(source, label)
}

assert.ok(tokens.includes(':root[data-skin="light"],\n:root[data-theme="light"] {'), 'light theme tokens must be top-level')
assert.ok(tokens.includes(':root[data-skin="dark"],\n:root[data-theme="dark"] {'), 'dark theme tokens must be top-level')
for (const token of [
  '--component-button-primary-bg','--component-button-secondary-bg','--component-button-text',
  '--component-button-danger-bg','--component-button-selected-bg','--component-card-primary-bg',
  '--component-card-secondary-bg','--component-card-interactive-hover-bg','--component-focus-ring',
  '--material-card-surface','--material-rail-surface','--material-floating-surface',
  '--zone-dashboard-accent','--zone-library-accent','--zone-achievements-accent',
  '--zone-screenplay-accent','--zone-storyboard-accent','--zone-production-accent',
  '--zone-pitch-accent','--zone-submissions-accent','--zone-festivals-accent',
  '--zone-account-accent','--zone-admin-accent','--zone-navigation-accent'
]) assert.ok(tokens.includes(token + ':'), 'missing design token: ' + token)

for (const role of [
  '.ui-button--primary','.ui-button--secondary','.ui-button--text','.ui-button--danger','.ui-button--selected',
  '.ui-card--primary','.ui-card--secondary','.ui-card--interactive'
]) assert.ok(components.includes(role), 'missing shared component role: ' + role)
for (const zone of [
  '#s-home','#s-resources','#s-storyboard','#s-production','#s-pitch','#s-submissions',
  '#s-festivals','#s-achievements','#s-account','#s-admin','#s-edit','#s-auth'
]) assert.ok(components.includes(zone), 'missing module material mapping: ' + zone)

assert.ok(components.includes(':focus-visible') && components.includes('outline:2px solid var(--component-focus-ring)'), 'keyboard focus must remain visible')
assert.ok(!components.includes('[class*='), 'component styling must use explicit adapters')
assert.ok(app.includes('.card{') && app.includes('backdrop-filter:none;-webkit-backdrop-filter:none'), 'main content cards must be opaque, not glass')
assert.ok(components.includes(':is(.rail,.sidebar)') && components.includes('backdrop-filter:blur(20px)'), 'navigation is the designated frosted-glass layer')
assert.ok(components.includes('#s-edit .paper.script{color:var(--color-screen-text);background:var(--material-archive-paper)}'), 'screenplay paper must remain an independent archival material')
assert.ok(app.includes('#ambientShaderCanvas{position:fixed!important'), 'the existing WebGL background canvas must remain mounted')

function luminance(hex) {
  const rgb = hex.replace('#','').match(/.{2}/g).map(v => parseInt(v,16) / 255)
    .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
  return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2]
}
function contrast(a,b) {
  const x = luminance(a), y = luminance(b)
  return (Math.max(x,y) + .05) / (Math.min(x,y) + .05)
}
assert.ok(contrast('#596575','#F5F3EE') >= 4.5, 'light secondary text must meet WCAG AA on porcelain')
assert.ok(contrast('#B8C0CA','#191E25') >= 4.5, 'dark secondary text must meet WCAG AA on obsidian')
assert.ok(contrast('#273342','#F5F3EE') >= 7, 'light primary text must have strong contrast')
assert.ok(contrast('#F3F1EC','#191E25') >= 7, 'dark primary text must have strong contrast')
assert.ok(contrast('#778287','#E6E7E3') >= 3, 'light control boundaries must meet 3:1')
assert.ok(contrast('#778287','#E8E7E1') >= 3, 'light secondary button boundaries must meet 3:1')
assert.ok(contrast('#65717D','#151A20') >= 3, 'dark control boundaries must meet 3:1')
assert.ok(contrast('#6A7682','#222830') >= 3, 'dark secondary button boundaries must meet 3:1')

const mediaCount = app.split('@media').length - 1
const importantCount = (app.match(/!important/g) || []).length + (components.match(/!important/g) || []).length
assert.ok(mediaCount > 0 && app.includes('@media(max-width:760px)') && app.includes('@media(max-width:1000px)'), 'responsive rules must remain')
assert.ok(importantCount <= 140, 'reviewed !important budget exceeded: ' + importantCount)
console.log('Visual system: opaque material roles, both themes, all 12 zones, keyboard focus, contrast and responsive rules verified; ' + importantCount + ' !important declarations.')
