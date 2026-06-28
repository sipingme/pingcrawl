/* @meta
{
  "name": "toutiao/search",
  "description": "今日头条搜索（登录时调用 API，未登录时解析 SSR 页面）",
  "domain": "so.toutiao.com",
  "args": {
    "query":  {"required": true,  "description": "搜索关键词"},
    "count":  {"required": false, "description": "返回结果数量（默认 10，最多 50）"},
    "sort":   {"required": false, "description": "排序方式: time（最新）| hot（热度），默认 time"},
    "offset": {"required": false, "description": "分页偏移（默认 0，仅 API 路径有效）"}
  },
  "readOnly": true,
  "example": "bws toutiao/search \"ai agent\" --sort time --count 20"
}
*/

async function(args) {
  if (!args.query) {
    return { error: 'Missing argument: query', hint: 'Usage: bws toutiao/search <keyword>' };
  }

  const maxCount = Math.min(parseInt(args.count) || 10, 50);
  const offset   = parseInt(args.offset) || 0;
  const sortType = (args.sort === 'hot') ? 0 : 1;   // 1 = 最新，0 = 综合热度

  // ── Step 1: 直接调搜索 API（需要登录态）──────────────────────────────
  let apiData;
  try {
    const params = new URLSearchParams({
      keyword:   args.query,
      pd:        'synthesis',
      source:    'input',
      offset:    String(offset),
      count:     String(maxCount),
      sort_type: String(sortType),
      format:    'json',
    });
    const resp = await fetch(
      'https://www.toutiao.com/api/search/content/?' + params,
      {
        credentials: 'include',
        headers: {
          'Referer': 'https://so.toutiao.com/search/?keyword=' + encodeURIComponent(args.query),
          'Accept':  'application/json, text/plain, */*',
        },
      }
    );
    if (resp.ok) apiData = await resp.json();
  } catch (_) { /* 网络错误，进入降级 */ }

  if (apiData?.data?.length > 0) {
    return buildResult(args.query, sortType, offset, parseApiItems(apiData.data, offset), 'api');
  }

  // ── Step 2: 抓 so.toutiao.com 搜索页，解析 Druid SSR 卡片数据 ───────
  // www.toutiao.com/search/ 会 301 跳转到 so.toutiao.com/search/，直接用后者
  const pageUrl = 'https://so.toutiao.com/search/?dvpf=pc'
    + '&keyword='   + encodeURIComponent(args.query)
    + '&sort_type=' + sortType;

  let pageHtml = '';
  try {
    const resp = await fetch(pageUrl, {
      credentials: 'include',
      headers: { 'Accept': 'text/html,application/xhtml+xml' },
    });
    if (resp.ok) pageHtml = await resp.text();
  } catch (_) { /* 网络错误 */ }

  if (pageHtml) {
    const ssrItems = extractSSR(pageHtml, maxCount, offset);
    if (ssrItems.length > 0) {
      return buildResult(args.query, sortType, offset, ssrItems, 'ssr');
    }

    const domItems = extractDOM(pageHtml, maxCount);
    if (domItems.length > 0) {
      return buildResult(args.query, sortType, offset, domItems, 'dom');
    }
  }

  // ── Step 3: 全部失败 ─────────────────────────────────────────────────
  const isBlocked  = apiData?.extra_data?.traffic_identification === 'Block';
  const isNotLogin = apiData?.extra_data?.ecom_data?.is_login === false;

  if (isBlocked || isNotLogin) {
    return {
      error:     '今日头条搜索需要登录',
      hint:      '请在 OpenClaw 浏览器中登录头条，然后重试',
      login_url: 'https://www.toutiao.com',
    };
  }

  return { error: 'No results found', query: args.query };

  // ── 工具函数 ─────────────────────────────────────────────────────────

  /** 解析 API 直接返回的 data 列表 */
  function parseApiItems(list, skip) {
    return list
      .filter(item => item.title || item.content)
      .map((item, i) => ({
        rank:          i + 1 + skip,
        title:         item.title || '',
        snippet:       (item.abstract || item.content || '').substring(0, 300),
        source:        item.source || item.media_name || '',
        publish_time:  item.publish_time
          ? new Date(item.publish_time * 1000).toISOString().replace('T', ' ').slice(0, 16)
          : (item.datetime || ''),
        url:           item.article_url || item.display_url || item.share_url || '',
        article_id:    item.id || item.item_id || '',
        hot_value:     item.hot || 0,
        comment_count: item.comment_count || 0,
        tag:           item.tag || item.pd_content_type || '',
      }));
  }

  /**
   * 解析 so.toutiao.com 搜索页 HTML 中的 Druid 卡片系统。
   * 每条结果是一个 <script data-druid-card-data-id="..." type="application/json"> 标签。
   *
   * template_key 分类：
   *   "undefined-default"   → 站内头条文章
   *   "67-toutiao_web" 等   → 外站网页（头条搜索收录）
   *   "SearchBar/Filter/BottomBar" / "76-*" / "20-*" → UI 框架卡片，跳过
   */
  function extractSSR(html, limit, skip) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const scripts = doc.querySelectorAll('script[data-druid-card-data-id][type="application/json"]');

    const SKIP_TEMPLATES = new Set([
      'SearchBar', 'SearchFilter', 'BottomBar', '76-undefined', '20-undefined',
    ]);

    const items = [];

    for (const script of scripts) {
      if (items.length >= skip + limit) break;
      try {
        const json = JSON.parse(script.textContent);
        const d = json?.data;
        if (!d) continue;

        const tpl = d.template_key || '';
        if (SKIP_TEMPLATES.has(tpl)) continue;

        // 站内头条文章
        if (tpl === 'undefined-default' || (!tpl.startsWith('67-') && d.item_id)) {
          const title = d.title || '';
          if (!title) continue;
          items.push({
            title,
            snippet:       (d.abstract || '').substring(0, 300),
            source:        d.source || d.media_name || '',
            publish_time:  d.datetime || (d.publish_time
              ? new Date(parseInt(d.publish_time) * 1000).toISOString().replace('T', ' ').slice(0, 16)
              : ''),
            url:           d.article_url || d.open_url || d.source_url || '',
            article_id:    d.id || d.item_id || '',
            hot_value:     d.digg_count || 0,
            comment_count: d.comment_count || 0,
            tag:           'article',
          });
          continue;
        }

        // 外站网页（template_key 以 "67-" 开头）
        if (tpl.startsWith('67-') || d.ala_src === 'toutiao_web') {
          const display = d.display || {};
          const title = display?.title?.text || d.title || '';
          if (!title) continue;
          const info = display?.info || {};
          items.push({
            title,
            snippet:       (display?.summary?.text || display?.emphasized?.summary || '').substring(0, 300),
            source:        info.site_name || d.host || '',
            publish_time:  info.time_factor_string || '',
            url:           d.url || info.url || '',
            article_id:    d.id_str || '',
            hot_value:     0,
            comment_count: 0,
            tag:           'web',
          });
          continue;
        }

        // 未知模板兜底：只要有标题就提取
        const fallbackTitle = d.title || d.display?.title?.text || '';
        if (fallbackTitle) {
          items.push({
            title:         fallbackTitle,
            snippet:       (d.abstract || d.display?.summary?.text || '').substring(0, 300),
            source:        d.source || d.media_name || '',
            publish_time:  d.datetime || '',
            url:           d.article_url || d.url || d.open_url || '',
            article_id:    d.id || d.item_id || d.id_str || '',
            hot_value:     0,
            comment_count: 0,
            tag:           tpl || 'unknown',
          });
        }
      } catch (_) { /* 单条解析失败，跳过 */ }
    }

    return items.slice(skip, skip + limit).map((item, i) => ({
      rank: i + 1 + skip,
      ...item,
    }));
  }

  /** DOM 最终兜底：从 <a href> 中抓文章链接和标题 */
  function extractDOM(html, limit) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const seen = new Set();
    const results = [];
    for (const a of doc.querySelectorAll('a[href*="/article/"], a[href*="toutiao.com/a"]')) {
      const title = a.textContent.trim();
      const href  = a.getAttribute('href') || '';
      if (!title || title.length < 4 || seen.has(href)) continue;
      seen.add(href);
      results.push({
        rank:          results.length + 1,
        title,
        snippet:       '',
        source:        '',
        publish_time:  '',
        url:           href.startsWith('http') ? href : 'https://so.toutiao.com' + href,
        article_id:    '',
        hot_value:     0,
        comment_count: 0,
        tag:           '',
      });
      if (results.length >= limit) break;
    }
    return results;
  }

  function buildResult(query, sortType, offset, results, source) {
    return {
      query,
      sort:     sortType === 1 ? 'time' : 'hot',
      offset,
      count:    results.length,
      has_more: results.length >= maxCount,
      source,   // 'api' | 'ssr' | 'dom'
      results,
    };
  }
}
