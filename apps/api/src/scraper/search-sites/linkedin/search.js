/* @meta
{
  "name": "linkedin/search",
  "description": "搜索 LinkedIn 帖子，需要登录，返回作者/内容/链接",
  "domain": "www.linkedin.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词"},
    "count": {"required": false, "description": "返回数量（默认 10，最多 30）"}
  },
  "readOnly": true,
  "example": "bws site linkedin/search \"AI agent\" --count 5"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws site linkedin/search <keyword>' };

  const maxResults = Math.min(parseInt(args.count) || 10, 30);

  // 从 JSESSIONID cookie 获取 CSRF token（LinkedIn 要求）
  const jsessionid = document.cookie.split(';').map(c => c.trim())
    .find(c => c.startsWith('JSESSIONID='))?.split('=').slice(1).join('=');
  if (!jsessionid) return {
    error: 'No JSESSIONID cookie',
    hint: '请先在 OpenClaw 浏览器中登录 https://www.linkedin.com'
  };
  const csrfToken = jsessionid.replace(/"/g, '');

  const searchUrl = '/search/results/content/?keywords=' + encodeURIComponent(args.query);
  const resp = await fetch(searchUrl, {
    credentials: 'include',
    headers: { 'csrf-token': csrfToken }
  });
  if (!resp.ok) return {
    error: 'HTTP ' + resp.status,
    hint: '请确认已登录 LinkedIn'
  };

  const html = await resp.text();

  // 提取帖子作者和链接（RSC 格式）
  const postMeta = [];
  const metaRe = new RegExp('\\\\"actorName\\\\":\\\\"([^"]+)\\\\"', 'g');
  let m;
  while ((m = metaRe.exec(html)) !== null) {
    const name = m[1];
    const pos = m.index;
    const nearby = html.substring(pos, Math.min(pos + 2000, html.length));
    const rawSlug = (nearby.match(new RegExp('\\\\"postSlugUrl\\\\":\\\\"(https:[^"]+)\\\\"')) || [])[1] || '';
    const slug = rawSlug.replace(/\\\\/g, '').split('\\"')[0];
    postMeta.push({ name, slug });
  }

  // 提取帖子正文（textProps 块）
  const textBlocks = [];
  let searchIdx = 0;
  const tpMarker = '\\"textProps\\"';

  while (true) {
    const tpIdx = html.indexOf(tpMarker, searchIdx);
    if (tpIdx === -1) break;

    const block = html.substring(tpIdx, Math.min(tpIdx + 15000, html.length));
    const hasTextAttr = block.substring(0, 300).includes('text-attr');
    let fullText = '';

    if (hasTextAttr) {
      const segments = [];
      const p1 = new RegExp('\\\\"children\\\\":\\[null,\\\\"(.*?)\\\\"\\]', 'g');
      let seg;
      while ((seg = p1.exec(block)) !== null) {
        const t = seg[1];
        if (t.length > 0 && !t.startsWith('$')) segments.push(t);
      }
      const p2 = new RegExp('\\[\\\\"\\$\\\\",\\\\"br\\\\",null,\\{\\}\\],\\\\"(.*?)\\\\"\\]', 'g');
      while ((seg = p2.exec(block)) !== null) {
        const t = seg[1];
        if (t.length > 0 && !t.startsWith('$')) segments.push(t);
      }
      if (segments.length > 0) fullText = segments.join('\n');
    } else {
      const directMatch = block.match(new RegExp('\\\\"children\\\\":\\[\\\\"((?:[^"\\\\]|\\\\.)*)\\\\"\\ ], *\\\\"lineClamp\\\\"'));
      if (!directMatch) {
        const altMatch = block.match(new RegExp('\\\\"children\\\\":\\[\\\\"((?:[^"\\\\]|\\\\.){50,})\\\\"\\]'));
        if (altMatch) fullText = altMatch[1].replace(/\\\\n/g, '\n');
      } else {
        fullText = directMatch[1].replace(/\\\\n/g, '\n');
      }
    }

    if (fullText.length > 20) {
      fullText = fullText
        .replace(/\\\\u00a0/g, '\u00a0').replace(/\\\\u2019/g, '\u2019')
        .replace(/\\\\u2018/g, '\u2018').replace(/\\\\u201c/g, '\u201c')
        .replace(/\\\\u201d/g, '\u201d').replace(/\\\\u2014/g, '\u2014')
        .replace(/\\\\u2013/g, '\u2013');

      const key = fullText.substring(0, 100);
      if (!textBlocks.some(b => b.text.substring(0, 100) === key)) {
        textBlocks.push({ pos: tpIdx, text: fullText });
      }
    }
    searchIdx = tpIdx + 1;
  }

  const posts = [];
  const limit = Math.min(postMeta.length, textBlocks.length, maxResults);
  for (let i = 0; i < limit; i++) {
    posts.push({
      author: postMeta[i].name,
      url:    postMeta[i].slug,
      text:   textBlocks[i].text.substring(0, 800),
    });
  }

  if (posts.length === 0 && postMeta.length > 0) {
    const fallbackLimit = Math.min(postMeta.length, maxResults);
    for (let i = 0; i < fallbackLimit; i++) {
      posts.push({ author: postMeta[i].name, url: postMeta[i].slug, text: '(text extraction failed)' });
    }
  }

  if (posts.length === 0) {
    return {
      error: 'No posts found',
      hint: '请确认已登录 LinkedIn，并在 OpenClaw 浏览器中打开过 linkedin.com'
    };
  }

  return { query: args.query, count: posts.length, posts };
}
