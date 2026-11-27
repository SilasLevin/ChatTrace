import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronRight,
  Download,
  FileText,
  FileUp,
  Link2,
  LockKeyhole,
  Network,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react'
import { AiPanel } from '@/components/AiPanel'
import { InsightsPanel } from '@/components/InsightsPanel'
import { MessagePanel } from '@/components/MessagePanel'
import { ReminderPanel } from '@/components/ReminderPanel'
import { TaskBoard } from '@/components/TaskBoard'
import { SAMPLE_CHAT, SAMPLE_FILE_NAME } from '@/data/sampleChat'
import { analyzeWithAi, getAiStatus } from '@/lib/ai'
import type { AiSettings } from '@/lib/ai'
import { analyzeChat, parseChat } from '@/lib/analyzer'
import {
  buildHtmlReport,
  buildMarkdownReport,
  downloadText,
  reportFileName,
} from '@/lib/report'
import type { AnalysisResult, TaskStatus } from '@/types/chat'
import '../App.css'

type WorkspaceTab = 'summary' | 'tasks' | 'messages'

const STATUS_STORAGE_KEY = 'chattrace-task-status-v1'

function loadStatusOverrides(): Record<string, TaskStatus> {
  try {
    const saved = window.localStorage.getItem(STATUS_STORAGE_KEY)
    return saved ? JSON.parse(saved) as Record<string, TaskStatus> : {}
  } catch {
    return {}
  }
}

