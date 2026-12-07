import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";
const root = new URL("../", import.meta.url);
const [ui, css, worker, templateRegistrySource, festivals, festivalIndex, festivalDetailNames, library, weekly] = await Promise.all([
  readFile(new URL("screenwriter-ui.html", root), "utf8"),
  readFile(new URL("public/css/app.css", root), "utf8"),
  readFile(new URL("worker/index.ts", root), "utf8"),
  readFile(new URL("shared/project-material-templates.ts", root), "utf8"),
  readFile(new URL("data/film-festivals.json", root), "utf8").then(JSON.parse),
  readFile(new URL("public/data/film-festivals-index.json", root), "utf8").then(JSON.parse),
  readdir(new URL("public/data/film-festivals/", root)),
  readFile(new URL("public/data/screenwriting-library.json", root), "utf8").then(JSON.parse),
  readFile(new URL("scripts/festival-archive-weekly.mjs", root), "utf8"),
]);
function hasPublicSourceFields(value) {
  if (Array.isArray(value)) return value.some(hasPublicSourceFields)
  if (!value || typeof value !== "object") return false
  return Object.entries(value).some(([key, child]) => ["sourceUrl","officialSourceUrl","officialAudienceSourceUrl","officialArchiveUrl","officialSource","archiveUrl","source","sources","sourceLabel","sourceName","sourceType","sourceList","sourceDescription","sourceNote"].includes(key) || hasPublicSourceFields(child))
}
const expectedTypes = ["电影","电视剧","网络剧","网络微短剧","纪录片","短片","动画","综艺","Vlog","广告短片","话剧","戏曲剧本","音乐剧","广播剧"];
const templateRegistryMatch = templateRegistrySource.match(/export const PROJECT_MATERIAL_TEMPLATES = ([\s\S]+) as const/)
assert.ok(templateRegistryMatch, "canonical project material template registry exists")
const projectTemplates = JSON.parse(templateRegistryMatch[1]).projectTypes
const createStart = ui.indexOf("function newP()");
const createEnd = ui.indexOf("/* ---------- 编辑器", createStart);
assert.ok(createStart >= 0 && createEnd > createStart, "new project selector exists");
const createMarkup = ui.slice(createStart, createEnd);
const optionStart = createMarkup.indexOf('<div class="opt" id="ot">');
assert.ok(optionStart >= 0, "new project type options exist");
const optionEnd = createMarkup.indexOf("</div>", optionStart);
const optionBlock = createMarkup.slice(optionStart, optionEnd);
const actualTypes = optionBlock.split("<button").slice(1).map(part => part.slice(part.indexOf(">") + 1, part.indexOf("</button>")));
assert.deepEqual(actualTypes, expectedTypes, "new project selector has exactly the 14 intended types");
const unitKeys = expectedTypes.map(type => {
  const match = ui.match(new RegExp('"' + type + '"\\s*:\\s*\\{unitKey:"([^"]+)"'));
  assert.ok(match, "type-specific body unit exists for " + type);
  return match[1];
});
assert.equal(new Set(unitKeys).size, expectedTypes.length, "each project type has its own body-unit identity");
assert.ok(Object.keys(projectTemplates).length >= 15, "canonical registry retains all current creative project types plus the dedicated storyboard workspace");
for (const type of expectedTypes) {
  assert.ok(Array.isArray(projectTemplates[type]) && projectTemplates[type].length > 0, "canonical material template exists for " + type);
}
const rendererStart = ui.indexOf("var KIND={");
assert.ok(rendererStart >= 0, "one canonical material renderer registry exists");
const rendererSource = ui.slice(rendererStart);
const rendererKeys = new Set([...rendererSource.matchAll(/(?:\{|,)\s*([A-Za-z][A-Za-z0-9]*):function/g)].map(match => match[1]));
for (const [type, templates] of Object.entries(projectTemplates)) {
  assert.ok(Array.isArray(templates) && templates.length > 0, "project type has a non-empty material sequence: " + type);
  const names = templates.map(template => template.name);
  assert.equal(new Set(names).size, names.length, "material titles must be unique within " + type);
  assert.ok(templates.every(template => template.name && template.hint && template.renderer), "every material needs a title, hint and renderer: " + type);
}
const requiredRenderers = [...new Set(Object.values(projectTemplates).flat().map(template => template.renderer))];
const missingRenderers = requiredRenderers.filter(renderer => !rendererKeys.has(renderer));
assert.deepEqual(missingRenderers, [], "every canonical material renderer must resolve to a front-end editor: " + missingRenderers.join(", "));
assert.ok(worker.includes("PROJECT_MATERIAL_TEMPLATES.projectTypes"), "Worker must consume the same canonical project material registry");
assert.ok(festivals.festivals.length >= 65, "festival catalogue retains at least its current 65 curated entries");
assert.equal(festivalIndex.version, 2, "public festival directory uses the split-index schema");
assert.equal(festivalIndex.festivals.length, festivals.festivals.length, "public festival index must match the source catalogue");
assert.ok(!hasPublicSourceFields(festivalIndex), "public festival index exposes only one official website destination per festival");
assert.ok(festivalIndex.festivals.every(f => !Object.hasOwn(f, "awards") && f.searchTerms && f.id), "directory index contains search summaries, not full award details")
assert.ok(festivalIndex.festivals.every(f => !["archiveEditionCount","filmRecordCount","workRecordCount","recordCount"].some(key => Object.hasOwn(f,key))), "public festival index must not expose aggregate record counts");
assert.equal(festivalDetailNames.filter(name => name.endsWith(".json")).length, festivalIndex.festivals.length, "every indexed festival must have one on-demand detail file");
for (const summary of festivalIndex.festivals) {
  const detail = JSON.parse(await readFile(new URL("public/data/film-festivals/" + summary.id + ".json", root), "utf8"));
  assert.equal(detail.id, summary.id, "detail file ID matches index for " + summary.id);
  assert.ok(!hasPublicSourceFields(detail), "public festival detail must not expose redundant source links for " + summary.id);
  assert.ok(summary.searchTerms.includes(summary.name), "search index includes festival name for " + summary.id);
}

const searchableFilm = festivals.festivals.flatMap(festival =>
  (festival.awards || []).flatMap(edition => (edition.films || []).map(film => ({ festivalId: festival.id, film })))
).find(({ film }) => film.originalTitle && film.directorEn && film.writerEn && film.synopsis);
assert.ok(searchableFilm, "source archive contains a film with original title, English credits, and synopsis");
const searchableFestival = festivalIndex.festivals.find(festival => festival.id === searchableFilm.festivalId);
for (const value of [searchableFilm.film.originalTitle, searchableFilm.film.directorEn, searchableFilm.film.writerEn, searchableFilm.film.synopsis]) {
  assert.ok(searchableFestival.searchTerms.includes(value), "festival search index includes original titles, international credits, and synopses");
}
const searchableNomination = festivals.festivals.flatMap(festival =>
  (festival.awards || []).map(edition => ({ festivalId: festival.id, records: edition.nominations || [] }))
).find(({ records }) => records.some(record => record && typeof record === "object" && record.title && record.unit));
assert.ok(searchableNomination, "source archive contains a nomination with a title and unit");
const nominationSummary = festivalIndex.festivals.find(festival => festival.id === searchableNomination.festivalId);
const nomination = searchableNomination.records.find(record => record && typeof record === "object" && record.title && record.unit);
assert.ok(nominationSummary.searchTerms.includes(nomination.title) && nominationSummary.searchTerms.includes(nomination.unit), "festival search index includes nomination titles and units");

assert.ok(festivals.festivals.every(f => f.id && f.name && f.officialUrl), "each catalogue entry must retain its official destination")
assert.ok(library.books.length >= 30, "screenwriting library must contain exactly 30 curated books");
assert.ok(library.books.filter(book => book.group === "中国").length >= 10, "screenwriting library must retain at least ten China titles");
assert.ok(library.books.filter(book => book.group === "世界").length >= 20, "screenwriting library must retain at least twenty world titles");
assert.ok(library.books.every(book => book.title && book.author && book.coreConcept && book.method && book.use && book.caution && book.sourceUrl.startsWith("https://")), "every book must include practical descriptions, reading boundaries, and a source");
assert.ok(library.books.some(book => book.originalTitle === "Save the Cat! The Last Book on Screenwriting You'll Ever Need"), "Save the Cat! original guide must be included");
assert.ok(library.books.filter(book => book.group === "中国").every(book => book.group === "中国") && library.books.filter(book => book.group === "世界").every(book => book.group === "世界"), "book group metadata must be explicit");
assert.equal(new Set(library.books.map(book => book.title + "|" + book.author)).size, library.books.length, "book title/author pairs must be unique");
assert.ok(library.writers.length >= 50, "screenwriting library must contain 50 curated writer profiles");
assert.equal(new Set(library.writers.map(writer => writer.name)).size, library.writers.length, "writer names must be unique");
assert.ok(library.writers.every(writer => writer.name && writer.country && writer.group && writer.introduction && writer.representativeWorks && writer.method && Array.isArray(writer.timeline) && writer.timeline.length > 0 && writer.timeline.every(item => item.year && item.work && item.note)), "every writer profile must include biographical, craft and timeline fields without repeated profile disclaimers");
assert.ok(Array.isArray(library.sources) && library.sources.length > 0 && library.sources.every(source => source.title && /^https:\/\//.test(source.url)), "library source index must contain titled HTTPS references");

assert.ok(library.modules.length >= 2, "library retains its current active practical resource modules and can be expanded");
assert.equal(library.modules.some(module => ["scriptTexts","narrativeTools"].includes(module.id)), false, "retired script archive and narrative analysis modules must be removed");
assert.equal(library.modules.some(module => module.id === "processArchives"), false, "process archives must not remain as a separate library module");
assert.equal(library.modules.find(module => module.id === "formatTools").name, "剧本格式示范", "format tools are presented as screenplay format examples");
assert.ok(!library.modules.some(module => module.id === "industryLinks"), "industry-link module is removed");
assert.ok(library.modules.every(module => module.items.length && module.items.every(item => item.sample && (!item.resources || Array.isArray(item.resources))) && module.items.some(item => item.resources?.length)), "every practical module entry contains usable samples and source links attached to relevant resource cards");
assert.ok(library.modules.find(module => module.id === "formatTools").items.every(item => item.sample) && library.modules.find(module => module.id === "formatTools").items.some(item => item.resources?.length), "format resources provide concrete source excerpts and links inside the relevant format cards");
assert.ok(library.policyDocs.length >= 10, "screenwriting library must contain 10 policy documents");
assert.equal(new Set(library.policyDocs.map(policy => policy.title)).size, library.policyDocs.length, "policy document titles must be unique");
assert.ok(library.policyDocs.every(policy => policy.category && policy.title && policy.issuer && policy.date && policy.summary && policy.keyPoints?.length && /^https:\/\//.test(policy.sourceUrl) && policy.sourceLabel), "every policy document must include issuer, key points and an official source");

assert.ok(festivals.festivals.every(f => !Object.hasOwn(f,"archiveStatus")), "source archive must not expose internal archive status labels")
assert.ok(festivalIndex.festivals.every(f => !Object.hasOwn(f,"archiveStatus")), "public index must not expose internal archive status labels")
assert.equal(Object.hasOwn(festivalIndex,"coverageNote"), false, "public index must not expose coverage notes")
assert.equal(Object.hasOwn(festivalIndex,"pendingUpdatesCount"), false, "public index must not expose pending queue counts")
assert.ok(festivals.festivals.every(f => Number.isInteger(f.latestVerifiedAwardYear) || f.latestVerifiedAwardYear === null), "latest verified award year must be explicit")
const award2026Count = festivals.festivals.filter(f => (f.awards || []).some(e => e.year === 2026)).length
assert.ok(award2026Count >= 40, "2026 official award layers must cover at least forty festivals")
const allAwardFilmCount = festivals.festivals.reduce((n, f) => n + (f.awards || []).reduce((m, e) => m + (e.films || []).length, 0), 0)
const allAwardWorkCount = festivals.festivals.reduce((n, f) => n + (f.awards || []).reduce((m, e) => m + (e.works || []).length, 0), 0)
assert.ok(allAwardWorkCount >= 43, "literary award archive must include the 35th Lu Xun and 5th Mao Dun award lists plus verified Five-One works")
assert.equal(festivals.festivals.find(f => f.id === "luxun")?.awards.find(e => e.year === 2026)?.works.length, 35, "9th Lu Xun Literature Prize must include 35 verified award works")
assert.equal(festivals.festivals.find(f => f.id === "maodun")?.awards.find(e => e.year === 2023)?.works.length, 5, "11th Mao Dun Literature Prize must include five official winning novels")
assert.equal(festivals.festivals.find(f => f.id === "five-one-project")?.awards.find(e => e.year === 2026)?.works.length, 3, "17th Five-One Project must include its verified network-literature works")
assert.ok(allAwardFilmCount >= 450, "festival archive must contain at least 450 film-award records")
for (const festival of festivals.festivals) {
  for (const edition of festival.awards || []) {
    assert.ok(edition.edition && edition.sourceUrl && edition.jury && edition.theme, "edition metadata and source exist for " + festival.id + " " + edition.year)
    assert.equal(new Set((edition.films || []).map(f => f.title)).size, (edition.films || []).length, "film titles are deduplicated in " + festival.id + " " + edition.year)
    assert.ok((edition.films || []).every(f => f.title && f.awards?.length && f.country && f.director && f.writer && f.synopsis && (!f.sourceUrl || /^https:\/\//.test(f.sourceUrl))), "film award record has complete explicit fields and source for " + festival.id + " " + edition.year)
  }
}
assert.equal(Object.hasOwn(festivals, "coverageNote"), false, "festival archive must not publish aggregate coverage notes or counts")
assert.ok(festivals.festivals.some(f => f.id === "sxsw" && f.awards.some(e => e.year === 2026 && e.officialAudienceSourceUrl)), "SXSW 2026 archive must retain separate jury and audience award sources")
assert.ok(festivals.festivals.some(f => f.id === "hkiff" && f.awards.some(e => e.year === 2026 && e.officialSourceUrl && e.officialArchiveUrl)), "HKIFF50 archive must retain official award video and programme booklet")
assert.ok(festivals.festivals.some(f => f.id === "cairo" && f.awards.some(e => e.year === 2026 && e.officialArchiveUrl)), "Cairo 47th archive must distinguish official programme archive and award-list reporting")
assert.equal(new Set(festivals.festivals.map(f => f.id)).size, festivals.festivals.length, "festival IDs are unique");
assert.equal(festivals.festivals.filter(f => f.tier === "FIAPF A类（2026新体系）").length, 17, "17 FIAPF A-list festivals are marked");
assert.ok(festivals.festivals.every(f => f.section && Number.isInteger(f.sortOrder)), "all catalogue entries have a normalized section and explicit rank");
assert.deepEqual(festivals.festivals.filter(f => f.region === "北美").slice().sort((a,b) => a.sortOrder-b.sortOrder).slice(0,1).map(f => f.id), ["oscars"], "Oscars must lead the North America section");
assert.ok(festivals.taxonomy?.sections?.some(x => x.id === "影视综合奖项") && festivals.taxonomy.sections.some(x => x.id === "电影奖项"), "normalized taxonomy includes film and cross-media awards");
const goldenPanda = festivals.festivals.find(f => f.id === "golden-panda");
assert.ok(goldenPanda && goldenPanda.region === "中国" && goldenPanda.section === "影视综合奖项" && goldenPanda.latestEdition?.year === 2025 && goldenPanda.latestEdition?.sourceUrl, "Golden Panda is classified as a cross-media award with sourced 2025 edition data");
const fantasticFest = festivals.festivals.find(f => f.id === "fantastic-fest");
const fantasticEdition = fantasticFest && fantasticFest.awards.find(e => e.year === 2026);
assert.ok(fantasticFest && fantasticFest.latestVerifiedAwardYear === 2026 && fantasticFest.officialUrl, "Fantastic Fest 2026 must retain its latest verified year and official destination");
assert.ok(fantasticEdition && fantasticEdition.films.length === 16 && fantasticEdition.otherAwards.length === 2 && fantasticEdition.sourceUrl, "Fantastic Fest 2026 must retain the verified feature, shorts and pitch-project awards with provenance");
const toronto = festivals.festivals.find(f => f.id === "toronto");
const toronto2026 = toronto && toronto.awards.find(e => e.year === 2026);
assert.ok(toronto && toronto.latestVerifiedAwardYear === 2026 && toronto.officialUrl, "TIFF 2026 must retain its latest verified year and official destination");
assert.ok(toronto2026 && toronto2026.films.length === 5 && toronto2026.officialSourceUrl && toronto2026.sourceUrl, "TIFF 2026 major award results retain official and cross-check sources");
const iffi = festivals.festivals.find(f => f.id === "iffi");
assert.ok(iffi && iffi.awards.some(e => e.year === 2026), "57th IFFI 2026 official awards archive exists");
assert.ok(iffi.awards.find(e => e.year === 2026).otherAwards?.some(a => a.title === "Made in India: A Titan Story"), "IFFI OTT award is stored separately from feature-film records");
const oscar = festivals.festivals.find(f => f.id === "oscars");
assert.ok(oscar && oscar.awards.some(e => e.year === 2026), "98th Oscars archive entry exists");
const oscarEdition = oscar.awards.find(e => e.year === 2026);
assert.equal(new Set(oscarEdition.films.map(f => f.title)).size, oscarEdition.films.length, "films are deduplicated within the Oscars edition");
assert.ok(oscarEdition.films.every(f => f.awards && f.awards.length), "every Oscars film has grouped awards");
assert.ok(library.books.length >= 30, "thirty curated screenwriting books exist");
assert.ok(library.writers.length >= 50, "fifty screenwriters exist");
for (const group of ["华语编剧","亚洲","美国","欧洲"]) {
  const expected = group === "华语编剧" ? 20 : 10;
  assert.ok(library.writers.filter(w => w.group === group).length >= expected, "at least " + expected + " writers in " + group);
}
assert.ok(library.writers.every(w => w.timeline.length >= 2 && w.method && w.representativeWorks), "writer profiles include method and timeline");
assert.ok(library.books.every(b => b.coreConcept && b.method && b.use && b.caution && b.sourceUrl), "book profiles include concept, method, use, limits and source");
assert.ok(library.writers.every(w => w.introduction && w.method && w.timeline.length >= 2 && w.representativeWorks), "writer profiles include introduction, method, works and timeline");
assert.ok(library.writers.some(w => w.name === "赵冬苓") && library.writers.some(w => w.name === "海岩"), "Chinese writer list includes Zhao Dongling and Hai Yan");
assert.ok(library.policyDocs.length >= 10, "ten official policy and filing resources exist");
assert.ok(library.policyDocs.every(d => d.title && d.issuer && d.date && d.summary && d.keyPoints?.length && d.sourceUrl), "policy resources include source, summary and key points");
assert.ok(library.policyDocs.some(d => d.title.includes("十四五") && d.issuer === "国家电影局"), "official 14th Five-Year China Film Plan is indexed");
assert.ok(library.policyDocs.some(d => d.title.includes("第十五个五年规划纲要")), "national 15th Five-Year Plan is indexed");
assert.ok(library.policyDocs.some(d => d.title.includes("文化产业发展“十五五”规划")), "15th Five-Year cultural-industry plan is indexed");
assert.equal(Object.hasOwn(library,"policyStatusNote"),false,"the library must not show redundant policy-status editorial notes");
assert.ok(library.policyDocs.some(d => d.title.includes("申报用户操作手册") && d.date.includes("2025-09")), "latest filing platform manual is indexed");
const importantStart = ui.indexOf("var submissionImportant=[");
const importantEnd = ui.indexOf("function submissionIsOpen", importantStart);
assert.ok(importantStart >= 0 && importantEnd > importantStart, "featured competitions data exists");
const importantBlock = ui.slice(importantStart, importantEnd);
assert.ok((importantBlock.match(/\{category:/g) || []).length >= 10, "at least ten featured programs are displayed");
assert.ok(ui.includes('<title>编剧在场｜影视创作者的创作与项目管理平台</title>'), "browser tab title must include the product name and service description");
assert.ok(ui.includes('href="https://jszc2023.pages.dev/#hero"'), "Jinshi brand links to the requested homepage");
assert.ok(ui.includes('id="admin-nav" data-view="s-admin"'), "admin navigation entry exists");
assert.ok(ui.includes("function openAdminDashboard()"), "admin dashboard UI exists");
assert.ok(!ui.includes("function startPresenceHeartbeat()") && !ui.includes("presenceTimer") && ui.includes('label:"近10分钟登录用户"'), "admin activity must use recent login counts without recurring heartbeat polling");
assert.ok(ui.includes("festival-edition-meta") && ui.includes("festival-film-grid"), "festival detail uses responsive edition and film cards");
assert.ok(css.includes("library-policy-grid") && css.includes("library-category-block") && css.includes("library-writer-grid"), "library uses active policy, category, and writer-group layouts");

for (const id of ["cannes","berlin","venice"]) {
  const festival = festivals.festivals.find(f => f.id === id);
  const edition = festival && festival.awards.find(e => e.year === 2026);
  assert.ok(edition, "verified 2026 edition exists for " + id);
  assert.ok(edition.edition && edition.jury && edition.theme && edition.sourceUrl, "edition metadata and primary source exist for " + id);
  assert.ok(edition.films.length >= 15, "official award-winning films are recorded for " + id);
  assert.equal(new Set(edition.films.map(f => f.title)).size, edition.films.length, "films are deduplicated within " + id);
  assert.ok(edition.films.every(f => f.awards?.length && f.country && f.director && f.writer && f.synopsis && f.sourceUrl), "every 2026 award-film record has credits, synopsis and source for " + id);
}
assert.ok(weekly.includes("Math.ceil(data.festivals.length * 0.5)"), "weekly discovery aborts only when more than half of feeds fail");
assert.ok(weekly.includes("../data/film-festivals.json") && weekly.includes("splitFestivalArchive(data)"), "weekly discovery updates the private source archive and regenerates on-demand files");
assert.ok(weekly.includes('item.title + " " + item.description'), "weekly discovery checks RSS titles and descriptions");
assert.ok(weekly.includes("!byUrl.has(item.sourceUrl)"), "weekly discovery preserves existing reviewed candidates");
assert.ok(weekly.includes("candidateResults: found.length"), "weekly discovery reports candidate volume separately from new candidates");

console.log("Reference data checks passed: project formats, split festival archives, curated books, writer profiles and policy resources meet their minimum baselines.");
