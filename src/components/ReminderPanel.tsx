import { useEffect, useMemo, useRef, useState } from 'react'
import { Bell, BellRing, Plus, Trash2 } from 'lucide-react'
import {
  MAX_REMINDER_RULES,
  findReminderMatches,
  normalizeKeyword,
  parseNotifiedIds,
  parseReminderRules,
} from '@/lib/reminders'
import type { ReminderRule } from '@/lib/reminders'
import type { ChatMessage } from '@/types/chat'

const RULES_STORAGE_KEY = 'chattrace-reminder-rules-v1'
const NOTIFIED_STORAGE_KEY = 'chattrace-notified-matches-v1'
const NOTIFICATION_PREFERENCE_KEY = 'chattrace-browser-notifications-v1'

type NotificationSupport = NotificationPermission | 'unsupported'

type ReminderPanelProps = {
  datasetId: string
  messages: ChatMessage[]
  onTrace: (messageId: string) => void
}

function readStorage(key: string) {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStorage(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Reminders still work for this page when browser storage is unavailable.
  }
}

function getNotificationSupport(): NotificationSupport {
  if (typeof window.Notification === 'undefined') return 'unsupported'
  return window.Notification.permission
}

function notificationText(enabled: boolean, permission: NotificationSupport) {
  if (permission === 'unsupported') return '当前浏览器不支持系统通知，站内提醒仍可使用。'
  if (permission === 'denied') return '浏览器已拒绝通知，请在网站设置中允许后重试。'
  if (enabled) return '系统通知已开启；命中内容可能显示在设备通知中心。'
  return '可选：主动开启后，命中关键词时发送浏览器通知。'
}

