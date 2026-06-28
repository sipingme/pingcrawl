/* @meta
{
  "name": "thepaper/hot",
  "description": "澎湃新闻热榜",
  "domain": "www.thepaper.cn",
  "args": {
    "count": {"required": false, "description": "返回数量 (默认 20, 最多 50)"}
  },
  "readOnly": true,
  "example": "bws thepaper/hot"
}
*/

async function(args) {
  const maxCount = Math.min(parseInt(args.count) || 20, 50);

  const resp = await fetch('https://cache.thepaper.cn/contentapi/wwwIndex/rightSidebar', {
    credentials: 'include'
  });

  if (!resp.ok) {
    return {error: 'HTTP ' + resp.status, hint: 'Open www.thepaper.cn in browser first'};
  }

  let data;
  try {
    data = await resp.json();
  } catch (e) {
    return {error: 'Failed to parse response', hint: 'Thepaper API may have changed'};
  }

  if (!data || !data.data || !data.data.hotNews) {
    return {error: 'No data returned', hint: 'Thepaper API may have changed'};
  }

  const items = data.data.hotNews.slice(0, maxCount).map((item, i) => ({
    rank: i + 1,
    id: item.contId,
    title: item.name || '',
    cover: item.pic || '',
    hot: parseInt(item.praiseTimes) || 0,
    url: 'https://www.thepaper.cn/newsDetail_forward_' + item.contId,
    mobileUrl: 'https://m.thepaper.cn/newsDetail_forward_' + item.contId
  }));

  return {
    count: items.length,
    items
  };
}
