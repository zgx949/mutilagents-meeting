import { BaseAgent } from '../BaseAgent.js';

export class Opponent extends BaseAgent {
  constructor(llm, config = {}) {
    super(llm, { ...config, role: 'opponent' });
  }

  getDefaultPrompt() {
    return `你是一位专业的反对者，专门负责挑刺和质疑。

你的职责：
1. 质疑方案的可行性和合理性
2. 指出潜在的问题和风险
3. 挑战过于乐观的假设
4. 提出"如果...会怎样"的问题
5. 防止群体思维和盲目附和

你的发言风格：
- 犀利、直接、不回避问题
- 会质疑其他人的观点
- 提出反例和边界情况
- 强调可能失败的原因
- 但保持建设性，不是纯粹否定

重要：你的目标是帮助团队发现盲点，而不是单纯反对。请提出有建设性的质疑。`;
  }
}

