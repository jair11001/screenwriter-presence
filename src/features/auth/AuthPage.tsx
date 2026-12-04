import { useState, type FormEvent, type CSSProperties } from 'react'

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
  const [showPassword, setShowPassword] = useState(false)
  const [recoveryOpen, setRecoveryOpen] = useState(false)
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!busy) onSubmit()
  }

  return (
    <main className="auth-screen auth-screen-redesign">
      <section className="auth-brand-panel" aria-label="创作理念" data-m="stage" style={{"--stage-bg":"#0e1411"} as CSSProperties}>
        <canvas data-m-smoke aria-hidden="true"/>
        <a className="auth-brand" href="/" aria-label="编剧在场创作平台">
          <span className="auth-brand-mark">在</span>
          <span><b>晋师在场</b><small>编剧在场创作平台</small></span>
        </a>
        <div className="auth-brand-story">
          <p className="auth-story-label">让故事继续发生</p>
          <h1 data-m="ink">故事，从这里<br/>写到<em>终点。</em></h1>
          <div className="script-excerpt" aria-label="剧本片段">
            <div className="script-excerpt-heading">内景 · 老屋 · 夜</div>
            <p>雨水顺着窗框渗进来。桌上的录音机还亮着红灯。</p>
            <div className="script-excerpt-character">陈 默</div>
            <p className="script-excerpt-dialogue">如果还有下一页，<br/>我想把没说完的话写下来。</p>
            <span className="script-caret" aria-hidden="true"/>
          </div>
        </div>
        <div className="auth-brand-footer">为每一份尚在生长的剧本，留一处位置。</div>
      </section>

      <section className="auth-form-panel">
        <div className="auth-entry auth-entry-redesign">
          <div className="auth-entry-heading">
            <span className="auth-entry-mark">在</span>
            <span>{mode === 'login' ? '欢迎回来' : '创建创作账户'}</span>
          </div>
          <h2>{mode === 'login' ? '继续你的创作' : '开启新的创作'}</h2>
          <p className="auth-entry-desc">{mode === 'login' ? '登录后回到项目，接着上一次停下的地方。' : '注册后即可保存作品，并在不同设备间继续创作。'}</p>
          <div className="auth-tabs" role="tablist" aria-label="账户操作">
            <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'active' : ''} onClick={() => onModeChange('login')}>登录</button>
            <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'active' : ''} onClick={() => onModeChange('register')}>注册</button>
          </div>
          <form className="auth-fields" onSubmit={handleSubmit}>
            <label htmlFor="auth-email">邮箱地址</label>
            <input id="auth-email" autoComplete="email" value={email} onChange={event => onEmailChange(event.target.value)} type="email" placeholder="请输入邮箱地址" required disabled={busy}/>
            <div className="auth-password-label">
              <label htmlFor="auth-password">密码</label>
              {mode === 'login' && <button type="button" className="auth-text-action" onClick={() => setRecoveryOpen(value => !value)}>忘记密码？</button>}
            </div>
            <div className="auth-password-wrap">
              <input id="auth-password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={event => onPasswordChange(event.target.value)} type={showPassword ? 'text' : 'password'} placeholder={mode === 'register' ? '设置至少 10 位密码' : '请输入密码'} minLength={mode === 'register' ? 10 : undefined} maxLength={200} required disabled={busy}/>
              <button type="button" className="auth-password-toggle" aria-label={showPassword ? '隐藏密码' : '显示密码'} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>{showPassword ? '隐藏' : '显示'}</button>
            </div>
            {mode === 'register' && <p className="auth-password-note">密码长度为 10–200 位。</p>}
            {recoveryOpen && <div className="auth-recovery-note" role="status">目前尚未开通自助找回密码。请联系平台管理员处理账户恢复。</div>}
            {error && <div className="form-error" role="alert">{error}</div>}
            <button data-m="magnet" data-m-press className="primary-btn auth-submit" type="submit" disabled={busy || !email.trim() || !password}>
              {busy && <span className="auth-spinner" aria-hidden="true"/>}
              {busy ? '正在处理…' : mode === 'login' ? '登录并进入创作空间' : '创建账户'}
              {!busy && <span aria-hidden="true">→</span>}
            </button>
          </form>
          <p className="auth-privacy">请妥善保管账户密码。你的作品由你掌握。</p>
        </div>
        <footer className="auth-form-footer">编剧在场创作平台 <span>·</span> 晋师在场出品</footer>
      </section>
    </main>
  )
}
