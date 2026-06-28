/* @meta
{
  "name": "reddit/search",
  "description": "Reddit 帖子搜索，支持按时间/热度/相关性排序，无需登录",
  "domain": "www.reddit.com",
  "args": {
    "query":     {"required": true,  "description": "搜索关键词"},
    "count":     {"required": false, "description": "返回数量（默认 10，最多 25）"},
    "sort":      {"required": false, "description": "排序：new（最新，默认）| relevance | hot | top | comments"},
    "time":      {"required": false, "description": "时间范围：all（默认）| hour | day | week | month | year"},
    "subreddit": {"required": false, "description": "限定子版块，例如 MachineLearning"},
    "after":     {"required": false, "description": "分页游标，上次返回的 after 值"}
  },
  "readOnly": true,
  "example": "bws reddit/search \"ai search\" --count 3 --sort new"
}
*/
async function(args) {
  const query     = args.query     || args._[0] || '';
  const count     = Math.min(parseInt(args.count || 10, 10), 25);
  const sort      = args.sort      || 'new';
  const time      = args.time      || 'all';
  const subreddit = args.subreddit || '';
  const after     = args.after     || '';

  // Build URL: subreddit-scoped or global search
  const base = subreddit
    ? `https://www.reddit.com/r/${subreddit}/search.json`
    : 'https://www.reddit.com/search.json';

  const params = new URLSearchParams({
    q:       query,
    sort:    sort,
    t:       time,
    limit:   String(count),
    type:    'link',
    restrict_sr: subreddit ? '1' : '0',
  });
  if (after) params.set('after', after);

  const resp = await fetch(`${base}?${params}`, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; BWS/1.0)',
      'Accept':     'application/json',
    },
  });

  if (!resp.ok) {
    return { error: `HTTP ${resp.status}`, query, items: [] };
  }

  const data = await resp.json();
  const listing = data?.data || {};
  const children = listing.children || [];

  const items = children.slice(0, count).map(ch => {
    const p = ch.data;
    const url = p.is_self
      ? `https://www.reddit.com${p.permalink}`
      : (p.url || `https://www.reddit.com${p.permalink}`);
    const date = p.created_utc
      ? new Date(p.created_utc * 1000).toISOString().slice(0, 16).replace('T', ' ')
      : '';
    const summary = (p.selftext || '').replace(/\n+/g, ' ').slice(0, 200);
    return {
      title:        p.title   || '',
      subreddit:    `r/${p.subreddit || ''}`,
      author:       `u/${p.author   || ''}`,
      date,
      url,
      score:        p.score       || 0,
      comments:     p.num_comments || 0,
      is_self:      p.is_self      || false,
      domain:       p.domain       || '',
      summary,
    };
  });

  return {
    query,
    sort,
    time,
    after:      listing.after  || null,
    before:     listing.before || null,
    count:      items.length,
    items,
  };
}
