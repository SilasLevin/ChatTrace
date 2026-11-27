import { Search } from 'lucide-react'
import type { ChatMessage, Participant } from '@/types/chat'

type MessagePanelProps = {
  messages: ChatMessage[]
  participants: Participant[]
  activeMessageId: string | null
  query: string
  onQueryChange: (query: string) => void
  author: string
  onAuthorChange: (author: string) => void
}

export function MessagePanel({
  messages,
  participants,
  activeMessageId,
  query,
  onQueryChange,
  author,
  onAuthorChange,
}: MessagePanelProps) {
  const normalizedQuery = query.trim().toLocaleLowerCase('zh-CN')
  const visibleMessages = messages.filter((message) => {
    const matchesAuthor = author === 'all' || message.author === author
    const matchesQuery = !normalizedQuery ||
      `${message.author} ${message.text} ${message.timestamp}`.toLocaleLowerCase('zh-CN').includes(normalizedQuery)
    return matchesAuthor && matchesQuery
  })

  return (
    <div className="message-panel">
      <div className="message-tools">
        <label className="search-field">
          <span>搜索原文</span>
          <div><Search size={17} /><input
            type="search"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="输入关键词、姓名或时间"
          /></div>
        </label>
        <label className="author-field">
          <span>参与者</span>
          <select value={author} onChange={(event) => onAuthorChange(event.target.value)}>
            <option value="all">全部参与者</option>
            {participants.map((participant) => (
              <option value={participant.name} key={participant.name}>{participant.name}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="result-count">显示 {visibleMessages.length} / {messages.length} 条消息</p>
      <div className="message-list">
        {visibleMessages.length === 0 ? (
          <div className="empty-state"><Search size={24} /><p>没有找到匹配消息，请更换关键词或参与者。</p></div>
        ) : visibleMessages.map((message) => (
          <article
            className={activeMessageId === message.id ? 'message-row traced' : 'message-row'}
            id={message.id}
            key={message.id}
          >
            <div className="message-number">M{String(message.index).padStart(3, '0')}</div>
            <div className="message-body">
              <div className="message-byline"><strong>{message.author}</strong><time>{message.timestamp}</time></div>
              <p>{message.text}</p>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
