/* @meta
{
  "name": "weibo/hot",
  "description": "微博热搜榜",
  "domain": "weibo.com",
  "args": {
    "count": {"required": false, "description": "返回数量 (默认 30, 最多 50)"}
  },
  "readOnly": true,
  "example": "bws weibo/hot"
}
*/

async function(args) {
  const maxCount = Math.min(parseInt(args.count) || 30, 50);

  const resp = await fetch('https://weibo.com/ajax/side/hotSearch', {
    credentials: 'include',
    headers: {
      'Referer': 'https://weibo.com/'
    }
  });

  if (!resp.ok) {
    return {error: 'HTTP ' + resp.status, hint: 'Open weibo.com in browser first'};
  }

  let data;
  try {
    data = await resp.json();
  } catch (e) {
    return {error: 'Failed to parse response', hint: 'Weibo API may have changed'};
  }

  if (!data || !data.data || !data.data.realtime) {
    return {error: 'No data returned', hint: 'Open weibo.com and login first'};
  }

  const items = data.data.realtime.slice(0, maxCount).map((item, i) => {
    const title = item.word || item.word_scheme || '';
    return {
      rank: i + 1,
      id: item.mid || item.word_scheme || '',
      title: title,
      tag: item.label_name || '',
      hot: item.num || 0,
      url: 'https://s.weibo.com/weibo?q=' + encodeURIComponent(title),
      mobileUrl: 'https://m.weibo.cn/search?containerid=100103type%3D1%26q%3D' + encodeURIComponent(title)
    };
  });

  return {
    count: items.length,
    items
  };
}
