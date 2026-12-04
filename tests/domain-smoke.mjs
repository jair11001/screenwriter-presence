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
