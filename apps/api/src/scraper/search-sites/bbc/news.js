/* @meta
{
  "name": "bbc/news",
  "description": "BBC News 头条或关键词搜索，无需登录，返回标题/描述/链接",
  "domain": "www.bbc.com",
  "args": {
    "query": {"required": false, "description": "搜索关键词，省略时返回首页头条"},
    "count": {"required": false, "description": "返回数量（默认 20，最多 50）"}
  },
  "readOnly": true,
  "example": "bws site bbc/news \"climate change\" --count 5"
}
*/

async function(args) {
  const count = Math.min(parseInt(args.count) || 20, 50);

  if (!args.query) {
    // 无关键词：返回首页头条
    const resp = await fetch('/news', { credentials: 'include' });
    if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: '请在 OpenClaw 浏览器中打开 bbc.com' };

    const html = await resp.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const headlines = [];
    const seen = new Set();

    doc.querySelectorAll('a[href*="/news/articles/"], a[href*="/news/live/"]').forEach(a => {
      if (headlines.length >= count) return;
      const href = a.getAttribute('href') || '';
      if (seen.has(href)) return;
      const heading = a.querySelector('h2, h3, span[role="text"]');
      const title = heading ? heading.textContent.trim() : a.textContent.trim();
      if (!title || title.length < 5) return;
      seen.add(href);
      const url = href.startsWith('http') ? href : 'https://www.bbc.com' + href;
      headlines.push({ title, url });
    });

    return { source: 'BBC News', count: headlines.length, headlines };
  }

  // 有关键词：搜索
  const resp = await fetch('/search?q=' + encodeURIComponent(args.query), { credentials: 'include' });
  if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: '请在 OpenClaw 浏览器中打开 bbc.com' };

  const html = await resp.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const results = [];
  const seen = new Set();

  doc.querySelectorAll('a[href]').forEach(a => {
    if (results.length >= count) return;
    const href = a.getAttribute('href') || '';
    if (!(href.includes('/news/') || href.includes('/sport/') || href.includes('/reel/'))) return;
    if (!href.startsWith('http')) return;
    if (seen.has(href)) return;

    const heading = a.querySelector('h1, h2, h3, h4, span, p');
    const title = heading ? heading.textContent.trim() : a.textContent.trim();
    if (!title || title.length < 5) return;
    seen.add(href);

    let description = '';
    const parent = a.closest('li, div, article');
    if (parent) {
      for (const p of parent.querySelectorAll('p')) {
        const txt = p.textContent.trim();
        if (txt.length > 20 && txt !== title) { description = txt.substring(0, 300); break; }
      }
    }
    results.push({ title, description, url: href });
  });

  return { query: args.query, count: results.length, results };
}
