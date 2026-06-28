/* @meta
{
  "name": "imdb/movie",
  "description": "获取 IMDb 影片/剧集详情，无需登录，读取页面内嵌 JSON-LD，返回评分/导演/演员/简介",
  "domain": "www.imdb.com",
  "args": {
    "id": {"required": true, "description": "IMDb 条目 ID，如 tt0111161（肖申克的救赎）"}
  },
  "readOnly": true,
  "example": "bws site imdb/movie tt0111161"
}
*/

async function(args) {
  if (!args.id) return { error: 'Missing argument: id', hint: 'Usage: bws site imdb/movie <ttXXXXXXX>' };

  const id   = String(args.id).trim();
  const resp = await fetch('https://www.imdb.com/title/' + id + '/', {
    credentials: 'omit',
    headers: { 'Accept-Language': 'en-US,en;q=0.9' },
  });
  if (!resp.ok) return { error: 'HTTP ' + resp.status };

  const html = await resp.text();
  const doc  = new DOMParser().parseFromString(html, 'text/html');

  // IMDb 在 <script type="application/ld+json"> 中嵌入结构化数据
  let ld = null;
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const parsed = JSON.parse(script.textContent);
      if (parsed['@type'] === 'Movie' || parsed['@type'] === 'TVSeries' || parsed['@type'] === 'TVEpisode') {
        ld = parsed; break;
      }
    } catch {}
  }

  // 补充：尝试读取 __NEXT_DATA__ 中的额外字段
  let ratingCount = null, keywords = [], genres = [];
  try {
    const nextDataEl = doc.querySelector('#__NEXT_DATA__');
    if (nextDataEl) {
      const nd = JSON.parse(nextDataEl.textContent);
      const titleData = nd.props?.pageProps?.aboveTheFoldData || nd.props?.pageProps?.mainColumnData;
      ratingCount = titleData?.ratingsSummary?.voteCount || null;
      keywords = (titleData?.keywords?.edges || []).map(e => e.node?.text).filter(Boolean).slice(0, 10);
      genres   = (titleData?.genres?.genres || []).map(g => g.text).filter(Boolean);
    }
  } catch {}

  if (!ld) {
    // 如果 JSON-LD 不可用，从 HTML 提取基础信息
    return {
      id,
      title:      doc.querySelector('h1[data-testid="hero__pageTitle"] span')?.textContent.trim()
                || doc.querySelector('h1')?.textContent.trim() || '',
      url:        'https://www.imdb.com/title/' + id + '/',
      note:       'JSON-LD not found, limited data',
    };
  }

  const normalize = (val) => Array.isArray(val) ? val : (val ? [val] : []);
  const getName   = (item) => typeof item === 'string' ? item : (item?.name || '');

  return {
    id,
    type:         ld['@type'] || '',
    title:        ld.name || '',
    description:  (ld.description || '').substring(0, 500),
    rating:       ld.aggregateRating?.ratingValue || null,
    ratingCount:  ld.aggregateRating?.ratingCount || ratingCount || null,
    bestRating:   ld.aggregateRating?.bestRating || 10,
    year:         ld.datePublished?.substring(0, 4) || null,
    duration:     ld.duration || null,
    genres:       genres.length ? genres : normalize(ld.genre).map(getName).filter(Boolean),
    keywords,
    directors:    normalize(ld.director).map(getName).filter(Boolean),
    creators:     normalize(ld.creator).map(getName).filter(Boolean),
    actors:       normalize(ld.actor).map(getName).filter(Boolean).slice(0, 10),
    contentRating: ld.contentRating || null,
    image:        ld.image || null,
    trailer:      ld.trailer?.embedUrl || null,
    url:          'https://www.imdb.com/title/' + id + '/',
  };
}
