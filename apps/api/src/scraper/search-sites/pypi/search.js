/* @meta
{
  "name": "pypi/search",
  "description": "PyPI Python 包搜索，无需登录，返回包名/描述/发布日期/链接",
  "domain": "pypi.org",
  "args": {
    "query": {"required": true,  "description": "搜索关键词"},
    "page":  {"required": false, "description": "页码（默认 1）"}
  },
  "readOnly": true,
  "example": "bws site pypi/search \"machine learning\" --count 10"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws site pypi/search <keyword>' };

  const page = parseInt(args.page) || 1;
  const url = '/search/?q=' + encodeURIComponent(args.query) + '&page=' + page;

  const resp = await fetch(url, { credentials: 'include' });
  if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: '请在 OpenClaw 浏览器中打开 pypi.org' };

  const html = await resp.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const packages = [];

  for (const el of doc.querySelectorAll('a.package-snippet')) {
    const name = el.querySelector('.package-snippet__name')?.textContent?.trim();
    if (!name) continue;
    const description = (el.querySelector('.package-snippet__description')?.textContent?.trim() || '').substring(0, 300);
    const dateEl = el.querySelector('.package-snippet__created time');
    const date = dateEl?.getAttribute('datetime') || null;
    const href = el.getAttribute('href') || '';

    packages.push({
      name,
      description,
      date,
      url: href.startsWith('/') ? 'https://pypi.org' + href : 'https://pypi.org/project/' + name + '/',
    });
  }

  return { query: args.query, page, count: packages.length, packages };
}
