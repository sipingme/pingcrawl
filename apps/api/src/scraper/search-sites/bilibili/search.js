/* @meta
{
  "name": "bilibili/search",
  "description": "搜索 B站 视频或专栏文章，支持按时间/播放量/综合排序",
  "domain": "www.bilibili.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词"},
    "count": {"required": false, "description": "返回数量（默认 10，最多 50）"},
    "sort":  {"required": false, "description": "排序: time（最新）| hot（最热/播放量）| relevance（综合），默认 relevance"},
    "type":  {"required": false, "description": "内容类型: video（视频，默认）| article（专栏文章）"},
    "page":  {"required": false, "description": "页码（默认 1）"}
  },
  "readOnly": true,
  "example": "bws bilibili/search \"ai search\" --sort time --type video --count 3"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws bilibili/search <keyword>' };

  const count     = Math.min(parseInt(args.count) || 10, 50);
  const page      = parseInt(args.page) || 1;
  const isArticle = (args.type === 'article');

  // 排序映射
  // 视频: totalrank=综合, pubdate=最新, click=播放量
  // 专栏: default=综合, pubdate=最新, view=阅读量
  const sortMap = isArticle
    ? { time: 'pubdate', hot: 'view',  relevance: 'default' }
    : { time: 'pubdate', hot: 'click', relevance: 'totalrank' };
  const order = sortMap[args.sort] || (isArticle ? 'default' : 'totalrank');

  const params = new URLSearchParams({
    search_type: isArticle ? 'article' : 'video',
    keyword:     args.query,
    page:        String(page),
    page_size:   String(count),
    order,
  });

  const resp = await fetch(
    'https://api.bilibili.com/x/web-interface/wbi/search/type?' + params,
    { credentials: 'include' }
  );

  if (!resp.ok) {
    return {
      error: 'HTTP ' + resp.status,
      hint:  resp.status === 412
        ? '触发风控，请在 OpenClaw 中手动访问 bilibili.com 后重试'
        : '请在 OpenClaw 中登录 B站：openclaw browser open https://www.bilibili.com',
    };
  }

  const data = await resp.json();
  if (data.code !== 0) {
    return { error: data.message || 'API error ' + data.code, hint: '请检查登录状态' };
  }

  const strip  = (s) => (s || '').replace(/<[^>]*>/g, '').trim();
  const fmtTs  = (ts) => ts
    ? new Date(ts * 1000).toISOString().replace('T', ' ').slice(0, 16)
    : '';

  const offset = (page - 1) * count;

  if (isArticle) {
    const articles = (data.data?.result || []).slice(0, count).map((r, i) => ({
      rank:         i + 1 + offset,
      id:           r.id || '',
      title:        strip(r.title || ''),
      summary:      strip(r.desc  || '').substring(0, 300),
      author:       r.name  || '',
      author_mid:   r.mid   || '',
      url:          'https://www.bilibili.com/read/cv' + r.id,
      cover:        r.image_urls?.[0] || '',
      views:        r.view  || 0,
      likes:        r.like  || 0,
      words:        r.word  || 0,
      pub_time:     fmtTs(r.pub_time),
    }));

    return {
      query:   args.query,
      type:    'article',
      sort:    args.sort || 'relevance',
      page,
      total:   data.data?.numResults || 0,
      count:   articles.length,
      articles,
    };
  }

  // 视频结果
  const videos = (data.data?.result || []).slice(0, count).map((r, i) => ({
    rank:        i + 1 + offset,
    bvid:        r.bvid       || '',
    title:       strip(r.title || ''),
    author:      r.author     || '',
    author_mid:  r.mid        || '',
    description: strip(r.description || '').substring(0, 200),
    duration:    r.duration   || '',
    play:        r.play       || 0,
    danmaku:     r.danmaku    || 0,
    like:        r.like       || 0,
    favorites:   r.favorites  || 0,
    cover:       r.pic?.startsWith('//') ? 'https:' + r.pic : (r.pic || ''),
    pub_time:    fmtTs(r.pubdate),
    tags:        r.tag        || '',
    url:         'https://www.bilibili.com/video/' + r.bvid,
  }));

  return {
    query:  args.query,
    type:   'video',
    sort:   args.sort || 'relevance',
    page,
    total:  data.data?.numResults || 0,
    count:  videos.length,
    videos,
  };
}
