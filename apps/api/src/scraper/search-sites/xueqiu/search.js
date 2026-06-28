/* @meta
{
  "name": "xueqiu/search",
  "description": "雪球帖子/文章搜索，按时间降序。需要在浏览器中登录雪球账号",
  "domain": "xueqiu.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词"},
    "count": {"required": false, "description": "返回数量（默认 10，最多 20）"},
    "page":  {"required": false, "description": "页码（默认 1）"}
  },
  "readOnly": true,
  "example": "bws xueqiu/search \"ai search\" --count 3"
}
*/
async function(args) {
  const query = args.query || args._[0] || '';
  const count = Math.min(parseInt(args.count || 10, 10), 20);
  const page  = parseInt(args.page  || 1,  10);

  const SEARCH_API = 'https://xueqiu.com/statuses/search.json';
  const HEADERS = {
    'Accept':   'application/json',
    'Referer':  'https://xueqiu.com/',
  };

  const params = new URLSearchParams({
    q:     query,
    count: String(count),
    page:  String(page),
  });

  const resp = await fetch(`${SEARCH_API}?${params}`, {
    credentials: 'include',
    headers: HEADERS,
  });

  if (!resp.ok) {
    return { error: `HTTP ${resp.status}`, query, items: [] };
  }

  const text = await resp.text();
  if (!text || text.trim() === '') {
    return {
      error: '未获取到数据，请确认已在浏览器中登录雪球（xueqiu.com）账号',
      query,
      items: [],
    };
  }

  const data = JSON.parse(text);

  // Response: { list: [...], next_max_id, query, count }
  // or:       { statuses: [...], query, count }
  const rawList = data.list || data.statuses || [];
  const total   = data.count != null ? data.count : rawList.length;

  const items = rawList.map(it => {
    // Each item may have a stringified inner `data` field
    let inner = it;
    if (typeof it.data === 'string') {
      try { inner = JSON.parse(it.data); } catch (_) {}
    }

    const title  = (inner.title  || inner.topic_title || '').replace(/<[^>]+>/g, '').trim();
    const desc   = (inner.description || inner.text || '').replace(/<[^>]+>/g, '').slice(0, 200);
    const uid    = (inner.user   && inner.user.id)       || inner.user_id || '';
    const author = (inner.user   && (inner.user.screen_name || inner.user.name)) || '';
    const target = inner.target  || '';
    const id     = inner.id || it.id || '';
    const url    = target
      ? `https://xueqiu.com${target}`
      : id ? `https://xueqiu.com/S/SH000001/${id}` : '';
    const ts     = inner.created_at;
    const date   = ts
      ? new Date(typeof ts === 'number' && ts > 1e12 ? ts : ts * 1000)
          .toISOString().slice(0, 16).replace('T', ' ')
      : '';

    return { title: title || desc.slice(0, 60), author, date, url, summary: desc };
  });

  return {
    query,
    total,
    page,
    count: items.length,
    items,
  };
}
