/* @meta
{
  "name": "douban/comments",
  "description": "获取豆瓣影视短评，需要登录，返回用户/评分/内容/点赞数",
  "domain": "movie.douban.com",
  "args": {
    "id":    {"required": true,  "description": "豆瓣条目 ID，如 1292052"},
    "sort":  {"required": false, "description": "排序：new_score（默认，热门）或 time（最新）"},
    "count": {"required": false, "description": "返回数量（默认 20，最多 50）"}
  },
  "readOnly": true,
  "example": "bws site douban/comments 1292052 --sort new_score --count 10"
}
*/

async function(args) {
  if (!args.id) return { error: 'Missing argument: id', hint: 'Usage: bws site douban/comments <subjectId>' };

  const id    = String(args.id).trim();
  const sort  = args.sort || 'new_score';
  const count = Math.min(parseInt(args.count) || 20, 50);
  if (sort !== 'new_score' && sort !== 'time') return { error: 'sort 必须为 new_score 或 time' };

  const url  = 'https://movie.douban.com/j/subject/' + id + '/comments?start=0&limit=' + count + '&status=P&sort=' + sort;
  const resp = await fetch(url, { credentials: 'include' });
  if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: '请登录豆瓣' };

  const d = await resp.json();
  if (d.retcode !== 1 || !d.result) return { error: '获取短评失败', hint: '请检查 ID 或登录状态' };

  const ratingMap = { '1': '很差', '2': '较差', '3': '还行', '4': '推荐', '5': '力荐' };

  const comments = (d.result.normal || []).map(c => ({
    id:           c.id,
    author:       c.user?.name || '',
    author_id:    c.user?.path?.match(/people\/([^/]+)/)?.[1] || '',
    rating:       c.rating ? parseInt(c.rating) : null,
    rating_label: c.rating_word || ratingMap[c.rating] || '',
    content:      c.content || '',
    votes:        c.votes || 0,
    date:         c.time || '',
  }));

  return { subject_id: id, sort, total: d.result.total_num || 0, count: comments.length, comments };
}
