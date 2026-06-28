/* @meta
{
  "name": "thepaper/search",
  "description": "澎湃新闻文章搜索，支持按时间/相关性排序",
  "domain": "www.thepaper.cn",
  "args": {
    "query":  {"required": true,  "description": "搜索关键词"},
    "count":  {"required": false, "description": "返回数量（默认 10，最多 50）"},
    "sort":   {"required": false, "description": "排序: time（最新）| relevance（综合，默认）"},
    "page":   {"required": false, "description": "页码（默认 1）"}
  },
  "readOnly": true,
  "example": "bws thepaper/search \"ai agent\" --sort time --count 3"
}
*/

async function(args) {
  if (!args.query) return { error: 'query is required', hint: 'Usage: bws thepaper/search <keyword>' };

  const query     = args.query;
  const count     = Math.min(parseInt(args.count) || 10, 50);
  const page      = parseInt(args.page) || 1;
  const orderType = (args.sort === 'time') ? 1 : 0;

  const resp = await fetch('https://api.thepaper.cn/search/web/news', {
    method:      'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'Client-Type':  '1',
      'Origin':       'https://www.thepaper.cn',
      'Referer':      'https://www.thepaper.cn/searchResult?keyword=' + encodeURIComponent(query),
    },
    body: JSON.stringify({
      word:       query,
      orderType,
      pageNum:    page,
      pageSize:   count,
      searchType: 1,
    }),
  });

  if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: '请在 OpenClaw 中打开 www.thepaper.cn' };

  const data = await resp.json();
  if (data.code !== 200) return { error: data.message || 'API error ' + data.code };

  const strip = (s) => (s || '').replace(/<[^>]*>/g, '').trim();
  const offset = (page - 1) * count;

  const items = (data.data?.list || []).slice(0, count).map((r, i) => ({
    rank:     i + 1 + offset,
    id:       r.contId || '',
    title:    strip(r.name || ''),
    summary:  strip(r.summary || '').substring(0, 300),
    channel:  (r.nodeInfo?.name) || '',
    tags:     (r.tagList || []).map((t) => t.name || t).join(', '),
    cover:    r.pic || r.smallPic || '',
    pub_time: r.pubTimeNew || r.pubTime || '',
    url:      r.link
      ? (r.link.startsWith('http') ? r.link : 'https://www.thepaper.cn' + r.link)
      : 'https://www.thepaper.cn/newsDetail_forward_' + r.contId,
  }));

  return {
    query,
    sort:    args.sort || 'relevance',
    page,
    total:   data.data?.total || 0,
    has_next: !!(data.data?.hasNext),
    count:   items.length,
    items,
  };
}
