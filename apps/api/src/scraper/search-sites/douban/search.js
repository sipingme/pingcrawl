/* @meta
{
  "name": "douban/search",
  "description": "豆瓣综合搜索（影视/书籍/音乐），需要登录，返回类型/评分/简介",
  "domain": "www.douban.com",
  "args": {
    "query": {"required": true, "description": "搜索关键词，如 三体、肖申克的救赎"}
  },
  "readOnly": true,
  "example": "bws site douban/search \"三体\""
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws site douban/search <keyword>' };

  const q = encodeURIComponent(args.query);
  let resp, usedFallback = false;

  try {
    resp = await fetch('https://www.douban.com/j/search_suggest?q=' + q, { credentials: 'include' });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
  } catch (e) {
    try {
      resp = await fetch('/j/subject_suggest?q=' + q, { credentials: 'include' });
      usedFallback = true;
    } catch (e2) {
      return { error: 'Search failed: ' + e2.message, hint: '请先在 OpenClaw 浏览器中打开 www.douban.com 并登录' };
    }
  }
  if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: '请登录豆瓣' };

  const d = await resp.json();

  if (usedFallback) {
    const items = (Array.isArray(d) ? d : []).map((c, i) => ({
      rank: i + 1, id: c.id,
      type: c.type === 'movie' ? 'movie' : c.type === 'b' ? 'book' : c.type || 'unknown',
      title: c.title, subtitle: c.sub_title || '',
      year: c.year || null, url: c.url,
    }));
    return { query: args.query, count: items.length, results: items, note: '有限结果（仅影视/书籍），完整搜索请先访问 www.douban.com' };
  }

  const results = (d.cards || []).map((c, i) => {
    const id = c.url?.match(/subject\/(\d+)/)?.[1] || null;
    const ratingMatch = c.card_subtitle?.match(/([\d.]+)分/);
    return {
      rank: i + 1, id, type: c.type || 'unknown',
      title: c.title, subtitle: c.abstract || '',
      rating: ratingMatch ? parseFloat(ratingMatch[1]) : null,
      info: c.card_subtitle || '', year: c.year || null,
      url: c.url,
    };
  });

  return { query: args.query, count: results.length, results, suggestions: d.words || [] };
}
