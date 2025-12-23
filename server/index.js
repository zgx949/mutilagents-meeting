import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import { meetingRouter, setWebSocketServer } from './routes/meeting.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// 创建 HTTP 服务器
const server = createServer(app);

// 创建 WebSocket 服务器
const wss = new WebSocketServer({ server, path: '/ws' });

app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true
}));

// 使用 express.json()，但对于流式响应，我们需要确保它不会缓冲响应
app.use(express.json());

// 健康检查
app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'Multi-Agent Meeting System API' });
});

// 会议相关路由（必须在静态文件之前）
app.use('/api/meeting', meetingRouter);

// 在生产环境中提供前端静态文件
// 注意：静态文件路由应该在 API 路由之后，避免冲突
if (process.env.NODE_ENV === 'production') {
  app.use(express.static('./dist', { index: 'index.html' }));
  // SPA 路由支持：所有非 API 请求返回 index.html
  app.get('*', (req, res) => {
    if (!req.path.startsWith('/api') && !req.path.startsWith('/ws')) {
      res.sendFile('index.html', { root: './dist' });
    }
  });
}

// 设置 WebSocket 服务器到路由
setWebSocketServer(wss);

// 启动服务器
server.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📡 WebSocket server ready on ws://localhost:${PORT}/ws`);
});

