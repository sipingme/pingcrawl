/* @meta
{
  "name": "netease/search",
  "description": "网易新闻文章搜索，支持按时间排序，无需登录",
  "domain": "www.163.com",
  "args": {
    "query":  {"required": true,  "description": "搜索关键词"},
    "count":  {"required": false, "description": "返回数量（默认 10，最多 50）"},
    "sort":   {"required": false, "description": "排序: time（按发布时间降序）| relevance（综合，默认）"},
    "page":   {"required": false, "description": "页码（默认 1）"}
  },
  "readOnly": true,
  "example": "bws netease/search \"ai search\" --sort time --count 3"
}
*/

async function(args) {
  if (!args.query) return { error: 'query is required', hint: 'Usage: bws netease/search <keyword>' };

  const query     = args.query;
  const count     = Math.min(parseInt(args.count) || 10, 50);
  const page      = Math.max(parseInt(args.page) || 1, 1);
  const sortTime  = (args.sort === 'time');

  // 获取足够多的结果以便客户端按时间排序（sort=time 时多取一页）
  const fetchSize = sortTime ? Math.min(count * 2, 50) : count;

  const params = new URLSearchParams({
    query:      query,
    size:       String(fetchSize),
    from:       'wap',
    needPcUrl:  'true',
  });
  if (page > 1) params.set('page', String(page - 1));

  const resp = await fetch(
    'https://gw.m.163.com/nc/api/v1/pc-wap/search?' + params,
    {
      credentials: 'include',
      headers: {
        'Referer': 'https://m.163.com/search?keyword=' + encodeURIComponent(query),
      },
    }
  );

  if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: '请在 OpenClaw 中打开 www.163.com' };

  const data = await resp.json();
  if (data.code !== 0) return { error: 'API error code=' + data.code };

  const strip = (s) => (s || '').replace(/<[^>]*>/g, '').trim();

  let results = (data.data?.result || []).map((item, i) => ({
    rank:     i + 1,
    docid:    item.docid || '',
    title:    strip(item.title || ''),
    summary:  strip(item.content || '').substring(0, 300),
    source:   item.source || '',
    tags:     (item.tag || []).join(', '),
    cover:    item.imgurl || '',
    comments: item.replyCount || 0,
    pub_time: item.ptime || '',
    url:      item.pcUrl || ('https://www.163.com/dy/article/' + item.docid + '.html'),
  })).filter((r) => r.title);

  // sort=time: 按 ptime 降序排，取前 count 条
  if (sortTime) {
    results.sort((a, b) => {
      const ta = a.pub_time ? new Date(a.pub_time).getTime() : 0;
      const tb = b.pub_time ? new Date(b.pub_time).getTime() : 0;
      return tb - ta;
    });
  }

  const sliced = results.slice(0, count).map((r, i) => ({ ...r, rank: i + 1 }));

  return {
    query,
    sort:     args.sort || 'relevance',
    page,
    total:    data.data?.total || 0,
    has_more: !!(data.data?.has_more),
    count:    sliced.length,
    items:    sliced,
  };
}
