# BWS → PingCrawl 融合方案

## 🎯 核心理念

**Browser Web Search (BWS)** + **Firecrawl** = **PingCrawl**

```
┌─────────────────────────────────────────────────────────────┐
│                    PingCrawl 架构                            │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌────────────────────────────────────────────┐             │
│  │  阶段 1: 搜索/发现 (来自 BWS)              │             │
│  │  ───────────────────────────────          │             │
│  │  55 个平台 × 91+ 命令                     │             │
│  │  ├─ 今日头条/search "ai" → [URL列表]      │             │
│  │  ├─ 微信公众号/search "技术" → [URL列表]  │             │
│  │  └─ GitHub/search "crawler" → [URL列表]   │             │
│  │                                            │             │
│  │  输出: JSON (title, url, summary, time)   │             │
│  └────────────────┬───────────────────────────┘             │
│                   │                                         │
│                   ▼                                         │
│  ┌────────────────────────────────────────────┐             │
│  │  阶段 2: 抓取/提取 (来自 Firecrawl)        │             │
│  │  ─────────────────────────────────        │             │
│  │  URL → 完整文章内容                        │             │
│  │  ├─ Playwright 渲染 JS                     │             │
│  │  ├─ 智能去噪（广告/推荐/评论）             │             │
│  │  ├─ 图片防盗链处理                         │             │
│  │  └─ Markdown 格式化                        │             │
│  │                                            │             │
│  │  输出: Markdown + Metadata                 │             │
│  └────────────────────────────────────────────┘             │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

**价值**：
- BWS 已解决 55 个平台的**搜索/登录/反爬**问题
- Firecrawl 已解决**内容提取/去噪/格式化**问题
- 两者结合 = 完整的 **搜索 → 抓取 → 提取** 工作流

---

## 📂 项目结构

```
pingcrawl/
├── apps/
│   ├── api/                          # Firecrawl API (改名)
│   │   ├── src/
│   │   │   ├── scraper/
│   │   │   │   ├── scrapeURL/
│   │   │   │   └── search/           # 🆕 BWS 搜索模块
│   │   │   │       ├── engines/
│   │   │   │       │   ├── toutiao.ts
│   │   │   │       │   ├── weixin.ts
│   │   │   │       │   └── ...55 个平台
│   │   │   │       └── index.ts      # 搜索引擎调度器
│   │   │   └── controllers/
│   │   │       ├── v1/
│   │   │       └── v2/
│   │   │           ├── scrape.ts     # 原有：抓取单 URL
│   │   │           └── search.ts     # 🆕：搜索 → 批量抓取
│   │   └── package.json
│   └── playwright-service-ts/
├── sites/                            # 🆕 从 BWS 迁移
│   ├── toutiao/
│   │   ├── search.js
│   │   ├── hot.js
│   │   └── feed.js
│   ├── weixin/
│   │   ├── search.js
│   │   └── article.js
│   └── ...53 个平台
├── docker-compose.yaml
├── README.md                         # 更新为 PingCrawl 介绍
└── MIGRATION.md                      # BWS → PingCrawl 迁移指南
```

---

## 🔄 API 设计

### 新增 `/v2/search` 端点

```typescript
POST /v2/search
{
  "platform": "toutiao",      // 平台标识
  "command": "search",         // 命令（search/hot/feed 等）
  "query": "ai agent",         // 搜索关键词
  "params": {                  // 平台特定参数
    "sort": "time",
    "count": 10
  },
  "scrape": true,              // 🆕 是否自动抓取所有 URL
  "scrapeOptions": {           // 抓取选项
    "formats": ["markdown", "html"],
    "onlyMainContent": true
  }
}
```

**响应**：

```json
{
  "success": true,
  "platform": "toutiao",
  "query": "ai agent",
  "count": 10,
  "results": [
    {
      "rank": 1,
      "title": "AI Agent 最新进展",
      "url": "https://www.toutiao.com/article/123456",
      "snippet": "本文介绍...",
      "source": "科技日报",
      "publish_time": "2026-06-28 10:00",
      
      // 如果 scrape=true，自动抓取完整内容
      "content": {
        "markdown": "# AI Agent 最新进展\n\n本文介绍了...",
        "html": "<article>...",
        "metadata": {
          "title": "AI Agent 最新进展",
          "author": "张三",
          "language": "zh-CN"
        }
      }
    }
  ]
}
```

---

## 🛠️ 实现步骤

### Phase 1: 基础融合（1-2 周）

**目标**：将 BWS 的 55 个平台脚本迁移到 PingCrawl

<details>
<summary><b>Step 1.1: 项目改名</b></summary>

```bash
cd /Users/pingsi/Documents/2026/firecrawl

