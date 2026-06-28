# Firecrawl 自定义爬虫扩展指南

本文档指导如何基于 Firecrawl 扩展支持今日头条、微信公众号等特定网站。

## 架构概览

Firecrawl 使用**引擎模式（Engine Pattern）**处理不同类型的网页：

```
scrapeURL/
├── engines/
│   ├── index.ts            # 引擎调度器
│   ├── fetch.ts            # 基础 HTTP 请求
│   ├── playwright.ts       # 浏览器渲染
│   ├── fire-engine.ts      # 高级反爬引擎（云端）
│   ├── pdf.ts              # PDF 解析
│   ├── wikipedia.ts        # 维基百科专用
│   ├── x-twitter.ts        # Twitter 专用
│   └── YOUR_ENGINE.ts      # 👈 添加你的引擎
└── transformers/
    └── YOUR_TRANSFORMER.ts # 👈 添加数据转换器
```

---

## 方案 1：添加自定义引擎（推荐）

### 示例：今日头条引擎

**位置**：`apps/api/src/scraper/scrapeURL/engines/toutiao.ts`

```typescript
import { Logger } from "winston";
import type { Meta } from "..";
import type { EngineScrapeResult } from "./index";

export const toutiaoMaxReasonableTime = 30000; // 30s

/**
 * 检测是否为今日头条 URL
 */
export function isToutiaoUrl(url: string): boolean {
  return url.includes("toutiao.com");
}

/**
 * 今日头条专用爬虫引擎
 * 处理：as、cp、_signature 等动态加密参数
 */
export async function scrapeURLWithToutiao(
  url: string,
  logger: Logger,
  meta?: Meta
): Promise<EngineScrapeResult> {
  logger.info("Using Toutiao engine", { url });

  try {
    // Step 1: 解析 URL，提取文章 ID
    const articleId = extractArticleId(url);
    
    // Step 2: 构造请求头（模拟真实浏览器）
    const headers = buildToutiaoHeaders();
    
    // Step 3: 处理动态加密参数
    // TODO: 逆向 JS 生成 as、cp、_signature
    // 参考：https://github.com/某项目/toutiao-decrypt
    
    // Step 4: 发起请求（可选：使用 Playwright 渲染）
    const response = await fetch(url, { headers });
    const html = await response.text();
    
    // Step 5: 提取结构化数据
    const data = extractToutiaoArticle(html);
    
    return {
      url,
      html,
      markdown: formatToMarkdown(data),
      statusCode: 200,
      metadata: {
        title: data.title,
        author: data.author,
        publishTime: data.publishTime,
        ...meta,
      },
    };
  } catch (error) {
    logger.error("Toutiao scrape failed", { error });
    throw error;
  }
}

function extractArticleId(url: string): string {
  // 从 URL 中提取文章 ID
  const match = url.match(/article\/(\d+)/);
  return match?.[1] || "";
}

function buildToutiaoHeaders(): Record<string, string> {
  return {
    "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X)",
    "Referer": "https://www.toutiao.com/",
    // TODO: 添加更多头部
  };
}

function extractToutiaoArticle(html: string) {
  // TODO: 使用 cheerio 或正则提取内容
  return {
    title: "",
    author: "",
    publishTime: "",
    content: "",
  };
}

function formatToMarkdown(data: any): string {
  return `# ${data.title}

**作者**: ${data.author}  
**时间**: ${data.publishTime}

${data.content}
`;
}
```

### 注册引擎

在 `engines/index.ts` 中注册：

```typescript
// 1. 导入
import { scrapeURLWithToutiao, toutiaoMaxReasonableTime, isToutiaoUrl } from "./toutiao";

// 2. 添加到 Engine 类型
export type Engine =
  | "toutiao"  // 👈 添加这行
  | "wechat"   // 👈 微信
  | "data-layer"
  | "playwright"
  // ...

// 3. 在 scrapeURLWithEngine 中添加分支
export async function scrapeURLWithEngine(/* ... */) {
  // 优先使用专用引擎
  if (isToutiaoUrl(url)) {
    return await scrapeURLWithToutiao(url, logger, meta);
  }
  if (isWechatUrl(url)) {
    return await scrapeURLWithWechat(url, logger, meta);
  }
  
  // 原有逻辑...
}
```

---

## 方案 2：添加 URL 特定参数（快速）

**位置**：`apps/api/src/scraper/scrapeURL/lib/urlSpecificParams.ts`

