/* @meta
{
  "name": "youtube/video",
  "description": "获取 YouTube 视频详情，支持通过 ID 查询或读取当前页面，返回标题/频道/播放量/点赞/时长",
  "domain": "www.youtube.com",
  "args": {
    "id": {"required": false, "description": "视频 ID（省略则读取当前页面视频）"}
  },
  "readOnly": true,
  "example": "bws site youtube/video dQw4w9WgXcQ"
}
*/

async function(args) {
  const currentUrl = location.href;
  let videoId = args.id;
  if (!videoId) {
    const m = currentUrl.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
    if (m) videoId = m[1];
  }
  if (!videoId) return { error: 'No video ID', hint: '请提供视频 ID 或在 YouTube 视频页执行' };

  const onPage = currentUrl.includes('watch?v=' + videoId);

  if (onPage && window.ytInitialPlayerResponse && window.ytInitialData) {
    const p = window.ytInitialPlayerResponse;
    const d = window.ytInitialData;
    const vd = p.videoDetails || {};
    const mf = p.microformat?.playerMicroformatRenderer || {};
    const results = d.contents?.twoColumnWatchNextResults?.results?.results?.contents || [];
    const primary = results.find(i => i.videoPrimaryInfoRenderer)?.videoPrimaryInfoRenderer;
    const secondary = results.find(i => i.videoSecondaryInfoRenderer)?.videoSecondaryInfoRenderer;
    const owner = secondary?.owner?.videoOwnerRenderer;
    let likeCount = '';
    for (const btn of (primary?.videoActions?.menuRenderer?.topLevelButtons || [])) {
      const seg = btn.segmentedLikeDislikeButtonViewModel;
      if (seg) likeCount = seg.likeButtonViewModel?.likeButtonViewModel?.toggleButtonViewModel?.toggleButtonViewModel?.defaultButtonViewModel?.buttonViewModel?.title || '';
    }
    const s = parseInt(vd.lengthSeconds) || 0;
    const h = Math.floor(s / 3600), m2 = Math.floor((s % 3600) / 60), sec = s % 60;
    return {
      videoId:          vd.videoId,
      title:            vd.title,
      channel:          vd.author,
      channelId:        vd.channelId,
      subscriberCount:  owner?.subscriberCountText?.simpleText || '',
      description:      (vd.shortDescription || '').substring(0, 1000),
      duration:         s,
      durationFormatted: h > 0 ? h + ':' + String(m2).padStart(2,'0') + ':' + String(sec).padStart(2,'0') : m2 + ':' + String(sec).padStart(2,'0'),
      viewCount:        parseInt(vd.viewCount) || 0,
      viewCountFormatted: primary?.viewCount?.videoViewCountRenderer?.viewCount?.simpleText || '',
      likes:            likeCount,
      publishDate:      mf.publishDate || primary?.dateText?.simpleText || '',
      category:         mf.category || '',
      keywords:         (vd.keywords || []).slice(0, 20),
      captionLanguages: (p.captions?.playerCaptionsTracklistRenderer?.captionTracks || []).map(t => ({ lang: t.languageCode, name: t.name?.simpleText })),
      url:              'https://www.youtube.com/watch?v=' + vd.videoId,
    };
  }

  const cfg = window.ytcfg?.data_ || {};
  const apiKey = cfg.INNERTUBE_API_KEY;
  const context = cfg.INNERTUBE_CONTEXT;
  if (!apiKey || !context) return { error: 'YouTube config not found', hint: '请在 OpenClaw 浏览器中打开 youtube.com' };

  const resp = await fetch('/youtubei/v1/next?key=' + apiKey + '&prettyPrint=false', {
    method: 'POST', credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ context, videoId }),
  });
  if (!resp.ok) return { error: 'HTTP ' + resp.status };

  const data = await resp.json();
  const results = data.contents?.twoColumnWatchNextResults?.results?.results?.contents || [];
  const primary = results.find(i => i.videoPrimaryInfoRenderer)?.videoPrimaryInfoRenderer;
  const secondary = results.find(i => i.videoSecondaryInfoRenderer)?.videoSecondaryInfoRenderer;
  const owner = secondary?.owner?.videoOwnerRenderer;
  let likeCount = '';
  for (const btn of (primary?.videoActions?.menuRenderer?.topLevelButtons || [])) {
    const seg = btn.segmentedLikeDislikeButtonViewModel;
    if (seg) likeCount = seg.likeButtonViewModel?.likeButtonViewModel?.toggleButtonViewModel?.toggleButtonViewModel?.defaultButtonViewModel?.buttonViewModel?.title || '';
  }
  return {
    videoId,
    title:              primary?.title?.runs?.[0]?.text || '',
    channel:            owner?.title?.runs?.[0]?.text || '',
    subscriberCount:    owner?.subscriberCountText?.simpleText || '',
    viewCountFormatted: primary?.viewCount?.videoViewCountRenderer?.viewCount?.simpleText || '',
    likes:              likeCount,
    publishDate:        primary?.dateText?.simpleText || '',
    url:                'https://www.youtube.com/watch?v=' + videoId,
  };
}
