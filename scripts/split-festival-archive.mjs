import { readFile, writeFile, mkdir, readdir, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceFile = resolve(root, "data/film-festivals.json");
const publicData = resolve(root, "public/data");
const detailDirectory = resolve(publicData, "film-festivals");

function searchTerms(festival) {
  const values = [
    festival.id, festival.name, festival.region, festival.section,
    festival.subcategory, festival.category, festival.tier, festival.intro,
    festival.startYear, festival.latestVerifiedAwardYear,
    festival.latestEdition?.year, festival.latestEdition?.edition,
    festival.latestEdition?.note,
  ];
  for (const edition of festival.awards || []) {
    values.push(edition.year, edition.edition, edition.jury, edition.theme);
    for (const film of edition.films || []) {
      values.push(film.title, ...(film.awards || []), film.country, film.director, film.writer);
    }
    for (const work of edition.works || []) values.push(work.title, work.category, work.author, work.publisher, work.summary);\n    for (const award of edition.otherAwards || []) {
      values.push(award.title, award.award, award.director, award.creator);
    }
  }
  return [...new Set(values.filter(Boolean).map(value => String(value).trim()).filter(Boolean))].join(" ");
}

export async function splitFestivalArchive(data) {
  if (!data || !Array.isArray(data.festivals) || !data.festivals.length) {
    throw new Error("Festival source archive is empty or malformed.");
  }
  await mkdir(detailDirectory, { recursive: true });
  const summaries = data.festivals.map(festival => {
    const editions = festival.awards || [];
    return {
      id: festival.id,
      name: festival.name,
      region: festival.region,
      section: festival.section,
      subcategory: festival.subcategory || festival.category || "",
      category: festival.category || "",
      tier: festival.tier || "",
      startYear: festival.startYear || null,
      intro: festival.intro || "",
      officialUrl: festival.officialUrl,
      archiveUrl: festival.archiveUrl || festival.officialUrl,
      archiveStatus: festival.archiveStatus,
      latestVerifiedAwardYear: festival.latestVerifiedAwardYear ?? null,
      latestEdition: festival.latestEdition || null,
      sortOrder: festival.sortOrder,
      archiveEditionCount: editions.length,
      filmRecordCount: editions.reduce((sum, edition) => sum + (edition.films || []).length, 0),\n      workRecordCount: editions.reduce((sum, edition) => sum + (edition.works || []).length, 0),\n      recordCount: editions.reduce((sum, edition) => sum + (edition.films || []).length + (edition.works || []).length, 0),
      searchTerms: searchTerms(festival),
    };
  });
  const index = {
    version: 2,
    checkedAt: data.checkedAt || new Date().toISOString(),
    festivalCount: summaries.length,
    coverageNote: data.coverageNote || "",
    taxonomy: data.taxonomy || {},
    discoverySummary: data.discoverySummary || null,
    pendingUpdatesCount: Array.isArray(data.pendingUpdates) ? data.pendingUpdates.length : 0,
    festivals: summaries,
  };
  await writeFile(resolve(publicData, "film-festivals-index.json"), JSON.stringify(index, null, 2) + "\n", "utf8");
  for (const festival of data.festivals) {
    await writeFile(resolve(detailDirectory, festival.id + ".json"), JSON.stringify(festival, null, 2) + "\n", "utf8");
  }
  const valid = new Set(data.festivals.map(f => f.id + ".json"));
  for (const name of await readdir(detailDirectory)) {
    if (name.endsWith(".json") && !valid.has(name)) await rm(resolve(detailDirectory, name), { force: true });
  }
  const pending = {
    checkedAt: data.checkedAt || new Date().toISOString(),
    discoverySummary: data.discoverySummary || null,
    items: Array.isArray(data.pendingUpdates) ? data.pendingUpdates : [],
  };
  await writeFile(resolve(publicData, "film-festivals-pending.json"), JSON.stringify(pending, null, 2) + "\n", "utf8");
  return {
    festivalCount: summaries.length,
    detailFiles: data.festivals.length,
    indexBytes: Buffer.byteLength(JSON.stringify(index)),
    pendingUpdates: pending.items.length,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const data = JSON.parse(await readFile(sourceFile, "utf8"));
  const result = await splitFestivalArchive(data);
  console.log(JSON.stringify(result, null, 2));
}
