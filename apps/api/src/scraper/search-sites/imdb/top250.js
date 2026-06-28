/* @meta
{
  "name": "imdb/top250",
  "description": "IMDb Top 250 电影榜单，无需登录，返回排名/评分/年份",
  "domain": "www.imdb.com",
  "args": {
    "count": {"required": false, "description": "返回数量（默认 25，最多 250）"}
  },
  "readOnly": true,
  "example": "bws site imdb/top250 --count 10"
}
*/

async function(args) {
  const max  = Math.min(parseInt(args.count) || 25, 250);

  // IMDb Top 250 JSON API（公开，无需 Auth）
  const resp = await fetch('https://www.imdb.com/chart/top/?ref_=nv_mv_250', {
    credentials: 'omit',
    headers: { 'Accept-Language': 'en-US,en;q=0.9' },
  });
  if (!resp.ok) return { error: 'HTTP ' + resp.status };

  const html = await resp.text();
  const doc  = new DOMParser().parseFromString(html, 'text/html');

  // 从 __NEXT_DATA__ 提取结构化数据
  const nextDataEl = doc.querySelector('#__NEXT_DATA__');
  if (nextDataEl) {
    try {
      const nd = JSON.parse(nextDataEl.textContent);
      const edges = nd.props?.pageProps?.pageData?.chartTitles?.edges
                 || nd.props?.pageProps?.chartTitles?.edges
                 || [];
      if (edges.length) {
        const items = edges.slice(0, max).map((e, i) => {
          const n = e.node || e;
          const id = n.id || '';
          return {
            rank:   i + 1,
            id,
            title:  n.originalTitleText?.text || n.titleText?.text || '',
            year:   n.releaseYear?.year || null,
            rating: n.ratingsSummary?.aggregateRating || null,
            votes:  n.ratingsSummary?.voteCount || null,
            url:    'https://www.imdb.com/title/' + id + '/',
          };
        });
        return { total: edges.length, count: items.length, items };
      }
    } catch {}
  }

  // 降级：从 HTML 列表解析
  const items = [];
  const listItems = doc.querySelectorAll('.ipc-metadata-list-summary-item, li.ipc-metadata-list-summary-item');
  for (const li of listItems) {
    if (items.length >= max) break;
    const rankEl  = li.querySelector('.ipc-title__text, h3.ipc-title__text');
    const titleEl = li.querySelector('.ipc-title__text');
    const ratingEl = li.querySelector('.ipc-rating-star--rating');
    const yearEl   = li.querySelector('.cli-title-metadata span:first-child');
    const link     = li.querySelector('a.ipc-title-link-wrapper');
    const rankText = rankEl?.textContent.trim() || '';
    const rankNum  = parseInt(rankText.match(/^\d+/)?.[0] || '0') || null;
    const title    = rankText.replace(/^\d+\.\s*/, '').trim();
    const idMatch  = link?.href?.match(/\/title\/(tt\d+)/);
    if (title) {
      items.push({
        rank:   rankNum || (items.length + 1),
        id:     idMatch?.[1] || '',
        title,
        year:   yearEl?.textContent.trim() || null,
        rating: parseFloat(ratingEl?.textContent.trim() || '0') || null,
        url:    link ? 'https://www.imdb.com' + new URL(link.href).pathname : '',
      });
    }
  }

  return { total: 250, count: items.length, items };
}
