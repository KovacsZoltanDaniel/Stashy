import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../supabase.js'
import LangPicker from '../components/LangPicker.jsx'
import { authErrorKey } from '../lib/errors.js'

export default function Auth() {
  const { t } = useTranslation()
  const [mode, setMode] = useState('signIn')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    const credentials = { email: email.trim(), password }
    const { data, error: err } =
      mode === 'signIn'
        ? await supabase.auth.signInWithPassword(credentials)
        : await supabase.auth.signUp(credentials)
    setBusy(false)
    if (err) {
      setError(t(authErrorKey(err)))
    } else if (mode === 'signUp' && !data.session) {
      setNotice(t('auth.checkEmail'))
    }
  }

  return (
    <main className="center">
      <h1>Stashy</h1>
      <p className="muted">{t('tagline')}</p>
      <LangPicker />
      <form onSubmit={submit}>
        <label htmlFor="email">{t('auth.email')}</label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <label htmlFor="password">{t('auth.password')}</label>
        <input
          id="password"
          type="password"
          autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
          minLength={6}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <p className="error">{error}</p>}
        {notice && <p className="ok">{notice}</p>}
        <button className="btn" type="submit" disabled={busy}>
          {mode === 'signIn' ? t('auth.signIn') : t('auth.signUp')}
        </button>
      </form>
      <button
        className="link"
        type="button"
        onClick={() => {
          setMode(mode === 'signIn' ? 'signUp' : 'signIn')
          setError('')
          setNotice('')
        }}
      >
        {mode === 'signIn' ? t('auth.noAccount') : t('auth.haveAccount')}
      </button>
    </main>
  )
}
