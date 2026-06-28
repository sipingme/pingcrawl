/* @meta
{
  "name": "csdn/search",
  "description": "搜索 CSDN 技术文章，支持按时间/综合排序、时间范围过滤和内容类型筛选",
  "domain": "so.csdn.net",
  "args": {
    "query": {"required": true,  "description": "搜索关键词"},
    "count": {"required": false, "description": "返回数量（默认 10，最多 20）"},
    "sort":  {"required": false, "description": "排序: time（最新）| relevance（综合），默认 relevance"},
    "days":  {"required": false, "description": "时间范围（天）: 1 | 7 | 30 | 365，默认不限"},
    "type":  {"required": false, "description": "内容类型: all（全部）| blog（博客）| ask（问答）| download（下载），默认 all"},
    "page":  {"required": false, "description": "页码（默认 1）"}
  },
  "readOnly": true,
  "example": "bws csdn/search \"ai search\" --sort time --count 3"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws csdn/search <keyword>' };

  const count = Math.min(parseInt(args.count) || 10, 20);
  const page  = parseInt(args.page) || 1;

  // s=0 综合排序, s=1 最新
  const sortVal = (args.sort === 'time') ? 1 : 0;

  // tm=0 不限, 1=1天, 7=7天, 30=30天, 365=1年
  const daysMap = { '1': 1, '7': 7, '30': 30, '365': 365 };
  const tmVal = daysMap[String(args.days)] || 0;

  // t 内容类型
  const typeMap = { blog: 'blog', ask: 'ask', download: 'download', code: 'code', all: 'all' };
  const tVal = typeMap[args.type] || 'all';

  const params = new URLSearchParams({
    q:   args.query,
    t:   tVal,
    p:   String(page),
    s:   String(sortVal),
    tm:  String(tmVal),
    lv:  '-1', ft: '0', l: '', u: '',
    ct:  '-1', pnt: '-1', ry: '-1', ss: '-1',
    dct: '-1', vco: '-1', cc: '-1', sc: '-1',
    ald: '-1', ep: '', wp: '0',
  });

  const resp = await fetch(
    'https://so.csdn.net/api/v3/search?' + params,
    { credentials: 'include' }
  );

  if (!resp.ok) {
    return { error: 'HTTP ' + resp.status, hint: '请在 OpenClaw 中打开 so.csdn.net' };
  }

  let data;
  try {
    data = await resp.json();
  } catch (_) {
    return { error: 'Failed to parse response', hint: 'CSDN API 结构可能已更新' };
  }

  const strip = (html) => (html || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .trim();

  const fmtTime = (ts) => {
    if (!ts) return '';
    const d = new Date(typeof ts === 'string' ? parseInt(ts) : ts);
    return isNaN(d) ? '' : d.toISOString().replace('T', ' ').slice(0, 16);
  };

  const offset = (page - 1) * 20;
  const allResults = (data.result_vos || []).slice(0, count).map((item, i) => ({
    rank:        i + 1 + offset,
    type:        item.type || '',
    title:       strip(item.title || ''),
    url:         item.url || '',
    description: strip(item.description || item.body || '').substring(0, 300),
    author:      item.nickname || item.author || '',
    views:       parseInt(item.view)        || 0,
    likes:       parseInt(item.digg)        || 0,
    collects:    parseInt(item.collections) || 0,
    created:     fmtTime(item.create_time),
  }));

  return {
    query:    args.query,
    sort:     args.sort || 'relevance',
    days:     tmVal || null,
    type:     tVal,
    page,
    total:    data.total || 0,
    count:    allResults.length,
    results:  allResults,
  };
}
