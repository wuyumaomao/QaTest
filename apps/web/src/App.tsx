import { useEffect, useState, type FormEvent } from 'react'
import { Admin } from './Admin'
import { Tester } from './Tester'
import { ApiError, api, errorMessage, json, type Account } from './api'
import './App.css'

export default function App() {
  const [user, setUser] = useState<Account | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const request = new AbortController()
    void api<Account>('/auth/me', { signal: request.signal }).then(setUser).catch(error => {
      if (!request.signal.aborted && !(error instanceof ApiError && error.status === 401)) setError(errorMessage(error))
    }).finally(() => { if (!request.signal.aborted) setLoading(false) })
    return () => request.abort()
  }, [])

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setError(''); setBusy(true)
    try {
      const result = await api<{ user: Account }>('/auth/login', json('POST', { username: fields.get('username'), password: fields.get('password') }))
      setUser(result.user)
    } catch (error) { setError(errorMessage(error)) }
    finally { setBusy(false) }
  }

  async function logout() {
    setError(''); setBusy(true)
    try { await api('/auth/logout', { method: 'POST' }); setUser(null) }
    catch (error) { setError(errorMessage(error)) }
    finally { setBusy(false) }
  }

  return <>
    <header className="topbar"><div className="topbar-inner">
      <a className="brand" href="/"><span className="brand-mark" aria-hidden="true">Q</span> 图片问卷</a>
      {user && <div className="identity"><span>{user.username}</span><button className="secondary" disabled={busy} onClick={() => void logout()}>退出</button></div>}
    </div></header>
    <main>
      {user && error && <p className="feedback error top-feedback" role="alert">{error}</p>}
      {loading ? <p className="empty">正在加载…</p> : user ? (user.role === 'ADMIN' ? <Admin key={user.id} /> : <Tester key={user.id} />) :
        <section className="login-card panel">
          <h1>登录</h1>
          <p className="muted">使用管理员分发的账号和密码。</p>
          <form onSubmit={login}>
            <label>账号<input name="username" autoComplete="username" maxLength={100} required /></label>
            <label>密码<input name="password" type="password" autoComplete="current-password" maxLength={256} required /></label>
            {error && <p className="feedback error" role="alert">{error}</p>}
            <button type="submit" className="primary" disabled={busy}>{busy ? '正在登录…' : '登录'}</button>
          </form>
        </section>}
    </main>
  </>
}
