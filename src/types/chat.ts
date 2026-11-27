export type ChatMessage = {
  id: string
  index: number
  timestamp: string
  author: string
  text: string
}

export type InsightKind = 'topic' | 'decision' | 'risk'

export type Insight = {
  id: string
  kind: InsightKind
  title: string
  detail: string
  evidenceIds: string[]
}

export type TaskStatus = 'todo' | 'doing' | 'done'

export type ActionTask = {
  id: string
  title: string
  owner: string
  due: string
  status: TaskStatus
  evidenceIds: string[]
}

export type Participant = {
  name: string
  count: number
}

export type KeywordWeight = {
  text: string
  count: number
}

export type AnalysisEngine = 'rules' | 'ai'

export type AnalysisResult = {
  datasetId: string
  messages: ChatMessage[]
  insights: Insight[]
  tasks: ActionTask[]
  participants: Participant[]
  keywords: KeywordWeight[]
  processingMs: number
  coverage: number
  engine: AnalysisEngine
  model?: string
  warnings: string[]
}

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: '待开始',
  doing: '进行中',
  done: '已完成',
}
