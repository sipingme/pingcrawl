/* @meta
{
  "name": "36kr/search",
  "description": "搜索 36氪 文章，支持按时间/综合排序和分页",
  "domain": "36kr.com",
  "args": {
    "query":  {"required": true,  "description": "搜索关键词"},
    "count":  {"required": false, "description": "返回数量（默认 10，最多 50）"},
    "sort":   {"required": false, "description": "排序: time（最新）| relevance（综合），默认 relevance"},
    "page":   {"required": false, "description": "页码（默认 1）"}
  },
  "readOnly": true,
  "example": "bws 36kr/search \"ai search\" --sort time --count 3"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws 36kr/search <keyword>' };

  const count = Math.min(parseInt(args.count) || 10, 50);
  const page  = parseInt(args.page) || 1;
  // 36kr API sort 参数: 1 = 时间降序, 0 = 综合相关度
  const sort  = (args.sort === 'time') ? 1 : 0;

  const params = new URLSearchParams({
    per_page: String(count),
    page:     String(page),
    keyword:  args.query,
    sort:     String(sort),
  });

  const resp = await fetch(
    'https://36kr.com/api/search-column/mainsite?' + params,
    { credentials: 'include' }
  );

  if (!resp.ok) {
    return {
      error: 'HTTP ' + resp.status,
      hint:  '请在 OpenClaw 中打开 36kr.com',
    };
  }

  let data;
  try {
    data = await resp.json();
  } catch (_) {
    return { error: 'Failed to parse response', hint: '36kr API 结构可能已更新' };
  }

  if (!data || data.code !== 0 || !data.data) {
    return { error: data.message || 'No data returned', hint: '尝试其他关键词' };
  }

  const fmtTime = (ts) => {
    if (!ts) return '';
    // 支持 Unix 时间戳（秒/毫秒）和 ISO 字符串
    const d = typeof ts === 'number'
      ? new Date(ts > 1e10 ? ts : ts * 1000)
      : new Date(ts);
    return isNaN(d) ? String(ts) : d.toISOString().replace('T', ' ').slice(0, 16);
  };

  const offset = (page - 1) * count;
  const items = (data.data.items || []).map((item, i) => ({
    rank:         i + 1 + offset,
    id:           item.id || '',
    title:        item.title || '',
    summary:      (item.summary || item.description || '').substring(0, 300),
    author:       item.author || item.user?.name || '',
    published_at: fmtTime(item.published_at || item.created_at),
    url:          'https://36kr.com/p/' + item.id,
    cover:        item.cover || '',
    views:        item.views_count    || 0,
    comments:     item.comments_count || 0,
    likes:        item.likes_count    || 0,
  }));

  return {
    query:    args.query,
    sort:     args.sort || 'relevance',
    page,
    count:    items.length,
    total:    data.data.total || null,
    has_more: data.data.items?.length === count,
    items,
  };
}
