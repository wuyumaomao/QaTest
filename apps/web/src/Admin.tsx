import { useEffect, useState, type FormEvent } from 'react'
import { api, errorMessage, json, statusLabel, type Managed, type Statistics, type Tester } from './api'

type Tab = 'questionnaires' | 'users' | 'statistics'

export function Admin() {
  const [tab, setTab] = useState<Tab>('questionnaires')
  const [testers, setTesters] = useState<Tester[]>([])
  const [questionnaires, setQuestionnaires] = useState<Managed[]>([])
  const [file, setFile] = useState<File | null>(null)
  const [assignment, setAssignment] = useState<{ id: string; title: string; userIds: string[] } | null>(null)
  const [reset, setReset] = useState<Tester | null>(null)
  const [statistics, setStatistics] = useState<Statistics | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(true)

  async function load() {
    const [users, items] = await Promise.all([api<Tester[]>('/admin/users'), api<Managed[]>('/admin/questionnaires')])
    setTesters(users.filter(user => user.role === 'TESTER'))
    setQuestionnaires(items)
  }

  useEffect(() => {
    const request = new AbortController()
    const init = { signal: request.signal }
    void Promise.all([api<Tester[]>('/admin/users', init), api<Managed[]>('/admin/questionnaires', init)])
      .then(([users, items]) => { setTesters(users.filter(user => user.role === 'TESTER')); setQuestionnaires(items) })
      .catch(error => { if (!request.signal.aborted) setError(errorMessage(error)) })
      .finally(() => { if (!request.signal.aborted) setBusy(false) })
    return () => request.abort()
  }, [])

  function switchTab(next: Tab) {
    setTab(next); setError(''); setNotice(''); setAssignment(null); setReset(null)
  }

  async function perform(action: () => Promise<void>, success = '') {
    setBusy(true); setError(''); setNotice('')
    try { await action(); setNotice(success) }
    catch (error) { setError(errorMessage(error)) }
    finally { setBusy(false) }
  }

  function importBank(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file) return
    const form = event.currentTarget
    const data = new FormData()
    data.set('file', file)
    void perform(async () => {
      await api('/admin/questionnaires/import', { method: 'POST', body: data })
      form.reset(); setFile(null); await load()
    }, '题库已导入为草稿')
  }

  function saveUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    void perform(async () => {
      const password = data.get('password')
      if (reset) {
        await api('/admin/users/' + reset.id + '/password', json('POST', { password }))
        setReset(null)
      } else {
        await api('/admin/users', json('POST', { username: data.get('username'), password }))
      }
      form.reset(); await load()
    }, reset ? '密码已重置' : '测试账号已创建')
  }

  async function viewStats(id: string) {
    setStatistics(null)
    if (id) await perform(async () => setStatistics(await api<Statistics>('/admin/questionnaires/' + id + '/statistics')))
  }

  return <section className="workspace">
    <nav className="sections" aria-label="后台菜单">
      <button aria-pressed={tab === 'questionnaires'} onClick={() => switchTab('questionnaires')}>问卷管理</button>
      <button aria-pressed={tab === 'statistics'} onClick={() => switchTab('statistics')}>结果统计</button>
      <button aria-pressed={tab === 'users'} onClick={() => switchTab('users')}>账号管理</button>
    </nav>
    <div className="workspace-body">
      {error && <p className="feedback error" role="alert">{error}</p>}
      {notice && <p className="feedback success" role="status">{notice}</p>}
      {tab === 'questionnaires' && <>
        <h1>问卷管理</h1>
        <form className="panel compact" onSubmit={importBank}>
          <h2>导入题库</h2>
          <p className="muted">上传包含 JSON 或 XML 清单和题图的 ZIP 文件。</p>
          <div className="actions"><input aria-label="题库 ZIP 文件" type="file" accept=".zip,application/zip" onChange={event => setFile(event.target.files?.[0] ?? null)} required /><button className="primary" disabled={busy || !file}>导入题库</button></div>
        </form>
        {assignment && <form className="panel compact" onSubmit={event => {
          event.preventDefault()
          void perform(async () => {
            await api('/admin/questionnaires/' + assignment.id + '/assignments', json('PUT', { userIds: assignment.userIds }))
            setAssignment(null); await load()
          }, '问卷分配已保存')
        }}>
          <h2>分配「{assignment.title}」</h2>
          {testers.length === 0 && <p className="muted">请先创建测试账号。</p>}
          <div className="choices">{testers.map(user => <label key={user.id} className="check"><input type="checkbox" checked={assignment.userIds.includes(user.id)} onChange={event => {
            const checked = event.target.checked
            setAssignment({ ...assignment, userIds: checked ? [...assignment.userIds, user.id] : assignment.userIds.filter(id => id !== user.id) })
          }} />{user.username}{!user.isActive && '（已停用）'}</label>)}</div>
          <div className="actions"><button className="primary" disabled={busy}>保存分配</button><button type="button" className="secondary" onClick={() => setAssignment(null)}>取消</button></div>
        </form>}
        <div className="panel table-wrap"><table><thead><tr><th>问卷</th><th>状态</th><th>题数</th><th>已分配</th><th>操作</th></tr></thead><tbody>
          {questionnaires.map(item => <tr key={item.id} data-testid={'questionnaire-' + item.id}><th scope="row">{item.title}</th><td><span className={'status ' + item.status.toLowerCase()}>{statusLabel[item.status]}</span></td><td>{item._count.questions}</td><td>{item.assignments.length} 人</td><td><div className="actions">
            <button className="link-button" onClick={() => setAssignment({ id: item.id, title: item.title, userIds: item.assignments.map(entry => entry.userId) })}>分配账号</button>
            <button disabled={busy} className="link-button" onClick={() => void perform(async () => {
              await api('/admin/questionnaires/' + item.id + '/status', json('PUT', { status: item.status === 'PUBLISHED' ? 'CLOSED' : 'PUBLISHED' })); await load()
            }, item.status === 'PUBLISHED' ? '问卷已关闭' : '问卷已发布')}>{item.status === 'PUBLISHED' ? '关闭' : '发布'}</button>
          </div></td></tr>)}
          {questionnaires.length === 0 && <tr><td colSpan={5} className="empty">{busy ? '正在加载…' : '还没有问卷。上传题库即可创建。'}</td></tr>}
        </tbody></table></div>
      </>}
      {tab === 'users' && <>
        <h1>账号管理</h1>
        <form className="panel compact" key={reset?.id ?? 'new'} onSubmit={saveUser}>
          <h2>{reset ? '重置 ' + reset.username + ' 的密码' : '创建测试账号'}</h2>
          <div className="actions form-grid">
            {!reset && <label>账号<input name="username" type="text" maxLength={100} required /></label>}
            <label>{reset ? '新密码' : '初始密码'}<input name="password" type="password" minLength={12} maxLength={256} placeholder="至少 12 个字符" autoComplete="new-password" required /></label>
            <button className="primary" disabled={busy}>{reset ? '保存密码' : '创建账号'}</button>
            {reset && <button className="secondary" type="button" onClick={() => setReset(null)}>取消</button>}
          </div>
        </form>
        <div className="panel table-wrap"><table><thead><tr><th>账号</th><th>状态</th><th>操作</th></tr></thead><tbody>
          {testers.map(user => <tr key={user.id}><th scope="row">{user.username}</th><td>{user.isActive ? '启用' : '停用'}</td><td><div className="actions">
            <button className="link-button" onClick={() => setReset(user)}>重置密码</button>
            <button disabled={busy} className="link-button" onClick={() => void perform(async () => { await api('/admin/users/' + user.id + '/status', json('PATCH', { isActive: !user.isActive })); await load() }, user.isActive ? '账号已停用' : '账号已启用')}>{user.isActive ? '停用' : '启用'}</button>
          </div></td></tr>)}
          {testers.length === 0 && <tr><td colSpan={3} className="empty">还没有测试账号</td></tr>}
        </tbody></table></div>
      </>}
      {tab === 'statistics' && <>
        <h1>结果统计</h1>
        <div className="panel compact"><label>选择问卷<select value={statistics?.id ?? ''} disabled={busy} onChange={event => void viewStats(event.target.value)}><option value="">请选择</option>{questionnaires.map(item => <option value={item.id} key={item.id}>{item.title}</option>)}</select></label></div>
        {statistics && <div className="panel table-wrap"><table><thead><tr><th>题目</th><th>答对人数</th><th>答错人数</th></tr></thead><tbody>
          {statistics.rows.map(row => <tr key={row.position}><th scope="row">第 {row.position} 题</th><td>{row.correct}</td><td>{row.incorrect}</td></tr>)}
        </tbody></table></div>}
      </>}
    </div>
  </section>
}
