/* @meta
{
  "name": "douban/movie",
  "description": "获取豆瓣影视详情，需要登录，返回评分/导演/演员/简介/热评",
  "domain": "movie.douban.com",
  "args": {
    "id": {"required": true, "description": "豆瓣条目 ID，如 1292052（肖申克的救赎）"}
  },
  "readOnly": true,
  "example": "bws site douban/movie 1292052"
}
*/

async function(args) {
  if (!args.id) return { error: 'Missing argument: id', hint: 'Usage: bws site douban/movie <subjectId>' };

  const id = String(args.id).trim();
  const apiResp = await fetch('https://movie.douban.com/j/subject_abstract?subject_id=' + id, { credentials: 'include' });
  if (!apiResp.ok) return { error: 'HTTP ' + apiResp.status, hint: '请登录豆瓣或检查 ID 是否正确' };

  const apiData = await apiResp.json();
  if (apiData.r !== 0 || !apiData.subject) return { error: '未找到该条目', hint: '请检查 ID' };
  const s = apiData.subject;

  const pageResp = await fetch('https://movie.douban.com/subject/' + id + '/', { credentials: 'include' });
  let summary = '', ratingDist = {}, hotComments = [], recommendations = [], votes = null, info = '';

  if (pageResp.ok) {
    const html = await pageResp.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');

    summary = doc.querySelector('[property="v:summary"]')?.textContent.trim() || '';
    votes   = parseInt(doc.querySelector('[property="v:votes"]')?.textContent || '0') || null;
    info    = doc.querySelector('#info')?.textContent.trim() || '';

    doc.querySelectorAll('.ratings-on-weight .item').forEach(el => {
      const star = el.querySelector('span:first-child')?.textContent.trim();
      const pct  = el.querySelector('.rating_per')?.textContent.trim();
      if (star && pct) ratingDist[star] = pct;
    });

    doc.querySelectorAll('#hot-comments .comment-item').forEach(el => {
      hotComments.push({
        author:  el.querySelector('.comment-info a')?.textContent.trim() || '',
        rating:  el.querySelector('.comment-info .rating')?.title || '',
        content: el.querySelector('.short')?.textContent.trim() || '',
        votes:   parseInt(el.querySelector('.vote-count')?.textContent || '0') || 0,
        date:    el.querySelector('.comment-time')?.textContent.trim() || '',
      });
    });

    doc.querySelectorAll('.recommendations-bd dl').forEach(dl => {
      const a = dl.querySelector('dd a');
      if (a) recommendations.push({ title: a.textContent.trim(), id: a.href?.match(/subject\/(\d+)/)?.[1], url: a.href });
    });
  }

  const infoFields = {};
  info.split('\n').map(l => l.trim()).filter(Boolean).forEach(line => {
    const m = line.match(/^(.+?):\s*(.+)$/);
    if (m) infoFields[m[1].trim()] = m[2].trim();
  });

  return {
    id: s.id, title: s.title, subtype: s.subtype, is_tv: s.is_tv,
    rating: parseFloat(s.rate) || null, votes,
    rating_distribution: ratingDist,
    directors: s.directors, actors: s.actors, types: s.types,
    region: s.region, duration: s.duration, release_year: s.release_year,
    episodes_count: s.episodes_count || null,
    imdb: infoFields['IMDb'] || null,
    alias: infoFields['又名'] || null,
    language: infoFields['语言'] || null,
    release_date: infoFields['上映日期'] || infoFields['首播'] || null,
    summary, playable: s.playable,
    url: s.url,
    hot_comments: hotComments,
    recommendations,
  };
}
