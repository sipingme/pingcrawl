/* @meta
{
  "name": "youtube/comments",
  "description": "获取 YouTube 视频评论，需要登录，支持通过 ID 或当前页面",
  "domain": "www.youtube.com",
  "args": {
    "id":    {"required": false, "description": "视频 ID（省略则读取当前页面视频）"},
    "count": {"required": false, "description": "返回数量（默认 20，最多 100）"}
  },
  "readOnly": true,
  "example": "bws site youtube/comments dQw4w9WgXcQ --count 10"
}
*/

async function(args) {
  const currentUrl = location.href;
  let videoId = args.id;
  const max = Math.min(parseInt(args.count) || 20, 100);

  if (!videoId) {
    const m = currentUrl.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
    if (m) videoId = m[1];
  }
  if (!videoId) return { error: 'No video ID', hint: '请提供视频 ID 或在 YouTube 视频页执行' };

  const cfg = window.ytcfg?.data_ || {};
  const apiKey = cfg.INNERTUBE_API_KEY;
  const context = cfg.INNERTUBE_CONTEXT;
  if (!apiKey || !context) return { error: 'YouTube config not found', hint: '请在 OpenClaw 浏览器中打开 youtube.com' };

  // Step 1: 获取评论 continuation token
  let continuationToken = null;
  if (currentUrl.includes('watch?v=' + videoId) && window.ytInitialData) {
    const results = window.ytInitialData.contents?.twoColumnWatchNextResults?.results?.results?.contents || [];
    const commentSection = results.find(i => i.itemSectionRenderer?.targetId === 'comments-section');
    continuationToken = commentSection?.itemSectionRenderer?.contents?.[0]?.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token;
  }
  if (!continuationToken) {
    const nextResp = await fetch('/youtubei/v1/next?key=' + apiKey + '&prettyPrint=false', {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ context, videoId }),
    });
    if (!nextResp.ok) return { error: 'HTTP ' + nextResp.status };
    const nextData = await nextResp.json();
    const results = nextData.contents?.twoColumnWatchNextResults?.results?.results?.contents || [];
    const commentSection = results.find(i => i.itemSectionRenderer?.targetId === 'comments-section');
    continuationToken = commentSection?.itemSectionRenderer?.contents?.[0]?.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token;
  }
  if (!continuationToken) return { error: 'No comment section', hint: '该视频可能已关闭评论' };

  // Step 2: 拉取评论
  const commentResp = await fetch('/youtubei/v1/next?key=' + apiKey + '&prettyPrint=false', {
    method: 'POST', credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ context, continuation: continuationToken }),
  });
  if (!commentResp.ok) return { error: 'HTTP ' + commentResp.status };

  const commentData = await commentResp.json();
  const mutations = commentData.frameworkUpdates?.entityBatchUpdate?.mutations || [];
  const commentEntities = mutations.filter(m => m.payload?.commentEntityPayload).slice(0, max);

  let headerInfo = '';
  for (const action of (commentData.onResponseReceivedEndpoints || [])) {
    for (const item of (action.reloadContinuationItemsCommand?.continuationItems || [])) {
      if (item.commentsHeaderRenderer) {
        headerInfo = item.commentsHeaderRenderer.countText?.runs?.map(r => r.text).join('') || '';
      }
    }
  }

  const comments = commentEntities.map((m, i) => {
    const p = m.payload.commentEntityPayload;
    return {
      rank:          i + 1,
      author:        p.author?.displayName || '',
      text:          (p.properties?.content?.content || '').substring(0, 500),
      publishedTime: p.properties?.publishedTime || '',
      likes:         p.toolbar?.likeCountNotliked || '0',
      replyCount:    p.toolbar?.replyCount || '0',
      isPinned:      !!(p.pinnedText),
    };
  });

  return { videoId, commentCountText: headerInfo, fetchedCount: comments.length, comments };
}
