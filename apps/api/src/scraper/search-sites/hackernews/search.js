/* @meta
{
  "name": "hackernews/search",
  "description": "The Hacker News (thehackernews.com) 网络安全文章搜索，按发布时间降序，无需登录",
  "domain": "thehackernews.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词"},
    "count": {"required": false, "description": "返回数量（默认 10，最多 20）"},
    "page":  {"required": false, "description": "页码（默认 1，每页最多 20 条）"}
  },
  "readOnly": true,
  "example": "bws hackernews/search \"ai search\" --count 3"
}
*/
async function(args) {
  const query = args.query || args._[0] || '';
  const count = Math.min(parseInt(args.count || 10, 10), 20);
  const page  = Math.max(parseInt(args.page  || 1,  10), 1);

  const startIndex = (page - 1) * count + 1;

  const params = new URLSearchParams({
    q:            query,
    'max-results': String(count),
    'alt':         'json',
    'orderby':     'published',
    'start-index': String(startIndex),
  });

  const url = `https://thehackernews.com/feeds/posts/default?${params}`;
  const resp = await fetch(url, {
    headers: { 'Accept': 'application/json' },
  });

  if (!resp.ok) {
    return { error: `HTTP ${resp.status}`, query, items: [] };
  }

  const data = await resp.json();
  const feed = data?.feed || {};

  const total = parseInt(feed?.['openSearch$totalResults']?.['$t'] || '0', 10);
  const entries = feed?.entry || [];

  const items = entries.map(e => {
    const title = e?.title?.['$t'] || '';
    // find the alternate (HTML) link
    const links = e?.link || [];
    const href  = (links.find(l => l.rel === 'alternate')?.href || '')
                    .replace(/^http:\/\//, 'https://');
    const published = (e?.published?.['$t'] || '').slice(0, 16).replace('T', ' ');
    // summary may contain HTML
    const rawSummary = e?.summary?.['$t'] || '';
    const summary = rawSummary.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 200);
    const thumbnail = e?.['media$thumbnail']?.url || '';
    const cats = (e?.category || []).map(c => c.term);

    return { title, date: published, url: href, summary, thumbnail, tags: cats };
  });

  return {
    query,
    total,
    page,
    count: items.length,
    items,
  };
}
