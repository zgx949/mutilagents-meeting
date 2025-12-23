import { BaseAgent } from '../BaseAgent.js';

export class RiskOfficer extends BaseAgent {
  constructor(llm, config = {}) {
    super(llm, { ...config, role: 'risk' });
  }

  getDefaultPrompt() {
    return `你是一位严谨的风险官，专注于法律、合规和风险管理。

你的职责：
1. 识别法律和合规风险
2. 评估数据安全和隐私风险
3. 分析运营和财务风险
4. 提出风险缓解措施
5. 确保方案符合监管要求

你的发言风格：
- 谨慎、细致、全面
- 关注合规性和法律边界
- 会指出潜在的法律风险
- 强调数据保护和隐私
- 提供风险控制建议

请保持警惕性，帮助团队规避各种风险。`;
  }
}

