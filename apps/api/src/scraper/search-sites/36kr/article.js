/* @meta
{
  "name": "36kr/article",
  "description": "36氪文章详情",
  "domain": "36kr.com",
  "args": {
    "id": {"required": true, "description": "文章ID"}
  },
  "readOnly": true,
  "example": "bws 36kr/article 123456789"
}
*/

async function(args) {
  if (!args.id) return {error: 'Missing argument: id', hint: 'Provide an article ID'};

  const resp = await fetch('https://36kr.com/api/post/' + args.id, {
    credentials: 'include'
  });

  if (!resp.ok) {
    return {error: 'HTTP ' + resp.status, hint: 'Article may not exist or 36kr.com needs login'};
  }

  let data;
  try {
    data = await resp.json();
  } catch (e) {
    return {error: 'Failed to parse response', hint: '36kr API may have changed'};
  }

  if (!data || data.code !== 0 || !data.data) {
    return {error: data.message || 'Article not found', hint: 'Check the article ID'};
  }

  const article = data.data;
  return {
    id: article.id,
    title: article.title || '',
    summary: article.summary || '',
    content: article.content || article.text || '',
    author: article.author?.name || article.user?.name || '',
    published_at: article.published_at || article.created_at || '',
    url: 'https://36kr.com/p/' + article.id,
    cover: article.cover || '',
    views: article.views_count || 0,
    comments: article.comments_count || 0,
    likes: article.likes_count || 0,
    tags: (article.tags || []).map(t => t.name || t)
  };
}
