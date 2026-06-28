/* @meta
{
  "name": "engadget/search",
  "description": "Engadget 文章搜索，通过主 RSS Feed + 分区/关键词过滤，按发布时间降序，无需登录",
  "domain": "www.engadget.com",
  "args": {
    "query":   {"required": false, "description": "关键词过滤（标题/摘要中包含该词）"},
    "count":   {"required": false, "description": "返回数量（默认 10，最多 50）"},
    "section": {"required": false, "description": "频道过滤：ai（默认）| gaming | entertainment | gear | science | transportation | home | deals | all"}
  },
  "readOnly": true,
  "example": "bws engadget/search \"ai search\" --count 3"
}
*/
async function(args) {
  const query   = (args.query || args._[0] || '').toLowerCase().trim();
  const count   = Math.min(parseInt(args.count || 10, 10), 50);
  const section = (args.section || 'ai').toLowerCase().trim();

  const resp = await fetch('https://www.engadget.com/rss.xml', {
    headers: { 'Accept': 'application/rss+xml, text/xml, */*' },
  });

  if (!resp.ok) {
    return { error: `HTTP ${resp.status}`, query, items: [] };
  }

  const xml    = await resp.text();
  const parser = new DOMParser();
  const doc    = parser.parseFromString(xml, 'text/xml');

  const xmlItems = Array.from(doc.querySelectorAll('item'));

  // Filter by section (match URL path) then by keyword
  const filtered = xmlItems.filter(item => {
    const link  = item.querySelector('link')?.textContent?.trim() || '';
    const title = (item.querySelector('title')?.textContent || '').toLowerCase();
    const desc  = (item.querySelector('description')?.textContent || '').toLowerCase();

    // Section filter: 'all' skips URL check
    if (section !== 'all' && !link.includes(`/engadget.com/${section}/`)) {
      return false;
    }
    // Keyword filter: skip if no query provided
    if (query && !title.includes(query) && !desc.includes(query)) {
      return false;
    }
    return true;
  });

  const items = filtered.slice(0, count).map(item => {
    const title  = item.querySelector('title')?.textContent?.trim() || '';
    const link   = (item.querySelector('link')?.textContent?.trim() || '')
                     .replace(/\?src=rss$/, '');
    const pubDate = item.querySelector('pubDate')?.textContent?.trim() || '';
    const desc    = item.querySelector('description')?.textContent || '';
    const creator = item.querySelector('creator')?.textContent?.trim() || '';

    // Strip HTML from description
    const tmpDiv = document.createElement('div');
    tmpDiv.innerHTML = desc;
    const summary = (tmpDiv.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200);

    const date = pubDate
      ? new Date(pubDate).toISOString().slice(0, 16).replace('T', ' ')
      : '';

    return { title, author: creator, date, url: link, summary };
  });

  return {
    query:    query   || '(all)',
    section,
    total_in_feed: xmlItems.length,
    matched:  filtered.length,
    count:    items.length,
    items,
  };
}
