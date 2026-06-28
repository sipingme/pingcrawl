# BWS vs Firecrawl 核心抓取对比

## 🎯 快速结论

**两者互补，各有优势，融合后最强**

| 维度 | BWS | Firecrawl | 推荐 |
|---|---|---|---|
| **适用场景** | 搜索/列表/热榜 | 单页深度提取 | 组合使用 |
| **最大优势** | 登录态 + 平台特化 | 内容清洗 + 格式化 | 融合 |
| **反爬能力** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ | BWS |
| **内容质量** | ⭐⭐⭐ | ⭐⭐⭐⭐⭐ | Firecrawl |

---

## 🔍 深度对比

### 1. 执行环境

#### BWS (Browser Web Search)

```
┌─────────────────────────────────────────┐
│  用户浏览器 (OpenClaw)                   │
│  ├─ 已登录网站 A                        │
│  ├─ 已登录网站 B                        │
│  └─ 已登录网站 C                        │
│                                         │
│  BWS 执行流程:                           │
│  1. npx openclaw browser evaluate       │
│  2. 在浏览器上下文中执行 JS 脚本         │
│  3. 访问 fetch/DOM/Cookie               │
│  4. 返回结构化 JSON                     │
└─────────────────────────────────────────┘
```

**关键特性**：
- ✅ **复用登录态**：Cookie/LocalStorage/SessionStorage 自动可用
- ✅ **真实浏览器环境**：100% 模拟人类行为
- ✅ **零配置**：无需管理代理、UA、指纹

**示例**：今日头条搜索

```javascript
// sites/toutiao/search.js
async function(args) {
  // Step 1: 直接调用 API（需要登录 Cookie）
  const resp = await fetch(
    'https://www.toutiao.com/api/search/content/?keyword=' + args.query,
    { credentials: 'include' }  // 👈 自动带上用户 Cookie
  );
  
  // Step 2: 降级到 SSR 页面解析
  if (!resp.ok) {
    const html = await fetch('https://so.toutiao.com/search/?keyword=' + args.query);
    // 解析 <script data-druid-card-data> JSON 数据
  }
}
```

---

#### Firecrawl

```
┌──────────────────────────────────────────┐
│  Firecrawl 服务端                         │
│  ├─ Playwright Service (独立浏览器)      │
│  ├─ Fire-Engine (云端渲染)               │
│  └─ Fetch (HTTP 客户端)                  │
│                                          │
│  执行流程:                                │
│  1. 选择引擎（fetch/playwright/...）     │
│  2. 发起 HTTP 请求或启动浏览器            │
│  3. 提取 HTML → Markdown                 │
│  4. 后处理（去噪/格式化/截图）            │
└──────────────────────────────────────────┘
```

**关键特性**：
- ✅ **多引擎降级**：fetch → playwright → fire-engine
- ✅ **内容提取强大**：智能去除广告/导航/评论
- ✅ **格式丰富**：Markdown/HTML/JSON/截图/PDF
- ❌ **无登录态**：每次都是匿名访问（除非手动注入 Cookie）

**示例**：通用网页抓取

```typescript
// apps/api/src/scraper/scrapeURL/index.ts
async function scrapeURL(url: string) {
  // 1. 尝试 fetch（最快）
  const fetchResult = await scrapeURLWithFetch(url);
  if (fetchResult.statusCode === 200) {
    return parseMarkdown(fetchResult.html);
  }
  
  // 2. 降级到 playwright（渲染 JS）
  const playwrightResult = await scrapeURLWithPlaywright(url);
  return parseMarkdown(playwrightResult.html);
}
```

---

### 2. 登录态处理

#### BWS：复用用户登录 🏆

```bash
# 用户在浏览器中登录一次
打开 OpenClaw 浏览器 → 访问 weibo.com → 登录账号

# BWS 自动使用该登录态
bws weibo/search "ai" --count 10
# ✅ 直接调用微博 API，无需验证码
```

**优势**：
- 无需管理 Cookie
- 无需处理验证码（人工已完成）
- 支持复杂登录流程（扫码/短信验证）

---

#### Firecrawl：匿名访问 + 手动注入

```typescript
// 需要手动注入 Cookie
await scrapeURL({
  url: "https://weibo.com/search?q=ai",
  cookies: [
    { name: "SUB", value: "xxx" },
    { name: "_T_WM", value: "yyy" }
  ]
});
```

**劣势**：
- 需要手动获取 Cookie
- Cookie 过期需重新获取
- 可能触发验证码

---

### 3. 平台适配

#### BWS：55 个平台专用脚本 🏆

```
sites/
├── toutiao/
│   ├── search.js       # 专门处理头条的 as/cp/_signature 加密
│   ├── hot.js          # 热榜 API
│   └── feed.js         # 个性化推荐
├── weixin/
│   ├── search.js       # 搜狗微信搜索 + Base64 解码
│   └── article.js      # 公众号文章（需登录）
└── xiaohongshu/
    ├── search.js       # 小红书反爬（device_id/sign 参数）
    ├── user.js         # 用户主页
    └── note.js         # 笔记详情
```

