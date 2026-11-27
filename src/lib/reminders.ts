import type { ChatMessage } from '@/types/chat'

export type ReminderRule = {
  id: string
  keyword: string
  enabled: boolean
}

export type ReminderMatch = {
  id: string
  ruleId: string
  keyword: string
  message: ChatMessage
}

export const MAX_REMINDER_RULES = 20

export function normalizeKeyword(keyword: string) {
  return keyword.trim().toLocaleLowerCase('zh-CN')
}

export function findReminderMatches(messages: ChatMessage[], rules: ReminderRule[]): ReminderMatch[] {
  const matches: ReminderMatch[] = []
  const sortedRules = rules.filter((rule) => rule.enabled && rule.keyword.trim())

  messages.forEach((message) => {
    const searchable = `${message.author}\n${message.text}`.toLocaleLowerCase('zh-CN')
    sortedRules.forEach((rule) => {
      if (!searchable.includes(normalizeKeyword(rule.keyword))) return
      matches.push({
        id: `${rule.id}:${message.id}`,
        ruleId: rule.id,
        keyword: rule.keyword.trim(),
        message,
      })
    })
  })

  return matches
}

export function parseReminderRules(value: string | null): ReminderRule[] {
  if (!value) return []
  try {
    const parsed: unknown = JSON.parse(value)
    if (!Array.isArray(parsed)) return []
    const seen = new Set<string>()
    return parsed.flatMap((candidate): ReminderRule[] => {
      if (!candidate || typeof candidate !== 'object') return []
      const rule = candidate as Record<string, unknown>
      if (
        typeof rule.id !== 'string' || !rule.id || rule.id.length > 100 ||
        typeof rule.keyword !== 'string' || !rule.keyword.trim() || rule.keyword.length > 40 ||
        typeof rule.enabled !== 'boolean'
      ) return []
      const normalized = normalizeKeyword(rule.keyword)
      if (seen.has(normalized)) return []
      seen.add(normalized)
      return [{ id: rule.id, keyword: rule.keyword.trim(), enabled: rule.enabled }]
    }).slice(0, MAX_REMINDER_RULES)
  } catch {
    return []
  }
}

export function parseNotifiedIds(value: string | null): string[] {
  if (!value) return []
  try {
    const parsed: unknown = JSON.parse(value)
    if (!Array.isArray(parsed)) return []
    return [...new Set(parsed.filter((item): item is string => typeof item === 'string' && item.length <= 300))].slice(-1000)
  } catch {
    return []
  }
}
