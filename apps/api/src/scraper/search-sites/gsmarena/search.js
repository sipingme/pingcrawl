/* @meta
{
  "name": "gsmarena/search",
  "description": "GSMArena 手机型号搜索，无需登录，返回手机名称/规格概要/链接",
  "domain": "www.gsmarena.com",
  "args": {
    "query": {"required": true, "description": "手机型号名称，如 iPhone 16、Galaxy S25、小米 15"}
  },
  "readOnly": true,
  "example": "bws site gsmarena/search \"iPhone 16\""
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws site gsmarena/search <phone name>' };

  const q    = encodeURIComponent(args.query);
  const resp = await fetch('/results.php3?sQuickSearch=yes&sName=' + q, { credentials: 'include' });
  if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: '请在 OpenClaw 浏览器中先打开 www.gsmarena.com' };

  const html = await resp.text();
  const doc  = new DOMParser().parseFromString(html, 'text/html');

  if (doc.querySelector('#turnstile-wrapper, .cf-turnstile') || (doc.title || '').toLowerCase().includes('challenge')) {
    return { error: 'Cloudflare 验证', hint: '请先在 OpenClaw 浏览器中打开 www.gsmarena.com 并完成验证后重试' };
  }

  const results = [];
  for (const el of doc.querySelectorAll('div.makers ul li')) {
    const anchor = el.querySelector('a');
    if (!anchor) continue;
    const href    = anchor.getAttribute('href') || '';
    const nameEl  = el.querySelector('span') || el.querySelector('strong');
    const name    = nameEl ? nameEl.textContent.trim().replace(/\n/g, ' ') : anchor.textContent.trim();
    const specs   = el.querySelector('img')?.getAttribute('title') || null;
    if (name) results.push({
      rank:  results.length + 1,
      name,
      specs,
      url:   href ? 'https://www.gsmarena.com/' + href : '',
    });
  }

  return { query: args.query, count: results.length, results };
}