# 1. 更新 package.json
# "name": "firecrawl" → "pingcrawl"

# 2. 更新 README.md
# Firecrawl → PingCrawl

# 3. 更新 Docker 镜像名
# docker-compose.yaml: firecrawl → pingcrawl

# 4. 更新环境变量前缀（可选）
# FIRECRAWL_ → PINGCRAWL_
```

</details>

<details>
<summary><b>Step 1.2: 复制 BWS 站点脚本</b></summary>

```bash
# 将 BWS 的 sites/ 目录复制到 PingCrawl
cp -r /Users/pingsi/Documents/2026/browser-web-search/sites \
      /Users/pingsi/Documents/2026/firecrawl/sites

# 复制 OpenClaw 桥接代码
cp /Users/pingsi/Documents/2026/browser-web-search/src/openclaw-bridge.ts \
   /Users/pingsi/Documents/2026/firecrawl/apps/api/src/lib/openclaw-bridge.ts

cp /Users/pingsi/Documents/2026/browser-web-search/src/openclaw-json.ts \
   /Users/pingsi/Documents/2026/firecrawl/apps/api/src/lib/openclaw-json.ts
```

</details>

<details>
<summary><b>Step 1.3: 创建搜索引擎包装器</b></summary>

**文件**: `apps/api/src/scraper/search/index.ts`

```typescript
import { execFileSync } from "node:child_process";
import { logger } from "../../lib/logger";

export interface SearchParams {
  platform: string;   // 如 "toutiao"
  command: string;    // 如 "search"
  query: string;      // 搜索关键词
  params?: Record<string, any>; // 额外参数
}

export interface SearchResult {
  rank: number;
  title: string;
  url: string;
  snippet?: string;
  source?: string;
  publish_time?: string;
  [key: string]: any;
}

/**
 * 调用 BWS 平台脚本执行搜索
 */
export async function search(params: SearchParams): Promise<SearchResult[]> {
  const { platform, command, query, params: extraParams } = params;
  
  // 构造命令行参数
  const args = [
    "openclaw", "browser", "evaluate",
    `--fn=file:///${process.cwd()}/sites/${platform}/${command}.js`,
    `--args=${JSON.stringify({ query, ...extraParams })}`
  ];
  
  try {
    const output = execFileSync("npx", args, {
      encoding: "utf-8",
      timeout: 120000,
    });
    
    const result = JSON.parse(output);
    
    if (result.error) {
      throw new Error(result.error);
    }
    
    return result.results || result.items || [];
  } catch (error) {
    logger.error("Search failed", { platform, command, error });
    throw error;
  }
}

/**
 * 获取所有可用平台
 */
export function listPlatforms(): string[] {
  // 从 sites/ 目录读取
  const fs = require("fs");
  const path = require("path");
  const sitesDir = path.join(process.cwd(), "sites");
  return fs.readdirSync(sitesDir).filter(name => 
    fs.statSync(path.join(sitesDir, name)).isDirectory()
  );
}
```

</details>

<details>
<summary><b>Step 1.4: 创建 /v2/search 控制器</b></summary>

**文件**: `apps/api/src/controllers/v2/search.ts`

```typescript
import { Request, Response } from "express";
import { search as performSearch } from "../../scraper/search";
import { scrapeURL } from "../../scraper/scrapeURL";

