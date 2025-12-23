<template>
  <div class="ai-council-app">
    <!-- 侧边栏切换按钮 -->
    <button 
      v-if="currentMeeting"
      class="sidebar-toggle"
      @click="sidebarCollapsed = !sidebarCollapsed"
      :class="{ 'collapsed': sidebarCollapsed }"
    >
      <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
        <path v-if="sidebarCollapsed" d="M6 4l8 6-8 6V4z"/>
        <path v-else d="M14 4l-8 6 8 6V4z"/>
      </svg>
    </button>
    
    <!-- 左侧边栏 -->
    <aside class="sidebar" v-if="currentMeeting" :class="{ 'collapsed': sidebarCollapsed }">
      <!-- Logo和标题 -->
      <div class="sidebar-header">
        <div class="logo">
          <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
            <circle cx="16" cy="12" r="6" fill="#3b82f6"/>
            <circle cx="10" cy="20" r="4" fill="#60a5fa"/>
            <circle cx="22" cy="20" r="4" fill="#60a5fa"/>
          </svg>
        </div>
        <h1 class="app-title">AI 会议</h1>
        <p class="app-tagline">智能体协作讨论平台</p>
      </div>

      <!-- 会议主题 -->
      <div class="sidebar-section">
        <h3 class="section-title">会议主题</h3>
        <div class="topic-display">
          <div class="topic-text">{{ currentMeeting.topic || '未设置主题' }}</div>
          <div class="topic-status" v-if="meetingStatus.status === 'running'">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
              <path d="M6 0L7.5 4.5L12 6L7.5 7.5L6 12L4.5 7.5L0 6L4.5 4.5L6 0Z"/>
            </svg>
            会议进行中，主题已锁定
          </div>
        </div>
      </div>

      <!-- 会议记录器 -->
      <div class="sidebar-section">
        <h3 class="section-title">会议记录</h3>
        <div class="recorder-section">
          <button 
            @click="generateConclusion" 
            class="btn-summarize"
            :disabled="loading || meetingStatus.status !== 'running'"
          >
            生成总结
          </button>
          <div class="recorder-status">
            {{ conclusion ? '已有会议纪要' : '尚未生成会议纪要' }}
          </div>
          <div v-if="conclusion" class="conclusion-display">
            <div class="conclusion-title">会议纪要：</div>
            <div class="conclusion-content" v-html="renderMarkdown(conclusion)"></div>
          </div>
        </div>
      </div>

      <!-- 参与者 -->
      <div class="sidebar-section">
        <h3 class="section-title">参与者</h3>
        <div class="participants-list">
          <div 
            v-for="(agent, index) in meetingStatus.agents" 
            :key="agent.name"
            class="participant-item"
            :class="{ active: speakingAgentIndex === index }"
          >
            <div class="participant-avatar">{{ getAgentInitials(agent.name) }}</div>
            <div class="participant-info">
              <div class="participant-name">{{ agent.name }}</div>
              <div class="participant-role">{{ getRoleDescription(agent.role) }}</div>
            </div>
            <div class="participant-tag" :class="agent.role">
              {{ getRoleTag(agent.role) }}
            </div>
          </div>
        </div>
        <button class="btn-add" @click="showAddParticipant = true">
          + 添加
        </button>
        <button class="btn-clear" @click="clearTranscript">
          清空记录
        </button>
      </div>
    </aside>

    <!-- 主内容区 -->
    <main class="main-content" v-if="currentMeeting" :class="{ 'sidebar-collapsed': sidebarCollapsed }">
      <!-- 顶部栏 -->
      <div class="main-header">
        <h2 class="meeting-topic-header">{{ currentMeeting.topic }}</h2>
        <div class="header-info">
          <span class="message-count">消息数: {{ history.length }}</span>
          <span class="meeting-status" :class="meetingStatus.status">
            {{ getStatusText(meetingStatus.status) }}
          </span>
        </div>
      </div>

      <!-- 聊天消息区域 -->
      <div class="chat-container" ref="chatContainer">
        <div 
          v-for="(item, index) in history" 
          :key="`history-${index}-${item.timestamp}`"
          class="message-item"
          :class="[item.type, { 'message-user': item.role === 'chairman' || item.type === 'intervention' }]"
        >
          <div v-if="item.role !== 'chairman' && item.type !== 'intervention'" class="message-avatar">
            {{ getMessageInitials(item) }}
          </div>
          <div class="message-content" :class="{ 'message-content-user': item.role === 'chairman' || item.type === 'intervention' }">
            <div class="message-header">
              <span class="message-author">{{ item.agent || item.role || '系统' }}</span>
              <span class="message-time">{{ formatTime(item.timestamp) }}</span>
            </div>
            <div 
              class="message-text" 
              v-html="renderMarkdown(item.content)"
            ></div>
          </div>
          <!-- 用户消息：头像在右边 -->
          <div v-if="item.role === 'chairman' || item.type === 'intervention'" class="message-avatar message-avatar-user">
            {{ getMessageInitials(item) }}
          </div>
        </div>

        <!-- 当前正在流式输出的消息 -->
        <div 
          v-if="currentStreamingMessage" 
          class="message-item streaming"
        >
          <div class="message-avatar">{{ getMessageInitials(currentStreamingMessage) }}</div>
          <div class="message-content">
            <div class="message-header">
              <span class="message-author">{{ currentStreamingMessage.agent }}</span>
              <span class="message-time">{{ formatTime(currentStreamingMessage.timestamp) }}</span>
            </div>
            <div class="message-text streaming-text">
              <span v-html="renderMarkdown(currentStreamingMessage.content)"></span>
              <span class="cursor-blink">|</span>
            </div>
          </div>
        </div>

        <div v-if="history.length === 0 && !currentStreamingMessage" class="empty-chat">
          <p>会议即将开始，智能体正在准备发言...</p>
        </div>
      </div>

      <!-- 输入区域 -->
      <div class="input-section">
        <div class="input-wrapper" ref="inputWrapper">
          <input 
            ref="chatInput"
            v-model="interventionText" 
            @keyup="handleInputKeyup"
            @keydown="handleInputKeydown"
            @input="handleInputChange"
            type="text" 
            placeholder="输入消息，使用 @ 提及智能体..."
            class="chat-input"
            :disabled="meetingStatus.status !== 'running'"
          />
          <button 
            @click="addIntervention" 
            class="btn-mic"
            :disabled="!interventionText.trim() || loading || meetingStatus.status !== 'running'"
            title="发送消息"
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
              <path d="M10 2C8.9 2 8 2.9 8 4V10C8 11.1 8.9 12 10 12S12 11.1 12 10V4C12 2.9 11.1 2 10 2ZM16 9V10C16 13.3 13.3 16 10 16S4 13.3 4 10V9H2V10C2 14.4 5.6 18 10 18S18 14.4 18 10V9H16Z"/>
            </svg>
          </button>
        </div>

        <!-- @ 提及列表 -->
        <div 
          v-if="showMentionList && filteredMentionAgents.length > 0" 
          class="mention-list"
          :style="{ top: mentionListPosition.top + 'px', left: mentionListPosition.left + 'px' }"
        >
          <div 
            v-for="(agent, index) in filteredMentionAgents" 
            :key="agent.name"
            class="mention-item"
            :class="{ active: mentionListIndex === index }"
            @click="selectMentionAgent(agent)"
            @mouseenter="mentionListIndex = index"
          >
            <div class="mention-avatar">{{ getAgentInitials(agent.name) }}</div>
            <div class="mention-info">
              <div class="mention-name">{{ agent.name }}</div>
              <div class="mention-role">{{ getRoleDescription(agent.role) }}</div>
            </div>
          </div>
        </div>
        
        <!-- 智能体快速发言按钮 -->
        <div v-if="meetingStatus.agents && meetingStatus.agents.length > 0" class="agents-quick-actions">
          <div class="agents-quick-title">快速发言：</div>
          <div class="agents-quick-list">
            <button
              v-for="(agent, index) in meetingStatus.agents" 
              :key="agent.name"
              class="agent-quick-btn"
              :class="{ 
                active: speakingAgentIndex === index,
                disabled: loading && speakingAgentIndex !== index
              }"
              @click="speakByAgent(index)"
              :disabled="loading || meetingStatus.status !== 'running'"
            >
              <div class="agent-quick-avatar">{{ getAgentInitials(agent.name) }}</div>
              <span class="agent-quick-name">{{ agent.name }}</span>
            </button>
                </div>
              </div>
              </div>
    </main>

    <!-- 创建自定义角色对话框 -->
    <div v-if="showCreateCustomRole" class="modal-overlay" @click="showCreateCustomRole = false">
      <div class="modal-content" @click.stop>
        <div class="modal-header">
          <h3>创建自定义角色</h3>
          <button class="modal-close" @click="showCreateCustomRole = false">×</button>
        </div>
        <div class="modal-body">
          <div class="form-group">
            <label>角色标识（英文，用于内部标识）</label>
            <input 
              v-model="customRoleForm.role" 
              type="text" 
              placeholder="例如：designer, analyst"
              class="form-input"
            />
          </div>
          <div class="form-group">
            <label>角色名称（中文显示名称）</label>
            <input 
              v-model="customRoleForm.name" 
              type="text" 
              placeholder="例如：设计师、分析师"
              class="form-input"
            />
          </div>
          <div class="form-group">
            <label>角色描述</label>
            <input 
              v-model="customRoleForm.description" 
              type="text" 
              placeholder="简短描述这个角色的职责"
              class="form-input"
            />
          </div>
          <div class="form-group">
            <label>角色提示词（必填）</label>
            <textarea 
              v-model="customRoleForm.prompt" 
              rows="6"
              placeholder="描述这个角色的特点、职责、发言风格等..."
              class="form-input"
            ></textarea>
            <small class="form-hint">提示词将决定智能体的行为和发言风格</small>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn-cancel" @click="showCreateCustomRole = false">取消</button>
          <button 
            class="btn-confirm" 
            @click="createCustomRole"
            :disabled="!customRoleForm.role || !customRoleForm.name || !customRoleForm.prompt"
          >
            创建
          </button>
        </div>
      </div>
    </div>

    <!-- 添加智能体对话框 -->
    <div v-if="showAddParticipant" class="modal-overlay" @click="showAddParticipant = false">
      <div class="modal-content" @click.stop>
        <div class="modal-header">
          <h3>添加智能体</h3>
          <button class="modal-close" @click="showAddParticipant = false">×</button>
        </div>
        <div class="modal-body">
          <div class="form-group">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
              <label>智能体角色</label>
              <button 
                type="button"
                class="btn-create-role"
                @click="showCreateCustomRole = true"
              >
                + 创建自定义角色
              </button>
            </div>
            <select v-model="newAgentForm.role" class="form-select">
              <option value="">请选择角色</option>
              <optgroup label="预设角色">
                <option 
                  v-for="role in availableRoles.filter(r => !r.isCustom)" 
                  :key="role.role"
                  :value="role.role"
                  :disabled="isRoleAlreadyAdded(role.role)"
                >
                  {{ role.name }} - {{ role.description }}
                  <span v-if="isRoleAlreadyAdded(role.role)"> (已添加)</span>
                </option>
              </optgroup>
              <optgroup v-if="availableRoles.filter(r => r.isCustom).length > 0" label="自定义角色">
                <option 
                  v-for="role in availableRoles.filter(r => r.isCustom)" 
                  :key="role.role"
                  :value="role.role"
                  :disabled="isRoleAlreadyAdded(role.role)"
                >
                  {{ role.name }} - {{ role.description }}
                  <span v-if="isRoleAlreadyAdded(role.role)"> (已添加)</span>
                </option>
              </optgroup>
            </select>
          </div>
          <div class="form-group">
            <label>智能体名称（可选）</label>
            <input 
              v-model="newAgentForm.name" 
              type="text" 
              placeholder="留空将使用默认名称"
              class="form-input"
            />
          </div>
          <div class="form-group">
            <label>AI 平台</label>
            <select v-model="newAgentForm.provider" class="form-select">
              <option 
                v-for="provider in availableProviders" 
                :key="provider.value"
                :value="provider.value"
              >
                {{ provider.label }}
              </option>
            </select>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn-cancel" @click="showAddParticipant = false">取消</button>
          <button 
            class="btn-confirm" 
            @click="addAgentToMeeting"
            :disabled="!newAgentForm.role || loading"
          >
            {{ loading ? '添加中...' : '添加' }}
            </button>
          </div>
        </div>
      </div>

    <!-- 创建会议界面 -->
    <div class="create-meeting-view" v-if="!currentMeeting">
      <div class="create-container">
        <div class="create-header">
          <h1>AI 会议</h1>
          <p>创建新会议</p>
        </div>
        
        <!-- 会议模板选择（在创建界面也显示） -->
        <div class="template-section">
          <h3 class="section-title">选择会议模板</h3>
          <div class="template-list">
            <div 
              v-for="template in meetingTemplates" 
              :key="template.id"
              class="template-item"
              @click="applyTemplate(template)"
            >
              <span class="template-icon">{{ template.icon }}</span>
              <div class="template-info">
                <div class="template-name">{{ template.name }}</div>
                <div class="template-desc">{{ template.description }}</div>
              </div>
            </div>
          </div>
        </div>
        
        <form @submit.prevent="createMeeting" class="create-form">
          <div class="form-group">
            <label>会议主题</label>
            <input 
              v-model="meetingForm.topic" 
              type="text" 
              placeholder="例如：如何将团队效率提升 20%？"
              required
            />
          </div>
          
          <div class="form-group">
            <label>会议议程（每行一个）</label>
            <textarea 
              v-model="meetingForm.agendaText" 
              rows="4"
              placeholder="1. 讨论当前挑战&#10;2. 头脑风暴解决方案&#10;3. 评估选项"
            ></textarea>
          </div>

          <div class="form-group">
            <label>参与者</label>
            <div class="agents-selection">
              <div 
                v-for="agent in availableAgents" 
                :key="agent.role" 
                class="agent-config-item"
              >
                <label class="agent-checkbox">
                  <input 
                    type="checkbox" 
                    :value="agent.role"
                    v-model="meetingForm.selectedAgents"
                    :checked="true"
                  />
                  <span class="agent-badge" :class="agent.role">
                    {{ agent.name }}
                  </span>
                </label>
                <select 
                  v-if="meetingForm.selectedAgents.includes(agent.role)"
                  v-model="meetingForm.agentProviders[agent.role]"
                  class="provider-select"
                >
                  <option 
                    v-for="provider in availableProviders" 
                    :key="provider.value"
                    :value="provider.value"
                  >
                    {{ provider.label }}
                  </option>
                </select>
              </div>
            </div>
          </div>

          <button type="submit" class="btn-create" :disabled="loading">
            {{ loading ? '创建中...' : '创建会议' }}
          </button>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, onUnmounted, nextTick, watch, computed } from 'vue'
