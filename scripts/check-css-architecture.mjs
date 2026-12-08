import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const [css, componentsCss, designTokens] = await Promise.all([
  readFile(new URL('../public/css/app.css', import.meta.url), 'utf8'),
  readFile(new URL('../public/css/components.css', import.meta.url), 'utf8'),
  readFile(new URL('../public/css/design-tokens.css', import.meta.url), 'utf8'),
])
assert.ok(css.trim(), 'the canonical application stylesheet must not be empty')
assert.ok(componentsCss.trim(), 'the shared component stylesheet must not be empty')
assert.ok(designTokens.trim(), 'the canonical design-token stylesheet must not be empty')
const tokenRules = parseRules(designTokens.replace(/\/\*[\s\S]*?\*\//g, ''))
assert.ok(tokenRules.some(rule => rule.context === 'root' && rule.selector === ':root[data-skin="light"], :root[data-theme="light"]'), 'light theme tokens must be a top-level root rule')
assert.ok(tokenRules.some(rule => rule.context === 'root' && rule.selector === ':root[data-skin="dark"], :root[data-theme="dark"]'), 'dark theme tokens must be a top-level root rule')
assert.ok(tokenRules.every(rule => !rule.context.includes(':root[data-skin')), 'theme selectors must not be nested inside the base root declaration')
assert.ok(!/\[class\*=/i.test(componentsCss), 'shared adapters must not target arbitrary class-name substrings')
for (const token of ['--component-button-primary-bg','--component-button-secondary-bg','--component-button-text','--component-button-danger-bg','--component-button-selected-bg','--component-card-primary-bg','--component-card-secondary-bg','--component-card-interactive-hover-bg']) {
  assert.ok(designTokens.includes(token + ':'), 'missing canonical visual role token: ' + token)
}
assert.ok(componentsCss.includes('.ui-button--primary') && componentsCss.includes('.ui-button--secondary') && componentsCss.includes('.ui-button--text') && componentsCss.includes('.ui-button--danger') && componentsCss.includes('.ui-button--selected'), 'five button roles must have shared adapters')
assert.ok(componentsCss.includes('.ui-card--primary') && componentsCss.includes('.ui-card--secondary') && componentsCss.includes('.ui-card--interactive'), 'three card tiers must have shared adapters')
assert.ok(componentsCss.includes(':focus-visible') && componentsCss.includes('var(--component-focus-ring)'), 'keyboard focus must use the canonical focus token')

assert.ok(!css.includes('Complete light-theme coverage for every workspace module'), 'workspace theme/component rules must live in components.css, not app.css')
assert.ok(componentsCss.includes('Theme-aware surfaces and workspace compatibility adapters'), 'shared component layer must own workspace theme adapters')
assert.ok(componentsCss.includes(':root[data-skin="dark"] #s-auth .login-brand-copy h1'), 'dark login brand title must use an explicit high-contrast theme override')
assert.ok(componentsCss.includes(':root[data-skin="dark"] #s-auth .login-brand-line > p'), 'dark login tagline must use an explicit high-contrast theme override')

const moduleAdapterBlock = componentsCss.slice(componentsCss.indexOf('Theme-aware surfaces and workspace compatibility adapters'))
assert.ok(!/\b(?:background|background-color):\s*#(?:fff|ffffff|f7f5ef|f3f1eb)\b/i.test(moduleAdapterBlock), 'module surface adapters must use semantic component surface tokens')
assert.ok(!/\b(?:border-color):\s*#(?:c9c4b9|bdb8ad|c5beb1)\b/i.test(moduleAdapterBlock), 'module borders must use semantic component border tokens')
assert.ok(!/\bbox-shadow:\s*0\s+\d+px\s+\d+px\s+rgba\(45,\s*39,\s*28/i.test(moduleAdapterBlock), 'module cards must use shared component shadow tokens')

function parseRules(source, context = 'root') {
  const rules = []
  let position = 0
  let selectorStart = 0
  while (position < source.length) {
    if (source.startsWith('/*', position)) {
      const end = source.indexOf('*/', position + 2)
      position = end < 0 ? source.length : end + 2
      continue
    }
    if (source[position] !== '{') {
      position += 1
      continue
    }
    const head = source.slice(selectorStart, position).trim().replace(/\s+/g, ' ')
    let depth = 1
    let cursor = position + 1
    let quote = ''
    let escaped = false
    let comment = false
    while (cursor < source.length && depth > 0) {
      const char = source[cursor]
      const next = source[cursor + 1]
      if (comment) {
        if (char === '*' && next === '/') {
          comment = false
          cursor += 2
          continue
        }
        cursor += 1
        continue
      }
      if (quote) {
        if (escaped) escaped = false
        else if (char === '\\') escaped = true
        else if (char === quote) quote = ''
        cursor += 1
        continue
      }
      if (char === '/' && next === '*') {
        comment = true
        cursor += 2
        continue
      }
      if (char === '"' || char === "'") {
        quote = char
        cursor += 1
        continue
      }
      if (char === '{') depth += 1
      else if (char === '}') depth -= 1
      cursor += 1
    }
    const body = source.slice(position + 1, cursor - 1)
    if (head.startsWith('@')) {
      if (body.trim()) rules.push(...parseRules(body, context + ' > ' + head))
      else rules.push({ selector: head, context, body })
    } else rules.push({ selector: head, context, body })
    position = cursor
    selectorStart = cursor
  }
  return rules
}

function parseDeclarations(body) {
  const declarations = []
  let start = 0
  let depth = 0
  let quote = ''
  let escaped = false
  let comment = false
  for (let index = 0; index <= body.length; index += 1) {
    const char = body[index]
    const next = body[index + 1]
    if (comment) {
      if (char === '*' && next === '/') {
        comment = false
        index += 1
      }
      continue
    }
    if (quote) {
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === quote) quote = ''
      continue
    }
    if (char === '/' && next === '*') {
      comment = true
      index += 1
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      continue
    }
    if (char === '(' || char === '[') depth += 1
    else if (char === ')' || char === ']') depth -= 1
    if ((char === ';' && depth === 0) || index === body.length) {
      const raw = body.slice(start, index)
      const match = raw.match(/^\s*(--[-\w]+|[-\w]+)\s*:\s*([\s\S]*)$/)
      if (match) {
        const value = match[2].trim()
        declarations.push({
          property: match[1].toLowerCase(),
          value: value.replace(/!\s*important\s*$/i, '').trim().replace(/\s+/g, ' '),
          important: /!\s*important\s*$/i.test(value),
        })
      }
      start = index + 1
    }
  }
  return declarations
}

const rules = parseRules(css + '\n' + componentsCss)
const selectorGroups = new Map()
for (const rule of rules) {
  const key = rule.context + '|||' + rule.selector
  selectorGroups.set(key, (selectorGroups.get(key) || 0) + 1)
}
// Primary-action buttons intentionally layer a shared base treatment and a skin-specific override.
const allowedLayeredSelectors = new Set(['root|||.btn.pri', 'root|||.btn.pri:hover'])
const repeatedSelectors = [...selectorGroups].filter(([key, count]) => count > 1 && !allowedLayeredSelectors.has(key))
assert.equal(repeatedSelectors.length, 0, 'each selector must have one authoritative rule per media/supports scope: ' + repeatedSelectors.map(([key, count]) => count + ' × ' + key).join('; '))

const emptyRules = rules.filter(rule => !rule.body.replace(/\/\*[\s\S]*?\*\//g, '').replace(/[;\s]/g, ''))
assert.equal(emptyRules.length, 0, 'empty and semicolon-only CSS patch rules must be removed')

for (const rule of rules) {
  const seen = new Set()
  for (const declaration of parseDeclarations(rule.body)) {
    const signature = [declaration.property, declaration.value, declaration.important].join('::')
    assert.ok(!seen.has(signature), 'duplicate declaration in ' + rule.context + ' / ' + rule.selector + ': ' + signature)
    seen.add(signature)
  }
}

const [uiMarkup, platformScript, workbenchModule, achievementsModule, storyboardModule, appSource] = await Promise.all([
  readFile(new URL('../screenwriter-ui.html', import.meta.url), 'utf8'),
  readFile(new URL('../public/js/platform.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/workbench.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/achievements.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/storyboard.js', import.meta.url), 'utf8'),
  readFile(new URL('../public/js/app.js', import.meta.url), 'utf8'),
])
let uiScript = appSource
for (const [marker, moduleSource] of [
  ['/*__WORKBENCH_MODULE__*/', workbenchModule],
  ['/*__ACHIEVEMENTS_MODULE__*/', achievementsModule],
  ['/*__STORYBOARD_MODULE__*/', storyboardModule],
]) {
  assert.equal(uiScript.split(marker).length, 2, 'each business module must be represented once in the CSS runtime audit')
  uiScript = uiScript.replace(marker, moduleSource)
}
const ui = uiMarkup + '\n' + platformScript + '\n' + uiScript
assert.ok(ui.includes('submission-card ui-card'), 'submission cards must consume the shared card primitive')
assert.ok(ui.includes('festival-film ui-card'), 'festival film cards must consume the shared card primitive')
assert.ok(ui.includes('library-module-card ui-card ui-card--interactive'), 'interactive library cards must consume the shared interactive card primitive')
const dynamicClassPrefixes = ['sb-cell-', 'sb-mode-']
// These are retained as runtime/data-driven surface hooks and are not literal HTML class tokens.
const documentedDynamicClasses = new Set(['sidebar', 'archive-panel', 'subcard', 'ui-card', 'ui-card--primary', 'ui-card--secondary', 'ui-card--subtle', 'ui-card--flat', 'ui-card--interactive', 'ui-toolbar', 'ui-control', 'ui-chip', 'ui-status', 'ui-button--primary', 'ui-button--secondary', 'ui-button--text', 'ui-button--danger', 'ui-button--selected'])
const classNames = new Set()
const idNames = new Set()
for (const rule of rules) {
  if (/:(not|has|is|where)\(/.test(rule.selector)) continue
  for (const match of rule.selector.matchAll(/\.([A-Za-z_][\w-]*)/g)) classNames.add(match[1])
  for (const match of rule.selector.matchAll(/#([A-Za-z_][\w-]*)/g)) idNames.add(match[1])
}
const unusedClasses = [...classNames].filter(name => !ui.includes(name) && !documentedDynamicClasses.has(name) && !dynamicClassPrefixes.some(prefix => name.startsWith(prefix)))
const unusedIds = [...idNames].filter(name => !ui.includes(name))
assert.deepEqual(unusedClasses, [], 'every app.css class selector must be referenced by the runtime UI or a documented dynamic prefix: ' + unusedClasses.join(', '))
assert.deepEqual(unusedIds, [], 'every app.css ID selector must be referenced by the runtime UI: ' + unusedIds.join(', '))

const archiveRootRules = rules.filter(rule => rule.selector === '.project-archive-groups')
assert.equal(archiveRootRules.length, 1, 'project archive must have one authoritative root layout rule')
assert.ok(!rules.some(rule => /#s-home\s+\.project-group-grid/.test(rule.selector)), 'legacy #s-home project-grid overrides must be removed')
const knowledgeTitleRule = rules.find(rule => rule.selector === '.film-knowledge-entry .library-card-main')
assert.ok(knowledgeTitleRule, 'film knowledge Chinese/English title row must have one scoped layout rule')
console.log('CSS architecture: ' + rules.length + ' rules; no repeated selectors, empty blocks, or identical declarations.')