export default function Home() {
  const [activeRaw, setActiveRaw] = useState(SAMPLE_CHAT)
  const [draft, setDraft] = useState(SAMPLE_CHAT)
  const [draftName, setDraftName] = useState(SAMPLE_FILE_NAME)
  const [sourceName, setSourceName] = useState(SAMPLE_FILE_NAME)
  const [importerOpen, setImporterOpen] = useState(false)
  const [inputError, setInputError] = useState('')
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('summary')
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null)
  const [messageQuery, setMessageQuery] = useState('')
  const [authorFilter, setAuthorFilter] = useState('all')
  const [toast, setToast] = useState('')
  const [statusOverrides, setStatusOverrides] = useState<Record<string, TaskStatus>>(loadStatusOverrides)
  const [aiAnalysis, setAiAnalysis] = useState<AnalysisResult | null>(null)
  const [aiSettings, setAiSettings] = useState<AiSettings>({ baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash' })
  const [keyConfigured, setKeyConfigured] = useState<boolean | null>(null)
  const [aiStatusError, setAiStatusError] = useState('')
  const [aiError, setAiError] = useState('')
  const [aiBusy, setAiBusy] = useState(false)
  const aiController = useRef<AbortController | null>(null)

  const localAnalysis = useMemo(() => analyzeChat(activeRaw), [activeRaw])
  const analysis = aiAnalysis ?? localAnalysis
  const tasks = useMemo(
    () => analysis.tasks.map((task) => ({
      ...task,
      status: statusOverrides[task.id] ?? task.status,
    })),
    [analysis.tasks, statusOverrides],
  )
  const isSample = activeRaw === SAMPLE_CHAT

  useEffect(() => {
    try {
      window.localStorage.setItem(STATUS_STORAGE_KEY, JSON.stringify(statusOverrides))
    } catch {
      // The app remains functional when browser storage is unavailable.
    }
  }, [statusOverrides])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2400)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    const controller = new AbortController()
    getAiStatus(controller.signal).then((status) => {
      setKeyConfigured(status.configured)
      setAiSettings({ baseUrl: status.baseUrl, model: status.model })
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      setKeyConfigured(false)
      setAiStatusError(error instanceof Error ? error.message : '无法读取本机 AI 配置。')
    })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const activeRequests = aiController
    return () => activeRequests.current?.abort()
  }, [])

  function clearAiResult() {
    aiController.current?.abort()
    setAiAnalysis(null)
    setAiError('')
    setAiBusy(false)
  }

  function scrollToWorkbench() {
    document.getElementById('workbench')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const handleTrace = useCallback((messageId: string) => {
    setActiveTab('messages')
    setMessageQuery('')
    setAuthorFilter('all')
    setActiveMessageId(messageId)
    window.setTimeout(() => {
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      document.getElementById(messageId)?.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'center',
      })
    }, 100)
  }, [])

  function handleFile(file: File | undefined) {
    if (!file) return
    if (file.size > 1024 * 1024) {
      setInputError('文件超过 1 MB，请先拆分聊天记录再导入。')
      return
    }
    file.text().then((text) => {
      setDraft(text)
      setDraftName(file.name)
      setInputError('')
    }).catch(() => setInputError('文件读取失败，请改用 UTF-8 编码的文本文件。'))
  }

  function runAnalysis() {
    if (!draft.trim()) {
      setInputError('请先粘贴聊天记录或选择文本文件。')
      return
    }
    if (parseChat(draft).length === 0) {
      setInputError('未识别到有效消息。请使用“[时间] 姓名：内容”或“姓名：内容”的格式。')
      return
    }
    clearAiResult()
    setActiveRaw(draft)
    setSourceName(draftName)
    setImporterOpen(false)
    setInputError('')
    setActiveTab('summary')
    setActiveMessageId(null)
    setToast('记录已在本地完成整理')
  }

  function loadSample() {
    clearAiResult()
    setDraft(SAMPLE_CHAT)
    setDraftName(SAMPLE_FILE_NAME)
    setActiveRaw(SAMPLE_CHAT)
    setSourceName(SAMPLE_FILE_NAME)
    setImporterOpen(false)
    setInputError('')
    setActiveTab('summary')
    setActiveMessageId(null)
    setToast('已载入虚拟演示记录')
  }

  async function runAiAnalysis() {
    if (!aiSettings.baseUrl.trim() || !aiSettings.model.trim()) {
      setAiError('请先填写完整的模型接口地址和模型名称。')
      return
    }
    aiController.current?.abort()
    const controller = new AbortController()
    aiController.current = controller
    setAiBusy(true)
    setAiError('')
    try {
      const result = await analyzeWithAi(localAnalysis, aiSettings, controller.signal)
      if (controller.signal.aborted) return
      setAiAnalysis(result)
      setActiveTab('summary')
      setActiveMessageId(null)
      setToast('AI 结果已通过来源校验，请继续结合原文复核')
    } catch (error) {
      if (controller.signal.aborted) return
      setAiAnalysis(null)
      setAiError(error instanceof Error ? error.message : 'AI 分析失败。')
    } finally {
      if (aiController.current === controller) setAiBusy(false)
    }
  }

  function showRules() {
    clearAiResult()
    setToast('已返回本地规则结果')
  }

  function changeTaskStatus(taskId: string, status: TaskStatus) {
    setStatusOverrides((current) => ({ ...current, [taskId]: status }))
    setToast('任务状态已保存在当前浏览器')
  }

  function exportHtml() {
    downloadText(
      reportFileName('html'),
      buildHtmlReport(analysis, tasks),
      'text/html;charset=utf-8',
    )
    setToast('HTML 行动报告已导出')
  }

  function exportMarkdown() {
    downloadText(
      reportFileName('md'),
      buildMarkdownReport(analysis, tasks),
      'text/markdown;charset=utf-8',
    )
    setToast('Markdown 行动报告已导出')
  }

  function downloadSample() {
    downloadText(SAMPLE_FILE_NAME, SAMPLE_CHAT, 'text/plain;charset=utf-8')
    setToast('演示记录已下载')
  }

  const previewDecision = analysis.insights.find((item) => item.kind === 'decision')
  const previewTask = tasks[0]

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="brand" href="#top" aria-label="ChatTrace 返回顶部">
          <Network size={25} strokeWidth={1.8} />
          <span>ChatTrace<small>群聊行动工作台</small></span>
        </a>
        <nav className="main-nav" aria-label="主导航">
          <a href="#workbench">工作台</a>
          <a href="#method">方法说明</a>
        </nav>
        <button className="button button-dark header-export" type="button" onClick={exportHtml}>
          <Download size={17} />导出报告
        </button>
      </header>

      <main id="top">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <div className="prototype-status"><span />本地规则＋可选本机 AI · 可验证原型</div>
            <h1 id="hero-title">群聊很长，<br /><span>行动要有出处。</span></h1>
            <p className="hero-lead">
              ChatTrace 将分散的聊天记录整理成议题、决策与待办。每条结论都能回到原始消息，让团队少一点翻找，多一点确定。
            </p>
            <div className="hero-actions">
              <button className="button button-primary" type="button" onClick={scrollToWorkbench}>
                开始整理记录<ArrowDown size={18} />
              </button>
              <a className="text-link" href="#method">查看提取逻辑<ArrowRight size={17} /></a>
            </div>
            <ul className="hero-assurances" aria-label="产品特点">
              <li><Check size={15} />原文证据绑定</li>
              <li><Check size={15} />任务本地保存</li>
              <li><Check size={15} />报告完整导出</li>
            </ul>
          </div>

          <div className="hero-visual" aria-label="群聊结论回溯示意">
            <div className="preview-heading">
              <div><span className="live-dot" />当前演示</div>
              <span>校园创新项目组</span>
            </div>
            <div className="preview-chat">
              {analysis.messages.slice(1, 4).map((message) => (
                <div className="preview-message" key={message.id}>
                  <span>{message.author}</span>
                  <p>{message.text}</p>
                </div>
              ))}
            </div>
            <div className="preview-connector"><Link2 size={18} /><span>从讨论中提取，并保留出处</span></div>
            <div className="preview-output">
              <span className="output-label">决策候选</span>
              <h2>{previewDecision?.title ?? '等待识别团队决策'}</h2>
              <div className="output-footer">
                <span>{previewTask ? `已同步提取 ${tasks.length} 项行动任务` : '等待提取任务'}</span>
                {previewDecision && (
                  <button type="button" onClick={() => handleTrace(previewDecision.evidenceIds[0])}>
                    回到原文<ArrowRight size={15} />
                  </button>
                )}
              </div>
            </div>
            <p className="preview-disclaimer">演示消息均为虚构，仅用于验证提取与回溯流程。</p>
          </div>
        </section>

        <section className="workbench" id="workbench" aria-labelledby="workbench-title">
          <div className="section-heading">
            <div>
              <span className="section-label">实际工作台</span>
              <h2 id="workbench-title">从记录到行动，<br />只保留可核对的结果。</h2>
            </div>
            <p>可以使用透明的中文分词与规则提取，也可以主动调用本机配置的 AI。两种结果都保留原文来源，仍需结合上下文复核。</p>
          </div>

          <div className="source-bar">
            <div className="source-info">
              <FileText size={22} />
              <div>
                <strong>{sourceName}</strong>
                <span>{isSample ? '虚拟演示数据' : '用户导入数据'} · {analysis.messages.length} 条消息 · {analysis.participants.length} 位参与者</span>
              </div>
            </div>
            <div className="source-actions">
              <button className="button button-outline" type="button" onClick={() => setImporterOpen((open) => !open)} aria-expanded={importerOpen}>
                <FileUp size={17} />{importerOpen ? '收起导入' : '导入记录'}
              </button>
              <button className="button button-primary" type="button" onClick={exportHtml}>
                <Download size={17} />导出 HTML 报告
              </button>
              <button className="button button-plain" type="button" onClick={exportMarkdown}>
                Markdown
              </button>
            </div>
          </div>

          {importerOpen && (
            <div className="importer" id="importer-panel">
              <div className="importer-heading">
                <div><h3>导入新的聊天记录</h3><p>本地规则不会上传记录；只有点击“AI 总结当前记录”才会发送给模型服务商。</p></div>
                <button className="icon-button" type="button" onClick={() => setImporterOpen(false)} aria-label="关闭导入面板"><X size={20} /></button>
              </div>
              <div className="import-grid">
                <label className="chat-input-label">
                  <span>粘贴聊天记录</span>
                  <textarea
                    value={draft}
                    onChange={(event) => {
                      setDraft(event.target.value)
                      setDraftName('粘贴的聊天记录')
                      setInputError('')
                    }}
                    spellCheck={false}
                    aria-describedby="format-help input-error"
                  />
                </label>
                <div className="file-import-area">
                  <label className="file-label">
                    <span>或选择文本文件</span>
                    <input
                      type="file"
                      accept=".txt,.md,.log,text/plain,text/markdown"
                      onChange={(event) => handleFile(event.target.files?.[0])}
                    />
                  </label>
                  <p id="format-help">支持 .txt、.md、.log，单文件不超过 1 MB。推荐每行一条消息，最多读取 2000 条。</p>
                  <code>[2026-11-20 19:30] 林悦：今晚十点前完成访谈。</code>
                  <code>林悦：没有时间的消息也可以解析。</code>
                  <button className="download-sample" type="button" onClick={downloadSample}>
                    <Download size={15} />下载演示记录
                  </button>
                </div>
              </div>
              {inputError && <p className="input-error" id="input-error" role="alert">{inputError}</p>}
              <div className="importer-actions">
                <button className="button button-primary" type="button" onClick={runAnalysis}>分析记录<ArrowRight size={17} /></button>
                <button className="button button-outline" type="button" onClick={loadSample}><RotateCcw size={16} />载入演示</button>
                <button className="button button-plain" type="button" onClick={() => setImporterOpen(false)}>取消</button>
              </div>
            </div>
          )}

          <AiPanel
            baseUrl={aiSettings.baseUrl}
            model={aiSettings.model}
            keyConfigured={keyConfigured}
            statusError={aiStatusError}
            engine={analysis.engine}
            busy={aiBusy}
            error={aiError}
            warnings={analysis.warnings}
            onBaseUrlChange={(baseUrl) => setAiSettings((current) => ({ ...current, baseUrl }))}
            onModelChange={(model) => setAiSettings((current) => ({ ...current, model }))}
            onAnalyze={runAiAnalysis}
            onShowRules={showRules}
          />

          <ReminderPanel
            datasetId={analysis.datasetId}
            messages={analysis.messages}
            onTrace={handleTrace}
          />

          <div className="analysis-notice">
            <ShieldCheck size={19} />
            <span>{analysis.engine === 'ai' ? `AI（${analysis.model}）` : '本地规则'}耗时 {analysis.processingMs} ms，结论来源绑定率 {analysis.coverage}%。</span>
            <span>来源绑定不代表语义准确，请抽查原文。</span>
          </div>

          <div className="workspace-layout">
            <div className="main-panel">
              <div className="panel-tabs" role="tablist" aria-label="分析结果视图">
                <button type="button" role="tab" aria-selected={activeTab === 'summary'} className={activeTab === 'summary' ? 'active' : ''} onClick={() => setActiveTab('summary')}>
                  摘要与风险<span>{analysis.insights.length}</span>
                </button>
                <button type="button" role="tab" aria-selected={activeTab === 'tasks'} className={activeTab === 'tasks' ? 'active' : ''} onClick={() => setActiveTab('tasks')}>
                  行动任务<span>{tasks.length}</span>
                </button>
                <button type="button" role="tab" aria-selected={activeTab === 'messages'} className={activeTab === 'messages' ? 'active' : ''} onClick={() => setActiveTab('messages')}>
                  原始消息<span>{analysis.messages.length}</span>
                </button>
              </div>
              <div className="panel-content" role="tabpanel">
                {activeTab === 'summary' && <InsightsPanel insights={analysis.insights} onTrace={handleTrace} />}
                {activeTab === 'tasks' && <TaskBoard tasks={tasks} onStatusChange={changeTaskStatus} onTrace={handleTrace} />}
                {activeTab === 'messages' && (
                  <MessagePanel
                    messages={analysis.messages}
                    participants={analysis.participants}
                    activeMessageId={activeMessageId}
                    query={messageQuery}
                    onQueryChange={setMessageQuery}
                    author={authorFilter}
                    onAuthorChange={setAuthorFilter}
                  />
                )}
              </div>
            </div>

            <aside className="side-panel" aria-label="记录概览">
              <section className="side-section overview-section">
                <h3>记录概览</h3>
                <dl className="overview-list">
                  <div><dt>发言消息</dt><dd>{analysis.messages.length}</dd></div>
                  <div><dt>决策候选</dt><dd>{analysis.insights.filter((item) => item.kind === 'decision').length}</dd></div>
                  <div><dt>风险提示</dt><dd>{analysis.insights.filter((item) => item.kind === 'risk').length}</dd></div>
                  <div><dt>行动任务</dt><dd>{tasks.length}</dd></div>
                </dl>
              </section>
              <section className="side-section">
                <h3>参与者</h3>
                <div className="participant-list">
                  {analysis.participants.map((participant) => (
                    <div key={participant.name}>
                      <span>{participant.name}</span>
                      <span>{participant.count} 条</span>
                    </div>
                  ))}
                </div>
              </section>
              <section className="side-section">
                <h3>高频词</h3>
                <div className="keyword-cloud">
                  {analysis.keywords.map((keyword) => <span key={keyword.text}>{keyword.text}</span>)}
                </div>
              </section>
              <section className="side-section privacy-section">
                <LockKeyhole size={19} />
                <h3>{analysis.engine === 'ai' ? '本次已调用 AI' : '本地规则不上传'}</h3>
                <p>{analysis.engine === 'ai'
                  ? `当前记录已发送给 ${analysis.model} 的模型服务商；API Key 未进入网页。`
                  : '当前结果在本地生成。任务与提醒设置仅保存在此浏览器，清除浏览器数据后会移除。'}</p>
              </section>
            </aside>
          </div>
        </section>

        <section className="method-section" id="method" aria-labelledby="method-title">
          <div className="method-intro">
            <span className="section-label">方法与边界</span>
            <h2 id="method-title">规则可以简单，<br />证据不能缺席。</h2>
            <p>ChatTrace 的重点不是替团队作决定，而是缩短“翻记录—找结论—追任务”的路径，让整理结果可以被质疑、被核对、被修正。</p>
          </div>
          <div className="process-line" aria-label="处理流程">
            <div><strong>解析</strong><span>时间、作者、消息</span></div>
            <ChevronRight size={20} />
            <div><strong>提取</strong><span>议题、决策、风险</span></div>
            <ChevronRight size={20} />
            <div><strong>回溯</strong><span>结论绑定原消息</span></div>
            <ChevronRight size={20} />
            <div><strong>行动</strong><span>负责人、时间、状态</span></div>
          </div>
          <div className="method-details">
            <details>
              <summary>支持哪些 QQ／微信聊天记录？</summary>
              <p>请先导出并选择一位联系人或一个群聊，再粘贴记录或导入 .txt、.md、.log 文件。支持“[时间] 姓名：内容”和“姓名：内容”，连续多行文本会并入上一条消息；复杂格式需先整理。当前版本不登录 QQ／微信，也不同步后台消息。</p>
            </details>
            <details>
              <summary>它与大模型总结有什么区别？</summary>
              <p>本地规则使用中文分词、议题词组、职责和时间表达，记录不出本机。可选 AI 由本机服务端保管 Key，并调用你配置的模型；只有主动点击后才发送当前记录。两种方式都可能误判，来源编号也需要人工核对。</p>
            </details>
            <details>
              <summary>导出的报告包含什么？</summary>
              <p>HTML 与 Markdown 报告均包含议题、决策候选、风险、任务状态、来源编号和完整原始消息索引。HTML 报告可直接打开，也可在浏览器中打印为 PDF。</p>
            </details>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div><Network size={21} /><strong>ChatTrace</strong><span>学生创新原型 · 版本 0.1.0</span></div>
        <a href="#top">返回顶部<ArrowUp size={15} /></a>
      </footer>

      {toast && <div className="toast" role="status"><Check size={17} />{toast}</div>}
    </div>
  )
}