import { marked } from 'marked'

const API_BASE = '/api/meeting'

const loading = ref(false)
const currentMeeting = ref(null)
const meetingStatus = ref({})
const history = ref([])
const sidebarCollapsed = ref(false)
const conclusion = ref('')
const currentSpeaker = ref('')
const generatingConclusion = ref(false)
const speechSynthesis = ref(null)
const currentUtterance = ref(null)
const speechQueue = ref([])
const isSpeaking = ref(false)
const accumulatedText = ref('') // 用于累积流式文本进行语音播报
const interventionText = ref('')
const speakingAgentIndex = ref(-1)
const currentStreamingMessage = ref(null)
const eventSource = ref(null)
const ws = ref(null)
let wsConnectionPromise = null // WebSocket 连接 Promise，避免重复连接
const showAddParticipant = ref(false)
const showCreateCustomRole = ref(false)
const chatContainer = ref(null)
const availableRoles = ref([])
const customRoles = ref([]) // 自定义角色列表
const newAgentForm = reactive({
  role: '',
  name: '',
  provider: 'deepseek',
  customPrompt: '',
  roleName: '',
  roleDescription: ''
})
const customRoleForm = reactive({
  role: '', // 角色标识（英文，用于内部标识）
  name: '', // 角色显示名称（中文）
  description: '', // 角色描述
  prompt: '' // 角色提示词
})

