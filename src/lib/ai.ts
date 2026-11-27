import { z } from 'zod'
import type { AnalysisResult, InsightKind, TaskStatus } from '@/types/chat'

const statusSchema = z.object({
  configured: z.boolean(),
  baseUrl: z.string().url(),
  model: z.string().min(1),
})

const insightSchema = z.object({
  kind: z.enum(['topic', 'decision', 'risk']),
  title: z.string().min(1).max(200),
  detail: z.string().min(1).max(1000),
  evidenceIds: z.array(z.string()).min(1).max(20),
})

const taskSchema = z.object({
  title: z.string().min(1).max(300),
  owner: z.string().min(1).max(100),
  due: z.string().min(1).max(100),
  status: z.enum(['todo', 'doing', 'done']),
  evidenceIds: z.array(z.string()).min(1).max(20),
})

const responseSchema = z.object({
  insights: z.array(insightSchema).max(50),
  tasks: z.array(taskSchema).max(100),
  keywords: z.array(z.object({ text: z.string().min(1).max(40), count: z.number() })).max(20),
  warnings: z.array(z.string()).max(20),
})

export type AiSettings = {
  baseUrl: string
  model: string
}

async function responseJson(response: Response): Promise<unknown> {
  const value = await response.json().catch(() => null) as unknown
  if (!response.ok) {
    const message = z.object({ error: z.object({ message: z.string() }) }).safeParse(value)
    throw new Error(message.success ? message.data.error.message : `本机 AI 服务返回 ${response.status}。`)
  }
  return value
}

export async function getAiStatus(signal?: AbortSignal): Promise<AiSettings & { configured: boolean }> {
  try {
    const response = await fetch('/api/ai/status', { signal, headers: { Accept: 'application/json' } })
    const parsed = statusSchema.safeParse(await responseJson(response))
    if (!parsed.success) throw new Error('本机 AI 状态响应无效。')
    return parsed.data
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error
    throw new Error('无法连接本机 AI 服务，请使用 npm run dev 启动完整作品。')
  }
}

function countKeyword(analysis: AnalysisResult, keyword: string) {
  const normalized = keyword.toLocaleLowerCase('zh-CN')
  return analysis.messages.reduce((total, message) => (
    total + Math.max(0, message.text.toLocaleLowerCase('zh-CN').split(normalized).length - 1)
  ), 0)
}

export async function analyzeWithAi(
  localAnalysis: AnalysisResult,
  settings: AiSettings,
  signal: AbortSignal,
): Promise<AnalysisResult> {
  const startedAt = performance.now()
  let response: Response
  try {
    response = await fetch('/api/ai/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ messages: localAnalysis.messages, config: settings }),
      signal,
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error
    throw new Error('无法连接本机 AI 服务，请确认本地服务正在运行。')
  }

  const parsed = responseSchema.safeParse(await responseJson(response))
  if (!parsed.success) throw new Error('本机服务返回的 AI 结果未通过客户端校验。')

  const validIds = new Set(localAnalysis.messages.map((message) => message.id))
  const warnings = [...parsed.data.warnings]
  const cleanIds = (ids: string[]) => [...new Set(ids)].filter((id) => validIds.has(id))
  const insights = parsed.data.insights.flatMap((item, index) => {
    const evidenceIds = cleanIds(item.evidenceIds)
    if (!evidenceIds.length) {
      warnings.push('客户端已丢弃一条没有有效原文来源的 AI 结论。')
      return []
    }
    return [{
      ...item,
      id: `ai-${item.kind as InsightKind}-${localAnalysis.datasetId}-${index}`,
      evidenceIds,
    }]
  })
  const tasks = parsed.data.tasks.flatMap((item, index) => {
    const evidenceIds = cleanIds(item.evidenceIds)
    if (!evidenceIds.length) {
      warnings.push('客户端已丢弃一条没有有效原文来源的 AI 任务。')
      return []
    }
    return [{
      ...item,
      id: `ai-task-${localAnalysis.datasetId}-${index}`,
      status: item.status as TaskStatus,
      evidenceIds,
    }]
  })
  const keywords = parsed.data.keywords
    .map((item) => ({ text: item.text, count: countKeyword(localAnalysis, item.text) }))
    .filter((item) => item.count > 0)
  const traceableItems = [...insights, ...tasks]
  const traced = traceableItems.filter((item) => item.evidenceIds.length > 0).length

  return {
    ...localAnalysis,
    insights,
    tasks,
    keywords,
    processingMs: Math.max(1, Math.round(performance.now() - startedAt)),
    coverage: traceableItems.length ? Math.round((traced / traceableItems.length) * 100) : 0,
    engine: 'ai',
    model: settings.model,
    warnings: [...new Set(warnings)],
  }
}
