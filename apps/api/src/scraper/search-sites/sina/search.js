/* @meta
{
  "name": "sina/search",
  "description": "新浪新闻文章搜索，按时间降序，无需登录",
  "domain": "news.sina.com.cn",
  "args": {
    "query": {"required": true,  "description": "搜索关键词"},
    "count": {"required": false, "description": "返回数量（默认 10，最多 50）"},
    "type":  {"required": false, "description": "内容类型: news（新闻，默认）| all（全部）"},
    "page":  {"required": false, "description": "页码（默认 1）"}
  },
  "readOnly": true,
  "example": "bws sina/search \"ai search\" --count 3"
}
*/

async function(args) {
  if (!args.query) return { error: 'query is required', hint: 'Usage: bws sina/search <keyword>' };

  const query = args.query;
  const count = Math.min(parseInt(args.count) || 10, 50);
  const page  = Math.max(parseInt(args.page) || 1, 1);
  const type  = args.type || 'news';

  // API 默认每页返回 15 条，按发布时间降序
  // num 参数不生效，固定返回 15，用客户端截取
  const url = 'https://search.sina.com.cn/api/search?' + new URLSearchParams({
    q:    query,
    type: type === 'all' ? 'all' : 'news',
    page: String(page),
    num:  '15',
  });

  const resp = await fetch(url, {
    credentials: 'include',
    headers: {
      'Referer': 'https://news.sina.com.cn/',
    },
  });

  if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: '请在 OpenClaw 中打开 news.sina.com.cn' };

  let data;
  try {
    data = await resp.json();
  } catch (e) {
    return { error: 'Failed to parse response', hint: 'Sina API 可能已变更' };
  }

  if (data.code !== 0) return { error: 'API error code=' + data.code, message: data.message };

  const strip = (s) => (s || '').replace(/<[^>]*>/g, '').trim();

  const fmtTime = (ts) => {
    if (!ts) return '';
    const d = new Date(ts * 1000);
    return d.toISOString().replace('T', ' ').slice(0, 19);
  };

  const items = (data.data?.list || [])
    .slice(0, count)
    .map((item, i) => ({
      rank:    i + 1,
      title:   strip(item.title || ''),
      summary: strip(item.intro || item.searchSummary || '').substring(0, 300),
      source:  item.media_show || '',
      pub_time: fmtTime(item.ctime),
      time_ago: item.dataTime || item.time || '',
      url:     item.url || '',
    }))
    .filter((r) => r.title);

  return {
    query,
    type,
    page,
    total:   data.data?.total || 0,
    count:   items.length,
    note:    '结果已按发布时间降序排列（最新在前）',
    items,
  };
}
