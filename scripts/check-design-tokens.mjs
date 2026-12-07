import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const [tokens, css, components, html] = await Promise.all([
  readFile(new URL('../public/css/design-tokens.css', import.meta.url), 'utf8'),
  readFile(new URL('../public/css/app.css', import.meta.url), 'utf8'),
  readFile(new URL('../public/css/components.css', import.meta.url), 'utf8'),
  readFile(new URL('../screenwriter-ui.html', import.meta.url), 'utf8'),
])

const required = [
  '--color-canvas', '--color-surface', '--color-text-primary', '--color-text-secondary',
  '--color-brand', '--color-accent', '--font-family-sans', '--font-family-serif',
  '--font-size-base', '--font-size-lg', '--line-height-normal',
]
for (const token of required) assert.ok(tokens.includes(token + ':'), 'missing design token: ' + token)
assert.ok(html.indexOf('/css/design-tokens.css') < html.indexOf('/css/app.css'), 'design tokens must load before application CSS')
assert.ok(html.indexOf('/css/app.css') < html.indexOf('/css/components.css'), 'shared components must load after module CSS')
assert.ok(css.includes('--color-brand') && css.includes('--font-size-base'), 'application CSS must consume semantic tokens')
for (const token of ['--component-card-bg', '--component-card-subtle-bg', '--component-card-border', '--component-control-bg', '--component-selected-bg']) {
  assert.ok(tokens.includes(token + ':'), 'missing shared component token: ' + token)
}
assert.ok(components.includes('.ui-card') && components.includes('.ui-control'), 'shared component primitives must be defined')

const hardcodedFontSizes = [...css.matchAll(/font-size\s*:\s*(?:\d+(?:\.\d+)?px)(?=\s*[;}!])/g)]
assert.equal(hardcodedFontSizes.length, 0, 'shared CSS font-size declarations must use type tokens: ' + hardcodedFontSizes.slice(0, 8).map(x => x[0]).join(', '))

const hardcodedFontShorthands = [...css.matchAll(/font\s*:\s*(?:(?:[1-9]00)\s+)?\d+(?:\.\d+)?px(?:\/|\s)/g)]
assert.equal(hardcodedFontShorthands.length, 0, 'shared CSS font shorthands must use type tokens: ' + hardcodedFontShorthands.slice(0, 8).map(x => x[0]).join(', '))

const importantCount = (css.match(/!important/gi) || []).length
assert.ok(importantCount <= 148, 'unreviewed !important growth: ' + importantCount + ' (review print/export, hidden state and responsive overrides before adding more)')
console.log('Design tokens: required semantic palette and type tokens present; shared font sizes tokenized; ' + importantCount + ' !important declarations remain under the reviewed ceiling.')
