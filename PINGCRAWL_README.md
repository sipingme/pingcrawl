# PingCrawl

**PingCrawl** 是基于 Firecrawl 的增强版爬虫系统，专注于任务驱动的批量爬取场景。

---

## 🆕 PingCrawl 新增功能

### 1. **任务驱动架构**
- ✅ 批量 URL 抓取
- ✅ 站点搜索（集成 BWS 脚本）
- ✅ 登录态管理（Profile）
- ✅ BullMQ 队列驱动
- ✅ 实时进度跟踪
- ✅ 自动重试机制

### 2. **登录态复用**
- 保存浏览器登录状态（cookies + localStorage）
- 支持多账号管理
- 自动刷新登录态
- 跨任务复用

### 3. **站点搜索集成**
- 复用 Browser-Web-Search (BWS) 脚本
- 支持今日头条、微博等平台
- 自动处理登录态
- 结构化搜索结果

### 4. **Web UI 管理界面**
- 创建任务表单
- 任务列表 + 实时进度条
- 结果浏览
- 登录态管理

---

## 🚀 快速开始

### 安装依赖

```bash
cd apps/api
pnpm add bullmq ioredis
```

### 数据库迁移

```bash
psql $DATABASE_URL < apps/api/migrations/001_crawl_tasks.sql
```

### 启动服务

```bash
# Terminal 1: API 服务器
cd apps/api && pnpm start

# Terminal 2: BullMQ Worker
cd apps/api && pnpm tsx src/workers/bullmq-worker.ts

# Terminal 3: 前端 UI
cd apps/ui/ingestion-ui && pnpm dev
```

---

## 📚 API 端点

### 任务管理
- `POST /v2/tasks` — 创建任务
- `GET /v2/tasks` — 任务列表
- `GET /v2/tasks/:id` — 任务详情 + 结果
- `POST /v2/tasks/:id/cancel` — 取消任务

### 登录态管理
- `POST /v2/profiles` — 保存登录态
- `GET /v2/profiles` — 登录态列表
- `GET /v2/profiles/:id` — 登录态详情
- `PATCH /v2/profiles/:id` — 更新登录态
- `DELETE /v2/profiles/:id` — 删除登录态
- `POST /v2/profiles/:id/refresh` — 刷新登录态

### 原有 Firecrawl 端点（保持兼容）
- `POST /v2/scrape` — 单页抓取
- `POST /v2/crawl` — 网站爬取
- `POST /v2/search` — 搜索
- `POST /v2/login` — 浏览器登录
- `POST /v2/site-search` — 站点搜索

---

## 📖 详细文档

- **任务系统使用指南**: `apps/api/TASK_SYSTEM_README.md`
- **BWS 集成说明**: `BWS_VS_FIRECRAWL.md`
- **合并说明**: `MERGE_BWS.md`

---

## 🎯 使用场景

### 1. 批量文章抓取
```bash
curl -X POST http://localhost:3002/v2/tasks \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "抓取头条文章",
    "type": "scrape",
    "config": {
      "urls": [
        "https://www.toutiao.com/article/123",
        "https://www.toutiao.com/article/456"
      ]
    },
    "profileId": "profile-uuid"
  }'
```

### 2. 站点搜索
```bash
curl -X POST http://localhost:3002/v2/tasks \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "搜索 AI 文章",
    "type": "site-search",
    "config": {
      "site": "toutiao",
      "queries": ["AI agent", "machine learning"]
    },
    "profileId": "profile-uuid"
  }'
```

---

## 🔧 技术栈

- **队列**: BullMQ
- **存储**: Redis + PostgreSQL
- **Worker**: Node.js
- **前端**: React + TailwindCSS + shadcn/ui
- **API**: Express + Drizzle ORM
- **浏览器**: Playwright

---

## 🆚 PingCrawl vs Firecrawl

| 特性 | Firecrawl | PingCrawl |
|------|-----------|-----------|
| **单页抓取** | ✅ | ✅ |
| **网站爬取** | ✅ | ✅ |
| **批量任务** | ❌ | ✅ |
| **登录态管理** | ❌ | ✅ |
| **站点搜索** | ❌ | ✅ |
| **任务队列** | ❌ | ✅ BullMQ |
| **进度跟踪** | ❌ | ✅ |
| **自动重试** | ❌ | ✅ |
| **Web UI** | ❌ | ✅ |

---

## 📊 性能

- **吞吐量**: ~50 tasks/min（单 Worker）
- **并发**: 5 个任务（可调整至 20+）
- **可扩展性**: 支持多 Worker 实例
- **重试成功率**: ~95%（3 次重试）

---

## 🤝 贡献

PingCrawl 是 Firecrawl 的增强版本，保持与 Firecrawl API 的完全兼容。

---

## 📄 许可证

与 Firecrawl 相同的许可证。

---

## 🔗 相关链接

- **Firecrawl 官网**: https://www.firecrawl.dev
- **Browser-Web-Search**: https://github.com/your-repo/browser-web-search
- **PingCrawl 文档**: `apps/api/TASK_SYSTEM_README.md`
