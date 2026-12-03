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

export default function AuthPage({ mode, onModeChange, email, onEmailChange, password, onPasswordChange, error, busy, onSubmit }: AuthPageProps) {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSubmit()
  }

  return (
    <main className="auth-screen">
      <header className="auth-masthead">
        <a className="auth-brand" href="/" aria-label="编剧在场创作平台">
          <span className="auth-brand-mark">在</span>
          <span><b>晋师在场</b><small>SCREENWRITER PRESENCE</small></span>
        </a>
        <span className="auth-edition">创作工作室 <i>／</i> 2026</span>
        <span className="auth-masthead-note">为故事，留出完整的空间。</span>
      </header>

      <section className="auth-cover">
        <div className="auth-cover-copy">
          <div className="auth-cover-kicker"><span>01</span> THE WRITER'S ROOM <i>—</i> EST. 2026</div>
          <h1>故事尚未<br/><em>抵达终点。</em></h1>
          <p className="auth-cover-deck">从第一束灵感，到人物、结构与场景。<br/>让每一次书写，都成为作品向前的证据。</p>
          <div className="auth-cover-rule"><span>创作</span><span>结构</span><span>修订</span><span>交付</span></div>
        </div>

        <div className="auth-visual" aria-hidden="true">
          <div className="auth-visual-index">FIG. 01 <span>STORY IN PROGRESS</span></div>
          <div className="auth-visual-frame">
            <div className="auth-visual-orbit orbit-one"/><div className="auth-visual-orbit orbit-two"/>
            <div className="auth-visual-cross cross-one"/><div className="auth-visual-cross cross-two"/>
            <span className="auth-visual-character">在</span>
            <span className="auth-visual-caption">A PLACE<br/>FOR STORIES</span>
          </div>
          <div className="auth-visual-foot"><span>WRITE / REWRITE / REMEMBER</span><span>山西 · 中国</span></div>
        </div>

        <aside className="auth-entry">
          <div className="auth-entry-top"><span>YOUR PRIVATE STUDIO</span><span>02 / ACCESS</span></div>
          <h2>{mode === 'login' ? '继续创作。' : '开始一段创作。'}</h2>
          <p className="auth-entry-desc">{mode === 'login' ? '回到你的项目，接着上一次停下的地方。' : '创建账户，保存作品并在不同设备间继续创作。'}</p>
          <div className="auth-tabs" role="tablist" aria-label="账户操作">
            <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'active' : ''} onClick={() => onModeChange('login')}>登录</button>
            <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'active' : ''} onClick={() => onModeChange('register')}>注册</button>
          </div>
          <form className="auth-fields" onSubmit={handleSubmit}>
            <label htmlFor="auth-email">邮箱地址 <span>EMAIL ADDRESS</span></label>
            <input id="auth-email" autoComplete="email" value={email} onChange={event => onEmailChange(event.target.value)} type="email" placeholder="name@example.com" required/>
            <label htmlFor="auth-password">登录密码 <span>PASSWORD</span></label>
            <input id="auth-password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={event => onPasswordChange(event.target.value)} type="password" placeholder="请输入密码" minLength={mode === 'register' ? 10 : undefined} maxLength={200} required/>
            {mode === 'register' && <p className="auth-password-note">密码长度为 10–200 位，请妥善保管。</p>}
            {error && <div className="form-error" role="alert">{error}</div>}
            <button className="primary-btn auth-submit" type="submit" disabled={busy}>{busy ? '正在处理…' : mode === 'login' ? '进入创作空间' : '创建账户'}<span aria-hidden="true">↗</span></button>
          </form>
          <p className="auth-privacy">你的作品由你掌握。请使用个人邮箱，并避免在公共设备保留登录状态。</p>
        </aside>
      </section>

      <footer className="auth-colophon"><span>编剧在场创作平台 <i>·</i> 晋师在场出品</span><span>专注于故事本身 <b>© 2026</b></span></footer>
    </main>
  )
}
