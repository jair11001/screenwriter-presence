import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const [css, html] = await Promise.all([
  readFile(new URL('../public/css/app.css', import.meta.url), 'utf8'),
  readFile(new URL('../screenwriter-ui.html', import.meta.url), 'utf8'),
])
const required = [
  '--color-canvas', '--color-surface', '--color-text-primary', '--color-text-secondary',
  '--color-brand', '--color-accent', '--font-family-sans', '--font-family-serif',
  '--font-size-base', '--font-size-lg', '--line-height-normal',
]
for (const token of required) assert.ok(css.includes(token + ':'), 'missing design token: ' + token)
for (const token of ['--component-card-bg', '--component-card-subtle-bg', '--component-card-border', '--component-control-bg', '--component-selected-bg']) {
  assert.ok(css.includes(token + ':'), 'missing shared component token: ' + token)
}
assert.ok(css.includes('.ui-card') && css.includes('.ui-control'), 'shared component primitives must be defined in the canonical stylesheet')
assert.ok(css.includes(':root[data-skin="light"]') && css.includes(':root[data-skin="dark"]'), 'both skin token sets must live in the canonical stylesheet')
const stylesheetLinks = [...html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi)]
assert.equal(stylesheetLinks.length, 1, 'the product must load exactly one stylesheet')
assert.equal(stylesheetLinks[0][0], '<link rel="stylesheet" href="/css/app.css?v=__CSS_VERSION__">', 'the canonical stylesheet must use the build fingerprint placeholder')
assert.ok(!/design-tokens\.css|components\.css|kaichang\.css/.test(html), 'retired stylesheet entry points must not be referenced')
const openingStylesStart = css.indexOf('/* Opening sequence presentation, scoped to the intro overlay. */')
assert.ok(openingStylesStart > 0, 'opening sequence styles must be retained as a scoped section of the canonical stylesheet')
const sharedCss = css.slice(0, openingStylesStart)
const hardcodedFontSizes = [...sharedCss.matchAll(/font-size\s*:\s*(?:\d+(?:\.\d+)?px)(?=\s*[;}!])/g)]
assert.equal(hardcodedFontSizes.length, 0, 'shared CSS font-size declarations must use type tokens: ' + hardcodedFontSizes.slice(0, 8).map(x => x[0]).join(', '))
const hardcodedFontShorthands = [...sharedCss.matchAll(/font\s*:\s*(?:(?:[1-9]00)\s+)?\d+(?:\.\d+)?px(?:\/|\s)/g)]
assert.equal(hardcodedFontShorthands.length, 0, 'shared CSS font shorthands must use type tokens: ' + hardcodedFontShorthands.slice(0, 8).map(x => x[0]).join(', '))
const importantCount = (css.match(/!important/gi) || []).length
assert.ok(importantCount <= 148, 'unreviewed !important growth: ' + importantCount)
console.log('Design tokens, component primitives and opening styles verified in one fingerprinted stylesheet; ' + importantCount + ' !important declarations.')
