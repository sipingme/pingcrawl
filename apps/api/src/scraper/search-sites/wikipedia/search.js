/* @meta
{
  "name": "wikipedia/search",
  "description": "维基百科搜索，无需登录，调用官方 API，返回标题/摘要/链接",
  "domain": "en.wikipedia.org",
  "args": {
    "query": {"required": true,  "description": "搜索关键词（英文/中文均可）"},
    "count": {"required": false, "description": "返回数量（默认 10，最多 50）"},
    "lang":  {"required": false, "description": "语言代码（默认 en，中文用 zh）"}
  },
  "readOnly": true,
  "example": "bws site wikipedia/search \"artificial intelligence\" --count 5"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws site wikipedia/search <keyword>' };

  const lang  = args.lang || 'en';
  const count = Math.min(parseInt(args.count) || 10, 50);
  const url   = 'https://' + lang + '.wikipedia.org/w/api.php?action=query&list=search'
    + '&srsearch=' + encodeURIComponent(args.query)
    + '&format=json&origin=*&srlimit=' + count;

  const resp = await fetch(url);
  if (!resp.ok) return { error: 'HTTP ' + resp.status };

  const data    = await resp.json();
  const results = (data.query?.search || []).map((r, i) => ({
    rank:      i + 1,
    pageid:    r.pageid,
    title:     r.title,
    snippet:   (r.snippet || '').replace(/<[^>]*>/g, ''),
    wordcount: r.wordcount,
    url:       'https://' + lang + '.wikipedia.org/wiki/' + encodeURIComponent(r.title.replace(/ /g, '_')),
  }));

  return { query: args.query, lang, count: results.length, results };
}
