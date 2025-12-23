# 多阶段构建 Dockerfile

# 阶段1: 构建前端
FROM node:20-alpine AS frontend-builder

WORKDIR /app

# 复制 package 文件
COPY package*.json ./
COPY yarn.lock* ./

# 安装依赖
RUN npm ci || yarn install --frozen-lockfile

# 复制前端源代码
COPY vite.config.js ./
COPY index.html ./
COPY src ./src
COPY public ./public

# 构建前端
RUN npm run build

# 阶段2: 运行应用
FROM node:20-alpine

WORKDIR /app

# 安装生产依赖
COPY package*.json ./
COPY yarn.lock* ./
RUN npm ci --only=production || yarn install --frozen-lockfile --production

# 复制后端代码
COPY server ./server

# 从构建阶段复制前端构建产物
COPY --from=frontend-builder /app/dist ./dist

# 创建非 root 用户
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# 设置权限
RUN chown -R nodejs:nodejs /app

USER nodejs

# 暴露端口
EXPOSE 3001

# 健康检查
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3001/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

# 启动应用
# 注意：在生产环境中，前端静态文件由 Node.js 服务
# 如果使用 nginx，nginx 会代理所有请求到 Node.js
CMD ["node", "server/index.js"]

