/* @meta
{
  "name": "stackoverflow/search",
  "description": "Stack Overflow 问题搜索，无需登录，调用官方 API，返回标题/答案数/评分/标签",
  "domain": "stackoverflow.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词"},
    "count": {"required": false, "description": "返回数量（默认 10，最多 50）"}
  },
  "readOnly": true,
  "example": "bws site stackoverflow/search \"python async await\" --count 5"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws site stackoverflow/search <keyword>' };

  const count = Math.min(parseInt(args.count) || 10, 50);
  const url = 'https://api.stackexchange.com/2.3/search?order=desc&sort=relevance&intitle='
    + encodeURIComponent(args.query)
    + '&site=stackoverflow&pagesize=' + count;

  const resp = await fetch(url);
  if (!resp.ok) return { error: 'HTTP ' + resp.status };

  const data = await resp.json();
  if (data.error_id) return { error: data.error_name, message: data.error_message };

  const items = data.items || [];
  return {
    query:           args.query,
    count:           items.length,
    has_more:        data.has_more,
    quota_remaining: data.quota_remaining,
    questions: items.map(q => ({
      id:            q.question_id,
      title:         q.title,
      url:           q.link,
      score:         q.score,
      answers:       q.answer_count,
      views:         q.view_count,
      tags:          q.tags,
      author:        q.owner?.display_name,
      is_answered:   q.is_answered,
      created:       new Date(q.creation_date * 1000).toISOString().slice(0, 10),
      last_activity: new Date(q.last_activity_date * 1000).toISOString().slice(0, 10),
    })),
  };
}
