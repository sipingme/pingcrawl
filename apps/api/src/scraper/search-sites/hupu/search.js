/* @meta
{
  "name": "hupu/search",
  "description": "虎扑 BBS 帖子搜索，无需登录，返回标题/板块/回复数/链接",
  "domain": "bbs.hupu.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词"},
    "count": {"required": false, "description": "返回数量（默认 10，最多 30）"}
  },
  "readOnly": true,
  "example": "bws site hupu/search \"NBA\" --count 5"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws site hupu/search <keyword>' };

  const count = Math.min(parseInt(args.count) || 10, 30);
  const url = 'https://bbs.hupu.com/search?q=' + encodeURIComponent(args.query) + '&type=post';

  const resp = await fetch(url);
  if (!resp.ok) return { error: 'HTTP ' + resp.status };

  const html = await resp.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const strip = (s) => (s || '').replace(/<[^>]*>/g, '').trim();

  const results = [];

  // 搜索结果列表
  const items = doc.querySelectorAll('.list-item-wrap, .post-item, .thread-item, li[class*="item"]');

  for (const item of items) {
    if (results.length >= count) break;

    const titleEl = item.querySelector('a[href*="/post/"], a.t-title, .t-info > a, h3 a, h4 a');
    if (!titleEl) continue;

    const title = strip(titleEl.textContent);
    if (!title) continue;

    const href = titleEl.getAttribute('href') || '';
    const url = href.startsWith('http') ? href : 'https://bbs.hupu.com' + href;

    const repliesEl = item.querySelector('.t-replies, .reply-count, [class*="reply"]');
    const replies = parseInt((repliesEl?.textContent || '').replace(/\D/g, '')) || 0;

    const forumEl = item.querySelector('.t-label a, .forum-name, [class*="forum"]');
    const forum = strip(forumEl?.textContent || '');

    const timeEl = item.querySelector('.t-time, time, [class*="time"]');
    const time = strip(timeEl?.textContent || '');

    results.push({ title, url, replies, forum, time });
  }

  if (results.length === 0) {
    return {
      error: 'No results found',
      hint: '请尝试其他关键词，或访问 bbs.hupu.com/search 确认页面正常',
      query: args.query,
    };
  }

  return { query: args.query, count: results.length, results };
}
