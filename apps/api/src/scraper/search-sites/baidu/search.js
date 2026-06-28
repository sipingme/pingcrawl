/* @meta
{
  "name": "baidu/search",
  "description": "百度搜索，支持普通网页搜索和百度新闻，可按时间过滤",
  "domain": "www.baidu.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词"},
    "count": {"required": false, "description": "返回数量（默认 10，最多 50）"},
    "sort":  {"required": false, "description": "排序: time（最新）| relevance（综合，默认）"},
    "type":  {"required": false, "description": "类型: web（网页，默认）| news（百度新闻）"},
    "days":  {"required": false, "description": "仅 sort=time 生效：限制最近 N 天结果（默认 7）"}
  },
  "readOnly": true,
  "example": "bws baidu/search \"ai search\" --sort time --type news --count 3"
}
*/

async function(args) {
  if (!args.query) return { error: 'query is required', hint: 'Usage: bws baidu/search <keyword>' };

  const query    = args.query;
  const count    = Math.min(parseInt(args.count) || 10, 50);
  const isNews   = (args.type === 'news');
  const sortTime = (args.sort === 'time');
  const days     = parseInt(args.days) || 7;

  // 构造请求 URL
  let url;
  if (isNews) {
    // 百度新闻：ct=1 按时间，ct=2 按相关性
    url = 'https://news.baidu.com/ns?' + new URLSearchParams({
      word: query,
      tn:   'news',
      cl:   '2',
      rn:   String(count),
      ct:   sortTime ? '1' : '2',
      ie:   'utf-8',
    });
  } else {
    // 普通网页搜索
    const params = new URLSearchParams({ wd: query, rn: String(count), ie: 'utf-8' });
    if (sortTime) {
      const now    = Math.floor(Date.now() / 1000);
      const cutoff = now - days * 86400;
      // 百度时间过滤参数
      params.set('gpc', `stf=${cutoff},${now}|stf_type=2`);
    }
    url = 'https://www.baidu.com/s?' + params;
  }

  const resp = await fetch(url, { credentials: 'include' });
  if (!resp.ok) return { error: 'HTTP ' + resp.status };
  const html = await resp.text();

  const doc    = new DOMParser().parseFromString(html, 'text/html');
  const strip  = (s) => (s || '').replace(/<[^>]*>/g, '').trim();
  const results = [];

  if (isNews) {
    // 百度新闻结果解析
    const items = doc.querySelectorAll('.result, .news-box');
    items.forEach((el) => {
      const titleEl = el.querySelector('h3 a, .news-title a');
      if (!titleEl) return;
      const title = strip(titleEl.textContent);
      if (!title) return;

      const href    = titleEl.getAttribute('href') || '';
      // 新闻来源
      const sourceEl = el.querySelector('.c-color-gray, .news-from, [class*="author"], [class*="source"]');
      const source   = strip(sourceEl?.textContent || '');
      // 时间
      const dateEl   = el.querySelector('.c-color-gray2, [class*="date"], [class*="time"]');
      const date     = strip(dateEl?.textContent || '');
      // 摘要
      const abEl     = el.querySelector('.c-abstract, [class*="abstract"], [class*="content"]');
      const snippet  = strip(abEl?.textContent || '').substring(0, 300);

      results.push({ title, url: href, snippet, source, date });
    });
  } else {
    // 普通网页搜索结果解析
    const containers = doc.querySelectorAll('div.result, div.c-container');
    containers.forEach((el) => {
      const titleEl = el.querySelector('h3 a');
      if (!titleEl) return;
      const title = strip(titleEl.textContent);
      if (!title) return;

      const href = titleEl.getAttribute('href') || '';

      // 尝试从多个选择器提取摘要
      const abEl = el.querySelector('.c-abstract, .c-span-last, span[class*="content-right"], div[class*="abstract"]');
      let snippet = strip(abEl?.textContent || '');

      // 从摘要头部提取日期（如"2025-04-24 - ..."或"3天前 - ..."）
      let date = '';
      const dateMatch = snippet.match(/^(\d{4}-\d{2}-\d{2}|\d+[小时天周月年前]+)\s*[-–\u2013]/);
      if (dateMatch) {
        date    = dateMatch[1];
        snippet = snippet.slice(dateMatch[0].length).trim();
      }

      // 来源（域名显示区域）
      const srcEl = el.querySelector('.c-color-gray, .c-showurl, span[class*="source"]');
      const source = strip(srcEl?.textContent || '');

      results.push({ title, url: href, snippet: snippet.substring(0, 300), source, date });
    });
  }

  const sliced = results.slice(0, count);

  return {
    query,
    type:    isNews ? 'news' : 'web',
    sort:    args.sort || 'relevance',
    count:   sliced.length,
    note:    'Baidu URLs may be redirect links (/link?url=...). Use news-to-markdown to resolve and extract content.',
    results: sliced,
  };
}
