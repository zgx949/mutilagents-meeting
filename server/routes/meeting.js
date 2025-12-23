import express from 'express';
import { MeetingManager } from '../meeting/MeetingManager.js';
import { AgentFactory } from '../agents/AgentFactory.js';

const router = express.Router();
const meetingManager = new MeetingManager();

// WebSocket 连接管理
let wss = null;
export function setWebSocketServer(server) {
  wss = server;
  
  // WebSocket 连接处理
  wss.on('connection', (ws, req) => {
    console.log('[WebSocket] New connection');
    
    ws.on('message', async (message) => {
      try {
        const data = JSON.parse(message.toString());
        console.log('[WebSocket] Received message:', data.type);
        
        if (data.type === 'join') {
          // 客户端加入会议
          const { meetingId } = data;
          ws.meetingId = meetingId;
          console.log(`[WebSocket] Client joined meeting ${meetingId}`);
          
          ws.send(JSON.stringify({ type: 'joined', meetingId }));
        } else if (data.type === 'speak') {
          // 客户端请求发言
          const { meetingId, agentIndex } = data;
          
          // 执行流式发言
          try {
            const sendChunk = (chunkData) => {
              if (ws.readyState === ws.OPEN) {
                // 转发所有事件类型（start, chunk, complete, end, error）
                ws.send(JSON.stringify(chunkData));
              }
            };
            
            // nextTurnStream 会通过 sendChunk 发送 start 事件
            for await (const chunk of meetingManager.nextTurnStream(meetingId, agentIndex, sendChunk)) {
              // chunk 是文本片段，通过 sendChunk 已经发送了，这里不需要再发送
              // 但为了兼容性，我们仍然处理它
              if (typeof chunk === 'string' && chunk.trim()) {
                // 已经在 sendChunk 中通过 chunk 事件发送了
              }
            }
            
            // complete 事件应该已经在 nextTurnStream 的 sendChunk 中发送了
            // 但为了确保，我们检查一下
          } catch (error) {
            console.error('[WebSocket] Stream error:', error);
            if (ws.readyState === ws.OPEN) {
              ws.send(JSON.stringify({
                type: 'error',
                error: error.message
              }));
            }
          }
        }
      } catch (error) {
        console.error('[WebSocket] Message handling error:', error);
        if (ws.readyState === ws.OPEN) {
          ws.send(JSON.stringify({
            type: 'error',
            error: error.message
          }));
        }
      }
    });
    
    ws.on('close', () => {
      console.log('[WebSocket] Connection closed');
    });
    
    ws.on('error', (error) => {
      console.error('[WebSocket] Error:', error);
    });
  });
}

