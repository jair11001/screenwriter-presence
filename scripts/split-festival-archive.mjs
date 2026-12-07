import { readFile, writeFile, mkdir, readdir, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { festivalSearchTerms, publicFestivalRecord } from "./lib/festival-archive-utils.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceFile = resolve(root, "data/film-festivals.json");
const publicData = resolve(root, "public/data");
const detailDirectory = resolve(publicData, "film-festivals");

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
      searchTerms: festivalSearchTerms(festival),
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