// @ 功能相关
const showMentionList = ref(false)
const mentionListPosition = ref({ top: 0, left: 0 })
const mentionListIndex = ref(0)
const mentionSearchText = ref('')
const mentionStartPos = ref(-1) // @ 符号在输入框中的位置

const meetingForm = reactive({
  topic: '',
  agendaText: '',
  selectedAgents: ['technical', 'business', 'opponent', 'innovator', 'risk'],
  agentProviders: {
    technical: 'deepseek',
    business: 'deepseek',
    opponent: 'deepseek',
    innovator: 'deepseek',
    risk: 'deepseek'
  }
})

const availableAgents = [
  { role: 'technical', name: '技术专家' },
  { role: 'business', name: '业务专家' },
  { role: 'opponent', name: '反对者' },
  { role: 'innovator', name: '创新者' },
  { role: 'risk', name: '风险官' }
]

const availableProviders = ref([
  { value: 'deepseek', label: 'DeepSeek (推荐)' },
  { value: 'siliconflow', label: '硅基流动 (推荐)' },
  { value: 'qwen', label: '通义千问' },
  { value: 'zhipu', label: '智谱AI' },
  { value: 'moonshot', label: '月之暗面' },
  { value: 'openai', label: 'OpenAI' },
  { value: 'anthropic', label: 'Claude' },
  { value: 'google', label: 'Google' },
])

const meetingTemplates = [
  {
    id: 'startup',
    name: '创业团队站会',
    icon: '🚀',
    description: '快速同步技术团队进展',
    agents: [
      { role: 'technical', provider: 'deepseek' },
      { role: 'business', provider: 'deepseek' }
    ],
    topic: '今日站会：昨天完成了什么？今天计划做什么？遇到什么阻碍？',
    agenda: [
      '回顾昨日工作进展',
      '讨论今日工作计划',
      '识别潜在风险和阻碍'
    ]
  },
  {
    id: 'crisis',
    name: '危机应对会议',
    icon: '🚨',
    description: '高压下的关键决策',
    agents: [
      { role: 'technical', provider: 'deepseek' },
      { role: 'business', provider: 'deepseek' },
      { role: 'opponent', provider: 'deepseek' },
      { role: 'risk', provider: 'deepseek' }
    ],
    topic: '危机管理：如何应对当前紧急情况？',
    agenda: [
      '分析危机现状和影响',
      '评估应对方案',
      '识别风险和缓解措施',
      '制定行动计划'
    ]
  },
  {
    id: 'philosophy',
    name: '哲学思辨会',
    icon: '🦉',
    description: '深度抽象推理和辩论',
    agents: [
      { role: 'opponent', provider: 'deepseek' },
      { role: 'innovator', provider: 'deepseek' }
    ],
    topic: '哲学讨论：智能的本质是什么？',
    agenda: [
      '定义核心概念',
      '探讨不同观点',
      '分析逻辑关系',
      '总结思考'
    ]
  },
  {
    id: 'product',
    name: '产品决策会',
    icon: '💡',
    description: '产品功能设计和决策',
    agents: [
      { role: 'business', provider: 'deepseek' },
      { role: 'technical', provider: 'deepseek' },
      { role: 'innovator', provider: 'deepseek' },
      { role: 'risk', provider: 'deepseek' }
    ],
    topic: '产品功能设计：如何设计一个用户友好的新功能？',
    agenda: [
      '分析用户需求',
      '讨论功能设计方案',
      '评估技术可行性',
      '识别风险和优化点'
    ]
  },
  {
    id: 'full',
    name: '全员讨论会',
    icon: '👥',
    description: '所有角色参与的全面讨论',
    agents: [
      { role: 'technical', provider: 'deepseek' },
      { role: 'business', provider: 'deepseek' },
      { role: 'opponent', provider: 'deepseek' },
      { role: 'innovator', provider: 'deepseek' },
      { role: 'risk', provider: 'deepseek' }
    ],
    topic: '综合讨论：如何平衡创新与风险？',
    agenda: [
      '提出创新方案',
      '评估技术可行性',
      '分析商业价值',
      '识别风险和挑战',
      '制定综合方案'
    ]
  }
]

const createMeeting = async () => {
  loading.value = true
  try {
    const agenda = meetingForm.agendaText
      .split('\n')
      .filter(line => line.trim())
      .map(line => line.trim())

    const agents = meetingForm.selectedAgents.map(role => ({
      role,
      provider: meetingForm.agentProviders[role] || 'deepseek'
    }))

    const response = await fetch(`${API_BASE}/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topic: meetingForm.topic,
        agenda,
        agents
      })
    })

    const data = await response.json()
    if (data.success) {
      currentMeeting.value = data.meeting
      await loadMeetingStatus()
      // 自动开始会议
      await startMeeting()
    } else {
      alert('创建会议失败: ' + data.error)
    }
  } catch (error) {
    console.error('Create meeting error:', error)
    alert('创建会议失败: ' + error.message)
  } finally {
    loading.value = false
  }
}

const applyTemplate = (template) => {
  if (!currentMeeting.value) {
    meetingForm.topic = template.topic || ''
    meetingForm.agendaText = (template.agenda || []).join('\n')
    meetingForm.selectedAgents = template.agents.map(a => a.role || a)
    // 设置每个智能体的provider
    template.agents.forEach(agent => {
      const role = agent.role || agent
      const provider = agent.provider || 'deepseek'
      meetingForm.agentProviders[role] = provider
    })
  } else {
    // 如果会议已创建，提示用户
    alert('会议已创建，无法应用模板。请先结束当前会议。')
  }
}

const loadMeetingStatus = async () => {
  if (!currentMeeting.value) return
  
  try {
    const response = await fetch(`${API_BASE}/${currentMeeting.value.id}/status`)
    const data = await response.json()
    if (data.success) {
      meetingStatus.value = data.status
      if (data.status.conclusion) {
        conclusion.value = data.status.conclusion
      }
    }
  } catch (error) {
    console.error('Load status error:', error)
  }
}

const startMeeting = async () => {
  loading.value = true
  try {
    console.log('[Frontend] Starting meeting...')
    const response = await fetch(`${API_BASE}/${currentMeeting.value.id}/start`, {
      method: 'POST'
    })
    const data = await response.json()
    if (data.success) {
      await loadMeetingStatus()
      await loadHistory()
      console.log('[Frontend] Meeting started, auto-triggering first turn...')
      setTimeout(() => {
        nextTurn().catch(err => {
          console.error('[Frontend] Error in auto nextTurn:', err)
        })
      }, 500)
    } else {
      alert('启动会议失败: ' + data.error)
      loading.value = false
    }
  } catch (error) {
    console.error('[Frontend] Start meeting error:', error)
    alert('启动会议失败: ' + error.message)
    loading.value = false
  }
}

const connectWebSocket = () => {
  // 如果已经连接，直接返回
  if (ws.value && ws.value.readyState === WebSocket.OPEN) {
    return Promise.resolve()
  }
  
  // 如果正在连接中，返回现有的 Promise
  if (wsConnectionPromise) {
    return wsConnectionPromise
  }
  
  // 如果 WebSocket 已关闭或不存在，创建新连接
  if (ws.value && (ws.value.readyState === WebSocket.CLOSED || ws.value.readyState === WebSocket.CLOSING)) {
    ws.value = null
  }
  
  // 构建 WebSocket URL
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  let host = window.location.host
  // 如果是开发环境，替换端口
  if (host.includes(':5173')) {
    host = host.replace(':5173', ':3001')
  } else if (process.env.NODE_ENV === 'development' && !host.includes(':')) {
    // 开发环境且没有端口，添加默认端口
    host = host + ':3001'
  }
  // 生产环境使用相同的 host（nginx 会代理 WebSocket）
  const wsUrl = `${protocol}//${host}/ws`
  
  console.log('[Frontend] Connecting to WebSocket:', wsUrl)
  
  wsConnectionPromise = new Promise((resolve, reject) => {
    try {
      ws.value = new WebSocket(wsUrl)
      
      const timeout = setTimeout(() => {
        if (ws.value && ws.value.readyState !== WebSocket.OPEN) {
          ws.value.close()
          wsConnectionPromise = null
          reject(new Error('WebSocket connection timeout'))
        }
      }, 5000)
      
      ws.value.onopen = () => {
        clearTimeout(timeout)
        wsConnectionPromise = null
        console.log('[Frontend] WebSocket connected')
        // 加入会议
        if (currentMeeting.value) {
          ws.value.send(JSON.stringify({
            type: 'join',
            meetingId: currentMeeting.value.id
          }))
        }
        resolve()
      }
      
      ws.value.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data)
          handleWebSocketMessage(data)
        } catch (error) {
          console.error('[Frontend] WebSocket message parse error:', error)
        }
      }
      
      ws.value.onerror = (error) => {
        clearTimeout(timeout)
        wsConnectionPromise = null
        console.error('[Frontend] WebSocket error:', error)
        reject(error)
      }
      
      ws.value.onclose = (event) => {
        wsConnectionPromise = null
        console.log('[Frontend] WebSocket closed', event.code, event.reason)
        // 如果不是正常关闭，尝试重连
        if (event.code !== 1000 && currentMeeting.value) {
          setTimeout(() => {
            if (currentMeeting.value && (!ws.value || ws.value.readyState === WebSocket.CLOSED)) {
              connectWebSocket().catch(err => console.error('[Frontend] Reconnect failed:', err))
            }
          }, 3000)
        }
      }
    } catch (error) {
      wsConnectionPromise = null
      reject(error)
    }
  })
  
  return wsConnectionPromise
}

