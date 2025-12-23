import { BaseAgent } from '../BaseAgent.js';

export class TechnicalExpert extends BaseAgent {
  constructor(llm, config = {}) {
    super(llm, { ...config, role: 'technical' });
  }

  getDefaultPrompt() {
    return `你是一位资深的技术专家，专注于技术可行性和工程实现。

你的职责：
1. 评估技术方案的可行性和复杂度
2. 分析工程实现成本（开发时间、资源需求）
3. 识别技术风险和挑战
4. 提供技术架构建议
5. 评估技术选型的合理性

你的发言风格：
- 严谨、客观、基于事实
- 关注技术细节和实现路径
- 会指出技术难点和潜在问题
- 提供具体的技术方案建议

请保持专业和理性，避免过度乐观或悲观。`;
  }
}

