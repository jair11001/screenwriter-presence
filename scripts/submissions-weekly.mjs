import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const CATEGORIES = [
  { category: '电影', query: '电影剧本征集 OR 短片剧本征集 OR 青年电影项目创投 OR 山海计划林芝' },
  { category: '电视剧', query: '电视剧剧本征集 OR 剧美中国剧本征集 OR 科学家精神剧本征集' },
  { category: '网络剧', query: '网络剧剧本征集 OR 微短剧剧本征集 OR 剧美中国剧本征集' },
  { category: '纪录片', query: '纪录片剧本征集 OR 纪录片项目申报 OR 山海计划林芝' },
  { category: '动画', query: '动画剧本征集 OR 动画片项目申报' },
  { category: '戏剧', query: '话剧剧本征集 OR 戏曲剧本征集 OR 舞台剧剧本征集 OR 科学家精神剧本征集' }
];

const OFFICIAL_HOSTS = new Set([
  'nrta.gov.cn','chinafilm.gov.cn','cflac.org.cn','chinawriters.com.cn','cnr.cn',
  'ahwl.org.cn','bjwl.org.cn','shwl.org.cn','jswyw.com','bjd.com.cn','tidenews.com.cn',
  'gdj.ln.gov.cn','gdj.beijing.gov.cn','gdj.fujian.gov.cn','gdj.fj.gov.cn','whlyj.sh.gov.cn',
  'jsgd.jiangsu.gov.cn','gdj.gd.gov.cn','gdj.zj.gov.cn','gdj.hunan.gov.cn',
  'gdj.hubei.gov.cn','gdj.shaanxi.gov.cn','gdj.sichuan.gov.cn','gdj.hebei.gov.cn',
  'gdj.shandong.gov.cn','gdj.henan.gov.cn','gdj.anhui.gov.cn','gdj.jiangxi.gov.cn',
  'gdj.jilin.gov.cn','gdj.hainan.gov.cn','gdj.gansu.gov.cn','gdj.qinghai.gov.cn',
  'gdj.nmg.gov.cn','gdj.xizang.gov.cn','gdj.xinjiang.gov.cn','gdj.yunnan.gov.cn',
  'gdj.guizhou.gov.cn','gdj.chongqing.gov.cn','gdj.tj.gov.cn','gdj.sh.gov.cn',
  'whlyj.beijing.gov.cn','cccst.org.cn','cnsa.cn','nlc.cn','ntcc.com.cn',
  'sta.edu.cn','xiaoxiangfilm.com','hunantoday.cn','cctv.cn','cast.org.cn',
  'nwu.edu.cn','ycwb.com','bjiff.com'
]);
const CENTRAL_HOSTS = new Set([
  'nrta.gov.cn','chinafilm.gov.cn','cflac.org.cn','chinawriters.com.cn',
  'cccst.org.cn','cnsa.cn','nlc.cn','ntcc.com.cn','cctv.cn','cast.org.cn','cnr.cn'
]);
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date());
const since = Date.now() - 120 * 86400000;
const headers = {
  'Accept': 'application/rss+xml, application/xml, text/xml',
  'User-Agent': 'Mozilla/5.0 (compatible; ScreenwriterPresenceBot/1.0)'
};

