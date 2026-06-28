/* @meta
{
  "name": "verge/search",
  "description": "The Verge 科技媒体文章搜索，按相关性排序，无需登录",
  "domain": "www.theverge.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词"},
    "count": {"required": false, "description": "返回数量（默认 10，最多 20）"},
    "page":  {"required": false, "description": "页码（默认 1）"}
  },
  "readOnly": true,
  "example": "bws verge/search \"ai search\" --count 3"
}
*/
async function(args) {
  const query = args.query || args._[0] || '';
  const count = Math.min(parseInt(args.count || 10, 10), 20);
  const page  = Math.max(parseInt(args.page  || 1,  10), 1);

  const params = new URLSearchParams({
    q:        query,
    page:     String(page),
    per_page: String(count),
  });

  const url = `https://www.theverge.com/api/search?${params}`;

  const resp = await fetch(url, {
    headers: {
      'Accept':  'application/json',
      'Referer': `https://www.theverge.com/search?q=${encodeURIComponent(query)}`,
    },
  });

  if (!resp.ok) {
    return { error: `HTTP ${resp.status}`, query, items: [] };
  }

  const data    = await resp.json();
  const total   = data.totalSize || 0;
  const results = data.results   || [];

  const items = results.map(res => {
    const derived  = res?.document?.derivedStructData || {};
    const title    = (derived.title || '').replace(/ - The Verge$/, '').replace(/ \| The Verge$/, '');
    const url      = derived.link  || '';
    const snippet  = (derived.snippets || [{}])[0]?.snippet || '';
    const metatags = (derived.pagemap?.metatags || [{}])[0] || {};
    // prefer structured date from metatags over snippet text
    const rawDate  = metatags['article:published_time'] || metatags['og:updated_time'] || '';
    const date     = rawDate
      ? rawDate.slice(0, 16).replace('T', ' ')
      : '';
    const summary  = snippet.replace(/^\w+ \d+, \d{4} \.{3} /, '').slice(0, 200);

    return { title, date, url, summary };
  });

  return {
    query,
    total,
    page,
    count: items.length,
    items,
  };
}
