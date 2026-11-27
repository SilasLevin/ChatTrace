import type {
  ActionTask,
  AnalysisResult,
  ChatMessage,
  Insight,
  KeywordWeight,
  Participant,
} from '@/types/chat'

const MAX_MESSAGES = 2000

const DECISION_PATTERN = /决定|确定|最终|选定|达成共识|统一为/
const RISK_PATTERN = /风险|成本|权限|阻塞|困难|不适合|来不及|依赖|问题|浪费|比较忙/
const ACTION_PATTERN = /负责|完成|整理|访谈|了解|协助|检查|联调|更新|汇总|准备|设计|测试|记录|联系/
const PERSONAL_TASK_PATTERN = /我负责|我和[^，。]{1,12}去(?:了解|完成|整理|协助|检查)|我(?:本周|下周|今晚|今天|明天|明早|明晚|周[一二三四五六日天])[^，。]*(?:完成|整理|了解|协助|检查|准备|设计|测试|记录|联系)|[^，。]{1,12}负责/
const TEAM_TASK_PATTERN = /每天|每日|下周|今晚.*完成|明(?:天|早|晚).*(?:完成|汇总)/
const NON_TASK_PATTERN = /^我(?:想|建议|希望|觉得|访谈的)/

const TOPIC_RULES = [
  { title: '方向与方案选择', keys: ['方向', '方案', '选择', '投票', '判断标准'] },
  { title: '用户与真实需求', keys: ['用户', '同学', '访谈', '需求', '反馈'] },
  { title: '范围与交付节奏', keys: ['三周', '核心', '功能', '进度', '原型', '联调'] },
  { title: '资源与实现约束', keys: ['接口', '成本', '权限', '数据', '系统', '稳定性'] },
  { title: '协作与任务分工', keys: ['负责', '任务', '分工', '协助', '更新'] },
]

const DOMAIN_PHRASES = [
  'AI学习助手',
  '自习室预约',
  '爽约提醒',
  '核心流程',
  '用户访谈',
  '真实需求',
  '任务分工',
  '大模型接口',
  '使用成本',
  '系统权限',
  '匿名模拟记录',
  '进度管理',
  '行动计划',
]

const STOP_WORDS = new Set([
  '我们', '你们', '他们', '可以', '可能', '已经', '现在', '今天', '明天', '今晚',
  '一个', '一些', '这个', '那个', '这些', '那些', '因为', '所以', '如果', '但是',
  '就是', '还是', '需要', '进行', '通过', '根据', '完成', '相关', '先', '再', '都',
  '有', '是', '了', '的', '和', '或', '也', '不', '很', '更', '先', '会', '要',
])

function hashText(input: string) {
  let hash = 2166136261
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(36)
}

function clipText(text: string, maxLength = 88) {
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text
}

function now() {
  return typeof performance === 'undefined' ? Date.now() : performance.now()
}

export function parseChat(input: string): ChatMessage[] {
  const datasetId = hashText(input.trim())
  const stamp = String.raw`(?:\d{4}[-/.年])?\d{1,2}[-/.月]\d{1,2}日?\s+\d{1,2}:\d{2}(?::\d{2})?`
  const messagePattern = new RegExp(
    `^\\[?(${stamp})\\]?\\s+([^：:()\\s]{1,16})(?:\\([^)]*\\))?[：:]\\s*(.+)$`,
  )
  const headerPattern = new RegExp(
    `^\\[?(${stamp})\\]?\\s+([^：:()\\s]{1,16})(?:\\([^)]*\\))?$`,
  )
  const simplePattern = /^([^：:\s[\]]{1,16})[：:]\s*(.+)$/
  const draftMessages: Array<Omit<ChatMessage, 'id' | 'index'>> = []

  for (const rawLine of input.replace(/\r/g, '').split('\n')) {
    const line = rawLine.trim()
    if (!line) continue

    const matched = line.match(messagePattern)
    const headerOnly = matched ? null : line.match(headerPattern)
    const simple = matched || headerOnly ? null : line.match(simplePattern)

    if (matched) {
      draftMessages.push({ timestamp: matched[1], author: matched[2], text: matched[3].trim() })
    } else if (headerOnly) {
      draftMessages.push({ timestamp: headerOnly[1], author: headerOnly[2], text: '' })
    } else if (simple) {
      draftMessages.push({ timestamp: '时间未提供', author: simple[1], text: simple[2].trim() })
    } else if (draftMessages.length > 0) {
      const previous = draftMessages[draftMessages.length - 1]
      previous.text = `${previous.text}\n${line}`.trim()
    }
  }

  return draftMessages
    .filter((message) => message.text.length > 0)
    .slice(0, MAX_MESSAGES)
    .map((message, index) => ({
      ...message,
      id: `m-${datasetId}-${String(index + 1).padStart(3, '0')}`,
      index: index + 1,
    }))
}

