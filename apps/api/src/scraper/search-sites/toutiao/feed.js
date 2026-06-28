/* @meta
{
  "name": "toutiao/feed",
  "description": "今日头条分类新闻（支持关键词过滤）",
  "domain": "www.toutiao.com",
  "args": {
    "category": {"required": false, "description": "分类: hot/tech/entertainment/sports/finance/military/world/game/car (默认 hot)"},
    "keyword": {"required": false, "description": "关键词过滤（可选）"},
    "count": {"required": false, "description": "返回数量 (默认 20, 最多 50)"}
  },
  "readOnly": true,
  "example": "bws toutiao/feed tech --keyword AI"
}
*/

async function(args) {
  const categoryMap = {
    'all': '__all__',
    'hot': 'news_hot',
    'tech': 'news_tech',
    'entertainment': 'news_entertainment',
    'sports': 'news_sports',
    'finance': 'news_finance',
    'military': 'news_military',
    'world': 'news_world',
    'game': 'news_game',
    'car': 'news_car',
    'society': 'news_society',
    'fashion': 'news_fashion',
    'travel': 'news_travel',
    'history': 'news_history',
    'food': 'news_food'
  };

  const category = categoryMap[args.category] || categoryMap['hot'];
  const maxCount = Math.min(parseInt(args.count) || 20, 50);
  const keyword = args.keyword ? args.keyword.toLowerCase() : null;

  const resp = await fetch('https://www.toutiao.com/api/pc/feed/?category=' + category + '&max_behot_time=0', {
    credentials: 'include'
  });

  if (!resp.ok) {
    return {error: 'HTTP ' + resp.status, hint: 'Open www.toutiao.com in browser first'};
  }

  let data;
  try {
    data = await resp.json();
  } catch (e) {
    return {error: 'Failed to parse response', hint: 'Toutiao API may have changed'};
  }

  if (!data || !data.data) {
    return {error: 'No data returned', hint: 'Open www.toutiao.com in browser first'};
  }

  const results = [];
  for (const item of data.data) {
    const title = item.title || '';
    const abstract = item.abstract || '';
    const keywords = item.keywords || '';
    const source = item.source || item.media_name || '';

    // Filter by keyword if provided
    if (keyword) {
      const searchText = (title + ' ' + abstract + ' ' + keywords).toLowerCase();
      if (!searchText.includes(keyword)) continue;
    }

    results.push({
      title,
      snippet: abstract.substring(0, 300),
      source,
      time: item.datetime || '',
      url: item.article_url || item.display_url || item.share_url || '',
      tag: item.tag || '',
      hot_value: item.hot || 0,
      comment_count: item.comment_count || 0
    });

    if (results.length >= maxCount) break;
  }

  return {
    category: args.category || 'hot',
    keyword: args.keyword || null,
    count: results.length,
    total_fetched: data.data.length,
    results
  };
}
