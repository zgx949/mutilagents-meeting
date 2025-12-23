# 多智能体LLM会议系统

一个基于 LangChain 的多智能体会议系统，支持多个 LLM Agent 进行有序讨论，最终生成会议结论。

## 功能特性

### 核心能力

1. **角色分工（Role-based Agents）**
   - 技术专家：评估技术可行性和工程成本
   - 业务专家：分析用户价值和市场机会
   - 反对者：专门挑刺，防止群体思维
   - 创新者：提出天马行空的方案
   - 风险官：识别法律、合规和风险问题

2. **发言秩序控制（Turn-taking）**
   - 有序的轮次发言机制
   - 支持人工干预和主席控制

3. **会议状态管理（Agenda / Memory）**
   - 会议议程管理
   - 完整的发言历史记录
   - 会议状态跟踪

4. **结论收敛（Decision Making）**
   - 自动生成结构化会议结论
   - 包含核心观点、争议点、共识、待决策事项等

## 技术栈

- **前端**: Vue 3 + Vite
- **后端**: Express.js
- **LLM框架**: LangChain
- **支持的模型**: 
  - 国内平台：DeepSeek、通义千问(Qwen)、硅基流动、智谱AI(GLM)、月之暗面(Kimi)
  - 国外平台：OpenAI GPT、Anthropic Claude、Google Gemini

## 快速开始

### 1. 安装依赖

```bash
npm install
# 或
yarn install
```

### 2. 配置环境变量

创建 `.env` 文件（参考 `.env.example`）：

```env
# 国内平台推荐（性价比高）
DEEPSEEK_API_KEY=your_deepseek_api_key_here
# 或
SILICONFLOW_API_KEY=your_siliconflow_api_key_here

# 其他国内平台（可选）
QWEN_API_KEY=your_qwen_api_key_here
ZHIPU_API_KEY=your_zhipu_api_key_here
MOONSHOT_API_KEY=your_moonshot_api_key_here

# 国外平台（可选）
OPENAI_API_KEY=your_openai_api_key_here
ANTHROPIC_API_KEY=your_anthropic_api_key_here
GOOGLE_API_KEY=your_google_api_key_here

# 服务器端口
PORT=3001
```

### 获取 API Key

#### 国内平台（推荐）

1. **DeepSeek** (推荐，性价比高)
   - 访问：https://platform.deepseek.com
   - 注册并获取 API Key
   - 模型：`deepseek-chat`, `deepseek-coder`

2. **硅基流动** (推荐，集成多种模型)
   - 访问：https://siliconflow.cn
   - 注册并获取 API Key
   - 支持模型：DeepSeek、Qwen、GLM等

3. **通义千问 (Qwen)**
   - 访问：https://dashscope.aliyun.com
   - 注册并获取 API Key
   - 模型：`qwen-turbo`, `qwen-plus`, `qwen-max`

4. **智谱AI (GLM)**
   - 访问：https://open.bigmodel.cn
   - 注册并获取 API Key
   - 模型：`glm-4`, `glm-3-turbo`

5. **月之暗面 (Kimi)**
   - 访问：https://platform.moonshot.cn
   - 注册并获取 API Key
   - 模型：`moonshot-v1-8k`, `moonshot-v1-32k`

### 3. 启动服务

#### 方式一：分别启动前后端

```bash
# 终端1：启动后端
npm run dev:server

# 终端2：启动前端
npm run dev
```

#### 方式二：同时启动（需要安装 concurrently）

```bash
npm run dev:all
```

### 4. 访问应用

打开浏览器访问：http://localhost:5173

## 使用指南

### 创建会议

1. 填写会议主题（例如："设计一个新的在线教育平台"）
2. 设置会议议程（每行一项）
3. 选择参会的 Agent（默认全选）
4. **为每个Agent选择平台**（可以为不同Agent选择不同平台，推荐使用DeepSeek或硅基流动）
5. 点击"创建会议"

### 进行会议

1. 点击"开始会议"按钮
2. 点击"下一轮发言"让 Agent 依次发言
3. 可以随时通过"人工干预"功能作为主席介入讨论
4. 当讨论充分后，点击"生成结论"生成会议报告

### 会议结论

结论报告包含：
- 核心观点总结
- 主要争议点
- 共识点
- 待决策事项
- 建议方案
- 风险评估

## 项目结构

```
mutilagents-meeting/
├── server/                 # 后端代码
│   ├── index.js           # Express 服务器入口
│   ├── routes/            # API 路由
│   │   └── meeting.js     # 会议相关路由
│   ├── agents/            # Agent 系统
│   │   ├── AgentFactory.js    # Agent 工厂
│   │   ├── BaseAgent.js       # Agent 基类
│   │   └── roles/             # 各种角色
│   │       ├── TechnicalExpert.js
│   │       ├── BusinessExpert.js
│   │       ├── Opponent.js
│   │       ├── Innovator.js
│   │       └── RiskOfficer.js
│   └── meeting/           # 会议管理
│       └── MeetingManager.js  # 会议管理器
├── src/                   # 前端代码
│   ├── App.vue           # 主应用组件
│   └── ...
└── package.json
```

## API 接口

### POST `/api/meeting/create`
创建新会议

**请求体**:
```json
{
  "topic": "会议主题",
  "agenda": ["议程1", "议程2"],
  "agents": [
    { "role": "technical", "provider": "deepseek" },
    { "role": "business", "provider": "siliconflow" }
  ]
}
```

**支持的provider**: `deepseek`, `siliconflow`, `qwen`, `zhipu`, `moonshot`, `openai`, `anthropic`, `google`

### GET `/api/meeting/:meetingId/status`
获取会议状态

### POST `/api/meeting/:meetingId/start`
开始会议

### POST `/api/meeting/:meetingId/speak`
执行一轮发言

### POST `/api/meeting/:meetingId/intervene`
添加人工干预

**请求体**:
```json
{
  "message": "干预内容",
  "role": "chairman"
}
```

### POST `/api/meeting/:meetingId/conclude`
生成会议结论

### GET `/api/meeting/:meetingId/history`
获取会议历史

## 自定义 Agent

你可以通过修改 `AgentFactory.js` 或创建新的角色类来自定义 Agent：

1. 在 `server/agents/roles/` 下创建新的角色类
2. 继承 `BaseAgent` 类
3. 实现 `getDefaultPrompt()` 方法
4. 在 `AgentFactory.js` 中注册新角色

## 注意事项

1. **API 费用**: 每次发言和生成结论都会调用 LLM API，请注意 API 使用成本
   - 国内平台推荐：DeepSeek和硅基流动性价比高，适合大量使用
2. **API Key 安全**: 不要将 `.env` 文件提交到版本控制系统
3. **模型选择**: 
   - 默认优先使用 DeepSeek（如果配置了API Key）
   - 可以为每个Agent选择不同的平台
   - 国内平台通常比国外平台更便宜且访问速度更快
4. **反对者 Agent**: 建议始终包含"反对者"角色，以避免会议变成互相附和
5. **平台兼容性**: 所有国内平台都使用OpenAI兼容的API格式，可以无缝切换

## 开发计划

- [ ] 支持 LangGraph 实现更复杂的 Agent 协作流程
- [ ] 添加会议录音和回放功能
- [ ] 支持多主席模式
- [ ] 添加 Agent 投票机制
- [ ] 支持自定义 Agent Prompt
- [ ] 添加会议模板功能

## 许可证

MIT
