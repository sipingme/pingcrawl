/* @meta
{
  "name": "eastmoney/stock",
  "description": "东方财富股票实时行情，输入股票名称或代码，返回价格/涨跌幅/市值等",
  "domain": "quote.eastmoney.com",
  "args": {
    "query": {"required": true, "description": "股票名称或代码，如 贵州茅台 或 600519"}
  },
  "readOnly": true,
  "example": "bws site eastmoney/stock 贵州茅台"
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: '请输入股票名称或代码' };

  // Step 1: 搜索股票获取 secid
  const q = encodeURIComponent(args.query);
  const searchResp = await fetch('https://searchapi.eastmoney.com/api/suggest/get?input=' + q + '&type=14&count=5');
  if (!searchResp.ok) return { error: '搜索失败: HTTP ' + searchResp.status };

  const searchData = await searchResp.json();
  const results = (searchData.QuotationCodeTable && searchData.QuotationCodeTable.Data) || [];
  if (results.length === 0) return { error: '未找到股票: ' + args.query };

  const match = results[0];
  const secid = match.QuoteID || (match.MktNum + '.' + match.Code);

  // Step 2: 获取实时行情
  const fields = 'f43,f44,f45,f46,f47,f48,f57,f58,f60,f169,f170,f171,f116,f117,f162,f167';
  const quoteResp = await fetch('https://push2.eastmoney.com/api/qt/stock/get?secid=' + secid + '&fields=' + fields);
  if (!quoteResp.ok) return { error: '行情获取失败: HTTP ' + quoteResp.status };

  const quoteData = await quoteResp.json();
  const d = quoteData.data;
  if (!d) return { error: '无行情数据', secid };

  const div = 100;
  const fmt = (v, d2) => v != null ? (v / div).toFixed(d2 ?? 2) : null;
  function fmtAmount(v) {
    if (v == null) return null;
    if (v >= 1e12) return (v / 1e12).toFixed(2) + '万亿';
    if (v >= 1e8)  return (v / 1e8).toFixed(2)  + '亿';
    if (v >= 1e4)  return (v / 1e4).toFixed(2)  + '万';
    return v.toString();
  }

  return {
    name:          d.f58 || match.Name,
    code:          d.f57 || match.Code,
    market:        match.SecurityTypeName || (match.MktNum === '1' ? '沪A' : '深A'),
    price:         fmt(d.f43),
    change:        fmt(d.f169),
    changePercent: d.f170 != null ? (d.f170 / 100).toFixed(2) + '%' : null,
    open:          fmt(d.f46),
    high:          fmt(d.f44),
    low:           fmt(d.f45),
    prevClose:     fmt(d.f60),
    amplitude:     d.f171 != null ? (d.f171 / 100).toFixed(2) + '%' : null,
    volume:        d.f47 != null ? d.f47 + '手' : null,
    amount:        fmtAmount(d.f48),
    marketCap:     fmtAmount(d.f116),
    floatMarketCap: fmtAmount(d.f117),
    pe:            d.f162 != null ? (d.f162 / 100).toFixed(2) : null,
    pb:            d.f167 != null ? (d.f167 / 100).toFixed(2) : null,
    url:           'https://quote.eastmoney.com/' + match.Code + '.html',
    otherMatches:  results.length > 1
      ? results.slice(1).map(r => ({ code: r.Code, name: r.Name, type: r.SecurityTypeName }))
      : [],
  };
}
