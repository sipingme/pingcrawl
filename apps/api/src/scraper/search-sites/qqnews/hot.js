/* @meta
{
  "name": "qqnews/hot",
  "description": "腾讯新闻热榜",
  "domain": "news.qq.com",
  "args": {
    "count": {"required": false, "description": "返回数量 (默认 20, 最多 50)"}
  },
  "readOnly": true,
  "example": "bws qqnews/hot"
}
*/

async function(args) {
  const maxCount = Math.min(parseInt(args.count) || 20, 50);

  const resp = await fetch('https://r.inews.qq.com/gw/event/hot_ranking_list?page_size=50', {
    credentials: 'include'
  });

  if (!resp.ok) {
    return {error: 'HTTP ' + resp.status, hint: 'Open news.qq.com in browser first'};
  }

  let data;
  try {
    data = await resp.json();
  } catch (e) {
    return {error: 'Failed to parse response', hint: 'QQ News API may have changed'};
  }

  if (!data || !data.idlist || !data.idlist[0] || !data.idlist[0].newslist) {
    return {error: 'No data returned', hint: 'QQ News API may have changed'};
  }

  const list = data.idlist[0].newslist.slice(1, maxCount + 1);
  const items = list.map((item, i) => ({
    rank: i + 1,
    id: item.id,
    title: item.title || '',
    desc: item.abstract || '',
    cover: item.miniProShareImage || '',
    source: item.source || '',
    hot: item.hotEvent?.hotScore || 0,
    url: 'https://new.qq.com/rain/a/' + item.id,
    mobileUrl: 'https://view.inews.qq.com/k/' + item.id
  }));

  return {
    count: items.length,
    items
  };
}
