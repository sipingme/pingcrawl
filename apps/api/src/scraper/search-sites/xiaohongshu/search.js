/* @meta
{
  "name": "xiaohongshu/search",
  "description": "搜索小红书笔记（支持按时间/热度/综合排序，需要登录）",
  "domain": "www.xiaohongshu.com",
  "args": {
    "query":  {"required": true,  "description": "搜索关键词"},
    "count":  {"required": false, "description": "返回数量（默认 10，最多 20）"},
    "sort":   {"required": false, "description": "排序: time（最新）| hot（最热）| relevance（综合），默认 relevance"},
    "type":   {"required": false, "description": "笔记类型: all（全部）| video（视频）| image（图文），默认 all"}
  },
  "readOnly": true,
  "example": "bws xiaohongshu/search \"ai search\" --sort time --count 3"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws xiaohongshu/search <keyword>' };

  const maxCount = Math.min(parseInt(args.count) || 10, 20);
  const sortMap  = { time: 'time_descending', hot: 'popularity_descending', relevance: 'general' };
  const sortType = sortMap[args.sort] || 'general';
  const noteType = { video: 1, image: 2, all: 0 }[args.type] || 0;

  // ── Step 1: 同时拦截 fetch 和 XHR，等待搜索 API 响应 ────────────

  let captured = null;

  // 拦截 fetch（新版小红书主要使用 fetch）
  const origFetch = window.fetch;
  window.fetch = async function(input, init) {
    const url = typeof input === 'string' ? input : input?.url;
    const resp = await origFetch.apply(this, arguments);
    if (!captured && url?.includes('search/notes')) {
      try {
        const clone = resp.clone();
        captured = await clone.json();
      } catch (_) {}
    }
    return resp;
  };

  // 拦截 XHR（兼容旧版路径）
  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function(m, u) {
    this.__url = u;
    return origOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function() {
    if (this.__url?.includes('search/notes')) {
      const x = this;
      const orig = x.onreadystatechange;
      x.onreadystatechange = function() {
        if (x.readyState === 4 && !captured) {
          try { captured = JSON.parse(x.responseText); } catch (_) {}
        }
        if (orig) orig.apply(this, arguments);
      };
    }
    return origSend.apply(this, arguments);
  };

  // ── Step 2: 通过 Pinia store 触发搜索 ────────────────────────────

  try {
    const app = document.querySelector('#app')?.__vue_app__;
    const pinia = app?.config?.globalProperties?.$pinia;
    if (!pinia?._s) {
      return { error: 'Page not ready', hint: '请在 OpenClaw 中登录小红书：openclaw browser open https://www.xiaohongshu.com' };
    }

    const searchStore = pinia._s.get('search');
    if (!searchStore) {
      return { error: 'Search store not found', hint: '请刷新 www.xiaohongshu.com 后重试' };
    }

    // 设置排序方式（如果 store 支持）
    if (typeof searchStore.mutateSort === 'function') {
      searchStore.mutateSort(sortType);
    } else if (typeof searchStore.setSortType === 'function') {
      searchStore.setSortType(sortType);
    }

    // 设置笔记类型（如果 store 支持）
    if (noteType !== 0 && typeof searchStore.mutateNoteType === 'function') {
      searchStore.mutateNoteType(noteType);
    }

    // 触发搜索
    searchStore.mutateSearchValue(args.query);
    await searchStore.loadMore();
    await new Promise(r => setTimeout(r, 800));

  } finally {
    window.fetch = origFetch;
    XMLHttpRequest.prototype.open = origOpen;
    XMLHttpRequest.prototype.send = origSend;
  }

  // ── Step 3: 解析结果 ──────────────────────────────────────────────

  if (!captured) {
    return {
      error: 'No API response captured',
      hint: '可能原因：1) 未登录小红书  2) 页面结构已更新  3) 请求被拦截',
      login_url: 'https://www.xiaohongshu.com'
    };
  }

  if (!captured.success) {
    return { error: captured.msg || 'Search failed', hint: '请检查登录状态' };
  }

  const rawItems = captured.data?.items || [];
  const notes = rawItems.slice(0, maxCount).map((item, i) => {
    const card = item.note_card || {};
    const info = card.interact_info || {};
    return {
      rank:       i + 1,
      id:         item.id || '',
      title:      card.display_title || card.title || '',
      type:       card.type || '',
      url:        'https://www.xiaohongshu.com/explore/' + item.id,
      author:     card.user?.nickname || '',
      author_id:  card.user?.user_id || '',
      likes:      info.liked_count || 0,
      collects:   info.collected_count || 0,
      comments:   info.comment_count || 0,
      cover:      card.cover?.url_default || card.cover?.url || '',
      xsec_token: item.xsec_token || ''
    };
  });

  return {
    query:    args.query,
    sort:     args.sort || 'relevance',
    count:    notes.length,
    has_more: captured.data?.has_more || false,
    notes
  };
}
