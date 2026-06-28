/* @meta
{
  "name": "reuters/search",
  "description": "路透社新闻搜索，优先走 Arc API，降级 HTML 解析，返回标题/摘要/日期/链接",
  "domain": "www.reuters.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词（英文效果更佳）"},
    "count": {"required": false, "description": "返回数量（默认 10，最多 40）"}
  },
  "readOnly": true,
  "example": "bws site reuters/search \"artificial intelligence\" --count 5"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws site reuters/search <keyword>' };

  const count = Math.min(parseInt(args.count) || 10, 40);

  // 优先走 Reuters Arc API（速度快，结构化）
  try {
    const apiQuery = JSON.stringify({
      keyword: args.query,
      offset: 0,
      orderby: 'display_date:desc',
      size: count,
      website: 'reuters',
    });
    const apiUrl = 'https://www.reuters.com/pf/api/v3/content/fetch/articles-by-search-v2?query=' + encodeURIComponent(apiQuery);
    const apiResp = await fetch(apiUrl, { credentials: 'include' });
    if (apiResp.ok) {
      const data = await apiResp.json();
      const articles = data.result?.articles || data.articles || [];
      if (articles.length > 0) {
        const results = articles.slice(0, count).map(a => ({
          title:       a.title || a.headlines?.basic || '',
          description: (a.description?.basic || a.description || a.subheadlines?.basic || '').substring(0, 300),
          date:        a.display_date || a.published_time || '',
          section:     a.taxonomy?.section?.name || '',
          authors:     (a.authors || []).map(au => au.name).filter(Boolean).join(', '),
          url:         a.canonical_url
            ? 'https://www.reuters.com' + a.canonical_url
            : (a.website_url ? 'https://www.reuters.com' + a.website_url : ''),
        }));
        return { query: args.query, source: 'api', count: results.length, results };
      }
    }
  } catch (_) { /* API 失败，降级 HTML */ }

  // 降级：HTML 搜索页解析
  const searchUrl = 'https://www.reuters.com/site-search/?query=' + encodeURIComponent(args.query);
  const resp = await fetch(searchUrl, { credentials: 'include' });
  if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: '请在 OpenClaw 浏览器中打开 reuters.com' };

  const html = await resp.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const results = [];
  const seen = new Set();

  const cards = doc.querySelectorAll('[class*="search-result"], [class*="media-story"], article, li[class*="story"]');
  cards.forEach(card => {
    if (results.length >= count) return;
    const anchor = card.querySelector('a[href]');
    if (!anchor) return;
    const href = anchor.getAttribute('href') || '';
    const fullUrl = href.startsWith('http') ? href : 'https://www.reuters.com' + href;
    if (seen.has(fullUrl) || !href.includes('/')) return;

    const heading = card.querySelector('h3, h2, h4, [data-testid*="Heading"], span[class*="title"]');
    const title = heading ? heading.textContent.trim() : anchor.textContent.trim();
    if (!title || title.length < 5) return;

    let description = '';
    for (const p of card.querySelectorAll('p, [class*="description"], [class*="snippet"]')) {
      const txt = p.textContent.trim();
      if (txt.length > 15 && txt !== title) { description = txt.substring(0, 300); break; }
    }

    const timeEl = card.querySelector('time, [class*="date"], [class*="time"]');
    const date = timeEl ? (timeEl.getAttribute('datetime') || timeEl.textContent.trim()) : '';

    seen.add(fullUrl);
    results.push({ title, description, date, url: fullUrl });
  });

  if (results.length === 0) {
    return { query: args.query, count: 0, results: [], hint: '未找到结果，请确认 reuters.com 已在浏览器中打开' };
  }

  return { query: args.query, source: 'html', count: results.length, results };
}
