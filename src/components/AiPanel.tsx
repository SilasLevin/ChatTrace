import { LoaderCircle, RotateCcw, Sparkles } from 'lucide-react'
import type { AnalysisEngine } from '@/types/chat'

type AiPanelProps = {
  baseUrl: string
  model: string
  keyConfigured: boolean | null
  statusError: string
  engine: AnalysisEngine
  busy: boolean
  error: string
  warnings: string[]
  onBaseUrlChange: (value: string) => void
  onModelChange: (value: string) => void
  onAnalyze: () => void
  onShowRules: () => void
}

export function AiPanel(props: AiPanelProps) {
  const isDesktop = new URLSearchParams(window.location.search).has('desktop')
  const status = props.keyConfigured === null
    ? '正在检查本机配置'
    : props.keyConfigured
      ? '本机 Key 已配置'
      : isDesktop ? '请在 AI配置.txt 配置 Key' : '请在本机 .env 配置 Key'

  return (
    <section className="ai-panel" aria-labelledby="ai-title">
      <div className="ai-heading">
        <div>
          <h3 id="ai-title"><Sparkles size={20} />本机 AI 总结</h3>
          <p>点击后才发送当前记录给模型服务商；API Key 仅由本机服务读取。</p>
        </div>
        <span className={props.keyConfigured ? 'ai-status ready' : 'ai-status'}>{status}</span>
      </div>
      <div className="ai-controls">
        <label>
          <span>模型接口地址</span>
          <input
            type="url"
            value={props.baseUrl}
            onChange={(event) => props.onBaseUrlChange(event.target.value)}
            disabled={props.busy}
            spellCheck={false}
            autoComplete="off"
          />
        </label>
        <label>
          <span>模型名称</span>
          <input
            value={props.model}
            onChange={(event) => props.onModelChange(event.target.value)}
            disabled={props.busy}
            spellCheck={false}
            autoComplete="off"
          />
        </label>
        <div className="ai-actions">
          <button
            className="button button-dark"
            type="button"
            onClick={props.onAnalyze}
            disabled={props.busy || props.keyConfigured !== true}
          >
            {props.busy ? <LoaderCircle className="spin" size={17} /> : <Sparkles size={17} />}
            {props.busy ? '正在调用 AI' : 'AI 总结当前记录'}
          </button>
          {props.engine === 'ai' && (
            <button className="button button-plain" type="button" onClick={props.onShowRules} disabled={props.busy}>
              <RotateCcw size={16} />查看本地规则结果
            </button>
          )}
        </div>
      </div>
      <p className="ai-privacy">
        {isDesktop
          ? 'Key 只从程序同目录的 AI配置.txt 或 .env 读取，不会显示在网页中；修改后重启软件。'
          : '不会显示或保存 Key。静态打开 dist 不包含 AI 服务，请通过 npm run dev 或 npm run preview 启动。'}
      </p>
      {props.statusError && <p className="ai-error" role="status">{props.statusError}</p>}
      {props.error && <p className="ai-error" role="alert">{props.error} 当前显示本地规则结果，未伪装成 AI 成功。</p>}
      {props.engine === 'ai' && props.warnings.length > 0 && (
        <ul className="ai-warnings" aria-label="AI 结果警告">
          {props.warnings.map((warning, index) => <li key={`${index}-${warning}`}>{warning}</li>)}
        </ul>
      )}
    </section>
  )
}
