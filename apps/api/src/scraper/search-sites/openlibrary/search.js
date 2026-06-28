/* @meta
{
  "name": "openlibrary/search",
  "description": "Open Library 图书搜索，无需登录，返回书名/作者/出版年/ISBN/封面",
  "domain": "openlibrary.org",
  "args": {
    "query": {"required": true,  "description": "搜索关键词，如书名、作者名"},
    "count": {"required": false, "description": "返回数量（默认 10，最多 50）"}
  },
  "readOnly": true,
  "example": "bws site openlibrary/search \"machine learning\" --count 5"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws site openlibrary/search <keyword>' };

  const count = Math.min(parseInt(args.count) || 10, 50);
  const url   = 'https://openlibrary.org/search.json?q=' + encodeURIComponent(args.query) + '&limit=' + count;

  const resp = await fetch(url);
  if (!resp.ok) return { error: 'HTTP ' + resp.status };

  const data = await resp.json();
  const books = (data.docs || []).map((d, i) => ({
    rank:             i + 1,
    title:            d.title || '',
    authors:          d.author_name || [],
    firstPublishYear: d.first_publish_year || null,
    isbn:             (d.isbn || []).slice(0, 3),
    subjects:         (d.subject || []).slice(0, 5),
    pages:            d.number_of_pages_median || null,
    cover:            d.cover_i ? 'https://covers.openlibrary.org/b/id/' + d.cover_i + '-M.jpg' : null,
    url:              d.key ? 'https://openlibrary.org' + d.key : null,
  }));

  return { query: args.query, total: data.numFound || 0, count: books.length, books };
}
