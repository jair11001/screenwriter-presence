import type { FormEvent } from 'react'

type AuthMode = 'login' | 'register'

type AuthPageProps = {
  mode: AuthMode
  onModeChange: (mode: AuthMode) => void
  email: string
  onEmailChange: (value: string) => void
  password: string
  onPasswordChange: (value: string) => void
  error: string
  busy: boolean
  onSubmit: () => void
}

export default function AuthPage({
  mode,
  onModeChange,
  email,
  onEmailChange,
  password,
  onPasswordChange,
  error,
  busy,
  onSubmit,
}: AuthPageProps) {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSubmit()
  }

  return (
    <main className="auth-screen">
      <section className="auth-editorial">
        <div className="auth-brandline"><span className="auth-brand-mark">在</span><span>晋师在场出品</span></div>
        <div className="auth-editorial-copy">
          <span className="auth-kicker">SCREENWRITER PRESENCE / CREATIVE STUDIO</span>
          <h1>让每一个故事，<br/><em>都有自己的在场。</em></h1>
          <p>从最初的灵感，到完整的剧本。<br/>在这里，整理人物、搭建结构、推进每一次修改。</p>
        </div>
        <div className="auth-editorial-foot"><span>创作 · 结构 · 版本</span><span>专为编剧而设</span></div>
      </section>
      <section className="auth-entry">
        <div className="auth-entry-inner">
          <div className="auth-entry-top"><span className="auth-kicker">YOUR WRITING SPACE</span><span className="auth-entry-index">01 / 入口</span></div>
          <h2>{mode === 'login' ? '欢迎回来' : '开启你的创作空间'}</h2>
          <p className="auth-entry-desc">{mode === 'login' ? '继续你的创作，让故事从上次停下的地方开始。' : '创建账户，保存作品并在不同设备间继续创作。'}</p>
          <div className="auth-tabs" role="tablist" aria-label="账户操作">
            <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'active' : ''} onClick={() => onModeChange('login')}>登录</button>
            <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'active' : ''} onClick={() => onModeChange('register')}>注册</button>
          </div>
          <form className="auth-fields" onSubmit={handleSubmit}>
            <label htmlFor="auth-email">邮箱地址</label>
            <input id="auth-email" autoComplete="email" value={email} onChange={event => onEmailChange(event.target.value)} type="email" placeholder="name@example.com" required/>
            <label htmlFor="auth-password">登录密码</label>
            <input id="auth-password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={event => onPasswordChange(event.target.value)} type="password" placeholder="请输入密码" minLength={mode === 'register' ? 10 : undefined} maxLength={200} required/>
            {mode === 'register' && <p className="auth-password-note">密码长度为 10–200 位，请妥善保管。</p>}
            {error && <div className="form-error" role="alert">{error}</div>}
            <button className="primary-btn auth-submit" type="submit" disabled={busy}>{busy ? '正在处理…' : mode === 'login' ? '进入创作空间' : '创建账户'}<span aria-hidden="true">↗</span></button>
          </form>
          <p className="auth-privacy">你的作品由你掌握。请使用个人邮箱，并避免在公共设备保留登录状态。</p>
        </div>
        <footer className="auth-entry-footer"><span>编剧在场创作平台</span><span>© JINSHI STUDIO</span></footer>
      </section>
    </main>
  )
}
