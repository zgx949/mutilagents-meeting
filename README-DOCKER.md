# Docker 部署指南

## 快速开始

### 1. 准备环境变量文件

创建 `.env` 文件，配置必要的 API Keys：

```env
# 服务器配置
NODE_ENV=production
PORT=3001

# AI 平台 API Keys（至少配置一个）
DEEPSEEK_API_KEY=your_deepseek_api_key
# OPENAI_API_KEY=your_openai_api_key
# ANTHROPIC_API_KEY=your_anthropic_api_key
# SILICONFLOW_API_KEY=your_siliconflow_api_key
# QWEN_API_KEY=your_qwen_api_key
# ZHIPU_API_KEY=your_zhipu_api_key
# MOONSHOT_API_KEY=your_moonshot_api_key
# GOOGLE_API_KEY=your_google_api_key
```

### 2. 构建和启动

```bash
# 构建并启动所有服务
docker-compose up -d

# 查看日志
docker-compose logs -f

# 停止服务
docker-compose down
```

### 3. 访问应用

- 本地访问: http://localhost
- 如果通过网关服务器访问，配置网关的 nginx 反向代理到业务服务器的 80 端口

## 网关服务器 Nginx 配置示例

在网关服务器的 nginx 配置中添加：

```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://业务服务器IP:80;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }

    # WebSocket 支持
    location /ws {
        proxy_pass http://业务服务器IP:80;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        proxy_connect_timeout 7d;
        proxy_send_timeout 7d;
        proxy_read_timeout 7d;
    }
}
```

## 架构说明

```
用户请求
    ↓
网关服务器 Nginx (反向代理)
    ↓
业务服务器 Nginx (端口 80)
    ↓
├── /api/* → Node.js 后端 (端口 3001)
├── /ws → WebSocket (端口 3001)
└── /* → 前端静态文件 (由 Node.js 服务)
```

## 常用命令

```bash
# 重新构建镜像
docker-compose build

# 重新构建并启动
docker-compose up -d --build

# 查看容器状态
docker-compose ps

# 查看应用日志
docker-compose logs -f app

# 查看 Nginx 日志
docker-compose logs -f nginx

# 进入容器
docker-compose exec app sh

# 重启服务
docker-compose restart

# 停止并删除容器、网络
docker-compose down

# 停止并删除容器、网络、卷
docker-compose down -v
```

## 数据持久化

如果需要持久化数据，可以：

1. 创建 `data` 目录
2. 在 `docker-compose.yml` 中已配置了数据卷挂载
3. 确保 `data` 目录有正确的权限

## 生产环境建议

1. **使用 HTTPS**: 配置 SSL 证书，修改 nginx 配置支持 HTTPS
2. **环境变量**: 使用 Docker secrets 或环境变量管理敏感信息
3. **日志管理**: 配置日志轮转和集中日志管理
4. **监控**: 添加监控和告警
5. **备份**: 定期备份数据目录

## 故障排查

1. **检查容器状态**: `docker-compose ps`
2. **查看日志**: `docker-compose logs -f`
3. **检查网络**: `docker network ls` 和 `docker network inspect`
4. **检查端口**: `netstat -tulpn | grep 80`
5. **测试健康检查**: `curl http://localhost/health`

