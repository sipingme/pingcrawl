/* @meta
{
  "name": "juejin/search",
  "description": "掘金技术文章搜索，支持按时间排序，无需登录",
  "domain": "juejin.cn",
  "args": {
    "query":  {"required": true,  "description": "搜索关键词"},
    "count":  {"required": false, "description": "返回数量（默认 10，最多 50）"},
    "sort":   {"required": false, "description": "排序: time（按发布时间降序）| relevance（综合，默认）"},
    "cursor": {"required": false, "description": "分页游标（默认 0，从上一次返回的 cursor 取值）"}
  },
  "readOnly": true,
  "example": "bws juejin/search \"ai search\" --sort time --count 3"
}
*/

async function(args) {
  if (!args.query) return { error: 'query is required', hint: 'Usage: bws juejin/search <keyword>' };

  const query    = args.query;
  const count    = Math.min(parseInt(args.count) || 10, 50);
  const sortTime = (args.sort === 'time');
  const cursor   = args.cursor || '0';

  // sort=time 时多取一些以保证排序后有足够结果
  const fetchLimit = sortTime ? Math.min(count * 3, 50) : count;

  const params = new URLSearchParams({
    query:       query,
    id_type:     '0',
    cursor:      cursor,
    limit:       String(fetchLimit),
    search_type: '0',   // 0 = 文章
    sort_type:   '0',   // 服务端排序无实质差异，客户端按 ctime 排序
  });

  const resp = await fetch(
    'https://api.juejin.cn/search_api/v1/search?' + params,
    {
      credentials: 'include',
      headers: {
        'Referer': 'https://juejin.cn/search?query=' + encodeURIComponent(query),
      },
    }
  );

  if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: '请在 OpenClaw 中打开 juejin.cn' };

  let data;
  try {
    data = await resp.json();
  } catch (e) {
    return { error: 'Failed to parse response', hint: '掘金 API 可能已变更' };
  }

  if (data.err_no !== 0) return { error: 'API error: ' + data.err_msg };

  const fmtTime = (ts) => {
    if (!ts) return '';
    return new Date(ts * 1000).toISOString().replace('T', ' ').slice(0, 19);
  };

  let results = (data.data || [])
    .filter((item) => item.result_type === 2)   // result_type=2 为文章
    .map((item) => {
      const rm  = item.result_model || {};
      const ai  = rm.article_info  || {};
      const au  = rm.author_user_info || {};
      const cat = rm.category || {};
      const tags = (rm.tags || []).map((t) => t.tag_name).filter(Boolean);
      return {
        article_id: rm.article_id || '',
        title:      ai.title || '',
        summary:    (ai.brief_content || '').substring(0, 200),
        author:     au.user_name || '',
        category:   cat.category_name || '',
        tags:       tags.join(', '),
        views:      ai.view_count || 0,
        likes:      ai.digg_count || 0,
        collects:   ai.collect_count || 0,
        comments:   ai.comment_count || 0,
        pub_time:   fmtTime(ai.ctime),
        _ctime:     parseInt(ai.ctime || 0),
        url:        'https://juejin.cn/post/' + (rm.article_id || ''),
      };
    })
    .filter((r) => r.title);

  // sort=time: 按发布时间降序，取前 count 条
  if (sortTime) {
    results.sort((a, b) => b._ctime - a._ctime);
  }

  const sliced = results.slice(0, count).map((r, i) => {
    const { _ctime, ...rest } = r;
    return { rank: i + 1, ...rest };
  });

  return {
    query,
    sort:     args.sort || 'relevance',
    next_cursor: data.cursor || '',
    count:    sliced.length,
    items:    sliced,
  };
}