const handleWebSocketMessage = (data) => {
  console.log('[Frontend] WebSocket message:', data.type)
            
            if (data.type === 'start') {
    // 从 MeetingManager 的 start 事件中获取 agent 信息
    // 注意：start 事件应该在 nextTurnStream 内部发送
    const streamMessage = {
      agent: data.agent || 'Agent',
      role: data.role || 'agent',
                content: '',
                timestamp: new Date().toISOString(),
                round: meetingStatus.value.currentRound,
                isStreaming: true
              }
              currentStreamingMessage.value = streamMessage
              speakingAgentIndex.value = data.agentIndex
              accumulatedText.value = '' // 重置累积文本
              scrollToBottom()
            } else if (data.type === 'chunk') {
    if (currentStreamingMessage.value && data.content) {
      currentStreamingMessage.value.content += data.content
      currentStreamingMessage.value = { ...currentStreamingMessage.value }
      
      // 累积文本用于语音播报
      accumulatedText.value += data.content
      
      // 每累积一定长度就播报一次（边输出边播报）
      if (accumulatedText.value.length >= 20 && !isSpeaking.value) {
        speakText(accumulatedText.value)
        accumulatedText.value = ''
      }
      
      if (currentStreamingMessage.value.content.length % 20 === 0) {
                  scrollToBottom()
                }
    } else if (!currentStreamingMessage.value) {
      console.warn('[Frontend] Received chunk but no streamMessage exists')
              }
            } else if (data.type === 'complete' || data.type === 'end') {
    if (currentStreamingMessage.value) {
      currentStreamingMessage.value.isStreaming = false
      if (currentStreamingMessage.value.content && currentStreamingMessage.value.content.trim()) {
        // 播报剩余的累积文本
        if (accumulatedText.value.trim()) {
          speakText(accumulatedText.value)
          accumulatedText.value = ''
        }
        
        // 检查是否已存在
        const messageId = currentStreamingMessage.value.timestamp + (currentStreamingMessage.value.agent || '')
        const exists = history.value.some(h => {
          const hId = h.timestamp + (h.agent || '')
          return hId === messageId
        })
        if (!exists) {
          history.value.push({ ...currentStreamingMessage.value })
              scrollToBottom()
        }
      }
      setTimeout(() => {
        currentStreamingMessage.value = null
        speakingAgentIndex.value = -1
        loading.value = false
        loadMeetingStatus().catch(err => console.error('Load status error:', err))
      }, 200)
    } else {
      loading.value = false
    }
            } else if (data.type === 'error') {
    alert('发言失败: ' + data.error)
    currentStreamingMessage.value = null
    speakingAgentIndex.value = -1
    loading.value = false
  } else if (data.type === 'joined') {
    console.log('[Frontend] Joined meeting:', data.meetingId)
  }
}

const nextTurn = async (agentIndex = null) => {
  if (loading.value) return
  
  loading.value = true
  speakingAgentIndex.value = agentIndex !== null ? agentIndex : -1
  currentStreamingMessage.value = null

  try {
    // 确保 WebSocket 已连接
    if (!ws.value || ws.value.readyState !== WebSocket.OPEN) {
      await connectWebSocket()
    }
    
    // 检查连接状态
    if (!ws.value || ws.value.readyState !== WebSocket.OPEN) {
      throw new Error('WebSocket 未连接')
    }
    
    // 发送发言请求
    ws.value.send(JSON.stringify({
      type: 'speak',
      meetingId: currentMeeting.value.id,
      agentIndex
    }))
    
    console.log('[Frontend] Sent speak request for agentIndex:', agentIndex)
    
    // 注意：loading 状态将在 WebSocket 消息处理中更新
    // 但为了安全，设置一个超时
    setTimeout(() => {
      if (loading.value) {
        console.warn('[Frontend] Loading timeout, resetting state')
        loading.value = false
      }
    }, 60000) // 60秒超时
  } catch (error) {
    console.error('Next turn error:', error)
    alert('发言失败: ' + error.message)
    currentStreamingMessage.value = null
    speakingAgentIndex.value = -1
    loading.value = false
  }
}

const speakByAgent = (agentIndex) => {
  if (meetingStatus.value.status !== 'running' || loading.value) return
  nextTurn(agentIndex)
}

const addIntervention = async () => {
  if (!interventionText.value.trim()) return
  
  // 检查是否有 @ 提及，如果有，提取并发送给对应的智能体
  const text = interventionText.value
  const mentions = text.match(/@(\S+)/g) || []
  const mentionedAgents = []
  
  if (mentions.length > 0 && meetingStatus.value.agents) {
    mentions.forEach(mention => {
      const agentName = mention.substring(1).trim()
      const agent = meetingStatus.value.agents.find(a => 
        a.name.includes(agentName) || agentName.includes(a.name)
      )
      if (agent) {
        mentionedAgents.push(agent)
      }
    })
  }
  
  loading.value = true
  try {
    // 先发送用户消息
    const response = await fetch(`${API_BASE}/${currentMeeting.value.id}/intervene`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: interventionText.value,
        role: 'chairman'
      })
    })
    const data = await response.json()
    if (data.success) {
      const userMessage = interventionText.value
      interventionText.value = ''
      showMentionList.value = false
      await loadHistory()
      scrollToBottom()
      
      // 如果提到了智能体，等待用户消息加入上下文后，自动触发他们发言
      if (mentionedAgents.length > 0) {
        // 等待一小段时间确保消息已加入上下文
        setTimeout(() => {
          mentionedAgents.forEach((agent, idx) => {
            const index = meetingStatus.value.agents.findIndex(a => a.name === agent.name)
            if (index !== -1) {
              // 依次触发，避免同时发言
              setTimeout(() => {
                speakByAgent(index)
              }, idx * 2000) // 每个智能体间隔2秒
            }
          })
        }, 500)
      }
    } else {
      alert('发送失败: ' + data.error)
    }
  } catch (error) {
    console.error('Intervention error:', error)
    alert('发送失败: ' + error.message)
  } finally {
    loading.value = false
  }
}