function decode(value = '') {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");
}
function stripTags(value = '') { return decode(value.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim(); }
function tag(block, name) {
  const match = block.match(new RegExp('<' + name + '\\b[^>]*>([\\s\\S]*?)<\\/' + name + '>', 'i'));
  return match ? stripTags(match[1]) : '';
}
function hostAllowed(host = '') {
  const h = host.toLowerCase().replace(/^www\./, '');
  return [...OFFICIAL_HOSTS].some(domain => h === domain || h.endsWith('.' + domain));
}
function solicitationTitle(title) {
  return /(征集|征稿|征选|申报|报名|投稿|剧本征集|创投报名|项目招募)/.test(title)
    && !/(备案公示|获奖名单|入选名单|拟扶持项目公示|结果公示|名单公示|揭晓|获奖结果|颁奖)/.test(title);
}
function seriesKey(title) {
  return title.replace(/20\d{2}/g, '').replace(/第[一二三四五六七八九十百零〇\d]+届/g, '')
    .replace(/[\s·：:，,。；;！!？?（）()【】《》]/g, '').toLowerCase();
}
function extractDeadline(html) {
  const plain = stripTags(html);
  const contexts = plain.match(/(?:征集时间|投稿时间|申报时间|报名时间|截止时间|截稿时间|截止日期|申报截止|投稿截止|征集期限)[^。；;]{0,120}/g) || [];
  for (const context of contexts) {
    const dates = context.match(/20\d{2}[年./-]\d{1,2}[月./-]\d{1,2}日?/g) || [];
    if (!dates.length) continue;
    const raw = dates[dates.length - 1].replace(/[年月]/g, '-').replace(/日/g, '').replace(/\//g, '-').replace(/--+/g, '-');
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  }
  return '';
}
function parseItems(xml) {
  return [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].map(match => {
    const block = match[1];
    const source = block.match(/<source\b[^>]*url=["']([^"']+)["'][^>]*>([\s\S]*?)<\/source>/i);
    let sourceHost = '';
    try { sourceHost = new URL(source?.[1] || '').hostname.replace(/^www\./, ''); } catch {}
    return {
      title: tag(block, 'title'),
      link: tag(block, 'link'),
      publishedAt: tag(block, 'pubDate'),
      sourceName: source ? stripTags(source[2]) : '',
      sourceHost
    };
  });
}
async function fetchFeed(query) {
  const after = new Date(since).toISOString().slice(0, 10);
  const q = encodeURIComponent('(' + query + ') after:' + after);
  const url = 'https://news.google.com/rss/search?q=' + q + '&hl=zh-CN&gl=CN&ceid=CN:zh-Hans';
  let lastError;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
      if (response.ok) return parseItems(await response.text());
      lastError = new Error('Google News RSS HTTP ' + response.status);
    } catch (error) { lastError = error; }
    await new Promise(resolve => setTimeout(resolve, 700 * (attempt + 1)));
  }
  throw lastError || new Error('Google News RSS unavailable');
}
async function verifyItem(item, category) {
  if (!item.title || !item.link || !solicitationTitle(item.title) || !hostAllowed(item.sourceHost)) return null;
  const published = new Date(item.publishedAt);
  if (Number.isNaN(published.getTime()) || published.getTime() < since) return null;
  try {
    const response = await fetch(item.link, {
      redirect: 'follow',
      headers: { 'Accept': 'text/html,application/xhtml+xml', 'User-Agent': headers['User-Agent'] },
      signal: AbortSignal.timeout(9000)
    });
    if (!response.ok) return null;
    const finalUrl = new URL(response.url || item.link);
    const finalHost = finalUrl.hostname.replace(/^www\./, '');
    if (!hostAllowed(finalHost)) return null;
    const html = await response.text();
    const deadline = extractDeadline(html);
    if (!deadline || deadline < today) return null;
    const publishedAt = published.toISOString().slice(0, 10);
    return {
      category,
      title: item.title,
      url: finalUrl.toString(),
      publishedAt,
      deadline,
      statusLabel: '正在征集 · 截止 ' + deadline,
      seriesKey: seriesKey(item.title),
      sourceName: item.sourceName || finalHost,
      sourceHost: finalHost,
      sourceLevel: CENTRAL_HOSTS.has(finalHost) ? '国家级' : '省级',
      kind: /申报/.test(item.title) ? '项目申报' : /创投/.test(item.title) ? '项目创投' : '剧本征集'
    };
  } catch {
    return null;
  }
}

const groups = [];
let successfulFeeds = 0;
for (const entry of CATEGORIES) {
  try {
    const feedItems = await fetchFeed(entry.query);
    successfulFeeds++;
    const verified = [];
    for (const item of feedItems) {
      const result = await verifyItem(item, entry.category);
      if (result) verified.push(result);
    }
    const deduped = new Map();
    for (const item of verified) {
      const old = deduped.get(item.seriesKey);
      if (!old || item.publishedAt > old.publishedAt) deduped.set(item.seriesKey, item);
    }
    groups.push({ category: entry.category, items: [...deduped.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 5) });
    console.log(entry.category + ': ' + verified.length + ' verified');
  } catch (error) {
    console.log(entry.category + ': search unavailable - ' + String(error));
    groups.push({ category: entry.category, items: [] });
  }
}
if (successfulFeeds < 3) throw new Error('Fewer than three category feeds succeeded; preserve the previous weekly snapshot.');

let previous = { groups: [] };
try { previous = JSON.parse(readFileSync('public/data/submissions-weekly.json', 'utf8')); } catch {}
const merged = groups.map(group => {
  const oldGroup = (previous.groups || []).find(item => item.category === group.category);
  const all = [...(oldGroup?.items || []), ...group.items].filter(item => item.deadline && item.deadline >= today);
  const bySeries = new Map();
  for (const item of all) {
    const key = item.seriesKey || seriesKey(item.title || '');
    const old = bySeries.get(key);
    if (!old || String(item.publishedAt || '') > String(old.publishedAt || '')) bySeries.set(key, item);
  }
  return { category: group.category, items: [...bySeries.values()].sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || ''))).slice(0, 5) };
});
const output = {
  checkedAt: new Date().toISOString(),
  weekOf: today,
  schedule: '每周一 08:00（Asia/Shanghai）',
  sourcePolicy: '国家级、省级主管部门及经核验的省级官方机构、主办方官网',
  groups: merged
};
mkdirSync('public/data', { recursive: true });
writeFileSync('public/data/submissions-weekly.json', JSON.stringify(output, null, 2) + '\n');
console.log('Weekly snapshot updated. Successful feeds: ' + successfulFeeds + '/6');
