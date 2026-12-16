import { useState } from 'react'
import { api, downloadCsv, errorMessage, json, statusLabel, type Questionnaire, type StatisticsReport } from './api'

const reportPath = '/admin/questionnaires/statistics/'
const percent = new Intl.NumberFormat('zh-CN', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 })

function showAccuracy(value: number | null) {
  return value === null ? '—' : percent.format(value)
}

export function StatisticsPanel({ questionnaires, loading }: { questionnaires: Questionnaire[]; loading: boolean }) {
  const [selected, setSelected] = useState<string[]>([])
  const [report, setReport] = useState<StatisticsReport | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ids = questionnaires.filter(item => selected.includes(item.id)).map(item => item.id)
  const locked = loading || busy

  function choose(next: string[]) {
    setSelected(next)
    setReport(null)
    setError('')
  }

  async function perform(action: () => Promise<void>) {
    setError('')
    setBusy(true)
    try { await action() }
    catch (error) { setError(errorMessage(error)) }
    finally { setBusy(false) }
  }

  function viewReport() {
    void perform(async () => {
      setReport(null)
      setReport(await api<StatisticsReport>(reportPath + 'report', json('POST', { questionnaireIds: ids })))
    })
  }

  function exportReport(questionnaireIds: string[], title?: string) {
    const safeTitle = title?.replace(/[<>:"/\\|?*\p{Cc}]/gu, '_').slice(0, 80).trim()
    const filename = safeTitle ? '问卷统计-' + safeTitle + '.csv' : '问卷统计.csv'
    void perform(() => downloadCsv(reportPath + 'export', json('POST', { questionnaireIds }), filename))
  }

  return <>
    <h1>结果统计</h1>
    {error && <p className="feedback error" role="alert">{error}</p>}
    <section className="panel compact" aria-label="选择问卷">
      <div className="actions">
        <button type="button" className="secondary" disabled={locked || ids.length === questionnaires.length} onClick={() => choose(questionnaires.map(item => item.id))}>全选</button>
        <button type="button" className="secondary" disabled={locked || ids.length === 0} onClick={() => choose([])}>清空选择</button>
        <span className="muted" aria-live="polite">已选 {ids.length} 份问卷</span>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>问卷</th><th>状态</th><th>操作</th></tr></thead>
          <tbody>
            {questionnaires.map(item => <tr key={item.id} data-testid={'stats-choice-' + item.id}>
              <th scope="row"><label className="check"><input type="checkbox" disabled={locked} checked={selected.includes(item.id)}
                onChange={event => choose(event.target.checked ? [...ids, item.id] : ids.filter(id => id !== item.id))} />{item.title}</label></th>
              <td><span className={'status ' + item.status.toLowerCase()}>{statusLabel[item.status]}</span></td>
              <td><button type="button" className="link-button" disabled={locked} onClick={() => exportReport([item.id], item.title)}>导出 CSV</button></td>
            </tr>)}
            {questionnaires.length === 0 && <tr><td className="empty" colSpan={3}>{loading ? '正在加载…' : '还没有问卷。'}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="actions">
        <button type="button" className="primary" disabled={locked || ids.length === 0} onClick={viewReport}>查看统计</button>
        <button type="button" className="secondary" disabled={locked || ids.length === 0} onClick={() => exportReport(ids)}>导出所选 CSV</button>
      </div>
    </section>
    {report && <>
      <section className="panel compact" aria-label="所选问卷汇总">
        <h2>总体正确率 {showAccuracy(report.overall.accuracy)}</h2>
        <p className="muted">答对 {report.overall.correct} 次 · 答错 {report.overall.incorrect} 次 · 共作答 {report.overall.total} 次</p>
      </section>
      {report.questionnaires.map(item => <section key={item.id} className="panel compact" aria-label={item.title} data-testid={'stats-result-' + item.id}>
        <h2>{item.title}</h2>
        <p className="muted">问卷正确率 {showAccuracy(item.summary.accuracy)} · 答对 {item.summary.correct} 次 · 答错 {item.summary.incorrect} 次</p>
        <div className="table-wrap">
          <table>
            <thead><tr><th>题目</th><th>答对人数</th><th>答错人数</th><th>正确率</th></tr></thead>
            <tbody>{item.rows.map(row => <tr key={row.position}>
              <th scope="row">第 {row.position} 题</th><td>{row.correct}</td><td>{row.incorrect}</td><td>{showAccuracy(row.accuracy)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>)}
    </>}
  </>
}