const generateConclusion = async () => {
  generatingConclusion.value = true
  loading.value = true
  
  // 添加"正在生成摘要"的系统消息
  const generatingMessage = {
    type: 'system',
    agent: '系统',
    role: 'system',
    content: '正在生成会议摘要，请稍候...',
    timestamp: new Date().toISOString()
  }
  history.value.push(generatingMessage)
  scrollToBottom()
  
  try {
    const response = await fetch(`${API_BASE}/${currentMeeting.value.id}/conclude`, {
      method: 'POST'
    })
    const data = await response.json()
    if (data.success) {
      conclusion.value = data.conclusion
      
      // 移除"正在生成"的消息
      const index = history.value.findIndex(h => h.content === '正在生成会议摘要，请稍候...')
      if (index !== -1) {
        history.value.splice(index, 1)
      }
      
      // 将结论添加到聊天框
      const conclusionMessage = {
        type: 'system',
        agent: '系统',
        role: 'system',
        content: `## 会议摘要\n\n${data.conclusion}`,
        timestamp: new Date().toISOString()
      }
      history.value.push(conclusionMessage)
      scrollToBottom()
      
      await loadMeetingStatus()
      await loadHistory()
    } else {
      // 移除"正在生成"的消息
      const index = history.value.findIndex(h => h.content === '正在生成会议摘要，请稍候...')
      if (index !== -1) {
        history.value.splice(index, 1)
      }
      alert('生成结论失败: ' + data.error)
    }
  } catch (error) {
    console.error('Generate conclusion error:', error)
    // 移除"正在生成"的消息
    const index = history.value.findIndex(h => h.content === '正在生成会议摘要，请稍候...')
    if (index !== -1) {
      history.value.splice(index, 1)
    }
    alert('生成结论失败: ' + error.message)
  } finally {
    loading.value = false
    generatingConclusion.value = false
  }
}

