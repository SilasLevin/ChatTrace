import { CornerDownRight } from 'lucide-react'
import { messageNumber } from '@/lib/analyzer'

type EvidenceLinksProps = {
  ids: string[]
  onTrace: (messageId: string) => void
}

export function EvidenceLinks({ ids, onTrace }: EvidenceLinksProps) {
  return (
    <div className="evidence-links" aria-label="查看结论来源">
      <span className="evidence-caption"><CornerDownRight size={14} />来源</span>
      {ids.map((id) => {
        const number = messageNumber(id)
        return (
          <button
            className="evidence-link"
            key={id}
            type="button"
            onClick={() => onTrace(id)}
            aria-label={`定位到原始消息 M${String(number).padStart(3, '0')}`}
          >
            M{String(number).padStart(3, '0')}
          </button>
        )
      })}
    </div>
  )
}
