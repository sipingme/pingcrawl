# PingCrawl 重命名指南

本文档说明如何将 Firecrawl 项目完全重命名为 PingCrawl。

---

## 已修改的文件

### 1. 配置文件
- ✅ `apps/api/src/config.ts`
  - `FIRECRAWL_APP_HOST` → `PINGCRAWL_APP_HOST`
  - `FIRECRAWL_APP_PORT` → `PINGCRAWL_APP_PORT`
  - `FIRECRAWL_APP_SCHEME` → `PINGCRAWL_APP_SCHEME`
  - `FIRECRAWL_DASHBOARD_URL` → `PINGCRAWL_DASHBOARD_URL`
  - `https://www.firecrawl.dev` → `https://www.pingcrawl.dev`

### 2. 文档文件
- ✅ `apps/api/TASK_SYSTEM_README.md` — 任务系统文档
- ✅ `PINGCRAWL_README.md` — 新增 PingCrawl 主 README

---

## 需要手动修改的文件（可选）

如果你想完全重命名项目，还需要修改以下文件：

### 环境变量
```bash
# .env 文件
FIRECRAWL_APP_HOST → PINGCRAWL_APP_HOST
FIRECRAWL_APP_PORT → PINGCRAWL_APP_PORT
FIRECRAWL_APP_SCHEME → PINGCRAWL_APP_SCHEME
FIRECRAWL_DASHBOARD_URL → PINGCRAWL_DASHBOARD_URL
```

### Package.json
```json
{
  "name": "@pingcrawl/api",
  "description": "PingCrawl API - Task-driven web scraping system"
}
```

### Docker 相关
```yaml
# docker-compose.yml
services:
  pingcrawl-api:
    image: pingcrawl/api:latest
```

### Kubernetes
```yaml
# kubernetes manifests
metadata:
  name: pingcrawl-app-service
```

---

## 保持兼容性

**重要**: 为了保持与现有 Firecrawl 客户端的兼容性，以下内容**不应修改**：

1. **API 端点路径**: `/v2/scrape`, `/v2/crawl` 等保持不变
2. **请求/响应格式**: 完全兼容 Firecrawl API
3. **SDK**: 现有 Firecrawl SDK 可直接使用
4. **环境变量**: 旧的 `FIRECRAWL_*` 变量仍然有效（向后兼容）

---

## 使用建议

### 方案 1: 双品牌共存（推荐）
- 对外称为 **PingCrawl**（强调任务驱动特性）
- 内部代码保留 Firecrawl 引用（保持兼容性）
- API 端点不变
- 新功能使用 PingCrawl 品牌

### 方案 2: 完全重命名
- 全局搜索替换 `Firecrawl` → `PingCrawl`
- 修改所有配置文件
- 更新文档和 README
- 可能破坏现有集成

---

## 快速启动 PingCrawl

```bash
# 1. 安装依赖
cd apps/api
pnpm add bullmq ioredis

# 2. 数据库迁移
psql $DATABASE_URL < migrations/001_crawl_tasks.sql

# 3. 启动服务
pnpm start  # API 服务器
pnpm tsx src/workers/bullmq-worker.ts  # Worker

# 4. 访问 UI
cd apps/ui/ingestion-ui && pnpm dev
```

---

## 品牌定位

### PingCrawl 特色
- 🎯 **任务驱动**: 批量抓取、定时任务
- 🔐 **登录态管理**: 多账号、自动刷新
- 🔍 **站点搜索**: BWS 脚本集成
- 📊 **进度跟踪**: 实时监控
- 🔄 **自动重试**: 提高成功率
- 🎨 **Web UI**: 可视化管理

### Firecrawl 原有优势（保留）
- ⚡ 高性能抓取
- 🧠 AI 提取
- 📄 多格式支持
- 🌐 大规模爬取
- 🔌 丰富的 SDK

---

## 总结

PingCrawl = Firecrawl + 任务系统 + 登录管理 + 站点搜索

**核心理念**: 在保持 Firecrawl 强大功能的基础上，增加企业级任务管理能力。
