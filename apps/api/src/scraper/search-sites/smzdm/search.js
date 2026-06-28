/* @meta
{
  "name": "smzdm/search",
  "description": "什么值得买好价搜索，无需登录，返回商品标题/价格/商城/标签",
  "domain": "search.smzdm.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词，如 耳机、机械键盘"},
    "count": {"required": false, "description": "返回数量（默认 20，最多 50）"}
  },
  "readOnly": true,
  "example": "bws site smzdm/search \"蓝牙耳机\" --count 10"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws site smzdm/search <keyword>' };

  const q = encodeURIComponent(args.query);
  const max = Math.min(parseInt(args.count) || 20, 50);

  // 优先好价频道（youhui），无结果则回退 home 频道
  let html = '', channel = 'youhui';
  let resp = await fetch('/ajax/?c=youhui&s=' + q + '&p=1&v=b', {
    credentials: 'include',
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
  });
  if (resp.ok) html = await resp.text();

  if (!html || !html.includes('feed-row-wide')) {
    channel = 'home';
    resp = await fetch('/ajax/?c=home&s=' + q + '&p=1&v=b', {
      credentials: 'include',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: '请在 OpenClaw 浏览器中先打开 search.smzdm.com' };
    html = await resp.text();
  }

  if (html.includes('probe.js') && !html.includes('feed-row-wide')) {
    return { error: '触发了反爬验证', hint: '请在 OpenClaw 浏览器中先打开 search.smzdm.com 完成验证' };
  }

  const doc = new DOMParser().parseFromString(html, 'text/html');
  const results = [];

  for (const li of doc.querySelectorAll('li.feed-row-wide')) {
    if (results.length >= max) break;

    const titleEl = li.querySelector('h5.feed-block-title > a')
      || li.querySelector('h5.feed-shaiwu-title > a')
      || li.querySelector('h5.feed-zhuanzai-title > a')
      || li.querySelector('h5 > a');
    if (!titleEl) continue;

    const title = (titleEl.getAttribute('title') || titleEl.textContent || '').trim();
    const url   = titleEl.getAttribute('href') || '';
    const price = li.querySelector('.z-highlight')?.textContent.trim() || '';
    const desc  = (li.querySelector('.feed-block-descripe-top') || li.querySelector('.feed-shaiwu-descripe') || li.querySelector('.feed-block-descripe'))?.textContent.trim().substring(0, 200) || '';

    let mall = '';
    const extrasSpan = li.querySelector('.z-feed-foot-r .feed-block-extras span');
    if (extrasSpan) mall = extrasSpan.textContent.trim();
    if (!mall) {
      const onclick = li.querySelector('a.z-btn-red')?.getAttribute('onclick') || '';
      mall = onclick.match(/'mall_name':'([^']+)'/)?.[1] || '';
    }

    const tags = Array.from(li.querySelectorAll('.feed-block-tags > a'))
      .map(a => a.textContent.trim()).filter(t => t && t !== 'javascript:;');

    const type = (li.querySelector('.search-faxian-mark') || li.querySelector('.search-shaiwu-mark') || li.querySelector('.search-zhuanzai-mark'))?.textContent.trim() || '';

    const comments = parseInt(li.querySelector('.feed-btn-comment')?.textContent.trim() || '0') || 0;

    const item = { rank: results.length + 1, title, url };
    if (price)         item.price    = price;
    if (desc)          item.description = desc;
    if (mall)          item.mall     = mall;
    if (type)          item.type     = type;
    if (tags.length)   item.tags     = tags;
    if (comments)      item.comments = comments;
    results.push(item);
  }

  return { query: args.query, channel, count: results.length, results };
}
