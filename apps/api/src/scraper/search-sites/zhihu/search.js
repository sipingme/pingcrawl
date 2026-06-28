/* @meta
{
  "name": "zhihu/search",
  "description": "搜索知乎内容（文章、回答、问题），支持按时间/热度排序和内容类型过滤",
  "domain": "www.zhihu.com",
  "args": {
    "query":  {"required": true,  "description": "搜索关键词"},
    "count":  {"required": false, "description": "返回数量（默认 10，最多 20）"},
    "sort":   {"required": false, "description": "排序: time（最新）| relevance（相关度），默认 relevance"},
    "type":   {"required": false, "description": "内容类型: all（全部）| article（专栏文章）| answer（回答）| question（问题），默认 all"},
    "offset": {"required": false, "description": "分页偏移（默认 0）"}
  },
  "readOnly": true,
  "example": "bws zhihu/search \"ai search\" --sort time --type article --count 3"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws zhihu/search <keyword>' };

  const count  = Math.min(parseInt(args.count) || 10, 20);
  const offset = parseInt(args.offset) || 0;
  const sortByTime = (args.sort === 'time');

  // 知乎搜索 type 参数映射
  // general = 综合, content = 内容, article = 专栏, answer = 回答, question = 问题
  const typeMap = {
    all:      'general',
    article:  'article',
    answer:   'answer',
    question: 'question',
  };
  const zhihuType = typeMap[args.type] || 'general';

  const params = new URLSearchParams({
    q:           args.query,
    t:           zhihuType,
    offset:      String(offset),
    limit:       String(count),
    correction:  '1',
    ...(sortByTime ? { sort_by: 'created_time' } : {})
  });

  const resp = await fetch(
    'https://www.zhihu.com/api/v4/search_v3?' + params,
    { credentials: 'include' }
  );

  if (!resp.ok) {
    return {
      error: 'HTTP ' + resp.status,
      hint: resp.status === 401
        ? '请在 OpenClaw 中登录知乎：openclaw browser open https://www.zhihu.com'
        : '请求失败，请检查网络',
    };
  }

  const data = await resp.json();

  const strip = (html) => (html || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .trim();

  const fmtTime = (ts) => ts
    ? new Date(ts * 1000).toISOString().replace('T', ' ').slice(0, 16)
    : '';

  const results = (data.data || [])
    .filter(item => item.type === 'search_result')
    .map((item, i) => {
      const obj = item.object || {};
      const q   = obj.question || {};
      const type = obj.type || '';

      const url = type === 'answer'
        ? 'https://www.zhihu.com/question/' + q.id + '/answer/' + obj.id
        : type === 'article'
        ? 'https://zhuanlan.zhihu.com/p/' + obj.id
        : 'https://www.zhihu.com/question/' + (obj.id || q.id);

      return {
        rank:           i + 1 + offset,
        type,
        id:             obj.id || '',
        title:          strip(obj.title || q.name || ''),
        excerpt:        strip(obj.excerpt || '').substring(0, 300),
        url,
        author:         obj.author?.name || '',
        author_url:     obj.author?.url_token
          ? 'https://www.zhihu.com/people/' + obj.author.url_token
          : '',
        voteup_count:   obj.voteup_count   || 0,
        comment_count:  obj.comment_count  || 0,
        created_time:   fmtTime(obj.created_time),
        updated_time:   fmtTime(obj.updated_time),
        // 回答专用
        ...(type === 'answer' && {
          question_id:    q.id    || '',
          question_title: strip(q.name || ''),
        }),
      };
    });

  return {
    query:    args.query,
    sort:     args.sort || 'relevance',
    type:     args.type || 'all',
    offset,
    count:    results.length,
    has_more: !data.paging?.is_end,
    results,
  };
}
