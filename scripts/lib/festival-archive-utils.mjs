const PUBLIC_SOURCE_FIELDS = new Set([
  "sourceUrl",
  "officialSourceUrl",
  "officialAudienceSourceUrl",
  "officialArchiveUrl",
  "officialSource",
  "archiveUrl",
  "source",
  "sources",
  "sourceLabel",
  "sourceName",
  "sourceType",
  "sourceList",
  "sourceDescription",
  "sourceNote",
]);

export function publicFestivalRecord(value) {
  if (Array.isArray(value)) return value.map(publicFestivalRecord);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !PUBLIC_SOURCE_FIELDS.has(key))
      .map(([key, child]) => [key, publicFestivalRecord(child)]),
  );
}

export function festivalSearchTerms(festival) {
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