```typescript
export function getUrlSpecificParams(url: string) {
  // 今日头条：强制使用 Playwright 渲染
  if (url.includes("toutiao.com")) {
    return {
      waitFor: 3000,
      headers: {
        "User-Agent": "Mozilla/5.0 (iPhone; ...)",
      },
      actions: [
        { type: "wait", milliseconds: 2000 },
        { type: "screenshot" },
      ],
    };
  }

  // 微信公众号：需要登录态
  if (url.includes("mp.weixin.qq.com")) {
    return {
      waitFor: 5000,
      // TODO: 注入 Cookie
    };
  }

  return {};
}
```

---

## 方案 3：使用 Transformer 后处理

**位置**：`apps/api/src/scraper/scrapeURL/transformers/toutiao.ts`

```typescript
import type { Document } from "../../../controllers/v2/types";

/**
 * 今日头条内容清洗转换器
 */
export async function toutiaoTransformer(document: Document): Promise<Document> {
  // 移除广告、推荐等无关内容
  const cleanedMarkdown = document.markdown
    ?.replace(/推荐阅读[\s\S]*?$/g, "")
    ?.replace(/.*相关文章.*/g, "");

  return {
    ...document,
    markdown: cleanedMarkdown,
  };
}
```

在 `transformers/index.ts` 注册：

```typescript
if (document.metadata?.sourceURL?.includes("toutiao.com")) {
  document = await toutiaoTransformer(document);
}
```

---

## 微信公众号扩展思路

### 挑战

1. **登录态依赖**：需要微信扫码登录获取 Cookie
2. **防爬机制**：IP 限制、访问频率检测
3. **内容保护**：图片防盗链、视频水印

### 解决方案

#### A. 使用现有微信爬虫库

```bash
cd /Users/pingsi/Documents/2026
git clone https://github.com/tmwgsicp/wechat-download-api
cd wechat-download-api
docker compose up -d
```

然后在 Firecrawl 中调用：

```typescript
// engines/wechat.ts
export async function scrapeURLWithWechat(url: string) {
  // 代理到 wechat-download-api
  const response = await fetch("http://localhost:3003/api/article", {
    method: "POST",
    body: JSON.stringify({ url }),
  });
  return await response.json();
}
```

#### B. 自实现（复杂）

1. **获取登录态**
   ```typescript
   // 通过二维码登录获取 token
   const token = await getWechatToken();
   ```

2. **处理图片防盗链**
   ```typescript
   // 替换图片 URL，走代理
   markdown = markdown.replace(
     /!\[.*?\]\((https:\/\/mmbiz\.qpic\.cn\/.*?)\)/g,
     (match, url) => `![](http://your-proxy.com/image?url=${encodeURIComponent(url)})`
   );
   ```

---

## 部署建议

### 1. 使用 Docker Compose 编排多服务

```yaml
# docker-compose.extended.yaml
services:
  firecrawl-api:
    # ... 原有配置
  
  wechat-scraper:
    image: wechat-download-api:latest
    ports:
      - "3003:3003"
    networks:
      - backend

  toutiao-scraper:
    build: ./custom-scrapers/toutiao
    networks:
      - backend
```

### 2. 使用代理池（防封 IP）

```typescript
// .env
PROXY_SERVER=http://proxy-pool:8888
PROXY_USERNAME=user
PROXY_PASSWORD=pass
```

### 3. 限流保护

```typescript
// 使用 Redis 限流
const rateLimit = await redis.incr(`scrape:toutiao:${ip}`);
if (rateLimit > 100) {
  throw new Error("Rate limit exceeded");
}
```

---

## 测试你的扩展

```bash
# 1. 启动服务
cd /Users/pingsi/Documents/2026/firecrawl
docker compose up -d

# 2. 测试今日头条
curl -X POST http://localhost:3002/v1/scrape \
  -H "Content-Type: application/json" \
  -d '{"url": "https://www.toutiao.com/article/123456"}'

# 3. 测试微信公众号
curl -X POST http://localhost:3002/v1/scrape \
  -H "Content-Type: application/json" \
  -d '{"url": "https://mp.weixin.qq.com/s/xxxxx"}'
```

---

## 下一步

1. **阅读现有引擎代码**
   - `engines/wikipedia.ts` - 简单示例
   - `engines/x-twitter.ts` - 复杂示例
   
2. **实现第一个引擎**
   - 从简单的网站开始（如某博客）
   - 逐步添加反爬逻辑

3. **贡献回社区**
   - Fork Firecrawl 仓库
   - 提交 PR 分享你的引擎

---

## 参考资源

- Firecrawl 源码：`apps/api/src/scraper/`
- 微信爬虫：https://github.com/tmwgsicp/wechat-download-api
- 今日头条反爬：搜索 "toutiao as cp signature decrypt"
- Playwright 文档：https://playwright.dev/
