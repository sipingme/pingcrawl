/* @meta
{
  "name": "youtube/transcript-by-id",
  "description": "通过视频 ID 获取 YouTube 字幕（自动打开视频页面），适合非视频页面调用",
  "domain": "www.youtube.com",
  "args": {
    "id":   {"required": true,  "description": "YouTube 视频 ID，如 dQw4w9WgXcQ"},
    "lang": {"required": false, "description": "字幕语言代码，如 en、zh-Hans"}
  },
  "readOnly": true,
  "example": "bws site youtube/transcript-by-id dQw4w9WgXcQ --lang en"
}
*/

async function(args) {
  if (!args.id) return { error: 'Missing argument: id', hint: 'Usage: bws site youtube/transcript-by-id <videoId>' };

  // 导航到视频页面
  if (!location.href.includes('watch?v=' + args.id)) {
    location.href = 'https://www.youtube.com/watch?v=' + args.id;
    await new Promise(r => setTimeout(r, 4000));
  }

  const playerResp = window.ytInitialPlayerResponse;
  const tracks = playerResp?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
  if (tracks.length === 0) return { error: 'No captions available', videoId: args.id };

  // 直接调用字幕 XML 接口（比 DOM 操作更稳定）
  const target = args.lang ? tracks.find(t => t.languageCode === args.lang) : tracks[0];
  if (!target) return {
    error: '语言 "' + args.lang + '" 不存在',
    available: tracks.map(t => t.languageCode),
  };

  const xmlUrl = target.baseUrl;
  const xmlResp = await fetch(xmlUrl);
  if (!xmlResp.ok) return { error: 'Failed to fetch transcript: HTTP ' + xmlResp.status };

  const xmlText = await xmlResp.text();
  const xmlDoc = new DOMParser().parseFromString(xmlText, 'text/xml');
  const textEls = xmlDoc.querySelectorAll('text');

  const segments = Array.from(textEls).map(el => {
    const start = parseFloat(el.getAttribute('start') || '0');
    const dur = parseFloat(el.getAttribute('dur') || '0');
    const text = el.textContent
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"')
      .trim();
    const m = Math.floor(start / 60), s = Math.floor(start % 60);
    return { start: Math.round(start), startFormatted: m + ':' + String(s).padStart(2, '0'), duration: Math.round(dur), text };
  }).filter(s => s.text);

  return {
    videoId:      args.id,
    language:     target.languageCode,
    languageName: target.name?.simpleText || '',
    kind:         target.kind || 'manual',
    segmentCount: segments.length,
    availableTracks: tracks.map(t => ({ lang: t.languageCode, name: t.name?.simpleText })),
    segments,
    fullText:     segments.map(s => s.text).join(' ').substring(0, 8000),
    url:          'https://www.youtube.com/watch?v=' + args.id,
  };
}
