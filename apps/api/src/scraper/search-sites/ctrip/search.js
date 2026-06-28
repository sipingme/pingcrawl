/* @meta
{
  "name": "ctrip/search",
  "description": "携程旅行目的地/景点搜索，需要登录，返回酒店/景点/目的地信息",
  "domain": "www.ctrip.com",
  "args": {
    "query": {"required": true, "description": "搜索关键词，如城市名或景点名，例如 三亚、西湖"}
  },
  "readOnly": true,
  "example": "bws site ctrip/search \"三亚\""
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws site ctrip/search <destination>' };

  const query = args.query;

  // 策略 1：移动端 suggest API
  try {
    const resp = await fetch('https://m.ctrip.com/restapi/h5api/searchapp/search?action=onekeyali&keyword=' + encodeURIComponent(query), { credentials: 'include' });
    if (resp.ok) {
      const d = await resp.json();
      if (d?.data || d?.result) return { query, source: 'suggest_api', data: d.data || d.result || d };
    }
  } catch {}

  // 策略 2：酒店搜索页 __INITIAL_STATE__
  try {
    const resp = await fetch('https://hotels.ctrip.com/hotels/list?keyword=' + encodeURIComponent(query), { credentials: 'include' });
    if (resp.ok) {
      const html = await resp.text();
      const doc  = new DOMParser().parseFromString(html, 'text/html');

      for (const script of doc.querySelectorAll('script')) {
        const m = (script.textContent || '').match(/window\.__INITIAL_STATE__\s*=\s*(\{[\s\S]*?\});?\s*(?:window\.|<\/script>|$)/);
        if (m) {
          try {
            const state = JSON.parse(m[1]);
            const hotelList = state.hotelList || state.list || state.hotels;
            if (Array.isArray(hotelList) && hotelList.length) {
              return {
                query, source: 'hotel_initial_state',
                count: hotelList.length,
                hotels: hotelList.slice(0, 15).map(h => ({
                  name:         h.hotelName || h.name,
                  star:         h.star,
                  score:        h.score,
                  commentCount: h.commentCount,
                  price:        h.price || h.minPrice,
                  address:      h.address,
                  url:          h.url || h.detailUrl,
                })),
              };
            }
          } catch {}
        }
      }

      // DOM 降级解析
      const hotelCards = doc.querySelectorAll('[class*="hotel-card"], [class*="hotelList"], li[class*="list-item"]');
      if (hotelCards.length) {
        const hotels = [];
        for (const card of hotelCards) {
          const name = card.querySelector('a[class*="name"], h2, [class*="hotel_name"]')?.textContent?.trim();
          if (name) hotels.push({
            name,
            score:   card.querySelector('[class*="score"], [class*="rating"]')?.textContent?.trim() || '',
            price:   card.querySelector('[class*="price"]')?.textContent?.trim() || '',
            address: card.querySelector('[class*="address"], [class*="location"]')?.textContent?.trim() || '',
          });
        }
        if (hotels.length) return { query, source: 'hotel_html', count: hotels.length, hotels: hotels.slice(0, 15) };
      }
    }
  } catch {}

  // 策略 3：旅游目的地页
  try {
    const resp = await fetch('https://you.ctrip.com/SearchSite/Default/Destination?keyword=' + encodeURIComponent(query), { credentials: 'include' });
    if (resp.ok) {
      const doc = new DOMParser().parseFromString(await resp.text(), 'text/html');
      const results = [];
      for (const el of doc.querySelectorAll('[class*="result"], [class*="dest-item"], .list_mod_item')) {
        const linkEl = el.querySelector('a[href]');
        const nameEl = el.querySelector('h2, h3, [class*="name"], [class*="title"]');
        if (linkEl && nameEl) results.push({ name: nameEl.textContent.trim(), url: linkEl.getAttribute('href') || '' });
      }
      if (results.length) return { query, source: 'destination_search', count: results.length, results: results.slice(0, 15) };
    }
  } catch {}

  // 策略 4：全站搜索
  try {
    const resp = await fetch('https://www.ctrip.com/global-search/result?keyword=' + encodeURIComponent(query), { credentials: 'include' });
    if (resp.ok) {
      const doc = new DOMParser().parseFromString(await resp.text(), 'text/html');
      const seen = new Set();
      const results = [];
      for (const a of doc.querySelectorAll('a[href]')) {
        const text = a.textContent.trim();
        const href = a.getAttribute('href') || '';
        if (text.length > 4 && text.length < 200 && href.includes('ctrip.com') && !href.includes('javascript:')) {
          if (!seen.has(text)) { seen.add(text); results.push({ title: text, url: href }); }
        }
      }
      if (results.length) return { query, source: 'global_search', count: results.length, results: results.slice(0, 20) };
    }
  } catch {}

  return { error: '未找到结果', hint: '请先在 OpenClaw 浏览器中打开 www.ctrip.com 并登录，然后重试' };
}
