import { randomUUID } from 'crypto';
import { AgentFactory } from '../agents/AgentFactory.js';

export class MeetingManager {
  constructor() {
    this.meetings = new Map();
  }

  async createMeeting({ topic, agenda, agents = [] }) {
    const meetingId = randomUUID();
    
    // 如果没有指定agents，使用默认配置
    if (agents.length === 0) {
      agents = AgentFactory.getDefaultAgents();
    }

    // 创建Agent实例
    const agentInstances = agents.map(config => {
      try {
        return AgentFactory.createAgent(config.role, config);
      } catch (error) {
        console.error(`Failed to create agent ${config.role}:`, error);
        return null;
      }
    }).filter(agent => agent !== null);

    if (agentInstances.length === 0) {
      throw new Error('无法创建任何Agent，请检查配置');
    }

    const meeting = {
      id: meetingId,
      topic,
      agenda: agenda || [],
      agents: agentInstances,
      status: 'created', // created, running, paused, concluded
      history: [],
      currentRound: 0,
      currentSpeakerIndex: 0,
      conclusion: null,
      createdAt: new Date().toISOString(),
      startedAt: null,
      concludedAt: null
    };

    this.meetings.set(meetingId, meeting);
    return meeting;
  }

  getMeetingStatus(meetingId) {
    const meeting = this.meetings.get(meetingId);
    if (!meeting) {
      throw new Error('会议不存在');
    }

    return {
      id: meeting.id,
      topic: meeting.topic,
      status: meeting.status,
      currentRound: meeting.currentRound,
      agents: meeting.agents.map(a => ({ name: a.name, role: a.role })),
      historyCount: meeting.history.length,
      conclusion: meeting.conclusion
    };
  }

  async startMeeting(meetingId) {
    const meeting = this.meetings.get(meetingId);
    if (!meeting) {
      throw new Error('会议不存在');
    }

    if (meeting.status === 'running') {
      throw new Error('会议已在进行中');
    }

    meeting.status = 'running';
    meeting.startedAt = new Date().toISOString();
    meeting.currentRound = 1;
    meeting.currentSpeakerIndex = 0;

    // 添加会议开始消息
    meeting.history.push({
      type: 'system',
      content: `会议开始：${meeting.topic}`,
      timestamp: new Date().toISOString()
    });

    return meeting;
  }

  async nextTurn(meetingId, agentIndex = null) {
    const meeting = this.meetings.get(meetingId);
    if (!meeting) {
      throw new Error('会议不存在');
    }

    if (meeting.status !== 'running') {
      throw new Error('会议未在进行中');
    }

    // 如果指定了agentIndex，使用指定的agent，否则使用当前轮次的agent
    let targetAgentIndex = agentIndex !== null ? agentIndex : meeting.currentSpeakerIndex;
    
    // 获取发言者
    const currentAgent = meeting.agents[targetAgentIndex];
    if (!currentAgent) {
      throw new Error('无效的发言者索引');
    }

    // 构建上下文
    const context = {
      topic: meeting.topic,
      agenda: meeting.agenda,
      history: meeting.history.filter(h => h.type !== 'system'),
      currentRound: meeting.currentRound
    };

    // Agent发言
    const message = await currentAgent.speak(context);
    meeting.history.push(message);

    // 如果是指定发言，不自动移动索引；否则按顺序移动
    if (agentIndex === null) {
      // 移动到下一个发言者
      meeting.currentSpeakerIndex++;
      
      // 如果所有Agent都发言完毕，进入下一轮
      if (meeting.currentSpeakerIndex >= meeting.agents.length) {
        meeting.currentSpeakerIndex = 0;
        meeting.currentRound++;
        
        // 添加轮次结束标记
        meeting.history.push({
          type: 'system',
          content: `第 ${meeting.currentRound - 1} 轮讨论结束`,
          timestamp: new Date().toISOString(),
          round: meeting.currentRound - 1
        });
      }
    }

    return {
      message,
      nextSpeaker: meeting.agents[meeting.currentSpeakerIndex]?.name || null,
      round: meeting.currentRound,
      isRoundEnd: meeting.currentSpeakerIndex === 0 && meeting.currentRound > 1,
      agentIndex: targetAgentIndex
    };
  }

