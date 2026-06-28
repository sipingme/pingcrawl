/* @meta
{
  "name": "eastmoney/news",
  "description": "东方财富财经新闻，无需登录，返回标题/摘要/来源/时间",
  "domain": "www.eastmoney.com",
  "args": {
    "count": {"required": false, "description": "返回数量（默认 20，最多 50）"}
  },
  "readOnly": true,
  "example": "bws site eastmoney/news --count 10"
}
*/

async function(args) {
  const count = Math.min(parseInt(args.count) || 20, 50);
  const trace = Date.now().toString();

  // column=350 为主财经新闻频道
  const url = 'https://np-listapi.eastmoney.com/comm/web/getNewsByColumns?client=web&biz=web_news_col&column=350&pageSize=' + count + '&page=1&req_trace=' + trace;

  const resp = await fetch(url);
  if (!resp.ok) return { error: '新闻获取失败: HTTP ' + resp.status };

  const data = await resp.json();
  if (data.code !== '1' && data.code !== 1) {
    return { error: '接口返回错误: ' + (data.message || JSON.stringify(data)) };
  }

  const list = (data.data && data.data.list) || [];
  if (list.length === 0) return { error: '暂无新闻数据' };

  const news = list.map((item, i) => ({
    rank:    i + 1,
    title:   item.title  || '',
    summary: (item.summary || '').substring(0, 200),
    source:  item.mediaName || '',
    time:    item.showTime  || '',
    url:     item.uniqueUrl || item.url || '',
  }));

  return { count: news.length, fetchTime: new Date().toISOString(), news };
}