**优势**：
- **深度定制**：每个平台的反爬机制都被破解
- **数据结构化**：返回标准 JSON（标题/作者/时间/URL）
- **持续维护**：55 个平台 × 91+ 命令

**示例**：微信公众号搜索

```javascript
// sites/weixin/search.js
async function(args) {
  // 1. 搜狗微信搜索（无需登录）
  const resp = await fetch('https://weixin.sogou.com/weixin?type=2&query=' + args.query);
  const html = await resp.text();
  
  // 2. 检测验证码
  if (html.includes('antispider')) {
    return { error: '需要验证码', hint: '在浏览器中手动完成' };
  }
  
  // 3. 解析 DOM
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const results = doc.querySelectorAll('.news-list li');
  
  // 4. 提取真实 mp.weixin.qq.com URL（从 base64 跳转链接解码）
  const items = [];
  for (const item of results) {
    const sogouHref = item.querySelector('a').href;
    const realUrl = extractWeixinUrl(sogouHref);  // 🔑 关键：解码搜狗跳转
    items.push({ title, url: realUrl, account, time });
  }
  
  return { items };
}
```

---

#### Firecrawl：通用引擎 + 少量专用

```
engines/
├── fetch.ts           # 通用 HTTP
├── playwright.ts      # 通用浏览器渲染
├── fire-engine.ts     # 高级反爬（云端）
├── wikipedia.ts       # 维基百科专用
└── x-twitter.ts       # Twitter 专用
```

**优势**：
- **通用性强**：一套代码适配大部分网站
- **维护成本低**：无需为每个平台写脚本

**劣势**：
- **反爬能力弱**：遇到今日头条/小红书等会失败
- **无登录支持**：无法访问需登录的内容

---

### 4. 内容提取

#### Firecrawl：深度清洗 + 格式化 🏆

```typescript
// apps/api/src/lib/html-to-markdown.ts
export function parseMarkdown(html: string) {
  let cleaned = html;
  
  // 1. 移除无关元素
  cleaned = removeUnwantedElements(cleaned, [
    'nav', 'header', 'footer', 
    '.ad', '.comment', '.recommendation',
    'script', 'style', 'iframe'
  ]);
  
  // 2. 提取主内容区域
  cleaned = extractMainContent(cleaned);
  
  // 3. 转换为 Markdown
  const markdown = htmlToMarkdown(cleaned);
  
  // 4. 格式优化
  return {
    markdown: beautifyMarkdown(markdown),
    metadata: extractMetadata(html),
    images: extractImages(html),
    links: extractLinks(html)
  };
}
```

**输出质量**：

```markdown
# AI Agent 最新进展

**作者**: 张三  
**发布时间**: 2026-06-28

## 核心观点

本文介绍了 AI Agent 的三个关键技术...

## 应用场景

1. 客服机器人
2. 代码助手
3. ...

![示意图](https://example.com/image.jpg)
```

---

#### BWS：结构化数据 🏆

```json
{
  "query": "ai agent",
  "count": 3,
  "results": [
    {
      "rank": 1,
      "title": "AI Agent 最新进展",
      "url": "https://www.toutiao.com/article/123456",
      "snippet": "本文介绍了 AI Agent 的三个关键技术...",
      "source": "科技日报",
      "publish_time": "2026-06-28 10:00",
      "hot_value": 12580,
      "comment_count": 128
    }
  ]
}
```

**优势**：
- **字段标准化**：所有平台统一输出格式
- **元数据丰富**：热度值/评论数/发布时间
- **易于过滤**：支持 `--jq` 过滤

---

### 5. 反爬能力

#### BWS：顶级 🏆

| 反爬手段 | BWS 应对 | Firecrawl 应对 |
|---|---|---|
| **Cookie/登录验证** | ✅ 复用用户登录 | ❌ 匿名访问失败 |
| **验证码** | ✅ 用户手动完成 | ❌ 无法处理 |
| **JS 加密参数** (as/cp/_signature) | ✅ 专用脚本逆向 | ❌ 通用引擎无法处理 |
| **IP 限流** | ✅ 用户 IP（正常） | ⚠️ 需代理池 |
| **User-Agent 检测** | ✅ 真实浏览器 | ⚠️ 需精准模拟 |
| **浏览器指纹** | ✅ 100% 真实 | ⚠️ Playwright 可被检测 |

**示例**：今日头条反爬

```javascript
// BWS 方案：直接调 API（有登录态）
const resp = await fetch(
  'https://www.toutiao.com/api/search/content/?keyword=ai&as=xxx&cp=yyy&_signature=zzz',
  { credentials: 'include' }  // 👈 Cookie 自动带上，无需计算加密参数
);

// Firecrawl 方案：需要逆向 JS 计算 as/cp/_signature
// 难度极高，且容易被检测
```

---

#### Firecrawl：中等

**优势**：
- Playwright 可渲染 JS
- Fire-Engine 云端高级反爬（付费）

**劣势**：
- 无登录态支持
- 通用引擎难以应对特定平台

---

### 6. 性能

