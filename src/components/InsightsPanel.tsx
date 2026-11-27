import { CheckCircle2, MessagesSquare, TriangleAlert } from 'lucide-react'
import { EvidenceLinks } from '@/components/EvidenceLinks'
import type { Insight, InsightKind } from '@/types/chat'

const KIND_META = {
  topic: { title: '核心议题', icon: MessagesSquare, className: 'topic' },
  decision: { title: '决策候选', icon: CheckCircle2, className: 'decision' },
  risk: { title: '风险与约束', icon: TriangleAlert, className: 'risk' },
} as const

type InsightsPanelProps = {
  insights: Insight[]
  onTrace: (messageId: string) => void
}

export function InsightsPanel({ insights, onTrace }: InsightsPanelProps) {
  return (
    <div className="insights-panel">
      {(Object.keys(KIND_META) as InsightKind[]).map((kind) => {
        const meta = KIND_META[kind]
        const items = insights.filter((item) => item.kind === kind)
        const Icon = meta.icon
        return (
          <section className={`insight-group ${meta.className}`} key={kind}>
            <div className="insight-group-heading">
              <span><Icon size={18} />{meta.title}</span>
              <span className="count-badge">{items.length}</span>
            </div>
            {items.length === 0 ? (
              <p className="empty-copy">本次记录中未提取到相关条目。</p>
            ) : (
              <div className="insight-list">
                {items.map((item) => (
                  <article className="insight-row" key={item.id}>
                    <h3>{item.title}</h3>
                    <p>{item.detail}</p>
                    <EvidenceLinks ids={item.evidenceIds} onTrace={onTrace} />
                  </article>
                ))}
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}
