/* @meta
{
  "name": "hn/search",
  "description": "Hacker News (news.ycombinator.com) 帖子搜索，支持按时间/相关性排序，无需登录",
  "domain": "news.ycombinator.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词"},
    "count": {"required": false, "description": "返回数量（默认 10，最多 30）"},
    "sort":  {"required": false, "description": "排序：date（最新，默认）| relevance（相关性）"},
    "type":  {"required": false, "description": "内容类型：story（默认）| ask_hn | show_hn | job | poll | comment | all"},
    "days":  {"required": false, "description": "只看最近 N 天内的结果（可选）"},
    "page":  {"required": false, "description": "页码（默认 0，0-indexed）"}
  },
  "readOnly": true,
  "example": "bws hn/search \"ai search\" --count 3"
}
*/
async function(args) {
  const query = args.query || args._[0] || '';
  const count = Math.min(parseInt(args.count || 10, 10), 30);
  const sort  = (args.sort || 'date') === 'relevance' ? 'search' : 'search_by_date';
  const type  = args.type  || 'story';
  const days  = args.days  ? parseInt(args.days, 10) : 0;
  const page  = Math.max(parseInt(args.page  || 0,  10), 0);

  // tags filter: 'all' means no tag restriction (searches all content types)
  const tagFilter = type === 'all' ? '' : type;

  const params = new URLSearchParams({
    query:       query,
    hitsPerPage: String(count),
    page:        String(page),
  });
  if (tagFilter) params.set('tags', tagFilter);
  if (days > 0) {
    const since = Math.floor(Date.now() / 1000) - days * 86400;
    params.set('numericFilters', `created_at_i>${since}`);
  }

  const endpoint = `https://hn.algolia.com/api/v1/${sort}?${params}`;

  const resp = await fetch(endpoint, {
    headers: { 'Accept': 'application/json' },
  });

  if (!resp.ok) {
    return { error: `HTTP ${resp.status}`, query, items: [] };
  }

  const data = await resp.json();
  const hits  = data?.hits || [];
  const total = data?.nbHits || 0;
  const pages = data?.nbPages || 0;

  const items = hits.map(h => {
    const id      = h.objectID || h.story_id || '';
    const hnUrl   = id ? `https://news.ycombinator.com/item?id=${id}` : '';
    const extUrl  = h.url || '';
    const date    = (h.created_at || '').slice(0, 16).replace('T', ' ');
    const tags    = (h._tags || []).filter(t =>
      !t.startsWith('author_') && !t.startsWith('story_')
    );
    return {
      id,
      title:    h.title    || '',
      author:   h.author   || '',
      date,
      points:   h.points   || 0,
      comments: h.num_comments || 0,
      url:      extUrl || hnUrl,   // external link if available, else HN thread
      hn_url:   hnUrl,             // always the HN discussion page
      tags,
    };
  });

  return {
    query,
    sort: sort === 'search_by_date' ? 'date' : 'relevance',
    type: tagFilter || 'all',
    total,
    pages,
    page,
    count: items.length,
    items,
  };
}