  // 流式输出发言
  async *nextTurnStream(meetingId, agentIndex = null, onChunk) {
    const meeting = this.meetings.get(meetingId);
    if (!meeting) {
      throw new Error('会议不存在');
    }

    if (meeting.status !== 'running') {
      throw new Error('会议未在进行中');
    }

    // 如果指定了agentIndex，使用指定的agent，否则使用当前轮次的agent
    let targetAgentIndex = agentIndex !== null ? agentIndex : meeting.currentSpeakerIndex;
    
    // 获取发言者
    const currentAgent = meeting.agents[targetAgentIndex];
    if (!currentAgent) {
      throw new Error('无效的发言者索引');
    }

    // 构建上下文
    const context = {
      topic: meeting.topic,
      agenda: meeting.agenda,
      history: meeting.history.filter(h => h.type !== 'system'),
      currentRound: meeting.currentRound
    };

    // 发送开始信号
    if (onChunk) {
      onChunk({
        type: 'start',
        agent: currentAgent.name,
        role: currentAgent.role,
        agentIndex: targetAgentIndex
      });
    }

    // Agent流式发言
    let finalMessage = null;
    const streamCallback = async (data) => {
      // 转发所有类型的事件（chunk, complete, error等）
      if (onChunk) {
        // onChunk 现在是 async 函数，需要 await
        await onChunk(data);
      }
      // 如果是 complete 事件，保存消息
      if (data.type === 'complete' && data.message) {
        finalMessage = data.message;
      }
    };
    
    try {
      console.log(`[MeetingManager] Starting stream for agent ${currentAgent.name}`);
      let hasYielded = false;
      
      for await (const chunk of currentAgent.speakStream(context, streamCallback)) {
        // 流式输出中，chunk是文本片段，直接yield给调用者
        if (typeof chunk === 'string' && chunk.trim()) {
          hasYielded = true;
          yield chunk;
        }
      }
      
      if (!hasYielded) {
        console.warn(`[MeetingManager] No chunks yielded for agent ${currentAgent.name}, stream may have failed`);
      }
    } catch (streamError) {
      console.error(`[MeetingManager] Stream error for agent ${currentAgent.name}:`, streamError);
      // 如果流式输出失败，尝试使用非流式方法
      console.log(`[MeetingManager] Falling back to non-streaming mode for agent ${currentAgent.name}`);
      const fallbackMessage = await currentAgent.speak(context);
      finalMessage = fallbackMessage;
      // 模拟流式输出，一次性发送完整内容
      if (onChunk && finalMessage.content) {
        // 分块发送，模拟流式效果
        const words = finalMessage.content.split('');
        for (let i = 0; i < words.length; i += 5) {
          const chunk = words.slice(i, i + 5).join('');
          onChunk({
            type: 'chunk',
            content: chunk
          });
          yield chunk;
          // 添加小延迟，模拟流式效果
          await new Promise(resolve => setTimeout(resolve, 10));
        }
      }
    }

    // 获取最终消息（从memory中获取，如果streamCallback没有设置）
    if (!finalMessage) {
      finalMessage = currentAgent.memory[currentAgent.memory.length - 1];
    }
    
    if (finalMessage) {
      // 检查是否已存在（避免重复添加）
      const exists = meeting.history.some(h => 
        h.agent === finalMessage.agent && 
        h.timestamp === finalMessage.timestamp
      );
      if (!exists) {
        meeting.history.push(finalMessage);
      }
    } else {
      console.warn(`[MeetingManager] No final message found for agent ${currentAgent.name}`);
    }

    // 如果是指定发言，不自动移动索引；否则按顺序移动
    if (agentIndex === null) {
      // 移动到下一个发言者
      meeting.currentSpeakerIndex++;
      
      // 如果所有Agent都发言完毕，进入下一轮
      if (meeting.currentSpeakerIndex >= meeting.agents.length) {
        meeting.currentSpeakerIndex = 0;
        meeting.currentRound++;
        
        // 添加轮次结束标记
        meeting.history.push({
          type: 'system',
          content: `第 ${meeting.currentRound - 1} 轮讨论结束`,
          timestamp: new Date().toISOString(),
          round: meeting.currentRound - 1
        });
      }
    }

    // 发送完成信号
    if (onChunk) {
      onChunk({
        type: 'end',
        message: finalMessage,
        nextSpeaker: meeting.agents[meeting.currentSpeakerIndex]?.name || null,
        round: meeting.currentRound,
        isRoundEnd: meeting.currentSpeakerIndex === 0 && meeting.currentRound > 1
      });
    }

    return {
      message: finalMessage,
      nextSpeaker: meeting.agents[meeting.currentSpeakerIndex]?.name || null,
      round: meeting.currentRound,
      isRoundEnd: meeting.currentSpeakerIndex === 0 && meeting.currentRound > 1,
      agentIndex: targetAgentIndex
    };
  }

