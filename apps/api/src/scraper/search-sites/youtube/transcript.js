/* @meta
{
  "name": "youtube/transcript",
  "description": "获取当前 YouTube 视频的字幕/文字稿，需在视频页面执行",
  "domain": "www.youtube.com",
  "args": {
    "lang": {"required": false, "description": "字幕语言代码，如 en、zh-Hans，省略则取第一个可用语言"}
  },
  "readOnly": true,
  "example": "bws site youtube/transcript --lang en"
}
*/

async function(args) {
  const match = location.href.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
  if (!match) return { error: 'Not on a video page', hint: '请先在 youtube.com 打开一个视频页面' };

  const videoId = match[1];
  const playerResp = window.ytInitialPlayerResponse;
  const tracks = playerResp?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
  const availableTracks = tracks.map(t => ({ lang: t.languageCode, name: t.name?.simpleText, kind: t.kind }));

  const panel = document.querySelector('ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-searchable-transcript"]');
  if (!panel) return { error: 'No transcript panel', hint: '该视频可能没有字幕', videoId, availableTracks };

  const wasHidden = panel.getAttribute('visibility') !== 'ENGAGEMENT_PANEL_VISIBILITY_EXPANDED';
  if (wasHidden) {
    panel.setAttribute('visibility', 'ENGAGEMENT_PANEL_VISIBILITY_EXPANDED');
    await new Promise(r => setTimeout(r, 2000));
  }

  if (args.lang && tracks.length > 1) {
    const langTrack = tracks.find(t => t.languageCode === args.lang);
    if (!langTrack) return {
      error: '语言 "' + args.lang + '" 不存在',
      hint: '可用语言: ' + availableTracks.map(t => t.lang + '(' + (t.name || '') + ')').join(', '),
      videoId,
    };
    const menuBtn = panel.querySelector('yt-sort-filter-sub-menu-renderer button, #menu button');
    if (menuBtn) {
      menuBtn.click();
      await new Promise(r => setTimeout(r, 500));
      for (const item of panel.querySelectorAll('tp-yt-paper-listbox tp-yt-paper-item, yt-dropdown-menu tp-yt-paper-item')) {
        if (item.textContent?.trim().toLowerCase().includes(langTrack.name?.simpleText?.toLowerCase() || args.lang)) {
          item.click();
          await new Promise(r => setTimeout(r, 2000));
          break;
        }
      }
    }
  }

  const segmentEls = panel.querySelectorAll('ytd-transcript-segment-renderer');
  if (!segmentEls.length) {
    if (wasHidden) panel.setAttribute('visibility', 'ENGAGEMENT_PANEL_VISIBILITY_HIDDEN');
    return { error: 'Transcript segments empty', hint: '字幕面板存在但为空，尝试刷新页面', videoId, availableTracks };
  }

  const segments = Array.from(segmentEls).map(seg => {
    const timeText = seg.querySelector('.segment-timestamp')?.textContent?.trim() || '';
    const text = seg.querySelector('.segment-text')?.textContent?.trim() || '';
    const parts = timeText.split(':').map(Number);
    let start = 0;
    if (parts.length === 3) start = parts[0] * 3600 + parts[1] * 60 + parts[2];
    else if (parts.length === 2) start = parts[0] * 60 + parts[1];
    else if (parts.length === 1) start = parts[0];
    return { start, startFormatted: timeText, text };
  }).filter(s => s.text);

  if (wasHidden) panel.setAttribute('visibility', 'ENGAGEMENT_PANEL_VISIBILITY_HIDDEN');

  const langTrack = args.lang ? tracks.find(t => t.languageCode === args.lang) : tracks[0];

  return {
    videoId,
    language:     langTrack?.languageCode || 'unknown',
    languageName: langTrack?.name?.simpleText || '',
    kind:         langTrack?.kind || 'manual',
    segmentCount: segments.length,
    availableTracks,
    segments,
    fullText:     segments.map(s => s.text).join(' ').substring(0, 5000),
  };
}
