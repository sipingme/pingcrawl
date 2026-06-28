/* @meta
{
  "name": "youtube/feed",
  "description": "获取 YouTube 首页推荐或订阅视频列表，需要登录",
  "domain": "www.youtube.com",
  "args": {
    "type":  {"required": false, "description": "feed 类型：home（默认）或 subscriptions"},
    "count": {"required": false, "description": "返回数量（默认 20，最多 50）"}
  },
  "readOnly": true,
  "example": "bws site youtube/feed --type subscriptions --count 10"
}
*/

async function(args) {
  const feedType = (args.type || 'home').toLowerCase();
  const max = Math.min(parseInt(args.count) || 20, 50);
  if (feedType !== 'home' && feedType !== 'subscriptions') return { error: 'type 必须为 home 或 subscriptions' };

  const cfg = window.ytcfg?.data_ || {};
  const apiKey = cfg.INNERTUBE_API_KEY;
  const context = cfg.INNERTUBE_CONTEXT;
  if (!apiKey || !context) return { error: 'YouTube config not found', hint: '请在 OpenClaw 浏览器中打开 youtube.com' };

  function extractFromLockup(lvm) {
    if (!lvm || lvm.contentType !== 'LOCKUP_CONTENT_TYPE_VIDEO') return null;
    const meta = lvm.metadata?.lockupMetadataViewModel;
    const rows = meta?.metadata?.contentMetadataViewModel?.metadataRows || [];
    let channel = rows[0]?.metadataParts?.[0]?.text?.content || '';
    let viewsAndTime = (rows[1]?.metadataParts || rows[0]?.metadataParts?.slice(1) || []).map(p => p.text?.content).filter(Boolean).join(' | ');
    let duration = '';
    for (const ov of (lvm.contentImage?.thumbnailViewModel?.overlays || [])) {
      for (const b of (ov.thumbnailBottomOverlayViewModel?.badges || [])) {
        if (b.thumbnailBadgeViewModel?.text) duration = b.thumbnailBadgeViewModel.text;
      }
    }
    return { videoId: lvm.contentId, title: meta?.title?.content || '', channel, duration, viewsAndTime, url: 'https://www.youtube.com/watch?v=' + lvm.contentId };
  }

  // 首页优先从页面数据读取
  if (feedType === 'home' && location.pathname === '/') {
    const richGrid = window.ytInitialData?.contents?.twoColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.richGridRenderer;
    if (richGrid) {
      const videos = [];
      for (const item of (richGrid.contents || [])) {
        if (videos.length >= max) break;
        const v = extractFromLockup(item.richItemRenderer?.content?.lockupViewModel);
        if (v) videos.push(v);
      }
      if (videos.length > 0) return { feed: 'home', source: 'page', count: videos.length, videos };
    }
  }

  // 构造 SAPISIDHASH 用于订阅鉴权
  async function buildAuth() {
    const sapisidCookie = document.cookie.split(';').map(c => c.trim()).find(c => c.startsWith('__Secure-3PAPISID='));
    if (!sapisidCookie) return null;
    const sapisidValue = sapisidCookie.split('=')[1];
    const ts = Math.floor(Date.now() / 1000);
    const data = new TextEncoder().encode(ts + ' ' + sapisidValue + ' https://www.youtube.com');
    const hashBuf = await crypto.subtle.digest('SHA-1', data);
    const hashHex = Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2,'0')).join('');
    return 'SAPISIDHASH ' + ts + '_' + hashHex;
  }

  const browseId = feedType === 'subscriptions' ? 'FEsubscriptions' : 'FEwhat_to_watch';
  const authHeader = await buildAuth();
  const headers = { 'Content-Type': 'application/json' };
  if (authHeader) Object.assign(headers, { Authorization: authHeader, 'X-Goog-AuthUser': '0', 'X-Origin': 'https://www.youtube.com' });

  const resp = await fetch('/youtubei/v1/browse?key=' + apiKey + '&prettyPrint=false', {
    method: 'POST', credentials: 'include', headers,
    body: JSON.stringify({ context, browseId }),
  });
  if (!resp.ok) return { error: 'HTTP ' + resp.status };

  const data = await resp.json();
  const videos = [];
  for (const tab of (data.contents?.twoColumnBrowseResultsRenderer?.tabs || [])) {
    const richGrid = tab.tabRenderer?.content?.richGridRenderer;
    if (richGrid) {
      for (const item of (richGrid.contents || [])) {
        if (videos.length >= max) break;
        const v = extractFromLockup(item.richItemRenderer?.content?.lockupViewModel);
        if (v) videos.push(v);
      }
    }
    // 检测未登录
    for (const section of (tab.tabRenderer?.content?.sectionListRenderer?.contents || [])) {
      for (const item of (section.itemSectionRenderer?.contents || [])) {
        if (item.backgroundPromoRenderer && feedType === 'subscriptions') {
          return { error: 'Not logged in', hint: '需要登录才能查看订阅内容' };
        }
      }
    }
  }

  return { feed: feedType, source: 'api', count: videos.length, videos };
}
