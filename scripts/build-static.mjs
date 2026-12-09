import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const output = resolve(root, 'dist')
const kaichangSource = await readFile(resolve(root, 'src/kaichang-runtime.js'), 'utf8')
const posterAssetNames = (await readdir(resolve(root, 'public/kaichang')))
  .filter(name => /^kaichang-\d+\.webp$/i.test(name))
  .sort((a, b) => {
    const numberA = Number(a.match(/^kaichang-(\d+)/i)[1])
    const numberB = Number(b.match(/^kaichang-(\d+)/i)[1])
    return numberA - numberB || a.localeCompare(b)
  })
if (posterAssetNames.length < 40) throw new Error('The opening sequence requires at least 40 real WebP poster assets to sustain the 40-poster activity ceiling.')
const posterIds = posterAssetNames.map(name => Number(name.match(/^kaichang-(\d+)/i)[1]))
if (new Set(posterIds).size !== posterIds.length) throw new Error('The opening poster manifest contains duplicate numbered assets.')
const missingPosterIds = Array.from({ length: 118 }, (_, index) => index + 1).filter(id => !posterIds.includes(id))
console.log('Opening poster catalogue: ' + posterAssetNames.length + '/118 real WebP files; missing IDs: ' + (missingPosterIds.join(', ') || 'none'))
const posterPaths = posterAssetNames.map(name => './kaichang/' + name)
const posterMarker = 'const POSTER_SLOT_PATHS = __POSTER_SLOT_PATHS__;'
if (kaichangSource.split(posterMarker).length !== 2) throw new Error('Opening runtime poster manifest marker is missing or duplicated.')
let kaichangScript = kaichangSource.replace(posterMarker, 'const POSTER_SLOT_PATHS = ' + JSON.stringify(posterPaths) + ';')
if (/__POSTER_SLOT_PATHS__|POSTER_SLOT_COUNT|entries\[i % entries.length\]/.test(kaichangScript)) throw new Error('A placeholder or repeated poster slot remained in the built runtime.')
// Preserve the original cinematic renderer quality: full DPR cap, 16×24 poster geometry,
// anisotropic filtering, RoomEnvironment reflections, Bloom and the cinematic shader pipeline.
const kaichangScriptVersion = createHash('sha256').update(kaichangScript).digest('hex').slice(0, 16)

const [html, headerTemplate, redirects] = await Promise.all([
  readFile(resolve(root, 'screenwriter-ui.html'), 'utf8'),
  readFile(resolve(root, 'public/_headers'), 'utf8'),
  readFile(resolve(root, 'public/_redirects'), 'utf8'),
])

const markup = html.replace(/<!--[\s\S]*?-->/g, '')
const stylesheet = await readFile(resolve(root, 'public/css/app.css'), 'utf8')
const platformScript = await readFile(resolve(root, 'public/js/platform.js'), 'utf8')
const [workbenchModule, achievementsModule, storyboardModule, applicationSource] = await Promise.all([
  readFile(resolve(root, 'src/modules/workbench.js'), 'utf8'),
  readFile(resolve(root, 'src/modules/achievements.js'), 'utf8'),
  readFile(resolve(root, 'src/modules/storyboard.js'), 'utf8'),
  readFile(resolve(root, 'public/js/app.js'), 'utf8'),
])
let applicationScript = applicationSource
for (const [marker, moduleSource] of [
  ['/*__WORKBENCH_MODULE__*/', workbenchModule],
  ['/*__ACHIEVEMENTS_MODULE__*/', achievementsModule],
  ['/*__STORYBOARD_MODULE__*/', storyboardModule],
]) {
  if (applicationScript.split(marker).length !== 2 || !moduleSource.trim()) {
    throw new Error('A frontend business module is missing or its assembly marker is not unique: ' + marker)
  }
  applicationScript = applicationScript.replace(marker, moduleSource)
}
if (/__WORKBENCH_MODULE__|__ACHIEVEMENTS_MODULE__|__STORYBOARD_MODULE__/.test(applicationScript)) {
  throw new Error('A frontend business module marker remained in the published runtime.')
}
const stylesheetVersion = createHash('sha256').update(stylesheet).digest('hex').slice(0, 16)
const platformScriptVersion = createHash('sha256').update(platformScript).digest('hex').slice(0, 16)
applicationScript = applicationScript.replace('/js/kaichang.js?v=__KAICHANG_JS_VERSION__', '/js/kaichang.js?v=' + kaichangScriptVersion)
const appScriptVersion = createHash('sha256').update(applicationScript).digest('hex').slice(0, 16)
const publishedHtml = html
  .replace('/css/app.css?v=__CSS_VERSION__', '/css/app.css?v=' + stylesheetVersion)
  .replace('/js/platform.js?v=__PLATFORM_JS_VERSION__', '/js/platform.js?v=' + platformScriptVersion)
  .replace('/js/app.js?v=__APP_JS_VERSION__', '/js/app.js?v=' + appScriptVersion)
