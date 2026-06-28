/* @meta
{
  "name": "imdb/search",
  "description": "IMDb 影视搜索，无需登录，调用官方 Suggest API，返回类型/年份/评分",
  "domain": "www.imdb.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词（英文/中文均可）"},
    "count": {"required": false, "description": "返回数量（默认 8，最多 20）"}
  },
  "readOnly": true,
  "example": "bws site imdb/search \"Inception\" --count 5"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws site imdb/search <title>' };

  const max = Math.min(parseInt(args.count) || 8, 20);
  const q   = args.query.trim().toLowerCase().replace(/\s+/g, '_');

  // IMDb 官方 suggest API（公开，无需 Auth）
  const url  = 'https://sg.media-imdb.com/suggestion/' + encodeURIComponent(q[0]) + '/' + encodeURIComponent(q) + '.json';
  const resp = await fetch(url, { credentials: 'omit' });
  if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: '请在 OpenClaw 浏览器中打开 imdb.com' };

  const d = await resp.json();
  const results = (d.d || []).slice(0, max).map((item, i) => {
    const isTitle = item.qid ? item.qid.startsWith('tt') : (item.id || '').startsWith('tt');
    const id      = item.id || '';
    return {
      rank:     i + 1,
      id,
      type:     item.q || (isTitle ? 'title' : 'person'),
      title:    item.l || '',
      year:     item.y || null,
      rating:   item.ir ? parseFloat(item.ir) : null,
      stars:    item.s || '',     // 主演
      image:    item.i ? item.i.imageUrl : null,
      url:      id.startsWith('tt') ? 'https://www.imdb.com/title/' + id + '/'
              : id.startsWith('nm') ? 'https://www.imdb.com/name/' + id + '/'
              : 'https://www.imdb.com/' + id,
    };
  });

  return { query: args.query, count: results.length, results };
}
