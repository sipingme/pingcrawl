/* @meta
{
  "name": "wallstreetcn/search",
  "description": "华尔街见闻文章搜索，按发布时间降序，无需登录",
  "domain": "wallstreetcn.com",
  "args": {
    "query":  {"required": true,  "description": "搜索关键词"},
    "count":  {"required": false, "description": "返回数量（默认 10，最多 50）"},
    "cursor": {"required": false, "description": "分页游标，上次返回的 next_cursor（默认 0）"}
  },
  "readOnly": true,
  "example": "bws wallstreetcn/search \"ai search\" --count 3"
}
*/
async function(args) {
  const query  = args.query || args._[0] || '';
  const count  = Math.min(parseInt(args.count  || 10, 10), 50);
  const cursor = parseInt(args.cursor || 0, 10);

  const SEARCH_API = 'https://api-one-wscn.awtmt.com/apiv1/search/article';
  const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    'Accept':     'application/json',
    'Referer':    `https://wallstreetcn.com/search?q=${encodeURIComponent(query)}`,
    'Origin':     'https://wallstreetcn.com',
  };

  const params = new URLSearchParams({
    query:  query,
    cursor: String(cursor),
    limit:  String(count),
  });

  const resp = await fetch(`${SEARCH_API}?${params}`, { headers: HEADERS });
  const data = await resp.json();

  if (data.code !== 20000 || !data.data) {
    return { error: data.message || 'Search failed', query, items: [] };
  }

  const d     = data.data;
  const total = d.count      || 0;
  const list  = d.items      || [];
  const next  = d.next_cursor != null ? d.next_cursor : null;

  const items = list.map(it => {
    const rawUri = it.uri || '';
    const url    = rawUri.replace(/\?keyword=.*$/, '');
    const date   = it.display_time
      ? new Date(it.display_time * 1000).toISOString().slice(0, 16).replace('T', ' ')
      : '';
    return {
      title:   (it.title || '').replace(/<\/?em>/g, ''),
      author:  (it.author && it.author.display_name) || '',
      date,
      url,
      summary: (it.content_short || '').replace(/<\/?[^>]+>/g, '').slice(0, 200),
    };
  });

  return {
    query,
    total,
    cursor,
    next_cursor: next,
    count: items.length,
    items,
  };
}
