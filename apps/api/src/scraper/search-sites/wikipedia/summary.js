/* @meta
{
  "name": "wikipedia/summary",
  "description": "获取维基百科词条摘要，无需登录，返回简介/描述/缩略图",
  "domain": "en.wikipedia.org",
  "args": {
    "title": {"required": true,  "description": "词条标题，空格可用下划线替代，如 Python_(programming_language)"},
    "lang":  {"required": false, "description": "语言代码（默认 en，中文用 zh）"}
  },
  "readOnly": true,
  "example": "bws site wikipedia/summary \"Python_(programming_language)\""
}
*/

async function(args) {
  if (!args.title) return { error: 'Missing argument: title', hint: 'Usage: bws site wikipedia/summary <page title>' };

  const lang = args.lang || 'en';
  const url  = 'https://' + lang + '.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(args.title);

  const resp = await fetch(url);
  if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: resp.status === 404 ? '未找到该词条，请检查标题拼写' : undefined };

  const d = await resp.json();
  return {
    title:       d.title,
    description: d.description || '',
    extract:     d.extract || '',
    thumbnail:   d.thumbnail?.source || null,
    url:         d.content_urls?.desktop?.page || '',
    timestamp:   d.timestamp || '',
  };
}
