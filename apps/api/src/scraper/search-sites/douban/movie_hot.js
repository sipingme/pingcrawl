/* @meta
{
  "name": "douban/movie-hot",
  "description": "豆瓣热门影视/剧集，按 tag 筛选，需要登录，返回评分/封面/播放状态",
  "domain": "movie.douban.com",
  "args": {
    "type":  {"required": false, "description": "类型：movie（默认）或 tv"},
    "tag":   {"required": false, "description": "标签（默认 热门）。电影：热门/最新/豆瓣高分/冷门佳片/华语/欧美/韩国/日本；剧集：热门/国产剧/综艺/美剧/日剧/韩剧/日本动画/纪录片"},
    "count": {"required": false, "description": "返回数量（默认 20，最多 50）"}
  },
  "readOnly": true,
  "example": "bws site douban/movie-hot --type movie --tag 豆瓣高分 --count 10"
}
*/

async function(args) {
  const type  = (args.type || 'movie').toLowerCase();
  const tag   = args.tag || '热门';
  const count = Math.min(parseInt(args.count) || 20, 50);
  if (type !== 'movie' && type !== 'tv') return { error: 'type 必须为 movie 或 tv' };

  const url = 'https://movie.douban.com/j/search_subjects?type=' + type
    + '&tag=' + encodeURIComponent(tag)
    + '&page_limit=' + count + '&page_start=0';

  const resp = await fetch(url, { credentials: 'include' });
  if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: '请登录豆瓣' };

  const d = await resp.json();
  if (!d.subjects) return { error: '无数据，请检查 tag 或登录状态' };

  const items = d.subjects.map((s, i) => ({
    rank: i + 1, id: s.id, title: s.title,
    rating: s.rate ? parseFloat(s.rate) : null,
    cover: s.cover, url: s.url,
    playable: s.playable, is_new: s.is_new,
    episodes_info: s.episodes_info || null,
  }));

  const tagsResp = await fetch('https://movie.douban.com/j/search_tags?type=' + type + '&source=index', { credentials: 'include' });
  const availableTags = tagsResp.ok ? ((await tagsResp.json()).tags || []) : [];

  return { type, tag, count: items.length, available_tags: availableTags, items };
}
