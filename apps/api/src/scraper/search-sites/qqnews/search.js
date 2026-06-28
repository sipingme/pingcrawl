/* @meta
{
  "name": "qqnews/search",
  "description": "腾讯新闻文章搜索，返回文章标题、来源、时间和链接",
  "domain": "news.qq.com",
  "args": {
    "query":  {"required": true,  "description": "搜索关键词"},
    "count":  {"required": false, "description": "返回数量（默认 10，最多 50）"},
    "page":   {"required": false, "description": "页码（默认 1，page 参数从 1 开始）"},
    "type":   {"required": false, "description": "内容类型: all（全部，默认）| news（新闻）| video（视频）"}
  },
  "readOnly": true,
  "example": "bws qqnews/search \"ai search\" --count 3"
}
*/

async function(args) {
  if (!args.query) return { error: 'query is required', hint: 'Usage: bws qqnews/search <keyword>' };

  const query  = args.query;
  const count  = Math.min(parseInt(args.count) || 10, 50);
  const page   = Math.max(parseInt(args.page) || 1, 1);

  // 搜索类型映射 → search_type 参数
  const typeMap = { all: 'all', news: 'news', video: 'video' };
  const searchType = typeMap[args.type] || 'all';

  const params = new URLSearchParams({
    query:               query,
    page:                String(page - 1),   // API 从 0 开始
    is_pc:               '1',
    search_count_limit:  String(count),
    search_type:         searchType,
    hippy_custom_version:'25',
    appver:              '15.5_qqnews_7.1.80',
  });

  const resp = await fetch(
    'https://i.news.qq.com/gw/pc_search/result?' + params,
    {
      credentials: 'include',
      headers: {
        'Referer': 'https://news.qq.com/search?q=' + encodeURIComponent(query),
      },
    }
  );

  if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: '请在 OpenClaw 中打开 news.qq.com' };

  const data = await resp.json();

  if (data.ret !== 0) return { error: 'API error ret=' + data.ret };
  if (data.isEmpty) return { query, count: 0, items: [], hint: '未找到结果，请换个关键词' };

  const strip = (s) => (s || '').replace(/<[^>]*>/g, '').trim();

  // secList 包含多种类型分区（新闻、视频、问答等），展平所有 newsList
  const allItems = [];
  for (const sec of (data.secList || [])) {
    const newsList = sec.newsList || [];
    for (const item of newsList) {
      // 跳过非新闻卡片（广告、空占位）
      if (!item || !item.id) continue;

      const title = strip(item.title || item.tlTitle || '');
      if (!title) continue;

      allItems.push({
        rank:     allItems.length + 1,
        id:       item.id,
        title,
        summary:  strip(item.abstract || item.desc || '').substring(0, 300),
        source:   strip(item.source || ''),
        pub_time: item.ctime || item.time || item.pubTime || '',
        cover:    item.thumbnail || item.miniProShareImage || '',
        url:      item.articleUrl
          ? item.articleUrl
          : 'https://new.qq.com/rain/a/' + item.id,
        sec_type: sec.secType || '',
      });

      if (allItems.length >= count) break;
    }
    if (allItems.length >= count) break;
  }

  return {
    query,
    type:     searchType,
    page,
    total:    data.total_num || 0,
    has_more: !!(data.hasMore),
    count:    allItems.length,
    items:    allItems,
  };
}
