import { readFile, writeFile } from "node:fs/promises";
import { splitFestivalArchive } from "./split-festival-archive.mjs";

const FILE = new URL("../data/film-festivals.json", import.meta.url);
const data = JSON.parse(await readFile(FILE, "utf8"));
const now = new Date();
const stamp = now.toISOString();
const keywords = /award|awards|winner|winners|prize|prizes|palme|golden bear|golden lion|获奖|获奖名单|奖项|jury|评审团/i;

function decode(value = "") {
  return value.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/g, "'");
}
function hostMatches(host, base) {
  return host === base || host.endsWith("." + base);
}
function rootHost(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
}
function extractItems(xml) {
  const items = [];
  for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
    const body = match[1];
    const title = decode((body.match(/<title>([\s\S]*?)<\/title>/i) || [,""])[1].replace(/^<!\[CDATA\[|\]\]>$/g, "").trim());
    const link = decode((body.match(/<link>([\s\S]*?)<\/link>/i) || [,""])[1].trim());
    const description = decode((body.match(/<description>([\s\S]*?)<\/description>/i) || [,""])[1].replace(/^<!\[CDATA\[|\]\]>$/g, "").trim());
    const pubDate = decode((body.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [,""])[1].trim());
    if (title && link) items.push({ title, link, description, pubDate });
  }
  return items;
}
async function discoverOnce(festival) {
  const officialHosts = [rootHost(festival.officialUrl), rootHost(festival.archiveUrl)].filter(Boolean);
  if (!officialHosts.length) return { checked: true, candidates: [] };
  const query = encodeURIComponent('"' + festival.name + '" ' + now.getUTCFullYear() + ' film festival awards winners results');
  const url = "https://news.google.com/rss/search?q=" + query + "&hl=en-US&gl=US&ceid=US:en";
  const response = await fetch(url, { headers: { "user-agent": "ScreenwriterPresenceArchiveBot/1.0" }, signal: AbortSignal.timeout(18000) });
  if (!response.ok) throw new Error("RSS " + response.status);
  const items = extractItems(await response.text());
  const candidates = [];
  for (const item of items.slice(0, 8)) {
    if (!keywords.test(item.title + " " + item.description)) continue;
    try {
      const page = await fetch(item.link, { redirect: "follow", headers: { "user-agent": "ScreenwriterPresenceArchiveBot/1.0" }, signal: AbortSignal.timeout(18000) });
      const finalUrl = page.url;
      const finalHost = rootHost(finalUrl);
      if (!page.ok || !officialHosts.some(base => hostMatches(finalHost, base))) continue;
      candidates.push({
        festivalId: festival.id,
        festivalName: festival.name,
        title: item.title,
        sourceUrl: finalUrl,
        publishedAt: item.pubDate || "",
        discoveredAt: stamp,
        status: "待核验",
        note: "已发现官方域名页面；尚未自动提取并核验评委名单、年度主题及完整获奖影片，不直接写入正式获奖表。"
      });
    } catch { /* one broken candidate must not stop the weekly scan */ }
  }
  return { checked: true, candidates };
}
async function discover(festival) {
  let lastError;
  for (let attempt = 0; attempt < 3; attempt++) {
    try { return await discoverOnce(festival); }
    catch (error) {
      lastError = error;
      if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)));
    }
  }
  throw lastError;
}

const results = [];
for (let i = 0; i < data.festivals.length; i += 6) {
  const batch = await Promise.allSettled(data.festivals.slice(i, i + 6).map(discover));
  results.push(...batch);
  if (i + 6 < data.festivals.length) await new Promise(resolve => setTimeout(resolve, 400));
}
const successful = results.filter(x => x.status === "fulfilled").length;
if (successful < Math.ceil(data.festivals.length * 0.5)) {
  throw new Error("Official festival discovery feeds unavailable for more than half of the catalogue; existing archive preserved.");
}
const found = results.flatMap(x => x.status === "fulfilled" ? x.value.candidates : []);
const old = Array.isArray(data.pendingUpdates) ? data.pendingUpdates : [];
const byUrl = new Map(old.filter(item => item.sourceUrl).map(item => [item.sourceUrl, item]));
let newlyFound = 0;
for (const item of found) {
  if (item.sourceUrl && !byUrl.has(item.sourceUrl)) {
    byUrl.set(item.sourceUrl, item);
    newlyFound++;
  }
}
data.pendingUpdates = [...byUrl.values()].sort((a, b) => String(b.discoveredAt).localeCompare(String(a.discoveredAt))).slice(0, 300);
data.checkedAt = stamp;
data.discoverySummary = {
  checkedAt: stamp,
  festivalsChecked: successful,
  festivalsTotal: data.festivals.length,
  failedFeeds: data.festivals.length - successful,
  newOfficialCandidates: newlyFound,
  candidateResults: found.length,
  policy: "Official-host candidates only; award data is not published until film-level facts and edition metadata are verified."
};
await writeFile(FILE, JSON.stringify(data, null, 2) + "\n", "utf8");
const splitSummary = await splitFestivalArchive(data);
console.log(JSON.stringify({ ...data.discoverySummary, ...splitSummary }, null, 2));
