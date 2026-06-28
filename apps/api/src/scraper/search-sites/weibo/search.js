/* @meta
{
  "name": "weibo/search",
  "description": "微博内容搜索，支持按时间排序，需要登录",
  "domain": "weibo.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词"},
    "count": {"required": false, "description": "返回数量（默认 10，最多 20）"},
    "sort":  {"required": false, "description": "排序: time（按发布时间降序）| relevance（综合，默认）"},
    "type":  {"required": false, "description": "内容类型: all（全部，默认）| article（长文章）"},
    "page":  {"required": false, "description": "页码（默认 1）"}
  },
  "readOnly": true,
  "example": "bws weibo/search \"ai search\" --sort time --count 3"
}
*/

async function(args) {
  if (!args.query) return { error: 'query is required', hint: 'Usage: bws weibo/search <keyword>' };

  const query = args.query;
  const count = Math.min(parseInt(args.count) || 10, 20);
  const page  = Math.max(parseInt(args.page) || 1, 1);
  const sort  = args.sort || 'relevance';
  const type  = args.type || 'all';

  // 构造搜索参数
  const params = new URLSearchParams({
    q:     query,
    page:  String(page),
    count: String(count),
  });
  if (sort === 'time') params.set('xsort', 'time');

  // 文章类型搜索使用 article endpoint
  const endpoint = type === 'article'
    ? 'https://weibo.com/ajax/search/article'
    : 'https://weibo.com/ajax/search/weibos';

  const resp = await fetch(endpoint + '?' + params, {
    credentials: 'include',
    headers: {
      'Referer': 'https://weibo.com/search?q=' + encodeURIComponent(query),
      'X-Requested-With': 'XMLHttpRequest',
    },
  });

  if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: '请在 OpenClaw 中打开并登录 weibo.com' };

  let data;
  try {
    data = await resp.json();
  } catch (e) {
    return { error: 'Failed to parse response', hint: 'Weibo API 可能已变更' };
  }

  if (data.ok !== 1) {
    return { error: 'Not logged in (ok=' + data.ok + ')', hint: '请先在 OpenClaw 中登录微博: weibo.com' };
  }

  const strip = (s) => (s || '').replace(/<[^>]+>/g, '').trim();

  // created_at 格式: "Thu Apr 24 10:00:00 +0800 2026"
  const fmtDate = (s) => {
    if (!s) return '';
    try {
      return new Date(s).toISOString().replace('T', ' ').slice(0, 19);
    } catch (e) {
      return s;
    }
  };

  // 微博 URL: m.weibo.cn/status/{id} 兼容性最好
  const buildUrl = (item) => {
    if (item.url) return item.url;
    const uid = item.user?.id || '';
    if (uid) return 'https://m.weibo.cn/status/' + item.id;
    return 'https://weibo.com/';
  };

  const list = data.data?.list || data.data?.statuses || [];

  const items = list.slice(0, count).map((item, i) => ({
    rank:       i + 1,
    id:         String(item.id || ''),
    title:      strip(item.title?.text || item.article_summary?.title || ''),
    text:       strip(item.text || '').substring(0, 300),
    author:     item.user?.screen_name || '',
    author_id:  String(item.user?.id || ''),
    verified:   !!item.user?.verified,
    followers:  item.user?.followers_count || 0,
    pub_time:   fmtDate(item.created_at),
    reposts:    item.reposts_count || 0,
    comments:   item.comments_count || 0,
    likes:      item.attitudes_count || 0,
    url:        buildUrl(item),
  })).filter((r) => r.text || r.title);

  return {
    query,
    sort,
    type,
    page,
    total:   data.data?.total_number || 0,
    count:   items.length,
    items,
  };
}
