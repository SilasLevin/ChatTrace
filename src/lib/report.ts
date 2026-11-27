import { messageNumber } from '@/lib/analyzer'
import { STATUS_LABELS } from '@/types/chat'
import type { ActionTask, AnalysisResult, InsightKind } from '@/types/chat'

const KIND_TITLES: Record<InsightKind, string> = {
  topic: '核心议题',
  decision: '决策候选',
  risk: '风险与约束',
}

function sourceLabel(ids: string[]) {
  return ids.map((id) => `M${String(messageNumber(id)).padStart(3, '0')}`).join('、')
}

function reportDate() {
  const date = new Date()
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function buildMarkdownReport(analysis: AnalysisResult, tasks: ActionTask[]) {
  const engineLabel = analysis.engine === 'ai' ? `AI 模型 ${analysis.model ?? ''}` : '浏览器本地规则'
  const lines = [
    '# ChatTrace 群聊行动报告',
    '',
    `> 生成日期：${reportDate()}｜消息 ${analysis.messages.length} 条｜参与者 ${analysis.participants.length} 人`,
    `> 本报告由${engineLabel}生成。所有结论均需人工复核；AI 模式下记录已发送给模型服务商。`,
    '',
    '## 处理概览',
    '',
    `- 决策候选：${analysis.insights.filter((item) => item.kind === 'decision').length} 条`,
    `- 风险与约束：${analysis.insights.filter((item) => item.kind === 'risk').length} 条`,
    `- 行动任务：${tasks.length} 项，已完成 ${tasks.filter((task) => task.status === 'done').length} 项`,
    `- 来源绑定率：${analysis.coverage}%（表示结论附有原文编号，不代表语义准确率）`,
    `- ${analysis.engine === 'ai' ? 'AI 分析' : '本地提取'}耗时：${analysis.processingMs} ms`,
    '',
  ]

  ;(['topic', 'decision', 'risk'] as InsightKind[]).forEach((kind) => {
    lines.push(`## ${KIND_TITLES[kind]}`, '')
    const items = analysis.insights.filter((item) => item.kind === kind)
    if (items.length === 0) lines.push('本次未提取到相关条目。', '')
    items.forEach((item) => {
      lines.push(`### ${item.title}`, '', item.detail, `来源：${sourceLabel(item.evidenceIds)}`, '')
    })
  })

  lines.push('## 行动任务', '')
  if (tasks.length === 0) lines.push('本次未提取到明确任务。', '')
  tasks.forEach((task, index) => {
    lines.push(
      `${index + 1}. **${task.title}**`,
      `   - 负责人：${task.owner}｜时间：${task.due}｜状态：${STATUS_LABELS[task.status]}`,
      `   - 来源：${sourceLabel(task.evidenceIds)}`,
    )
  })

  lines.push('', '## 高频词', '', analysis.keywords.map((item) => item.text).join('、') || '暂无', '')
  lines.push('## 原始消息索引', '')
  analysis.messages.forEach((message) => {
    lines.push(
      `- **M${String(message.index).padStart(3, '0')}**｜${message.timestamp}｜${message.author}：${message.text.replace(/\n/g, ' ')}`,
    )
  })
  lines.push('', '---', 'ChatTrace：让每一条行动结论都能回到原始上下文。')
  return lines.join('\n')
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

export function buildHtmlReport(analysis: AnalysisResult, tasks: ActionTask[]) {
  const sections = (['topic', 'decision', 'risk'] as InsightKind[]).map((kind) => {
    const items = analysis.insights.filter((item) => item.kind === kind)
    const content = items.length === 0
      ? '<p class="empty">本次未提取到相关条目。</p>'
      : items.map((item) => `
        <article class="insight">
          <h3>${escapeHtml(item.title)}</h3>
          <p>${escapeHtml(item.detail)}</p>
          <span>来源 ${escapeHtml(sourceLabel(item.evidenceIds))}</span>
        </article>`).join('')
    return `<section><h2>${KIND_TITLES[kind]}</h2>${content}</section>`
  }).join('')

  const taskRows = tasks.map((task, index) => `
    <tr>
      <td>${index + 1}</td>
      <td>${escapeHtml(task.title)}<small>来源 ${escapeHtml(sourceLabel(task.evidenceIds))}</small></td>
      <td>${escapeHtml(task.owner)}</td>
      <td>${escapeHtml(task.due)}</td>
      <td>${STATUS_LABELS[task.status]}</td>
    </tr>`).join('')

  const messageRows = analysis.messages.map((message) => `
    <tr id="M${String(message.index).padStart(3, '0')}">
      <td>M${String(message.index).padStart(3, '0')}</td>
      <td>${escapeHtml(message.timestamp)}</td>
      <td>${escapeHtml(message.author)}</td>
      <td>${escapeHtml(message.text)}</td>
    </tr>`).join('')

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>ChatTrace 群聊行动报告</title>
  <style>
    :root{color-scheme:light;--ink:#172521;--muted:#5d6d66;--line:#dce5e0;--accent:#087563;--paper:#f7faf8}
    *{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.7 "Noto Sans SC","Microsoft YaHei",sans-serif}
    main{width:min(1080px,calc(100% - 40px));margin:48px auto}header{border-bottom:3px solid var(--accent);padding-bottom:28px;margin-bottom:36px}
    h1{font-size:36px;line-height:1.2;margin:0 0 12px}h2{font-size:24px;margin:40px 0 16px}h3{font-size:17px;margin:0 0 6px}p{margin:6px 0}
    .meta,.note{color:var(--muted)}.stats{display:flex;flex-wrap:wrap;gap:12px 28px;font-weight:600}
    .insight{padding:16px 0;border-bottom:1px solid var(--line)}.insight span,small{display:block;color:var(--accent);font-size:13px;margin-top:6px}
    table{border-collapse:collapse;width:100%;background:#fff;font-size:14px}th,td{border:1px solid var(--line);padding:10px;text-align:left;vertical-align:top}th{background:#eaf2ee}
    .empty{color:var(--muted)}footer{margin-top:40px;padding-top:18px;border-top:1px solid var(--line);color:var(--muted);font-size:13px}
    @media print{body{background:#fff}main{width:100%;margin:0}section{break-inside:avoid}table{font-size:11px}}
  </style>
</head>
<body><main>
  <header>
    <h1>ChatTrace 群聊行动报告</h1>
    <p class="meta">生成日期 ${reportDate()} · ${analysis.engine === 'ai' ? `AI 模型 ${escapeHtml(analysis.model ?? '')}` : '本地规则提取'}</p>
    <p class="note">来源绑定率 ${analysis.coverage}% 表示结论附有原文编号，不代表语义准确率。所有结论均需人工复核。${analysis.engine === 'ai' ? '本次记录已发送给模型服务商。' : ''}</p>
  </header>
  <div class="stats">
    <span>${analysis.messages.length} 条消息</span><span>${analysis.participants.length} 位参与者</span>
    <span>${tasks.length} 项任务</span><span>${tasks.filter((task) => task.status === 'done').length} 项已完成</span>
    <span>${analysis.processingMs} ms ${analysis.engine === 'ai' ? 'AI 分析' : '本地提取'}</span>
  </div>
  ${sections}
  <section><h2>行动任务</h2><table><thead><tr><th>#</th><th>任务</th><th>负责人</th><th>时间</th><th>状态</th></tr></thead><tbody>${taskRows || '<tr><td colspan="5">本次未提取到明确任务。</td></tr>'}</tbody></table></section>
  <section><h2>原始消息索引</h2><table><thead><tr><th>编号</th><th>时间</th><th>作者</th><th>内容</th></tr></thead><tbody>${messageRows}</tbody></table></section>
  <footer>ChatTrace · 让每一条行动结论都能回到原始上下文</footer>
</main></body></html>`
}

export function downloadText(fileName: string, content: string, type: string) {
  const blob = new Blob(['\ufeff', content], { type })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function reportFileName(extension: 'md' | 'html') {
  return `ChatTrace_群聊行动报告_${reportDate()}.${extension}`
}
