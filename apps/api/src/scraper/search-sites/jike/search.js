/* @meta
{
  "name": "jike/search",
  "description": "即刻搜索动态，需要登录，返回内容/作者/话题/点赞数",
  "domain": "web.okjike.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词"},
    "count": {"required": false, "description": "返回数量（默认 20，最多 50）"}
  },
  "readOnly": true,
  "example": "bws site jike/search \"AI agent\" --count 10"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws site jike/search <keyword>' };

  const token = localStorage.getItem('JK_ACCESS_TOKEN');
  if (!token) return {
    error: 'Not logged in',
    hint: '请先在 OpenClaw 浏览器中登录 https://web.okjike.com'
  };

  const limit = Math.min(parseInt(args.count) || 20, 50);
  const headers = { 'Content-Type': 'application/json', 'x-jike-access-token': token };

  const resp = await fetch('https://api.ruguoapp.com/1.0/search/integrate', {
    method: 'POST',
    headers,
    body: JSON.stringify({ keywords: args.query, type: 'ORIGINAL_POST', limit }),
  });
  if (!resp.ok) return { error: 'HTTP ' + resp.status };

  const d = await resp.json();
  const items = Object.values(d.data || {});
  const posts = items
    .filter(i => i.type === 'ORIGINAL_POST')
    .map(p => ({
      id:        p.id,
      content:   (p.content || '').substring(0, 500),
      topic:     p.topic?.content || '',
      author:    p.user?.screenName || '',
      likes:     p.likeCount     || 0,
      comments:  p.commentCount  || 0,
      reposts:   p.repostCount   || 0,
      createdAt: p.createdAt     || '',
      url:       'https://web.okjike.com/post-detail/' + p.id + '/original',
    }));

  return { query: args.query, count: posts.length, posts };
}
