<template>
  <div class="ai-council-app">
    <!-- 左侧边栏 -->
    <aside class="sidebar" v-if="currentMeeting">
      <!-- Logo和标题 -->
      <div class="sidebar-header">
        <div class="logo">
          <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
            <circle cx="16" cy="12" r="6" fill="#3b82f6"/>
            <circle cx="10" cy="20" r="4" fill="#60a5fa"/>
            <circle cx="22" cy="20" r="4" fill="#60a5fa"/>
          </svg>
        </div>
        <h1 class="app-title">AI Council</h1>
        <p class="app-tagline">Orchestrate your intelligent workforce</p>
      </div>

      <!-- 会议模板选择 -->
      <div class="sidebar-section">
        <h3 class="section-title">SELECT MEETING TEMPLATE</h3>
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

      <!-- 会议主题 -->
      <div class="sidebar-section">
        <h3 class="section-title">MEETING TOPIC</h3>
        <div class="topic-display">
          <div class="topic-text">{{ currentMeeting.topic || 'No topic set' }}</div>
          <div class="topic-status" v-if="meetingStatus.status === 'running'">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
              <path d="M6 0L7.5 4.5L12 6L7.5 7.5L6 12L4.5 7.5L0 6L4.5 4.5L6 0Z"/>
            </svg>
            Topic locked during session.
          </div>
        </div>
      </div>

      <!-- 会议记录器 -->
      <div class="sidebar-section">
        <h3 class="section-title">MEETING RECORDER</h3>
        <div class="recorder-section">
          <button 
            @click="generateConclusion" 
            class="btn-summarize"
            :disabled="loading || meetingStatus.status !== 'running'"
          >
            Summarize
          </button>
          <div class="recorder-status">
            {{ conclusion ? 'Minutes available' : 'No minutes taken yet.' }}
          </div>
        </div>
      </div>

      <!-- 参与者 -->
      <div class="sidebar-section">
        <h3 class="section-title">PARTICIPANTS</h3>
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
          + Add
        </button>
        <button class="btn-clear" @click="clearTranscript">
          Clear Transcript
        </button>
      </div>
    </aside>

    <!-- 主内容区 -->
    <main class="main-content" v-if="currentMeeting">
      <!-- 顶部栏 -->
      <div class="main-header">
        <h2 class="meeting-topic-header">{{ currentMeeting.topic }}</h2>
        <div class="header-info">
          <span class="message-count">Messages: {{ history.length }}</span>
          <button 
            v-if="meetingStatus.status === 'created'" 
            @click="startMeeting" 
            class="btn-start"
            :disabled="loading"
          >
            Start Meeting
          </button>
        </div>
      </div>

      <!-- 聊天消息区域 -->
      <div class="chat-container" ref="chatContainer">
        <div 
          v-for="(item, index) in history" 
          :key="`history-${index}-${item.timestamp}`"
          class="message-item"
          :class="item.type"
        >
          <div class="message-avatar">{{ getMessageInitials(item) }}</div>
          <div class="message-content">
            <div class="message-header">
              <span class="message-author">{{ item.agent || item.role || 'System' }}</span>
              <span class="message-time">{{ formatTime(item.timestamp) }}</span>
            </div>
            <div class="message-text">{{ item.content }}</div>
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
              {{ currentStreamingMessage.content }}<span class="cursor-blink">|</span>
            </div>
          </div>
        </div>

        <div v-if="history.length === 0 && !currentStreamingMessage" class="empty-chat">
          <p>会议尚未开始，点击"Start Meeting"开始讨论</p>
        </div>
      </div>

      <!-- 输入区域 -->
      <div class="input-section">
        <div class="input-wrapper">
          <input 
            v-model="interventionText" 
            @keyup.enter="addIntervention"
            type="text" 
            placeholder="Type here to intervene as Chairman..."
            class="chat-input"
            :disabled="meetingStatus.status !== 'running'"
          />
          <button 
            @click="addIntervention" 
            class="btn-mic"
            :disabled="!interventionText.trim() || loading || meetingStatus.status !== 'running'"
            title="Send message"
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
              <path d="M10 2C8.9 2 8 2.9 8 4V10C8 11.1 8.9 12 10 12S12 11.1 12 10V4C12 2.9 11.1 2 10 2ZM16 9V10C16 13.3 13.3 16 10 16S4 13.3 4 10V9H2V10C2 14.4 5.6 18 10 18S18 14.4 18 10V9H16Z"/>
            </svg>
          </button>
        </div>

        <!-- CALL ON SPEAKER -->
        <div class="speakers-section">
          <h4 class="speakers-title">CALL ON SPEAKER</h4>
          <div class="speakers-list">
            <div 
              v-for="(agent, index) in meetingStatus.agents" 
              :key="agent.name"
              class="speaker-item"
              :class="{ 
                active: speakingAgentIndex === index,
                disabled: loading && speakingAgentIndex !== index
              }"
              @click="speakByAgent(index)"
            >
              <div class="speaker-avatar">{{ getAgentInitials(agent.name) }}</div>
              <div class="speaker-info">
                <div class="speaker-name">{{ agent.name }}</div>
                <div class="speaker-tag" :class="agent.role">
                  {{ getRoleTag(agent.role) }}
                </div>
              </div>
              <div v-if="speakingAgentIndex === index" class="speaking-indicator">
                <span class="pulse-dot"></span>
              </div>
            </div>
            <button class="btn-add-speaker" @click="showAddParticipant = true">
              + Add New
            </button>
          </div>
        </div>
      </div>
    </main>

    <!-- 添加智能体对话框 -->
    <div v-if="showAddParticipant" class="modal-overlay" @click="showAddParticipant = false">
      <div class="modal-content" @click.stop>
        <div class="modal-header">
          <h3>添加智能体</h3>
          <button class="modal-close" @click="showAddParticipant = false">×</button>
        </div>
        <div class="modal-body">
          <div class="form-group">
            <label>智能体角色</label>
            <select v-model="newAgentForm.role" class="form-select">
              <option value="">请选择角色</option>
              <option 
                v-for="role in availableRoles" 
                :key="role.role"
                :value="role.role"
                :disabled="isRoleAlreadyAdded(role.role)"
              >
                {{ role.name }} - {{ role.description }}
                <span v-if="isRoleAlreadyAdded(role.role)"> (已添加)</span>
              </option>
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
          <h1>AI Council</h1>
          <p>Create a new meeting</p>
        </div>
        <form @submit.prevent="createMeeting" class="create-form">
          <div class="form-group">
            <label>Meeting Topic</label>
            <input 
              v-model="meetingForm.topic" 
              type="text" 
              placeholder="e.g., How can we improve team productivity by 20%?"
              required
            />
          </div>
          
          <div class="form-group">
            <label>Agenda (one per line)</label>
            <textarea 
              v-model="meetingForm.agendaText" 
              rows="4"
              placeholder="1. Discuss current challenges&#10;2. Brainstorm solutions&#10;3. Evaluate options"
            ></textarea>
          </div>

          <div class="form-group">
            <label>Participants</label>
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
            {{ loading ? 'Creating...' : 'Create Meeting' }}
          </button>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, onUnmounted, nextTick, watch } from 'vue'

