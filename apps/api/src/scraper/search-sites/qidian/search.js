/* @meta
{
  "name": "qidian/search",
  "description": "起点中文网小说搜索，需要登录，返回书名/作者/分类/字数/状态/简介",
  "domain": "www.qidian.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词，如 仙侠、系统流"},
    "page":  {"required": false, "description": "页码（默认 1）"}
  },
  "readOnly": true,
  "example": "bws site qidian/search \"仙侠\""
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws site qidian/search <keyword>' };

  const page = parseInt(args.page) || 1;
  const kw   = encodeURIComponent(args.query);
  const url  = 'https://www.qidian.com/so/' + kw + '.html' + (page > 1 ? '?page=' + page : '');

  const resp = await fetch(url, { credentials: 'include' });
  if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: '请在 OpenClaw 浏览器中先打开 www.qidian.com' };

  const html = await resp.text();
  const doc  = new DOMParser().parseFromString(html, 'text/html');

  // 优先提取页面内嵌 JSON 数据
  for (const s of doc.querySelectorAll('script')) {
    const text = s.textContent || '';
    for (const pat of [
      /g_search_data\s*=\s*(\{[\s\S]*?\});/,
      /window\.__INITIAL_STATE__\s*=\s*(\{[\s\S]*?\});/,
      /"bookList"\s*:\s*(\[[\s\S]*?\])\s*[,}]/,
    ]) {
      const m = text.match(pat);
      if (m) {
        try {
          const jsonData = JSON.parse(m[1]);
          const bookList = jsonData.bookList || jsonData.books || jsonData.data?.bookList || [];
          if (Array.isArray(bookList) && bookList.length > 0) {
            const books = bookList.map((b, i) => ({
              rank:        i + 1,
              id:          b.bookId || b.bid || b.id,
              title:       b.bookName || b.bName || b.title || b.name,
              author:      b.authorName || b.author || b.aName,
              category:    b.catName || b.category || b.cat,
              description: (b.desc || b.description || b.intro || '').substring(0, 300),
              wordCount:   b.totalWordCount || b.wordCount || b.cnt || null,
              status:      b.isFinish === 1 ? '完结' : b.isFinish === 0 ? '连载' : b.state || null,
              cover:       b.bookCoverUrl || b.cover || null,
              url:         'https://book.qidian.com/info/' + (b.bookId || b.bid || b.id) + '/',
            }));
            return { query: args.query, page, count: books.length, books };
          }
        } catch {}
      }
    }
  }

  // DOM 解析
  const resultItems = doc.querySelectorAll(
    '.res-book-item, .book-result-item, li[data-bid], .search-result-page .book-img-text li'
  );

  if (resultItems.length > 0) {
    const seen = new Set();
    const books = [];

    for (const el of resultItems) {
      const titleEl = el.querySelector('h2 a, h3 a, h4 a, [class*="title"] a');
      const title = titleEl ? titleEl.textContent.trim() : '';
      if (!title) continue;

      const href    = titleEl?.getAttribute('href') || '';
      const idMatch = href.match(/\/(?:info|book)\/(\d+)/);
      const bookId  = idMatch ? idMatch[1] : (el.getAttribute('data-bid') || null);
      if (bookId && seen.has(bookId)) continue;
      if (bookId) seen.add(bookId);

      const fullText = (el.textContent || '').replace(/\s+/g, ' ').trim();
      let author = '', category = '', status = null, wordCount = null;

      const metaMatch = fullText.match(/([^\s|]{2,})\s*\|([^|]+)\|(\S+)/);
      if (metaMatch) { author = metaMatch[1].trim(); category = metaMatch[2].trim(); if (['连载','完结'].includes(metaMatch[3].trim())) status = metaMatch[3].trim(); }

      const descMatch = fullText.match(/\|(连载|完结)\s+(.+?)(?:\s+最新更新|$)/);
      const description = descMatch ? descMatch[2].trim().substring(0, 300) : '';

      const wcMatch = fullText.match(/([\d,.]+)\s*万(?:总字数|字)/);
      if (wcMatch) wordCount = wcMatch[1] + '万字';

      let cover = el.querySelector('img[src*="bookcover"], img[src*="qdbimg"]')?.getAttribute('src') || null;
      if (cover?.startsWith('//')) cover = 'https:' + cover;

      books.push({
        rank:  books.length + 1, id: bookId, title, author, category,
        description, wordCount, status, cover,
        url: bookId ? 'https://book.qidian.com/info/' + bookId + '/' : ('https://www.qidian.com' + href),
      });
    }

    if (books.length > 0) {
      return { query: args.query, page, count: books.length, has_more: doc.querySelector('[class*="pagination"]')?.textContent.includes('下一页') || false, books };
    }
  }

  return { error: '未找到结果', hint: '请先在 OpenClaw 浏览器中打开 www.qidian.com，或尝试不同关键词' };
}
