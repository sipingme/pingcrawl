/* @meta
{
  "name": "x/search",
  "description": "X (Twitter) 推文搜索，Latest 时间线降序。需要在浏览器中登录 X 账号",
  "domain": "x.com",
  "args": {
    "query":   {"required": true,  "description": "搜索关键词"},
    "count":   {"required": false, "description": "返回数量（默认 10，最多 20）"},
    "product": {"required": false, "description": "排序方式：Latest（最新，默认）或 Top（热门）"}
  },
  "readOnly": true,
  "example": "bws x/search \"ai search\" --count 3"
}
*/
async function(args) {
  const query   = args.query || args._[0] || '';
  const count   = Math.min(parseInt(args.count || 10, 10), 20);
  const product = args.product || 'Latest';  // Latest | Top | People | Photos | Videos

  const BEARER    = 'AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCbkeySUsFC_0o';
  const QUERY_ID  = 'XN_HccZ9SU-miQVvwTAlFQ';

  // Read ct0 CSRF token from browser cookies
  const ct0 = document.cookie.split('; ')
    .find(r => r.startsWith('ct0='))
    ?.split('=')[1] || '';

  if (!ct0) {
    return {
      error: '未获取到认证信息，请确认已在浏览器中登录 X (x.com) 账号',
      query,
      items: [],
    };
  }

  const variables = JSON.stringify({
    rawQuery:    query,
    count:       count,
    querySource: 'typed_query',
    product:     product,
  });

  const features = JSON.stringify({
    rweb_video_screen_enabled: false,
    rweb_cashtags_enabled: true,
    profile_label_improvements_pcf_label_in_post_enabled: true,
    responsive_web_profile_redirect_enabled: true,
    rweb_tipjar_consumption_enabled: true,
    verified_phone_label_enabled: false,
    creator_subscriptions_tweet_preview_api_enabled: true,
    responsive_web_graphql_timeline_navigation_enabled: true,
    responsive_web_graphql_skip_user_profile_image_extensions_enabled: false,
    premium_content_api_read_enabled: false,
    communities_web_enable_tweet_community_results_fetch: true,
    c9s_tweet_anatomy_moderator_badge_enabled: true,
    responsive_web_grok_analyze_button_fetch_trends_enabled: false,
    responsive_web_grok_analyze_post_followups_enabled: false,
    responsive_web_jetfuel_frame: false,
    responsive_web_grok_share_attachment_enabled: false,
    responsive_web_grok_annotations_enabled: false,
    articles_preview_enabled: true,
    responsive_web_edit_tweet_api_enabled: true,
    graphql_is_translatable_rweb_tweet_is_translatable_enabled: true,
    view_counts_everywhere_api_enabled: true,
    longform_notetweets_consumption_enabled: true,
    responsive_web_twitter_article_tweet_consumption_enabled: true,
    content_disclosure_indicator_enabled: true,
    content_disclosure_ai_generated_indicator_enabled: false,
    responsive_web_grok_show_grok_translated_post: false,
    responsive_web_grok_analysis_button_from_backend: false,
    post_ctas_fetch_enabled: false,
    freedom_of_speech_not_reach_fetch_enabled: false,
    standardized_nudges_misinfo: true,
    tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled: true,
    longform_notetweets_rich_text_read_enabled: true,
    longform_notetweets_inline_media_enabled: true,
    responsive_web_grok_image_annotation_enabled: false,
    responsive_web_grok_imagine_annotation_enabled: false,
    responsive_web_grok_community_note_auto_translation_is_enabled: false,
    responsive_web_enhance_cards_enabled: false,
  });

  const fieldToggles = JSON.stringify({
    withArticleRichContentState: true,
    withArticlePlainText: false,
  });

  const params = new URLSearchParams({ variables, features, fieldToggles });
  const url = `https://x.com/i/api/graphql/${QUERY_ID}/SearchTimeline?${params}`;

  const resp = await fetch(url, {
    credentials: 'include',
    headers: {
      'Authorization':             `Bearer ${BEARER}`,
      'x-csrf-token':              ct0,
      'x-twitter-active-user':     'yes',
      'x-twitter-client-language': 'en',
      'Content-Type':              'application/json',
      'Referer':                   `https://x.com/search?q=${encodeURIComponent(query)}&src=typed_query&f=live`,
    },
  });

  if (!resp.ok) {
    const err = await resp.text();
    return { error: `HTTP ${resp.status}: ${err.slice(0, 200)}`, query, items: [] };
  }

  const data = await resp.json();

  // Navigate the nested GraphQL response
  const instructions =
    data?.data?.search_by_raw_query?.search_timeline?.timeline?.instructions || [];

  const entries = instructions
    .filter(i => i.type === 'TimelineAddEntries')
    .flatMap(i => i.entries || []);

  const items = [];
  for (const entry of entries) {
    const content = entry?.content;
    if (!content) continue;

    // Top-level tweet item
    const tweetResult =
      content?.itemContent?.tweet_results?.result ||
      content?.itemContent?.tweet_results?.result?.tweet;
    if (!tweetResult) continue;

    const legacy = tweetResult.legacy || tweetResult.tweet?.legacy;
    const user   = tweetResult.core?.user_results?.result?.legacy ||
                   tweetResult.tweet?.core?.user_results?.result?.legacy;
    if (!legacy) continue;

    const tweetId    = tweetResult.rest_id || tweetResult.tweet?.rest_id || '';
    const screenName = user?.screen_name || '';
    const name       = user?.name || '';
    const text       = (legacy.full_text || legacy.text || '').replace(/https?:\/\/t\.co\/\S+/g, '').trim();
    const created    = legacy.created_at || '';
    const date       = created
      ? new Date(created).toISOString().slice(0, 16).replace('T', ' ')
      : '';

    items.push({
      id:      tweetId,
      author:  screenName ? `@${screenName} (${name})` : name,
      date,
      text,
      url:     tweetId && screenName ? `https://x.com/${screenName}/status/${tweetId}` : '',
      likes:   legacy.favorite_count || 0,
      retweets: legacy.retweet_count  || 0,
    });

    if (items.length >= count) break;
  }

  return {
    query,
    product,
    count: items.length,
    items,
  };
}
