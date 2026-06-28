/* @meta
{
  "name": "genius/search",
  "description": "Genius 歌词/歌曲搜索，无需登录，返回歌名/歌手/链接/页面浏览量",
  "domain": "genius.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词，如歌曲名或歌手名"},
    "count": {"required": false, "description": "返回数量（默认 10，最多 30）"}
  },
  "readOnly": true,
  "example": "bws site genius/search \"bohemian rhapsody\" --count 5"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws site genius/search <keyword>' };

  const max  = Math.min(parseInt(args.count) || 10, 30);
  const q    = encodeURIComponent(args.query);
  const resp = await fetch('https://genius.com/api/search/multi?q=' + q);
  if (!resp.ok) return { error: 'HTTP ' + resp.status };

  const data = await resp.json();
  const sections   = data?.response?.sections || [];
  const songSection = sections.find(s => s.type === 'song') || sections[0];
  if (!songSection?.hits?.length) return { query: args.query, count: 0, results: [] };

  const results = songSection.hits.slice(0, max).map((hit, i) => {
    const r = hit.result;
    return {
      rank:      i + 1,
      title:     r.title || '',
      artist:    r.primary_artist?.name || '',
      album:     r.album?.name || null,
      year:      r.release_date_components?.year || null,
      pageviews: r.stats?.pageviews || null,
      url:       r.url || '',
      image:     r.song_art_image_url || null,
    };
  });

  return { query: args.query, count: results.length, results };
}