function buildParticipants(messages: ChatMessage[]): Participant[] {
  const counts = new Map<string, number>()
  messages.forEach((message) => counts.set(message.author, (counts.get(message.author) ?? 0) + 1))
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'))
}

type Segment = { segment: string; isWordLike?: boolean }
type Segmenter = { segment: (input: string) => Iterable<Segment> }
type SegmenterConstructor = new (
  locale: string,
  options: { granularity: 'word' },
) => Segmenter

function segmentWords(text: string) {
  const intlWithSegmenter = Intl as typeof Intl & { Segmenter?: SegmenterConstructor }
  if (intlWithSegmenter.Segmenter) {
    const segmenter = new intlWithSegmenter.Segmenter('zh-CN', { granularity: 'word' })
    return [...segmenter.segment(text)]
      .filter((item) => item.isWordLike !== false)
      .map((item) => item.segment)
  }
  return text.match(/[\u4e00-\u9fa5]{2,4}|[A-Za-z][A-Za-z0-9]+/g) ?? []
}

function buildKeywords(messages: ChatMessage[], participants: Participant[]): KeywordWeight[] {
  const counts = new Map<string, number>()
  const participantNames = new Set(participants.map((participant) => participant.name))
  const fullText = messages.map((message) => message.text).join('\n')

  DOMAIN_PHRASES.forEach((phrase) => {
    const count = fullText.split(phrase).length - 1
    if (count > 0) counts.set(phrase, count * 3)
  })

  messages.forEach((message) => {
    segmentWords(message.text).forEach((rawWord) => {
      const word = rawWord.trim()
      if (
        word.length < 2 ||
        word.length > 10 ||
        STOP_WORDS.has(word) ||
        participantNames.has(word) ||
        !/[\u4e00-\u9fa5A-Za-z]/.test(word) ||
        /^\d+$/.test(word)
      ) return
      counts.set(word, (counts.get(word) ?? 0) + 1)
    })
  })

  return [...counts.entries()]
    .map(([text, count]) => ({ text, count }))
    .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text, 'zh-CN'))
    .slice(0, 8)
}

function buildTopics(messages: ChatMessage[], keywords: KeywordWeight[]): Insight[] {
  const topics = TOPIC_RULES.map((rule) => {
    const related = messages.filter((message) => rule.keys.some((key) => message.text.includes(key)))
    const matchedKeys = rule.keys.filter((key) =>
      messages.some((message) => message.text.includes(key)),
    )
    return { rule, related, matchedKeys }
  })
    .filter((item) => item.related.length > 0)
    .sort((a, b) => b.related.length - a.related.length)
    .slice(0, 3)
    .map((item, index): Insight => ({
      id: `topic-${index}`,
      kind: 'topic',
      title: item.rule.title,
      detail: `共 ${item.related.length} 条相关消息，讨论涉及${item.matchedKeys.slice(0, 4).join('、')}。`,
      evidenceIds: item.related.slice(0, 4).map((message) => message.id),
    }))

  if (topics.length === 0 && keywords.length > 0) {
    const keyword = keywords[0].text
    const related = messages.filter((message) => message.text.includes(keyword))
    topics.push({
      id: 'topic-fallback',
      kind: 'topic',
      title: `围绕“${keyword}”的讨论`,
      detail: `从高频词中识别到 ${related.length} 条相关消息，请结合原文继续归纳。`,
      evidenceIds: related.slice(0, 4).map((message) => message.id),
    })
  }

  return topics
}

