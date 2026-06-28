/* @meta
{
  "name": "huxiu/search",
  "description": "虎嗅文章搜索，按发布时间降序，无需登录",
  "domain": "www.huxiu.com",
  "args": {
    "query":    {"required": true,  "description": "搜索关键词"},
    "count":    {"required": false, "description": "返回数量（默认 10，最多 50）"},
    "page":     {"required": false, "description": "页码（默认 1）"}
  },
  "readOnly": true,
  "example": "bws huxiu/search \"ai search\" --count 3"
}
*/
async function(args) {
  const query   = args.query || args._[0] || '';
  const count   = Math.min(parseInt(args.count  || 10, 10), 50);
  const page    = parseInt(args.page || 1, 10);

  const APP_SECRET = 'hUzaABtNfDE-6UiyaYhfsmjW-8dnoyVc';
  const APPID      = 'hx_search_202303';
  const PLATFORM   = 'm';
  const TIME_API   = 'https://api-search.huxiu.com/api/time';
  const SEARCH_API = 'https://api-search.huxiu.com/api/article';
  const HEADERS    = {
    'Referer':      'https://m.huxiu.com/',
    'Origin':       'https://m.huxiu.com',
    'User-Agent':   'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15',
    'Content-Type': 'application/x-www-form-urlencoded',
    'Accept':       'application/json',
  };

  // Step 1: get server timestamp
  const timeResp = await fetch(TIME_API, { method: 'POST', headers: HEADERS });
  const timeData = await timeResp.json();
  const serverTime = String(timeData.time || Math.round(Date.now() / 1000));

  // Step 2: compute SHA-1 signature
  function genNonce(len) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let r = '';
    for (let i = 0; i < len; i++) r += chars[Math.floor(Math.random() * 62)];
    return r;
  }

  async function sha1Hex(str) {
    const buf    = new TextEncoder().encode(str);
    const digest = await crypto.subtle.digest('SHA-1', buf);
    return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  const nonce  = genNonce(16);
  const sorted = [APP_SECRET, nonce, serverTime].sort();
  const sig    = await sha1Hex(sorted[0] + sorted[1] + sorted[2]);

  // Step 3: build POST body
  const params = new URLSearchParams({
    s:         query,
    platform:  PLATFORM,
    appid:     APPID,
    page:      String(page),
    pagesize:  String(count),
    timestamp: serverTime,
    nonce:     nonce,
    signature: sig,
  });

  // Step 4: call search API
  const resp = await fetch(SEARCH_API, {
    method:  'POST',
    headers: HEADERS,
    body:    params.toString(),
  });
  const data = await resp.json();

  if (!data.success || !data.data) {
    return { error: data.error || 'Search failed', query, items: [] };
  }

  const list  = data.data.datalist || [];
  const total = data.data.total    || 0;
  const pages = data.data.total_pages || 1;

  const items = list.map(it => ({
    title:   it.title.replace(/<\/?em>/g, ''),
    author:  it.author || '',
    date:    new Date(it.dateline * 1000).toISOString().slice(0, 16).replace('T', ' '),
    url:     `https://www.huxiu.com/article/${it.aid}.html`,
    summary: (it.content || '').replace(/<\/?[^>]+>/g, '').slice(0, 200),
  }));

  return {
    query,
    total,
    page,
    total_pages: pages,
    count:  items.length,
    items,
  };
}
