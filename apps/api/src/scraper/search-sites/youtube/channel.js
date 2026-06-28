/* @meta
{
  "name": "youtube/channel",
  "description": "获取 YouTube 频道信息及最新视频，支持频道 ID 或 @handle",
  "domain": "www.youtube.com",
  "args": {
    "id":    {"required": false, "description": "频道 ID（UCxxxx）或 handle（@name），省略则读取当前频道页"},
    "count": {"required": false, "description": "返回最新视频数量（默认 10，最多 30）"}
  },
  "readOnly": true,
  "example": "bws site youtube/channel \"@programmingwithmosh\" --count 5"
}
*/

async function(args) {
  const cfg = window.ytcfg?.data_ || {};
  const apiKey = cfg.INNERTUBE_API_KEY;
  const context = cfg.INNERTUBE_CONTEXT;
  if (!apiKey || !context) return { error: 'YouTube config not found', hint: '请在 OpenClaw 浏览器中打开 youtube.com' };

  const max = Math.min(parseInt(args.count) || 10, 30);
  let browseId = args.id || '';

  if (!browseId) {
    const m = location.href.match(/youtube\.com\/(channel\/|c\/|@)([^/?]+)/);
    if (m) browseId = m[1] === 'channel/' ? m[2] : '@' + m[2].replace(/^@/, '');
  }
  if (!browseId) return { error: 'No channel ID/handle', hint: '请提供频道 ID 或 @handle' };

  let resolvedId = browseId;
  if (browseId.startsWith('@')) {
    const r = await fetch('/youtubei/v1/navigation/resolve_url?key=' + apiKey + '&prettyPrint=false', {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ context, url: 'https://www.youtube.com/' + browseId }),
    });
    if (r.ok) resolvedId = (await r.json()).endpoint?.browseEndpoint?.browseId || browseId;
  }

  const resp = await fetch('/youtubei/v1/browse?key=' + apiKey + '&prettyPrint=false', {
    method: 'POST', credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ context, browseId: resolvedId }),
  });
  if (!resp.ok) return { error: 'HTTP ' + resp.status };

  const data = await resp.json();
  const metadata = data.metadata?.channelMetadataRenderer || {};
  const header = data.header?.pageHeaderRenderer || data.header?.c4TabbedHeaderRenderer || {};

  let subscriberCount = '';
  if (header.content?.pageHeaderViewModel?.metadata?.contentMetadataViewModel?.metadataRows) {
    for (const row of header.content.pageHeaderViewModel.metadata.contentMetadataViewModel.metadataRows) {
      for (const part of (row.metadataParts || [])) {
        if ((part.text?.content || '').includes('subscriber')) subscriberCount = part.text.content;
      }
    }
  }

  const tabs = data.contents?.twoColumnBrowseResultsRenderer?.tabs || [];
  const recentVideos = [];
  const homeTab = tabs.find(t => t.tabRenderer?.selected);
  if (homeTab) {
    for (const section of (homeTab.tabRenderer?.content?.sectionListRenderer?.contents || [])) {
      for (const shelf of (section.itemSectionRenderer?.contents || [])) {
        for (const item of (shelf.shelfRenderer?.content?.horizontalListRenderer?.items || [])) {
          if (recentVideos.length >= max) break;
          const lvm = item.lockupViewModel;
          if (lvm?.contentType === 'LOCKUP_CONTENT_TYPE_VIDEO') {
            const meta = lvm.metadata?.lockupMetadataViewModel;
            const rows = meta?.metadata?.contentMetadataViewModel?.metadataRows || [];
            let duration = '';
            for (const ov of (lvm.contentImage?.thumbnailViewModel?.overlays || [])) {
              for (const b of (ov.thumbnailBottomOverlayViewModel?.badges || [])) {
                if (b.thumbnailBadgeViewModel?.text) duration = b.thumbnailBadgeViewModel.text;
              }
            }
            recentVideos.push({
              videoId:     lvm.contentId,
              title:       meta?.title?.content || '',
              duration,
              viewsAndTime: (rows[0]?.metadataParts || []).map(p => p.text?.content).filter(Boolean).join(' | '),
              url:         'https://www.youtube.com/watch?v=' + lvm.contentId,
            });
          }
          const v = item.gridVideoRenderer;
          if (v) {
            recentVideos.push({
              videoId:     v.videoId,
              title:       v.title?.runs?.[0]?.text || v.title?.simpleText || '',
              duration:    v.thumbnailOverlays?.[0]?.thumbnailOverlayTimeStatusRenderer?.text?.simpleText || '',
              viewsAndTime: (v.shortViewCountText?.simpleText || '') + (v.publishedTimeText?.simpleText ? ' | ' + v.publishedTimeText.simpleText : ''),
              url:         'https://www.youtube.com/watch?v=' + v.videoId,
            });
          }
        }
      }
    }
  }

  return {
    channelId:       metadata.externalId || resolvedId,
    name:            metadata.title || '',
    handle:          metadata.vanityChannelUrl?.split('/').pop() || '',
    description:     (metadata.description || '').substring(0, 500),
    subscriberCount,
    channelUrl:      metadata.channelUrl || 'https://www.youtube.com/channel/' + resolvedId,
    keywords:        metadata.keywords || '',
    tabs:            tabs.map(t => t.tabRenderer?.title).filter(Boolean),
    recentVideoCount: recentVideos.length,
    recentVideos,
  };
}
