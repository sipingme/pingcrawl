/* @meta
{
  "name": "yahoo-finance/quote",
  "description": "Yahoo Finance 股票实时行情，无需登录，支持美股/港股/ETF，输入 ticker 代码",
  "domain": "finance.yahoo.com",
  "args": {
    "symbol": {"required": true, "description": "股票代码，如 AAPL、TSLA、0700.HK、SPY"}
  },
  "readOnly": true,
  "example": "bws site yahoo-finance/quote AAPL"
}
*/

async function(args) {
  if (!args.symbol) return { error: 'Missing argument: symbol', hint: 'Usage: bws site yahoo-finance/quote <ticker>' };

  const symbol  = args.symbol.toUpperCase().trim();
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    'Accept':     'application/json',
  };

  function fmtNum(v) {
    if (v == null) return null;
    if (v >= 1e12) return (v / 1e12).toFixed(2) + 'T';
    if (v >= 1e9)  return (v / 1e9).toFixed(2) + 'B';
    if (v >= 1e6)  return (v / 1e6).toFixed(2) + 'M';
    if (v >= 1e3)  return (v / 1e3).toFixed(2) + 'K';
    return v.toString();
  }

  function formatQuote(q) {
    return {
      symbol:           q.symbol,
      name:             q.longName || q.shortName || symbol,
      price:            q.regularMarketPrice,
      change:           q.regularMarketChange != null ? parseFloat(q.regularMarketChange.toFixed(4)) : null,
      changePercent:    q.regularMarketChangePercent != null ? parseFloat(q.regularMarketChangePercent.toFixed(4)) + '%' : null,
      open:             q.regularMarketOpen,
      high:             q.regularMarketDayHigh,
      low:              q.regularMarketDayLow,
      prevClose:        q.regularMarketPreviousClose,
      volume:           fmtNum(q.regularMarketVolume),
      avgVolume:        fmtNum(q.averageDailyVolume3Month),
      marketCap:        fmtNum(q.marketCap),
      pe:               q.trailingPE != null ? parseFloat(q.trailingPE.toFixed(2)) : null,
      eps:              q.epsTrailingTwelveMonths,
      week52High:       q.fiftyTwoWeekHigh,
      week52Low:        q.fiftyTwoWeekLow,
      currency:         q.currency,
      exchange:         q.fullExchangeName || q.exchangeName,
      marketState:      q.marketState,
      quoteType:        q.quoteType,
      url:              'https://finance.yahoo.com/quote/' + symbol + '/',
    };
  }

  function formatChart(chart, sym) {
    const meta = chart.meta || {};
    const prev = meta.chartPreviousClose || meta.previousClose;
    const price = meta.regularMarketPrice;
    const change = prev && price ? parseFloat((price - prev).toFixed(4)) : null;
    const changePct = prev && price ? parseFloat(((price - prev) / prev * 100).toFixed(4)) + '%' : null;
    return {
      symbol:        sym,
      name:          meta.longName || meta.shortName || sym,
      price,
      change,
      changePercent: changePct,
      prevClose:     prev,
      open:          meta.regularMarketOpen,
      high:          meta.regularMarketDayHigh,
      low:           meta.regularMarketDayLow,
      volume:        fmtNum(meta.regularMarketVolume),
      currency:      meta.currency,
      exchange:      meta.fullExchangeName || meta.exchangeName,
      marketState:   meta.marketState,
      url:           'https://finance.yahoo.com/quote/' + sym + '/',
    };
  }

  // 策略 1：v7 quote API
  try {
    const resp = await fetch(
      'https://query1.finance.yahoo.com/v7/finance/quote?symbols=' + encodeURIComponent(symbol),
      { headers }
    );
    if (resp.ok) {
      const data    = await resp.json();
      const results = data?.quoteResponse?.result;
      if (results?.length > 0) return formatQuote(results[0]);
    }
  } catch {}

  // 策略 2：v8 chart API（v7 CORS 失败时的备选）
  try {
    const resp = await fetch(
      'https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(symbol) + '?interval=1d&range=1d',
      { headers }
    );
    if (resp.ok) {
      const data  = await resp.json();
      const chart = data?.chart?.result?.[0];
      if (chart) return formatChart(chart, symbol);
    }
  } catch {}

  // 策略 3：query2 镜像（部分地区 query1 被限流）
  try {
    const resp = await fetch(
      'https://query2.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(symbol) + '?interval=1d&range=1d',
      { headers }
    );
    if (resp.ok) {
      const data  = await resp.json();
      const chart = data?.chart?.result?.[0];
      if (chart) return formatChart(chart, symbol);
    }
  } catch {}

  // 策略 4：解析页面内嵌 JSON（CORS 完全受限时）
  try {
    const resp = await fetch(
      'https://finance.yahoo.com/quote/' + encodeURIComponent(symbol) + '/',
      { headers: { ...headers, Accept: 'text/html' } }
    );
    if (resp.ok) {
      const html = await resp.text();
      // 新版页面：从 <script> 中找 QuoteSummaryStore
      const m = html.match(/root\.App\.main\s*=\s*(\{.*?\});\s*\n/);
      if (m) {
        const appData = JSON.parse(m[1]);
        const price = appData?.context?.dispatcher?.stores?.QuoteSummaryStore?.price;
        if (price) return {
          symbol,
          name:          price.shortName || price.longName || symbol,
          price:         price.regularMarketPrice?.raw,
          change:        price.regularMarketChange?.raw,
          changePercent: price.regularMarketChangePercent?.raw != null
                         ? (price.regularMarketChangePercent.raw * 100).toFixed(2) + '%' : null,
          currency:      price.currency,
          exchange:      price.exchangeName,
          marketState:   price.marketState,
          url:           'https://finance.yahoo.com/quote/' + symbol + '/',
        };
      }
      // 从 title 粗提取
      const titleM = html.match(/<title>([^<]+)<\/title>/);
      if (titleM) return { symbol, raw_title: titleM[1], url: 'https://finance.yahoo.com/quote/' + symbol + '/', note: 'limited data — CORS blocked API' };
    }
  } catch {}

  return { error: '获取行情失败', hint: '请在 OpenClaw 浏览器中先打开 finance.yahoo.com，或检查股票代码是否正确', symbol };
}
