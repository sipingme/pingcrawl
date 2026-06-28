/* @meta
{
  "name": "netease/hot",
  "description": "网易新闻热榜",
  "domain": "www.163.com",
  "args": {
    "count": {"required": false, "description": "返回数量 (默认 20, 最多 50)"}
  },
  "readOnly": true,
  "example": "bws netease/hot"
}
*/

async function(args) {
  const maxCount = Math.min(parseInt(args.count) || 20, 50);

  const resp = await fetch('https://m.163.com/fe/api/hot/news/flow', {
    credentials: 'include'
  });

  if (!resp.ok) {
    return {error: 'HTTP ' + resp.status, hint: 'Open www.163.com in browser first'};
  }

  let data;
  try {
    data = await resp.json();
  } catch (e) {
    return {error: 'Failed to parse response', hint: 'Netease API may have changed'};
  }

  if (!data || !data.data || !data.data.list) {
    return {error: 'No data returned', hint: 'Netease API may have changed'};
  }

  const items = data.data.list.slice(0, maxCount).map((item, i) => ({
    rank: i + 1,
    id: item.docid,
    title: item.title || '',
    cover: item.imgsrc || '',
    source: item.source || '',
    time: item.ptime || '',
    url: 'https://www.163.com/dy/article/' + item.docid + '.html',
    mobileUrl: 'https://m.163.com/dy/article/' + item.docid + '.html'
  }));

  return {
    count: items.length,
    items
  };
}
