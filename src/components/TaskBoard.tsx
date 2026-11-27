import { useMemo, useState } from 'react'
import { Check, ListTodo } from 'lucide-react'
import { EvidenceLinks } from '@/components/EvidenceLinks'
import { STATUS_LABELS } from '@/types/chat'
import type { ActionTask, TaskStatus } from '@/types/chat'

type TaskFilter = 'all' | TaskStatus

type TaskBoardProps = {
  tasks: ActionTask[]
  onStatusChange: (taskId: string, status: TaskStatus) => void
  onTrace: (messageId: string) => void
}

export function TaskBoard({ tasks, onStatusChange, onTrace }: TaskBoardProps) {
  const [filter, setFilter] = useState<TaskFilter>('all')
  const visibleTasks = useMemo(
    () => tasks.filter((task) => filter === 'all' || task.status === filter),
    [filter, tasks],
  )
  const completed = tasks.filter((task) => task.status === 'done').length
  const progress = tasks.length === 0 ? 0 : Math.round((completed / tasks.length) * 100)

  return (
    <div className="task-board">
      <div className="task-overview">
        <div>
          <span className="panel-kicker"><ListTodo size={17} />行动进度</span>
          <strong>{completed}<span> / {tasks.length} 项完成</span></strong>
        </div>
        <span className="progress-number">{progress}%</span>
      </div>
      <div className="progress-track" aria-label={`任务完成度 ${progress}%`}>
        <span style={{ transform: `scaleX(${progress / 100})` }} />
      </div>
      <div className="task-filters" aria-label="筛选任务状态">
        {(['all', 'todo', 'doing', 'done'] as TaskFilter[]).map((value) => (
          <button
            type="button"
            key={value}
            className={filter === value ? 'filter-chip active' : 'filter-chip'}
            onClick={() => setFilter(value)}
            aria-pressed={filter === value}
          >
            {value === 'all' ? `全部 ${tasks.length}` : STATUS_LABELS[value]}
          </button>
        ))}
      </div>
      <div className="task-list">
        {visibleTasks.length === 0 ? (
          <div className="empty-state">
            <Check size={24} />
            <p>{tasks.length === 0 ? '未识别到明确任务，可在原文中补充负责人和行动描述。' : '当前筛选条件下没有任务。'}</p>
          </div>
        ) : visibleTasks.map((task, index) => (
          <article className={`task-row status-${task.status}`} key={task.id}>
            <div className="task-index">{String(index + 1).padStart(2, '0')}</div>
            <div className="task-content">
              <h3>{task.title}</h3>
              <div className="task-meta">
                <span>负责人<strong>{task.owner}</strong></span>
                <span>时间<strong>{task.due}</strong></span>
              </div>
              <EvidenceLinks ids={task.evidenceIds} onTrace={onTrace} />
            </div>
            <label className="status-control">
              <span>状态</span>
              <select
                value={task.status}
                onChange={(event) => onStatusChange(task.id, event.target.value as TaskStatus)}
                aria-label={`修改任务“${task.title}”的状态`}
              >
                {(Object.keys(STATUS_LABELS) as TaskStatus[]).map((status) => (
                  <option value={status} key={status}>{STATUS_LABELS[status]}</option>
                ))}
              </select>
            </label>
          </article>
        ))}
      </div>
    </div>
  )
}
