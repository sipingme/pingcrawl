/* @meta
{
  "name": "npm/search",
  "description": "npm 包搜索，无需登录，返回包名/版本/描述/链接",
  "domain": "www.npmjs.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词"},
    "count": {"required": false, "description": "返回数量（默认 20，最多 250）"}
  },
  "readOnly": true,
  "example": "bws site npm/search \"react state management\" --count 10"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws site npm/search <keyword>' };

  const count = Math.min(parseInt(args.count) || 20, 250);
  const url = 'https://www.npmjs.com/search?q=' + encodeURIComponent(args.query);

  const resp = await fetch(url, { credentials: 'include' });
  if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: '请在 OpenClaw 浏览器中打开 npmjs.com' };

  const html = await resp.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const packages = [];

  for (const section of doc.querySelectorAll('section[class]')) {
    if (packages.length >= count) break;
    const nameEl = section.querySelector('a[href^="/package/"] h3');
    if (!nameEl) continue;

    const name = nameEl.textContent.trim();
    const descEl = section.querySelector('p');
    const description = descEl ? descEl.textContent.trim().substring(0, 300) : '';
    const spans = Array.from(section.querySelectorAll('span'));
    const versionSpan = spans.find(s => /^\d+\.\d+/.test(s.textContent.trim()));

    packages.push({
      name,
      version:     versionSpan ? versionSpan.textContent.trim() : null,
      description,
      url:         'https://www.npmjs.com/package/' + name,
    });
  }

  return { query: args.query, count: packages.length, packages };
}
