/* @meta
{
  "name": "youtube/search",
  "description": "YouTube 视频搜索，需要登录，调用 innertube API，返回标题/频道/时长/播放量",
  "domain": "www.youtube.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词"},
    "count": {"required": false, "description": "返回数量（默认 20，最多 50）"}
  },
  "readOnly": true,
  "example": "bws site youtube/search \"TypeScript tutorial\" --count 10"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws site youtube/search <keyword>' };

  const cfg = window.ytcfg?.data_ || {};
  const apiKey = cfg.INNERTUBE_API_KEY;
  const context = cfg.INNERTUBE_CONTEXT;
  if (!apiKey || !context) return { error: 'YouTube config not found', hint: '请在 OpenClaw 浏览器中打开 youtube.com' };

  const max = Math.min(parseInt(args.count) || 20, 50);

  const resp = await fetch('/youtubei/v1/search?key=' + apiKey + '&prettyPrint=false', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ context, query: args.query }),
  });
  if (!resp.ok) return { error: 'HTTP ' + resp.status };

  const data = await resp.json();
  const contents = data.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
  const videos = [];

  for (const section of contents) {
    for (const item of (section.itemSectionRenderer?.contents || [])) {
      if (!item.videoRenderer || videos.length >= max) continue;
      const v = item.videoRenderer;
      videos.push({
        videoId:       v.videoId,
        title:         v.title?.runs?.[0]?.text || '',
        channel:       v.ownerText?.runs?.[0]?.text || '',
        views:         v.viewCountText?.simpleText || v.shortViewCountText?.simpleText || '',
        duration:      v.lengthText?.simpleText || 'LIVE',
        publishedTime: v.publishedTimeText?.simpleText || '',
        description:   (v.detailedMetadataSnippets?.[0]?.snippetText?.runs?.map(r => r.text).join('') || '').substring(0, 200),
        url:           'https://www.youtube.com/watch?v=' + v.videoId,
      });
    }
  }

  return { query: args.query, count: videos.length, videos };
}
