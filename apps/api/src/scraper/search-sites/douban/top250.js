/* @meta
{
  "name": "douban/top250",
  "description": "豆瓣电影 Top 250 榜单，需要登录，每次返回 25 条",
  "domain": "movie.douban.com",
  "args": {
    "start": {"required": false, "description": "起始位置（默认 0，步长 25）：0 返回 #1-25，25 返回 #26-50，以此类推"}
  },
  "readOnly": true,
  "example": "bws site douban/top250 --start 0"
}
*/

async function(args) {
  const start = parseInt(args.start) || 0;

  const resp = await fetch('https://movie.douban.com/top250?start=' + start, { credentials: 'include' });
  if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: '请登录豆瓣' };

  const html = await resp.text();
  const doc  = new DOMParser().parseFromString(html, 'text/html');
  const items = [];

  doc.querySelectorAll('.grid_view .item').forEach(el => {
    const id      = el.querySelector('.hd a')?.href?.match(/subject\/(\d+)/)?.[1];
    const title   = el.querySelector('.hd a .title')?.textContent.trim() || '';
    const other   = el.querySelector('.hd a .other')?.textContent.trim().replace(/^\s*\/\s*/, '') || '';
    const rating  = parseFloat(el.querySelector('.rating_num')?.textContent || '0') || null;
    const quote   = (el.querySelector('.quote .inq') || el.querySelector('.quote span'))?.textContent.trim() || '';
    const url     = el.querySelector('.hd a')?.href || '';
    const rank    = parseInt(el.querySelector('.pic em')?.textContent || '0') || null;

    let votes = null;
    el.querySelectorAll('.bd div span').forEach(sp => {
      const m = sp.textContent.match(/(\d+)人评价/);
      if (m) votes = parseInt(m[1]);
    });

    const infoEl   = el.querySelector('.bd p');
    const lines    = (infoEl?.textContent.trim() || '').split('\n').map(l => l.trim()).filter(Boolean);
    const metaParts = (lines[1] || '').split('/').map(p => p.trim());

    items.push({
      rank, id, title, other_title: other, rating, votes, quote,
      year: metaParts[0] || '', region: metaParts[1] || '', genre: metaParts[2] || '', url,
    });
  });

  return {
    start, count: items.length, total: 250,
    has_more: start + items.length < 250,
    next_start: start + items.length < 250 ? start + 25 : null,
    items,
  };
}