export async function searchController(req: Request, res: Response) {
  const {
    platform,
    command = "search",
    query,
    params = {},
    scrape = false,
    scrapeOptions = {},
  } = req.body;

  if (!platform || !query) {
    return res.status(400).json({
      success: false,
      error: "Missing required fields: platform, query"
    });
  }

  try {
    // 阶段 1: 搜索
    const searchResults = await performSearch({
      platform,
      command,
      query,
      params,
    });

    // 阶段 2: 如果需要，抓取完整内容
    let results = searchResults;
    if (scrape && searchResults.length > 0) {
      results = await Promise.all(
        searchResults.map(async (item) => {
          if (!item.url) return item;

          try {
            const content = await scrapeURL({
              url: item.url,
              formats: scrapeOptions.formats || ["markdown"],
              onlyMainContent: scrapeOptions.onlyMainContent !== false,
            });

            return {
              ...item,
              content: {
                markdown: content.markdown,
                html: content.html,
                metadata: content.metadata,
              },
            };
          } catch (error) {
            // 单个 URL 抓取失败不影响其他结果
            return { ...item, scrapeError: error.message };
          }
        })
      );
    }

    res.json({
      success: true,
      platform,
      command,
      query,
      count: results.length,
      scraped: scrape,
      results,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
}
```

</details>

<details>
<summary><b>Step 1.5: 注册路由</b></summary>

**文件**: `apps/api/src/routes/v2.ts`

```typescript
import { Router } from "express";
import { searchController } from "../controllers/v2/search";

const router = Router();

// 原有路由
router.post("/scrape", ...);
router.post("/crawl", ...);

// 🆕 新增搜索路由
router.post("/search", searchController);

export default router;
```

</details>

---

### Phase 2: 优化增强（2-3 周）

**目标**：将 BWS 脚本从 JS 重写为 TypeScript，集成到 Firecrawl 引擎体系

<details>
<summary><b>Step 2.1: 将站点脚本转为 TypeScript</b></summary>

将 `sites/toutiao/search.js` → `apps/api/src/scraper/search/engines/toutiao.ts`

```typescript
// apps/api/src/scraper/search/engines/toutiao.ts
import { SearchEngine, SearchParams, SearchResult } from "./types";

export const toutiaoSearch: SearchEngine = {
  platform: "toutiao",
  command: "search",
  
  async execute(params: SearchParams): Promise<SearchResult[]> {
    const { query, sort = "time", count = 10 } = params;
    
    // 原 search.js 的逻辑用 TypeScript 重写
    const sortType = sort === "hot" ? 0 : 1;
    
    // Step 1: 尝试 API
    const apiResults = await tryAPI(query, sortType, count);
    if (apiResults) return apiResults;
    
    // Step 2: 降级到 SSR
    const ssrResults = await trySSR(query, sortType, count);
    if (ssrResults) return ssrResults;
    
    throw new Error("今日头条搜索失败");
  }
};

async function tryAPI(query: string, sortType: number, count: number) {
  // 实现...
}

async function trySSR(query: string, sortType: number, count: number) {
  // 实现...
}
```

</details>

<details>
<summary><b>Step 2.2: 统一引擎接口</b></summary>

```typescript
// apps/api/src/scraper/search/engines/types.ts
export interface SearchEngine {
  platform: string;
  command: string;
  execute(params: SearchParams): Promise<SearchResult[]>;
}

export interface SearchParams {
  query: string;
  count?: number;
  sort?: string;
  [key: string]: any;
}

export interface SearchResult {
  rank: number;
  title: string;
  url: string;
  snippet?: string;
  source?: string;
  publish_time?: string;
  metadata?: Record<string, any>;
}
```

</details>

---

### Phase 3: 品牌更新（1 周）

<details>
<summary><b>更新所有品牌元素</b></summary>

1. **项目名称**
   - `package.json`: `"name": "pingcrawl"`
   - README 标题: `# PingCrawl`
   - Docker 镜像: `ghcr.io/sipingme/pingcrawl`

2. **Logo 和文档**
   - 设计新 Logo（可用 Midjourney 生成）
   - 更新 README 介绍 BWS + Firecrawl 的融合价值
   - 迁移指南: `MIGRATION.md`

3. **环境变量（可选）**
   - `PINGCRAWL_API_KEY`
   - `PINGCRAWL_WORKER_CONCURRENCY`

</details>

---

## 🚀 使用示例

### CLI

```bash
# 搜索今日头条
pingcrawl search toutiao "ai search" --count 5 --scrape

# 搜索微信公众号并抓取完整文章
pingcrawl search weixin "技术" --days 7 --scrape

# 批量搜索多个平台
pingcrawl search-all "ai agent" --platforms toutiao,zhihu,github --scrape
```

### API

```bash
# 1. 仅搜索（获取 URL 列表）
curl -X POST http://localhost:3002/v2/search \
  -H "Content-Type: application/json" \
  -d '{
    "platform": "toutiao",
    "query": "ai agent",
    "params": {"sort": "time", "count": 5}
  }'

# 2. 搜索 + 抓取（一步到位）
curl -X POST http://localhost:3002/v2/search \
  -H "Content-Type: application/json" \
  -d '{
    "platform": "toutiao",
    "query": "ai agent",
    "params": {"sort": "time", "count": 3},
    "scrape": true,
    "scrapeOptions": {
      "formats": ["markdown"],
      "onlyMainContent": true
    }
  }'
```

### SDK

```typescript
import { PingCrawl } from "pingcrawl";

const pc = new PingCrawl({ apiKey: "your-key" });

// 搜索
const results = await pc.search({
  platform: "toutiao",
  query: "ai agent",
  count: 5,
});

// 搜索 + 抓取
const fullResults = await pc.searchAndScrape({
  platform: "toutiao",
  query: "ai agent",
  count: 3,
});

console.log(fullResults[0].content.markdown);
```

---

## 📊 竞争优势

| 功能 | PingCrawl | Firecrawl | Apify | ScrapingBee |
|---|:---:|:---:|:---:|:---:|
| 通用网页抓取 | ✅ | ✅ | ✅ | ✅ |
| JS 渲染 | ✅ | ✅ | ✅ | ✅ |
| Markdown 输出 | ✅ | ✅ | ❌ | ❌ |
| **55 个平台搜索** | ✅ | ❌ | ❌ | ❌ |
| **今日头条反爬** | ✅ | ❌ | ❌ | ❌ |
| **微信公众号** | ✅ | ❌ | ❌ | ❌ |
| **浏览器登录态复用** | ✅ | ❌ | ❌ | ❌ |
| 开源 | ✅ | ✅ (AGPL) | ❌ | ❌ |

---

## 🎯 改名建议

| 名称 | 优点 | 缺点 | 推荐度 |
|---|---|---|:---:|
| **PingCrawl** | 个人品牌，简洁 | 不够描述性 | ⭐⭐⭐⭐ |
| **NewsCrawl** | 强调新闻抓取 | 限制应用范围 | ⭐⭐⭐ |
| **PortalCrawl** | 强调门户/平台 | 较长 | ⭐⭐⭐ |
| **OmniCrawl** | 全能爬虫 | 太宽泛 | ⭐⭐ |
| **AgentHub** | 强调 AI Agent | 不够 Crawler 特色 | ⭐⭐ |
| **WebHarvest** | 网页收割者 | 名字已被占用 | ⭐ |

**推荐**: **PingCrawl** 🏆

理由：
1. 简洁易记（8 字母）
2. 包含你的个人品牌 "Ping"
3. Crawl 清楚表达功能
4. 域名可用：`pingcrawl.com` / `pingcrawl.dev`
5. NPM 包名可用：`pingcrawl`

---

## 📅 时间表

| 阶段 | 任务 | 时间 | 产出 |
|---|---|---|---|
| **Phase 1** | 基础融合 | 1-2 周 | `/v2/search` API 可用 |
| **Phase 2** | 优化增强 | 2-3 周 | TypeScript 重构，引擎化 |
| **Phase 3** | 品牌更新 | 1 周 | 官网、文档、Logo |
| **Phase 4** | 生产部署 | 1 周 | Docker、CI/CD |

**总计**: 5-7 周达到生产就绪

---

## 🎉 下一步

1. **确认改名**: PingCrawl 还是其他名字？
2. **执行 Phase 1**: 复制 BWS 代码，创建 `/v2/search` 端点
3. **测试验证**: 搜索今日头条 → 抓取文章 → 输出 Markdown
4. **开源发布**: GitHub + NPM + Docker Hub

需要我帮你开始 Phase 1 的实现吗？
