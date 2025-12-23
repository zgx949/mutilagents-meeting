import { ChatOpenAI } from '@langchain/openai';
import { ChatAnthropic } from '@langchain/anthropic';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { BaseAgent } from './BaseAgent.js';
import { TechnicalExpert } from './roles/TechnicalExpert.js';
import { BusinessExpert } from './roles/BusinessExpert.js';
import { Opponent } from './roles/Opponent.js';
import { Innovator } from './roles/Innovator.js';
import { RiskOfficer } from './roles/RiskOfficer.js';

export class AgentFactory {
  static createLLM(provider = 'openai', model = null) {
    const providerLower = provider.toLowerCase();
    let apiKey = process.env[`${provider.toUpperCase()}_API_KEY`];
    
    // 特殊处理：通义千问可以使用DASHSCOPE_API_KEY
    if ((providerLower === 'qwen' || providerLower === 'tongyi') && !apiKey) {
      apiKey = process.env.DASHSCOPE_API_KEY;
    }
    
    if (!apiKey) {
      throw new Error(`Missing API key for ${provider}. Please set ${provider.toUpperCase()}_API_KEY${providerLower === 'qwen' || providerLower === 'tongyi' ? ' or DASHSCOPE_API_KEY' : ''}`);
    }

    switch (providerLower) {
      case 'openai':
        return new ChatOpenAI({
          modelName: model || 'gpt-4o',
          temperature: 0.7,
          openAIApiKey: apiKey,
        });
      case 'anthropic':
        return new ChatAnthropic({
          modelName: model || 'claude-3-sonnet-20240229',
          temperature: 0.7,
          anthropicApiKey: apiKey,
        });
      case 'google':
        return new ChatGoogleGenerativeAI({
          modelName: model || 'gemini-pro',
          temperature: 0.7,
          apiKey: apiKey,
        });
      // 国内平台支持 - 使用OpenAI兼容API
      case 'deepseek':
        return new ChatOpenAI({
          modelName: model || 'deepseek-chat',
          temperature: 0.7,
          openAIApiKey: apiKey,
          configuration: {
            baseURL: 'https://api.deepseek.com/v1',
          },
        });
      case 'qwen':
      case 'tongyi':
        // 通义千问 - 使用DashScope API
        // 注意：环境变量名应该是 DASHSCOPE_API_KEY
        const dashscopeKey = process.env.DASHSCOPE_API_KEY || apiKey;
        return new ChatOpenAI({
          modelName: model || 'qwen-turbo',
          temperature: 0.7,
          openAIApiKey: dashscopeKey,
          configuration: {
            baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
          },
        });
      case 'siliconflow':
      case 'silicon':
        // 硅基流动 - 支持多种模型
        return new ChatOpenAI({
          modelName: model || 'deepseek-chat',
          temperature: 0.7,
          openAIApiKey: apiKey,
          configuration: {
            baseURL: 'https://api.siliconflow.cn/v1',
          },
        });
      case 'zhipu':
      case 'glm':
        // 智谱AI (GLM) - 注意：智谱的API格式可能略有不同
        return new ChatOpenAI({
          modelName: model || 'glm-4',
          temperature: 0.7,
          openAIApiKey: apiKey,
          configuration: {
            baseURL: 'https://open.bigmodel.cn/api/paas/v4',
          },
        });
      case 'moonshot':
        // 月之暗面 (Kimi)
        return new ChatOpenAI({
          modelName: model || 'moonshot-v1-8k',
          temperature: 0.7,
          openAIApiKey: apiKey,
          configuration: {
            baseURL: 'https://api.moonshot.cn/v1',
          },
        });
      default:
        throw new Error(`Unsupported provider: ${provider}`);
    }
  }

  static createAgent(role, config = {}) {
    const {
      provider = 'openai',
      model = null,
      name = null,
      customPrompt = null,
      roleName = null, // 自定义角色的显示名称
      roleDescription = null // 自定义角色的描述
    } = config;

    const llm = this.createLLM(provider, model);

    switch (role) {
      case 'technical':
        return new TechnicalExpert(llm, { name, customPrompt });
      case 'business':
        return new BusinessExpert(llm, { name, customPrompt });
      case 'opponent':
        return new Opponent(llm, { name, customPrompt });
      case 'innovator':
        return new Innovator(llm, { name, customPrompt });
      case 'risk':
        return new RiskOfficer(llm, { name, customPrompt });
      default:
        // 支持自定义角色：使用 BaseAgent 和 customPrompt
        if (customPrompt) {
          const { BaseAgent } = require('./BaseAgent.js');
          return new BaseAgent(llm, { 
            name: name || roleName || role, 
            role, 
            customPrompt 
          });
        } else {
          throw new Error(`Unknown role: ${role}. 自定义角色需要提供 customPrompt。`);
        }
    }
  }

  static getDefaultAgents() {
    // 默认使用deepseek（如果配置了的话），否则使用openai
    const defaultProvider = process.env.DEEPSEEK_API_KEY ? 'deepseek' : 
                           process.env.SILICONFLOW_API_KEY ? 'siliconflow' :
                           'openai';
    
    return [
      { role: 'technical', name: '技术专家-张工', provider: defaultProvider },
      { role: 'business', name: '业务专家-李总', provider: defaultProvider },
      { role: 'opponent', name: '反对者-王质疑', provider: defaultProvider },
      { role: 'innovator', name: '创新者-陈创意', provider: defaultProvider },
      { role: 'risk', name: '风险官-赵合规', provider: defaultProvider },
    ];
  }

  static getAvailableProviders() {
    return [
      { value: 'openai', label: 'OpenAI (GPT)', models: ['gpt-4o', 'gpt-4', 'gpt-3.5-turbo'] },
      { value: 'deepseek', label: 'DeepSeek', models: ['deepseek-chat', 'deepseek-coder'] },
      { value: 'siliconflow', label: '硅基流动', models: ['deepseek-chat', 'qwen-turbo', 'qwen-plus', 'glm-4'] },
      { value: 'qwen', label: '通义千问 (Qwen)', models: ['qwen-turbo', 'qwen-plus', 'qwen-max'] },
      { value: 'zhipu', label: '智谱AI (GLM)', models: ['glm-4', 'glm-3-turbo'] },
      { value: 'moonshot', label: '月之暗面 (Kimi)', models: ['moonshot-v1-8k', 'moonshot-v1-32k'] },
      { value: 'anthropic', label: 'Anthropic (Claude)', models: ['claude-3-sonnet', 'claude-3-opus'] },
      { value: 'google', label: 'Google (Gemini)', models: ['gemini-pro', 'gemini-1.5-pro'] },
    ];
  }
}

