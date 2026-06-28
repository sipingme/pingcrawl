# 任务驱动爬取系统 - 使用指南

## 概述

PingCrawl 现已集成完整的任务驱动爬取系统，支持：
- ✅ 批量 URL 抓取
- ✅ 站点搜索（复用 BWS 脚本）
- ✅ 登录态管理（Profile）
- ✅ BullMQ 队列驱动
- ✅ 实时进度跟踪
- ✅ 自动重试机制
- ✅ Web UI 管理界面

---

## 安装依赖

```bash
cd apps/api
pnpm add bullmq ioredis
```

---

## 数据库迁移

```bash
# 连接到 Postgres 数据库
psql $DATABASE_URL < migrations/001_crawl_tasks.sql
```

这将创建以下表：
- `login_profiles` — 登录态存储
- `crawl_tasks` — 任务表
- `crawl_results` — 抓取结果
- `search_results` — 搜索结果

---

## 启动服务

### 1. 启动 Redis（如果还没启动）

```bash
# Docker
docker run -d -p 6379:6379 redis:7-alpine

# 或使用现有 Redis
export REDIS_URL="redis://localhost:6379"
```

### 2. 启动 API 服务器

```bash
cd apps/api
pnpm start
```

### 3. 启动 BullMQ Worker（新终端）

```bash
cd apps/api
pnpm tsx src/workers/bullmq-worker.ts
```

### 4. 启动前端 UI（可选）

```bash
cd apps/ui/ingestion-ui
pnpm install
pnpm dev
```

访问 `http://localhost:5173`，选择 **Task Manager** tab。

---

## API 使用示例

### 1. 创建登录态 Profile

```bash
curl -X POST http://localhost:3002/v2/profiles \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "今日头条账号",
    "site": "toutiao.com",
    "storageState": "{\"cookies\":[...],\"origins\":[...]}"
  }'
```

**返回：**
```json
{
  "success": true,
  "profile": {
    "id": "profile-uuid",
    "name": "今日头条账号",
    "site": "toutiao.com",
    "createdAt": "2026-06-28T03:00:00Z"
  }
}
```

### 2. 创建抓取任务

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
        "https://www.toutiao.com/article/456",
        "https://www.toutiao.com/article/789"
      ]
    },
    "profileId": "profile-uuid"
  }'
```

**返回：**
```json
{
  "success": true,
  "task": {
    "id": "task-uuid",
    "name": "抓取头条文章",
    "type": "scrape",
    "status": "pending",
    "progress": null,
    "createdAt": "2026-06-28T03:00:00Z"
  }
}
```

### 3. 查看任务列表

```bash
curl http://localhost:3002/v2/tasks?status=running \
  -H "Authorization: Bearer YOUR_API_KEY"
```

**返回：**
```json
{
  "success": true,
  "tasks": [
    {
      "id": "task-uuid",
      "name": "抓取头条文章",
      "type": "scrape",
      "status": "running",
      "progress": {
        "completed": 1,
        "total": 3,
        "current_url": "https://www.toutiao.com/article/456"
      },
      "createdAt": "2026-06-28T03:00:00Z",
      "startedAt": "2026-06-28T03:00:05Z"
    }
  ],
  "total": 1,
  "limit": 20,
  "offset": 0
}
```

### 4. 查看任务结果

```bash
curl http://localhost:3002/v2/tasks/task-uuid \
  -H "Authorization: Bearer YOUR_API_KEY"
```

**返回：**
```json
{
  "success": true,
  "task": { ... },
  "crawlResults": [
    {
      "id": "result-uuid",
      "taskId": "task-uuid",
      "url": "https://www.toutiao.com/article/123",
      "statusCode": 200,
      "markdown": "# 文章标题\n\n文章内容...",
      "metadata": {
        "title": "文章标题",
        "description": "文章描述",
        "publish_time": "2026-06-27"
      },
      "createdAt": "2026-06-28T03:00:10Z"
    }
  ]
}
```

### 5. 创建站点搜索任务

```bash
curl -X POST http://localhost:3002/v2/tasks \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "搜索 AI 相关文章",
    "type": "site-search",
    "config": {
      "site": "toutiao",
      "action": "search",
      "queries": ["AI agent", "machine learning", "深度学习"],
      "args": { "count": 20 }
    },
    "profileId": "profile-uuid"
  }'