const API_BASE = '/api/meeting'

const loading = ref(false)
const currentMeeting = ref(null)
const meetingStatus = ref({})
const history = ref([])
const conclusion = ref('')
const currentSpeaker = ref('')
const interventionText = ref('')
const speakingAgentIndex = ref(-1)
const currentStreamingMessage = ref(null)
const eventSource = ref(null)
const ws = ref(null)
let wsConnectionPromise = null // WebSocket 连接 Promise，避免重复连接
const showAddParticipant = ref(false)
const chatContainer = ref(null)
const availableRoles = ref([])
const newAgentForm = reactive({
  role: '',
  name: '',
  provider: 'deepseek'
})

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
  } else if (!host.includes(':')) {
    // 如果没有端口，添加默认端口
    host = host + ':3001'
  }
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
    scrollToBottom()
  } else if (data.type === 'chunk') {
    if (currentStreamingMessage.value && data.content) {
      currentStreamingMessage.value.content += data.content
      currentStreamingMessage.value = { ...currentStreamingMessage.value }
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
  
  loading.value = true
  try {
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
      interventionText.value = ''
      await loadHistory()
      scrollToBottom()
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
  loading.value = true
  try {
    const response = await fetch(`${API_BASE}/${currentMeeting.value.id}/conclude`, {
      method: 'POST'
    })
    const data = await response.json()
    if (data.success) {
      conclusion.value = data.conclusion
      await loadMeetingStatus()
      await loadHistory()
    } else {
      alert('生成结论失败: ' + data.error)
    }
  } catch (error) {
    console.error('Generate conclusion error:', error)
    alert('生成结论失败: ' + error.message)
  } finally {
    loading.value = false
  }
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
    'technical': 'You are a highly logical data-',
    'business': 'You are a strategic business-',
    'opponent': 'You are a critical skeptic-',
    'innovator': 'You are a creative innovator-',
    'risk': 'You are a cautious risk-'
  }
  return descriptions[role] || 'Agent'
}

const getRoleTag = (role) => {
  const tags = {
    'technical': 'FLASH',
    'business': 'VERSATILE',
    'opponent': 'REASONING',
    'innovator': 'CREATIVE',
    'risk': 'CAUTIOUS'
  }
  return tags[role] || 'AGENT'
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
    const response = await fetch(`${API_BASE}/available-roles`)
    const data = await response.json()
    if (data.success && data.roles) {
      availableRoles.value = data.roles
    }
  } catch (error) {
    console.error('Load roles error:', error)
  }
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
    const response = await fetch(`${API_BASE}/${currentMeeting.value.id}/add-agent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role: newAgentForm.role,
        provider: newAgentForm.provider,
        name: newAgentForm.name || undefined
      })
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

onMounted(() => {
  loadProviders()
  loadAvailableRoles()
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

/* 左侧边栏 */
.sidebar {
  width: 320px;
  background: white;
  border-right: 1px solid #e2e8f0;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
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

.message-item.system .message-avatar {
  background: #94a3b8;
}

.message-item.intervention .message-avatar {
  background: #f59e0b;
}

.message-content {
  flex: 1;
  min-width: 0;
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
}

.input-wrapper {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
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
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f8fafc;
}

.create-container {
  width: 100%;
  max-width: 600px;
  padding: 40px;
  background: white;
  border-radius: 12px;
  box-shadow: 0 4px 6px rgba(0, 0, 0, 0.05);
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