  async addIntervention(meetingId, message, role = 'chairman') {
    const meeting = this.meetings.get(meetingId);
    if (!meeting) {
      throw new Error('会议不存在');
    }

    const intervention = {
      type: 'intervention',
      role,
      content: message,
      timestamp: new Date().toISOString(),
      round: meeting.currentRound
    };

    meeting.history.push(intervention);
    return intervention;
  }

  async generateConclusion(meetingId) {
    const meeting = this.meetings.get(meetingId);
    if (!meeting) {
      throw new Error('会议不存在');
    }

    if (meeting.history.length === 0) {
      throw new Error('会议历史为空，无法生成结论');
    }

    // 使用第一个Agent的LLM来生成结论
    const llm = meeting.agents[0].llm;
    
    const historyText = meeting.history
      .filter(h => h.type !== 'system')
      .map(h => `[${h.agent || h.role}]: ${h.content}`)
      .join('\n\n');

    const prompt = `
基于以下会议讨论，生成一份结构化的会议结论报告。

## 会议主题
${meeting.topic}

## 会议议程
${meeting.agenda.map((item, idx) => `${idx + 1}. ${item}`).join('\n')}

## 讨论历史
${historyText}

## 要求
请生成一份包含以下部分的结论报告：
1. **核心观点总结**：各方的核心观点
2. **主要争议点**：讨论中的分歧和争议
3. **共识点**：达成一致的内容
4. **待决策事项**：需要人工决策的问题
5. **建议方案**：基于讨论提出的建议方案（可以有多个选项）
6. **风险评估**：主要风险和缓解措施

请用中文输出，格式清晰，便于人工审阅和决策。
`;

    try {
      const response = await llm.invoke(prompt);
      const content = typeof response.content === 'string' 
        ? response.content 
        : response.content[0]?.text || JSON.stringify(response.content);

      meeting.conclusion = content.trim();
      meeting.status = 'concluded';
      meeting.concludedAt = new Date().toISOString();

      meeting.history.push({
        type: 'system',
        content: '会议结论已生成',
        timestamp: new Date().toISOString()
      });

      return meeting.conclusion;
    } catch (error) {
      console.error('Generate conclusion error:', error);
      throw new Error(`生成结论失败: ${error.message}`);
    }
  }

  getHistory(meetingId) {
    const meeting = this.meetings.get(meetingId);
    if (!meeting) {
      throw new Error('会议不存在');
    }

    return meeting.history;
  }

  async addAgent(meetingId, agentConfig) {
    const meeting = this.meetings.get(meetingId);
    if (!meeting) {
      throw new Error('会议不存在');
    }

    // 检查是否已经存在相同角色的智能体
    const existingAgent = meeting.agents.find(a => a.role === agentConfig.role);
    if (existingAgent) {
      throw new Error(`已存在角色为 ${agentConfig.role} 的智能体`);
    }

    try {
      const agent = AgentFactory.createAgent(agentConfig.role, {
        provider: agentConfig.provider || 'deepseek',
        name: agentConfig.name || null,
        customPrompt: agentConfig.customPrompt || null,
        roleName: agentConfig.roleName || null,
        roleDescription: agentConfig.roleDescription || null
      });

      meeting.agents.push(agent);

      // 添加系统消息
      meeting.history.push({
        type: 'system',
        content: `智能体 ${agent.name} 已加入会议`,
        timestamp: new Date().toISOString()
      });

      return {
        name: agent.name,
        role: agent.role
      };
    } catch (error) {
      console.error('Add agent error:', error);
      throw new Error(`添加智能体失败: ${error.message}`);
    }
  }
}