```

---

## BullMQ 特性

### 1. 自动重试

任务失败后会自动重试 3 次，重试间隔指数增长（5s → 25s → 125s）。

### 2. 并发控制

Worker 默认并发处理 5 个任务，可在 `task-queue.ts` 中调整：

```typescript
export const taskWorker = new Worker<TaskJobData>("crawl-tasks", processTask, {
  connection,
  concurrency: 10, // 改为 10
});
```

### 3. 速率限制

默认限制为每秒最多 10 个任务，防止被封：

```typescript
limiter: {
  max: 10,
  duration: 1000, // 1 second
}
```

### 4. 任务优先级（可选）

创建任务时指定优先级：

```typescript
await enqueueTask(taskData, {
  priority: 1, // 数字越小优先级越高
});
```

### 5. 延迟执行（可选）

创建任务时指定延迟：

```typescript
await enqueueTask(taskData, {
  delay: 60000, // 60 秒后执行
});
```

### 6. Cron 定时任务（可选）

```typescript
await taskQueue.add(
  "daily-scrape",
  taskData,
  {
    repeat: {
      pattern: "0 9 * * *", // 每天 9:00 执行
    },
  }
);
```

---

## 监控和调试

### 查看 BullMQ 队列状态

```bash
# 安装 Bull Board（可选）
pnpm add @bull-board/api @bull-board/express

# 在 API 服务器中添加路由
import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';

const serverAdapter = new ExpressAdapter();
createBullBoard({
  queues: [new BullMQAdapter(taskQueue)],
  serverAdapter,
});

app.use('/admin/queues', serverAdapter.getRouter());
```

访问 `http://localhost:3002/admin/queues` 查看队列状态。

### 查看 Worker 日志

```bash
# Worker 日志会输出到控制台
tail -f worker.log
```

### 查看 Redis 队列

```bash
redis-cli
> KEYS bull:crawl-tasks:*
> LLEN bull:crawl-tasks:waiting
> LLEN bull:crawl-tasks:active
> LLEN bull:crawl-tasks:completed
> LLEN bull:crawl-tasks:failed
```

---

## 故障排查

### Worker 没有处理任务

1. 检查 Worker 是否启动：
   ```bash
   ps aux | grep bullmq-worker
   ```

2. 检查 Redis 连接：
   ```bash
   redis-cli ping
   ```

3. 检查队列中是否有任务：
   ```bash
   redis-cli LLEN bull:crawl-tasks:waiting
   ```

### 任务一直 pending

1. 检查 Worker 日志是否有错误
2. 检查数据库连接是否正常
3. 检查 API 服务器是否可访问

### 任务失败

1. 查看任务详情中的 `error` 字段
2. 检查 Worker 日志
3. 检查 BullMQ failed 队列：
   ```bash
   redis-cli LLEN bull:crawl-tasks:failed
   ```

---

## 性能优化

### 1. 增加 Worker 数量

启动多个 Worker 实例：

```bash
# Terminal 1
pnpm tsx src/workers/bullmq-worker.ts

# Terminal 2
pnpm tsx src/workers/bullmq-worker.ts

# Terminal 3
pnpm tsx src/workers/bullmq-worker.ts
```

### 2. 调整并发数

```typescript
// task-queue.ts
concurrency: 20, // 每个 Worker 并发 20 个任务
```

### 3. 使用 Redis Cluster

```typescript
const connection = new IORedis.Cluster([
  { host: "redis-1", port: 6379 },
  { host: "redis-2", port: 6379 },
  { host: "redis-3", port: 6379 },
]);
```

---

## 与旧系统对比

| 特性 | 旧系统（轮询） | 新系统（BullMQ） |
|------|--------------|----------------|
| **性能** | 低（轮询浪费资源） | 高（事件驱动） |
| **可扩展性** | 差（单 Worker） | 优（多 Worker） |
| **重试机制** | ❌ | ✅ 自动重试 |
| **优先级** | ❌ | ✅ 支持 |
| **定时任务** | ❌ | ✅ Cron 支持 |
| **监控** | ❌ | ✅ Bull Board |
| **并发控制** | ❌ | ✅ 可配置 |

---

## 下一步

- [ ] 添加 Bull Board 监控 UI
- [ ] 实现 Cron 定时任务
- [ ] 添加 Webhook 通知
- [ ] 实现任务暂停/恢复
- [ ] 添加任务依赖关系

---

## 技术栈

- **队列**: BullMQ
- **存储**: Redis + PostgreSQL
- **Worker**: Node.js
- **前端**: React + TailwindCSS + shadcn/ui
- **API**: Express + Drizzle ORM

---

## 关于 PingCrawl

PingCrawl 是基于 Firecrawl 的增强版爬虫系统，专注于任务驱动的批量爬取场景。
