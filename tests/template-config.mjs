import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PROJECT_MATERIAL_TEMPLATES, PROJECT_TYPES } from '../shared/project-material-templates.ts'

const worker = await readFile(new URL('../worker/index.ts', import.meta.url), 'utf8')
const ui = await readFile(new URL('../screenwriter-ui.html', import.meta.url), 'utf8')

assert.equal(new Set(PROJECT_TYPES).size, PROJECT_TYPES.length, 'project type keys must be unique')
assert.ok(PROJECT_TYPES.length >= 14, 'the project catalogue must retain all supported creative types')
for (const type of PROJECT_TYPES) {
  const templates = PROJECT_MATERIAL_TEMPLATES[type]
  assert.ok(Array.isArray(templates) && templates.length > 0, type + ' must define its own material sequence')
  assert.equal(new Set(templates).size, templates.length, type + ' must not repeat material templates')
}
assert.match(worker, /import \\{ PROJECT_MATERIAL_TEMPLATES, PROJECT_TYPES \\} from ['"]\\.\\.\\/shared\\/project-material-templates['"]/, 'Worker must consume the shared catalogue')
assert.match(worker, /const allowed = PROJECT_TYPES/, 'project creation validation must use the same project type authority')
assert.doesNotMatch(worker, /const PROJECT_MATERIAL_TEMPLATES\\s*:/, 'Worker must not define a second material catalogue')
assert.match(ui, /var MATERIAL_TEMPLATE_RENDERERS\\s*=\\s*\\{/, 'editor must have one explicit renderer registry')
assert.doesNotMatch(ui, /MATERIAL_TEMPLATE_RENDERERS_BY_PROJECT/, 'project-specific renderers must live in the same registry')
assert.match(ui, /projectRegistry\\[title\\]\\|\\|sharedRegistry\\[title\\]/, 'project renderer must override shared renderer before legacy fallback')

for (const type of ['电影', '纪录片', 'Vlog', '综艺', '广告短片', '戏曲剧本', '广播剧', '分镜头创作']) {
  assert.ok(PROJECT_MATERIAL_TEMPLATES[type], 'required specialized project type missing: ' + type)
}
console.log('Canonical project template catalogue and renderer authority checks passed.')
