/* @meta
{
  "name": "google/search",
  "description": "Google 网页/新闻搜索，支持按时间过滤，返回真实文章 URL",
  "domain": "www.google.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词"},
    "count": {"required": false, "description": "返回数量（默认 10，最多 50）"},
    "sort":  {"required": false, "description": "排序: time（最新）| relevance（综合，默认）"},
    "type":  {"required": false, "description": "类型: web（网页，默认）| news（Google 新闻，tbm=nws）"},
    "days":  {"required": false, "description": "仅 sort=time 生效：限制最近 N 天（1/7/30，默认 7）"},
    "lang":  {"required": false, "description": "界面语言，如 zh-CN / en（默认 zh-CN）"}
  },
  "readOnly": true,
  "example": "bws google/search \"ai search\" --sort time --type news --count 3"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws google/search <keyword>' };

  const count    = Math.min(parseInt(args.count) || 10, 50);
  const isNews   = (args.type === 'news');
  const sortTime = (args.sort === 'time');
  const days     = parseInt(args.days) || 7;
  const lang     = args.lang || 'zh-CN';

  // Google 时间过滤: qdr:d(天), qdr:w(周), qdr:m(月)
  // sbd:1 = sort by date（仅 sort=time 时加）
  const qdr = days <= 1 ? 'd' : days <= 7 ? 'w' : 'm';
  let tbs   = '';
  if (sortTime)      tbs = `qdr:${qdr},sbd:1`;
  else if (args.days) tbs = `qdr:${qdr}`;

  const params = new URLSearchParams({ q: args.query, num: String(count), hl: lang });
  if (isNews) params.set('tbm', 'nws');
  if (tbs)    params.set('tbs', tbs);

  const resp = await fetch('https://www.google.com/search?' + params, { credentials: 'include' });
  if (!resp.ok) return {
    error: 'HTTP ' + resp.status,
    hint:  'Make sure a google.com tab is open in OpenClaw',
  };

  const html = await resp.text();
  const doc  = new DOMParser().parseFromString(html, 'text/html');
  const strip = (s) => (s || '').replace(/<[^>]*>/g, '').trim();

  // 日期模式：Apr 24, 2025 · ... / 3 hours ago / 2天前 / 2025-04-24
  const DATE_RE = /^(\d{4}-\d{2}-\d{2}|[A-Z][a-z]+ \d+,\s*\d{4}|\d+\s*(hours?|days?|weeks?|months?|小时|天|周|月)前?)\s*[·\-–]/i;

  const results = [];

  // 结构化提取：h3 → closest a → 向上找 container
  // 对 web 和 news(tbm=nws) 通用
  const h3s = doc.querySelectorAll('h3');

  for (const h3 of h3s) {
    if (results.length >= count) break;

    const a = h3.closest('a');
    if (!a) continue;

    const link = a.getAttribute('href') || '';
    if (!link.startsWith('http')) continue;

    const title = strip(h3.textContent);
    if (!title) continue;

    // 向上找 result container（停在兄弟节点包含多个 h3 的层级）
    let container = a;
    while (container.parentElement && container.parentElement.tagName !== 'BODY') {
      const siblings = [...container.parentElement.children];
      if (siblings.filter((s) => s.querySelector('h3')).length > 1) break;
      container = container.parentElement;
    }

    // 摘要：container 内、不在 link block 中的最长 span/div 文本
    const linkBlock = a.closest('div') || a;
    let snippet = '';
    for (const sp of container.querySelectorAll('span, div')) {
      if (linkBlock.contains(sp)) continue;
      const t = strip(sp.textContent);
      if (t.length > snippet.length && t !== title && t.length < 600) snippet = t;
    }
    snippet = snippet.substring(0, 350);

    // 提取日期（从摘要头部）
    let date = '';
    const dm = snippet.match(DATE_RE);
    if (dm) {
      date    = dm[1];
      snippet = snippet.slice(dm[0].length).trim();
    }

    // 来源：优先 cite 标签，其次 URL hostname
    const cite = container.querySelector('cite, span[role="text"]');
    let source = strip(cite?.textContent || '');
    if (!source) {
      try { source = new URL(link).hostname.replace(/^www\./, ''); } catch (_) { /* noop */ }
    }

    results.push({ title, url: link, snippet, source, date });
  }

  return {
    query:   args.query,
    type:    isNews ? 'news' : 'web',
    sort:    args.sort || 'relevance',
    count:   results.length,
    results: results.slice(0, count),
  };
}
