/* @meta
{
  "name": "github/search",
  "description": "GitHub 仓库/Issue/代码搜索。未认证限速 10次/分；传 --token 可提升至 30次/分",
  "domain": "github.com",
  "args": {
    "query": {"required": true,  "description": "搜索关键词，支持 GitHub 搜索语法，如 'ai search language:python'"},
    "type":  {"required": false, "description": "搜索类型：repositories（默认）| issues | code | commits | users"},
    "sort":  {"required": false, "description": "排序（repositories）：updated（默认）| stars | forks | best-match"},
    "count": {"required": false, "description": "返回数量（默认 10，最多 30）"},
    "lang":  {"required": false, "description": "编程语言过滤，如 python、typescript（仅 repositories/code）"},
    "page":  {"required": false, "description": "页码（默认 1）"},
    "token": {"required": false, "description": "GitHub Personal Access Token（可选，提升限速）"}
  },
  "readOnly": true,
  "example": "bws github/search \"ai search\" --count 3"
}
*/
async function(args) {
  const query = args.query || args._[0] || '';
  const type  = args.type  || 'repositories';
  const sort  = args.sort  || (type === 'repositories' ? 'updated' : 'best-match');
  const count = Math.min(parseInt(args.count || 10, 10), 30);
  const page  = Math.max(parseInt(args.page  || 1,  10), 1);
  const lang  = args.lang  || '';
  const token = args.token || '';

  // Append language qualifier if provided and not already in query
  const q = lang && !query.includes('language:')
    ? `${query} language:${lang}`
    : query;

  const params = new URLSearchParams({
    q,
    per_page: String(count),
    page:     String(page),
  });

  // sort param is ignored for 'code' type by GitHub API
  if (sort !== 'best-match' && type !== 'code') {
    params.set('sort',  sort);
    params.set('order', 'desc');
  }

  const url = `https://api.github.com/search/${type}?${params}`;

  const headers = {
    'Accept':             'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const resp = await fetch(url, { headers });

  if (!resp.ok) {
    const remaining = resp.headers.get('X-RateLimit-Remaining') || '?';
    if (resp.status === 403 && remaining === '0') {
      return { error: '已触发 GitHub 限速（10次/分），请稍后重试或传入 --token 提升配额', query, items: [] };
    }
    const err = await resp.text();
    return { error: `HTTP ${resp.status}: ${err.slice(0, 200)}`, query, items: [] };
  }

  const data  = await resp.json();
  const total = data.total_count || 0;
  const hits  = data.items || [];

  let items;

  if (type === 'repositories') {
    items = hits.map(r => ({
      name:        r.full_name || '',
      description: (r.description || '').slice(0, 200),
      url:         r.html_url   || '',
      stars:       r.stargazers_count || 0,
      forks:       r.forks_count     || 0,
      language:    r.language || '',
      topics:      (r.topics || []).slice(0, 5),
      license:     (r.license && r.license.spdx_id) || '',
      updated:     (r.pushed_at || r.updated_at || '').slice(0, 10),
    }));
  } else if (type === 'issues') {
    items = hits.map(i => ({
      title:    i.title || '',
      state:    i.state || '',
      author:   (i.user && i.user.login) || '',
      date:     (i.created_at || '').slice(0, 10),
      comments: i.comments || 0,
      url:      i.html_url || '',
      repo:     (i.repository_url || '').replace('https://api.github.com/repos/', ''),
    }));
  } else if (type === 'code') {
    items = hits.map(c => ({
      name: c.name || '',
      path: c.path || '',
      repo: (c.repository && c.repository.full_name) || '',
      url:  c.html_url || '',
    }));
  } else if (type === 'commits') {
    items = hits.map(c => ({
      message: (c.commit && c.commit.message || '').split('\n')[0].slice(0, 120),
      author:  (c.commit && c.commit.author && c.commit.author.name) || '',
      date:    (c.commit && c.commit.author && c.commit.author.date || '').slice(0, 10),
      repo:    (c.repository && c.repository.full_name) || '',
      url:     c.html_url || '',
    }));
  } else if (type === 'users') {
    items = hits.map(u => ({
      login: u.login || '',
      type:  u.type  || '',
      url:   u.html_url || '',
    }));
  } else {
    items = hits;
  }

  return {
    query: q,
    type,
    sort,
    total,
    page,
    count: items.length,
    items,
  };
}
