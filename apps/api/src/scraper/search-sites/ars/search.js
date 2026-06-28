/* @meta
{
  "name": "ars/search",
  "description": "Ars Technica 文章搜索，通过分类 RSS Feed + 关键词过滤，按发布时间降序，无需登录",
  "domain": "arstechnica.com",
  "args": {
    "query":    {"required": false, "description": "关键词过滤（标题/摘要/分类中包含该词）"},
    "count":    {"required": false, "description": "返回数量（默认 10，最多 40）"},
    "category": {"required": false, "description": "频道：ai（默认）| security | science | tech-policy | cars | space | gadgets | information-technology | all"},
    "page":     {"required": false, "description": "RSS 页码（默认 1，每页约 20 条）"}
  },
  "readOnly": true,
  "example": "bws ars/search \"ai search\" --count 3"
}
*/
async function(args) {
  const query    = (args.query || args._[0] || '').toLowerCase().trim();
  const count    = Math.min(parseInt(args.count    || 10, 10), 40);
  const category = args.category || 'ai';
  const page     = Math.max(parseInt(args.page || 1, 10), 1);

  // Build feed URL: 'all' → root feed, otherwise category-specific
  const feedBase = category === 'all'
    ? 'https://arstechnica.com/feed/'
    : `https://arstechnica.com/${category}/feed/`;

  const feedUrl = page > 1 ? `${feedBase}?paged=${page}` : feedBase;

  const resp = await fetch(feedUrl, {
    headers: { 'Accept': 'application/rss+xml, text/xml, */*' },
  });

  if (!resp.ok) {
    return { error: `HTTP ${resp.status} fetching ${feedUrl}`, query, items: [] };
  }

  const xml    = await resp.text();
  const parser = new DOMParser();
  const doc    = parser.parseFromString(xml, 'text/xml');

  const xmlItems = Array.from(doc.querySelectorAll('item'));
  const total    = xmlItems.length;

  // Filter by keyword if provided
  const filtered = query
    ? xmlItems.filter(item => {
        const title = (item.querySelector('title')?.textContent || '').toLowerCase();
        const desc  = (item.querySelector('description')?.textContent || '').toLowerCase();
        const cats  = Array.from(item.querySelectorAll('category'))
          .map(c => c.textContent.toLowerCase()).join(' ');
        return title.includes(query) || desc.includes(query) || cats.includes(query);
      })
    : xmlItems;

  const items = filtered.slice(0, count).map(item => {
    const title   = item.querySelector('title')?.textContent?.trim() || '';
    const link    = item.querySelector('link')?.nextSibling?.textContent?.trim()
                  || item.querySelector('link')?.textContent?.trim()
                  || '';
    const pubDate = item.querySelector('pubDate')?.textContent?.trim() || '';
    const desc    = item.querySelector('description')?.textContent || '';
    const cats    = Array.from(item.querySelectorAll('category'))
      .map(c => c.textContent.trim()).filter(Boolean);

    // Strip HTML from description
    const tmpDiv = document.createElement('div');
    tmpDiv.innerHTML = desc;
    const summary = (tmpDiv.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200);

    // Format date
    const date = pubDate
      ? new Date(pubDate).toISOString().slice(0, 16).replace('T', ' ')
      : '';

    return { title, date, url: link, summary, tags: cats };
  });

  return {
    query:    query || '(all)',
    category,
    feed_url: feedUrl,
    total_in_feed: total,
    matched:  filtered.length,
    page,
    count:    items.length,
    items,
  };
}