export function ReminderPanel({ datasetId, messages, onTrace }: ReminderPanelProps) {
  const [rules, setRules] = useState<ReminderRule[]>(() => parseReminderRules(readStorage(RULES_STORAGE_KEY)))
  const [keyword, setKeyword] = useState('')
  const [feedback, setFeedback] = useState('')
  const [permission, setPermission] = useState<NotificationSupport>(getNotificationSupport)
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    () => readStorage(NOTIFICATION_PREFERENCE_KEY) === 'true' && getNotificationSupport() === 'granted',
  )
  const [permissionPending, setPermissionPending] = useState(false)
  const notifiedRef = useRef<Set<string> | null>(null)

  const matches = useMemo(() => findReminderMatches(messages, rules), [messages, rules])

  useEffect(() => {
    writeStorage(RULES_STORAGE_KEY, JSON.stringify(rules))
  }, [rules])

  useEffect(() => {
    writeStorage(NOTIFICATION_PREFERENCE_KEY, String(notificationsEnabled))
  }, [notificationsEnabled])

  useEffect(() => {
    if (!notificationsEnabled || permission !== 'granted' || matches.length === 0) return
    if (!notifiedRef.current) {
      notifiedRef.current = new Set(parseNotifiedIds(readStorage(NOTIFIED_STORAGE_KEY)))
    }
    const freshMatches = matches.filter((match) => !notifiedRef.current?.has(match.id))
    if (freshMatches.length === 0) return

    const latest = freshMatches[freshMatches.length - 1]
    const excerpt = latest.message.text.replace(/\s+/g, ' ').slice(0, 80)
    try {
      const notification = new window.Notification(`ChatTrace · ${freshMatches.length} 条关键词提醒`, {
        body: `“${latest.keyword}”等关键词命中。${latest.message.author}：${excerpt}`,
        tag: `chattrace-${datasetId}`,
      })
      notification.onclick = () => {
        window.focus()
        onTrace(latest.message.id)
      }
      freshMatches.forEach((match) => notifiedRef.current?.add(match.id))
      writeStorage(NOTIFIED_STORAGE_KEY, JSON.stringify([...notifiedRef.current].slice(-1000)))
      setFeedback(`已发送 ${freshMatches.length} 条新命中的系统通知；相同规则与消息不会重复通知。`)
    } catch {
      setNotificationsEnabled(false)
      setFeedback('系统通知发送失败，已关闭通知；站内提醒不受影响。')
    }
  }, [datasetId, matches, notificationsEnabled, onTrace, permission])

  function addRule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = keyword.trim()
    if (!trimmed) {
      setFeedback('请输入要关注的关键词。')
      return
    }
    if (rules.some((rule) => normalizeKeyword(rule.keyword) === normalizeKeyword(trimmed))) {
      setFeedback('这个关键词已经在提醒规则中。')
      return
    }
    if (rules.length >= MAX_REMINDER_RULES) {
      setFeedback(`最多添加 ${MAX_REMINDER_RULES} 条规则，请先删除不再需要的规则。`)
      return
    }
    const id = globalThis.crypto?.randomUUID?.() ?? `rule-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    setRules((current) => [...current, { id, keyword: trimmed, enabled: true }])
    setKeyword('')
    setFeedback(`已添加“${trimmed}”，正在检查当前导入的记录。`)
  }

  function toggleRule(ruleId: string) {
    setRules((current) => current.map((rule) => rule.id === ruleId ? { ...rule, enabled: !rule.enabled } : rule))
    setFeedback('规则状态已更新。')
  }

  function removeRule(ruleId: string) {
    setRules((current) => current.filter((rule) => rule.id !== ruleId))
    setFeedback('规则已删除，历史系统通知不受影响。')
  }

  async function toggleNotifications() {
    if (notificationsEnabled) {
      setNotificationsEnabled(false)
      setFeedback('系统通知已关闭，站内提醒继续保留。')
      return
    }
    if (permission === 'unsupported') {
      setFeedback('当前浏览器不支持系统通知，请使用站内提醒。')
      return
    }
    if (permission === 'denied') {
      setFeedback('通知权限已被拒绝，请在浏览器的网站设置中允许通知。')
      return
    }

    setPermissionPending(true)
    try {
      const nextPermission = permission === 'default'
        ? await window.Notification.requestPermission()
        : permission
      setPermission(nextPermission)
      if (nextPermission === 'granted') {
        setNotificationsEnabled(true)
        setFeedback('通知权限已允许，将为尚未通知的命中发送一次系统通知。')
      } else {
        setFeedback('未获得通知权限，站内提醒仍可正常使用。')
      }
    } catch {
      setFeedback('无法请求通知权限，请检查浏览器设置；站内提醒不受影响。')
    } finally {
      setPermissionPending(false)
    }
  }

  return (
    <section className="reminder-panel" aria-labelledby="reminder-title">
      <div className="reminder-heading">
        <div>
          <h3 id="reminder-title"><Bell size={20} />关键词提醒</h3>
          <p>为当前导入的联系人或群聊设置关键词，命中后可回到原消息。</p>
        </div>
        <span className="reminder-count">{matches.length} 条命中</span>
      </div>

      <div className="reminder-layout">
        <div className="reminder-controls">
          <form className="reminder-form" onSubmit={addRule}>
            <label htmlFor="reminder-keyword">提醒关键词</label>
            <div>
              <input
                id="reminder-keyword"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="如：@我、报名截止"
                maxLength={40}
                autoComplete="off"
              />
              <button className="button button-dark" type="submit" disabled={rules.length >= MAX_REMINDER_RULES}>
                <Plus size={17} />添加规则
              </button>
            </div>
          </form>

          {rules.length === 0 ? (
            <p className="reminder-empty">还没有提醒规则。添加关键词后立即检查当前记录，并保存在此浏览器。</p>
          ) : (
            <ul className="reminder-rules" aria-label="已保存的提醒规则">
              {rules.map((rule) => (
                <li key={rule.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={() => toggleRule(rule.id)}
                      aria-label={`启用提醒规则“${rule.keyword}”`}
                    />
                    <span>{rule.keyword}</span>
                  </label>
                  <button className="icon-button" type="button" onClick={() => removeRule(rule.id)} aria-label={`删除提醒规则“${rule.keyword}”`}>
                    <Trash2 size={17} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="notification-control">
            <button
              className="button button-outline"
              type="button"
              onClick={toggleNotifications}
              disabled={permissionPending || permission === 'unsupported'}
              aria-pressed={notificationsEnabled}
            >
              <BellRing size={17} />{permissionPending ? '正在请求权限' : notificationsEnabled ? '关闭浏览器通知' : '开启浏览器通知'}
            </button>
            <p>{notificationText(notificationsEnabled, permission)}</p>
          </div>
          <p className="reminder-boundary">仅在导入记录或新增规则且页面运行时触发。不监控 QQ／微信后台，页面关闭后不保证通知。</p>
          <p className="reminder-feedback" aria-live="polite">{feedback}</p>
        </div>

        <div className="reminder-results">
          <h4>本次记录命中</h4>
          {matches.length === 0 ? (
            <div className="reminder-empty-result">
              <Bell size={22} />
              <p>{rules.some((rule) => rule.enabled) ? '当前记录没有命中已启用的规则。' : '添加并启用规则后，匹配消息会显示在这里。'}</p>
            </div>
          ) : (
            <>
              <ul>
                {matches.slice(0, 30).map((match) => (
                  <li key={match.id}>
                    <button type="button" onClick={() => onTrace(match.message.id)} aria-label={`查看提醒消息 M${String(match.message.index).padStart(3, '0')}`}>
                      <span><strong>{match.keyword}</strong><span>M{String(match.message.index).padStart(3, '0')} · {match.message.author}</span></span>
                      <span>{match.message.text.replace(/\s+/g, ' ')}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {matches.length > 30 && <p className="reminder-more">另有 {matches.length - 30} 条命中，可在原始消息中搜索关键词。</p>}
            </>
          )}
        </div>
      </div>
    </section>
  )
}
