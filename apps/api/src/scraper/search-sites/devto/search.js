/* @meta
{
  "name": "devto/search",
  "description": "Dev.to 文章搜索，无需登录，调用 Algolia API，返回标题/作者/标签/点赞数",
  "domain": "dev.to",
  "args": {
    "query": {"required": true,  "description": "搜索关键词"},
    "count": {"required": false, "description": "返回数量（默认 20，最多 60）"}
  },
  "readOnly": true,
  "example": "bws site devto/search \"rust programming\" --count 10"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws site devto/search <keyword>' };

  const count = Math.min(parseInt(args.count) || 20, 60);

  // Dev.to 使用 Algolia 搜索，API key 为公开只读 key
  const appId  = 'PRSOBFP46H';
  const apiKey = '9aa7d31610cba78851c9b1f63776a9dd';
  const url = `https://${appId}-dsn.algolia.net/1/indexes/Article_production/query?x-algolia-application-id=${appId}&x-algolia-api-key=${apiKey}`;

  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: JSON.stringify({ query: args.query, hitsPerPage: String(count), queryType: 'prefixNone', page: '0' }),
  });
  if (!resp.ok) return { error: 'HTTP ' + resp.status };

  const data = await resp.json();
  const hits = data.hits || [];

  return {
    query: args.query,
    count: hits.length,
    articles: hits.map(a => ({
      title:        a.title,
      url:          a.path ? 'https://dev.to' + a.path : null,
      author:       a.user?.name     || null,
      username:     a.user?.username || null,
      published_at: a.readable_publish_date || null,
      reactions:    a.public_reactions_count || 0,
      comments:     a.comments_count        || 0,
      tags:         a.tag_list || [],
      reading_time: a.reading_time || null,
    })),
  };
}
