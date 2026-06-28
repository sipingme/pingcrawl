/* @meta
{
  "name": "weixin/search",
  "description": "搜索微信公众号文章（通过搜狗微信，支持按时间排序）",
  "domain": "weixin.sogou.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词"},
    "count": {"required": false, "description": "返回数量（默认 10，最多 20）"},
    "sort":  {"required": false, "description": "排序方式: time（最新）| relevance（相关度），默认 time"},
    "days":  {"required": false, "description": "时间范围（天）: 1 | 7 | 30，默认 7"}
  },
  "readOnly": true,
  "example": "bws weixin/search \"ai search\" --sort time --days 7 --count 3"
}
*/

async function(args) {
  const query = args.query;
  if (!query) return { error: 'Missing query parameter' };

  const maxCount = Math.min(parseInt(args.count) || 10, 20);
  const sortByTime = (args.sort !== 'relevance');

  // tsn 参数控制时间范围：1=1天, 7=7天, 30=30天
  const days = parseInt(args.days) || 7;
  const tsnMap = { 1: 1, 7: 7, 30: 30 };
  const tsn = sortByTime ? (tsnMap[days] || 7) : 0;

  const params = new URLSearchParams({
    type:     '2',
    s_from:   'input',
    query,
    ...(tsn ? { tsn: String(tsn) } : {})
  });

  const searchUrl = 'https://weixin.sogou.com/weixin?' + params;

  const resp = await fetch(searchUrl, {
    credentials: 'include',
    headers: { 'Accept': 'text/html,application/xhtml+xml' }
  });

  if (!resp.ok) {
    return {
      error: 'HTTP ' + resp.status,
      hint: '请在浏览器中打开 weixin.sogou.com'
    };
  }

  const html = await resp.text();

  if (html.includes('请输入验证码') || html.includes('antispider')) {
    return {
      error: '搜狗微信需要验证码',
      hint: '请在 OpenClaw 浏览器中打开 weixin.sogou.com，手动完成验证后重试',
      url: searchUrl
    };
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  const results = doc.querySelectorAll('ul.news-list > li, .news-list li');
  if (results.length === 0) {
    return {
      error: 'No results found',
      hint: '尝试其他关键词，或手动访问 weixin.sogou.com 确认页面正常',
      query
    };
  }

  const items = [];
  for (const item of results) {
    if (items.length >= maxCount) break;

    const titleEl  = item.querySelector('h3 a, .txt-box h3 a');
    const summaryEl = item.querySelector('p.txt-info, .txt-box p');
    const accountEl = item.querySelector('a.account, .s-p a[href*="gzh"]');
    const timeEl   = item.querySelector('.s-p span:last-child, span.s2');
    const imgEl    = item.querySelector('img');

    if (!titleEl) continue;

    // 从搜狗跳转链接中提取真实 mp.weixin.qq.com URL
    const rawHref = titleEl.getAttribute('href') || '';
    const realUrl = extractWeixinUrl(rawHref, html);

    items.push({
      rank:    items.length + 1,
      title:   titleEl.textContent?.trim().replace(/\s+/g, ' ') || '',
      url:     realUrl || rawHref,
      summary: summaryEl?.textContent?.trim().replace(/\s+/g, ' ') || '',
      account: accountEl?.textContent?.trim() || '',
      time:    timeEl?.textContent?.trim() || '',
      cover:   imgEl?.src || imgEl?.getAttribute('data-src') || ''
    });
  }

  if (items.length === 0) {
    return {
      error: 'Failed to parse results',
      hint: '搜狗微信页面结构可能已更新，请提交 issue'
    };
  }

  return {
    query,
    sort:  sortByTime ? 'time' : 'relevance',
    days:  sortByTime ? days : null,
    count: items.length,
    items
  };

  // ── 工具函数 ──────────────────────────────────────────────────────

  /**
   * 搜狗微信文章链接有两种形式：
   *   1. 直接跳转: /link?url=dn9a_-gY295K...  (base64 编码的真实 URL)
   *   2. 页面内 data-url 属性带有真实 mp.weixin.qq.com 链接
   *
   * 优先从 onclick / data 属性里找 mp.weixin.qq.com，
   * 其次尝试解码搜狗的 base64 跳转参数。
   */
  function extractWeixinUrl(sogouHref, pageHtml) {
    // 1. 如果本身就是微信链接
    if (sogouHref.includes('mp.weixin.qq.com')) return sogouHref;

    // 2. 从搜狗跳转 URL 中解码 base64 部分
    //    格式: /link?url=<base64Url>&...
    const match = sogouHref.match(/[?&]url=([^&]+)/);
    if (match) {
      try {
        const decoded = decodeURIComponent(match[1]);
        // 搜狗用 base64 但做了简单字符替换（- 替换 +，_ 替换 /）
        const base64 = decoded.replace(/-/g, '+').replace(/_/g, '/');
        const plain = atob(base64);
        if (plain.includes('mp.weixin.qq.com')) return plain;
      } catch (_) { /* 解码失败，继续 */ }
    }

    // 3. 从 HTML 源码中找同一篇文章的真实链接（搜狗在 meta/script 里会出现）
    const weixinMatch = pageHtml.match(
      /(https:\/\/mp\.weixin\.qq\.com\/s\/[A-Za-z0-9_-]+)/
    );
    if (weixinMatch) return weixinMatch[1];

    return sogouHref; // 兜底：返回原始跳转链接
  }
}
