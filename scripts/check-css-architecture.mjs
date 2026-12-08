import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const css = await readFile(new URL('../public/css/app.css', import.meta.url), 'utf8')
assert.ok(css.trim(), 'the canonical stylesheet must not be empty')
const tokenRules = parseRules(css.replace(/\/\*[\s\S]*?\*\//g, ''))
const hasTopLevelThemeRoot = theme => tokenRules.some(rule => rule.context === 'root' && rule.selector.split(',').map(selector => selector.trim()).includes(`:root[data-skin="${theme}"]`) && rule.selector.split(',').map(selector => selector.trim()).includes(`:root[data-theme="${theme}"]`))
assert.ok(hasTopLevelThemeRoot('light'), 'light theme tokens must be a top-level root rule')
assert.ok(hasTopLevelThemeRoot('dark'), 'dark theme tokens must be a top-level root rule')
assert.ok(tokenRules.every(rule => !rule.context.includes(':root[data-skin')), 'theme selectors must not be nested inside the base root declaration')
assert.ok(!/\[class\*=/i.test(css), 'shared adapters must not target arbitrary class-name substrings')
for (const token of ['--component-button-primary-bg','--component-button-secondary-bg','--component-button-text','--component-button-danger-bg','--component-button-selected-bg','--component-card-secondary-bg','--component-card-interactive-hover-bg']) {
  assert.ok(css.includes(token + ':'), 'missing canonical visual role token: ' + token)
}
assert.ok(css.includes('.btn.pri') && css.includes('.btn.danger') && css.includes('.chip'), 'active button and chip roles must have shared adapters')
assert.ok(css.includes('.ui-card') && css.includes('.ui-card--interactive'), 'active card primitives must have shared adapters')
assert.ok(css.includes(':focus-visible') && css.includes('var(--component-focus-ring)'), 'keyboard focus must use the canonical focus token')

assert.ok(css.includes('Theme-aware surfaces and workspace compatibility adapters'), 'shared component adapters must live in the canonical stylesheet')
assert.ok(css.includes(':root[data-skin="dark"] #s-auth .login-brand-copy h1'), 'dark login brand title must use an explicit high-contrast theme override')
assert.ok(css.includes(':root[data-skin="dark"] #s-auth .login-brand-line > p'), 'dark login tagline must use an explicit high-contrast theme override')

const moduleAdapterBlock = css.slice(css.indexOf('Theme-aware surfaces and workspace compatibility adapters'))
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
    const head = source.slice(selectorStart, position).replace(/\/\*[\s\S]*?\*\//g, '').trim().replace(/\s+/g, ' ')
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
      const raw = body.slice(start, index).replace(/\/\*[\s\S]*?\*\//g, '')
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

const rules = parseRules(css)
const importantDeclarations = rules.flatMap(rule => parseDeclarations(rule.body)
  .filter(declaration => declaration.important)
  .map(declaration => ({ context: rule.context, selector: rule.selector, property: declaration.property })))
const isIntentionalImportant = declaration =>
  (declaration.context === 'root' && declaration.selector === '[hidden]' && declaration.property === 'display') ||
  (declaration.context.includes('prefers-reduced-motion:reduce') && (
    (declaration.selector === '*,*::before,*::after' && ['animation','transition'].includes(declaration.property)) ||
    (declaration.selector === 'html,body' && declaration.property === 'scroll-behavior')
  )) ||
  (declaration.context.includes('max-width:700px') && declaration.selector === 'input,select,textarea,.in' && declaration.property === 'font-size') ||
  (declaration.context.includes('@media print') && (
    (declaration.selector === 'body>*:not(.wb-print-root)' && declaration.property === 'display') ||
    (['#s-edit .paper.script','#s-edit .paper.script p','#s-edit .paper.board *'].includes(declaration.selector) && declaration.property === 'color')
  ))
const unexpectedImportant = importantDeclarations.filter(declaration => !isIntentionalImportant(declaration))
assert.deepEqual(unexpectedImportant, [], 'only documented hidden-state, accessibility, touch-zoom and print-isolation exceptions may use !important: ' + JSON.stringify(unexpectedImportant))
assert.ok(importantDeclarations.length <= 9, 'intentional !important exception count must not grow without review')
const selectorGroups = new Map()
for (const rule of rules) {
  const key = rule.context + '|||' + rule.selector
  selectorGroups.set(key, (selectorGroups.get(key) || 0) + 1)
}
const repeatedSelectors = [...selectorGroups].filter(([, count]) => count > 1)
assert.equal(repeatedSelectors.length, 0, 'each selector must have one authoritative rule per media/supports scope: ' + repeatedSelectors.map(([key, count]) => count + ' × ' + key).join('; '))

const sharedSystemStart = css.indexOf('/* Shared material, component and interaction primitives. */')
const openingSequenceStart = css.indexOf('/* Opening sequence presentation, scoped to the intro overlay. */')
assert.ok(sharedSystemStart >= 0 && openingSequenceStart > sharedSystemStart, 'shared design-system section boundaries must be explicit')
const sharedSystemCss = css.slice(sharedSystemStart, openingSequenceStart)
assert.ok(!/!important/i.test(sharedSystemCss), 'shared design-system primitives must not rely on !important overrides')
assert.ok(!/!important/i.test(css.slice(sharedSystemStart, openingSequenceStart)), 'shared design-system primitives must not rely on !important overrides')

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

const [uiMarkup, platformScript, workbenchModule, achievementsModule, storyboardModule, appSource, kaichangRuntimeSource] = await Promise.all([
  readFile(new URL('../screenwriter-ui.html', import.meta.url), 'utf8'),
  readFile(new URL('../public/js/platform.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/workbench.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/achievements.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/storyboard.js', import.meta.url), 'utf8'),
  readFile(new URL('../public/js/app.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/kaichang-runtime.js', import.meta.url), 'utf8'),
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
const ui = uiMarkup + '\n' + platformScript + '\n' + uiScript + '\n' + kaichangRuntimeSource
const customPropertyDefinitions = new Set(rules.flatMap(rule => parseDeclarations(rule.body).map(declaration => declaration.property).filter(property => property.startsWith('--'))))
const customPropertyReferences = new Set(rules.flatMap(rule => parseDeclarations(rule.body).flatMap(declaration => [...declaration.value.matchAll(/var\(\s*(--[-\w]+)/g)].map(match => match[1]))))
const unusedCustomProperties = [...customPropertyDefinitions].filter(property => !customPropertyReferences.has(property))
assert.deepEqual(unusedCustomProperties, [], 'unused CSS custom properties must be removed: ' + unusedCustomProperties.join(', '))
// Only these six custom properties are intentionally authored at runtime; every other var() must resolve to a stylesheet token.
const dynamicCustomPropertyWriters = {
  '--mx': 'style.setProperty("--mx"',
  '--my': 'style.setProperty("--my"',
  '--i': 'style.setProperty("--i"',
  '--w': 'style.setProperty("--w"',
  '--fs': 'style.setProperty("--fs"',
  '--f': 'style="--f:',
}
const unresolvedCustomProperties = [...customPropertyReferences].filter(property => !customPropertyDefinitions.has(property) && !Object.hasOwn(dynamicCustomPropertyWriters, property))
assert.deepEqual(unresolvedCustomProperties, [], 'every CSS variable must be defined or explicitly runtime-driven: ' + unresolvedCustomProperties.join(', '))
for (const [property, writer] of Object.entries(dynamicCustomPropertyWriters)) {
  if (customPropertyReferences.has(property)) assert.ok(ui.includes(writer), 'runtime CSS variable has no writer: ' + property)
}
assert.ok(ui.includes('submission-card ui-card'), 'submission cards must consume the shared card primitive')
assert.ok(ui.includes('festival-film ui-card'), 'festival film cards must consume the shared card primitive')
assert.ok(ui.includes('library-module-card ui-card ui-card--interactive'), 'interactive library cards must consume the shared interactive card primitive')
const dynamicClassPrefixes = ['sb-cell-', 'sb-mode-']
const classNames = new Set()
const idNames = new Set()
for (const rule of rules) {
  for (const match of rule.selector.matchAll(/\.([A-Za-z_][\w-]*)/g)) classNames.add(match[1])
  for (const match of rule.selector.matchAll(/#([A-Za-z_][\w-]*)/g)) idNames.add(match[1])
}
const hasSourceToken = token => new RegExp('(^|[^A-Za-z0-9_-])' + token + '(?=$|[^A-Za-z0-9_-])').test(ui)
const unusedClasses = [...classNames].filter(name => !hasSourceToken(name) && !dynamicClassPrefixes.some(prefix => name.startsWith(prefix)))
const unusedIds = [...idNames].filter(name => !hasSourceToken(name))
assert.deepEqual(unusedClasses, [], 'every app.css class selector must be referenced by the runtime UI or a documented dynamic prefix: ' + unusedClasses.join(', '))
assert.deepEqual(unusedIds, [], 'every app.css ID selector must be referenced by the runtime UI: ' + unusedIds.join(', '))

const archiveRootRules = rules.filter(rule => rule.selector === '.project-archive-groups')
assert.equal(archiveRootRules.length, 1, 'project archive must have one authoritative root layout rule')
assert.ok(!rules.some(rule => /#s-home\s+\.project-group-grid/.test(rule.selector)), 'legacy #s-home project-grid overrides must be removed')
const knowledgeTitleRule = rules.find(rule => rule.selector === '.film-knowledge-entry .library-card-main')
assert.ok(knowledgeTitleRule, 'film knowledge Chinese/English title row must have one scoped layout rule')
console.log('CSS architecture: ' + rules.length + ' rules; no repeated selectors, empty blocks, or identical declarations.')
