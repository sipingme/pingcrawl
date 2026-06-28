/* @meta
{
  "name": "infoq/search",
  "description": "InfoQ 技术文章搜索，支持按时间排序和时间范围过滤，无需登录",
  "domain": "www.infoq.cn",
  "args": {
    "query":  {"required": true,  "description": "搜索关键词"},
    "count":  {"required": false, "description": "返回数量（默认 10，最多 50）"},
    "sort":   {"required": false, "description": "排序: time（最新，默认）| relevance（综合相关度）"},
    "days":   {"required": false, "description": "时间范围: 1（一天）| 7（一周）| 30（一月）| 0（不限，默认）"},
    "page":   {"required": false, "description": "页码（默认 1）"}
  },
  "readOnly": true,
  "example": "bws infoq/search \"ai search\" --sort time --count 3"
}
*/

async function(args) {
  if (!args.query) return { error: 'query is required', hint: 'Usage: bws infoq/search <keyword>' };

  const query = args.query;
  const count = Math.min(parseInt(args.count) || 10, 50);
  const page  = Math.max(parseInt(args.page) || 1, 1);
  // sort=1 = 最新（默认），sort=0 = 综合
  const sort  = (args.sort === 'relevance') ? 0 : 1;
  // range: 0=不限, 1=最近一天, 2=最近一周, 3=最近一月
  const daysMap = { '1': 1, '7': 2, '30': 3 };
  const range = daysMap[String(args.days)] || 0;

  const body = {
    q:     query,
    t:     0,       // 0 = 全部类型
    s:     count,
    p:     page,
    st:    0,
    sort,
    range,
  };

  const resp = await fetch('https://s.geekbang.org/api/gksearch/search', {
    method:      'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'Referer':      'https://s.geekbang.org/search/c=0/k=' + encodeURIComponent(query) + '/t=',
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: '请在 OpenClaw 中打开 www.infoq.cn' };

  let data;
  try {
    data = await resp.json();
  } catch (e) {
    return { error: 'Failed to parse response', hint: 'InfoQ API 可能已变更' };
  }

  if (data.code !== 0) return { error: 'API error: ' + JSON.stringify(data.error) };

  const strip = (s) => (s || '').replace(/<[^>]+>/g, '').trim();

  const fmtTime = (ts) => {
    if (!ts) return '';
    return new Date(ts * 1000).toISOString().replace('T', ' ').slice(0, 19);
  };

  // source_type: 1 = 编辑文章(infoq.cn/article/), 2 = 作者投稿(xie.infoq.cn/article/)
  const buildUrl = (item) => {
    if (item.content_url) return item.content_url;
    const base = item.source_type === 2 ? 'https://xie.infoq.cn' : 'https://www.infoq.cn';
    return base + '/article/' + (item.out_id || item.id);
  };

  const items = (data.data?.list || []).slice(0, count).map((item, i) => ({
    rank:     i + 1,
    id:       item.out_id || item.id || '',
    title:    strip(item.title || item.static_title || ''),
    summary:  strip(item.summary || item.simple_content || '').substring(0, 300),
    author:   (item.author || []).map((a) => (typeof a === 'string' ? a : a.nickname || '')).join(', '),
    source:   item.sub_source || '',
    tags:     (item.weight_tags || []).join(', '),
    pub_time: fmtTime(item.release_time),
    type:     item.source_type === 2 ? 'community' : 'editorial',
    url:      buildUrl(item),
  })).filter((r) => r.title);

  return {
    query,
    sort:    args.sort || 'time',
    days:    args.days || 0,
    page,
    total:   data.data?.total || 0,
    count:   items.length,
    items,
  };
}
