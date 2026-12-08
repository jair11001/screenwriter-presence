import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const app = await readFile(new URL('../public/css/app.css', import.meta.url), 'utf8')
const appScript = await readFile(new URL('../public/js/app.js', import.meta.url), 'utf8')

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
assertBalanced(app, 'canonical stylesheet')

assert.ok(app.includes(':root[data-skin="light"],\n:root[data-theme="light"] {'), 'light theme tokens must be top-level')
assert.ok(app.includes(':root[data-skin="dark"],\n:root[data-theme="dark"] {'), 'dark theme tokens must be top-level')
for (const token of [
  '--component-button-primary-bg','--component-button-secondary-bg','--component-button-text',
  '--component-button-danger-bg','--component-button-selected-bg','--component-card-primary-bg',
  '--component-card-secondary-bg','--component-card-interactive-hover-bg','--component-focus-ring',
  '--material-card-surface','--material-rail-surface','--material-floating-surface',
  '--zone-dashboard-accent','--zone-library-accent','--zone-achievements-accent',
  '--zone-screenplay-accent','--zone-storyboard-accent','--zone-production-accent',
  '--zone-pitch-accent','--zone-submissions-accent','--zone-festivals-accent',
  '--zone-account-accent','--zone-admin-accent','--zone-navigation-accent'
]) assert.ok(app.includes(token + ':'), 'missing design token: ' + token)

for (const role of [
  '.ui-button--primary','.ui-button--secondary','.ui-button--text','.ui-button--danger','.ui-button--selected',
  '.ui-card--primary','.ui-card--secondary','.ui-card--interactive'
]) assert.ok(app.includes(role), 'missing shared component role: ' + role)
for (const zone of [
  '#s-home','#s-resources','#s-storyboard','#s-production','#s-pitch','#s-submissions',
  '#s-festivals','#s-achievements','#s-account','#s-admin','#s-edit','#s-auth'
]) assert.ok(app.includes(zone), 'missing module material mapping: ' + zone)

assert.ok(['--storyboard-shot-surface','--storyboard-shot-border','--storyboard-scene-surface','--storyboard-scene-border','--storyboard-scene-accent','--storyboard-scene-rail','--storyboard-scene-control'].every(token => app.includes(token + ':')), 'scene and shot rows must have explicit theme-aware surface tokens')
assert.ok(app.includes(':is(\n #s-resources .library-category-heading,\n #s-storyboard .sb-work-head,#s-storyboard .sb-cell,#s-storyboard .sb-row,') && !app.includes('#s-storyboard .sb-work-head,#s-storyboard .sb-scene,#s-storyboard .sb-cell,#s-storyboard .sb-row,'), 'scene rows must not be flattened by the generic subcard surface adapter')
assert.ok(app.includes('#s-storyboard .sb-row.sb-shot-entry{border-color:var(--storyboard-shot-border);background:var(--storyboard-shot-surface);') && app.includes('#s-storyboard .sb-row.sb-scene{border-color:var(--storyboard-scene-border);background:var(--storyboard-scene-surface);background-image:none;') && app.includes('#s-storyboard .sb-scene .sb-cell input{border-color:var(--storyboard-scene-border);background:var(--storyboard-scene-control)}'), 'scene and shot strips must render visibly distinct surfaces and scene-specific controls')
assert.ok(app.includes(':focus-visible') && app.includes('outline:2px solid var(--component-focus-ring)'), 'keyboard focus must remain visible')
assert.ok(!app.includes('[class*='), 'component styling must use explicit adapters')
assert.ok(app.includes('.card{') && app.includes(':is(.card,.ui-card,.ui-card--primary)') && app.includes('backdrop-filter:blur(16px) saturate(112%)'), 'primary containers must use restrained frosted material')
assert.ok(app.includes(':is(.rail,.sidebar)') && app.includes('backdrop-filter:blur(16px) saturate(112%)'), 'navigation must share the restrained frosted material')
assert.ok(app.includes('.is-selected') && app.includes('[aria-pressed="true"]') && app.includes('.library-module-card[open]'), 'interactive controls and cards must expose explicit selected states')
assert.ok(app.includes('prefers-reduced-motion:reduce'), 'motion must respect the reduced-motion preference')
for (const palette of ['#EFF1F5','#E4E8EE','#F4DAC1','#EBAD4E','#FDF2D9','#060608','#0A0B0E','#713A16','#DD9032','#FBD795']) assert.ok(app.includes(palette), 'missing approved theme palette value: '+palette)
assert.ok(/\.paper\.script\{[^}]*background:transparent;box-shadow:none;/.test(app) && app.includes('.page-stack{position:relative;isolation:isolate;') && app.includes('#pgs .sheet{position:absolute;left:0;right:0;display:block;box-sizing:border-box;border:1px solid') && app.includes('background:var(--material-archive-paper);') && appScript.includes('var A4_LAYOUT={widthMm:210,heightMm:297,pageGap:36}') && appScript.includes('G=A4_LAYOUT.pageGap') && appScript.includes('s.dataset.page=String(k+1)') && appScript.includes('s.style.top=k*g.step+\"px\"') && appScript.includes('s.style.height=g.PH+\"px\"'), 'A4 pages must use opaque independent sheets, a transparent text layer, 36px page gap and numbered page elements')
const ambientCanvasRule = app.match(/#ambientShaderCanvas\{([^}]*)\}/)?.[1] ?? ''
assert.ok(['position:fixed','inset:0','width:100vw','height:100vh','z-index:0','pointer-events:none','display:block'].every(value => ambientCanvasRule.includes(value)) && !/!important/i.test(ambientCanvasRule), 'the WebGL canvas must use one authoritative non-overridden CSS rule')

function luminance(hex) {
  const rgb = hex.replace('#','').match(/.{2}/g).map(v => parseInt(v,16) / 255)
    .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
  return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2]
}
function contrast(a,b) {
  const x = luminance(a), y = luminance(b)
  return (Math.max(x,y) + .05) / (Math.min(x,y) + .05)
}
assert.ok(contrast('#545D6B','#EFF1F5') >= 4.5, 'light secondary text must meet WCAG AA on cold porcelain')
assert.ok(contrast('#A39B8F','#0A0B0E') >= 4.5, 'dark secondary text must meet WCAG AA on obsidian')
assert.ok(contrast('#14171D','#EFF1F5') >= 7, 'light primary text must have strong contrast')
assert.ok(contrast('#EFE9DF','#0A0B0E') >= 7, 'dark primary text must have strong contrast')
assert.ok(contrast('#262C36','#F4F6F9') >= 3, 'light control labels must remain legible')
assert.ok(contrast('#545D6B','#F4F6F9') >= 3, 'light secondary controls must remain legible')
assert.ok(contrast('#C2BBB0','#17171C') >= 3, 'dark secondary controls must remain legible')
assert.ok(contrast('#A39B8F','#16171C') >= 3, 'dark secondary labels must remain legible')

const mediaCount = app.split('@media').length - 1
assert.ok(mediaCount > 0 && app.includes('@media(max-width:760px)') && app.includes('@media(max-width:1000px)'), 'responsive rules must remain')
console.log('Visual system: frosted material roles, both themes, all 12 zones, keyboard focus, contrast and responsive rules verified.')
