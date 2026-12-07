import { readFile, writeFile, mkdir, readdir, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceFile = resolve(root, "data/film-festivals.json");
const publicData = resolve(root, "public/data");
const detailDirectory = resolve(publicData, "film-festivals");

function publicFestivalRecord(value) {
  if (Array.isArray(value)) return value.map(publicFestivalRecord);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !["sourceUrl","officialSourceUrl","officialAudienceSourceUrl","officialArchiveUrl","officialSource","archiveUrl","source","sources","sourceLabel","sourceName","sourceType","sourceList","sourceDescription","sourceNote"].includes(key)).map(([key, child]) => [key, publicFestivalRecord(child)]));
}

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
      values.push(
        film.title, film.originalTitle, ...(film.awards || []), film.country,
        film.director, film.directorEn, film.directorZh,
        film.writer, film.writerEn, film.writerZh,
        film.synopsis, film.synopsisZh, ...(film.awardRecipients || []),
      );
    }
    for (const record of edition.nominations || []) {
      values.push(typeof record === "string" ? record : record.title, typeof record === "string" ? "" : record.unit);
    }
    for (const record of edition.selections || []) {
      values.push(typeof record === "string" ? record : record.title, typeof record === "string" ? "" : record.unit);
    }
    for (const work of edition.works || []) values.push(work.title, work.category, work.author, work.publisher, work.summary);
    for (const award of edition.otherAwards || []) {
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
      
      latestVerifiedAwardYear: festival.latestVerifiedAwardYear ?? null,
      latestEdition: festival.latestEdition ? publicFestivalRecord(festival.latestEdition) : null,
      sortOrder: festival.sortOrder,
      searchTerms: searchTerms(festival),
    };
  });
  const index = {
    version: 2,
    checkedAt: data.checkedAt || new Date().toISOString(),
    taxonomy: data.taxonomy || {},
    festivals: summaries,
  };
  await writeFile(resolve(publicData, "film-festivals-index.json"), JSON.stringify(index, null, 2) + "\n", "utf8");
  for (const festival of data.festivals) {
    const detail = publicFestivalRecord(festival);
    delete detail.archiveStatus;
    delete detail.coverageNote;
    await writeFile(resolve(detailDirectory, festival.id + ".json"), JSON.stringify(detail, null, 2) + "\n", "utf8");
  }
  const valid = new Set(data.festivals.map(f => f.id + ".json"));
  for (const name of await readdir(detailDirectory)) {
    if (name.endsWith(".json") && !valid.has(name)) await rm(resolve(detailDirectory, name), { force: true });
  }
  return { generated: true, indexBytes: Buffer.byteLength(JSON.stringify(index)) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const data = JSON.parse(await readFile(sourceFile, "utf8"));
  const result = await splitFestivalArchive(data);
  console.log(JSON.stringify(result, null, 2));
}
