/* @meta
{
  "name": "v2ex/search",
  "description": "V2EX 帖子搜索（基于 SoV2EX），支持按时间排序，无需登录",
  "domain": "v2ex.com",
  "args": {
    "query":  {"required": true,  "description": "搜索关键词"},
    "count":  {"required": false, "description": "返回数量（默认 10，最多 50）"},
    "sort":   {"required": false, "description": "排序: time（按发布时间降序）| relevance（综合相关度，默认）"},
    "from":   {"required": false, "description": "翻页偏移量（默认 0）"}
  },
  "readOnly": true,
  "example": "bws v2ex/search \"ai search\" --sort time --count 3"
}
*/

async function(args) {
  if (!args.query) return { error: 'query is required', hint: 'Usage: bws v2ex/search <keyword>' };

  const query = args.query;
  const count = Math.min(parseInt(args.count) || 10, 50);
  const from  = Math.max(parseInt(args.from) || 0, 0);
  const sort  = args.sort || 'relevance';

  // SoV2EX — V2EX 官方推荐的站内搜索引擎
  const params = new URLSearchParams({
    q:    query,
    size: String(count),
    from: String(from),
  });
  if (sort === 'time') params.set('sort', 'created');

  const resp = await fetch(
    'https://www.sov2ex.com/api/search?' + params,
    {
      credentials: 'include',
      headers: {
        'Referer': 'https://www.sov2ex.com/?q=' + encodeURIComponent(query),
      },
    }
  );

  if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: '请在 OpenClaw 中打开 v2ex.com' };

  let data;
  try {
    data = await resp.json();
  } catch (e) {
    return { error: 'Failed to parse response', hint: 'SoV2EX API 可能已变更' };
  }

  const strip = (s) => (s || '').replace(/<[^>]+>/g, '').trim();

  const fmtTime = (s) => {
    if (!s) return '';
    try {
      return new Date(s).toISOString().replace('T', ' ').slice(0, 19);
    } catch (e) {
      return s;
    }
  };

  const items = (data.hits || []).map((hit, i) => {
    const src  = hit._source || {};
    const hl   = hit.highlight || {};
    // sort[0] 是发布时间 ms 时间戳（sort=created 时有值）
    const sortTs = hit.sort?.[0];
    const pubTime = sortTs
      ? new Date(sortTs).toISOString().replace('T', ' ').slice(0, 19)
      : fmtTime(src.created);

    // highlight.content[] 包含命中片段，去除 <em> 标签
    const snippet = strip((hl.content || [])[0] || src.content || '').substring(0, 300);

    return {
      rank:     i + 1,
      topic_id: hit._id || '',
      title:    strip(src.title || ''),
      snippet,
      author:   src.member || '',
      replies:  src.replies || 0,
      pub_time: pubTime,
      url:      'https://v2ex.com/t/' + (hit._id || ''),
    };
  }).filter((r) => r.title);

  return {
    query,
    sort,
    from,
    total:   data.total || 0,
    count:   items.length,
    note:    sort === 'time' ? '结果按发布时间降序排列' : '结果按相关度排列',
    items,
  };
}
