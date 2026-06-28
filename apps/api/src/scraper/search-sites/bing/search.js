/* @meta
{
  "name": "bing/search",
  "description": "Bing 网页/新闻搜索，支持按时间过滤，返回真实文章 URL（无跳转）",
  "domain": "www.bing.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词"},
    "count": {"required": false, "description": "返回数量（默认 10，最多 50）"},
    "sort":  {"required": false, "description": "排序: time（最新）| relevance（综合，默认）"},
    "type":  {"required": false, "description": "类型: web（网页，默认）| news（Bing 新闻）"},
    "days":  {"required": false, "description": "仅 sort=time 生效：限制最近 N 天（1/7/30，默认 7）"}
  },
  "readOnly": true,
  "example": "bws bing/search \"ai search\" --sort time --type news --count 3"
}
*/

async function(args) {
  if (!args.query) return { error: 'query is required', hint: 'Usage: bws bing/search <keyword>' };

  const query    = args.query;
  const count    = Math.min(parseInt(args.count) || 10, 50);
  const isNews   = (args.type === 'news');
  const sortTime = (args.sort === 'time');
  const days     = parseInt(args.days) || 7;

  // Bing 时间过滤参数
  // ez1 = 过去 24h, ez2 = 过去1周, ez3 = 过去1月
  const freshnessFilter = days <= 1 ? 'ez1' : days <= 7 ? 'ez2' : 'ez3';

  let url;
  if (isNews) {
    // Bing 新闻搜索
    const params = new URLSearchParams({
      q:      query,
      sortby: sortTime ? 'Date' : 'Relevance',
      count:  String(count),
    });
    if (sortTime) {
      // 新闻时间范围: qft=interval=1(24h) / interval=2(7d) / interval=3(30d)
      const interval = days <= 1 ? '1' : days <= 7 ? '2' : '3';
      params.set('qft', `interval=${interval}`);
    }
    url = 'https://www.bing.com/news/search?' + params;
  } else {
    // 普通网页搜索
    const params = new URLSearchParams({ q: query, count: String(count) });
    if (sortTime) {
      params.set('filters', `ex1:"${freshnessFilter}"`);
    }
    url = 'https://www.bing.com/search?' + params;
  }

  const resp = await fetch(url, { credentials: 'include' });
  if (!resp.ok) return { error: 'HTTP ' + resp.status };
  const html = await resp.text();
  const doc  = new DOMParser().parseFromString(html, 'text/html');
  const strip = (s) => (s || '').replace(/<[^>]*>/g, '').trim();
  const results = [];

  if (isNews) {
    // Bing News 结果解析
    const cards = doc.querySelectorAll('.news-card, .newsitem, div[class*="newsItem"]');
    cards.forEach((el) => {
      const titleEl = el.querySelector('.title a, h4 a, h3 a, a[class*="title"]');
      if (!titleEl) return;
      const title = strip(titleEl.textContent);
      if (!title) return;

      const href    = titleEl.getAttribute('href') || '';
      const sourceEl = el.querySelector('.source, .provider, [class*="source"], cite');
      const source   = strip(sourceEl?.textContent || '');
      const dateEl   = el.querySelector('.datetime, time, [class*="age"], [class*="time"]');
      const date     = strip(dateEl?.getAttribute('datetime') || dateEl?.textContent || '');
      const snippetEl = el.querySelector('.snippet, .caption, p, [class*="caption"]');
      const snippet   = strip(snippetEl?.textContent || '').substring(0, 300);

      results.push({ title, url: href, snippet, source, date });
    });
  } else {
    // Bing 网页搜索结果解析
    const items = doc.querySelectorAll('li.b_algo');
    items.forEach((li) => {
      const anchor = li.querySelector('h2 > a');
      if (!anchor) return;
      const title = strip(anchor.textContent);
      if (!title) return;

      // Bing 网页搜索直接返回真实 URL（无跳转）
      const href = anchor.getAttribute('href') || '';

      // 摘要：多选择器兜底
      const abEl = li.querySelector('.b_caption p, p.b_lineclamp2, p.b_lineclamp3, p');
      let snippet = strip(abEl?.textContent || '').substring(0, 300);

      // 日期（部分结果有 .news_dt 或带时间的 caption）
      const dateEl = li.querySelector('.news_dt, .b_attribution > span, time');
      let date = strip(dateEl?.textContent || '');

      // 从摘要头部提取日期 "Apr 24, 2025 - ..."
      if (!date) {
        const dm = snippet.match(/^([A-Z][a-z]+ \d+,\s*\d{4}|\d{4}-\d{2}-\d{2}|\d+ \w+ ago)\s*[·\-–]/);
        if (dm) {
          date    = dm[1];
          snippet = snippet.slice(dm[0].length).trim();
        }
      }

      // 来源域名
      const srcEl = li.querySelector('.b_attribution cite, cite');
      const source = strip(srcEl?.textContent || '');

      results.push({ title, url: href, snippet, source, date });
    });
  }

  const sliced = results.slice(0, count);

  return {
    query,
    type:  isNews ? 'news' : 'web',
    sort:  args.sort || 'relevance',
    count: sliced.length,
    results: sliced,
  };
}
