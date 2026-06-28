/* @meta
{
  "name": "arxiv/search",
  "description": "arXiv 论文搜索，无需登录，返回标题/摘要/作者/分类/PDF 链接",
  "domain": "arxiv.org",
  "args": {
    "query": {"required": true,  "description": "搜索关键词，支持作者/标题/全文"},
    "count": {"required": false, "description": "返回数量（默认 10，最多 50）"}
  },
  "readOnly": true,
  "example": "bws site arxiv/search \"large language model\" --count 5"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws site arxiv/search <keyword>' };

  const count = Math.min(parseInt(args.count) || 10, 50);
  const url = '/search/?query=' + encodeURIComponent(args.query) + '&searchtype=all&start=0';

  const resp = await fetch(url, { credentials: 'include' });
  if (!resp.ok) return { error: 'HTTP ' + resp.status, hint: '请在 OpenClaw 浏览器中打开 arxiv.org' };

  const html = await resp.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const papers = [];

  for (const li of doc.querySelectorAll('li.arxiv-result, ol.breathe-horizontal > li')) {
    if (papers.length >= count) break;

    const titleEl = li.querySelector('.title');
    const title = titleEl ? titleEl.textContent.trim().replace(/\s+/g, ' ') : '';
    if (!title) continue;

    const idEl = li.querySelector('.list-title a');
    const rawHref = idEl?.getAttribute('href') || '';
    const absLink = rawHref.startsWith('/') ? 'https://arxiv.org' + rawHref : rawHref;
    const arxivId = rawHref.replace(/^.*\/abs\//, '');

    const authors = Array.from(li.querySelectorAll('.authors a')).map(a => a.textContent.trim());

    const abstractEl = li.querySelector('.abstract-full') || li.querySelector('.abstract-short');
    const abstract = abstractEl
      ? abstractEl.textContent.trim().replace(/\s+/g, ' ').replace(/^▽ /, '').replace(/ △ Less$/, '').substring(0, 500)
      : '';

    const dateText = li.querySelector('.is-size-7')?.textContent?.trim() || '';
    const dateMatch = dateText.match(/Submitted\s+(\d{1,2}\s+\w+,?\s+\d{4})/);

    const categories = Array.from(li.querySelectorAll('.tag')).map(t => t.textContent.trim()).filter(Boolean);

    papers.push({
      id:         arxivId,
      title,
      abstract,
      authors,
      published:  dateMatch ? dateMatch[1] : '',
      categories,
      url:        absLink,
      pdf:        arxivId ? 'https://arxiv.org/pdf/' + arxivId : '',
    });
  }

  const totalEl = doc.querySelector('.title.is-clearfix h1');
  const totalMatch = totalEl?.textContent?.match(/of\s+([\d,]+)/);

  return {
    query:        args.query,
    totalResults: totalMatch ? parseInt(totalMatch[1].replace(/,/g, '')) : papers.length,
    count:        papers.length,
    papers,
  };
}
