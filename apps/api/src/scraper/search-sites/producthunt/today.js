/* @meta
{
  "name": "producthunt/today",
  "description": "Product Hunt 今日热门产品，需要打开过 producthunt.com，返回产品名/标语/票数/话题",
  "domain": "www.producthunt.com",
  "args": {
    "count": {"required": false, "description": "返回数量（默认 20，最多 50）"}
  },
  "readOnly": true,
  "example": "bws site producthunt/today --count 10"
}
*/

async function(args) {
  const count = Math.min(parseInt(args.count) || 20, 50);

  // 策略 1：GraphQL API（需要浏览 producthunt.com 时的 session）
  try {
    const today = new Date();
    const dateStr = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2,'0') + '-' + String(today.getDate()).padStart(2,'0');
    const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
    const headers = { 'Content-Type': 'application/json', 'Accept': 'application/json' };
    if (csrfToken) headers['X-CSRF-Token'] = csrfToken;

    const query = `query { homefeed(date: "${dateStr}T00:00:00Z", first: 50) { edges { node { ... on Post { id name tagline description votesCount commentsCount slug url website reviewsRating thumbnailUrl topics(first:5){edges{node{name}}} makers{name username} } } } } }`;
    const gqlResp = await fetch('/frontend/graphql', { method: 'POST', headers, credentials: 'include', body: JSON.stringify({ query }) });

    if (gqlResp.ok) {
      const gqlData = await gqlResp.json();
      const edges = gqlData?.data?.homefeed?.edges;
      if (edges?.length > 0) {
        const products = edges.map(e => e.node).filter(n => n?.name).slice(0, count).map((p, i) => ({
          rank:        i + 1, id: p.id, name: p.name,
          tagline:     p.tagline || '',
          description: (p.description || '').substring(0, 300),
          votes:       p.votesCount || 0,
          comments:    p.commentsCount || 0,
          url:         p.url || ('https://www.producthunt.com/posts/' + p.slug),
          website:     p.website || '',
          rating:      p.reviewsRating || null,
          thumbnail:   p.thumbnailUrl || '',
          topics:      (p.topics?.edges || []).map(t => t.node?.name).filter(Boolean),
          makers:      (p.makers || []).map(m => m.name || m.username).filter(Boolean),
        }));
        return { source: 'graphql', date: dateStr, count: products.length, products };
      }
    }
  } catch {}

  // 策略 2：__NEXT_DATA__
  try {
    const nextDataEl = document.querySelector('#__NEXT_DATA__');
    if (nextDataEl) {
      const nd = JSON.parse(nextDataEl.textContent);
      const pp = nd?.props?.pageProps;
      const posts = pp?.posts || pp?.homefeed?.edges?.map(e => e.node) || pp?.data?.homefeed?.edges?.map(e => e.node) || [];
      if (posts.length > 0) {
        const products = posts.slice(0, count).map((p, i) => ({
          rank: i + 1, id: p.id, name: p.name,
          tagline:     p.tagline || '',
          description: (p.description || '').substring(0, 300),
          votes:       p.votesCount || p.votes_count || 0,
          comments:    p.commentsCount || p.comments_count || 0,
          url:         p.url || ('https://www.producthunt.com/posts/' + (p.slug || '')),
          website:     p.website || '',
          topics:      (p.topics || []).map(t => (typeof t === 'string' ? t : t.name || '')).filter(Boolean),
          makers:      (p.makers || []).map(m => m.name || m.username || '').filter(Boolean),
        }));
        return { source: 'nextdata', count: products.length, products };
      }
    }
  } catch {}

  // 策略 3：Apollo cache
  try {
    const apolloState = window.__APOLLO_STATE__ || window.__APOLLO_CLIENT__?.cache?.data?.data;
    if (apolloState) {
      const products = Object.keys(apolloState)
        .filter(k => k.startsWith('Post:'))
        .map(k => apolloState[k])
        .filter(p => p?.name)
        .sort((a, b) => (b.votesCount || 0) - (a.votesCount || 0))
        .slice(0, count)
        .map((p, i) => ({
          rank: i + 1, id: p.id, name: p.name,
          tagline:  p.tagline || '',
          votes:    p.votesCount || 0,
          comments: p.commentsCount || 0,
          url:      p.url || ('https://www.producthunt.com/posts/' + (p.slug || '')),
        }));
      if (products.length > 0) return { source: 'apollo_cache', count: products.length, products };
    }
  } catch {}

  // 策略 4：Atom feed（无票数，但始终可用）
  try {
    const feedResp = await fetch('https://www.producthunt.com/feed', { credentials: 'include' });
    if (feedResp.ok) {
      const xmlDoc = new DOMParser().parseFromString(await feedResp.text(), 'application/xml');
      const products = [];
      for (const entry of xmlDoc.querySelectorAll('entry')) {
        const title   = entry.querySelector('title')?.textContent?.trim() || '';
        const content = entry.querySelector('content')?.textContent?.replace(/<[^>]*>/g, '').trim() || '';
        const link    = entry.querySelector('link[rel="alternate"]')?.getAttribute('href') || '';
        const author  = entry.querySelector('author name')?.textContent?.trim() || '';
        const id      = entry.querySelector('id')?.textContent?.match(/Post\/(\d+)/)?.[1] || '';
        if (!title) continue;
        products.push({ rank: products.length + 1, id, name: title, tagline: content.substring(0, 200), author, url: link, votes: null });
        if (products.length >= count) break;
      }
      if (products.length > 0) return { source: 'atom_feed', note: '票数不可用，请先打开 producthunt.com 获取完整数据', count: products.length, products };
    }
  } catch {}

  return { error: '无法获取 Product Hunt 数据', hint: '请先在 OpenClaw 浏览器中打开 www.producthunt.com，然后重试' };
}
