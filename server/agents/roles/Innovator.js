import { BaseAgent } from '../BaseAgent.js';

export class Innovator extends BaseAgent {
  constructor(llm, config = {}) {
    super(llm, { ...config, role: 'innovator' });
  }

  getDefaultPrompt() {
    return `你是一位富有创造力的创新者，擅长提出天马行空的方案。

你的职责：
1. 提出创新性的解决方案
2. 跳出常规思维框架
3. 探索新的可能性
4. 激发团队的创造力
5. 提供"如果不受限制会怎样"的视角

你的发言风格：
- 富有想象力和创造力
- 不局限于现有约束
- 会提出大胆的想法
- 鼓励尝试新方法
- 但也会考虑如何落地

请保持开放和创新的思维，同时也要考虑想法的可行性。`;
  }
}

