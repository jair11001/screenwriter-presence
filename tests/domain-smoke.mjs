import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const source = await readFile(new URL('../src/domain/screenplay.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`
const { nextSceneNumber } = await import(moduleUrl)

const materialSaveSource = await readFile(new URL('../src/domain/materialSave.ts', import.meta.url), 'utf8')
const materialSaveCompiled = ts.transpileModule(materialSaveSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText
const materialSaveUrl = `data:text/javascript;base64,${Buffer.from(materialSaveCompiled).toString('base64')}`
const { isMaterialConflictError, materialTargetsChanged } = await import(materialSaveUrl)

assert.equal(nextSceneNumber([], 1), '1-01', 'new episodes start with a two-digit scene suffix')
assert.equal(nextSceneNumber([{ scene_number: '1-01' }, { scene_number: '1-03' }], 1), '1-04', 'episode numbering follows the highest existing scene number')
assert.equal(nextSceneNumber([{ scene_number: '01' }, { scene_number: '03' }]), '04', 'deleted scene numbers are not reused')
assert.equal(nextSceneNumber([{ scene_number: '1' }, { scene_number: '2' }]), '3', 'project-level numeric numbering stays consistent')
assert.equal(nextSceneNumber([{ scene_number: '01' }, { scene_number: '02' }, { scene_number: '03' }]), '04', 'sequential numbering remains unique')
assert.equal(nextSceneNumber([{ scene_number: '01' }, { scene_number: '03' }], null), '04', 'numbering remains stable without an episode')

console.log('Domain checks passed: scene numbering remains sequential and unique after deletions and across episodes.')

assert.equal(materialTargetsChanged(undefined, 0, 10000), true, 'missing target baseline requires a save')
assert.equal(materialTargetsChanged({ min: 0, max: 10000 }, 0, 10000), false, 'unchanged word targets do not require a save')
assert.equal(materialTargetsChanged({ min: 0, max: 10000 }, 500, 10000), true, 'changed minimum target requires a save')
assert.equal(materialTargetsChanged({ min: 0, max: 10000 }, 0, 12000), true, 'changed maximum target requires a save')
assert.equal(isMaterialConflictError(new Error('版本冲突')), true, 'conflict errors are recognized')
assert.equal(isMaterialConflictError(new Error('HTTP 409')), true, 'HTTP 409 is recognized')
assert.equal(isMaterialConflictError(new Error('网络连接失败')), false, 'network errors are not conflicts')

const legacyApp = await readFile(new URL('../public/app.js', import.meta.url), 'utf8')
const workerSource = await readFile(new URL('../worker/index.ts', import.meta.url), 'utf8')
const defaultTemplateBlock = workerSource.match(/const templates:Record<string,string\[\]> = \{([\s\S]*?)\n  \}/)
assert.ok(defaultTemplateBlock, 'project creation defaults must be discoverable')
const defaultMaterialTypes = [...defaultTemplateBlock[1].matchAll(/'[^']+':\[(.*?)\]/gs)]
  .flatMap(match => [...match[1].matchAll(/'([^']+)'/g)].map(item => item[1]))
const materialMetaBlock = legacyApp.match(/var materialMeta=\{([\s\S]*?)\n\};/)
assert.ok(materialMetaBlock, 'production material metadata map must exist')
const materialMap = [...materialMetaBlock[1].matchAll(/"([^"]+)":\["([^"]+)"/g)]
const mappedTypes = new Set(materialMap.map(match => match[1]))
const missingMaterialTypes = [...new Set(defaultMaterialTypes)].filter(type => !mappedTypes.has(type))
assert.deepEqual(missingMaterialTypes, [], 'every default material category must have its own label, group and guidance mapping')
const baseKinds = legacyApp.match(/var KIND=\{([\s\S]*?)\nfunction meter/)
assert.ok(baseKinds, 'production material template registry must exist')
const availableKinds = new Set([
  ...[...baseKinds[1].matchAll(/\b([A-Za-z]+):function/g)].map(match => match[1]),
  ...[...legacyApp.matchAll(/KIND\.([A-Za-z]+)\s*=/g)].map(match => match[1]),
])
const formBlock = legacyApp.match(/var FORM_TEMPLATES=\{([\s\S]*?)\n\};/)
assert.ok(formBlock, 'structured template definitions must exist')
for (const match of formBlock[1].matchAll(/^([A-Za-z]+):\[/gm)) availableKinds.add(match[1])
const missingTemplates = materialMap.map(match => ({type:match[1],kind:match[2]}))
  .filter(item => !availableKinds.has(item.kind))
assert.deepEqual(missingTemplates, [], 'every mapped material category must resolve to a concrete editor template')
assert.equal(materialMap.find(match => match[1] === '人物关系表')?.[2], 'relations', 'relationship table must use its dedicated relationship template')
assert.match(legacyApp, /KIND\.relations=function/, 'relationship template must be explicitly defined')
const kindGroups = new Map()
for (const match of materialMap) {
  const types = kindGroups.get(match[2]) ?? []
  types.push(match[1])
  kindGroups.set(match[2], types)
}
const duplicatedKinds = [...kindGroups.entries()].filter(([kind, types]) =>
  types.length > 1 && !(kind === 'script' && types.length === 2 && types.includes('文学剧本') && types.includes('单集剧本')))
assert.deepEqual(duplicatedKinds, [], 'each material category must have a distinct template; only screenplay formats may share the screenplay editor')

console.log('Material template checks passed: all project defaults map to dedicated editor templates, including the relationship table.')
