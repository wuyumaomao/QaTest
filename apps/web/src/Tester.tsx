import { useEffect, useState } from 'react'
import { ApiError, api, errorMessage, json, statusLabel, type Assigned, type Option, type QuestionnaireDetail } from './api'

const options: Option[] = ['A', 'B', 'C', 'D']

export function Tester() {
  const [items, setItems] = useState<Assigned[]>([])
  const [detail, setDetail] = useState<QuestionnaireDetail | null>(null)
  const [position, setPosition] = useState(0)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [zoom, setZoom] = useState(false)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState('')
  const [imageError, setImageError] = useState(false)

  async function load() { setItems(await api<Assigned[]>('/questionnaires')) }
  useEffect(() => {
    const request = new AbortController()
    void api<Assigned[]>('/questionnaires', { signal: request.signal })
      .then(setItems)
      .catch(error => { if (!request.signal.aborted) setError(errorMessage(error)) })
      .finally(() => { if (!request.signal.aborted) setLoading(false) })
    return () => request.abort()
  }, [])

  async function open(id: string) {
    setBusy(true); setError(''); setSubmitted(''); setPosition(0); setImageError(false)
    try { setDetail(await api<QuestionnaireDetail>('/questionnaires/' + id)) }
    catch (error) { setError(errorMessage(error)) }
    finally { setBusy(false) }
  }

  const question = detail?.questions[position]
  const progress = detail ? detail.questions.filter(question => detail.draft[question.id]?.length === question.requiredChoices).length : 0
  const questionPath = detail && question ? '/questionnaires/' + detail.id + '/questions/' + question.id : ''
  const selected = question ? detail?.draft[question.id] ?? '' : ''

  async function answer(options: Option[]) {
    if (!detail || !question) return
    setDetail({ ...detail, draft: { ...detail.draft, [question.id]: options.join('') } })
    setBusy(true); setError('')
    try {
      await api(questionPath + '/answer', json('PUT', { options }))
    } catch (error) { setDetail(detail); setError(errorMessage(error)) }
    finally { setBusy(false) }
  }

  function choose(option: Option) {
    if (question?.requiredChoices === 1) {
      void answer([option])
      return
    }
    const next = options.filter(letter => letter === option ? !selected.includes(letter) : selected.includes(letter))
    void answer(next)
  }

  function navigate(index: number) { setPosition(index); setImageError(false); setError('') }

  async function submit() {
    if (!detail) return
    setBusy(true); setError('')
    try {
      await api('/questionnaires/' + detail.id + '/submit', { method: 'POST' })
      setSubmitted(detail.title); setDetail(null)
      await load()
    } catch (error) {
      if (error instanceof ApiError && error.missing.length) {
        const index = detail.questions.findIndex(question => question.position === error.missing[0])
        if (index >= 0) navigate(index)
      }
      setError(errorMessage(error))
    } finally { setBusy(false) }
  }

  if (detail && question) return <section className="taking">
    <button className="link-button back" disabled={busy} onClick={() => { setDetail(null); setError(''); void load().catch(error => setError(errorMessage(error))) }}>← 我的问卷</button>
    <div className="question-top"><h1>{detail.title}</h1><span>已答 {progress} / {detail.questions.length}</span></div>
    <progress aria-label="答题进度" max={detail.questions.length} value={progress} />
    <article className="panel question">
      <h2>第 {question.position} 题</h2>
      {imageError ? <p className="feedback error" role="alert">题图加载失败，请返回列表后重新进入。</p> :
        <button className="image-button" type="button" onClick={() => setZoom(true)} aria-label="放大题图">
          <img src={'/api' + questionPath + '/image'} alt={'第 ' + question.position + ' 题的题干及选项图'} onError={() => setImageError(true)} />
        </button>}
      <fieldset disabled={busy || imageError}><legend>{question.requiredChoices === 2 ? '请选择两个选项' : '选择一个答案'}</legend><div className="answer-options">
        {options.map(option => {
          const checked = selected.includes(option)
          return <label key={option} className={checked ? 'chosen' : ''}>
            <input type={question.requiredChoices === 2 ? 'checkbox' : 'radio'} name="answer" checked={checked}
              disabled={question.requiredChoices === 2 && selected.length === 2 && !checked} onChange={() => choose(option)} /> {option}
          </label>
        })}
      </div></fieldset>
      {error && <p className="feedback error" role="alert">{error}</p>}
      <div className="question-nav">
        <button className="secondary" disabled={busy || !position} onClick={() => navigate(position - 1)}>上一题</button>
        {position < detail.questions.length - 1 ? <button className="primary" disabled={busy} onClick={() => navigate(position + 1)}>下一题</button> :
          <button className="primary" disabled={busy} onClick={() => void submit()}>提交答卷</button>}
      </div>
    </article>
    {zoom && <dialog open className="image-dialog" onKeyDown={event => { if (event.key === 'Escape') setZoom(false) }}><button autoFocus className="secondary" onClick={() => setZoom(false)}>关闭大图</button><img src={'/api' + questionPath + '/image'} alt={'第 ' + question.position + ' 题大图'} /></dialog>}
  </section>

  return <section className="taking">
    <h1>我的问卷</h1>
    {submitted && <p className="feedback success" role="status">「{submitted}」已提交。</p>}
    {error && <p className="feedback error" role="alert">{error}</p>}
    {items.map(item => <article className="panel assigned" key={item.id}>
      <div><h2>{item.title}</h2><p className="muted">{item._count.questions} 道题 · {statusLabel[item.status]}{item.submissions.length > 0 && ' · 已提交'}</p></div>
      {item.status === 'PUBLISHED' && <button className="primary" disabled={busy} onClick={() => void open(item.id)}>{item.submissions.length ? '重做或继续' : '进入问卷'}</button>}
    </article>)}
    {items.length === 0 && <p className="panel empty">{loading ? '正在加载…' : '目前没有分配给你的问卷。'}</p>}
  </section>
}