#### BWS

| 指标 | 数值 |
|---|---|
| **冷启动** | ~2s（需打开 tab） |
| **热启动** | ~500ms（tab 已存在） |
| **并发限制** | 受浏览器 tab 数限制（~10） |
| **资源消耗** | 高（Chrome 内存） |

---

#### Firecrawl

| 指标 | 数值 |
|---|---|
| **fetch 引擎** | ~100ms |
| **playwright 引擎** | ~3s |
| **并发限制** | 配置化（NUM_WORKERS_PER_QUEUE=8） |
| **资源消耗** | 中等（可横向扩展） |

---

## 🎯 融合方案

### 最佳实践

```
┌────────────────────────────────────────────────────┐
│  PingCrawl 工作流                                   │
├────────────────────────────────────────────────────┤
│                                                    │
│  阶段 1: 搜索/发现（用 BWS）                        │
│  ───────────────────────────────                  │
│  bws toutiao/search "ai" --count 20               │
│                                                    │
│  输出:                                             │
│  [                                                 │
│    { title, url, snippet, source, time },         │
│    ...                                             │
│  ]                                                 │
│                                                    │
│  ↓                                                 │
│                                                    │
│  阶段 2: 批量抓取（用 Firecrawl）                   │
│  ──────────────────────────────                   │
│  for url in urls:                                  │
│    content = firecrawl.scrape(url, {              │
│      formats: ["markdown"],                       │
│      onlyMainContent: true                        │
│    })                                              │
│                                                    │
│  输出:                                             │
│  [                                                 │
│    {                                               │
│      ...metadata,                                  │
│      markdown: "# 标题\n\n正文...",                │
│    }                                               │
│  ]                                                 │
└────────────────────────────────────────────────────┘
```

---

### 使用场景推荐

| 场景 | 推荐工具 | 理由 |
|---|---|---|
| **搜索热榜** | BWS | 需登录态，数据结构化 |
| **文章全文** | Firecrawl | 内容清洗强 |
| **批量采集** | BWS + Firecrawl | 搜索 + 抓取组合 |
| **单页深度** | Firecrawl | Markdown 输出好 |
| **微信公众号** | BWS | 登录态必需 |
| **通用网页** | Firecrawl | 通用性强 |

---

## 📊 对比总结表

| 维度 | BWS | Firecrawl | 胜者 |
|---|---|---|:---:|
| **登录态支持** | ✅ 自动复用 | ❌ 需手动注入 | BWS 🏆 |
| **反爬能力** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ | BWS 🏆 |
| **平台覆盖** | 55 个专用 | 通用 + 2 个专用 | BWS 🏆 |
| **内容质量** | 原始 HTML/JSON | 清洗后 Markdown | Firecrawl 🏆 |
| **格式丰富度** | JSON | Markdown/HTML/JSON/截图/PDF | Firecrawl 🏆 |
| **通用性** | 低（需写脚本） | 高 | Firecrawl 🏆 |
| **维护成本** | 高（55 平台） | 低 | Firecrawl 🏆 |
| **并发性能** | 低（~10） | 高（可配置） | Firecrawl 🏆 |
| **部署复杂度** | 低（npx） | 中（Docker） | BWS 🏆 |
| **开发体验** | 简单（写 JS） | 复杂（TypeScript 引擎） | BWS 🏆 |

---

## 🚀 推荐策略

### 短期（现在）

1. **保持独立**：BWS 和 Firecrawl 分开使用
2. **组合工作流**：
   ```bash
   # 1. 用 BWS 搜索
   bws toutiao/search "ai" --json > urls.json
   
   # 2. 用 Firecrawl 抓取
   cat urls.json | jq '.results[].url' | xargs -I {} \
     curl -X POST http://localhost:3002/v1/scrape \
       -d '{"url": "{}"}'
   ```

### 中期（1-2 个月）

1. **融合到 PingCrawl**：
   - 将 BWS 的 55 个平台脚本迁移到 Firecrawl
   - 新增 `/v2/search` API
   - 支持 `scrape=true` 自动抓取

### 长期（3-6 个月）

1. **智能路由**：
   ```typescript
   // 自动选择最佳方案
   if (isLoginRequired(url)) {
     return bwsScrape(url);  // 用 BWS（有登录态）
   } else {
     return firecrawlScrape(url);  // 用 Firecrawl（内容质量好）
   }
   ```

2. **混合引擎**：
   ```typescript
   // 同时使用两种方式，取最好结果
   const [bwsResult, fcResult] = await Promise.all([
     bwsScrape(url),
     firecrawlScrape(url)
   ]);
   return selectBestResult(bwsResult, fcResult);
   ```

---

## 🎉 结论

**两者互补，融合后无敌**

- **BWS 专攻**：搜索、热榜、需登录的平台
- **Firecrawl 专攻**：深度内容提取、Markdown 格式化
- **PingCrawl = BWS + Firecrawl**：完整的"搜索 → 抓取 → 提取"工作流

**下一步**：执行 `MERGE_BWS.md` 中的 Phase 1，创建统一的 API！