// 获取可用的平台列表
router.get('/providers', (req, res) => {
  try {
    const providers = AgentFactory.getAvailableProviders();
    res.json({ success: true, providers });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 创建新会议
router.post('/create', async (req, res) => {
  try {
    const { topic, agenda, agents } = req.body;
    const meeting = await meetingManager.createMeeting({
      topic,
      agenda,
      agents: agents || []
    });
    res.json({ success: true, meeting });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 获取会议状态
router.get('/:meetingId/status', async (req, res) => {
  try {
    const { meetingId } = req.params;
    const status = await meetingManager.getMeetingStatus(meetingId);
    res.json({ success: true, status });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 开始会议
router.post('/:meetingId/start', async (req, res) => {
  try {
    const { meetingId } = req.params;
    await meetingManager.startMeeting(meetingId);
    res.json({ success: true, message: '会议已开始' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 执行一轮发言（非流式）
router.post('/:meetingId/speak', async (req, res) => {
  try {
    const { meetingId } = req.params;
    const { agentIndex } = req.body; // 可选：指定agent索引
    const result = await meetingManager.nextTurn(meetingId, agentIndex);
    res.json({ success: true, result });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 执行一轮发言（流式输出 - WebSocket，保留 SSE 作为备用）
router.post('/:meetingId/speak-stream', async (req, res) => {
  try {
    const { meetingId } = req.params;
    // 从 req.body 获取 agentIndex（express.json() 应该已经解析了）
    const agentIndex = req.body?.agentIndex ?? null;

    console.log(`[SSE] Starting stream for meeting ${meetingId}, agentIndex: ${agentIndex}`);

    // 设置SSE响应头（必须在发送任何数据之前设置）
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no'); // 禁用nginx缓冲
    res.setHeader('Access-Control-Allow-Origin', '*'); // 允许跨域
    res.setHeader('Access-Control-Allow-Headers', 'Cache-Control');
    
    // 立即刷新响应头，确保客户端知道这是流式响应
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
      console.log('[SSE] Response headers flushed');
    }

    // 发送初始注释，建立SSE连接
    const initMessage = ': connected\n\n';
    console.log('[SSE] Writing initial message...');
    const initWritten = res.write(initMessage, (err) => {
      if (err) {
        console.error('[SSE] Error writing init message:', err);
      } else {
        console.log('[SSE] Init message written successfully');
      }
    });
    console.log('[SSE] Initial connection message sent, length:', initMessage.length, 'written:', initWritten);
    
    // 发送一个测试事件，验证连接
    const testEvent = 'data: {"type":"test","message":"connection established"}\n\n';
    console.log('[SSE] Writing test event...');
    const testWritten = res.write(testEvent, (err) => {
      if (err) {
        console.error('[SSE] Error writing test event:', err);
      } else {
        console.log('[SSE] Test event written successfully');
      }
    });
    console.log('[SSE] Test event sent, written:', testWritten);
    
    // 强制刷新响应
    if (typeof res.flush === 'function') {
      res.flush();
      console.log('[SSE] Flushed after initial messages');
    }
    
    // 检查响应状态
    console.log('[SSE] Response state - closed:', res.closed, 'destroyed:', res.destroyed, 'writable:', res.writable);

    // 执行流式发言
    let chunkCount = 0;
    let startEventSent = false;
    
    // 发送SSE数据的辅助函数
    const sendSSE = async (data) => {
      try {
        const dataStr = `data: ${JSON.stringify(data)}\n\n`;
        // 只在非chunk事件或每20个chunk时输出日志
        if (data.type !== 'chunk') {
          console.log(`[SSE] Sending event: ${data.type}`, JSON.stringify(data).substring(0, 100));
        } else if (chunkCount % 20 === 0) {
          console.log(`[SSE] Sending chunk ${chunkCount}, content length: ${data.content?.length || 0}`);
        }
        
        // 检查响应是否已关闭
        if (res.closed || res.destroyed) {
          console.warn('[SSE] Response closed, cannot send data');
          return;
        }
        
        // 直接写入，不使用缓冲
        const written = res.write(dataStr, 'utf8', (err) => {
          if (err) {
            console.error('[SSE] Write callback error:', err);
          }
        });
        
        if (!written) {
          // 如果缓冲区满了，等待drain事件
          console.warn('[SSE] Buffer full, waiting for drain...');
          await new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
              reject(new Error('Drain timeout'));
            }, 5000);
            
            res.once('drain', () => {
              clearTimeout(timeout);
              console.log('[SSE] Buffer drained, continuing...');
              resolve();
            });
            
            res.once('error', (err) => {
              clearTimeout(timeout);
              reject(err);
            });
          });
        }
        
        // 强制刷新（如果可用）- 这对SSE很重要
        if (typeof res.flush === 'function') {
          res.flush();
        }
      } catch (err) {
        console.error('[SSE] Error sending data:', err);
        // 不抛出错误，继续处理
      }
    };

    // 处理客户端断开连接
    req.on('close', () => {
      console.log('[SSE] Client disconnected');
      res.end();
    });

    try {
      // 使用异步迭代器处理流
      const stream = meetingManager.nextTurnStream(meetingId, agentIndex, sendSSE);
      
      for await (const chunk of stream) {
        // chunk是文本片段，通过generator yield返回
        if (typeof chunk === 'string' && chunk.trim()) {
          if (!startEventSent) {
            // 确保start事件已发送（应该在nextTurnStream内部发送，但这里作为备份）
            console.log('[SSE] First chunk received, start event should have been sent');
            startEventSent = true;
          }
          chunkCount++;
          
          // 发送chunk事件（await确保数据发送完成）
          await sendSSE({
            type: 'chunk',
            content: chunk
          });
        }
      }
      console.log(`[SSE] Stream completed, total chunks: ${chunkCount}`);
    } catch (error) {
      console.error('[SSE] Stream error:', error);
      sendSSE({
        type: 'error',
        error: error.message || '发言失败'
      });
    } finally {
      res.end();
      console.log('[SSE] Stream ended');
    }
  } catch (error) {
    console.error('[SSE] Route error:', error);
    if (!res.headersSent) {
      res.status(500).json({ success: false, error: error.message });
    }
  }
});

// 添加人工干预
router.post('/:meetingId/intervene', async (req, res) => {
  try {
    const { meetingId } = req.params;
    const { message, role } = req.body;
    const result = await meetingManager.addIntervention(meetingId, message, role);
    res.json({ success: true, result });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 生成结论
router.post('/:meetingId/conclude', async (req, res) => {
  try {
    const { meetingId } = req.params;
    const conclusion = await meetingManager.generateConclusion(meetingId);
    res.json({ success: true, conclusion });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 获取会议历史
router.get('/:meetingId/history', async (req, res) => {
  try {
    const { meetingId } = req.params;
    const history = await meetingManager.getHistory(meetingId);
    res.json({ success: true, history });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 添加智能体到会议
router.post('/:meetingId/add-agent', async (req, res) => {
  try {
    const { meetingId } = req.params;
    const { role, provider, name, customPrompt, roleName, roleDescription } = req.body;
    
    if (!role) {
      return res.status(400).json({ success: false, error: '缺少智能体角色' });
    }
    
    const agent = await meetingManager.addAgent(meetingId, {
      role,
      provider: provider || 'deepseek',
      name,
      customPrompt, // 自定义角色的提示词
      roleName, // 自定义角色的显示名称
      roleDescription // 自定义角色的描述
    });
    
    res.json({ success: true, agent });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 获取可用的智能体角色列表
router.get('/available-roles', (req, res) => {
  try {
    const defaultRoles = [
      { role: 'technical', name: '技术专家', description: '评估技术可行性和工程实现', isCustom: false },
      { role: 'business', name: '业务专家', description: '分析商业价值和市场策略', isCustom: false },
      { role: 'opponent', name: '反对者', description: '提出质疑和挑战观点', isCustom: false },
      { role: 'innovator', name: '创新者', description: '提出创新想法和解决方案', isCustom: false },
      { role: 'risk', name: '风险官', description: '识别和评估风险', isCustom: false }
    ];
    
    // 从请求中获取自定义角色（前端通过查询参数传递）
    const customRoles = req.query.customRoles ? JSON.parse(decodeURIComponent(req.query.customRoles)) : [];
    
    const allRoles = [...defaultRoles, ...customRoles];
    res.json({ success: true, roles: allRoles });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export { router as meetingRouter };

