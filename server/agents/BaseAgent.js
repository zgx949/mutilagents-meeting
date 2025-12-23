export class BaseAgent {
  constructor(llm, config = {}) {
    this.llm = llm;
    this.name = config.name || this.constructor.name;
    this.role = config.role || 'agent';
    this.customPrompt = config.customPrompt;
    this.memory = [];
  }

  getSystemPrompt() {
    if (this.customPrompt) {
      return this.customPrompt;
    }
    return this.getDefaultPrompt();
  }

  getDefaultPrompt() {
    return `你是一个专业的${this.role}角色。请根据你的角色特点进行发言。`;
  }

  async speak(context) {
    const { topic, agenda, history, currentRound } = context;
    
    const systemPrompt = this.getSystemPrompt();
    const historyText = this.formatHistory(history);
    
    const prompt = `
${systemPrompt}

## 会议主题
${topic}

## 会议议程
${agenda.map((item, idx) => `${idx + 1}. ${item}`).join('\n')}

## 会议历史
${historyText}

## 当前轮次
第 ${currentRound} 轮

请基于你的角色特点，针对当前讨论主题发表你的观点。要求：
1. 观点明确，逻辑清晰
2. 结合你的专业领域
3. 回应其他参与者的观点（如果有）
4. 发言长度控制在200字以内
`;

    try {
      const response = await this.llm.invoke(prompt);
      const content = typeof response.content === 'string' 
        ? response.content 
        : response.content[0]?.text || JSON.stringify(response.content);
      
      const message = {
        agent: this.name,
        role: this.role,
        content: content.trim(),
        timestamp: new Date().toISOString(),
        round: currentRound
      };

      this.memory.push(message);
      return message;
    } catch (error) {
      console.error(`Agent ${this.name} speak error:`, error);
      throw new Error(`Agent ${this.name} 发言失败: ${error.message}`);
    }
  }

  // 流式输出方法
  async *speakStream(context, onChunk) {
    const { topic, agenda, history, currentRound } = context;
    
    const systemPrompt = this.getSystemPrompt();
    const historyText = this.formatHistory(history);
    
    const prompt = `
${systemPrompt}

## 会议主题
${topic}

## 会议议程
${agenda.map((item, idx) => `${idx + 1}. ${item}`).join('\n')}

## 会议历史
${historyText}

## 当前轮次
第 ${currentRound} 轮

请基于你的角色特点，针对当前讨论主题发表你的观点。要求：
1. 观点明确，逻辑清晰
2. 结合你的专业领域
3. 回应其他参与者的观点（如果有）
4. 发言长度控制在200字以内
`;

    try {
      console.log(`[Agent ${this.name}] Starting stream...`);
      let fullContent = '';
      let chunkCount = 0;
      
      // 使用stream方法进行流式输出
      const stream = await this.llm.stream(prompt);
      console.log(`[Agent ${this.name}] Stream obtained, starting to iterate...`);
      
      for await (const chunk of stream) {
        try {
          chunkCount++;
          // LangChain返回的chunk可能是不同的格式
          let chunkContent = '';
          
          if (typeof chunk === 'string') {
            chunkContent = chunk;
          } else if (chunk && typeof chunk === 'object') {
            // 优先尝试获取content属性
            if (chunk.content !== undefined) {
              if (typeof chunk.content === 'string') {
                chunkContent = chunk.content;
              } else if (Array.isArray(chunk.content)) {
                // content是数组，提取所有文本
                chunkContent = chunk.content.map(c => {
                  if (typeof c === 'string') return c;
                  if (c && typeof c === 'object') {
                    // 可能是文本块对象
                    return c.text || c.content || '';
                  }
                  return '';
                }).filter(c => c).join('');
              } else if (chunk.content && typeof chunk.content === 'object') {
                // content是对象，尝试提取text属性
                chunkContent = chunk.content.text || chunk.content.content || '';
              }
            } else if (chunk.text !== undefined) {
              // 直接有text属性
              chunkContent = typeof chunk.text === 'string' ? chunk.text : '';
            } else if (chunk.lc_kwargs && chunk.lc_kwargs.content) {
              // LangChain内部结构
              const content = chunk.lc_kwargs.content;
              if (typeof content === 'string') {
                chunkContent = content;
              } else if (Array.isArray(content)) {
                chunkContent = content.map(c => typeof c === 'string' ? c : (c?.text || '')).join('');
              }
            }
            
            // 如果仍然没有内容，跳过这个chunk（不要使用toString()）
            if (!chunkContent) {
              continue;
            }
          }
          
          if (chunkContent && typeof chunkContent === 'string' && chunkContent.trim()) {
            fullContent += chunkContent;
            // 调用回调函数发送数据块（onChunk 可能是 async）
            if (onChunk) {
              const result = onChunk({
                type: 'chunk',
                content: chunkContent,
                agent: this.name,
                role: this.role
              });
              // 如果是 Promise，等待完成（但不阻塞流式输出）
              if (result instanceof Promise) {
                result.catch(err => {
                  console.error(`[Agent ${this.name}] Error in onChunk callback:`, err);
                });
              }
            }
            yield chunkContent;
          }
          
          // 每10个chunk打印一次日志
          if (chunkCount % 10 === 0) {
            console.log(`[Agent ${this.name}] Processed ${chunkCount} chunks, content length: ${fullContent.length}`);
          }
        } catch (chunkError) {
          console.error(`[Agent ${this.name}] Error processing chunk ${chunkCount}:`, chunkError);
          // 继续处理下一个chunk
        }
      }
      
      console.log(`[Agent ${this.name}] Stream completed, total chunks: ${chunkCount}, content length: ${fullContent.length}`);
      
      // 返回完整消息
      const message = {
        agent: this.name,
        role: this.role,
        content: fullContent.trim(),
        timestamp: new Date().toISOString(),
        round: currentRound
      };

      this.memory.push(message);
      
      if (onChunk) {
        const result = onChunk({
          type: 'complete',
          message: message
        });
        // 如果是 Promise，等待完成
        if (result instanceof Promise) {
          await result.catch(err => {
            console.error(`[Agent ${this.name}] Error in onChunk complete callback:`, err);
          });
        }
      }
      
      return message;
    } catch (error) {
      console.error(`Agent ${this.name} speakStream error:`, error);
      if (onChunk) {
        onChunk({
          type: 'error',
          error: error.message
        });
      }
      throw new Error(`Agent ${this.name} 发言失败: ${error.message}`);
    }
  }

  formatHistory(history) {
    if (!history || history.length === 0) {
      return '暂无历史发言';
    }
    
    return history
      .slice(-10) // 只取最近10条
      .map((msg, idx) => {
        return `[${msg.agent}(${msg.role})]: ${msg.content}`;
      })
      .join('\n\n');
  }

  clearMemory() {
    this.memory = [];
  }
}

