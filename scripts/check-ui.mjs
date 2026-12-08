import assert from 'node:assert/strict'
import { access, readFile, readdir } from 'node:fs/promises'
import vm from 'node:vm'

const markup = await readFile(new URL('../screenwriter-ui.html', import.meta.url), 'utf8')
const staticMarkup = markup.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<!--[\s\S]*?-->/g, '')
const staticIds = [...staticMarkup.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1])
const duplicateStaticIds = [...new Set(staticIds.filter((id, index) => staticIds.indexOf(id) !== index))]
assert.deepEqual(duplicateStaticIds, [], 'static HTML must not contain duplicate DOM IDs')
const viewportMeta = markup.match(/<meta name="viewport"[^>]*>/i)?.[0] ?? ''
assert.ok(viewportMeta && !/maximum-scale|user-scalable\s*=\s*no/i.test(viewportMeta), 'mobile viewport must preserve user zoom')
const platformScriptSource = await readFile(new URL('../public/js/platform.js', import.meta.url), 'utf8')
const [workbenchModuleSource, achievementsModuleSource, storyboardModuleSource, appSource] = await Promise.all([
  readFile(new URL('../src/modules/workbench.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/achievements.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/storyboard.js', import.meta.url), 'utf8'),
  readFile(new URL('../public/js/app.js', import.meta.url), 'utf8'),
])
let appScriptSource = appSource
for (const [marker, moduleSource] of [
  ['/*__WORKBENCH_MODULE__*/', workbenchModuleSource],
  ['/*__ACHIEVEMENTS_MODULE__*/', achievementsModuleSource],
  ['/*__STORYBOARD_MODULE__*/', storyboardModuleSource],
]) {
  assert.equal(appScriptSource.split(marker).length, 2, 'each business module must have exactly one assembly marker')
  assert.ok(moduleSource.trim(), 'each business module source must be present')
  appScriptSource = appScriptSource.replace(marker, moduleSource)
}
assert.ok(!/__WORKBENCH_MODULE__|__ACHIEVEMENTS_MODULE__|__STORYBOARD_MODULE__/.test(appScriptSource), 'the assembled runtime must not retain module markers')
const platformScript = platformScriptSource
const appScript = appScriptSource
const inlineBackgroundScripts = [...markup.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(match => !/\bsrc\s*=/.test(match[1]) && match[2].trim() && !/\btype=["']importmap["']/i.test(match[1]))
const ambientShaderScriptSource = inlineBackgroundScripts[0]?.[2] ?? ''
const html = markup + '\n' + platformScriptSource + '\n' + appScriptSource
const css = await readFile(new URL('../public/css/app.css', import.meta.url), 'utf8')

const worker = await readFile(new URL('../worker/index.ts', import.meta.url), 'utf8')
const templateRegistrySource = await readFile(new URL('../shared/project-material-templates.ts', import.meta.url), 'utf8')
const workerTests = await readFile(new URL('../tests/worker-api.mjs', import.meta.url), 'utf8')
const apiProxy = await readFile(new URL('../functions/api/[[path]].js', import.meta.url), 'utf8')
const headers = await readFile(new URL('../public/_headers', import.meta.url), 'utf8')
const pagesConfig = await readFile(new URL('../wrangler.toml', import.meta.url), 'utf8')
const workerConfig = await readFile(new URL('../wrangler.worker.toml', import.meta.url), 'utf8')
const festivalData = JSON.parse(await readFile(new URL('../data/film-festivals.json', import.meta.url), 'utf8'))
const screenwritingLibrary = JSON.parse(await readFile(new URL('../public/data/screenwriting-library.json', import.meta.url), 'utf8'))
const screenplayLibrary = JSON.parse(await readFile(new URL('../public/data/剧本库.json', import.meta.url), 'utf8'))
const festivalIndex = JSON.parse(await readFile(new URL('../public/data/film-festivals-index.json', import.meta.url), 'utf8'))
const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8')
const legalTerms = await readFile(new URL('../public/legal/terms.html', import.meta.url), 'utf8')
const legalPrivacy = await readFile(new URL('../public/legal/privacy.html', import.meta.url), 'utf8')
const staticBuild = await readFile(new URL('../scripts/build-static.mjs', import.meta.url), 'utf8')
assert.ok(legalTerms.includes('运营主体：编剧在场') && legalTerms.includes('创作内容与知识产权') && legalTerms.includes('注销账户'), 'terms must identify the operator and explain service, ownership and account termination')
assert.ok(legalPrivacy.includes('运营主体：编剧在场') && legalPrivacy.includes('第三方服务') && legalPrivacy.includes('查询、更正、复制或删除'), 'privacy policy must identify the operator and explain data processing and user rights')
assert.ok(staticBuild.includes("cp(resolve(root, 'public/legal'), resolve(output, 'legal'), { recursive: true })"), 'Pages build must publish both legal pages')
assert.ok(!html.includes('presenceTimer') && !html.includes('startPresenceHeartbeat') && !html.includes('stopPresenceHeartbeat') && !html.includes('/api/presence/heartbeat') && !worker.includes("app.post('/api/presence/heartbeat'") && worker.includes("interval '10 minutes'") && html.includes('label:"近10分钟登录用户"'), 'activity metrics must use successful logins within ten minutes and no recurring heartbeat')
assert.ok(html.includes('CLOUD_SAVE_DEBOUNCE_MS=1200') && html.includes('keepaliveSafe(body)') && html.includes('visibilitychange') && html.includes('pagehide') && html.includes('wbDraftKey'), 'editable workspaces must keep local drafts, debounce cloud saves consistently, and flush pending changes on exit')
assert.ok(platformScriptSource.includes('saveQueue:{run:runSave,schedule:scheduleSave') && platformScriptSource.includes('function retryableSaveError') && platformScriptSource.includes('function stableJson'), 'all workspace save requests must share one serialized retry and idempotency coordinator')
assert.ok(platformScriptSource.includes('saveStatus:saveStatus') && appScriptSource.includes('A().ui.saveStatus') && platformScriptSource.includes('node.dataset.saveState'), 'script, storyboard and workbench status updates must share accessible save-state semantics')
assert.ok(appScriptSource.includes('achievementMergeRecords') && appScriptSource.includes('achievementSyncMetaKey') && appScriptSource.includes('dirty:true'), 'achievement records must preserve unsynced local changes and merge them with remote changes')
assert.ok(appScriptSource.includes('A().config.load("workbench:"+name') && platformScriptSource.includes('config:{load:configLoad}'), 'production and pitch templates must use the shared validated configuration loader')
assert.ok(appScriptSource.includes('A().forms.validate(form') && appScriptSource.includes('A().forms.submit(') && platformScriptSource.includes('forms:{validate:validateForm,submit:withFormSubmit}'), 'achievement entry forms must use shared validation and async submit state')
assert.ok(appScriptSource.includes('A().history.material') && appScriptSource.includes('A().history.workbench') && !appScriptSource.includes('A().versions.'), 'script, storyboard and workbench history calls must use the shared history interface')
assert.ok(appScriptSource.includes('A().exportCore.zipStore(files)') && platformScriptSource.includes('function zipStore(files)') && appScriptSource.includes('function wbCsvCell(v){return A().exportCore.csvCell(v)}'), 'DOCX/XLSX package generation and CSV escaping must reuse shared export primitives')
assert.ok(worker.includes('expectedUpdatedAt') && worker.includes('workbench_tool_data.updated_at=') && worker.includes('conflict:true},409'), 'workbench API writes must reject stale versions without overwriting newer snapshots')
assert.ok(html.includes('rel="icon" type="image/svg+xml" href="/favicon.svg"') && html.includes('property="og:image"') && html.includes('twitter:card') && html.includes('nav-icon'), 'the website must provide SVG icons and social sharing metadata')

const registryMatch = templateRegistrySource.match(/export const PROJECT_MATERIAL_TEMPLATES = ([\s\S]+) as const/)
assert.ok(registryMatch, 'the canonical project material template registry must be parseable')
const projectMaterialTemplates = JSON.parse(registryMatch[1]).projectTypes

const workflowFiles = await Promise.all(['ci.yml','deploy-screenwriter-ui.yml','deploy-worker.yml','festival-archive-weekly.yml'].map(name => readFile(new URL('../.github/workflows/' + name, import.meta.url), 'utf8')))
assert.ok(workflowFiles[1].includes('node scripts/check-ambient-background.mjs') && workflowFiles[1].includes('npm run build'), 'production deployment must validate the inline WebGL background and build the static interface')
const inlineScripts = [...markup.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter(match => !/\bsrc\s*=/.test(match[1]) && match[2].trim() && !/\btype=["']importmap["']/i.test(match[1]))
const externalScripts = [...markup.matchAll(/<script\b([^>]*)\bsrc=["']([^"']+)["'][^>]*>\s*<\/script>/gi)]
assert.equal(inlineScripts.length, 1, 'the product must embed exactly one inline WebGL background runtime')
assert.equal(externalScripts.length, 2, 'the product must load only the platform adapter and UI runtime as external assets')
assert.equal(externalScripts[0][2], '/js/platform.js?v=__PLATFORM_JS_VERSION__', 'the platform adapter URL must carry its build-generated content fingerprint')
assert.equal(externalScripts[1][2], '/js/app.js?v=__APP_JS_VERSION__', 'the UI runtime URL must carry its build-generated content fingerprint')
assert.ok(markup.includes('<canvas id="ambientShaderCanvas"'), 'the shared WebGL background canvas must be mounted in the main document')
assert.ok(ambientShaderScriptSource.includes('getContext("webgl"') && ambientShaderScriptSource.includes('window.setAmbientTheme') && ambientShaderScriptSource.includes('computeOpticalField'), 'the inline background must be the authoritative WebGL shader with theme synchronization')
assert.ok(!markup.includes('id="site-intro"') && !markup.includes('id="wipe"') && appScriptSource.includes('import("/js/kaichang.js?v=__KAICHANG_JS_VERSION__")') && markup.includes('id="kaichang-intro"') && appScriptSource.includes('retry.onclick=connect') && appScriptSource.includes('await restoreWorkspaceRoute()'), 'legacy opening overlays must be removed without breaking authentication or workspace restoration')
assert.ok(staticBuild.includes("resolve(output, 'kaichang')"), 'the static build must publish the preserved opening poster assets')
await assert.rejects(access(new URL('../kaichang.html', import.meta.url)), 'the obsolete standalone kaichang opening page must be removed')
const retainedKaichangPosters = (await readdir(new URL('../public/kaichang/', import.meta.url))).filter(name => /^kaichang-\d+\.webp$/i.test(name))
assert.ok(retainedKaichangPosters.length >= 30 && retainedKaichangPosters.length <= 118, 'the opening sequence must preserve every available real WebP poster asset without virtual slots or repeated entries')
const productStylesheetLinks = [...markup.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi)]
assert.equal(productStylesheetLinks.length, 1, 'the product must load exactly one stylesheet')
assert.equal(productStylesheetLinks[0][0], '<link rel="stylesheet" href="/css/app.css?v=__CSS_VERSION__">', 'the sole stylesheet must use the build fingerprint placeholder')
assert.ok(!html.includes('design-tokens.css') && !html.includes('components.css') && !html.includes('kaichang.css') && !html.includes('<style'), 'retired stylesheet entry points and inline style blocks must be absent')
assert.ok(html.includes('id="skin-switch"') && html.includes('sw_skin_preference_v1'), 'all product sections must share one persistent skin switch')
assert.ok(css.includes(':root[data-skin="light"]') && html.includes('切换到浅色皮肤'), 'the alternate light skin must define a complete theme token set')
assert.ok(css.includes('#workspace-rail button.on') && css.includes('var(--navigation-selected-text)') && css.includes('var(--navigation-selected-bg)'), 'workspace navigation selected state must use its own readable material surface and theme-aware text tokens')
assert.ok(!css.includes('#workspace-rail button[data-view="s-production"]') && !css.includes('#workspace-rail button[data-view="s-production"] .nav-icon'), 'production navigation must inherit color only from the active navigation state')
assert.ok(css.includes('.production-workspace .wb-meta-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))') && css.includes('.production-workspace .wb-meta-field{display:grid;grid-template-rows:auto 42px;') && css.includes('.production-workspace .wb-meta-field>.in{display:block;box-sizing:border-box;width:100%;max-width:100%;min-width:0;height:42px;') && css.includes('.production-workspace .wb-date::-webkit-datetime-edit-fields-wrapper{display:flex;align-items:center;padding:0}') && css.includes('@media(max-width:760px){\n #s-festivals .festival-edition-host .festival-edition .festival-work-grid{display:grid;grid-template-columns:minmax(0,1fr);') && css.includes('#s-production .production-workspace .wb-meta-field>.wb-date{display:block;box-sizing:border-box;width:100%;max-width:100%;min-width:0;height:42px;') && css.includes('#s-production .production-workspace .wb-data-table td input.wb-date{display:block;box-sizing:border-box;width:100%;max-width:100%;min-width:0;height:38px;') && css.includes('#s-production .production-workspace .wb-date::-webkit-date-and-time-value{display:inline-flex;flex:1 1 auto;justify-content:flex-start;box-sizing:border-box;min-width:0;width:auto;') && css.includes('#s-production .production-workspace .wb-date::-webkit-datetime-edit{display:flex;flex:1 1 auto;align-items:center;justify-content:flex-start;') && css.includes('#s-production .production-workspace .wb-date::-webkit-calendar-picker-indicator{display:block;flex:0 0 18px;box-sizing:border-box;width:18px;max-width:18px;margin:0 0 0 4px;') && css.includes('.production-workspace .wb-data-table td .in{display:block;box-sizing:border-box;width:100%;min-width:90px;height:38px;min-height:38px;') && !css.includes('.wb-meta-grid{grid-template-columns:minmax(0,1fr)!important;') && workbenchModuleSource.includes('class="in wb-date"') && workbenchModuleSource.includes('class="wb-meta-field"') && workbenchModuleSource.includes('for="wb-meta-date"') && workbenchModuleSource.includes("' wb-date'"), 'production metadata and row-level date inputs must share explicit, aligned native date control geometry')
assert.ok(!css.includes('\\n') && css.includes('.festival-card>p{display:block;align-self:stretch;box-sizing:border-box;width:100%;max-width:none;min-width:0;') && css.includes('.festival-film{display:grid;grid-template-columns:minmax(0,1fr);gap:0;box-sizing:border-box;width:100%;max-width:none;margin:0;') && css.includes('.festival-work-grid{display:grid;grid-template-columns:minmax(0,1fr);') && css.includes('.festival-work>p{display:block;box-sizing:border-box;width:100%;max-width:none;min-width:0;') && css.includes('#s-festivals .festival-edition-host .festival-edition .festival-work-grid{display:grid;grid-template-columns:minmax(0,1fr);align-items:stretch;box-sizing:border-box;width:100%;max-width:100%;min-width:0}') && css.includes('#s-festivals .festival-edition-host .festival-edition .festival-work-grid>.festival-work{display:block;box-sizing:border-box;width:100%;max-width:100%;min-width:0;margin:0}') && css.includes('.festival-work>p span{display:block;margin:0 0 3px;'), 'festival work cards must be constrained to the full edition content width at the actual rendered host and card level')
assert.ok(css.includes('text-wrap:pretty') && css.includes('line-break:strict'), 'Chinese typography must use widow-aware wrapping and strict line breaking')
assert.ok(css.includes('line-height:1.82') && css.includes('overflow-wrap:anywhere') && css.includes('width:100%;max-width:100%;padding:30px clamp(14px,5vw,22px)'), 'mobile screenplay pages must fit the viewport and keep readable line spacing')
assert.ok(!html.includes('忘记密码') && !html.includes('id="fg"'), 'forgot-password entry point must be removed from markup and script')
assert.ok(appScriptSource.includes('var sequence=++NAVIGATION_SEQUENCE,workspace=') && !appScriptSource.includes('wipe'), 'workspace navigation must no longer depend on full-screen transition overlays')
assert.ok(html.includes('ST.user=null;ST.proj=null;ST.docs=[];ST.cur=null;ST.ps=[];updateAdminEntry();showAuthentication();'), 'logout must clear local session state and return to authentication without waiting for a request')
assert.ok(css.includes('.project-group-grid{display:grid;') && !/\.project-group-grid\{[^}]*overflow-x:\s*auto/.test(css), 'project archive cards must use a wrapping grid rather than hidden horizontal scrolling')
new vm.Script(ambientShaderScriptSource, { filename: 'screenwriter-ui.html#ambient-background' })
new vm.Script(workbenchModuleSource, { filename: 'src/modules/workbench.js' })
new vm.Script(achievementsModuleSource, { filename: 'src/modules/achievements.js' })
new vm.Script(storyboardModuleSource, { filename: 'src/modules/storyboard.js' })
new vm.Script(platformScriptSource, { filename: 'public/js/platform.js' })
new vm.Script(appScriptSource, { filename: 'public/js/app.js' })

for (const forbidden of ['MOCK API', 'demo@x.com', '任意邮箱 + 任意密码', 'id="dev"']) {
  assert.ok(!html.includes(forbidden), 'production UI must not contain demo bypass: ' + forbidden)
}
for (const required of ['ScreenwriterAPI', '/api/auth/login', 'parseScriptFile', 'makeDocx', 'sw_draft_', 'project-delete', 'openAdmin']) {
  assert.ok(html.includes(required), 'production UI missing required workflow: ' + required)
}
for (const required of ['workbench-storyboard', 's-storyboard', 'sbQueueSave', 'isStoryboardDoc', 'episodeOutline:function', 'crossline:function', 'songlist:function', 'editing:function', 'factcheck:function', 'operaStructure:function', 'audioOutline:function']) {
  assert.ok(html.includes(required), 'production UI missing template or navigation regression guard: ' + required)
}
assert.ok(!html.includes('hint:"填写创作内容，系统自动保存"'), 'material navigation must show template-specific descriptions')
assert.ok(html.includes('<h1>我的账户</h1>') && html.includes('id="my-account-nav" data-view="s-account"') && html.includes('<span>我的账户</span>'), 'account workspace must use the 我的账户 label in its heading and SVG navigation')
assert.ok(html.includes('请您检查并导出所有项目内容，本邮箱在注销后仍旧可以重新注册，但当下内容无法恢复，祝您工作顺利！') && html.includes('/api/auth/account') && worker.includes("app.delete('/api/auth/account'"), 'self-service account deletion must show the irreversible warning and call the authenticated deletion API')
assert.ok(html.includes('如您有对平台的建议或内容合作，请联系') && !html.includes('如需账户注销、个人信息查询或隐私相关协助'), 'account contact copy must describe suggestions and content collaboration')
assert.ok(!html.includes('sb-custom-name') && !html.includes('sb-custom-field') && html.includes('保存后命名') && html.includes('SB.customNeedsName') && html.includes('A().projects.update(SB.projectId,{title:customName})'), 'custom storyboard projects must defer naming until the save action')
assert.ok(html.includes('aria-label="选择/自定义项目"') && html.includes('选择项目与版本后，点击开始创作') && html.includes('class="sb-heading-line"><h1>分镜头创作</h1><span class="sb-status" id="sb-status">尚未选择项目</span></div>') && !html.includes('选择已有项目，或新建自定义项目') && html.indexOf('id="sb-project"') < html.indexOf('id="sb-layout-mode"') && html.indexOf('id="sb-layout-mode"') < html.indexOf('id="sb-open"'), 'storyboard setup prompt must sit beside its heading and retain compact project controls')
assert.ok(css.includes('@media(min-width:1001px){#s-storyboard .sb-setup #sb-open{min-height:42px;') && css.includes('@media(max-width:760px)'), 'storyboard start button must be shortened only on desktop and preserve mobile rules')
assert.ok(!html.includes('data-storyboard-nav'), 'storyboard must not be embedded in the project editor materials navigation')
assert.ok(html.includes('p.type==="纪录片"?ST.docs:ST.docs.filter(function(d){return!isStoryboardDoc(d)})'), 'only documentary projects may show storyboard in their material navigation')
assert.ok(html.includes('id="skin-switch"') && html.includes('id="lo"') && html.includes('id="workspace-rail"') && css.includes('.rail #skin-switch::before,.rail #lo::before{content:none;display:none}'), 'theme and logout controls must share the rail without recording indicators');
assert.ok(html.includes('class="global-credit" href="https://jszc2023.pages.dev/#hero"'), '晋师在场 credit must be anchored to the lower-right page corner')
assert.ok(html.includes('id="professional-identity"') && html.includes('在职编剧') && html.includes('老师') && html.includes('学生'), 'registration must collect one of the three professional identities')
assert.ok(worker.includes('professional_identity') && worker.includes('professionalIdentity'), 'registration identity must persist and return from the API')
assert.ok(html.includes('admin-account-identity') && html.includes('admin-account-meta') && html.includes('账户类型：'), 'administrator editor must expose identity, role and account history metadata')
assert.ok(html.includes('data-act="identity"') && html.includes('data-identity') && worker.includes('professionalIdentity?:string'), 'administrator editor must be able to change the constrained professional identity')
assert.ok(html.includes("pa.querySelectorAll('.fd [contenteditable=\"true\"]')") && html.includes("pa.querySelectorAll('.sy [contenteditable=\"true\"]')") && html.includes("input[data-field],textarea[data-field],select[data-field]"), 'word counts must include only editable values and exclude fixed labels across material types')
assert.ok(html.includes('id="sv">保存</button>') && html.includes('id="ex">导出</button>') && !html.includes('导出与交付'), 'editor actions must use the concise 保存 / 导出 labels')
assert.ok(html.includes('librarySourceHosts=new Set()') && html.includes('claimLibrarySource(resource.url)'), 'library reference websites must be deduplicated across all sections')
assert.ok(css.includes('.login-typing-caret{display:inline-block') && !css.includes('.login-screenplay.is-typing:after'), 'login typing caret must follow the current text inline')
assert.ok(!html.includes('id="sb-back"') && !css.includes('#s-storyboard #sb-back') && css.includes('.submission-status.is-open{') && css.includes('animation:none') && !css.includes('@keyframes submissionOpenGlow'), 'obsolete storyboard return action must stay absent and open calls must retain their restrained state')
assert.ok(!screenwritingLibrary.selectionNote && !screenwritingLibrary.policyStatusNote, 'library must not retain generic editorial selection disclaimers')
assert.ok(!html.includes('var moduleCount=function') && !html.includes('var policyCount='), 'library renderer must not retain unused count helpers')
const formatModule=screenwritingLibrary.modules.find(module=>module.id==='formatTools')
assert.deepEqual(formatModule.items.map(item=>item.title), ['散文化 / 文学化的文学剧本','要素化的文学剧本（详列式）','场记式 / 分场标注格式','简洁 / 简明的对白本倾向'], 'format module must contain exactly the four supplied real screenplay forms')
for (const title of ['《小城之春》','《悲情城市》','《霸王别姬》','《卧虎藏龙》','《牯岭街少年杀人事件》','《小武》']) assert.ok(formatModule.items.some(item=>item.sample.includes(title)), 'format module must retain user-supplied source excerpt '+title)
assert.ok(!JSON.stringify(formatModule).includes('原创格式演示文本') && formatModule.items.every(item=>!item.downloadUrl), 'format module must not substitute invented samples or fake templates')
const resourceHosts=screenwritingLibrary.modules.flatMap(module=>[...(module.resources||[]),...(module.items||[]).flatMap(item=>item.resources||[])]).map(resource=>new URL(resource.url).hostname.toLowerCase())
assert.equal(new Set(resourceHosts).size,resourceHosts.length, 'resource websites must not repeat across library modules and item cards')
const chineseProfessionalHosts=new Set(['www.cietac.org','www.cnki.net'])
const chineseResourceCount=resourceHosts.filter(host=>host.endsWith('.cn')||chineseProfessionalHosts.has(host)).length
assert.ok(chineseResourceCount>resourceHosts.length-chineseResourceCount, 'Chinese official and professional websites must outnumber foreign websites')
assert.ok(!screenwritingLibrary.writers.some(writer=>writer.note&&writer.note.includes('年表列出代表性作品节点')), 'repetitive writer notes must be removed')
assert.ok(html.includes('class="login-layout"') && html.includes('class="login-scene-left"') && html.includes('id="login-auth-panel"') && !html.includes('id="login-auth-panel" hidden') && html.includes('var CLASSIC_SCENES=[') && !html.includes('忘记密码') && !html.includes('id="fg"') && html.includes('CLASSIC_SCENES.length') && html.includes('matchMedia("(max-width:760px)").matches') && css.includes('#s-auth .login-scene-left{display:none}') && css.includes('#s-auth .login-brand{display:flex;') && !css.includes('.login-brand-copy{display:none!important}') && !html.includes('login-mobile-brand') && !css.includes('login-mobile-brand') && css.includes('#s-auth .login-brand-copy{width:100%;max-width:520px}') && css.includes('#s-auth #login-auth-panel{min-width:0;padding:0}') && css.includes('login-screenplay[data-length="long"]') && css.includes('width:min(41.82em,100%)'), 'login must show screenplay left and brand/login right on desktop, with a compact brand card on mobile')
assert.ok(!css.includes('#skin-switch{top:calc(7px + env(safe-area-inset-top,0px))') && !css.includes('#s-edit .top{padding-right:92px}'), 'obsolete floating skin-switch positioning must be removed')
assert.ok(html.includes('festival-toolbar-compact') && !html.includes('var regions=["全部板块","中国","欧洲","北美","亚洲","大洋洲","拉丁美洲","非洲与中东"]'), 'festival catalogue must use compact, single-row filters')
assert.ok(html.includes("item.fields.map(function(field){return'<span>'+esc(field)+'</span>'})") && html.includes('(item.resources||[]).forEach(function(resource){appendResourceLink(body,resource)})'), 'library tags must remain unnumbered and resource links must render inside their matching item content')
assert.ok(html.includes('String(index+1)'), 'pitch field numbering must restart from one in each active template')
assert.ok(html.includes('>晋师在场出品</a>'), 'workbench signature must only read 晋师在场出品')
assert.ok(!html.includes('class="cred dashboard-brand"'), 'workbench signature must not float independently from the navigation rail')
assert.ok(!projectMaterialTemplates['短片'].some(template => template.name === '分镜头脚本'), 'short-film templates must not include storyboard')
assert.ok(!projectMaterialTemplates['动画'].some(template => template.name === '分镜头脚本'), 'animation templates must not include storyboard')
assert.ok(projectMaterialTemplates['纪录片'].some(template => template.name === '分镜头脚本' && template.renderer === 'storyboard'), 'documentary templates must retain storyboard')
assert.ok(html.includes('type:"分镜头创作"'), 'custom storyboard projects must use the canonical project type')
assert.ok(worker.includes('least(u.project_limit,10)'), 'project creation must enforce the ten-project absolute ceiling')
assert.ok(worker.includes('referral_reward_count=least(u.referral_reward_count+1,3)'), 'referral rewards must be limited to three successful invitations')
assert.ok(worker.includes('project_limit=least(10,3+least(u.referral_reward_count+1,3)+least(u.admin_bonus'), 'referral and administrator quota bonuses must compose without exceeding ten')
assert.ok(worker.includes('projectLimit>10'), 'administrator quota adjustments must reject values above ten')
assert.ok(html.includes('max="10"') && html.includes('邀请码（选填）'), 'registration and account controls must expose the referral and quota workflow')
assert.ok(!html.includes('fonts.googleapis.com') && !html.includes('fonts.gstatic.com'), 'the interface must use stable local system font stacks without remote font swapping')
const staticCacheHeaders = await readFile(new URL('../public/_headers', import.meta.url), 'utf8')
assert.ok(staticCacheHeaders.includes('/css/app.css\n  Cache-Control: public, max-age=31536000, s-maxage=31536000, immutable') && staticBuild.includes('stylesheetVersion') && staticBuild.includes('/css/app.css?v=__CSS_VERSION__'), 'the content-fingerprinted canonical stylesheet must use an immutable cache policy')
assert.ok(staticCacheHeaders.includes('/js/app.js\n  Cache-Control: public, max-age=31536000, s-maxage=31536000, immutable') && staticBuild.includes('appScriptVersion'), 'the fingerprinted application runtime must use an immutable cache policy tied to its content hash')
assert.ok(staticBuild.includes("src/modules/workbench.js") && staticBuild.includes("src/modules/achievements.js") && staticBuild.includes("src/modules/storyboard.js"), 'the static build must assemble separated business modules into the single fingerprinted runtime')
assert.ok(staticCacheHeaders.includes('/js/platform.js\n  Cache-Control: public, max-age=31536000, s-maxage=31536000, immutable') && staticBuild.includes('platformScriptVersion'), 'the fingerprinted platform adapter must use an immutable cache policy tied to its content hash')
assert.ok(staticCacheHeaders.includes('/data/film-festivals-index.json\n  Cache-Control: public, max-age=60, s-maxage=60, must-revalidate'), 'public reference data should avoid revalidation on every page visit')
assert.ok(worker.includes("const PLATFORM_ADMIN_EMAIL = '2301659986@qq.com'"), 'only the fixed platform administrator email may receive admin privileges')
assert.ok(!worker.includes('ADMIN_EMAILS'), 'administrator identity must not be a multi-email environment list')
assert.ok(worker.includes('templatePreserved:true') && worker.includes("content_json='{}'::jsonb"), 'deleting material must clear content while preserving the template')
assert.ok(worker.includes('workbench_tool_revisions') && worker.includes("interval '30 days'"), 'production and pitch history must expire after 30 days')
assert.ok(worker.includes('databaseOverview') && worker.includes('pg_database_size(current_database())') && worker.includes("pg_relation_size(c.oid,'main')") && worker.includes("pg_relation_size(c.oid,'fsm')") && worker.includes("pg_relation_size(c.oid,'vm')") && worker.includes("pg_relation_size(c.oid,'init')") && worker.includes('categoryBreakdown') && worker.includes('schemaBreakdown'), 'admin database ledger must account for every relation fork and group objects by category and schema')
assert.ok(worker.includes("when n.nspname like 'pg_toast%' or c.relkind='t' then 'toast'") && worker.includes("when c.relkind in ('i','I') then 'index'") && worker.includes('unaccountedBytes'), 'admin database ledger must separate TOAST, indexes and database-level unaccounted bytes without double counting')
assert.ok(appScript.includes('数据库物理空间账目') && appScript.includes('逐对象物理文件合计') && appScript.includes('尚未归入关系文件的差额') && appScript.includes('不执行删除、VACUUM、压缩或任何写入'), 'admin database detail must display the read-only physical storage ledger and its accounting gap')
assert.ok(css.includes('.admin-database-summary{display:grid;') && css.includes('var(--material-subcard-surface)'), 'database detail summary must use the shared material surface system')
assert.ok(html.includes('data-wb-action="history">历史备份</button>') && html.includes('data-pitch-history>历史备份</button>') && html.includes('function wbConfirmSave(key)') && html.includes('每个专区保留最近1份备份') && html.includes('function wbOpenHistory(key)') && html.includes('wb-history-download') && html.includes('if(createRevision)await A().history.workbench.create(key)'), 'workbench history must be a single downloadable read-only backup')
assert.ok(html.includes('id="home-history"') && html.includes('function openProjectVersionArchive()') && html.includes('A().history.material.list(item.doc.id)') && html.includes('data-version-download') && html.includes('A().history.material.get(selected.id)'), 'project archive history must download complete screenplay revision records')
assert.ok(!html.includes('id="lastw"') && !html.includes('id="hr"') && !html.includes('id="np"') && !html.includes('class="pj new"') && !html.includes('最近在场'), 'home must remove recent creation, refresh and secondary new-story controls')
assert.ok(html.includes('class="festival-region-tabs"') && html.includes('data-region=""') && html.includes('activeRegion=button.dataset.region||""') && !html.includes('festival-category-filter') && !html.includes('festival-region-filter'), 'festival directory must use region tabs only with all regions selected by default')
assert.ok(html.includes('data-wb-action="export"') && html.includes('function wbChooseExport(sheet)') && css.includes('.production-sheet-actions{display:flex;align-items:center;flex-wrap:nowrap'), 'production must expose one unified export picker and a single-line action toolbar')
assert.ok(html.includes('id="sb-version"') && html.includes('id="sb-history"') && html.includes('sb-history-download'), 'storyboard history must be downloadable and read-only')
assert.ok(html.includes('function workspaceHasMeaningfulContent(id)') && html.includes('WORKSPACE_SCROLL_POSITIONS') && html.includes('targetScroller.scrollTop=0'), 'workspace navigation must restore scroll only when meaningful user work exists and reset empty sections');
assert.ok(html.includes('accept=".txt,.docx"') && html.includes('function docxHasNonTextParts(buffer)') && html.includes('仅支持 Word（DOCX）和纯文本（TXT）文件') && !html.includes('FDX/XML 文件解析失败'), 'script import must accept only plain TXT and text-only DOCX and reject embedded media');
assert.ok(html.includes('function parsePlainScript(text,formatType)') && html.includes('SCRIPT_FORMATS[formatType]') && html.includes('model.unmappedLines') && html.includes('无法可靠归类，已留空'), 'script import must map text against the active format and leave unrecognized lines unmapped');
const parserStart = appScript.indexOf('function parsePlainScript(text,formatType){')
const parserEnd = appScript.indexOf('function docxHasNonTextParts(buffer){', parserStart)
assert.ok(parserStart >= 0 && parserEnd > parserStart, 'format-aware parser source must be extractable for focused tests')
const parsePlainScript = vm.runInNewContext(appScript.slice(parserStart, parserEnd) + '\nparsePlainScript', {
  SCRIPT_FORMATS: {
    '电影': { unitKey: 's' }, '纪录片': { unitKey: 'r' }, '综艺': { unitKey: 'h' },
    'Vlog': { unitKey: 'v' }, '广告短片': { unitKey: 'm' }, '话剧': { unitKey: 'a' },
    '戏曲剧本': { unitKey: 'o' }, '音乐剧': { unitKey: 'u' }, '广播剧': { unitKey: 'z' },
    '短片': { unitKey: 'q' }, '电视剧': { unitKey: 'e' }, '网络剧': { unitKey: 'n' },
    '网络微短剧': { unitKey: 'i' }, '动画': { unitKey: 'g' }
  }
})
const documentaryImport = parsePlainScript('段落：矿区旧址\n采访对象：老周\n同期声：这里以前是矿\n解说：生态修复持续推进\n资料/声音提示：旧档案照片\n一段无法判断用途的散文', '纪录片')
assert.deepEqual(JSON.parse(JSON.stringify(documentaryImport.b)), [['r','矿区旧址'],['c','老周'],['d','这里以前是矿'],['b','生态修复持续推进'],['t','旧档案照片']])
assert.equal(documentaryImport.unmappedLines, 1, 'unclassified documentary text must be left unmapped rather than dumped into the picture field')
const varietyImport = parsePlainScript('节目环节：开场\n主持/嘉宾：主持人\n现场台词/指令：欢迎来到现场\n字幕/屏幕包装：第一轮\n音乐/转场：音乐起', '综艺')
assert.deepEqual(JSON.parse(JSON.stringify(varietyImport.b)), [['h','开场'],['c','主持人'],['d','欢迎来到现场'],['b','第一轮'],['t','音乐起']])
const screenplayImport = parsePlainScript('内景 · 老屋 · 夜\n张三\n你来了。\n（低声）\n切至 外景', '电影')
assert.deepEqual(JSON.parse(JSON.stringify(screenplayImport.b)), [['s','内景 · 老屋 · 夜'],['c','张三'],['d','你来了。'],['b','低声'],['t','切至 外景']])
const actionImport = parsePlainScript('内景 · 老屋 · 夜\n他走向门口\n张三\n你来了。', '电影')
assert.deepEqual(JSON.parse(JSON.stringify(actionImport.b)), [['s','内景 · 老屋 · 夜'],['','他走向门口'],['c','张三'],['d','你来了。']], 'short action phrases must not be misclassified as character names')
const stageImport = parsePlainScript('幕/场：第一幕\n舞台行动：演员入场\n人物：甲\n对白：你好\n舞台提示：灯光变暗', '话剧')
assert.deepEqual(JSON.parse(JSON.stringify(stageImport.b)), [['a','第一幕'],['','演员入场'],['c','甲'],['d','你好'],['b','灯光变暗']])
const operaImport = parsePlainScript('折/场：第一折\n程式行动：起霸\n行当人物：老生\n唱词/念白：一段唱词\n科介/锣鼓：急急风', '戏曲剧本')
assert.deepEqual(JSON.parse(JSON.stringify(operaImport.b)), [['o','第一折'],['','起霸'],['c','老生'],['d','一段唱词'],['b','急急风']])
const musicalImport = parsePlainScript('幕/场：第一幕\n舞台行动：人物相遇\n角色：安娜\n对白：你好\n歌曲/唱段：我想飞\n音乐/转场：主题动机', '音乐剧')
assert.deepEqual(JSON.parse(JSON.stringify(musicalImport.b)), [['u','第一幕'],['','人物相遇'],['c','安娜'],['d','你好'],['b','我想飞'],['t','主题动机']])
const radioImport = parsePlainScript('场景/声音段落：车站\n声音事件：列车进站\n人物声部：乘客\n对白：请问几点\n旁白/内心声：他等了很久\n音效/音乐转场：钟声', '广播剧')
assert.deepEqual(JSON.parse(JSON.stringify(radioImport.b)), [['z','车站'],['','列车进站'],['c','乘客'],['d','请问几点'],['b','他等了很久'],['t','钟声']])
const adImport = parsePlainScript('镜头段落：产品特写\n画面/动作：瓶身旋转\n人物/主体：产品\n对白/口播：全新上市\n字幕/品牌信息：品牌名\n声音/转场：音乐起', '广告短片')
assert.deepEqual(JSON.parse(JSON.stringify(adImport.b)), [['m','产品特写'],['','瓶身旋转'],['c','产品'],['d','全新上市'],['b','品牌名'],['t','音乐起']])
const formatStart = appScript.indexOf('var SCRIPT_FORMATS={')
const formatEnd = appScript.indexOf('var SCRIPT_ACTIVE=', formatStart)
const scriptFormatNames = vm.runInNewContext(appScript.slice(formatStart, formatEnd) + '\nObject.keys(SCRIPT_FORMATS)')
const allProjectTypes = Object.keys(projectMaterialTemplates)
const projectFormatNames = allProjectTypes.filter(type => type !== '分镜头创作')
assert.deepEqual([...scriptFormatNames].sort(), [...projectFormatNames].sort(), 'every script project type must have a dedicated script format; storyboard remains a separate project type')
assert.deepEqual(Object.keys(projectMaterialTemplates).sort(), [...allProjectTypes].sort(), 'the canonical registry must cover every allowed project type')
const unmappedMaterialTemplates = Object.entries(projectMaterialTemplates).flatMap(([type, items]) => items.filter(item => !item.renderer || !item.hint).map(item => type + ' / ' + item.name))
assert.deepEqual(unmappedMaterialTemplates, [], 'every template must declare one hint and one renderer in the canonical registry')
const requiredSpecializedKinds = {
  '拍摄脚本': 'script', '全剧结构': 'stageOutline', '分幕大纲': 'stageOutline',
  '素材采集清单': 'captureList', '环节设计与游戏规则': 'gameDesign',
  '单期主题与内容策划': 'programEpisode', '主持人与嘉宾设定': 'hostGuest',
  '人物/场景设定': 'adScene', '品牌与产品资料': 'brandInfo',
  '品牌露出与产品信息': 'brandPlacement', '制作执行与交付要求': 'deliveryPlan'
}
for (const [template, kind] of Object.entries(requiredSpecializedKinds)) {
  assert.ok(Object.values(projectMaterialTemplates).flat().some(item => item.name === template && item.renderer === kind), template + ' must use its domain-specific editor')
  assert.ok(appScript.includes(kind + ':function('), kind + ' editor must be implemented')
}
const achievementCatalogue = JSON.parse(await readFile(new URL('../public/data/achievement-awards.json', import.meta.url), 'utf8'))
assert.equal(achievementCatalogue.schemaVersion, 1, 'the external achievement catalogue must have a supported schema')
const achievementAwards = achievementCatalogue.awards
assert.ok(achievementAwards.length >= 24, 'the achievement catalogue must retain at least the current 24 award entries and remain extensible')
assert.ok(html.includes('loadAchievementAwards()') && html.includes('./data/achievement-awards.json') && !html.includes('{id:"cannes",name:'), 'award catalogue must load on demand rather than remain embedded in HTML')
const trophyStart = appScript.indexOf('function achievementTrophySvg(kind,symbol,isLit){')
const trophyEnd = appScript.indexOf('function openAchievementEditor(', trophyStart)
const trophySvg = vm.runInNewContext(appScript.slice(trophyStart, trophyEnd) + '\nachievementTrophySvg')
const awardKinds = achievementAwards.map(award => award.kind)
assert.equal(new Set(awardKinds).size, awardKinds.length, 'each award must have its own trophy design key')
const trophySilhouettes = achievementAwards.map(award => {
  const svg = trophySvg(award.kind, award.symbol)
  const silhouette = svg.match(/<path class="metal-body" d="([^"]+)"/)
  assert.ok(silhouette, award.name + ' must have a dedicated trophy silhouette')
  assert.ok(svg.includes('linearGradient id="award-metal-') && svg.includes('<feTurbulence') && svg.includes('grainalpha') && svg.includes('in2="SourceAlpha" operator="in"') && svg.includes('<feDistantLight') && svg.includes('pointSpecular') && svg.includes('<feSpecularLighting') && svg.includes('class="metal-polish"') && svg.includes('mix-blend-mode:screen'), award.name + ' must use the refined brushed, reflective gold-metal treatment')
  assert.ok(svg.includes('class="metal-plinth"') || svg.includes('metal-body'), award.name + ' must retain a complete trophy form and base')
  return silhouette[1]
})
assert.equal(new Set(trophySilhouettes).size, trophySilhouettes.length, 'no two awards may reuse the same trophy silhouette')
const litTrophy = trophySvg(achievementAwards[0].kind, achievementAwards[0].symbol, true)
const unlitTrophy = trophySvg(achievementAwards[0].kind, achievementAwards[0].symbol, false)
assert.ok(litTrophy.includes('data-state="lit"') && unlitTrophy.includes('data-state="unlit"'), 'every trophy must render explicit earned and unearned material states')
assert.ok(html.includes('achievementTrophySvg(award.kind,award.symbol,!!entry)') && html.includes('is-lit":"is-unlit') && html.includes('已点亮":"未点亮'), 'achievement cards must map saved records to the lit state and empty awards to the unlit state')
assert.ok(css.includes('.achievement-trophy-svg[data-state="lit"]') && css.includes('.achievement-trophy-svg[data-state="unlit"]') && css.includes('.achievement-trophy.is-unlit'), 'lit and unlit trophies must have separate visual treatments')





assert.ok(html.includes('parsePlainScript(plainText,ST.proj&&ST.proj.type)') && html.includes('parsePlainScript(texts.join("\\n"),ST.proj&&ST.proj.type)'), 'TXT and DOCX import must both use the project-specific script format');
assert.ok(worker.includes("order by r.created_at desc,r.revision_number desc limit case when m.material_type='分镜头创作' then 1 else 2 end"), 'storyboard history must be limited to one snapshot and regular project revisions to two')
assert.ok(!worker.includes('/api/submissions/latest'), 'legacy request-time submission search must be removed')
assert.ok(!html.includes('id="s-project-materials"'), 'detached project materials page must remain absent')
assert.ok(html.includes('<body class="app-boot">') && html.includes('id="app-boot"'), 'session validation must complete behind a neutral boot screen')
assert.ok(html.includes('<section id="s-auth" hidden>') && css.includes('[hidden]{display:none!important}') && !css.includes('#s-auth[hidden]{display:none!important}'), 'login visibility must use the single global hidden-state rule during session validation')
assert.ok(html.includes('WORKSPACE_ROUTE_KEY="sw_route_state_v1"') && html.includes('sessionStorage.getItem(WORKSPACE_ROUTE_KEY)'), 'the current workspace route must survive a page refresh')
assert.ok(html.includes('async function restoreWorkspaceRoute()') && html.includes('await restoreWorkspaceRoute()'), 'a validated session must reopen the last page after login or refresh')
assert.ok(!html.includes('A().auth.me().then(function(u){if(u){ST.user=u;$("s-auth").hidden=true;toHome()}else{go("s-auth")}})'), 'legacy startup must not force every refresh to the home page')
assert.ok(html.includes('saveWorkspaceRoute("s-edit")') && html.includes('route.materialId||null'), 'editor project and selected material must be restored together')
assert.ok(html.includes('saveWorkspaceRoute("s-storyboard")') && html.includes('route.storyboardDocId'), 'storyboard document must be restored after refresh')
assert.ok(html.includes('route.festivalId') && html.includes('renderFestivalDetail(route.festivalId)'), 'festival detail pages must be restorable')
assert.ok(css.includes('@media(max-width:760px)') && css.includes('height:calc(66px + env(safe-area-inset-bottom))'), 'mobile workspace must use a safe-area-aware bottom navigation')
assert.ok(css.includes('grid-template-columns:repeat(2,minmax(0,1fr))') && css.includes('.pitch-toolbar-actions .wb-actions{display:contents}') && css.includes('.submission-status.is-open{color:#e0eee2'), 'pitch actions must form a two-by-two grid and open submissions must use a brighter muted green')
assert.ok(html.includes('var SB_SCENE_FIELDS=["场次","内外景","地点","时间","画幅","帧率"]') && html.includes('var SB_NORMAL_FIELDS=["场号","镜号","景别","运动方式","角度","画面内容","光线","声音","备注"]') && html.includes('var SB_INDUSTRIAL_FIELDS=["场号","镜号","画面草图","景别","机位","角度","视点","焦段","景深/焦点","运镜方式","辅助器材","时长","帧率","画面","动作与走位","对白/人声","音乐属性与进出点","环境音/拟音","主光与色调","剪辑","转场","导演意图","制片/服化道/VFX备注"]') && html.includes('el.setAttribute("list","sb-interiors")') && html.includes('el.setAttribute("list","sb-frame-rates")') && html.includes('id="sb-interiors"') && html.includes('id="sb-frame-rates"'), 'storyboard must retain editable scene and frame-rate inputs with the original datalist choices')
assert.ok(html.includes('id="sb-add-scene"') && html.includes('id="sb-layout-mode"') && html.includes('id="sb-export"') && html.includes('function sbRunExport(format)') && html.includes('sb-export-xlsx') && html.includes('sb-export-docx') && html.includes('sb-export-pdf') && !html.includes('id="sb-export-format"') && html.includes('function sbNormalizeShots(model)') && html.includes('function sbModel(){return{v:4,k:"storyboard",mode:SB.mode') && html.includes('SB.shots=sbNormalizeShots(m)'), 'storyboard must persist ordered scene and shot rows with a selected layout mode')
assert.ok(html.includes('function sbExportRows()') && html.includes('function sbExportXlsx(rows,name)') && html.includes('xl/worksheets/sheet1.xml') && html.includes('function sbExportPrint(rows,name)') && html.includes('function sbExportDocx(rows,name)') && html.includes('w:orient="landscape"') && css.includes('size:A4 landscape') && !html.includes('var csv="\\uFEFF"'), 'storyboard must export scene and shot rows to clean table, landscape PDF and landscape Word outputs')
assert.ok(html.includes('12 fps') && html.includes('16 / 18 fps') && html.includes('23.976 fps / 24 fps') && html.includes('59.94 fps / 60 fps') && html.includes('240 fps') && html.includes('画面草图，可导出后上传') && html.includes('syncMobileEditorHeadings') && !html.includes('检索当前分类'), 'storyboard choices and mobile heading locks must remain available while the redundant library search label is removed')
assert.ok(!html.includes('data-wb-active') && !html.includes('当前工作表<select'), 'production workspace must not render a current-sheet selector')
assert.ok(html.includes('class="wb-guidance-row"') && !html.includes('placeholder="提示：填写') && !html.includes('index===0?"填写"+column[1]:""') && !html.includes('参考规范与使用说明') && !html.includes('data-wb-action="image"'), 'production must show one table guidance row instead of repeated placeholders or separate export buttons')
assert.ok(css.includes('.project-archive-groups{display:flex;flex-direction:column;align-items:stretch;gap:0;min-width:0;width:100%}') && css.includes('.project-group{--group-color:var(--gold);display:grid;grid-template-columns:minmax(0,1fr);') && css.includes('.project-group-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(220px,100%),1fr))') && css.includes('.project-card{position:relative;display:block;min-width:0;width:100%;max-width:none;') && !css.includes('grid-template-columns:minmax(132px,168px)') && !css.includes('grid-template-columns:minmax(86px,104px)') && !/\.project-group-grid\{[^}]*overflow-x:\s*auto/.test(css) && css.includes('.production-sheet-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;min-width:0;max-width:100%;overflow:visible;padding:4px 0 8px}') && css.includes('#s-pitch .pitch-material-nav{top:auto;flex-direction:row;position:static;display:flex;gap:6px;max-width:100%;overflow-x:auto'), 'project archive must use full-width category headings and wrapping cards without the obsolete narrow rail; workbench controls remain compact');
assert.ok(html.includes('function displayType(p){var type=String(p&&p.type||"").trim();return type||"其他项目"}'), 'unrecognized project types must retain their own category instead of being merged into historical projects');
assert.ok(css.includes('.rail button[data-view].on::before{border-color:var(--color-signal);background:var(--color-signal);') && !css.includes('.rail button.on::before{background:var(--gold);border-color:var(--gold);'), 'only active workspace navigation items may show the restrained Chinese-red active marker');
assert.ok(html.includes('<button id="admin-nav" data-view="s-admin" aria-label="管理者控制台"') && html.includes('b.hidden=!visible;') && html.includes('isDesktopAdminViewport()'), 'admin console entry must only be exposed to authorized administrators')
assert.ok(css.includes('.rail #admin-nav:not([hidden]){display:block;') && css.includes('@media(max-width:1000px){.rail #admin-nav:not([hidden]){display:none}}'), 'admin navigation CSS must respect the hidden attribute for non-admin accounts')
assert.ok(html.includes('2301659986@qq.com') && worker.includes('PLATFORM_ADMIN_EMAIL') && worker.includes('account.email===PLATFORM_ADMIN_EMAIL') && !html.includes('ADMIN_EMAILS'), 'admin access must enforce the single fixed server-side administrator identity')
assert.ok(css.includes('@media(max-width:1000px){.rail #admin-nav:not([hidden]){display:none}}') && css.includes('[hidden]{display:none!important}'), 'admin console must be hidden on tablet and mobile, remaining desktop-only')
assert.ok(html.includes('function openAdminDashboard()') && html.includes('ADMIN_DASHBOARD_SEQUENCE') && html.includes('重新加载统计'), 'admin dashboard must have a timed loading state and recoverable retry path')
assert.ok(!html.includes("项目配额余量") && !html.includes("项目剩余配额"), "admin dashboard must not show confusing project quota remainder metrics or panel");
assert.ok(worker.includes('total_project_quota') && worker.includes('workbench_payload_bytes') && worker.includes('remaining_project_slots'), 'admin API must expose project quota remainder and storage breakdown')
assert.ok(html.includes('function renderScreenwritingLibrary(data)') && html.includes('data-library-tab="policy"') && html.includes('library-search'), 'resource library must use the rebuilt category tabs and search layout')
assert.ok(html.includes('var active="filmKnowledge";') && html.includes('policyPanel.hidden=true;') && html.includes('filmKnowledgePanel.hidden=false;') && html.includes('loadFilmKnowledge();applySearch();'), 'resource library must open on the film knowledge tab with matching content visible');
assert.ok(css.includes('grid-template-columns:220px 120px auto') && css.includes('max-width:480px') && css.includes('@media(max-width:900px) and (min-width:761px)'), 'storyboard project and version selectors must remain compact on desktop and tablet');
assert.ok(html.indexOf('data-library-tab="filmKnowledge"')<html.indexOf('data-library-tab="formatTools"') && html.indexOf('data-library-tab="formatTools"')<html.indexOf('data-library-tab="books"') && html.indexOf('data-library-tab="books"')<html.indexOf('data-library-tab="writers"') && html.indexOf('data-library-tab="writers"')<html.indexOf('data-library-tab="policy"') && html.includes('>电影知识</button>') && html.includes('>剧本格式示范</button>') && html.includes('>剧作教材</button>') && html.includes('>代表编剧</button>') && html.includes('>政策、审查、合同</button>') && !html.slice(html.indexOf('var toolbar=document.createElement("div");toolbar.className="library-toolbar";'),html.indexOf('root.appendChild(toolbar)')).includes('<small>') && !html.includes('01 剧作方法') && !html.includes('02 编剧人物') && !html.includes('data-library-tab="scriptTexts"') && !html.includes('data-library-tab="narrativeTools"') && !html.includes('data-library-tab="processArchives"') && !html.includes('data-library-tab="rightsResources"'), 'library categories must be consolidated, reordered, renamed and displayed without counts or retired modules')
assert.ok(!screenwritingLibrary.modules.some(module => ['scriptTexts','narrativeTools'].includes(module.id)), 'retired script archive and narrative analysis modules must be removed from the library data')
assert.ok(screenwritingLibrary.writers.filter(writer => writer.group === '华语编剧').length >= 20 && screenwritingLibrary.writers.filter(writer => writer.group === '亚洲').length >= 10, 'the Chinese and Chinese-language writer roster must retain at least twenty representatives')
assert.equal(screenwritingLibrary.modules.find(module => module.id === 'formatTools').name, '剧本格式示范', 'format resources must be named as screenplay format examples')
assert.ok(!html.includes('data-wb-custom-name') && !html.includes('customNameInput') && !html.includes('data-meta="projectName"') && !html.includes('data-meta="projectType"') && html.includes('id="production-project-name"'), 'custom project names must be requested only from save, with date and compiler as the only worksheet metadata')
for (const [kind, color] of [['分镜头创作', '#8b9fc1'], ['制片表单', '#c28f75'], ['创投项目', '#9b9acb']]) {
  assert.ok(css.includes(`.project-group[data-kind="${kind}"]{--group-color:${color}}`), kind + ' archive group must keep its distinct accent')
}
assert.ok(css.includes('border-top:2px solid var(--group-color,var(--gold))') && css.includes('color:var(--group-color,var(--gold))'), 'project cards must inherit their archive group accent for borders and labels')

const productionConfigForAssertions = JSON.parse(await readFile(new URL('../public/data/production-templates.json', import.meta.url), 'utf8'))
const productionTemplates = productionConfigForAssertions.projectTemplates
const commonProductionTemplates = productionConfigForAssertions.commonTemplates
assert.ok(Object.keys(productionTemplates).length >= 15, 'production workspace must retain all current project types plus an uncategorized legacy fallback')
assert.ok(Object.values(productionTemplates).reduce((n, sheets) => n + sheets.length, 0) >= 100, 'production workspace must retain at least 100 purpose-built category sheets')
assert.ok(commonProductionTemplates.length >= 32, 'production workspace must retain at least 32 reusable cross-project production forms')
assert.ok(productionTemplates['电视剧'].some(x => x.id === 'tv-daily'), 'television production must include a daily completion and cost variance report')
assert.ok(productionTemplates['网络剧/微短剧'].some(x => x.id === 'web-regulatory'), 'microdrama production must include applicable filing, content review and distribution permit tracking')
assert.ok(productionTemplates['综艺'].some(x => x.id === 'variety-release'), 'variety production must include guest, participant and performance release tracking')
assert.ok(productionTemplates['电影节展'].some(x => x.id === 'festival-rights') && productionTemplates['电影节展'].some(x => x.id === 'festival-guests'), 'festival production must separate screening rights/technical acceptance from guest accreditation and reception')
assert.ok(['film-shotlist','film-continuity','film-edit-usage','film-visual-board'].every(id => productionTemplates['电影'].some(x => x.id === id)), 'film production must include shot planning, continuity, edit usage and visual-reference tracking')
assert.ok(['doc-interview-consent','doc-source-log'].every(id => productionTemplates['纪录片'].some(x => x.id === id)), 'documentary production must track participant consent and source verification')
assert.ok(['animation-storyboard','animation-render-log'].every(id => productionTemplates['动画'].some(x => x.id === id)), 'animation production must track storyboards, animatics and render tasks')
assert.ok(['stage-rehearsal-report','stage-show-report','stage-preset-shift','stage-props-costume'].every(id => productionTemplates['话剧/舞台剧'].some(x => x.id === id)), 'stage production must include rehearsal, show, preset/shift and costume/props reports')
assert.ok(['festival-runofshow','festival-screening-qc','festival-attendance','festival-volunteers'].every(id => productionTemplates['电影节展'].some(x => x.id === id)), 'festival operations must include run of show, screening QC, audience and volunteer tracking')
assert.ok(['radio-episode-brief','radio-guest-release','radio-transcript','radio-release-qc'].every(id => productionTemplates['广播剧'].some(x => x.id === id)), 'audio production must include episode briefs, guest releases, transcripts and publication QC')
assert.ok(['common-daily-report','common-call-sheet','common-event-run','common-event-safety','common-closeout','common-revision'].every(id => commonProductionTemplates.some(x => x.id === id)), 'shared forms must cover daily execution, call sheets, event operations, safety, closeout and version control')
for (const category of ['电影','纪录片','电视剧','网络剧/微短剧','动画','综艺','短视频/Vlog','戏曲','话剧/舞台剧','电影节展','短片','广告短片','音乐剧','广播剧']) {
  assert.ok(Array.isArray(productionTemplates[category]) && productionTemplates[category].length >= 4, 'each production type must have at least four tailored sheets: ' + category)
}
assert.ok(html.includes('function wbDefaultRows(template)') && html.includes('doc-budget') && html.includes('animation-budget') && html.includes('stage-budget'), 'production sheets must have category-specific starting rows and budgets')
const documentarySheets = productionTemplates['纪录片'].map(x => x.id)
assert.ok(documentarySheets.includes('doc-fieldplan') && documentarySheets.includes('doc-commission') && documentarySheets.includes('doc-rights') && documentarySheets.includes('doc-delivery'), 'documentary workbooks must cover field research, commercial commissioning, rights and platform delivery')
assert.ok(html.includes('composerCategory') && html.includes('composerTemplateId') && html.includes('data-wb-project') && html.includes('data-production-mode') && html.includes('data-wb-category') && html.includes('mode:savedMode') && html.includes('function wbProjectCategory(project)'), 'production must support exclusive platform/custom project modes, derive platform type, and persist custom categories')
assert.ok(html.includes('function wbTemplate(category,id){return(WB_PRODUCTION_TEMPLATES[category]||[]).concat(WB_COMMON_TEMPLATES)'), 'every project type must be able to use the shared production form library')
assert.ok(html.includes('function wbExportMatrix(sheet,template)') && html.includes('项目名称') && html.includes('wbColumnHint(column,template,sheet.category)'), 'every export must include project metadata, table headers and field-specific filling guidance')
assert.ok(html.includes('hours*rate+overtime*overtimeRate') && html.includes('opening+income-expense') && html.includes('opening+inflow-outflow') && html.includes('actual-budget'), 'production financial and timesheet forms must calculate their derived amounts')
assert.ok(worker.includes("import { PROJECT_MATERIAL_TEMPLATES } from '../shared/project-material-templates.ts'") && templateRegistrySource.includes('"version": 1') && !worker.includes('const materialRows=defaults.map'), 'project templates must be catalogued without eagerly inserting empty database rows')
assert.ok(worker.includes('templates:projectMaterialTemplates[projectType]') && html.includes('docs.availableTemplates'), 'the API and editor must expose virtual templates independently of persisted material records')
assert.ok(html.includes('id:"template:"+encodeURIComponent(template.name)') && html.includes('ST.materialVirtual') && html.includes('function modelHasContent'), 'virtual materials must become database records only after meaningful writing')
assert.ok(html.includes('尚无填写内容，不保存空白模板') && html.includes('function sbHasContent()') && html.includes('尚无填写内容，不保存空白分镜头'), 'empty screenplay and storyboard templates must not create local or cloud drafts')
assert.ok(html.includes('PITCH_GENERAL_TRACK') && html.includes('target:"",track:""') && !html.includes('data-pitch-stage') && html.includes('var general=!state.target') && html.includes('<option value="">通用</option>') && html.includes('function pitchAskProjectName()') && html.includes('var first=PITCH_TRACKS.find(function(t){return t.target===state.target})') && !html.includes('data-pitch-title') && html.includes('pitch-readonly') && !html.includes('state.stage') && !html.includes('项目阶段：'), 'pitch must default to general materials, auto-select the first brand category, remove project stage and request a name only on save')
assert.ok(html.includes('可选择创投通用内容，或选择具体创投品牌及其申报类别。') && html.includes('<label>创投品牌<select') && !html.includes('申报品牌'), 'pitch guidance and brand labels must use the revised terminology');
assert.ok(!html.includes('未设统一字数上限') && html.includes('if(n==null)return"";') && html.includes('var hasCountLimit=') && html.includes('(limit?\'<span>\'+esc(limit)+\'</span>\':\'\')'), 'pitch materials without a defined word limit must not display a generic notice or empty counter; defined limits and relevant guidance remain visible');
assert.ok(html.includes('<option value="">请选择工作表模板</option>') && html.includes('projectId:"",composerCategory:"电影",composerTemplateId:"",mode:"platform"') && html.includes('state.composerCategory=cat;state.composerTemplateId=chosen') && html.includes('function wbDateBounds()'), 'production must start with project selection, derive its form category and allow valid historical dates')
assert.ok(html.includes('if(!wbHasContent(key)&&!wbPersisted[key]&&!(createRevision&&activeProductionSheet))') && html.includes('if(!sbHasContent()&&!SB.hasPersistedContent)'), 'empty workbench and storyboard state must not be persisted')
const scriptFormatStart = appScript.indexOf('var SCRIPT_FORMATS={')
const scriptFormatEnd = appScript.indexOf(';\n', scriptFormatStart)
const scriptFormats = vm.runInNewContext(appScript.slice(scriptFormatStart, scriptFormatEnd + 1) + '\nSCRIPT_FORMATS')
assert.ok(Object.values(scriptFormats).every(format => format.paged === true), 'all screenplay and audiovisual writing categories must display A4 pages')
assert.ok(appScriptSource.includes('var A4_LAYOUT={widthMm:210,heightMm:297,pageGap:36}') && appScriptSource.includes('G=A4_LAYOUT.pageGap') && appScriptSource.includes('s.dataset.page=String(k+1)') && appScriptSource.includes('s.style.top=k*g.step+\"px\"') && appScriptSource.includes('s.style.height=g.PH+\"px\"') && appScriptSource.includes('Ht=n*g.PH+(n-1)*g.G'), 'the runtime must generate individually positioned A4 sheets using one fixed page-gap metric')
assert.ok(appScript.includes('function festivalDefinition(item)') && appScript.includes('awardNotes') && appScript.includes('esc(festivalDefinition(f))'), 'festival and award entries must display explanatory definitions instead of generic submission guidance')
assert.ok(workerTests.includes('Lazy project template test passed') && workerTests.includes('Atomic material creation test passed'), 'Worker API tests must cover virtual template listing and first-write atomic creation')

assert.ok(html.includes('class="wb-guidance-row"') && html.includes('function wbColumnHint(column,template,category)') && !html.includes('placeholder="提示：填写') && !html.includes('当前工作表<select') && html.includes('type="date" data-meta="date"'), "production must show one field-specific guidance row, avoid repeated placeholders and expose a date picker")
const pitchConfigurationForAssertions = JSON.parse(await readFile(new URL('../public/data/pitch-config.json', import.meta.url), 'utf8'))
const pitchTracks = pitchConfigurationForAssertions.tracks
assert.ok(pitchTracks.length >= 16, 'pitch workspace must retain at least sixteen distinct program and submission categories')
assert.ok(pitchTracks.some(x => x.value === 'FIRST纪录片实验室' && x.optional.includes('documentaryStatement') && x.required.length === 0), 'documentary lab must use a tailored recommendation list without invented mandatory limits')
assert.ok(pitchTracks.some(x => x.value === 'BJIFF制作中项目单元' && x.provisional && x.required.length === 0), '2027 BJIFF fields must remain provisional until the official application page confirms them')
assert.ok(pitchTracks.some(x => x.value === 'SIFF制作中项目' && x.required.includes('teaser')), 'SIFF work-in-progress applications must require the project excerpt')
assert.ok(pitchTracks.some(x => x.value === '金鸡创投制作中项目（WIP）' && x.required.includes('filing') && x.required.includes('progress')), 'Golden Rooster WIP must include clip, progress and permit materials')
assert.ok(pitchTracks.some(x => x.value === '海南岛国际电影节·青椰计划' && x.required.includes('shortFilmScript') && x.required.includes('longFeatureOutline')), 'Qingye must distinguish the short-film application and long-feature concept')
assert.ok(pitchTracks.some(x => x.value === '全国青年剧作计划（2026）'), 'national youth screenplay solicitation must be classified separately from project markets')
const pitchOrgs = pitchConfigurationForAssertions.organizations
assert.ok(Object.keys(pitchOrgs).length >= 6, 'pitch directory must retain at least six official program brands')
assert.ok(html.includes('function pitchVisibleFields(state)') && html.includes('var general=!state.target') && html.includes('>通用材料</h3>') && html.includes('申报材料</h3>'), 'pitch form must switch exclusively between general and category-specific material templates')
assert.ok(html.includes('pitchVisibleFields(state).filter'), 'Word and PDF exports must include only filled fields for the selected category')
assert.ok(!html.includes('class="library-card-index"') && !html.includes('class="library-index"') && !html.includes('>01 剧作方法') && !html.includes('>02 编剧人物'), 'library categories and resource cards must not display serial numbers')
assert.ok(html.includes('library-inline-source') && html.includes('(item.resources||[]).forEach(function(resource){appendResourceLink(body,resource)})'), 'module website links must render inside their corresponding resource cards')
assert.ok(html.includes('pitch-toolbar-fields') && html.includes('pitch-toolbar-actions') && !html.includes('class="pitch-source-strip"'), 'pitch must keep its controls but remove the explanatory official-source strip')
assert.ok(html.includes('production-toolbar-fields') && html.includes('production-sheet-actions'), 'production type/template fields and unified sheet actions must remain available')
assert.ok(!css.includes('.production-toolbar .wb-toolbar-left') && !css.includes('.pitch-toolbar .wb-toolbar-left'), 'superseded workspace toolbar CSS must be removed rather than layered over')
assert.ok(html.indexOf('data-view="s-resources"') > html.indexOf('data-view="s-festivals"') && html.indexOf('data-view="s-resources"') < html.indexOf('data-view="s-achievements"'), 'resource library must sit immediately above achievements in the workspace navigation')

assert.ok(html.includes('library-book-reading') && html.includes('library-writer-grid') && html.includes('library-policy-grid'), 'resource library must have distinct policy, book and writer layouts')
assert.equal((html.match(/fieldKeys:/g) || []).length, 14, 'all fourteen script formats must declare explicit body-field keys');
assert.ok(html.includes('正文格式字段定义不完整') && html.includes('cfg.fieldKeys[i]'), 'script format configuration must validate labels, hints and field keys together');
assert.ok(html.includes('function renderFestivalCatalogue()') && html.includes('festival-directory-grid') && html.includes('festival-toolbar-compact') && html.includes('festival-region-tabs') && html.includes('festival-region-tab') && !html.includes('festival-category-filter') && !html.includes('festival-region-filter') && !html.includes('festival-type-tabs'), 'festival catalogue must use a search field and single-row region tabs only')
assert.ok(!html.includes('检索节展、奖项、影片、作品与年份') && html.includes('<label class="festival-search-wrap"><input'), 'festival search must not display a redundant heading above the search field');
assert.ok(css.includes('#s-pitch .pitch-toolbar-actions{') && css.includes('border-top:0;padding-top:0'), 'pitch action buttons must not have a divider above them');
assert.ok(!Object.hasOwn(festivalData,'coverageNote') && !Object.hasOwn(festivalIndex,'coverageNote') && !readme.includes('65项节展') && !readme.includes('694条电影'), 'festival coverage statistics and pending-record summary must be removed from source data, public index and README')
assert.ok(festivalData.festivals.every(f => !Object.hasOwn(f,'archiveStatus')) && festivalIndex.festivals.every(f => !Object.hasOwn(f,'archiveStatus')) && !Object.hasOwn(festivalIndex,'pendingUpdatesCount'), 'internal archive-status and pending-count fields must not be published')
assert.ok(html.includes('function renderFestivalDetail(id)') && html.includes('festival-detail-title-row') && html.includes('festival-official-link') && html.includes('festival-card-title-row') && html.includes('festival-card-official-link') && html.includes('festival-year-nav') && !html.includes('festival-detail-facts') && !html.includes('festival-card-foot'), 'festival cards and detail pages must place official links beside titles and omit redundant year metadata')
assert.ok(html.includes('var initial=editions[0],initialButton=') && !html.includes('var initial=latest||editions[0]'), 'festival detail renderer must initialize the selected edition without an undeclared latest variable')
assert.ok(css.includes('justify-content:flex-start;gap:7px') && css.includes('text-decoration:underline;text-decoration-color:rgba(223,184,94,.62)') && !css.includes('border:1px solid rgba(223,184,94,.28);border-radius:5px;background:rgba(223,184,94,.055)'), 'official links must sit directly beside festival titles as underlined text, not button-like controls')
assert.ok(html.includes('f.tier||f.subcategory||f.category||"电影节展"') && !html.includes('f.startYear') && !html.includes('latestVerifiedAwardYear'), 'festival directory cards must retain only the classification tag and omit founding/latest-year corner labels')
assert.ok(!css.includes('.festival-card-foot{') && !css.includes('.festival-detail-facts{') && css.includes('.festival-card-title-row{') && css.includes('.festival-detail-title-row{'), 'obsolete festival metadata styles must be removed and title rows must have dedicated layout styles')
assert.ok(html.includes('root.onclick=function(event){') && html.includes('event.target.closest("[data-festival-id]")') && !html.includes('data-festival-pending') && !html.includes('renderFestivalPendingUpdates') && !html.includes('获奖档案尚待补录'), 'festival navigation must retain detail routing without publishing pending-status views')
assert.ok(!html.includes('officialAudienceSourceUrl') && !html.includes('officialArchiveUrl') && !html.includes('festival-source-links') && html.includes('f.officialUrl'), 'festival detail must expose only the festival official website')
assert.ok(html.includes('festival-film-credits') && html.includes('festival-film-synopsis') && !html.includes('festival-film-source') && css.includes('.festival-film{display:grid;grid-template-columns:minmax(0,1fr);gap:0;box-sizing:border-box;width:100%;max-width:none;margin:0;') && !css.includes('width:min(66.6667%,1040px)') && !css.includes('min-width:620px'), 'festival film cards must use the full available width at every viewport without forced horizontal overflow')
const tabletFilmRules = [...css.matchAll(/@media\(max-width:760px\)\{([\s\S]*?)\n\s*\}/g)].map(match => match[1])
const phoneFilmRules = [...css.matchAll(/@media\(max-width:420px\)\{([\s\S]*?)\n\s*\}/g)].map(match => match[1])
assert.ok(tabletFilmRules.some(rules => rules.includes('.festival-film{width:100%;max-width:none;margin:0;padding:13px 12px}') && rules.includes('.festival-film-credits{gap:9px 14px;grid-template-columns:repeat(2,minmax(0,1fr))}')) && phoneFilmRules.some(rules => rules.includes('.festival-film{padding:11px 12px}') && rules.includes('.festival-film-credits{grid-template-columns:1fr}')) && css.includes('#s-festivals .festival-card-grid,#s-festivals .festival-film-grid,#s-festivals .festival-work-grid,#s-festivals .festival-other-awards'), 'festival cards must fill the mobile content width and retain responsive credit columns')
assert.ok(!html.includes('f.archiveStatus') && !html.includes('festival-archive-filter') && html.includes('nonCompetitive=') && html.includes('f.subcategory'), 'festival catalogue must omit archive-status labels while retaining regional and category metadata')
assert.ok(html.includes('id="hv"') && html.includes('data-vdownload') && html.includes('downloadHistoryRecord(name'), 'editor history must download the complete stored revision without a restore control')
assert.ok(templateRegistrySource.includes('"内容主题与叙事视角"') && templateRegistrySource.includes('"renderer": "vlogTheme"') && templateRegistrySource.includes('"renderer": "vlogTopic"') && appScript.includes('vlogTheme:function('), 'Vlog theme and topic materials must resolve to dedicated renderers')
assert.ok(['projectIdea','programPosition','programConcept','vlogAccount','vlogTopic','adAudience','adConcept'].every(key => html.includes(key+':function()')), 'creative idea, variety, Vlog and advertising materials must each have dedicated field renderers')
assert.ok(['projectSynopsis','seriesOutline','sceneOutline','musicalSceneOutline','characterBio','coreCharacter','characterDesign','operaRole','vlogAppearance','vlogRoute','vlogStructure','vlogPublishing','varietyGuestRelation','varietyStageVisual','varietyProductionPlan','adStatement','adStoryboard','adVisual','adSound'].every(key => html.includes(key+':function()')), 'story, character, Vlog, variety and advertising templates must not fall back to unrelated generic renderers')
assert.ok(html.includes('function materialRenderer(d,k){return d&&d.renderer||k||"notes"}') && html.includes('var renderer=materialRenderer(d,k)'), 'material rendering must resolve by stable template id and project type rather than a generic renderer key')
assert.ok(templateRegistrySource.includes('"name": "常驻/飞行嘉宾关系"') && templateRegistrySource.includes('常驻嘉宾 · 飞行嘉宾 · 关系基础 · 互动功能 · 出场安排'), 'variety guest relationship material must provide its own field guidance')
assert.ok(html.includes('templateId:m.material_type||m.title') && html.includes('templateId:template.name') && html.includes('templateId:current&&current.templateId') && html.includes('templateId:typeof c.templateId') && html.includes('!m.templateId') && html.includes('renderer==="vlogAccount"') && html.includes('renderer==="programPosition"') && html.includes('renderer==="adAudience"'), 'material rendering must retain a stable template identifier and migrate legacy positional Vlog fields without dropping content')
assert.ok(templateRegistrySource.includes('本期主题 · 进入方式 · 观察视角 · 情绪线 · 结尾落点'), 'Vlog theme material guidance must match its actual fields')
assert.ok(templateRegistrySource.includes('镜号 · 时长 · 景别 · 运动方式 · 画面内容 · 光线 · 现场/同期声 · 补拍备注') && templateRegistrySource.includes('镜头编号 · 时长 · 景别与运动 · 画面动作 · 产品露出 · 光线色彩 · 声音音乐 · 字幕备注'), 'Vlog and advertising shot guidance must match the full rendered shot fields')
const rendererObjectStart = appScript.indexOf('var KIND=')
const rendererObjectEnd = appScript.indexOf('function meter()',rendererObjectStart)
const rendererNames = new Set([...appScript.slice(rendererObjectStart,rendererObjectEnd).matchAll(/(?:\{|,)\s*([A-Za-z_$][\w$]*):function/g)].map(match=>match[1]))
const missingMaterialRenderers = Object.entries(projectMaterialTemplates).flatMap(([projectType,templates]) => templates.filter(template => !rendererNames.has(template.renderer)).map(template => ({projectType,title:template.name,key:template.renderer})))
assert.ok(Object.values(projectMaterialTemplates).reduce((count,templates)=>count+templates.length,0) >= 158,'the full project template catalogue must retain all current templates and remain extensible')
assert.deepEqual(missingMaterialRenderers,[],'every material in every project category must resolve to an existing renderer')
assert.ok(!html.includes('filmSourceUrls') && !html.includes('作品资料来源') && html.includes('评审信息 / 评选机制'), 'edition archives must omit redundant source links while retaining jury and archive metadata')
assert.ok(html.includes('project-archive-shell') && html.includes('project-archive-groups') && html.includes('project-group-head'), 'project archive must group all projects directly by creation type');
assert.ok(css.includes('.archive-summary>div{display:flex;flex-wrap:wrap;align-items:baseline;column-gap:12px;row-gap:3px;min-width:0}') && css.includes('.archive-summary>div>span{order:2;') && css.includes('.archive-summary h2{order:1;'), 'project archive Chinese title and English eyebrow must share a compact heading row');
assert.ok(css.includes('.paper.script p[data-t=pb]{min-height:0;height:0;margin:0;border:0;') && css.includes('.paper.script p[data-t=pb]::before,.paper.script p[data-t=pb]::after{content:none;display:none}') && !css.includes('content:"分页 · 点击移除"'), 'manual page breaks must remain structural without a visible pink remove badge');
assert.ok(css.includes('.project-archive-shell .archive-summary{display:block;margin:0 0 16px;padding:0;border:0;border-radius:0;outline:0;background:transparent;box-shadow:none;border-bottom:0}') && !css.includes('#s-home .archive-summary,#s-resources .library-category-heading'), 'project archive title must not render inside a narrow framed card');
assert.ok(css.includes('.project-archive-groups{display:flex;flex-direction:column;align-items:stretch;gap:0;min-width:0;width:100%}') && css.includes('.project-group{--group-color:var(--gold);display:grid;grid-template-columns:minmax(0,1fr);') && css.includes('.project-group-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(220px,100%),1fr))') && css.includes('.project-card{position:relative;display:block;min-width:0;width:100%;max-width:none;') && !css.includes('grid-template-columns:minmax(132px,168px)') && !css.includes('grid-template-columns:minmax(86px,104px)') && !/\.project-group-grid\{[^}]*overflow-x:\s*auto/.test(css), 'project archive must use full-width category headings and wrapping cards without the obsolete narrow rail or horizontal scroll');
assert.ok(!css.includes('/* Project archive: predictable row-major columns; no floated or oversized cards. */') && !css.includes('/* Final responsive overrides: keep cards inside their own viewport and storyboard strips horizontally scrollable. */'), 'superseded project archive override blocks must be removed');
assert.ok(css.includes('.sheet .pn{right:5.8em;bottom:3.2em;top:auto') && html.includes('v=String(k+1)'), 'shared screenplay pagination must show plain numeric folios at the bottom right');
assert.ok(!html.includes('v=(k+1)+"."'), 'screenplay folios must not append punctuation');
assert.ok(!html.includes('一个以剧本为中心的创作空间') && !html.includes('随机选读') && !html.includes('· 场景选读') && !html.includes('SCREENPLAY EXCERPT / FILM ARCHIVE'), 'login page must omit the removed descriptive and scene-selection labels');

assert.ok(!html.includes('id="archive-search"') && !html.includes('搜索项目') && !html.includes('archive-type-filter') && !html.includes('archive-count') && !html.includes('project-archive-controls'), 'project archive must not show redundant search, type selector, or project count bar');
assert.ok(html.includes('archive-empty') && css.includes('@media(hover:none){.project-delete{opacity:1}}'), 'empty project archives and touch-device delete controls must remain usable');
assert.ok(!html.includes('id="adm"') && !html.includes('var oldAdmin='), 'the sidebar admin entry must not be duplicated in the project toolbar');
assert.ok(!css.includes('project-card[data-kind="电影"] .pj{min-height:180px}') && !css.includes('project-card[data-kind="动画"] .pj{min-height:196px}'), 'project cards must not retain legacy per-type height distortions');;
assert.ok(html.includes('SW_STORAGE=(function') && html.includes('window.localStorage') && html.includes('window.sessionStorage'), 'mobile browsers with blocked persistent storage must fall back safely');
assert.ok(html.includes('hasPersistentStorage:function(){return stores.length>0}') && html.includes('memory=Object.create(null),stores=[]'), 'mobile session storage must survive individual storage backend failures without throwing');
assert.ok(html.includes('publicAuth=path==="/api/auth/login"||path==="/api/auth/register"') && html.includes('if(token&&!publicAuth)'), 'login and registration requests must not carry stale bearer tokens');
assert.ok(html.includes('var headers={};if(opts.headers)') && !html.includes('var headers=new Headers(opts.headers||{})'), 'mobile login must not depend on the Headers constructor');
assert.ok(html.includes('typeof AbortController==="function"?new AbortController():null') && html.includes('if(controller)requestOptions.signal=controller.signal'), 'mobile browsers without AbortController must still be able to submit auth requests');
assert.ok(worker.includes('ALLOWED_ORIGINS?: string') && worker.includes('configuredOrigins(context.env).has(origin)'), 'Worker CORS must support an exact allowlist of all attached Pages domains');
assert.ok(html.includes('showAuthenticatedWorkspace();') && html.includes('await restoreWorkspaceRoute()'), 'successful login must enter the workspace before restoring a prior route');
assert.ok(html.includes('上次页面恢复失败') && html.includes('登录成功'), 'a failed route restore must not strand a logged-in user on the auth page');
assert.ok(html.includes('controller.abort()') && html.includes('连接超时'), 'mobile API requests must have a bounded timeout')
assert.ok(html.includes('if(!v||!String(v).trim())return;') && html.includes('lines.push(String(v).trim(),"")'), 'material exports must omit empty fields and their labels')
assert.ok(html.includes('var rawBlocks=model.b||[],blocks=rawBlocks.filter(function(x){return x[0]==="pb"||String(x[1]||"").trim()})'), 'script exports must omit unfilled paragraphs')
assert.ok(html.includes('if(summary&&summary.trim())') && !html.includes('请先填写投稿梗概（300—500字）。'), 'PDF exports must not generate a placeholder synopsis')
assert.ok(html.includes('var hiddenEmpty=[];[].forEach.call(pa.children'), 'PDF script exports must hide empty editor paragraphs')
assert.ok(html.includes('new Array(5).fill("")') && html.includes('rows[0].map(function(){return\'<w:gridCol') && html.includes('download(name+"_分镜头表.xlsx"'), 'storyboard exports must include scene rows and all field headers without an escaped BOM prefix')
assert.ok(html.includes('const BASE=(location.hostname==="localhost"||location.hostname==="127.0.0.1")?"http://127.0.0.1:8787":location.origin'), 'production API calls must use the same Pages origin and local development must use the local Worker')
assert.ok(!html.includes('https://screenwriter-presence-api.shanshifilm.workers.dev'), 'the browser must not connect directly to the workers.dev API hostname')
assert.ok(apiProxy.includes('https://screenwriter-presence-api.shanshifilm.workers.dev') && apiProxy.includes('new URL(incoming.pathname + incoming.search, API_ORIGIN)'), 'Pages Function must safely proxy the full API path and query to the Worker')
assert.ok(apiProxy.includes('X-Screenwriter-API-Route') && apiProxy.includes('Cache-Control'), 'same-origin API proxy must expose route diagnostics and disable API caching')
;
assert.ok(!html.includes('archiveSelect.addEventListener("change",renderCards)') && !html.includes('festival-archive-filter'), 'festival catalogue must not expose archive-status filtering');
assert.ok(html.includes('e.otherAwards.map') && html.includes('festival-other-awards'), 'non-film awards such as OTT prizes must render separately');
assert.ok(html.includes('其他奖项与产业项目'), 'OTT awards and festival project prizes must be labeled separately from film award records');
assert.ok(html.includes('CURATED NON-COMPETITIVE FESTIVAL'), 'non-competitive festival detail must explain its curation model');
assert.ok(!html.includes('未公开、官方未单列或尚待核验') && !html.includes('作品资料来源') && !html.includes('sourceLinks.length'), 'festival editions must omit missing-field status labels and all grouped source links');
assert.ok(!html.includes('f.archiveStatus') && html.includes('nonCompetitive='), 'festival detail must not display archive status while retaining non-competitive handling');
assert.ok(!html.includes('function renderWorkspaceSections(') && !html.includes('function latestSubmissionItems('), 'confirmed unused legacy helpers must remain removed');
assert.ok(html.includes('./data/film-festivals-index.json') && html.includes('encodeURIComponent(id)+".json"'), 'festival directory must load the summary index and fetch a single detail archive on demand')
assert.ok(!html.includes('./data/film-festivals-pending.json') && !html.includes('./data/film-festivals.json') && html.includes('./data/film-festivals-index.json'), 'the directory page must load only the public summary index, not pending candidates or the full archive')
for (const path of ['/data/film-festivals-index.json','/data/film-festivals/*','/data/screenwriting-library.json','/data/submissions-weekly.json']) {
  assert.ok(headers.includes(path + '\n  Cache-Control:'), 'active Pages headers must cache ' + path)
}
assert.ok(headers.includes('s-maxage=60, must-revalidate') && !headers.includes('stale-while-revalidate'), 'archive data must not remain stale for days after a production deployment');
assert.ok(pagesConfig.includes('name = "screenwriter-presence"') && pagesConfig.includes('pages_build_output_dir = "dist"'), 'default Wrangler config must identify the Cloudflare Pages production output directory');
assert.ok(workerConfig.includes('name = "screenwriter-presence-api"') && workerConfig.includes('main = "worker/index.ts"'), 'Worker must use a separate Wrangler config and entry point');
assert.ok(!workflowFiles[1].includes('wrangler.pages.toml') && workflowFiles[1].includes('wrangler pages deploy dist'), 'Pages deployment must use the default wrangler.toml because Pages rejects custom config paths');
assert.ok(workflowFiles[2].includes('--config wrangler.worker.toml'), 'Worker deploy and secret commands must use the dedicated Worker config')
assert.ok(!workflowFiles[2].includes('ADMIN_USER_LIMIT'), 'Worker deployment must derive registration capacity from database storage instead of a manually configured account cap')

assert.ok(workflowFiles[2].includes('([.result.subdomain] + [.result.domains[]?') && !workflowFiles[2].includes('.result.subdomain + ".pages.dev"'), 'Worker CORS origins must use Cloudflare Pages domains exactly once');
for (const workflow of workflowFiles) {
  assert.ok(workflow.includes('actions/checkout@v5') && workflow.includes('actions/setup-node@v5'), 'GitHub workflows must use the supported Node 24 action versions');
  assert.ok(!workflow.includes('actions/checkout@v4') && !workflow.includes('actions/setup-node@v4'), 'legacy Node 20 action versions must not be reintroduced');
  assert.ok(!workflow.includes('npm install --no-audit --no-fund'), 'CI and deployment installs must not mutate the lockfile');
}

assert.ok(html.includes('id="s-production"') && html.includes('id="s-pitch"') && html.indexOf('data-view="s-production"')<html.indexOf('data-view="s-submissions"') && html.indexOf('data-view="s-pitch"')<html.indexOf('data-view="s-submissions"'), 'production and pitch workspaces must be separate navigation items above submissions')
assert.ok(html.includes('wbDownloadXlsx') && html.includes('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') && html.includes('wbPrintTable'), 'production sheets must export native Excel workbooks and print-ready PDF layouts')
assert.ok(['film-budget','film-stripboard','film-call'].every(id => productionTemplates['电影'].some(item => item.id === id)) && productionTemplates['戏曲'].some(item => item.id === 'opera-running') && productionTemplates['综艺'].some(item => item.id === 'variety-running') && productionTemplates['电影节展'].some(item => item.id === 'festival-screening'), 'production templates must be differentiated by film, opera, variety and festival workflows')
assert.ok(pitchConfigurationForAssertions.fields.length >= 44 && ['FIRST','BJIFF','SIFF'].every(key => Object.hasOwn(pitchOrgs,key)) && html.includes('pitchExportDocx') && html.includes('data-pitch-track'), 'pitch workspace must map the three public fund requirements to track-specific editable materials and Word export')
assert.ok(html.includes('workbench-tools/') && html.includes('wbSave(key)') && worker.includes('workbench_tool_data') && worker.includes('app.put(\'/api/workbench-tools/:toolKey\''), 'production and pitch workspaces must persist per-user data through authenticated cloud APIs')
assert.ok(html.includes('var bookGroups=["中国","世界"];') && html.includes('var items=books.filter(function(book){return book.group===group})') && !html.includes('var bookIndex=0;') && !html.includes('String(bookIndex)'), 'China and world book groups must be independently filtered without generated sequence numbers')
assert.ok(html.includes('最近2个版本') && html.includes('每个专区保留最近1份备份') && html.includes('最近1个版本') && html.includes('历史版本可下载查看，不会影响当前正文'), 'save confirmations must explain read-only download retention without restore language')
assert.ok(worker.includes("const role='user'") && worker.includes("const role=user.role==='admin'&&user.email===PLATFORM_ADMIN_EMAIL?'admin':'user'") && worker.includes("account.role==='admin'&&account.email===PLATFORM_ADMIN_EMAIL?'admin':'user'"), 'administrator privileges must come only from the persisted database role, never from a public email address')
console.log('UI source test passed: inline JavaScript parses and production auth, import, export, drafts, deletion and admin workflows are present.')

assert.ok(css.includes('body>section{position:absolute;z-index:1;inset:0;') && !/(^|[},])\s*section\s*\{\s*position\s*:\s*absolute/i.test(css), 'only direct body-level application screens may be positioned as full-screen layers');
assert.ok(css.includes('.workspace-page .resource-content{display:block;width:100%;min-width:0;') && !css.includes('.resource-content{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))'), 'library, submissions and festival roots must not inherit the legacy two-column grid');
assert.ok(css.includes('.resource-content>section{') && !css.includes('.resource-content section{'), 'generic resource card styling must not leak into nested region and edition sections');
assert.ok(html.includes('$("af").addEventListener("submit",async function(e){') && html.includes('form.setAttribute("aria-busy","true")') && html.includes('服务端未返回有效账户信息'), 'mobile login must use an explicit, observable submit lifecycle and validate the returned session');

assert.ok(html.includes("production-workspace") && html.includes("production-sheet-switch") && html.includes("function wbDateBounds()"), "production workspace must use its own operational layout and bounded date pickers");
assert.ok(html.includes('data-wb-action="history"') && html.includes('data-wb-action="export"') && html.includes('function wbChooseExport(sheet)') && html.includes('function wbDownloadImage(sheet)') && html.includes('if(action==="export"&&selected){wbChooseExport(selected);return}'), 'production worksheet actions must expose history and a single export chooser in one toolbar row');
assert.ok(html.includes('var selected=wbTemplate(currentCategory(),this.value)') && html.includes('state.activeId=created.id;wbScheduleSave("production");renderProduction()') && html.includes('data-wb-action="clear"') && !html.includes('production-recovery') && !html.includes('data-wb-legacy') && !html.includes('已关联项目：') && !html.includes('data-wb-action="create"') && !html.includes('data-wb-action="delete"'), 'selecting a worksheet template must display it immediately and replace create/delete with clear');
const wbTemplateIds = [...Object.values(productionTemplates).flat(), ...commonProductionTemplates].map(item => item.id);
assert.ok(Object.keys(productionTemplates).length >= 15 && Array.isArray(productionTemplates['其他项目']) && wbTemplateIds.length >= 132 && new Set(wbTemplateIds).size === wbTemplateIds.length, 'production templates must expose 132 uniquely identified forms across all project-specific and shared categories');
assert.ok(!html.includes('创建历史版本'), 'the UI must not expose a separate create-history action');
assert.ok(!html.includes('restoreForMaterial') && !html.includes('data-version-restore') && !html.includes('sb-history-restore') && !html.includes('wb-history-restore') && !worker.includes("app.post('/api/revisions/:id/restore'") && !worker.includes("app.post('/api/workbench-tools/:toolKey/restore'"), 'history records must not expose any direct restore or overwrite path')
assert.ok(html.includes('function historyDownloadName(name)') && html.includes('function historyRecordName(record,category,title)'), 'download filenames must be filesystem-safe while record labels retain the exact standard format')
assert.ok(worker.includes('historyVersionLabel(number,createdAt,material.title,category)') && worker.includes('history_counter=history_counter+1') && html.includes('第\'+number+\'版(\'+historyTimestamp(at)+\')'), 'history names must use the standardized version, timestamp, name and category format')
assert.ok(worker.includes('revision_counter=revision_counter+1') && worker.includes("canInvite=c.get('role')!=='admin'&&limit<6"), 'history numbering must remain monotonic and quota guidance must stop inviting at six projects')

assert.ok(html.includes("pitch-workspace") && css.includes(".pitch-material-card") && html.includes("pitch-material-grid") && html.includes("pitch-material-nav"), "pitch workspace must use its own application-material layout and navigation");
assert.ok(css.includes("@media(max-width:1050px)") && css.includes("@media(max-width:760px)") && css.includes(".production-workspace .wb-table-wrap{width:100%;overflow:auto;") && css.includes(".production-workspace .wb-data-table{width:100%;min-width:960px;"), "production workspace must preserve an editable table with responsive overflow handling");
assert.ok(html.includes('function F(l,ph,c)') && html.includes('label contenteditable="false" spellcheck="false"'), 'template field labels must be immutable inside the contenteditable writing canvas');
assert.ok(html.includes('ACHIEVEMENT_AWARDS') && html.includes('achievement-trophy-grid') && html.includes('data-ach-extinguish') && html.includes('is-lit'), 'achievements must be an interactive trophy cabinet with editable award records and persistent lighting state')
assert.ok(['zhejiang-phoenix','hubei-golden-crane','jiangsu-arts-film'].every(id => achievementAwards.some(award => award.id === id)) && ['戛纳国际电影节金棕榈奖','威尼斯国际电影节金狮奖','柏林国际电影节金熊奖','平潭IM两岸青年影展'].every(name => achievementAwards.some(award => award.name === name)), 'external achievement catalogue must include international, Pingtan and provincial awards');
assert.ok(html.includes('entries.forEach(makeTrophy)') && html.includes('list.push(entry)') && html.includes('Array.isArray(raw)') && html.includes('button.dataset.awardRecord=String(index)') && !html.includes("'<small>'+award.level"), 'achievement awards must retain multiple wins per trophy and avoid level labels');
assert.ok(html.includes("phoenix:'<path") && html.includes("crane:'<path") && html.includes("jiangsu:'<path"), 'each newly added provincial award must have its own trophy motif')
assert.ok(html.includes('ACHIEVEMENT_RECORDS_CACHE_USER') && html.includes('owner!==achievementStorageOwner()'), 'achievement cache and cloud responses must be isolated across account switches');
assert.ok(html.includes('CLASSIC_SCENES') && html.includes('Math.floor(Math.random()*CLASSIC_SCENES.length)') && html.includes('var tasks=[{node:heading,text:scene.heading}]') && html.includes('scene.excerpt.split(/\\n\\s*\\n/)'), 'desktop login must randomly type the saved screenplay heading and every excerpt paragraph');
assert.ok(html.includes('LOGIN_PAPER_REVEAL_MS=1000') && html.includes('LOGIN_POSTER_REVEAL_MS=5600') && html.includes('LOGIN_TYPE_SPEED_FACTOR=4/3') && html.includes('paperReady=true;revealPoster();typeNext()') && !html.includes('LOGIN_POSTER_TYPE_BUFFER_MS') && !html.includes('LOGIN_PAPER_SETTLE_MS'), 'poster development and screenplay typing must start together immediately after the paper reveal, without a poster-dependent delay');
assert.ok(css.includes('background:linear-gradient(132deg,#c9c2b5 0%,#d0c9bc 44%,#c4bcad 100%)') && css.includes('animation:loginPaperReveal 1s cubic-bezier(.22,1,.36,1) both') && css.includes('@keyframes loginPaperReveal{0%{opacity:0;transform:scale(1.016);filter:blur(4px) brightness(.88)}100%{opacity:1;transform:scale(1);filter:blur(0) brightness(1)}}') && css.includes('animation:loginPosterReveal 5600ms linear both') && css.includes('@keyframes loginPosterReveal{0%{opacity:0}100%{opacity:.42}}') && !css.includes('@keyframes loginPosterReveal{0%{opacity:0;filter:') && !css.includes('login-scene-panel::before') && !css.includes('login-scene-panel::after') && !css.includes('radial-gradient(ellipse at 12% 18%') && !css.includes('repeating-linear-gradient(89deg') && css.includes('width:3.5px') && css.includes('background:#6A2634') && css.includes('animation:loginCaret 1.5s steps(1,end) infinite') && !css.includes('linear-gradient(90deg,#76202b') && css.includes('#s-auth .login-screenplay-heading{color:#171611;font-weight:700}'), 'login paper must develop through a one-second soft-focus reveal with muted aged-paper color, while the poster fades continuously as one with the paper and the deep wine-red caret stays solid and slow');
const classicSceneBlock = html.slice(html.indexOf('var CLASSIC_SCENES=['), html.indexOf('var LOGIN_SCENE_TIMER=null;'));
assert.equal((classicSceneBlock.match(/"heading":/g)||[]).length, 0, 'login screenplay samples must not be duplicated in the HTML source');
assert.ok(screenplayLibrary.scenes.length >= 20, 'the unified screenplay library must retain at least twenty complete scene samples');
assert.ok(new Set(screenplayLibrary.scenes.map(scene => scene.title)).size >= 13, 'the unified screenplay library must retain at least thirteen films');
assert.ok(!screenplayLibrary.scenes.some(scene => scene.title === '《卧虎藏龙》'), 'the unified screenplay library must exclude 《卧虎藏龙》');
assert.ok(['《小城之春》','《霸王别姬》','《悲情城市》','《牯岭街少年杀人事件》','《阳光灿烂的日子》'].every(title => screenplayLibrary.scenes.some(scene => scene.title === title)), 'all five retained legacy films must be migrated into the unified JSON library');
assert.ok(screenplayLibrary.scenes.filter(scene => scene.writer).length >= 15, 'all credited screenplay excerpts must retain their attribution');
assert.ok(css.includes('.login-brand-copy{') && html.includes('继续您的创作') && html.includes('开始您的创作') && !html.includes('登录请输入注册时的密码。') && !html.includes('忘记密码'), 'login showcase copy must retain the requested labels without a forgotten-password control');
assert.ok(!html.includes('场景改写'), 'login must not label original screenplay scenes as rewritten scenes');
assert.ok(html.includes('selected.rows=wbDefaultRows(template);wbPersisted.production=true;renderProduction();wbSave("production")'), 'clearing a production worksheet must immediately persist the empty-but-retained sheet')
assert.ok(html.includes('label:"工作区数据"') && html.includes('成就专区的云端记录'), 'workbench summary must include production, pitch and achievement data')
assert.ok(['online','users','projects','materials','revisions','workbench','snapshots','database'].every(key => html.includes('key:"' + key + '"')), 'all eight administrator metric cards must open read-only details')
assert.ok(html.includes('function openAdminMetricDetail(section)') && html.includes('只读数据明细') && html.includes('A().admin.details(section)'), 'administrator metric details must be view-only and loaded from the protected API')
assert.ok(worker.includes("app.get('/api/admin/metrics/:section'") && worker.includes("section==='database'") && worker.includes("section==='snapshots'"), 'administrator detail API must expose all eight read-only metric sections')
assert.ok(html.includes('admin-user-search') && html.includes('root.querySelectorAll(".admin-user")'), 'admin account and quota management must provide live client-side search');
assert.ok(worker.includes('estimatedMaxUsers') && worker.includes('estimatedRemainingUsers') && worker.includes('registrationUsePercent') && worker.includes('account_data_bytes'), 'admin metrics must expose storage-based registration capacity and remaining estimated users');
assert.ok(html.includes('registrationRemaining') && html.includes('storageUse') && html.includes('REGISTRATION CAPACITY'), 'admin dashboard must visualize registration and cloud storage capacity');
assert.ok(!html.includes('coverageNote') && !html.includes('recordCount||f.filmRecordCount') && !html.includes('archiveEditionCount||0') && !html.includes('显示 "+filtered.length'), 'festival catalogue must not expose archive coverage statements or aggregate record counts');
assert.ok(html.includes('sb-cell') && html.includes('data-label') && css.includes('.production-workspace .wb-data-table td::before'), 'mobile storyboard and production editors must expose field labels in their card layouts');
assert.ok(html.includes('离开前，请确认您的内容已完成同步，并按需导出备份。') && html.includes('退出不会自动导出文件'), 'logout must gently remind users to sync and export before leaving');
assert.ok(html.includes('暂时还没有历史版本。保存正文后，就可以在这里下载查看。') && html.includes('!ST.docs.some(function(doc){return Number(doc.status)>0})'), 'empty unsaved projects must show an empty history state without requesting versions');
assert.ok(html.includes('function showQuotaNotice()') && html.includes('function quotaCanInvite()') && worker.includes('projectCreationQuotaResponse(c)') && html.includes('if(quotaIsFull()){showQuotaNotice();return}'), 'all new creative content must be blocked at quota and the notice must distinguish invitation eligibility');
assert.ok(css.includes('grid-template-columns:64px 132px minmax(130px,1fr) 100px 90px 150px') && css.includes('.sb-cell-5 select{width:100%'), 'scene interior/exterior and frame-rate selects must have full-size fields');
assert.ok(css.includes('#sb-layout-mode{width:100%;min-width:0;padding:8px 34px 8px 12px;font-size:var(--font-size-base);line-height:1.4;white-space:nowrap}'), 'storyboard version selector text must fit without clipping');
assert.ok(css.includes('.registration-consent-label span{font-size:var(--font-size-xs);white-space:nowrap;letter-spacing:-.35px}'), 'mobile registration consent must remain on one compact line');
assert.ok(css.includes(".pitch-material-nav") && css.includes(".pitch-layout") && css.includes(".pitch-material-grid{display:flex;flex-direction:column;") && css.includes(".pitch-material-card textarea{width:100%"), "pitch materials must use a navigable two-column workspace with full-width editable fields");

const externalProductionConfig = JSON.parse(await readFile(new URL('../public/data/production-templates.json', import.meta.url), 'utf8'))
const externalPitchConfig = JSON.parse(await readFile(new URL('../public/data/pitch-config.json', import.meta.url), 'utf8'))
assert.equal(externalProductionConfig.schemaVersion, 1, 'production template data must declare its schema version')
assert.ok(Object.keys(externalProductionConfig.projectTemplates).includes('其他项目'), 'production template data must retain the fallback project category')
assert.ok(externalProductionConfig.commonTemplates.length >= 32, 'all current common production templates must be externalized')
assert.ok(Object.keys(externalProductionConfig.projectTemplates).length >= 15, 'all production project categories must be externalized')
assert.ok(Object.values(externalProductionConfig.projectTemplates).every(items => Array.isArray(items)), 'each project category must expose a template list')
assert.equal(externalPitchConfig.schemaVersion, 1, 'pitch configuration must declare its schema version')
assert.ok(externalPitchConfig.tracks.length >= 16, 'all current pitch tracks must be externalized')
assert.ok(externalPitchConfig.fields.length >= 44, 'all current pitch material fields must be externalized')
assert.ok(Object.keys(externalPitchConfig.organizations).length >= 6, 'all current pitch organizations must be externalized')
assert.ok(!html.includes('var WB_PRODUCTION_TEMPLATES={') && !html.includes('var WB_COMMON_TEMPLATES=[') && !html.includes('var PITCH_TRACKS=[') && !html.includes('var PITCH_FIELDS=[') && !html.includes('var PITCH_ORGS={'), 'large production and pitch data literals must not remain embedded in the HTML')
assert.ok(html.includes('function wbLoadConfig(name,forceReload)') && html.includes('/data/production-templates.json') && html.includes('/data/pitch-config.json'), 'workbench data must load from dedicated static JSON files')
assert.ok(html.includes('function configLoad(key,path,validate,options)') && html.includes('configLoad.pending[key]') && html.includes('configLoad.cache[key]') && html.includes('cache:"no-store"'), 'workbench data loading must deduplicate requests, cache validated success and retry without stale cache')
assert.ok(html.includes('function wbRenderLoadError(root,message,retry)') && html.includes('buttonText:"重新加载"') && html.includes('setAttribute("role","alert")'), 'workbench data failures must provide a safe visible retry action')
assert.ok(html.indexOf('await wbLoadConfig("production")') < html.indexOf('await wbLoad("production")') && html.indexOf('await wbLoadConfig("pitch")') < html.indexOf('await wbLoad("pitch")'), 'workbench configuration must load before cloud payloads that depend on it')