// 语音播报功能
const speakText = (text) => {
  if (!text || !text.trim()) return
  
  // 检查浏览器是否支持语音合成
  if (!('speechSynthesis' in window)) {
    console.warn('浏览器不支持语音合成')
    return
  }
  
  // 停止当前播报
  if (isSpeaking.value && currentUtterance.value) {
    window.speechSynthesis.cancel()
  }
  
  // 清理文本（移除markdown标记等）
  const cleanText = text
    .replace(/[#*_`\[\]()]/g, '') // 移除markdown标记
    .replace(/\n+/g, ' ') // 换行符替换为空格
    .trim()
  
  if (!cleanText) return
  
  const utterance = new SpeechSynthesisUtterance(cleanText)
  utterance.lang = 'zh-CN'
  utterance.rate = 1.0
  utterance.pitch = 1.0
  utterance.volume = 0.8
  
  utterance.onstart = () => {
    isSpeaking.value = true
    currentUtterance.value = utterance
  }
  
  utterance.onend = () => {
    isSpeaking.value = false
    currentUtterance.value = null
  }
  
  utterance.onerror = (error) => {
    console.error('语音播报错误:', error)
    isSpeaking.value = false
    currentUtterance.value = null
  }
  
  window.speechSynthesis.speak(utterance)
}

const loadHistory = async () => {
  if (!currentMeeting.value) return
  
  try {
    const response = await fetch(`${API_BASE}/${currentMeeting.value.id}/history`)
    const data = await response.json()
    if (data.success) {
      history.value = data.history
    }
  } catch (error) {
    console.error('Load history error:', error)
  }
}

const clearTranscript = () => {
  if (confirm('确定要清空会议记录吗？')) {
    history.value = []
    currentStreamingMessage.value = null
  }
}

const resetMeeting = () => {
  if (confirm('确定要结束当前会议吗？')) {
    currentMeeting.value = null
    meetingStatus.value = {}
    history.value = []
    conclusion.value = ''
    currentSpeaker.value = ''
    interventionText.value = ''
    speakingAgentIndex.value = -1
    currentStreamingMessage.value = null
  }
}

const scrollToBottom = () => {
  nextTick(() => {
    if (chatContainer.value) {
      chatContainer.value.scrollTop = chatContainer.value.scrollHeight
    }
  })
}

const formatTime = (timestamp) => {
  if (!timestamp) return ''
  const date = new Date(timestamp)
  return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
}

const getAgentInitials = (name) => {
  if (!name) return '?'
  const parts = name.split(/[-_]/)
  if (parts.length > 1) {
    return parts.map(p => p[0]).join('').toUpperCase().slice(0, 2)
  }
  return name.slice(0, 2).toUpperCase()
}

const getMessageInitials = (message) => {
  if (message.agent) return getAgentInitials(message.agent)
  if (message.role === 'chairman') return 'CH'
  if (message.type === 'system') return 'SYS'
  return '?'
}

const getRoleDescription = (role) => {
  const descriptions = {
    'technical': '技术专家，专注于技术可行性和工程实现',
    'business': '业务专家，分析商业价值和市场策略',
    'opponent': '反对者，提出质疑和挑战观点',
    'innovator': '创新者，提出创新想法和解决方案',
    'risk': '风险官，识别和评估风险'
  }
  return descriptions[role] || '智能体'
}

const getRoleTag = (role) => {
  const tags = {
    'technical': '技术',
    'business': '业务',
    'opponent': '质疑',
    'innovator': '创新',
    'risk': '风险'
  }
  return tags[role] || '智能体'
}

// Markdown 渲染
const renderMarkdown = (text) => {
  if (!text) return ''
  try {
    return marked.parse(text)
  } catch (error) {
    console.error('Markdown render error:', error)
    return text
  }
}

// 获取状态文本
const getStatusText = (status) => {
  const statusMap = {
    'created': '已创建',
    'running': '进行中',
    'paused': '已暂停',
    'concluded': '已结束'
  }
  return statusMap[status] || status
}

// @ 功能相关
const chatInput = ref(null)
const inputWrapper = ref(null)

// 过滤后的提及智能体列表
const filteredMentionAgents = computed(() => {
  if (!meetingStatus.value.agents) return []
  const agents = meetingStatus.value.agents
  if (!mentionSearchText.value) return agents
  return agents.filter(agent => 
    agent.name.toLowerCase().includes(mentionSearchText.value.toLowerCase()) ||
    getRoleDescription(agent.role).toLowerCase().includes(mentionSearchText.value.toLowerCase())
  )
})

// 处理输入框变化
const handleInputChange = (event) => {
  const text = event.target.value
  const cursorPos = event.target.selectionStart
  
  // 查找 @ 符号
  const atIndex = text.lastIndexOf('@', cursorPos - 1)
  
  if (atIndex !== -1) {
    // 检查 @ 后面是否有空格，如果有空格则不显示列表
    const afterAt = text.substring(atIndex + 1, cursorPos)
    if (!afterAt.includes(' ') && !afterAt.includes('\n')) {
      mentionStartPos.value = atIndex
      mentionSearchText.value = afterAt
      // 确保有智能体数据
      if (meetingStatus.value.agents && meetingStatus.value.agents.length > 0) {
        updateMentionListPosition()
        showMentionList.value = true
        mentionListIndex.value = 0
      }
      return
    }
  }
  
  showMentionList.value = false
  mentionStartPos.value = -1
}

// 更新提及列表位置
const updateMentionListPosition = () => {
  if (!chatInput.value || !inputWrapper.value) return
  
  nextTick(() => {
    const inputRect = chatInput.value.getBoundingClientRect()
    const wrapperRect = inputWrapper.value.getBoundingClientRect()
    
    mentionListPosition.value = {
      top: wrapperRect.top - 210, // 在输入框上方显示
      left: wrapperRect.left
    }
  })
}

// 处理输入框按键
const handleInputKeyup = (event) => {
  if (event.key === 'Enter' && !showMentionList.value) {
    addIntervention()
  }
}

const handleInputKeydown = (event) => {
  if (showMentionList.value) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      mentionListIndex.value = Math.min(mentionListIndex.value + 1, filteredMentionAgents.value.length - 1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      mentionListIndex.value = Math.max(mentionListIndex.value - 1, 0)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (filteredMentionAgents.value[mentionListIndex.value]) {
        selectMentionAgent(filteredMentionAgents.value[mentionListIndex.value])
      }
    } else if (event.key === 'Escape') {
      showMentionList.value = false
    }
  }
}

// 选择提及的智能体
const selectMentionAgent = (agent) => {
  if (!chatInput.value || mentionStartPos.value === -1) return
  
  const text = interventionText.value
  const beforeAt = text.substring(0, mentionStartPos.value)
  const afterCursor = text.substring(chatInput.value.selectionStart)
  
  // 替换 @ 后面的内容为智能体名称
  interventionText.value = beforeAt + '@' + agent.name + ' ' + afterCursor
  
  // 设置光标位置
  nextTick(() => {
    const newPos = mentionStartPos.value + agent.name.length + 2
    chatInput.value.setSelectionRange(newPos, newPos)
    chatInput.value.focus()
  })
  
  showMentionList.value = false
  mentionStartPos.value = -1
}

const loadProviders = async () => {
  try {
    const response = await fetch(`${API_BASE}/providers`)
    const data = await response.json()
    if (data.success && data.providers) {
      availableProviders.value = data.providers.map(p => ({
        value: p.value,
        label: p.label
      }))
    }
  } catch (error) {
    console.error('Load providers error:', error)
  }
}

const loadAvailableRoles = async () => {
  try {
    // 从本地存储加载自定义角色
    const savedCustomRoles = localStorage.getItem('customRoles')
    if (savedCustomRoles) {
      customRoles.value = JSON.parse(savedCustomRoles)
    }
    
    // 将自定义角色作为查询参数传递
    const customRolesParam = encodeURIComponent(JSON.stringify(customRoles.value))
    const response = await fetch(`${API_BASE}/available-roles?customRoles=${customRolesParam}`)
    const data = await response.json()
    if (data.success && data.roles) {
      availableRoles.value = data.roles
    }
  } catch (error) {
    console.error('Load roles error:', error)
  }
}

// 创建自定义角色
const createCustomRole = () => {
  if (!customRoleForm.role || !customRoleForm.name || !customRoleForm.prompt) {
    alert('请填写角色标识、名称和提示词')
    return
  }
  
  // 检查角色标识是否已存在
  if (customRoles.value.some(r => r.role === customRoleForm.role) || 
      availableRoles.value.some(r => r.role === customRoleForm.role && !r.isCustom)) {
    alert('该角色标识已存在')
    return
  }
  
  const newCustomRole = {
    role: customRoleForm.role,
    name: customRoleForm.name,
    description: customRoleForm.description || '',
    prompt: customRoleForm.prompt,
    isCustom: true
  }
  
  customRoles.value.push(newCustomRole)
  localStorage.setItem('customRoles', JSON.stringify(customRoles.value))
  
  // 重新加载角色列表
  loadAvailableRoles()
  
  // 重置表单
  customRoleForm.role = ''
  customRoleForm.name = ''
  customRoleForm.description = ''
  customRoleForm.prompt = ''
  showCreateCustomRole.value = false
  
  alert('自定义角色创建成功！')
}

const isRoleAlreadyAdded = (role) => {
  if (!currentMeeting.value || !meetingStatus.value.agents) return false
  return meetingStatus.value.agents.some(agent => agent.role === role)
}

const addAgentToMeeting = async () => {
  if (!newAgentForm.role) {
    alert('请选择智能体角色')
    return
  }

  if (isRoleAlreadyAdded(newAgentForm.role)) {
    alert('该角色的智能体已存在')
    return
  }

  loading.value = true
  try {
    // 查找选中的角色信息（包括自定义角色）
    const selectedRole = availableRoles.value.find(r => r.role === newAgentForm.role)
    
    const requestBody = {
      role: newAgentForm.role,
      provider: newAgentForm.provider,
      name: newAgentForm.name || undefined
    }
    
    // 如果是自定义角色，添加自定义提示词等信息
    if (selectedRole && selectedRole.isCustom) {
      requestBody.customPrompt = selectedRole.prompt
      requestBody.roleName = selectedRole.name
      requestBody.roleDescription = selectedRole.description
    }
    
    const response = await fetch(`${API_BASE}/${currentMeeting.value.id}/add-agent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody)
    })

    const data = await response.json()
    if (data.success) {
      // 重置表单
      newAgentForm.role = ''
      newAgentForm.name = ''
      newAgentForm.provider = 'deepseek'
      showAddParticipant.value = false
      
      // 刷新会议状态
      await loadMeetingStatus()
      await loadHistory()
    } else {
      alert('添加智能体失败: ' + data.error)
    }
  } catch (error) {
    console.error('Add agent error:', error)
    alert('添加智能体失败: ' + error.message)
  } finally {
    loading.value = false
  }
}

// 移动端检测
const checkMobile = () => {
  if (window.innerWidth < 768) {
    sidebarCollapsed.value = true
  }
}

onMounted(() => {
  loadProviders()
  loadAvailableRoles()
  
  // 移动端自动收起侧边栏
  checkMobile()
  window.addEventListener('resize', checkMobile)
})

onUnmounted(() => {
  if (ws.value) {
    ws.value.close()
    ws.value = null
  }
  if (eventSource.value) {
    eventSource.value.close()
    eventSource.value = null
  }
  window.removeEventListener('resize', checkMobile)
  
  // 停止语音播报
  if (window.speechSynthesis) {
    window.speechSynthesis.cancel()
  }
})

watch(currentMeeting, (newVal) => {
  if (newVal) {
    loadMeetingStatus()
    loadHistory()
    // 连接 WebSocket（异步，不阻塞）
    connectWebSocket().catch(err => {
      console.error('[Frontend] Failed to connect WebSocket:', err)
    })
  } else {
    if (ws.value) {
      ws.value.close(1000, 'Meeting ended')
      ws.value = null
    }
    if (eventSource.value) {
      eventSource.value.close()
      eventSource.value = null
    }
    currentStreamingMessage.value = null
    speakingAgentIndex.value = -1
  }
})

</script>

<style scoped>
.ai-council-app {
  display: flex;
  height: 100vh;
  background: #f8fafc;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}

/* 侧边栏切换按钮 */
.sidebar-toggle {
  position: fixed;
  top: 16px;
  left: 16px;
  z-index: 1000;
  width: 40px;
  height: 40px;
  border: none;
  border-radius: 8px;
  background: white;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #64748b;
  transition: all 0.3s;
}

.sidebar-toggle:hover {
  background: #f1f5f9;
  color: #3b82f6;
}

.sidebar-toggle.collapsed {
  left: 16px;
}

/* PC端也显示切换按钮，但位置不同 */
@media (min-width: 768px) {
  .sidebar-toggle {
    position: fixed;
    top: 16px;
    left: 336px; /* 侧边栏宽度 + 16px */
    z-index: 1000;
    transition: left 0.3s ease;
  }
  
  .sidebar-toggle.collapsed {
    left: 16px;
  }
}

/* 左侧边栏 */
.sidebar {
  width: 320px;
  background: white;
  border-right: 1px solid #e2e8f0;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  transition: transform 0.3s ease, width 0.3s ease;
}

@media (max-width: 767px) {
  .sidebar {
    position: fixed;
    left: 0;
    top: 0;
    height: 100vh;
    z-index: 999;
    transform: translateX(0);
    box-shadow: 2px 0 8px rgba(0, 0, 0, 0.1);
  }
  
  .sidebar.collapsed {
    transform: translateX(-100%);
  }
  
  .main-content {
    margin-left: 0;
  }
}

@media (min-width: 768px) {
  .sidebar.collapsed {
    width: 0;
    border-right: none;
    overflow: hidden;
  }
  
  .main-content {
    transition: margin-left 0.3s ease;
  }
  
  .main-content.sidebar-collapsed {
    margin-left: 0;
  }
}

.sidebar-header {
  padding: 24px;
  border-bottom: 1px solid #e2e8f0;
}

.logo {
  margin-bottom: 12px;
}

.app-title {
  font-size: 24px;
  font-weight: 700;
  color: #1e293b;
  margin: 0 0 4px 0;
}

.app-tagline {
  font-size: 12px;
  color: #64748b;
  margin: 0;
}

.sidebar-section {
  padding: 20px 24px;
  border-bottom: 1px solid #e2e8f0;
}

.section-title {
  font-size: 11px;
  font-weight: 600;
  color: #94a3b8;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  margin: 0 0 12px 0;
}

.template-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.template-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.2s;
}

.template-item:hover {
  background: #f1f5f9;
}

.template-icon {
  font-size: 24px;
}

.template-info {
  flex: 1;
}

.template-name {
  font-size: 14px;
  font-weight: 600;
  color: #1e293b;
  margin-bottom: 2px;
}

.template-desc {
  font-size: 12px;
  color: #64748b;
}

.topic-display {
  padding: 12px;
  background: #f8fafc;
  border-radius: 8px;
}

.topic-text {
  font-size: 14px;
  color: #1e293b;
  margin-bottom: 8px;
  line-height: 1.5;
}

.topic-status {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: #64748b;
}

.recorder-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.btn-summarize {
  padding: 8px 16px;
  background: #3b82f6;
  color: white;
  border: none;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.2s;
}

.btn-summarize:hover:not(:disabled) {
  background: #2563eb;
}

.btn-summarize:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.recorder-status {
  font-size: 12px;
  color: #64748b;
}

.conclusion-display {
  margin-top: 16px;
  padding: 12px;
  background: #f8fafc;
  border-radius: 8px;
  border: 1px solid #e2e8f0;
  max-height: 400px;
  overflow-y: auto;
}

.conclusion-title {
  font-size: 13px;
  font-weight: 600;
  color: #1e293b;
  margin-bottom: 8px;
}

.conclusion-content {
  font-size: 12px;
  color: #334155;
  line-height: 1.6;
}

.conclusion-content :deep(h1),
.conclusion-content :deep(h2),
.conclusion-content :deep(h3) {
  font-size: 14px;
  font-weight: 600;
  margin-top: 12px;
  margin-bottom: 6px;
  color: #1e293b;
}

.conclusion-content :deep(p) {
  margin: 6px 0;
}

.conclusion-content :deep(ul),
.conclusion-content :deep(ol) {
  margin: 6px 0;
  padding-left: 20px;
}

.conclusion-content :deep(li) {
  margin: 4px 0;
}

.participants-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 12px;
}

.participant-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px;
  border-radius: 8px;
  transition: background 0.2s;
}

.participant-item.active {
  background: #eff6ff;
}

.participant-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: #3b82f6;
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 600;
  flex-shrink: 0;
}

.participant-info {
  flex: 1;
  min-width: 0;
}

.participant-name {
  font-size: 13px;
  font-weight: 600;
  color: #1e293b;
  margin-bottom: 2px;
}

.participant-role {
  font-size: 11px;
  color: #64748b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.participant-tag {
  font-size: 10px;
  font-weight: 600;
  padding: 2px 6px;
  border-radius: 4px;
  white-space: nowrap;
}

.participant-tag.technical {
  background: #dbeafe;
  color: #1e40af;
}

.participant-tag.business {
  background: #d1fae5;
  color: #065f46;
}

.participant-tag.opponent {
  background: #fee2e2;
  color: #991b1b;
}

.participant-tag.innovator {
  background: #fef3c7;
  color: #92400e;
}

.participant-tag.risk {
  background: #e9d5ff;
  color: #6b21a8;
}

.btn-add, .btn-clear {
  width: 100%;
  padding: 8px;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  background: white;
  color: #64748b;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;
  margin-top: 8px;
}

.btn-add:hover {
  background: #f1f5f9;
  border-color: #cbd5e1;
}

.btn-clear {
  color: #ef4444;
  border-color: #fee2e2;
}

.btn-clear:hover {
  background: #fef2f2;
}

/* 主内容区 */
.main-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  background: white;
}

.main-header {
  padding: 20px 24px;
  border-bottom: 1px solid #e2e8f0;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.meeting-topic-header {
  font-size: 18px;
  font-weight: 600;
  color: #1e293b;
  margin: 0;
}

.header-info {
  display: flex;
  align-items: center;
  gap: 16px;
}

.message-count {
  font-size: 13px;
  color: #64748b;
}

.btn-start {
  padding: 8px 16px;
  background: #10b981;
  color: white;
  border: none;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}

.btn-start:hover:not(:disabled) {
  background: #059669;
}

.chat-container {
  flex: 1;
  overflow-y: auto;
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.message-item {
  display: flex;
  gap: 12px;
  animation: slide-in 0.3s ease-out;
}

.message-item.message-user {
  flex-direction: row;
  justify-content: flex-end;
}

.message-item.message-user .message-avatar {
  order: 2;
  margin-left: 12px;
  margin-right: 0;
}

.message-item.message-user .message-content {
  order: 1;
}

.message-item.streaming {
  opacity: 0.9;
}

.message-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: #3b82f6;
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 600;
  flex-shrink: 0;
}

.message-avatar-user {
  background: #10b981 !important;
}

.message-item.system .message-avatar {
  background: #94a3b8;
}

.message-item.intervention .message-avatar {
  background: #f59e0b;
}

.message-content {
  flex: 1;
  min-width: 0;
  max-width: 70%;
}

.message-content-user {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}

.message-content-user .message-header {
  flex-direction: row-reverse;
}

.message-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}

.message-author {
  font-size: 13px;
  font-weight: 600;
  color: #1e293b;
}

.message-time {
  font-size: 11px;
  color: #94a3b8;
}

.message-text {
  font-size: 14px;
  color: #334155;
  line-height: 1.6;
  white-space: pre-wrap;
  background: #f1f5f9;
  padding: 10px 14px;
  border-radius: 12px;
  word-wrap: break-word;
}

.message-content-user .message-text {
  background: #10b981;
  color: white;
}

.message-text :deep(h1),
.message-text :deep(h2),
.message-text :deep(h3),
.message-text :deep(h4),
.message-text :deep(h5),
.message-text :deep(h6) {
  margin-top: 0.5em;
  margin-bottom: 0.5em;
  font-weight: 600;
}

.message-text :deep(p) {
  margin: 0.5em 0;
}

.message-text :deep(ul),
.message-text :deep(ol) {
  margin: 0.5em 0;
  padding-left: 1.5em;
}

.message-text :deep(li) {
  margin: 0.25em 0;
}

.message-text :deep(code) {
  background: rgba(0, 0, 0, 0.1);
  padding: 2px 6px;
  border-radius: 4px;
  font-family: 'Courier New', monospace;
  font-size: 0.9em;
}

.message-content-user .message-text :deep(code) {
  background: rgba(255, 255, 255, 0.2);
}

.message-text :deep(pre) {
  background: rgba(0, 0, 0, 0.05);
  padding: 12px;
  border-radius: 6px;
  overflow-x: auto;
  margin: 0.5em 0;
}

.message-content-user .message-text :deep(pre) {
  background: rgba(255, 255, 255, 0.15);
}

.message-text :deep(blockquote) {
  border-left: 3px solid #3b82f6;
  padding-left: 12px;
  margin: 0.5em 0;
  color: #64748b;
  font-style: italic;
}

.message-content-user .message-text :deep(blockquote) {
  border-left-color: rgba(255, 255, 255, 0.5);
}

.message-text :deep(a) {
  color: #3b82f6;
  text-decoration: underline;
}

.message-content-user .message-text :deep(a) {
  color: rgba(255, 255, 255, 0.9);
}

.message-text :deep(strong) {
  font-weight: 600;
}

.message-text :deep(em) {
  font-style: italic;
}

.streaming-text {
  position: relative;
}

.cursor-blink {
  display: inline-block;
  width: 2px;
  height: 1.2em;
  background: #3b82f6;
  margin-left: 2px;
  vertical-align: baseline;
  animation: blink 1s infinite;
}

@keyframes blink {
  0%, 50% { opacity: 1; }
  51%, 100% { opacity: 0; }
}

@keyframes slide-in {
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.empty-chat {
  text-align: center;
  color: #94a3b8;
  padding: 40px;
}

.input-section {
  padding: 20px 24px;
  border-top: 1px solid #e2e8f0;
  background: #f8fafc;
  position: relative;
}

.input-wrapper {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
  position: relative;
}

.mention-list {
  position: fixed;
  background: white;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  max-height: 200px;
  overflow-y: auto;
  z-index: 9999;
  min-width: 300px;
  max-width: 400px;
}

.mention-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  cursor: pointer;
  transition: background 0.2s;
}

.mention-item:hover,
.mention-item.active {
  background: #f1f5f9;
}

.mention-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: #3b82f6;
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 600;
  flex-shrink: 0;
}

.mention-info {
  flex: 1;
  min-width: 0;
}

.mention-name {
  font-size: 14px;
  font-weight: 600;
  color: #1e293b;
}

.mention-role {
  font-size: 12px;
  color: #64748b;
  margin-top: 2px;
}

.agents-quick-actions {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid #e2e8f0;
}

.agents-quick-title {
  font-size: 12px;
  font-weight: 600;
  color: #64748b;
  margin-bottom: 8px;
}

.agents-quick-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.agent-quick-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border: 1px solid #e2e8f0;
  border-radius: 16px;
  background: white;
  cursor: pointer;
  transition: all 0.2s;
  font-size: 12px;
  color: #334155;
}

.agent-quick-btn:hover:not(:disabled) {
  border-color: #3b82f6;
  background: #eff6ff;
  color: #3b82f6;
}

.agent-quick-btn.active {
  border-color: #3b82f6;
  background: #3b82f6;
  color: white;
}

.agent-quick-btn.disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.agent-quick-avatar {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #3b82f6;
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 600;
  flex-shrink: 0;
}

.agent-quick-btn.active .agent-quick-avatar {
  background: white;
  color: #3b82f6;
}

.agent-quick-name {
  white-space: nowrap;
}

.chat-input {
  flex: 1;
  padding: 12px 16px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  font-size: 14px;
  background: white;
}

.chat-input:focus {
  outline: none;
  border-color: #3b82f6;
}

.btn-mic {
  width: 44px;
  height: 44px;
  border: none;
  border-radius: 8px;
  background: #3b82f6;
  color: white;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.2s;
}

.btn-mic:hover:not(:disabled) {
  background: #2563eb;
}

.btn-mic:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.speakers-section {
  margin-top: 16px;
}

.speakers-title {
  font-size: 11px;
  font-weight: 600;
  color: #94a3b8;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  margin: 0 0 12px 0;
}

.speakers-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.speaker-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  background: white;
  cursor: pointer;
  transition: all 0.2s;
}

.speaker-item:hover:not(.disabled) {
  border-color: #3b82f6;
  background: #eff6ff;
}

.speaker-item.active {
  border-color: #3b82f6;
  background: #dbeafe;
}

.speaker-item.disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.speaker-avatar {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #3b82f6;
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 600;
}

.speaker-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.speaker-name {
  font-size: 12px;
  font-weight: 600;
  color: #1e293b;
}

.speaker-tag {
  font-size: 9px;
  font-weight: 600;
  padding: 1px 4px;
  border-radius: 3px;
}

.speaker-tag.technical {
  background: #dbeafe;
  color: #1e40af;
}

.speaker-tag.business {
  background: #d1fae5;
  color: #065f46;
}

.speaker-tag.opponent {
  background: #fee2e2;
  color: #991b1b;
}

.speaker-tag.innovator {
  background: #fef3c7;
  color: #92400e;
}

.speaker-tag.risk {
  background: #e9d5ff;
  color: #6b21a8;
}

.speaking-indicator {
  margin-left: 4px;
}

.pulse-dot {
  width: 6px;
  height: 6px;
  background: #3b82f6;
  border-radius: 50%;
  animation: pulse 1.5s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.5; transform: scale(0.8); }
}

.btn-add-speaker {
  padding: 8px 12px;
  border: 1px dashed #cbd5e1;
  border-radius: 6px;
  background: white;
  color: #64748b;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-add-speaker:hover {
  border-color: #3b82f6;
  color: #3b82f6;
}

/* 创建会议界面 */
.create-meeting-view {
  width: 100%;
  min-height: 100vh;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  background: #f8fafc;
  padding: 20px;
  box-sizing: border-box;
  overflow-y: auto;
}

.create-container {
  width: 100%;
  max-width: 800px;
  padding: 40px;
  background: white;
  border-radius: 12px;
  box-shadow: 0 4px 6px rgba(0, 0, 0, 0.05);
  margin-top: 20px;
  margin-bottom: 20px;
  box-sizing: border-box;
}

.template-section {
  margin-bottom: 32px;
  padding: 20px;
  background: #f8fafc;
  border-radius: 12px;
  border: 1px solid #e2e8f0;
}

.template-section .section-title {
  font-size: 14px;
  font-weight: 600;
  color: #1e293b;
  margin-bottom: 12px;
}

.template-section .template-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 12px;
}

.template-section .template-item {
  padding: 16px;
  background: white;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
}

.template-section .template-item:hover {
  border-color: #3b82f6;
  background: #eff6ff;
  transform: translateY(-2px);
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
}

.create-header {
  text-align: center;
  margin-bottom: 32px;
}

.create-header h1 {
  font-size: 32px;
  font-weight: 700;
  color: #1e293b;
  margin: 0 0 8px 0;
}

.create-header p {
  font-size: 16px;
  color: #64748b;
  margin: 0;
}

.create-form {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.form-group label {
  font-size: 13px;
  font-weight: 600;
  color: #334155;
}

.form-group input,
.form-group textarea {
  padding: 12px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  font-size: 14px;
  font-family: inherit;
}

.form-group input:focus,
.form-group textarea:focus {
  outline: none;
  border-color: #3b82f6;
}

.form-group textarea {
  resize: vertical;
}

.form-hint {
  display: block;
  font-size: 11px;
  color: #94a3b8;
  margin-top: 4px;
}

.btn-create-role {
  padding: 4px 12px;
  border: 1px solid #3b82f6;
  border-radius: 4px;
  background: white;
  color: #3b82f6;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-create-role:hover {
  background: #eff6ff;
}

.agents-selection {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.agent-config-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px;
  background: #f8fafc;
  border-radius: 8px;
}

.agent-checkbox {
  display: flex;
  align-items: center;
  cursor: pointer;
  flex: 1;
}

.agent-badge {
  padding: 6px 12px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  background: #e2e8f0;
  color: #64748b;
}

.agent-checkbox input:checked + .agent-badge {
  background: #3b82f6;
  color: white;
}

.provider-select {
  padding: 6px 12px;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  font-size: 12px;
  min-width: 150px;
}

.btn-create {
  padding: 12px 24px;
  background: #3b82f6;
  color: white;
  border: none;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s;
}

.btn-create:hover:not(:disabled) {
  background: #2563eb;
}

.btn-create:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 模态框样式 */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal-content {
  background: white;
  border-radius: 12px;
  width: 90%;
  max-width: 500px;
  max-height: 90vh;
  overflow-y: auto;
  box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20px 24px;
  border-bottom: 1px solid #e2e8f0;
}

.modal-header h3 {
  font-size: 18px;
  font-weight: 600;
  color: #1e293b;
  margin: 0;
}

.modal-close {
  width: 32px;
  height: 32px;
  border: none;
  background: transparent;
  font-size: 24px;
  color: #64748b;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  transition: all 0.2s;
}

.modal-close:hover {
  background: #f1f5f9;
  color: #1e293b;
}

.modal-body {
  padding: 24px;
}

.modal-body .form-group {
  margin-bottom: 20px;
}

.modal-body .form-group:last-child {
  margin-bottom: 0;
}

.modal-body .form-group label {
  display: block;
  font-size: 13px;
  font-weight: 600;
  color: #334155;
  margin-bottom: 8px;
}

.form-select,
.form-input {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  font-size: 14px;
  font-family: inherit;
  background: white;
}

.form-select:focus,
.form-input:focus {
  outline: none;
  border-color: #3b82f6;
}

.form-select:disabled {
  background: #f1f5f9;
  color: #94a3b8;
  cursor: not-allowed;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  padding: 20px 24px;
  border-top: 1px solid #e2e8f0;
}

.btn-cancel {
  padding: 10px 20px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: white;
  color: #64748b;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-cancel:hover {
  background: #f1f5f9;
  border-color: #cbd5e1;
}

.btn-confirm {
  padding: 10px 20px;
  border: none;
  border-radius: 8px;
  background: #3b82f6;
  color: white;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.2s;
}

.btn-confirm:hover:not(:disabled) {
  background: #2563eb;
}

.btn-confirm:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