function buildDecisions(messages: ChatMessage[]): Insight[] {
  return messages
    .filter((message) => DECISION_PATTERN.test(message.text))
    .slice(0, 5)
    .map((message, index) => ({
      id: `decision-${index}`,
      kind: 'decision' as const,
      title: clipText(message.text),
      detail: `${message.author}明确提出的决策候选，采纳前请核对前后语境。`,
      evidenceIds: [message.id],
    }))
}

function buildRisks(messages: ChatMessage[]): Insight[] {
  return messages
    .filter((message) => RISK_PATTERN.test(message.text))
    .slice(0, 5)
    .map((message, index) => ({
      id: `risk-${index}`,
      kind: 'risk' as const,
      title: clipText(message.text),
      detail: `${message.author}提到约束或潜在阻塞，建议纳入后续检查。`,
      evidenceIds: [message.id],
    }))
}

function extractOwner(message: ChatMessage, isTeamTask: boolean) {
  const explicitOwner = message.text.match(/(?:^|[，。；]\s*)([\u4e00-\u9fa5A-Za-z0-9_]{1,10})负责/)
  if (explicitOwner && explicitOwner[1] !== '我') return explicitOwner[1]
  if (isTeamTask && !PERSONAL_TASK_PATTERN.test(message.text)) return '全员'
  return message.author
}

function extractDue(text: string) {
  const matched = text.match(
    /每天[^，。]*|每日[^，。]*|下周|(?:本周)?周[一二三四五六日天](?:上午|中午|下午|晚上|早上)?(?:[一二三四五六七八九十两\d]+点(?:半)?)?前?|今(?:天|晚|早)(?:上午|中午|下午|晚上)?(?:[一二三四五六七八九十两\d]+点(?:半)?)?前?|明(?:天|早|晚)(?:上午|中午|下午|晚上)?(?:[一二三四五六七八九十两\d]+点(?:半)?)?前?/,
  )
  return matched?.[0] ?? '待确认'
}

function buildTasks(messages: ChatMessage[]): ActionTask[] {
  return messages
    .filter((message) => {
      if (NON_TASK_PATTERN.test(message.text)) return false
      const isTeamTask = TEAM_TASK_PATTERN.test(message.text)
      return ACTION_PATTERN.test(message.text) &&
        (PERSONAL_TASK_PATTERN.test(message.text) || isTeamTask)
    })
    .slice(0, 16)
    .map((message) => ({
      id: `task-${message.id}`,
      title: clipText(message.text.replace(/\n/g, ' '), 110),
      owner: extractOwner(message, TEAM_TASK_PATTERN.test(message.text)),
      due: extractDue(message.text),
      status: /已完成|已经完成/.test(message.text) ? 'done' : 'todo',
      evidenceIds: [message.id],
    }))
}

export function analyzeChat(input: string): AnalysisResult {
  const startedAt = now()
  const messages = parseChat(input)
  const datasetId = hashText(input.trim())
  const participants = buildParticipants(messages)
  const keywords = buildKeywords(messages, participants)
  const insights = [
    ...buildTopics(messages, keywords),
    ...buildDecisions(messages),
    ...buildRisks(messages),
  ]
  const tasks = buildTasks(messages)
  const traceableItems = [...insights, ...tasks]
  const tracedCount = traceableItems.filter((item) => item.evidenceIds.length > 0).length

  return {
    datasetId,
    messages,
    insights: insights.map((insight) => ({ ...insight, id: `${insight.id}-${datasetId}` })),
    tasks,
    participants,
    keywords,
    processingMs: Math.max(1, Math.round(now() - startedAt)),
    coverage: traceableItems.length === 0 ? 0 : Math.round((tracedCount / traceableItems.length) * 100),
    engine: 'rules',
    warnings: [],
  }
}

export function messageNumber(messageId: string) {
  return Number(messageId.split('-').pop())
}
