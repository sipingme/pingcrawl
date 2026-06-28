/* @meta
{
  "name": "duckduckgo/search",
  "description": "DuckDuckGo 网页搜索，无需登录，返回标题/URL/摘要",
  "domain": "duckduckgo.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词"},
    "count": {"required": false, "description": "返回数量（默认 10，最多 50）"}
  },
  "readOnly": true,
  "example": "bws site duckduckgo/search \"ai search\" --count 5"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws site duckduckgo/search <keyword>' };

  const count = Math.min(parseInt(args.count) || 10, 50);

  // DuckDuckGo HTML lite 版本：无需 JS、无需登录、无反爬
  const url = 'https://html.duckduckgo.com/html/?q=' + encodeURIComponent(args.query);
  const resp = await fetch(url);
  if (!resp.ok) return { error: 'HTTP ' + resp.status };

  const html = await resp.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const strip = (s) => (s || '').replace(/<[^>]*>/g, '').trim();

  const results = [];
  const items = doc.querySelectorAll('.result');

  for (const el of items) {
    if (results.length >= count) break;

    const anchor = el.querySelector('.result__a');
    if (!anchor) continue;

    const title = strip(anchor.textContent);
    if (!title) continue;

    // DDG lite 用重定向包装真实 URL，从 uddg 参数提取
    let href = anchor.getAttribute('href') || '';
    const udMatch = href.match(/[?&]uddg=([^&]+)/);
    if (udMatch) href = decodeURIComponent(udMatch[1]);
    if (!href.startsWith('http')) continue;

    const snippetEl = el.querySelector('.result__snippet');
    const snippet = strip(snippetEl?.textContent || '').substring(0, 300);

    let source = '';
    try { source = new URL(href).hostname.replace(/^www\./, ''); } catch (_) { /* noop */ }

    results.push({ title, url: href, snippet, source });
  }

  return {
    query: args.query,
    count: results.length,
    results,
  };
}
