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

async function loadTypeScriptModule(path) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8')
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText
  return import('data:text/javascript;base64,'+Buffer.from(output).toString('base64'))
}

const materials = await loadTypeScriptModule('../src/domain/materials.ts')
const workflows = await loadTypeScriptModule('../src/domain/workflows.ts')
const projectTypeModule = await loadTypeScriptModule('../src/domain/projectTypes.ts')

const screenplayImport = await loadTypeScriptModule('../src/domain/screenplayImport.ts')
const importedScenes = screenplayImport.groupImportedParagraphs([
  {type:'sceneHeading',text:'内景 · 老矿区办公室 · 日'},
  {type:'action',text:'桌上放着一张旧矿区地图。'},
  {type:'characterCue',text:'老周'},
  {type:'dialogue',text:'这里以前每天都有人进出。'},
  {type:'sceneHeading',text:'外景 · 矿区道路 · 黄昏'},
  {type:'action',text:'风卷起路边的尘土。'},
])
assert.equal(importedScenes.length,2,'script import must split text into separate scenes')
assert.equal(importedScenes[0].heading,'内景 · 老矿区办公室 · 日','scene heading must be stored in the scene heading field')
assert.ok(importedScenes[0].html.includes('data-screenplay="dialogue"'),'imported dialogue must become a native dialogue node')
assert.ok(importedScenes[1].plainText.includes('风卷起路边的尘土'),'imported scene text must be preserved')

const importedDocxScenes = screenplayImport.groupImportedParagraphs([
  {type:'action',text:'项目封面标题'},
  {type:'action',text:'内容梗概摘要'},
  {type:'sceneHeading',text:'内景 · Word 导入场景 · 日'},
  {type:'action',text:'门被推开。'},
])
assert.equal(importedDocxScenes.length,1,'Word cover and synopsis pages must not be imported as screenplay scenes')
assert.equal(importedDocxScenes[0].heading,'内景 · Word 导入场景 · 日')


const definitions = materials.materialTypeOptions
assert.ok(definitions.length >= 25, 'the creative workspace must expose a broad set of writing templates')
assert.deepEqual(materials.getDefaultMaterialTargets('一句话故事'),{min:30,max:100})
assert.deepEqual(materials.getDefaultMaterialTargets('故事梗概'),{min:800,max:1500})
assert.deepEqual(materials.getDefaultMaterialTargets('投稿梗概（300—500字）'),{min:300,max:500})
assert.deepEqual(materials.getDefaultMaterialTargets('文学剧本','电影'),{min:25000,max:50000})
assert.notDeepEqual(materials.getDefaultMaterialTargets('一句话故事'),materials.getDefaultMaterialTargets('故事梗概'),'logline and synopsis must have different character-count limits')
assert.equal(new Set(definitions).size, definitions.length, 'material template types must be unique')
for (const type of definitions) {
  const definition = materials.getMaterialDefinition(type)
  assert.equal(definition.title, type, 'every material type must resolve to its own named template')
  assert.ok(definition.description.length > 30, type+' must explain its purpose')
  assert.ok(definition.sections.length >= 3, type+' must provide a useful writing structure')
}
const logline = materials.getMaterialDefinition('一句话故事')
const synopsis = materials.getMaterialDefinition('故事梗概')
assert.notDeepEqual(logline.sections, synopsis.sections, 'logline and synopsis must have different writing structures')
assert.notEqual(logline.writingMode, synopsis.writingMode, 'logline and synopsis must not share the same writing mode')
assert.ok(logline.sections.some(x=>/主人公|一句话/.test(x)), 'logline should focus on protagonist and concise premise')
assert.ok(synopsis.sections.some(x=>/高潮|结局|转折/.test(x)), 'synopsis should cover complete story development')
const relation = materials.getMaterialDefinition('人物关系表')
assert.ok(relation.sections.some(x=>/关系性质/.test(x)) && relation.sections.some(x=>/利益/.test(x)), 'relationship table must be about character relations')
for (const type of ['核心议题','拍摄对象','采访提纲','资料与史料','事实核查记录','叙事大纲','场景规划','解说词','拍摄脚本','剪辑结构']) {
  const definition=materials.getMaterialDefinition(type)
  assert.equal(definition.title,type, type+' must not fall back to a generic note template')
  assert.ok(!/参考片、采风、素材/.test(definition.description), type+' must not show unrelated fieldwork hints')
}
for (const type of ['电影','电视剧','网络剧','网络微短剧','纪录片','短片','动画']) {
  assert.ok(workflows.getWorkflowStages(type).length>=7, type+' must have a complete workflow')
}
assert.equal(workflows.getWorkflowView('拍摄脚本'),'episodes','documentary shooting script must open the scene-based workspace')
assert.equal(workflows.getWorkflowView('分镜头脚本'),'storyboard','shot-list material must open the dedicated storyboard workspace')
assert.ok(projectTypeModule.projectTypes.includes('分镜头创作'),'storyboard creation must be available as a standalone project type')
assert.ok(definitions.includes('分镜头脚本'),'documentary and visual projects must support a dedicated shot-list material')
console.log('Domain checks passed: every material has a dedicated writing template; logline, synopsis and documentary modules are distinct.')
