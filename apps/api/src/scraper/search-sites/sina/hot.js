/* @meta
{
  "name": "sina/hot",
  "description": "新浪新闻热榜",
  "domain": "news.sina.com.cn",
  "args": {
    "type": {"required": false, "description": "分类: all/china/world/society/sports/finance/ent/tech/mil (默认 all)"},
    "count": {"required": false, "description": "返回数量 (默认 20, 最多 50)"}
  },
  "readOnly": true,
  "example": "bws sina/hot tech"
}
*/

async function(args) {
  const typeMap = {
    'all': {www: 'news', params: 'www_www_all_suda_suda'},
    'china': {www: 'news', params: 'news_china_suda'},
    'world': {www: 'news', params: 'news_world_suda'},
    'society': {www: 'news', params: 'news_society_suda'},
    'sports': {www: 'sports', params: 'sports_suda'},
    'finance': {www: 'finance', params: 'finance_0_suda'},
    'ent': {www: 'ent', params: 'ent_suda'},
    'tech': {www: 'tech', params: 'tech_news_suda'},
    'mil': {www: 'news', params: 'news_mil_suda'}
  };

  const type = args.type || 'all';
  const config = typeMap[type] || typeMap['all'];
  const maxCount = Math.min(parseInt(args.count) || 20, 50);

  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const dateStr = '' + year + month + day;

  const url = 'https://top.' + config.www + '.sina.com.cn/ws/GetTopDataList.php?top_type=day&top_cat=' + config.params + '&top_time=' + dateStr + '&top_show_num=50';

  const resp = await fetch(url, {credentials: 'include'});

  if (!resp.ok) {
    return {error: 'HTTP ' + resp.status, hint: 'Open news.sina.com.cn in browser first'};
  }

  let text;
  try {
    text = await resp.text();
  } catch (e) {
    return {error: 'Failed to fetch response', hint: 'Sina API may have changed'};
  }

  // Parse JSONP: var data = {...};
  let data;
  try {
    const prefix = 'var data = ';
    if (!text.startsWith(prefix)) {
      return {error: 'Invalid response format', hint: 'Sina API may have changed'};
    }
    let jsonStr = text.slice(prefix.length).trim();
    if (jsonStr.endsWith(';')) jsonStr = jsonStr.slice(0, -1);
    data = JSON.parse(jsonStr);
  } catch (e) {
    return {error: 'Failed to parse response', hint: 'Sina API may have changed'};
  }

  if (!data || !data.data) {
    return {error: 'No data returned', hint: 'Sina API may have changed'};
  }

  const items = data.data.slice(0, maxCount).map((item, i) => ({
    rank: i + 1,
    id: item.id,
    title: item.title || '',
    source: item.media || '',
    hot: parseFloat((item.top_num || '0').replace(/,/g, '')),
    time: (item.create_date || '') + ' ' + (item.create_time || ''),
    url: item.url || ''
  }));

  return {
    type: type,
    count: items.length,
    items
  };
}