const stylesheetLinks = [...markup.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi)]
if (stylesheetLinks.length !== 1 || stylesheetLinks[0][0] !== '<link rel="stylesheet" href="/css/app.css?v=__CSS_VERSION__">' || /<style\b/i.test(html) || !stylesheet.trim() || /design-tokens\.css|components\.css|kaichang\.css/.test(html)) {
  throw new Error('The product must publish exactly one fingerprinted canonical stylesheet.')
}
const hashes = new Set()
const inlineScripts = [...markup.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter((match) => !/\bsrc\s*=/.test(match[1]) && match[2].trim())
const externalScripts = [...markup.matchAll(/<script\b([^>]*)\bsrc=["']([^"']+)["'][^>]*>\s*<\/script>/gi)]

for (const match of inlineScripts) {
  hashes.add(createHash('sha256').update(match[2]).digest('base64'))
}

const eventHandlers = [...markup.matchAll(/\son[a-z]+\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)]
for (const match of eventHandlers) {
  const value = match[1] ?? match[2] ?? match[3] ?? ''
  if (value) hashes.add(createHash('sha256').update(value).digest('base64'))
}

const scriptSources = ["'self'", 'https://cdn.jsdelivr.net']
if (eventHandlers.length) scriptSources.push("'unsafe-hashes'")
for (const hash of hashes) scriptSources.push("'sha256-" + hash + "'")

const requiredCacheRules = [
  '/data/film-festivals-index.json',
  '/data/film-festivals/*',
  '/data/screenwriting-library.json',
  '/data/剧本库.json',
  '/data/submissions-weekly.json',
  '/data/production-templates.json',
  '/data/pitch-config.json',
  '/data/achievement-awards.json',
  '/js/platform.js',
  '/js/app.js',
  '/js/kaichang.js',
]
for (const path of requiredCacheRules) {
  if (!headerTemplate.includes(path + '\n  Cache-Control:')) {
    throw new Error('Active Pages header template is missing the static cache policy for ' + path)
  }
}

const policies = headerTemplate.match(/script-src\s+[^;]+/g) ?? []
if (policies.length !== 1) {
  throw new Error('public/_headers must contain exactly one script-src directive.')
}
const headers = headerTemplate.replace(policies[0], 'script-src ' + scriptSources.join(' '))

if (!headers.includes('Content-Security-Policy:')) {
  throw new Error('Content-Security-Policy header is missing.')
}
if (redirects.trim().split(/\r?\n/).some(rule => /^\s*\/\*\s+\/index\.html\s+200\s*$/.test(rule))) {
  throw new Error('The Pages root route must not use a catch-all redirect that loops through /index.html.')
}
if (!html.trimStart().startsWith('<!DOCTYPE html>') || stylesheetLinks.length !== 1 || inlineScripts.filter(match => match[2].includes('getContext("webgl"')).length !== 1 || inlineScripts.filter(match => match[1].includes('type="importmap"')).length !== 1 || externalScripts.length !== 2 || externalScripts[0][2] !== '/js/platform.js?v=__PLATFORM_JS_VERSION__' || externalScripts[1][2] !== '/js/app.js?v=__APP_JS_VERSION__' || !platformScript.trim() || !applicationScript.trim() || !kaichangScript.trim()) {
  throw new Error('The application must retain its authoritative WebGL background, load one Three.js import map, and preserve the fingerprinted platform and UI runtimes.');
}
if (/id=["']root["']|src=["']\/src\/main\.tsx["']|@vite\/client/i.test(markup)) {
  throw new Error('A secondary React/Vite application entry was found.')
}

await rm(output, { recursive: true, force: true })
await mkdir(output, { recursive: true })
await Promise.all([
  writeFile(resolve(output, 'index.html'), publishedHtml),
  writeFile(resolve(output, '_headers'), headers),
  writeFile(resolve(output, '_redirects'), redirects),
])
await cp(resolve(root, 'public/data'), resolve(output, 'data'), { recursive: true })
await cp(resolve(root, 'public/css'), resolve(output, 'css'), { recursive: true })
await cp(resolve(root, 'public/js'), resolve(output, 'js'), { recursive: true })
await writeFile(resolve(output, 'js/app.js'), applicationScript)
await writeFile(resolve(output, 'js/kaichang.js'), kaichangScript)
await cp(resolve(root, 'public/fengmian'), resolve(output, 'fengmian'), { recursive: true })
await cp(resolve(root, 'public/legal'), resolve(output, 'legal'), { recursive: true })
await cp(resolve(root, 'public/kaichang'), resolve(output, 'kaichang'), { recursive: true })
await cp(resolve(root, 'public/favicon.svg'), resolve(output, 'favicon.svg'))
await cp(resolve(root, 'public/og-image.svg'), resolve(output, 'og-image.svg'))
await cp(resolve(root, 'public/site.webmanifest'), resolve(output, 'site.webmanifest'))

const achievementCatalogue = JSON.parse(await readFile(resolve(output, 'data/achievement-awards.json'), 'utf8'))
if (achievementCatalogue.schemaVersion !== 1 || achievementCatalogue.awards?.length < 24 || new Set(achievementCatalogue.awards.map(item => item.id)).size !== achievementCatalogue.awards.length || new Set(achievementCatalogue.awards.map(item => item.kind)).size !== achievementCatalogue.awards.length) {
  throw new Error('The on-demand achievement award catalogue is incomplete or contains duplicate identifiers.')
}

const publicFestivalIndexPath = resolve(output, 'data/film-festivals-index.json')
const publicFestivalIndex = JSON.parse(await readFile(publicFestivalIndexPath, 'utf8'))
delete publicFestivalIndex.coverageNote
delete publicFestivalIndex.pendingUpdatesCount
delete publicFestivalIndex.festivalCount
delete publicFestivalIndex.discoverySummary
function stripPublicSources(value) {
  if (Array.isArray(value)) return value.map(stripPublicSources)
  if (!value || typeof value !== 'object') return value
  for (const key of Object.keys(value)) {
    if (['sourceUrl','officialSourceUrl','officialAudienceSourceUrl','officialArchiveUrl','officialSource','archiveUrl'].includes(key)) delete value[key]
    else value[key] = stripPublicSources(value[key])
  }
  return value
}
stripPublicSources(publicFestivalIndex)
for (const festival of publicFestivalIndex.festivals || []) {
  delete festival.archiveStatus
  delete festival.archiveEditionCount
  delete festival.filmRecordCount
  delete festival.workRecordCount
  delete festival.recordCount
}
await writeFile(publicFestivalIndexPath, JSON.stringify(publicFestivalIndex, null, 2) + '\n')
const publicFestivalDetails = resolve(output, 'data/film-festivals')
for (const name of await readdir(publicFestivalDetails)) {
  if (!name.endsWith('.json')) continue
  const path = resolve(publicFestivalDetails, name)
  const detail = stripPublicSources(JSON.parse(await readFile(path, 'utf8')))
  delete detail.archiveStatus
  delete detail.coverageNote
  await writeFile(path, JSON.stringify(detail, null, 2) + '\n')
}

const dataFiles = ['film-festivals-index.json', 'screenwriting-library.json', 'submissions-weekly.json', 'production-templates.json', 'pitch-config.json']
const parsed = {}
for (const file of dataFiles) {
  const raw = await readFile(resolve(output, 'data', file), 'utf8')
  parsed[file] = JSON.parse(raw)
}
const festivalIndex = parsed['film-festivals-index.json']

const productionTemplates = parsed['production-templates.json']
const pitchConfig = parsed['pitch-config.json']
if (productionTemplates.schemaVersion !== 1 || !productionTemplates.projectTemplates || !Array.isArray(productionTemplates.commonTemplates) || productionTemplates.commonTemplates.length < 32) {
  throw new Error('The external production template library is incomplete or has an unsupported schema.')
}
if (!Object.hasOwn(productionTemplates.projectTemplates, '其他项目') || Object.keys(productionTemplates.projectTemplates).length < 15 || Object.values(productionTemplates.projectTemplates).some(items => !Array.isArray(items))) {
  throw new Error('The external production project categories are incomplete.')
}
if (pitchConfig.schemaVersion !== 1 || pitchConfig.tracks?.length < 16 || pitchConfig.fields?.length < 44 || Object.keys(pitchConfig.organizations || {}).length < 6) {
  throw new Error('The external pitch configuration is incomplete or has an unsupported schema.')
}
if (festivalIndex.version !== 2 || festivalIndex.festivals?.length < 65) {
  throw new Error('The public festival index is incomplete.')
}
if (Object.hasOwn(festivalIndex, 'coverageNote') || Object.hasOwn(festivalIndex, 'pendingUpdatesCount') || festivalIndex.festivals.some(item => Object.hasOwn(item, 'archiveStatus'))) {
  throw new Error('The public festival index must not expose archive coverage or pending-status metadata.')
}
const publicDetailFiles = await readdir(resolve(output, 'data/film-festivals'))
let totalFestivalRecords = 0
for (const name of publicDetailFiles.filter(name => name.endsWith('.json'))) {
  const detail = JSON.parse(await readFile(resolve(output, 'data/film-festivals', name), 'utf8'))
  if (Object.hasOwn(detail, 'archiveStatus') || Object.hasOwn(detail, 'coverageNote')) {
    throw new Error('The public festival detail must not expose archive status metadata: ' + name)
  }
  totalFestivalRecords += (detail.awards || []).reduce((sum, edition) => sum + (edition.films || []).length + (edition.works || []).length, 0)
}
if (totalFestivalRecords < 679) {
  throw new Error('The on-demand festival archive is missing expected source records.')
}
if (festivalIndex.festivals.some(item => Object.hasOwn(item, 'awards') || ['archiveEditionCount','filmRecordCount','workRecordCount','recordCount'].some(key => Object.hasOwn(item,key)))) {
  throw new Error('Festival award detail must be loaded from per-festival data, not bundled in the directory index.')
}
if (publicDetailFiles.filter(name => name.endsWith('.json')).length !== festivalIndex.festivals.length) {
  throw new Error('The public festival archive must contain exactly 65 on-demand detail files.')
}
if (await readFile(resolve(output, 'data', 'film-festivals.json'), 'utf8').then(() => true).catch(() => false)) {
  throw new Error('The monolithic public festival archive must not be shipped.')
}

for (const file of ['terms.html', 'privacy.html']) {
  const source = await readFile(resolve(root, 'public/legal', file), 'utf8')
  const published = await readFile(resolve(output, 'legal', file), 'utf8')
  if (source !== published || !published.includes('运营主体：编剧在场')) {
    throw new Error('The published legal page is missing or does not identify 编剧在场 as the operator: ' + file)
  }
}

const builtHtml = await readFile(resolve(output, 'index.html'), 'utf8')
if (builtHtml !== publishedHtml) {
  throw new Error('The Pages output must be an exact copy of screenwriter-ui.html.')
}

console.log('Pages build verified: one HTML source, generated CSP, clean output.')
